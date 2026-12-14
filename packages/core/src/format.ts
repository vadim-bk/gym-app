export const FORMAT_VERSION = 1;

export const EQUIPMENT = [
  "dumbbell",
  "barbell",
  "smith",
  "plate-loaded",
  "pin-stack",
  "cable",
  "assisted",
  "bodyweight",
] as const;

export type Equipment = (typeof EQUIPMENT)[number];

export const MUSCLE_GROUPS = ["chest", "back", "delts", "biceps", "triceps", "legs", "abs"] as const;

export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export const MOVEMENT_PATTERNS = [
  "horizontal-push",
  "horizontal-pull",
  "vertical-push",
  "vertical-pull",
  "leg-press",
  "hip-hinge",
] as const;

export type MovementPattern = (typeof MOVEMENT_PATTERNS)[number];

export const EXERCISE_KINDS = ["compound", "isolation"] as const;

export type ExerciseKind = (typeof EXERCISE_KINDS)[number];

export type Quantity = number | { min: number; max: number } | null;

export type Effort = { kind: "rir"; min: number; max: number } | { kind: "to-failure" };

export type WeightStep =
  | { kind: "fixed"; kilograms: number }
  | {
      kind: "split";
      untilKilograms: number;
      belowKilograms: number;
      aboveKilograms: number;
    };

export type Schematic = {
  pictureId: string;
  caption?: string;
};

export type Exercise = {
  id: string;
  name: string;
  otherNames: string[];
  equipment: Equipment;
  weightStep?: WeightStep;
  kind: ExerciseKind;
  primaryMuscle: string;
  helperMuscles: string[];
  muscleGroup: MuscleGroup;
  movementPattern?: MovementPattern;
  perSide: boolean;
  kneeBanned: boolean;
  repsOnly: boolean;
  hint?: string;
  schematic?: Schematic;
  unchecked: boolean;
  mapsTo?: string;
};

export type WarmUpGroup = {
  count: number;
  reps: Quantity;
  weight: Quantity;
  role: "warm-up";
};

export type WorkingGroup = {
  count: number;
  reps: Quantity;
  weight: Quantity;
  role: "working";
  effort: Effort;
};

export type SetGroup = WarmUpGroup | WorkingGroup;

export type Drop = {
  weight: Quantity;
  reps: Quantity;
};

export type Prescription = {
  id: string;
  exerciseId: string;
  setGroups: SetGroup[];
  drops?: Drop[];
  superset?: string;
  alternatives?: string[];
  notes?: string;
  mainExercise?: boolean;
};

export type Workout = {
  id: string;
  label: string;
  deload?: boolean;
  notes?: string;
  prescriptions: Prescription[];
};

export type ProgramDocument = {
  version: typeof FORMAT_VERSION;
  id: string;
  name: string;
  writtenOn: string;
  exercises: Exercise[];
  workouts: Workout[];
};

export const PAIN_PLACES = ["knee", "shoulder", "elbow", "lower-back", "other"] as const;

export type PainPlace = (typeof PAIN_PLACES)[number];

export type LoggedFigures = {
  prefilledWeight: number | null;
  prefilledReps: number | null;
  actualWeight: number | null;
  actualReps: number | null;
  skipped: boolean;
};

export type WorkingLogSet = LoggedFigures & { role: "working" };

export type DropLogSet = LoggedFigures & { role: "drop"; parentSetIndex: number };

export type LogSet = WorkingLogSet | DropLogSet;

export type PainReason = {
  kind: "pain";
  place?: PainPlace;
};

export type LogEntry = {
  prescriptionId: string;
  exerciseId: string;
  replacedPrescriptionId?: string;
  skipped: boolean;
  reason?: PainReason;
  sets: LogSet[];
};

export type LogDocument = {
  version: typeof FORMAT_VERSION;
  id: string;
  date: string;
  programId: string;
  workoutId: string;
  lap: number;
  entries: LogEntry[];
};

export type Document = ProgramDocument | LogDocument;

export type CheckSuccess = { ok: true; document: Document };

export type CheckFailure = { ok: false; field: string; message: string };

export type CheckResult = CheckSuccess | CheckFailure;
