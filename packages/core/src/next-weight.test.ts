import { FORMAT_VERSION, type Effort, type Exercise, type LogDocument, type LogEntry, type ProgramDocument, type SetGroup } from "./format.js";
import type { NextWeightContext } from "./next-weight.js";
import { exerciseStalled, isBetterResult, nextWeight, roundWeightDown } from "./next-weight.js";
import { expect, it } from "vitest";

const rir = (min: number, max: number): Effort => ({ kind: "rir", min, max });

function exercise(partial: Partial<Exercise> & Pick<Exercise, "id" | "equipment">): Exercise {
  return {
    name: partial.id,
    otherNames: [],
    kind: "compound",
    primaryMuscle: "test",
    helperMuscles: [],
    muscleGroup: "chest",
    perSide: false,
    kneeBanned: false,
    repsOnly: false,
    unchecked: false,
    ...partial,
  };
}

const barbell = exercise({ id: "bench", equipment: "barbell" });
const benchWeightRange = { min: 50, max: 100 };
const dumbbell = exercise({ id: "lat_raise", equipment: "dumbbell" });
const gravitron = exercise({ id: "gravitron", equipment: "assisted" });
const pulldown = exercise({ id: "pulldown", equipment: "pin-stack" });
const bodyweight = exercise({ id: "pushup", equipment: "bodyweight", repsOnly: true });
const crunch = exercise({ id: "crunch", equipment: "bodyweight" });

const working = (count: number, reps: SetGroup extends never ? never : number | { min: number; max: number }, weight: number | { min: number; max: number } | null, effort: Effort = rir(1, 2)): SetGroup => ({
  count,
  reps,
  weight,
  role: "working",
  effort,
});

const warmUp = (reps: number, weight: number): SetGroup => ({
  count: 1,
  reps,
  weight,
  role: "warm-up",
});

function logEntry(
  prescriptionId: string,
  exerciseId: string,
  sets: LogEntry["sets"],
  extra: Partial<LogEntry> = {},
): LogEntry {
  return { prescriptionId, exerciseId, skipped: false, sets, ...extra };
}

function workoutLog(
  id: string,
  date: string,
  workoutId: string,
  entries: LogEntry[],
  lap = 1,
): LogDocument {
  return {
    version: FORMAT_VERSION,
    id,
    date,
    programId: "p1",
    workoutId,
    lap,
    entries,
  };
}

function program(workouts: ProgramDocument["workouts"]): ProgramDocument {
  return {
    version: FORMAT_VERSION,
    id: "p1",
    name: "Test",
    writtenOn: "2026-01-01",
    exercises: [barbell, dumbbell, gravitron, pulldown, bodyweight, crunch],
    workouts,
  };
}

function workingSet(
  prefilledWeight: number | null,
  prefilledReps: number | null,
  actualWeight: number | null,
  actualReps: number | null,
) {
  return {
    role: "working" as const,
    prefilledWeight,
    prefilledReps,
    actualWeight,
    actualReps,
    skipped: false,
  };
}

const cases = [
  {
    name: "+1 rep below top at same weight",
    exercise: barbell,
    setGroups: [working(3, { min: 8, max: 12 }, benchWeightRange)],
    history: [
      workoutLog("l1", "2026-11-01", "a1", [
        logEntry("a1-bench", "bench", [
          workingSet(55, 10, 55, 10),
          workingSet(55, 10, 55, 10),
          workingSet(55, 9, 55, 8),
        ]),
      ]),
    ],
    workouts: program([
      {
        id: "a1",
        label: "A",
        prescriptions: [{ id: "a1-bench", exerciseId: "bench", setGroups: [working(3, { min: 8, max: 12 }, benchWeightRange)] }],
      },
    ]).workouts,
    expectWorking: [{ weight: 55, reps: 11 }, { weight: 55, reps: 11 }, { weight: 55, reps: 9 }],
  },
  {
    name: "weight step when every set at top",
    exercise: barbell,
    setGroups: [working(3, { min: 8, max: 12 }, benchWeightRange)],
    history: [
      workoutLog("l1", "2026-11-01", "a1", [
        logEntry("a1-bench", "bench", [
          workingSet(55, 12, 55, 12),
          workingSet(55, 12, 55, 12),
          workingSet(55, 12, 55, 12),
        ]),
      ]),
    ],
    workouts: program([
      {
        id: "a1",
        label: "A",
        prescriptions: [{ id: "a1-bench", exerciseId: "bench", setGroups: [working(3, { min: 8, max: 12 }, benchWeightRange)] }],
      },
    ]).workouts,
    expectWorking: [
      { weight: 57.5, reps: 8 },
      { weight: 57.5, reps: 8 },
      { weight: 57.5, reps: 8 },
    ],
  },
  {
    name: "same weight once after missed step, then step back",
    exercise: barbell,
    setGroups: [working(2, { min: 8, max: 12 }, benchWeightRange)],
    history: [
      workoutLog("l1", "2026-11-01", "a1", [
        logEntry("a1-bench", "bench", [
          workingSet(55, 12, 55, 12),
          workingSet(55, 12, 55, 12),
        ]),
      ]),
      workoutLog("l2", "2026-11-08", "a2", [
        logEntry("a2-bench", "bench", [
          workingSet(57.5, 8, 57.5, 7),
          workingSet(57.5, 8, 57.5, 8),
        ]),
      ]),
      workoutLog("l3", "2026-11-15", "a3", [
        logEntry("a3-bench", "bench", [
          workingSet(57.5, 8, 57.5, 7),
          workingSet(57.5, 8, 57.5, 7),
        ]),
      ]),
    ],
    workouts: program([
      { id: "a1", label: "A", prescriptions: [{ id: "a1-bench", exerciseId: "bench", setGroups: [working(2, { min: 8, max: 12 }, benchWeightRange)] }] },
      { id: "a2", label: "A", prescriptions: [{ id: "a2-bench", exerciseId: "bench", setGroups: [working(2, { min: 8, max: 12 }, benchWeightRange)] }] },
      { id: "a3", label: "A", prescriptions: [{ id: "a3-bench", exerciseId: "bench", setGroups: [working(2, { min: 8, max: 12 }, benchWeightRange)] }] },
    ]).workouts,
    expectWorking: [
      { weight: 55, reps: 8 },
      { weight: 55, reps: 8 },
    ],
  },
  {
    name: "top plus 2 after step back before next weight step",
    exercise: barbell,
    setGroups: [working(2, { min: 8, max: 15 }, { min: 45, max: 80 })],
    history: [
      workoutLog("l1", "2026-11-01", "a1", [
        logEntry("a1-bench", "bench", [workingSet(50, 15, 50, 15), workingSet(50, 15, 50, 15)]),
      ]),
      workoutLog("l2", "2026-11-08", "a2", [
        logEntry("a2-bench", "bench", [workingSet(52.5, 8, 52.5, 7), workingSet(52.5, 8, 52.5, 8)]),
      ]),
      workoutLog("l3", "2026-11-15", "a3", [
        logEntry("a3-bench", "bench", [workingSet(52.5, 8, 52.5, 7), workingSet(52.5, 8, 52.5, 7)]),
      ]),
      workoutLog("l4", "2026-11-22", "a4", [
        logEntry("a4-bench", "bench", [workingSet(50, 17, 50, 17), workingSet(50, 16, 50, 16)]),
      ]),
    ],
    workouts: program([
      { id: "a1", label: "A", prescriptions: [{ id: "a1-bench", exerciseId: "bench", setGroups: [working(2, { min: 8, max: 15 }, { min: 45, max: 80 })] }] },
      { id: "a2", label: "A", prescriptions: [{ id: "a2-bench", exerciseId: "bench", setGroups: [working(2, { min: 8, max: 15 }, { min: 45, max: 80 })] }] },
      { id: "a3", label: "A", prescriptions: [{ id: "a3-bench", exerciseId: "bench", setGroups: [working(2, { min: 8, max: 15 }, { min: 45, max: 80 })] }] },
      { id: "a4", label: "A", prescriptions: [{ id: "a4-bench", exerciseId: "bench", setGroups: [working(2, { min: 8, max: 15 }, { min: 45, max: 80 })] }] },
    ]).workouts,
    expectWorking: [{ weight: 50, reps: 17 }, { weight: 50, reps: 17 }],
  },
  {
    name: "range with no history shows bottom of range",
    exercise: barbell,
    setGroups: [working(2, { min: 8, max: 12 }, { min: 40, max: 50 })],
    history: [],
    workouts: program([{ id: "a1", label: "A", prescriptions: [{ id: "a1-bench", exerciseId: "bench", setGroups: [working(2, { min: 8, max: 12 }, { min: 40, max: 50 })] }] }])
      .workouts,
    expectWorking: [
      { weight: 40, reps: 8 },
      { weight: 40, reps: 8 },
    ],
  },
  {
    name: "empty weight and no history leaves set empty",
    exercise: dumbbell,
    setGroups: [working(2, 12, null)],
    history: [],
    workouts: program([{ id: "a1", label: "A", prescriptions: [{ id: "a1-curl", exerciseId: "lat_raise", setGroups: [working(2, 12, null)] }] }])
      .workouts,
    prescriptionId: "a1-curl",
    expectWorking: [
      { weight: null, reps: 12 },
      { weight: null, reps: 12 },
    ],
  },
  {
    name: "exact prescription figure kept for weight",
    exercise: dumbbell,
    setGroups: [working(3, { min: 12, max: 20 }, 6)],
    history: [
      workoutLog("l1", "2026-11-01", "a1", [
        logEntry("a1-lat", "lat_raise", [
          workingSet(6, 14, 6, 14),
          workingSet(6, 14, 6, 14),
          workingSet(6, 14, 6, 14),
        ]),
      ]),
    ],
    workouts: program([{ id: "a1", label: "A", prescriptions: [{ id: "a1-lat", exerciseId: "lat_raise", setGroups: [working(3, { min: 12, max: 20 }, 6)] }] }])
      .workouts,
    prescriptionId: "a1-lat",
    expectWorking: [
      { weight: 6, reps: 15 },
      { weight: 6, reps: 15 },
      { weight: 6, reps: 15 },
    ],
  },
  {
    name: "deload workout skipped for progression",
    exercise: barbell,
    setGroups: [working(1, { min: 8, max: 12 }, benchWeightRange)],
    history: [
      workoutLog("l1", "2026-11-01", "a1", [logEntry("a1-bench", "bench", [workingSet(55, 10, 55, 10)])]),
      workoutLog("l2", "2026-11-08", "d1", [logEntry("d1-bench", "bench", [workingSet(55, 6, 55, 6)])]),
    ],
    workouts: program([
      { id: "a1", label: "A", prescriptions: [{ id: "a1-bench", exerciseId: "bench", setGroups: [working(1, { min: 8, max: 12 }, benchWeightRange)] }] },
      { id: "d1", label: "A", deload: true, prescriptions: [{ id: "d1-bench", exerciseId: "bench", setGroups: [working(1, { min: 8, max: 12 }, benchWeightRange)] }] },
    ]).workouts,
    expectWorking: [{ weight: 55, reps: 11 }],
  },
  {
    name: "pain reason excludes workout",
    exercise: barbell,
    setGroups: [working(1, { min: 8, max: 12 }, benchWeightRange)],
    history: [
      workoutLog("l1", "2026-11-01", "a1", [logEntry("a1-bench", "bench", [workingSet(55, 10, 55, 10)])]),
      workoutLog("l2", "2026-11-08", "a2", [
        logEntry(
          "a2-bench",
          "bench",
          [{ role: "working", prefilledWeight: 55, prefilledReps: 11, actualWeight: null, actualReps: null, skipped: true }],
          { reason: { kind: "pain", place: "shoulder" } },
        ),
      ]),
    ],
    workouts: program([
      { id: "a1", label: "A", prescriptions: [{ id: "a1-bench", exerciseId: "bench", setGroups: [working(1, { min: 8, max: 12 }, benchWeightRange)] }] },
      { id: "a2", label: "A", prescriptions: [{ id: "a2-bench", exerciseId: "bench", setGroups: [working(1, { min: 8, max: 12 }, benchWeightRange)] }] },
    ]).workouts,
    expectWorking: [{ weight: 55, reps: 11 }],
  },
  {
    name: "skipped set excludes workout",
    exercise: barbell,
    setGroups: [working(2, { min: 8, max: 12 }, benchWeightRange)],
    history: [
      workoutLog("l1", "2026-11-01", "a1", [logEntry("a1-bench", "bench", [workingSet(55, 10, 55, 10), workingSet(55, 10, 55, 10)])]),
      workoutLog("l2", "2026-11-08", "a2", [
        logEntry("a2-bench", "bench", [
          workingSet(55, 11, 55, 11),
          { role: "working", prefilledWeight: 55, prefilledReps: 11, actualWeight: null, actualReps: null, skipped: true },
        ]),
      ]),
    ],
    workouts: program([
      { id: "a1", label: "A", prescriptions: [{ id: "a1-bench", exerciseId: "bench", setGroups: [working(2, { min: 8, max: 12 }, benchWeightRange)] }] },
      { id: "a2", label: "A", prescriptions: [{ id: "a2-bench", exerciseId: "bench", setGroups: [working(2, { min: 8, max: 12 }, benchWeightRange)] }] },
    ]).workouts,
    expectWorking: [{ weight: 55, reps: 11 }, { weight: 55, reps: 11 }],
  },
  {
    name: "short set without reason counts as miss after weight step",
    exercise: barbell,
    setGroups: [working(1, { min: 8, max: 12 }, benchWeightRange)],
    history: [
      workoutLog("l1", "2026-11-01", "a1", [logEntry("a1-bench", "bench", [workingSet(55, 12, 55, 12)])]),
      workoutLog("l2", "2026-11-08", "a2", [logEntry("a2-bench", "bench", [workingSet(57.5, 8, 57.5, 7)])]),
    ],
    workouts: program([
      { id: "a1", label: "A", prescriptions: [{ id: "a1-bench", exerciseId: "bench", setGroups: [working(1, { min: 8, max: 12 }, benchWeightRange)] }] },
      { id: "a2", label: "A", prescriptions: [{ id: "a2-bench", exerciseId: "bench", setGroups: [working(1, { min: 8, max: 12 }, benchWeightRange)] }] },
    ]).workouts,
    expectWorking: [{ weight: 57.5, reps: 8 }],
  },
  {
    name: "substitution result stays on exercise done",
    exercise: pulldown,
    setGroups: [working(2, { min: 8, max: 12 }, 30)],
    prescriptionId: "a1-pull",
    history: [
      workoutLog("l1", "2026-11-01", "a1", [
        logEntry("a1-pull", "gravitron", [workingSet(30, 10, 30, 10), workingSet(30, 10, 30, 10)], {
          replacedPrescriptionId: "a1-pull",
        }),
      ]),
    ],
    workouts: program([
      {
        id: "a1",
        label: "A",
        prescriptions: [{ id: "a1-pull", exerciseId: "pulldown", setGroups: [working(2, { min: 8, max: 12 }, 30)] }],
      },
    ]).workouts,
    expectWorking: [
      { weight: 30, reps: 8 },
      { weight: 30, reps: 8 },
    ],
  },
  {
    name: "substitution keeps prescription sets and reps with substituted history weights",
    exercise: pulldown,
    substitution: { substitutedExercise: gravitron },
    setGroups: [working(2, { min: 8, max: 12 }, 30)],
    prescriptionId: "a1-pull",
    history: [
      workoutLog("l1", "2026-11-01", "a1", [
        logEntry("a1-pull", "gravitron", [workingSet(30, 10, 30, 10), workingSet(30, 10, 30, 10)], {
          replacedPrescriptionId: "a1-pull",
        }),
      ]),
    ],
    workouts: program([
      {
        id: "a1",
        label: "A",
        prescriptions: [{ id: "a1-pull", exerciseId: "pulldown", setGroups: [working(2, { min: 8, max: 12 }, 30)] }],
      },
    ]).workouts,
    expectWorking: [{ weight: 30, reps: 11 }, { weight: 30, reps: 11 }],
  },
  {
    name: "substitution without substituted exercise history leaves weights empty and keeps prescription reps",
    exercise: pulldown,
    substitution: { substitutedExercise: gravitron },
    setGroups: [working(2, { min: 8, max: 12 }, 40)],
    prescriptionId: "a1-pull",
    history: [],
    workouts: program([
      {
        id: "a1",
        label: "A",
        prescriptions: [{ id: "a1-pull", exerciseId: "pulldown", setGroups: [working(2, { min: 8, max: 12 }, 40)] }],
      },
    ]).workouts,
    expectWorking: [
      { weight: null, reps: 8 },
      { weight: null, reps: 8 },
    ],
  },
  {
    name: "entries older than three months do not count",
    exercise: barbell,
    setGroups: [working(1, { min: 8, max: 12 }, benchWeightRange)],
    history: [
      workoutLog("l1", "2026-05-01", "a1", [logEntry("a1-bench", "bench", [workingSet(55, 12, 55, 12)])]),
    ],
    workouts: program([
      { id: "a1", label: "A", prescriptions: [{ id: "a1-bench", exerciseId: "bench", setGroups: [working(1, { min: 8, max: 12 }, benchWeightRange)] }] },
    ])
      .workouts,
    asOf: "2026-12-01",
    expectWorking: [{ weight: 50, reps: 8 }],
  },
  {
    name: "bodyweight adds first plate when all sets at top",
    exercise: crunch,
    setGroups: [working(2, { min: 15, max: 20 }, null)],
    prescriptionId: "a1-crunch",
    history: [
      workoutLog("l1", "2026-11-01", "a1", [
        logEntry("a1-crunch", "crunch", [workingSet(null, 20, null, 20), workingSet(null, 20, null, 20)]),
      ]),
    ],
    workouts: program([{ id: "a1", label: "A", prescriptions: [{ id: "a1-crunch", exerciseId: "crunch", setGroups: [working(2, { min: 15, max: 20 }, null)] }] }])
      .workouts,
    expectWorking: [
      { weight: 2.5, reps: 15 },
      { weight: 2.5, reps: 15 },
    ],
  },
  {
    name: "reps-only grows until 20 then stops",
    exercise: bodyweight,
    setGroups: [working(1, { min: 15, max: 20 }, null)],
    prescriptionId: "a1-push",
    history: [
      workoutLog("l1", "2026-11-01", "a1", [logEntry("a1-push", "pushup", [workingSet(null, 20, null, 20)])]),
    ],
    workouts: program([{ id: "a1", label: "A", prescriptions: [{ id: "a1-push", exerciseId: "pushup", setGroups: [working(1, { min: 15, max: 20 }, null)] }] }])
      .workouts,
    expectWorking: [{ weight: null, reps: 20 }],
  },
  {
    name: "assisted machine steps down",
    exercise: gravitron,
    setGroups: [working(1, { min: 10, max: 12 }, { min: 20, max: 50 })],
    prescriptionId: "a1-grav",
    history: [
      workoutLog("l1", "2026-11-01", "a1", [logEntry("a1-grav", "gravitron", [workingSet(35, 12, 35, 12)])]),
    ],
    workouts: program([
      {
        id: "a1",
        label: "A",
        prescriptions: [{ id: "a1-grav", exerciseId: "gravitron", setGroups: [working(1, { min: 10, max: 12 }, { min: 20, max: 50 })] }],
      },
    ])
      .workouts,
    expectWorking: [{ weight: 30, reps: 10 }],
  },
  {
    name: "dumbbell rounding includes step change above 10 kg",
    exercise: dumbbell,
    setGroups: [working(1, { min: 8, max: 12 }, { min: 5, max: 15 })],
    prescriptionId: "a1-db",
    history: [
      workoutLog("l1", "2026-11-01", "a1", [logEntry("a1-db", "lat_raise", [workingSet(9, 12, 9, 12)])]),
    ],
    workouts: program([
      {
        id: "a1",
        label: "A",
        prescriptions: [{ id: "a1-db", exerciseId: "lat_raise", setGroups: [working(1, { min: 8, max: 12 }, { min: 5, max: 15 })] }],
      },
    ])
      .workouts,
    expectWorking: [{ weight: 10, reps: 8 }],
  },
  {
    name: "drop is 25% below parent rounded down",
    exercise: dumbbell,
    setGroups: [working(1, { min: 8, max: 12 }, 12)],
    drops: [{ weight: null, reps: null }],
    prescriptionId: "a1-db",
    history: [],
    workouts: program([
      {
        id: "a1",
        label: "A",
        prescriptions: [{ id: "a1-db", exerciseId: "lat_raise", setGroups: [working(1, { min: 8, max: 12 }, 12)], drops: [{ weight: null, reps: null }] }],
      },
    ]).workouts,
    expectWorking: [{ weight: 12, reps: 8 }],
    expectDrops: [{ weight: 9, reps: null }],
  },
  {
    name: "superset half compared only within same superset",
    exercise: dumbbell,
    setGroups: [working(1, { min: 12, max: 15 }, 5)],
    superset: "ss1",
    prescriptionId: "a1-a",
    history: [
      workoutLog("l1", "2026-11-01", "a1", [
        logEntry("a1-a", "lat_raise", [workingSet(5, 12, 5, 12)], {}),
        logEntry("a1-b", "lat_raise", [workingSet(6, 12, 6, 12)], {}),
      ]),
      workoutLog("l2", "2026-11-08", "a2", [logEntry("a2-a", "lat_raise", [workingSet(5, 14, 5, 14)])]),
    ],
    workouts: program([
      {
        id: "a1",
        label: "A",
        prescriptions: [
          { id: "a1-a", exerciseId: "lat_raise", setGroups: [working(1, { min: 12, max: 15 }, 5)], superset: "ss1" },
          { id: "a1-b", exerciseId: "lat_raise", setGroups: [working(1, { min: 12, max: 15 }, 6)] },
        ],
      },
      {
        id: "a2",
        label: "A",
        prescriptions: [{ id: "a2-a", exerciseId: "lat_raise", setGroups: [working(1, { min: 12, max: 15 }, 5)], superset: "ss1" }],
      },
    ]).workouts,
    expectWorking: [{ weight: 5, reps: 15 }],
  },
  {
    name: "two warm-up groups from working weight",
    exercise: barbell,
    setGroups: [warmUp(20, 20), warmUp(12, 40), working(1, { min: 8, max: 12 }, 60)],
    history: [],
    workouts: program([
      {
        id: "a1",
        label: "A",
        prescriptions: [
          {
            id: "a1-bench",
            exerciseId: "bench",
            setGroups: [warmUp(20, 20), warmUp(12, 40), working(1, { min: 8, max: 12 }, 60)],
          },
        ],
      },
    ]).workouts,
    expectWarmUps: [{ weight: 20, reps: 20 }, { weight: 40, reps: 12 }],
    expectWorking: [{ weight: 60, reps: 8 }],
  },
  {
    name: "one warm-up group shows only seventy percent set",
    exercise: barbell,
    setGroups: [warmUp(12, 40), working(1, { min: 8, max: 12 }, 60)],
    history: [],
    workouts: program([
      { id: "a1", label: "A", prescriptions: [{ id: "a1-bench", exerciseId: "bench", setGroups: [warmUp(12, 40), working(1, { min: 8, max: 12 }, 60)] }] },
    ]).workouts,
    expectWarmUps: [{ weight: 40, reps: 12 }],
    expectWorking: [{ weight: 60, reps: 8 }],
  },
  {
    name: "ladder on equal sets becomes the next target shape",
    exercise: barbell,
    setGroups: [working(3, { min: 8, max: 12 }, benchWeightRange)],
    prescriptionId: "a1-bench",
    history: [
      workoutLog("l1", "2026-11-01", "a1", [
        logEntry("a1-bench", "bench", [
          workingSet(55, 10, 55, 10),
          workingSet(55, 11, 55, 11),
          workingSet(55, 12, 55, 12),
        ]),
      ]),
    ],
    workouts: program([
      {
        id: "a1",
        label: "A",
        prescriptions: [{ id: "a1-bench", exerciseId: "bench", setGroups: [working(3, { min: 8, max: 12 }, benchWeightRange)] }],
      },
    ]).workouts,
    expectWorking: [
      { weight: 57.5, reps: 10 },
      { weight: 57.5, reps: 11 },
      { weight: 57.5, reps: 12 },
    ],
  },
  {
    name: "ladder steps as a whole",
    exercise: barbell,
    setGroups: [
      working(1, { min: 8, max: 10 }, { min: 20, max: 40 }, rir(1, 2)),
      working(1, { min: 10, max: 12 }, { min: 20, max: 40 }, rir(1, 2)),
      working(1, { min: 12, max: 15 }, { min: 20, max: 40 }, rir(1, 2)),
    ],
    prescriptionId: "b1-curl",
    history: [
      workoutLog("l1", "2026-11-01", "b1", [
        logEntry("b1-curl", "bench", [
          workingSet(25, 10, 25, 10),
          workingSet(25, 12, 25, 12),
          workingSet(25, 15, 25, 15),
        ]),
      ]),
    ],
    workouts: program([
      {
        id: "b1",
        label: "B",
        prescriptions: [
          {
            id: "b1-curl",
            exerciseId: "bench",
            setGroups: [
              working(1, { min: 8, max: 10 }, { min: 20, max: 40 }, rir(1, 2)),
              working(1, { min: 10, max: 12 }, { min: 20, max: 40 }, rir(1, 2)),
              working(1, { min: 12, max: 15 }, { min: 20, max: 40 }, rir(1, 2)),
            ],
          },
        ],
      },
    ]).workouts,
    expectWorking: [
      { weight: 27.5, reps: 8 },
      { weight: 27.5, reps: 10 },
      { weight: 27.5, reps: 12 },
    ],
  },
];

for (const c of cases) {
  it(c.name, () => {
    const context: NextWeightContext = {
      exercise: c.exercise,
      setGroups: c.setGroups,
      prescriptionId: c.prescriptionId ?? "a1-bench",
    };
    if (c.drops) context.drops = c.drops;
    if (c.superset) context.superset = c.superset;
    if ("substitution" in c && c.substitution) context.substitution = c.substitution;

    const targets = nextWeight(
      context,
      {
        log: c.history,
        programs: [program(c.workouts)],
        exercises: [barbell, dumbbell, gravitron, pulldown, bodyweight, crunch],
        asOf: c.asOf ?? "2026-12-01",
      },
    );
    expect(targets.working).toEqual(c.expectWorking);
    if (c.expectDrops) expect(targets.drops).toEqual(c.expectDrops);
    if (c.expectWarmUps) expect(targets.warmUps).toEqual(c.expectWarmUps);
  });
}

it("roundWeightDown snaps dumbbells to 1 kg then 2 kg steps", () => {
  expect(roundWeightDown(dumbbell, 9.9)).toBe(9);
  expect(roundWeightDown(dumbbell, 11)).toBe(10);
  expect(roundWeightDown(dumbbell, 13)).toBe(12);
});

it("stall test sees better weight", () => {
  expect(
    isBetterResult(
      barbell,
      { sets: [{ weight: 50, reps: 10 }] },
      { sets: [{ weight: 52.5, reps: 8 }] },
    ),
  ).toBe(true);
});

it("stall test sees more total reps at same weights", () => {
  expect(
    isBetterResult(
      barbell,
      { sets: [{ weight: 50, reps: 10 }, { weight: 50, reps: 10 }] },
      { sets: [{ weight: 50, reps: 11 }, { weight: 50, reps: 10 }] },
    ),
  ).toBe(true);
});

it("stall test sees neither", () => {
  expect(
    isBetterResult(
      barbell,
      { sets: [{ weight: 50, reps: 10 }] },
      { sets: [{ weight: 50, reps: 9 }] },
    ),
  ).toBe(false);
  expect(exerciseStalled(barbell, [{ sets: [{ weight: 50, reps: 9 }] }], { sets: [{ weight: 50, reps: 10 }] })).toBe(true);
  expect(exerciseStalled(barbell, [{ sets: [{ weight: 50, reps: 11 }] }], { sets: [{ weight: 50, reps: 10 }] })).toBe(false);
});

it("mapped unchecked exercise counts toward known exercise", () => {
  const unchecked = exercise({ id: "typed", equipment: "dumbbell", unchecked: true, mapsTo: "lat_raise" });
  const targets = nextWeight(
    {
      exercise: dumbbell,
      setGroups: [working(1, { min: 12, max: 15 }, 5)],
      prescriptionId: "a1-a",
    },
    {
      log: [
        workoutLog("l1", "2026-11-01", "a1", [logEntry("a1-a", "typed", [workingSet(5, 12, 5, 12)])]),
      ],
      programs: [
        program([{ id: "a1", label: "A", prescriptions: [{ id: "a1-a", exerciseId: "lat_raise", setGroups: [working(1, { min: 12, max: 15 }, 5)] }] }]),
      ],
      exercises: [dumbbell, unchecked],
      asOf: "2026-12-01",
    },
  );
  expect(targets.working).toEqual([{ weight: 5, reps: 13 }]);
});