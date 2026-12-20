import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  FORMAT_VERSION,
  type Effort,
  type Exercise,
  type Prescription,
  type ProgramDocument,
  type Quantity,
  type SetGroup,
  type Workout,
} from "@gym/core";
import { expect, it } from "vitest";
import { check, type ProgramCheck } from "./check.js";

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = path.resolve(packageRoot, "../..");
const cataloguePath = path.join(repoRoot, "writer/catalogue.json");
const catalogue = JSON.parse(readFileSync(cataloguePath, "utf8")) as Exercise[];
const byId = new Map(catalogue.map((exercise) => [exercise.id, exercise]));

const compoundRir: Effort = { kind: "rir", min: 2, max: 3 };
const isolationRir: Effort = { kind: "rir", min: 1, max: 2 };
const compoundReps: Quantity = { min: 8, max: 15 };
const isolationReps: Quantity = { min: 12, max: 20 };

function exercise(id: string): Exercise {
  const found = byId.get(id);
  if (!found) throw new Error(`missing catalogue Exercise ${id}`);
  return found;
}

function working(count: number, reps: Quantity, effort: Effort): SetGroup {
  return { count, reps, weight: 20, role: "working", effort };
}

function prescribe(
  workoutId: string,
  exerciseId: string,
  count: number,
  options: { main?: boolean; alternatives?: string[]; reps?: Quantity; effort?: Effort } = {},
): Prescription {
  const item = exercise(exerciseId);
  const reps = options.reps ?? (item.kind === "compound" ? compoundReps : isolationReps);
  const effort = options.effort ?? (item.kind === "compound" ? compoundRir : isolationRir);
  const prescription: Prescription = {
    id: `${workoutId}-${exerciseId}`,
    exerciseId,
    setGroups: [working(count, reps, effort)],
  };
  if (options.main) prescription.mainExercise = true;
  if (options.alternatives) prescription.alternatives = options.alternatives;
  return prescription;
}

function workout(id: string, label: "A" | "B", prescriptions: Prescription[], deload = false): Workout {
  return deload ? { id, label, deload: true, prescriptions } : { id, label, prescriptions };
}

function workoutA(id: string, sets = 3, deload = false): Workout {
  const count = deload ? Math.max(1, Math.round(sets / 2)) : sets;
  return workout(
    id,
    "A",
    [
      prescribe(id, "barbell-bench-press", count, { main: true }),
      prescribe(id, "lat-pulldown", count, { main: true }),
      prescribe(id, "seated-dumbbell-shoulder-press", count, { main: true }),
      prescribe(id, "standing-dumbbell-lateral-raise", count),
      prescribe(id, "standing-barbell-curl", count),
      prescribe(id, "rope-pushdown", count),
      prescribe(id, "leg-press", count, { main: true }),
    ],
    deload,
  );
}

function workoutB(id: string, sets = 3, deload = false): Workout {
  const count = deload ? Math.max(1, Math.round(sets / 2)) : sets;
  return workout(
    id,
    "B",
    [
      prescribe(id, "incline-dumbbell-press", count, { main: true }),
      prescribe(id, "seated-cable-row", count, { main: true }),
      prescribe(id, "seated-dumbbell-lateral-raise", count),
      prescribe(id, "reverse-pec-deck", count),
      prescribe(id, "standing-dumbbell-curl", count),
      prescribe(id, "barbell-romanian-deadlift", count, { main: true }),
      prescribe(id, "crunch", count),
    ],
    deload,
  );
}

function usedExercises(workouts: Workout[], extra: Exercise[] = []): Exercise[] {
  const extras = new Map(extra.map((item) => [item.id, item]));
  const ids = new Set<string>();
  for (const item of workouts) {
    for (const prescription of item.prescriptions) {
      ids.add(prescription.exerciseId);
      for (const alternative of prescription.alternatives ?? []) ids.add(alternative);
    }
  }
  return [...ids].map((id) => extras.get(id) ?? exercise(id));
}

function program(workouts: Workout[], extra: Exercise[] = []): ProgramDocument {
  const exercises = [...usedExercises(workouts, extra)];
  for (const item of extra) {
    if (!exercises.some((known) => known.id === item.id)) exercises.push(item);
  }
  return {
    version: FORMAT_VERSION,
    id: "next",
    name: "Next",
    writtenOn: "2026-12-20",
    exercises,
    workouts,
  };
}

function validWorkouts(): Workout[] {
  return [
    workoutA("a1"),
    workoutB("b1"),
    workoutA("a2"),
    workoutB("b2"),
    workoutA("a3"),
    workoutB("b3"),
    workoutA("a4"),
    workoutB("b4"),
  ];
}

function run(input: {
  program: unknown;
  catalogue?: Exercise[];
  report?: unknown;
  current?: ProgramDocument;
}): ProgramCheck {
  const dir = mkdtempSync(path.join(tmpdir(), "gym-check-"));
  const programPath = path.join(dir, "program.json");
  const catPath = path.join(dir, "catalogue.json");
  writeFileSync(programPath, JSON.stringify(input.program));
  writeFileSync(catPath, JSON.stringify(input.catalogue ?? catalogue));
  const options: Parameters<typeof check>[0] = {
    programPath,
    cataloguePath: catPath,
  };
  if (input.report !== undefined) {
    const reportPath = path.join(dir, "report.json");
    writeFileSync(reportPath, JSON.stringify(input.report));
    options.reportPath = reportPath;
  }
  if (input.current !== undefined) {
    const currentPath = path.join(dir, "current.json");
    writeFileSync(currentPath, JSON.stringify(input.current));
    options.currentProgramPath = currentPath;
  }
  return check(options);
}

it("passes a valid 8-Workout Program with no failures and no warnings", () => {
  const written = run({ program: program(validWorkouts()) });
  expect(written.failures).toEqual([]);
  expect(written.warnings).toEqual([]);
  expect(written.setsPerMuscle.legs).toBe(6);
  expect(written.setsPerMuscle.abs).toBe(3);
});

it("fails format alone when the Program is not 8 Workouts alternating A and B", () => {
  const workouts = validWorkouts().slice(0, 7);
  const written = run({ program: program(workouts) });
  expect(written.failures).toEqual(["format"]);
  expect(written.warnings).toEqual([]);
});

it("returns format immediately when the Program fails shared-format validation", () => {
  const written = run({ program: { version: 1, id: "broken" } });
  expect(written.failures).toEqual(["format"]);
  expect(written.warnings).toEqual([]);
});

it("fails knee alone when a Prescription uses a knee-banned Exercise", () => {
  const workouts = validWorkouts();
  workouts[0]!.prescriptions[0] = prescribe("a1", "barbell-bench-press", 3, {
    main: true,
    alternatives: ["leg-extension"],
  });
  const written = run({ program: program(workouts) });
  expect(written.failures).toEqual(["knee"]);
});

it("fails workout-length alone when a Workout has fewer than 5 Prescriptions", () => {
  const workouts = validWorkouts();
  workouts[0]!.prescriptions = [
    prescribe("a1", "barbell-bench-press", 3, { main: true }),
    prescribe("a1", "lat-pulldown", 3, { main: true }),
    prescribe("a1", "seated-dumbbell-shoulder-press", 3, { main: true }),
    prescribe("a1", "leg-press", 3, { main: true }),
  ];
  const written = run({ program: program(workouts) });
  expect(written.failures).toEqual(["workout-length"]);
});

it("fails priority-muscles alone when a Workout omits a priority muscle", () => {
  const workouts = validWorkouts();
  for (const item of workouts) {
    if (item.label !== "B") continue;
    item.prescriptions = item.prescriptions.filter(
      (prescription) => prescription.exerciseId !== "seated-dumbbell-lateral-raise",
    );
  }
  const written = run({ program: program(workouts) });
  expect(written.failures).toEqual(["priority-muscles"]);
});

it("fails legs-and-abs alone when abs appear in both A and B", () => {
  const workouts = validWorkouts();
  for (const item of workouts) {
    if (item.label !== "A") continue;
    item.prescriptions[5] = prescribe(item.id, "crunch", 3);
  }
  const written = run({ program: program(workouts) });
  expect(written.failures).toEqual(["legs-and-abs"]);
});

it("fails reps-and-effort alone when a compound working set is under 8 reps", () => {
  const workouts = validWorkouts();
  workouts[0]!.prescriptions[0] = prescribe("a1", "barbell-bench-press", 3, {
    main: true,
    reps: 6,
  });
  const written = run({ program: program(workouts) });
  expect(written.failures).toEqual(["reps-and-effort"]);
});

it("passes reps-and-effort when a repsOnly compound uses 16-20 reps", () => {
  const workouts = validWorkouts();
  for (const item of workouts) {
    if (item.label !== "A") continue;
    item.prescriptions[0] = prescribe(item.id, "push-up", 3, {
      main: true,
      reps: { min: 16, max: 20 },
    });
  }
  const written = run({ program: program(workouts) });
  expect(written.failures).toEqual([]);
  expect(written.warnings).toEqual([]);
});

it("fails sets-per-exercise alone when a compound has 5 working sets", () => {
  const workouts = validWorkouts();
  workouts[0]!.prescriptions[0] = prescribe("a1", "barbell-bench-press", 5, { main: true });
  const written = run({ program: program(workouts) });
  expect(written.failures).toEqual(["sets-per-exercise"]);
});

it("fails muscle-ceiling alone when a muscle exceeds 10 fractional sets in one Workout", () => {
  const workouts = validWorkouts();
  for (const item of workouts) {
    if (item.label !== "A") continue;
    item.prescriptions[0] = prescribe(item.id, "barbell-bench-press", 4, { main: true });
    item.prescriptions[4] = prescribe(item.id, "pec-deck", 4);
    item.prescriptions[5] = prescribe(item.id, "flat-dumbbell-fly", 4);
  }
  const written = run({ program: program(workouts) });
  expect(written.failures).toEqual(["muscle-ceiling"]);
});

it("fails movement-patterns alone when the first A and B omit a hip hinge", () => {
  const workouts = validWorkouts();
  for (const item of workouts) {
    if (item.label !== "B") continue;
    item.prescriptions[5] = prescribe(item.id, "seated-leg-curl", 3, { main: true });
  }
  const written = run({ program: program(workouts) });
  expect(written.failures).toEqual(["movement-patterns"]);
});

it("passes deload-volume when a 3-set Program halves each Prescription to 2 working sets", () => {
  const workouts = [
    workoutA("a1", 3, true),
    workoutB("b1", 3, true),
    workoutA("a2", 3),
    workoutB("b2", 3),
    workoutA("a3", 3),
    workoutB("b3", 3),
    workoutA("a4", 3),
    workoutB("b4", 3),
  ];
  const written = run({ program: program(workouts) });
  expect(written.failures).toEqual([]);
  expect(written.warnings).toEqual([]);
  expect(workouts[0]!.prescriptions.every((prescription) => prescription.setGroups[0]?.count === 2)).toBe(true);
});

it("skips set-count checks on a Deload pair and checks deload-volume against Workouts 3 and 4", () => {
  const workouts = [
    workoutA("a1", 2, true),
    workoutB("b1", 2, true),
    workoutA("a2", 2),
    workoutB("b2", 2),
    workoutA("a3", 2),
    workoutB("b3", 2),
    workoutA("a4", 2),
    workoutB("b4", 2),
  ];
  const written = run({ program: program(workouts) });
  expect(written.failures).toEqual([]);
  expect(written.warnings).toEqual([]);
  expect(workouts[0]!.prescriptions.every((prescription) => prescription.setGroups[0]?.count === 1)).toBe(true);
});

it("fails deload-volume alone when a Deload Workout does not hold half the working sets", () => {
  const workouts = [
    workoutA("a1", 4, true),
    workoutB("b1", 4, true),
    workoutA("a2", 4),
    workoutB("b2", 4),
    workoutA("a3", 4),
    workoutB("b3", 4),
    workoutA("a4", 4),
    workoutB("b4", 4),
  ];
  workouts[0] = workoutA("a1", 4, false);
  workouts[0]!.deload = true;
  const written = run({ program: program(workouts) });
  expect(written.failures).toEqual(["deload-volume"]);
});

function matchingReport(sets: Record<string, number>): Record<string, unknown> {
  const volumeStep: Record<string, { add: number; reason: string }> = {};
  for (const muscle of ["chest", "back", "side-delts", "rear-delts", "biceps", "triceps", "legs", "abs"]) {
    volumeStep[muscle] = { add: 0, reason: "hold" };
  }
  return {
    workoutsPerWeek: 2,
    setsPerMuscle: sets,
    volumeStep,
    exercises: [],
    stalledMainIds: [],
    deloadDue: false,
    pain: [],
  };
}

it("warns volume-target without failing when legs weekly sets sit outside 4-6", () => {
  const workouts = validWorkouts();
  for (const item of workouts) {
    const legs = item.prescriptions.find(
      (prescription) => prescription.exerciseId === "leg-press" || prescription.exerciseId === "barbell-romanian-deadlift",
    );
    if (legs) legs.setGroups = [working(4, compoundReps, compoundRir)];
  }
  const next = program(workouts);
  const baseline = run({ program: next });
  const written = run({
    program: next,
    report: matchingReport(baseline.setsPerMuscle),
  });
  expect(written.failures).toEqual([]);
  expect(written.warnings).toEqual(["volume-target"]);
  expect(written.setsPerMuscle.legs).toBe(8);
});

it("warns main-replaced without failing when a main Exercise leaves without a Stall or pain", () => {
  const current = program(validWorkouts());
  current.id = "current";
  const workouts = validWorkouts();
  for (const item of workouts) {
    if (item.label !== "A") continue;
    item.prescriptions[0] = prescribe(item.id, "smith-bench-press", 3, { main: true });
  }
  const next = program(workouts);
  const baseline = run({ program: next });
  const written = run({
    program: next,
    report: matchingReport(baseline.setsPerMuscle),
    current,
  });
  expect(written.failures).toEqual([]);
  expect(written.warnings).toEqual(["main-replaced"]);
});

it("warns new-exercise without failing when a Prescription uses an Exercise outside the catalogue", () => {
  const invented: Exercise = {
    ...exercise("reverse-pec-deck"),
    id: "invented-rear-delt-raise",
    name: "Invented rear-delt raise",
  };
  const workouts = validWorkouts();
  for (const item of workouts) {
    if (item.label !== "B") continue;
    item.prescriptions[3] = {
      id: `${item.id}-invented-rear-delt-raise`,
      exerciseId: invented.id,
      setGroups: [working(3, isolationReps, isolationRir)],
    };
  }
  const written = run({ program: program(workouts, [invented]) });
  expect(written.failures).toEqual([]);
  expect(written.warnings).toEqual(["new-exercise"]);
});

it("writes the check result from the check command and exits 0 when failures are empty", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "gym-check-cli-"));
  const programPath = path.join(dir, "program.json");
  const outPath = path.join(dir, "check.json");
  writeFileSync(programPath, JSON.stringify(program(validWorkouts())));
  const result = spawnSync(
    process.execPath,
    [
      "--experimental-strip-types",
      "--import",
      path.join(packageRoot, "src/register-ts.mjs"),
      path.join(packageRoot, "src/check-cli.ts"),
      "--program",
      programPath,
      "--catalogue",
      cataloguePath,
      "--out",
      outPath,
    ],
    { cwd: packageRoot, encoding: "utf8" },
  );
  expect(result.status, result.stderr).toBe(0);
  const written = JSON.parse(result.stdout) as ProgramCheck;
  expect(written.failures).toEqual([]);
  expect(written.warnings).toEqual([]);
  expect(JSON.parse(readFileSync(outPath, "utf8"))).toEqual(written);
});

it("exits 1 from the check command when failures are non-empty", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "gym-check-cli-fail-"));
  const programPath = path.join(dir, "program.json");
  writeFileSync(programPath, JSON.stringify({ version: 1, id: "broken" }));
  const result = spawnSync(
    process.execPath,
    [
      "--experimental-strip-types",
      "--import",
      path.join(packageRoot, "src/register-ts.mjs"),
      path.join(packageRoot, "src/check-cli.ts"),
      "--program",
      programPath,
      "--catalogue",
      cataloguePath,
    ],
    { cwd: packageRoot, encoding: "utf8" },
  );
  expect(result.status).toBe(1);
  const written = JSON.parse(result.stdout) as ProgramCheck;
  expect(written.failures).toEqual(["format"]);
});
