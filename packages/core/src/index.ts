export { FORMAT_VERSION } from "./format.js";
export type {
  CheckFailure,
  CheckResult,
  CheckSuccess,
  Document,
  Drop,
  DropLogSet,
  Effort,
  Equipment,
  Exercise,
  ExerciseKind,
  LogDocument,
  LogEntry,
  LogSet,
  LoggedFigures,
  MovementPattern,
  MuscleGroup,
  PainPlace,
  PainReason,
  Prescription,
  ProgramDocument,
  Quantity,
  Schematic,
  SetGroup,
  WarmUpGroup,
  WeightStep,
  WorkingGroup,
  WorkingLogSet,
  Workout,
} from "./format.js";
export { check } from "./check.js";
export { DEFAULT_WEIGHT_STEPS, weightStepsAt } from "./weight-step.js";
export {
  exerciseStalled,
  isBetterResult,
  nextWeight,
  roundWeightDown,
  warmUpTargets,
} from "./next-weight.js";
export type { NextWeightContext, NextWeightOptions, NextWeightTargets, SetTarget, WorkoutResult, WorkingSetSnapshot } from "./next-weight.js";
export { sampleLog } from "./sample-log.js";
export { sampleProgram } from "./sample-program.js";
