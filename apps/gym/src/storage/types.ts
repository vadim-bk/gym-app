import type { Exercise, LogDocument, ProgramDocument } from "@gym/core";

export type OutboxRecord = {
  id: string;
  kind: "log";
  body: LogDocument;
};

export type AppProgress = {
  currentProgramId: string | null;
  nextWorkoutIndex: number;
  lap: number;
};

export type PhoneData = {
  programs: ProgramDocument[];
  exercises: Exercise[];
  log: LogDocument[];
  outbox: OutboxRecord[];
  deviceKey: string | null;
  progress: AppProgress;
};

export const emptyPhoneData = (): PhoneData => ({
  programs: [],
  exercises: [],
  log: [],
  outbox: [],
  deviceKey: null,
  progress: {
    currentProgramId: null,
    nextWorkoutIndex: 0,
    lap: 1,
  },
});

export interface PhoneStorage {
  read(): Promise<PhoneData>;
  write(data: PhoneData): Promise<void>;
}