import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FORMAT_VERSION, type Exercise, type LogDocument, type LogEntry, type MuscleGroup, type Prescription, type ProgramDocument, type Quantity, type SetGroup, type Workout } from "@gym/core";
import { expect, it } from "vitest";
import { report, type LogReport } from "./report.js";

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rir = { kind: "rir" as const, min: 1, max: 2 };

function groupOf(muscle: string): MuscleGroup {
  if (muscle === "side-delts" || muscle === "rear-delts" || muscle === "front-delts") return "delts";
  if (
    muscle === "chest" ||
    muscle === "back" ||
    muscle === "biceps" ||
    muscle === "triceps" ||
    muscle === "legs" ||
    muscle === "abs"
  ) {
    return muscle;
  }
  return "chest";
}

function ex(partial: Partial<Exercise> & Pick<Exercise, "id">): Exercise {
  const primary = partial.primaryMuscle ?? "chest";
  return {
    name: partial.id,
    otherNames: [],
    equipment: "barbell",
    kind: "compound",
    helperMuscles: [],
    perSide: false,
    kneeBanned: false,
    repsOnly: false,
    unchecked: false,
    primaryMuscle: primary,
    muscleGroup: partial.muscleGroup ?? groupOf(primary),
    ...partial,
  };
}

function work(count: number, reps: Quantity, weight: Quantity): SetGroup {
  return { count, reps, weight, role: "working", effort: rir };
}

function warm(count: number, reps: Quantity, weight: Quantity): SetGroup {
  return { count, reps, weight, role: "warm-up" };
}

function prescribe(
  id: string,
  exerciseId: string,
  setGroups: SetGroup[],
  options: { main?: boolean; drops?: Prescription["drops"] } = {},
): Prescription {
  const prescription: Prescription = { id, exerciseId, setGroups };
  if (options.main) prescription.mainExercise = true;
  if (options.drops) prescription.drops = options.drops;
  return prescription;
}

function session(id: string, label: string, prescriptions: Prescription[], deload = false): Workout {
  return deload ? { id, label, deload: true, prescriptions } : { id, label, prescriptions };
}

function program(id: string, exercises: Exercise[], workouts: Workout[]): ProgramDocument {
  return { version: FORMAT_VERSION, id, name: id, writtenOn: "2026-01-01", exercises, workouts };
}

function performed(weight: number | null, reps: number) {
  return {
    role: "working" as const,
    prefilledWeight: weight,
    prefilledReps: reps,
    actualWeight: weight,
    actualReps: reps,
    skipped: false,
  };
}

function logEntry(prescriptionId: string, exerciseId: string, sets: LogEntry["sets"], extra: Partial<LogEntry> = {}): LogEntry {
  return { prescriptionId, exerciseId, skipped: false, sets, ...extra };
}

function logRecord(
  id: string,
  date: string,
  programId: string,
  workoutId: string,
  entries: LogEntry[],
  lap = 1,
): LogDocument {
  return { version: FORMAT_VERSION, id, date, programId, workoutId, lap, entries };
}

type TrainerSet = {
  role: "warm-up" | "working";
  count: number;
  reps: number | { min: number; max: number };
  weightKg: number | { min: number; max: number } | null;
};

function run(input: {
  asOf: string;
  catalogue: Exercise[];
  programs?: ProgramDocument[];
  log?: { records: LogDocument[]; exercises: Exercise[] };
  current?: { programId: string | null };
  weights?: { exerciseId: string; sets: TrainerSet[] }[];
}): LogReport {
  const dir = mkdtempSync(path.join(tmpdir(), "gym-report-"));
  const programsDir = path.join(dir, "programs");
  mkdirSync(programsDir);
  for (const item of input.programs ?? []) {
    writeFileSync(path.join(programsDir, `${item.id}.json`), JSON.stringify(item));
  }
  writeFileSync(path.join(dir, "catalogue.json"), JSON.stringify(input.catalogue));
  writeFileSync(
    path.join(dir, "trainer-weights.json"),
    JSON.stringify({ rows: (input.weights ?? []).map((row) => ({ ...row, trainerName: row.exerciseId, week: 1 })) }),
  );
  if (input.log) writeFileSync(path.join(dir, "log.json"), JSON.stringify(input.log));
  if (input.current) writeFileSync(path.join(dir, "current.json"), JSON.stringify(input.current));
  const outPath = path.join(dir, "report.json");
  const written = report({
    logPath: path.join(dir, "log.json"),
    programsDir,
    currentPath: path.join(dir, "current.json"),
    cataloguePath: path.join(dir, "catalogue.json"),
    weightsPath: path.join(dir, "trainer-weights.json"),
    outPath,
    asOf: input.asOf,
  });
  expect(JSON.parse(readFileSync(outPath, "utf8"))).toEqual(written);
  return written;
}

function exerciseReport(written: LogReport, id: string) {
  const found = written.exercises.find((item) => item.exerciseId === id);
  expect(found, id).toBeDefined();
  return found!;
}

const hold = { add: 0, reason: "hold" as const };

it("computes workouts a week from Log dates, including every lap", () => {
  const bench = ex({ id: "bench" });
  const plan = program("p", [bench], [session("a", "A", [prescribe("a-bench", "bench", [work(1, { min: 8, max: 12 }, 40)])])]);
  const entry = logEntry("a-bench", "bench", [performed(40, 8)]);
  const spanned = run({
    asOf: "2026-02-01",
    catalogue: [bench],
    programs: [plan],
    current: { programId: "p" },
    log: {
      records: [
        logRecord("l2", "2026-01-08", "p", "a", [entry], 2),
        logRecord("l3", "2026-01-15", "p", "a", [entry], 2),
        logRecord("other", "2026-01-01", "older", "a", [entry], 1),
        logRecord("l0", "2026-01-01", "p", "a", [entry], 1),
        logRecord("l1", "2026-01-05", "p", "a", [entry], 1),
      ],
      exercises: [],
    },
  });
  expect(spanned.workoutsPerWeek).toBe(2);

  const once = run({
    asOf: "2026-02-01",
    catalogue: [bench],
    programs: [plan],
    current: { programId: "p" },
    log: { records: [logRecord("only", "2026-01-01", "p", "a", [entry])], exercises: [] },
  });
  expect(once.workoutsPerWeek).toBe(1);

  const empty = run({
    asOf: "2026-02-01",
    catalogue: [bench],
    programs: [plan],
    current: { programId: "p" },
  });
  expect(empty.workoutsPerWeek).toBe(0);

  const noProgram = run({
    asOf: "2026-02-01",
    catalogue: [bench],
    programs: [plan],
    log: { records: [logRecord("only", "2026-01-01", "p", "a", [entry])], exercises: [] },
  });
  expect(noProgram.workoutsPerWeek).toBe(0);
});

it("counts fractional working sets on the first non-Deload A and B", () => {
  const bench = ex({ id: "bench", primaryMuscle: "chest", helperMuscles: ["triceps", "front-delts"] });
  const pulldown = ex({ id: "pulldown", primaryMuscle: "back", helperMuscles: ["biceps"], equipment: "pin-stack" });
  const lateral = ex({ id: "lateral", primaryMuscle: "side-delts", kind: "isolation", equipment: "dumbbell" });
  const rear = ex({ id: "rear", primaryMuscle: "rear-delts", kind: "isolation", equipment: "dumbbell" });
  const curl = ex({ id: "curl", primaryMuscle: "biceps", kind: "isolation" });
  const pushdown = ex({ id: "pushdown", primaryMuscle: "triceps", kind: "isolation", equipment: "cable" });
  const leg = ex({ id: "leg", primaryMuscle: "legs", equipment: "plate-loaded" });
  const crunch = ex({ id: "crunch", primaryMuscle: "abs", kind: "isolation", equipment: "bodyweight" });
  const exercises = [bench, pulldown, lateral, rear, curl, pushdown, leg, crunch];
  const written = run({
    asOf: "2026-06-01",
    catalogue: exercises,
    current: { programId: "p" },
    programs: [
      program("p", exercises, [
        session("deload-a", "A", [prescribe("d-bench", "bench", [work(10, 8, 40)])], true),
        session("a", "A", [
          prescribe("a-bench", "bench", [warm(2, 12, 20), work(4, { min: 8, max: 12 }, 40)], {
            drops: [{ weight: 20, reps: 8 }],
          }),
          prescribe("a-pulldown", "pulldown", [work(3, { min: 8, max: 12 }, 30)]),
        ]),
        session("b", "B", [
          prescribe("b-lateral", "lateral", [work(2, { min: 12, max: 20 }, 6)]),
          prescribe("b-rear", "rear", [work(2, { min: 12, max: 20 }, 6)]),
          prescribe("b-curl", "curl", [work(2, { min: 12, max: 20 }, 10)]),
          prescribe("b-pushdown", "pushdown", [work(2, { min: 12, max: 20 }, 15)]),
          prescribe("b-leg", "leg", [work(3, { min: 8, max: 12 }, 80)]),
          prescribe("b-crunch", "crunch", [work(3, 15, null)]),
        ]),
      ]),
    ],
  });

  expect(written.setsPerMuscle).toEqual({
    chest: 4,
    back: 3,
    "side-delts": 2,
    "rear-delts": 2,
    biceps: 3.5,
    triceps: 4,
    legs: 3,
    abs: 3,
  });
  expect(written.volumeStep).toEqual({
    chest: { add: 4, reason: "grow" },
    back: { add: 4, reason: "grow" },
    "side-delts": { add: 4, reason: "grow" },
    "rear-delts": { add: 4, reason: "grow" },
    biceps: { add: 4, reason: "grow" },
    triceps: { add: 4, reason: "grow" },
    legs: hold,
    abs: hold,
  });
});

it("uses the starting baseline and holds every muscle when there is no current Program", () => {
  const fly = ex({ id: "fly", kind: "isolation", equipment: "dumbbell" });
  const banned = ex({ id: "leg-extension", kneeBanned: true, primaryMuscle: "legs" });
  const custom = ex({ id: "custom", primaryMuscle: "back" });
  const typed = ex({ id: "typed", unchecked: true, mapsTo: "fly" });
  const written = run({
    asOf: "2026-06-01",
    catalogue: [fly, banned],
    log: { records: [], exercises: [custom, typed] },
  });

  expect(written.workoutsPerWeek).toBe(0);
  expect(written.setsPerMuscle).toEqual({
    chest: 7.5,
    back: 8,
    "side-delts": 2,
    "rear-delts": 2,
    biceps: 2,
    triceps: 2,
    legs: 6,
    abs: 3,
  });
  expect(written.volumeStep).toEqual({
    chest: hold,
    back: hold,
    "side-delts": hold,
    "rear-delts": hold,
    biceps: hold,
    triceps: hold,
    legs: hold,
    abs: hold,
  });
  expect(written.exercises.map((item) => item.exerciseId)).toEqual(["fly", "custom"]);
  expect(exerciseReport(written, "fly")).toMatchObject({
    source: "empty",
    stalled: false,
    lastDoneOn: null,
    next: [
      { weight: null, reps: 12 },
      { weight: null, reps: 12 },
      { weight: null, reps: 12 },
    ],
    firstWeight: [
      { weight: null, reps: 12 },
      { weight: null, reps: 12 },
      { weight: null, reps: 12 },
    ],
    restartWeight: [
      { weight: null, reps: 12 },
      { weight: null, reps: 12 },
      { weight: null, reps: 12 },
    ],
  });
  expect(exerciseReport(written, "custom").firstWeight).toEqual([
    { weight: null, reps: 8 },
    { weight: null, reps: 8 },
    { weight: null, reps: 8 },
  ]);
  expect(written.deloadDue).toBe(false);
  expect(written.stalledMainIds).toEqual([]);
  expect(written.pain).toEqual([]);
});

it("reads every lap for a Stall, and an older Program when one exists", () => {
  const bench = ex({ id: "bench", primaryMuscle: "chest" });
  const row = ex({ id: "row", primaryMuscle: "back" });
  const current = program(
    "current",
    [bench, row],
    [
      session("a", "A", [
        prescribe("a-bench", "bench", [work(1, { min: 8, max: 12 }, { min: 40, max: 80 })], { main: true }),
        prescribe("a-row", "row", [work(1, { min: 8, max: 12 }, { min: 20, max: 60 })], { main: true }),
      ]),
    ],
  );
  const laps = run({
    asOf: "2026-02-01",
    catalogue: [bench, row],
    programs: [current],
    current: { programId: "current" },
    log: {
      records: [
        logRecord("c1", "2026-01-01", "current", "a", [
          logEntry("a-bench", "bench", [performed(50, 10)]),
          logEntry("a-row", "row", [performed(40, 10)]),
        ]),
        logRecord("c2", "2026-01-08", "current", "a", [
          logEntry("a-bench", "bench", [performed(50, 8)]),
          logEntry("a-row", "row", [performed(40, 8)]),
        ]),
        logRecord(
          "c3",
          "2026-01-15",
          "current",
          "a",
          [logEntry("a-bench", "bench", [performed(70, 8)]), logEntry("a-row", "row", [performed(40, 8)])],
          2,
        ),
      ],
      exercises: [],
    },
  });
  expect(exerciseReport(laps, "bench").stalled).toBe(false);
  expect(exerciseReport(laps, "row").stalled).toBe(true);
  expect(laps.stalledMainIds).toEqual(["row"]);
  expect(laps.deloadDue).toBe(false);

  const older = program("older", [bench], [
    session("a", "A", [prescribe("a-bench", "bench", [work(1, { min: 8, max: 12 }, { min: 40, max: 100 })], { main: true })]),
  ]);
  const againstOlder = run({
    asOf: "2026-12-20",
    catalogue: [bench],
    programs: [older, current],
    current: { programId: "current" },
    log: {
      records: [
        logRecord("old", "2026-11-01", "older", "a", [logEntry("a-bench", "bench", [performed(60, 10)])]),
        logRecord("n1", "2026-12-01", "current", "a", [logEntry("a-bench", "bench", [performed(50, 10)])]),
        logRecord("n2", "2026-12-08", "current", "a", [logEntry("a-bench", "bench", [performed(55, 8)])], 2),
      ],
      exercises: [],
    },
  });
  expect(exerciseReport(againstOlder, "bench").stalled).toBe(true);
});

it("ignores Log entries older than three months, Deload Workouts, skips, and pain", () => {
  const cable = ex({ id: "cable", equipment: "cable", primaryMuscle: "chest" });
  const bench = ex({ id: "bench", primaryMuscle: "chest" });
  const fly = ex({ id: "fly", kind: "isolation", equipment: "dumbbell", primaryMuscle: "chest" });
  const bare = ex({ id: "bare", primaryMuscle: "triceps" });
  const deloadOnly = ex({ id: "deload-only", primaryMuscle: "back" });
  const skippedOne = ex({ id: "skipped-one", primaryMuscle: "back" });
  const banned = ex({ id: "leg-extension", kneeBanned: true, primaryMuscle: "legs" });
  const custom = ex({ id: "custom", primaryMuscle: "triceps", kind: "isolation" });
  const typed = ex({ id: "typed", unchecked: true, mapsTo: "bench", equipment: "barbell" });
  const catalogue = [cable, bench, fly, bare, deloadOnly, skippedOne, banned];
  const plan = program("p", catalogue, [
    session("d", "A", [prescribe("d-only", "deload-only", [work(1, { min: 8, max: 12 }, 20)])], true),
    session("a", "A", [
      prescribe("a-cable", "cable", [work(1, { min: 8, max: 12 }, { min: 10, max: 40 })]),
      prescribe("a-bench", "bench", [work(1, { min: 8, max: 12 }, { min: 40, max: 80 })]),
      prescribe("a-skip", "skipped-one", [work(1, { min: 8, max: 12 }, 20)]),
      prescribe("a-bare", "bare", [work(2, { min: 8, max: 15 }, null)]),
    ]),
  ]);
  const written = run({
    asOf: "2026-12-15",
    catalogue,
    programs: [plan],
    current: { programId: "p" },
    weights: [
      { exerciseId: "cable", sets: [{ role: "working", count: 1, reps: 15, weightKg: { min: 14, max: 19 } }] },
      { exerciseId: "bench", sets: [{ role: "working", count: 1, reps: 10, weightKg: 10 }] },
      { exerciseId: "deload-only", sets: [{ role: "working", count: 1, reps: 10, weightKg: 25 }] },
      { exerciseId: "skipped-one", sets: [{ role: "working", count: 1, reps: 10, weightKg: 25 }] },
    ],
    log: {
      exercises: [typed, custom],
      records: [
        logRecord("old", "2026-08-15", "p", "a", [logEntry("a-cable", "cable", [performed(20, 12)])]),
        logRecord("recent", "2026-09-15", "p", "a", [logEntry("a-bench", "typed", [performed(55, 12)])]),
        logRecord("deload", "2026-12-01", "p", "d", [logEntry("d-only", "deload-only", [performed(30, 12)])]),
        logRecord("skip", "2026-12-01", "p", "a", [
          logEntry("a-skip", "skipped-one", [performed(30, 12)], { skipped: true }),
        ]),
      ],
    },
  });

  expect(written.exercises.map((item) => item.exerciseId)).toEqual([
    "cable",
    "bench",
    "fly",
    "bare",
    "deload-only",
    "skipped-one",
    "custom",
  ]);
  const cableReport = exerciseReport(written, "cable");
  expect(cableReport.source).toBe("trainer");
  expect(cableReport.lastDoneOn).toBe("2026-08-15");
  expect(cableReport.next).toEqual([{ weight: 10, reps: 8 }]);
  expect(cableReport.firstWeight).toEqual([{ weight: 15, reps: 15 }]);
  expect(cableReport.restartWeight).toEqual([{ weight: 12.5, reps: 15 }]);

  const benchReport = exerciseReport(written, "bench");
  expect(benchReport.source).toBe("log");
  expect(benchReport.lastDoneOn).toBe("2026-09-15");
  expect(benchReport.next).toEqual([{ weight: 57.5, reps: 8 }]);
  expect(benchReport.firstWeight).toEqual([{ weight: 57.5, reps: 8 }]);
  expect(benchReport.restartWeight).toEqual([{ weight: 55, reps: 8 }]);

  expect(exerciseReport(written, "fly").source).toBe("empty");
  expect(exerciseReport(written, "bare")).toMatchObject({
    source: "empty",
    firstWeight: [
      { weight: null, reps: 8 },
      { weight: null, reps: 8 },
    ],
    restartWeight: [
      { weight: null, reps: 8 },
      { weight: null, reps: 8 },
    ],
  });
  expect(exerciseReport(written, "deload-only").source).toBe("trainer");
  expect(exerciseReport(written, "skipped-one").source).toBe("trainer");
  expect(exerciseReport(written, "custom")).toMatchObject({
    source: "empty",
    firstWeight: [
      { weight: null, reps: 12 },
      { weight: null, reps: 12 },
      { weight: null, reps: 12 },
    ],
  });
});

it("keeps a trainer ladder, and uses its heaviest set when the template is equal sets", () => {
  const press = ex({ id: "press", equipment: "dumbbell", kind: "isolation", primaryMuscle: "side-delts" });
  const row = ex({ id: "row", primaryMuscle: "back" });
  const pull = ex({ id: "pull", equipment: "assisted", primaryMuscle: "back" });
  const crunch = ex({ id: "crunch", equipment: "bodyweight", kind: "isolation", primaryMuscle: "abs" });
  const plan = program("p", [press], [
    session("a", "A", [prescribe("a-press", "press", [work(3, { min: 8, max: 15 }, null)])]),
  ]);
  const written = run({
    asOf: "2026-06-01",
    catalogue: [press, row, pull, crunch],
    programs: [plan],
    current: { programId: "p" },
    weights: [
      {
        exerciseId: "press",
        sets: [
          { role: "warm-up", count: 1, reps: 20, weightKg: 4 },
          { role: "working", count: 2, reps: 15, weightKg: { min: 8, max: 10 } },
          { role: "working", count: 2, reps: 12, weightKg: { min: 12, max: 14 } },
        ],
      },
      {
        exerciseId: "row",
        sets: [
          { role: "working", count: 1, reps: { min: 10, max: 12 }, weightKg: 20 },
          { role: "working", count: 1, reps: 8, weightKg: 30 },
        ],
      },
      { exerciseId: "pull", sets: [{ role: "working", count: 1, reps: 8, weightKg: 40 }] },
      { exerciseId: "crunch", sets: [{ role: "working", count: 1, reps: 10, weightKg: 0 }] },
    ],
  });

  const pressReport = exerciseReport(written, "press");
  expect(pressReport.source).toBe("trainer");
  expect(pressReport.next).toEqual([
    { weight: null, reps: 8 },
    { weight: null, reps: 8 },
    { weight: null, reps: 8 },
  ]);
  expect(pressReport.firstWeight).toEqual([
    { weight: 12, reps: 12 },
    { weight: 12, reps: 12 },
    { weight: 12, reps: 12 },
  ]);
  expect(pressReport.restartWeight).toEqual([
    { weight: 10, reps: 12 },
    { weight: 10, reps: 12 },
    { weight: 10, reps: 12 },
  ]);

  const rowReport = exerciseReport(written, "row");
  expect(rowReport.firstWeight).toEqual([
    { weight: 20, reps: 10 },
    { weight: 30, reps: 8 },
  ]);
  expect(rowReport.restartWeight).toEqual([
    { weight: 17.5, reps: 10 },
    { weight: 27.5, reps: 8 },
  ]);
  expect(exerciseReport(written, "pull")).toMatchObject({
    firstWeight: [{ weight: 40, reps: 8 }],
    restartWeight: [{ weight: 45, reps: 8 }],
  });
  expect(exerciseReport(written, "crunch")).toMatchObject({
    firstWeight: [{ weight: 0, reps: 10 }],
    restartWeight: [{ weight: 0, reps: 10 }],
  });
});

it("adds 2 sets from 8 upward and holds legs and abs", () => {
  const chest = ex({ id: "chest", primaryMuscle: "chest" });
  const leg = ex({ id: "leg", primaryMuscle: "legs" });
  const crunch = ex({ id: "crunch", primaryMuscle: "abs", kind: "isolation", equipment: "bodyweight" });
  const exercises = [chest, leg, crunch];
  const written = run({
    asOf: "2026-06-01",
    catalogue: exercises,
    current: { programId: "p" },
    programs: [
      program("p", exercises, [
        session("a", "A", [
          prescribe("a-chest", "chest", [work(4, { min: 8, max: 12 }, 40)]),
          prescribe("a-leg", "leg", [work(3, { min: 8, max: 12 }, 80)]),
        ]),
        session("b", "B", [
          prescribe("b-chest", "chest", [work(4, { min: 8, max: 12 }, 40)]),
          prescribe("b-crunch", "crunch", [work(3, 15, null)]),
        ]),
      ]),
    ],
  });
  expect(written.setsPerMuscle.chest).toBe(8);
  expect(written.setsPerMuscle.legs).toBe(3);
  expect(written.setsPerMuscle.abs).toBe(3);
  expect(written.volumeStep.chest).toEqual({ add: 2, reason: "grow" });
  expect(written.volumeStep.back).toEqual({ add: 4, reason: "grow" });
  expect(written.volumeStep.legs).toEqual(hold);
  expect(written.volumeStep.abs).toEqual(hold);
});

it("stops a stalled main Exercise, a full target, and a pair that cannot take the step", () => {
  const bench = ex({ id: "bench", primaryMuscle: "chest" });
  const row = ex({ id: "row", primaryMuscle: "back" });
  const stalledPlan = program("p", [bench, row], [
    session("a", "A", [
      prescribe("a-bench", "bench", [work(4, { min: 8, max: 12 }, 40)], { main: true }),
      prescribe("a-row", "row", [work(4, { min: 8, max: 12 }, 40)], { main: true }),
    ]),
  ]);
  const stalled = run({
    asOf: "2026-06-01",
    catalogue: [bench, row],
    programs: [stalledPlan],
    current: { programId: "p" },
    log: {
      records: [
        logRecord("w1", "2026-05-01", "p", "a", [
          logEntry("a-bench", "bench", [performed(50, 10), performed(50, 10), performed(50, 10), performed(50, 10)]),
          logEntry("a-row", "row", [performed(40, 10), performed(40, 10), performed(40, 10), performed(40, 10)]),
        ]),
        logRecord("w2", "2026-05-08", "p", "a", [
          logEntry("a-bench", "bench", [performed(50, 8), performed(50, 8), performed(50, 8), performed(50, 8)]),
          logEntry("a-row", "row", [performed(40, 12), performed(40, 12), performed(40, 12), performed(40, 12)]),
        ]),
      ],
      exercises: [],
    },
  });
  expect(stalled.volumeStep.chest).toEqual({ add: 0, reason: "stall" });
  expect(stalled.volumeStep.back).toEqual({ add: 4, reason: "grow" });

  const full = ex({ id: "chest", primaryMuscle: "chest" });
  const atTarget = run({
    asOf: "2026-06-01",
    catalogue: [full],
    current: { programId: "p" },
    programs: [program("p", [full], [session("a", "A", [prescribe("a-chest", "chest", [work(12, { min: 8, max: 12 }, 40)])])])],
  });
  expect(atTarget.setsPerMuscle.chest).toBe(12);
  expect(atTarget.volumeStep.chest).toEqual({ add: 0, reason: "fits" });

  const filler = ex({ id: "filler", primaryMuscle: "front-delts" });
  const packed = (fillerSets: number) =>
    run({
      asOf: "2026-06-01",
      catalogue: [full, filler],
      current: { programId: "p" },
      programs: [
        program("p", [full, filler], [
          session("a", "A", [
            prescribe("a-filler", "filler", [work(fillerSets, 12, 5)]),
            prescribe("a-chest", "chest", [work(4, { min: 8, max: 12 }, 40)]),
          ]),
        ]),
      ],
    });
  expect(packed(50).setsPerMuscle.chest).toBe(4);
  expect(packed(50).volumeStep.chest).toEqual({ add: 4, reason: "grow" });
  expect(packed(54).volumeStep.chest).toEqual({ add: 0, reason: "fits" });
});

it("uses a 5th isolation set before cutting, and does not give that set to a compound", () => {
  const chest = ex({ id: "chest", primaryMuscle: "chest" });
  const biceps = ex({ id: "biceps", primaryMuscle: "biceps", kind: "isolation", equipment: "dumbbell" });
  const fillers = [1, 2, 3, 4, 5].map((index) => ex({ id: `filler-${index}`, primaryMuscle: "front-delts" }));
  const exercises = [chest, biceps, ...fillers];
  const side = (label: string) =>
    session(label.toLowerCase(), label, [
      prescribe(`${label}-chest`, "chest", [work(4, { min: 8, max: 12 }, 40)]),
      prescribe(`${label}-biceps`, "biceps", [work(4, { min: 12, max: 20 }, 8)]),
      ...fillers.map((filler, index) => prescribe(`${label}-f${index}`, filler.id, [work(1, 12, 4)])),
    ]);
  const written = run({
    asOf: "2026-06-01",
    catalogue: exercises,
    current: { programId: "p" },
    programs: [program("p", exercises, [side("A"), side("B")])],
  });
  expect(written.setsPerMuscle.chest).toBe(8);
  expect(written.setsPerMuscle.biceps).toBe(8);
  expect(written.volumeStep.chest).toEqual({ add: 0, reason: "fits" });
  expect(written.volumeStep.biceps).toEqual({ add: 2, reason: "grow" });

  const short = run({
    asOf: "2026-06-01",
    catalogue: exercises,
    current: { programId: "p" },
    programs: [
      program("p", exercises, [
        session("a", "A", [
          prescribe("a-biceps", "biceps", [work(4, { min: 12, max: 20 }, 8)]),
          ...fillers.map((filler, index) => prescribe(`a-f${index}`, filler.id, [work(1, 12, 4)])),
          prescribe("a-extra", "chest", [work(1, { min: 8, max: 12 }, 20)]),
        ]),
      ]),
    ],
  });
  expect(short.setsPerMuscle.biceps).toBe(4);
  expect(short.volumeStep.biceps).toEqual({ add: 0, reason: "fits" });
});

it("marks a Deload due at 3 stalled main Exercises and not at 2", () => {
  const bench = ex({ id: "bench", primaryMuscle: "chest" });
  const row = ex({ id: "row", primaryMuscle: "back" });
  const press = ex({ id: "press", primaryMuscle: "side-delts", kind: "isolation", equipment: "dumbbell" });
  const curl = ex({ id: "curl", primaryMuscle: "biceps", kind: "isolation" });
  const exercises = [bench, row, press, curl];
  const build = (thirdStalled: boolean) => {
    const plan = program("p", exercises, [
      session("a", "A", [
        prescribe("a-bench", "bench", [work(1, { min: 8, max: 12 }, 40)], { main: true }),
        prescribe("a-row", "row", [work(1, { min: 8, max: 12 }, 40)], { main: true }),
        prescribe("a-press", "press", [work(1, { min: 12, max: 20 }, 6)], { main: true }),
        prescribe("a-curl", "curl", [work(2, { min: 12, max: 20 }, 10)]),
      ]),
    ]);
    return run({
      asOf: "2026-06-01",
      catalogue: exercises,
      programs: [plan],
      current: { programId: "p" },
      log: {
        records: [
          logRecord("w1", "2026-05-01", "p", "a", [
            logEntry("a-bench", "bench", [performed(50, 10)]),
            logEntry("a-row", "row", [performed(40, 10)]),
            logEntry("a-press", "press", [performed(6, 15)]),
          ]),
          logRecord("w2", "2026-05-08", "p", "a", [
            logEntry("a-bench", "bench", [performed(50, 8)]),
            logEntry("a-row", "row", [performed(40, 8)]),
            logEntry("a-press", "press", [performed(thirdStalled ? 6 : 8, 12)]),
          ]),
        ],
        exercises: [],
      },
    });
  };

  const two = build(false);
  expect(two.stalledMainIds).toEqual(["bench", "row"]);
  expect(two.deloadDue).toBe(false);
  expect(two.volumeStep.chest).toEqual({ add: 0, reason: "stall" });
  expect(two.volumeStep.biceps).toEqual({ add: 4, reason: "grow" });
  expect(two.volumeStep.legs).toEqual(hold);

  const three = build(true);
  expect(three.stalledMainIds).toEqual(["bench", "row", "press"]);
  expect(three.deloadDue).toBe(true);
  expect(three.volumeStep.chest).toEqual({ add: 0, reason: "deload" });
  expect(three.volumeStep.biceps).toEqual({ add: 0, reason: "deload" });
  expect(three.volumeStep["side-delts"]).toEqual({ add: 0, reason: "deload" });
  expect(three.volumeStep.legs).toEqual(hold);
});

it("lists every pain reason in the current Program", () => {
  const squat = ex({ id: "squat", primaryMuscle: "legs" });
  const row = ex({ id: "row", primaryMuscle: "back" });
  const plan = program("p", [squat, row], [session("a", "A", []), session("b", "B", [])]);
  const written = run({
    asOf: "2026-04-01",
    catalogue: [squat, row],
    programs: [plan, program("other", [squat], [session("a", "A", [])])],
    current: { programId: "p" },
    log: {
      records: [
        logRecord("p1", "2026-03-01", "p", "a", [
          logEntry("a-squat", "squat", [performed(80, 10)], { reason: { kind: "pain", place: "knee" } }),
          logEntry("a-row", "row", [performed(40, 10)]),
        ]),
        logRecord("p2", "2026-03-08", "p", "b", [
          logEntry("b-row", "row", [performed(40, 8)], { reason: { kind: "pain" } }),
        ]),
        logRecord("old", "2026-02-01", "other", "a", [
          logEntry("a-squat", "squat", [performed(70, 10)], { reason: { kind: "pain", place: "shoulder" } }),
        ]),
      ],
      exercises: [],
    },
  });
  expect(written.pain).toEqual([
    { exerciseId: "squat", date: "2026-03-01", workoutId: "a", place: "knee" },
    { exerciseId: "row", date: "2026-03-08", workoutId: "b" },
  ]);
});

it("writes the report from the report command", () => {
  const bench = ex({ id: "bench" });
  const dir = mkdtempSync(path.join(tmpdir(), "gym-report-cli-"));
  const programsDir = path.join(dir, "programs");
  mkdirSync(programsDir);
  const plan = program("p", [bench], [session("a", "A", [prescribe("a-bench", "bench", [work(1, 8, 40)])])]);
  writeFileSync(path.join(programsDir, "p.json"), JSON.stringify(plan));
  writeFileSync(path.join(dir, "catalogue.json"), JSON.stringify([bench]));
  writeFileSync(path.join(dir, "trainer-weights.json"), JSON.stringify({ rows: [] }));
  writeFileSync(path.join(dir, "current.json"), JSON.stringify({ programId: "p" }));
  writeFileSync(
    path.join(dir, "log.json"),
    JSON.stringify({
      records: [logRecord("only", "2026-01-01", "p", "a", [logEntry("a-bench", "bench", [performed(40, 8)])])],
      exercises: [],
    }),
  );
  const outPath = path.join(dir, "report.json");
  const result = spawnSync(
    "pnpm",
    [
      "run",
      "report",
      "--",
      "--log",
      path.join(dir, "log.json"),
      "--programs",
      programsDir,
      "--current",
      path.join(dir, "current.json"),
      "--catalogue",
      path.join(dir, "catalogue.json"),
      "--weights",
      path.join(dir, "trainer-weights.json"),
      "--out",
      outPath,
      "--as-of",
      "2026-02-01",
    ],
    { cwd: packageRoot, encoding: "utf8" },
  );
  expect(result.status, result.stderr).toBe(0);
  const written = JSON.parse(readFileSync(outPath, "utf8")) as LogReport;
  expect(written.workoutsPerWeek).toBe(1);
  expect(exerciseReport(written, "bench").source).toBe("log");
});
