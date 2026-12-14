import { FORMAT_VERSION, type LogDocument, type LogEntry, type LogSet, type LoggedFigures } from "./format.js";

function workingSet(figures: LoggedFigures): LogSet {
  return { role: "working", ...figures };
}

const entries: LogEntry[] = [
  {
    prescriptionId: "a1-bench",
    exerciseId: "bench",
    skipped: false,
    sets: [
      workingSet({ prefilledWeight: 55, prefilledReps: 10, actualWeight: 55, actualReps: 10, skipped: false }),
      workingSet({ prefilledWeight: 55, prefilledReps: 10, actualWeight: 55, actualReps: 10, skipped: false }),
      workingSet({ prefilledWeight: 55, prefilledReps: 9, actualWeight: 55, actualReps: 8, skipped: false }),
    ],
  },
  {
    prescriptionId: "a1-pulldown",
    exerciseId: "gravitron",
    replacedPrescriptionId: "a1-pulldown",
    skipped: false,
    sets: [
      workingSet({ prefilledWeight: 30, prefilledReps: 10, actualWeight: 30, actualReps: 10, skipped: false }),
      workingSet({ prefilledWeight: 30, prefilledReps: 10, actualWeight: 30, actualReps: 10, skipped: false }),
      workingSet({ prefilledWeight: 30, prefilledReps: 10, actualWeight: 30, actualReps: 10, skipped: false }),
      workingSet({ prefilledWeight: 30, prefilledReps: 8, actualWeight: 30, actualReps: 8, skipped: false }),
    ],
  },
  {
    prescriptionId: "a1-leg_press",
    exerciseId: "leg_press",
    skipped: false,
    reason: { kind: "pain", place: "knee" },
    sets: [
      workingSet({ prefilledWeight: 80, prefilledReps: 15, actualWeight: 80, actualReps: 15, skipped: false }),
      workingSet({ prefilledWeight: 80, prefilledReps: 15, actualWeight: 80, actualReps: 15, skipped: false }),
      workingSet({ prefilledWeight: 80, prefilledReps: 14, actualWeight: null, actualReps: null, skipped: true }),
    ],
  },
  {
    prescriptionId: "a1-lateral",
    exerciseId: "lateral",
    skipped: false,
    sets: [
      workingSet({ prefilledWeight: 6, prefilledReps: 15, actualWeight: 7, actualReps: 15, skipped: false }),
      workingSet({ prefilledWeight: 6, prefilledReps: 15, actualWeight: 7, actualReps: 15, skipped: false }),
      workingSet({ prefilledWeight: 6, prefilledReps: 14, actualWeight: 7, actualReps: 14, skipped: false }),
    ],
  },
  {
    prescriptionId: "a1-pushdown",
    exerciseId: "pushdown",
    skipped: false,
    sets: [
      workingSet({ prefilledWeight: 20, prefilledReps: 15, actualWeight: 20, actualReps: 15, skipped: false }),
      workingSet({ prefilledWeight: 20, prefilledReps: 13, actualWeight: 20, actualReps: 13, skipped: false }),
      workingSet({ prefilledWeight: 20, prefilledReps: 12, actualWeight: 20, actualReps: 12, skipped: false }),
      {
        role: "drop",
        parentSetIndex: 2,
        prefilledWeight: 10,
        prefilledReps: 10,
        actualWeight: 10,
        actualReps: 10,
        skipped: false,
      },
    ],
  },
  {
    prescriptionId: "a1-incline_curl",
    exerciseId: "incline_curl",
    skipped: false,
    sets: [
      workingSet({ prefilledWeight: null, prefilledReps: 12, actualWeight: 8, actualReps: 12, skipped: false }),
      workingSet({ prefilledWeight: null, prefilledReps: 12, actualWeight: 8, actualReps: 12, skipped: false }),
      workingSet({ prefilledWeight: null, prefilledReps: 12, actualWeight: 8, actualReps: 12, skipped: false }),
    ],
  },
  {
    prescriptionId: "a1-crunch",
    exerciseId: "crunch",
    skipped: false,
    sets: [
      workingSet({ prefilledWeight: null, prefilledReps: 20, actualWeight: null, actualReps: 20, skipped: false }),
      workingSet({ prefilledWeight: null, prefilledReps: 20, actualWeight: null, actualReps: 20, skipped: false }),
      workingSet({ prefilledWeight: null, prefilledReps: 20, actualWeight: null, actualReps: 20, skipped: false }),
    ],
  },
];

export const sampleLog: LogDocument = {
  version: FORMAT_VERSION,
  id: "log-1",
  date: "2026-12-02",
  programId: "program-1",
  workoutId: "a1",
  lap: 1,
  entries,
};
