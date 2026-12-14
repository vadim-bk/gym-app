import { expect, it } from "vitest";
import { check, sampleLog, sampleProgram } from "./index.js";

it("accepts the sample Program of eight Workouts alternating A and B", () => {
  const result = check(JSON.parse(JSON.stringify(sampleProgram)));

  expect(result.ok).toBe(true);
  if (!result.ok) return;
  expect("workouts" in result.document).toBe(true);
  if (!("workouts" in result.document)) return;

  expect(result.document.workouts.map((workout) => workout.label)).toEqual([
    "A",
    "B",
    "A",
    "B",
    "A",
    "B",
    "A",
    "B",
  ]);

  const workoutA = result.document.workouts[0];
  expect(workoutA).toBeDefined();
  if (!workoutA) return;

  expect(workoutA.prescriptions.map((prescription) => prescription.exerciseId)).toEqual([
    "bench",
    "pulldown",
    "leg_press",
    "lateral",
    "pushdown",
    "incline_curl",
    "crunch",
  ]);
  expect(workoutA.prescriptions.find((prescription) => prescription.exerciseId === "pulldown")?.alternatives).toContain(
    "gravitron",
  );

  const groups = workoutA.prescriptions.flatMap((prescription) => prescription.setGroups);
  expect(groups.some((group) => group.role === "warm-up")).toBe(true);
  expect(workoutA.prescriptions.filter((prescription) => prescription.superset === "shoulders-arms").length).toBe(2);
  expect(workoutA.prescriptions.some((prescription) => (prescription.drops?.length ?? 0) > 0)).toBe(true);
  expect(groups.some((group) => typeof group.reps === "object" && group.reps !== null)).toBe(true);
  expect(groups.some((group) => group.weight === null)).toBe(true);
  expect(result.document.exercises.some((exercise) => exercise.kneeBanned)).toBe(true);
});

it("accepts the sample Log record", () => {
  const result = check(JSON.parse(JSON.stringify(sampleLog)));

  expect(result.ok).toBe(true);
  if (!result.ok) return;
  expect("entries" in result.document).toBe(true);
  if (!("entries" in result.document)) return;

  const replaced = result.document.entries.find((entry) => entry.replacedPrescriptionId !== undefined);
  expect(replaced?.exerciseId).toBe("gravitron");
  expect(replaced?.replacedPrescriptionId).toBe("a1-pulldown");

  const painful = result.document.entries.find((entry) => entry.reason?.place === "knee");
  expect(painful?.sets.some((set) => set.skipped)).toBe(true);

  const drop = result.document.entries.flatMap((entry) => entry.sets).find((set) => set.role === "drop");
  expect(drop?.role).toBe("drop");
  if (drop?.role === "drop") expect(drop.parentSetIndex).toBe(2);
});

it("accepts a drop that names a weight and leaves reps out", () => {
  const program = JSON.parse(JSON.stringify(sampleProgram)) as {
    workouts: { prescriptions: { exerciseId: string; drops?: { weight: number }[] }[] }[];
  };
  const pushdown = program.workouts[0]?.prescriptions.find((prescription) => prescription.exerciseId === "pushdown");
  expect(pushdown?.drops).toBeDefined();
  if (!pushdown?.drops) return;
  pushdown.drops = [{ weight: 10 }];

  expect(check(program).ok).toBe(true);
});

it("rejects a wrong version and names the version field", () => {
  const result = check({ ...sampleProgram, version: 2 });

  expect(result.ok).toBe(false);
  if (result.ok) return;
  expect(result.message).toContain("version");
});

it("rejects a broken field and names that field", () => {
  const broken = JSON.parse(JSON.stringify(sampleProgram)) as { exercises: { name: string }[] };
  const exercise = broken.exercises[0];
  expect(exercise).toBeDefined();
  if (!exercise) return;
  exercise.name = "";

  const result = check(broken);

  expect(result.ok).toBe(false);
  if (result.ok) return;
  expect(result.message).toContain("name");
});
