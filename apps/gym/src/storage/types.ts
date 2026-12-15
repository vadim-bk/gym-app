import type { Exercise, LogDocument, PainReason, ProgramDocument } from "@gym/core";

export type OutboxRecord = {
  id: string;
  kind: "log";
  body: LogDocument;
  exercises: Exercise[];
  queuedOn?: string;
};

export type RestoreNotice = {
  workoutCount: number;
  nextWorkoutLabel: string;
  programName: string;
};

export type AppProgress = {
  currentProgramId: string | null;
  nextWorkoutIndex: number;
  lap: number;
  pendingProgramId: string | null;
  pendingUntilWorkoutId: string | null;
  newProgramNotice: string | null;
};

export type SessionTarget = {
  weight: number | null;
  reps: number | null;
};

export type SessionFigures = {
  prefilledWeight: number | null;
  prefilledReps: number | null;
  actualWeight: number | null;
  actualReps: number | null;
  skipped: boolean;
  weightEdited: boolean;
};

export type SessionEntry = {
  prescriptionId: string;
  exerciseId: string;
  replacedPrescriptionId?: string;
  skipped: boolean;
  reason?: PainReason;
  warmUps: SessionTarget[];
  sets: SessionFigures[];
  drops: SessionFigures[];
};

export type InProgressWorkout = {
  programId: string;
  workoutId: string;
  openUnitId: string;
  startedOn: string;
  entries: SessionEntry[];
};

export type PastWorkoutDraft = {
  recordId: string;
  openUnitId: string;
  entries: SessionEntry[];
};

export type PhoneData = {
  programs: ProgramDocument[];
  exercises: Exercise[];
  log: LogDocument[];
  outbox: OutboxRecord[];
  deviceKey: string | null;
  cloudSavedAt: string | null;
  keyRejected: boolean;
  restoreNotice: RestoreNotice | null;
  progress: AppProgress;
  inProgress: InProgressWorkout | null;
  pastDraft: PastWorkoutDraft | null;
};

export const emptyPhoneData = (): PhoneData => ({
  programs: [],
  exercises: [],
  log: [],
  outbox: [],
  deviceKey: null,
  cloudSavedAt: null,
  keyRejected: false,
  restoreNotice: null,
  progress: {
    currentProgramId: null,
    nextWorkoutIndex: 0,
    lap: 1,
    pendingProgramId: null,
    pendingUntilWorkoutId: null,
    newProgramNotice: null,
  },
  inProgress: null,
  pastDraft: null,
});

export interface PhoneStorage {
  read(): Promise<PhoneData>;
  write(data: PhoneData): Promise<void>;
}