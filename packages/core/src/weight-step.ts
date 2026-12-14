import type { Equipment, Exercise, WeightStep } from "./format.js";

export const DEFAULT_WEIGHT_STEPS: Record<Equipment, WeightStep> = {
  dumbbell: { kind: "split", untilKilograms: 10, belowKilograms: 1, aboveKilograms: 2 },
  barbell: { kind: "fixed", kilograms: 2.5 },
  smith: { kind: "fixed", kilograms: 2.5 },
  "plate-loaded": { kind: "fixed", kilograms: 2.5 },
  "pin-stack": { kind: "fixed", kilograms: 5 },
  cable: { kind: "fixed", kilograms: 2.5 },
  bodyweight: { kind: "fixed", kilograms: 2.5 },
  assisted: { kind: "fixed", kilograms: 5 },
};

export function weightStepsAt(
  exercise: Pick<Exercise, "equipment" | "weightStep">,
  atKilograms: number,
): { up: number; down: number } {
  const step = exercise.weightStep ?? DEFAULT_WEIGHT_STEPS[exercise.equipment];
  if (step.kind === "fixed") return { up: step.kilograms, down: step.kilograms };
  const up = atKilograms >= step.untilKilograms ? step.aboveKilograms : step.belowKilograms;
  const down = atKilograms > step.untilKilograms ? step.aboveKilograms : step.belowKilograms;
  return { up, down };
}
