import type { Exercise, LogDocument, ProgramDocument } from "@gym/core";
import { mergeExercises } from "./merge-exercises.js";
import type { InProgressWorkout, OutboxRecord, PhoneData, PhoneStorage } from "./types.js";
import { emptyPhoneData } from "./types.js";

export function createPhoneStorage(adapter: PhoneStorage) {
  async function read(): Promise<PhoneData> {
    const data = await adapter.read();
    return {
      ...emptyPhoneData(),
      ...data,
      progress: { ...emptyPhoneData().progress, ...data.progress },
      inProgress: data.inProgress ?? null,
    };
  }

  async function importProgram(program: ProgramDocument): Promise<void> {
    const data = await read();
    const programs = data.programs.some((item) => item.id === program.id)
      ? data.programs.map((item) => (item.id === program.id ? program : item))
      : [...data.programs, program];
    const next: PhoneData = {
      ...data,
      programs,
      exercises: mergeExercises(data.exercises, program.exercises),
      inProgress: null,
      progress: {
        currentProgramId: program.id,
        nextWorkoutIndex: 0,
        lap: data.progress.currentProgramId === program.id ? data.progress.lap : 1,
      },
    };
    await adapter.write(next);
  }

  async function setDeviceKey(deviceKey: string | null): Promise<void> {
    const data = await read();
    await adapter.write({ ...data, deviceKey });
  }

  async function saveLog(record: LogDocument): Promise<void> {
    const data = await read();
    await adapter.write({ ...data, log: [...data.log, record] });
  }

  async function replaceLog(record: LogDocument): Promise<void> {
    const data = await read();
    const log = data.log.map((item) => (item.id === record.id ? record : item));
    await adapter.write({ ...data, log });
  }

  async function enqueueOutbox(record: OutboxRecord): Promise<void> {
    const data = await read();
    await adapter.write({ ...data, outbox: [...data.outbox, record] });
  }

  async function dequeueOutbox(id: string): Promise<void> {
    const data = await read();
    await adapter.write({ ...data, outbox: data.outbox.filter((item) => item.id !== id) });
  }

  async function addExercise(exercise: Exercise): Promise<void> {
    const data = await read();
    if (data.exercises.some((item) => item.id === exercise.id)) return;
    await adapter.write({ ...data, exercises: [...data.exercises, exercise] });
  }

  async function saveInProgress(inProgress: InProgressWorkout): Promise<void> {
    const data = await read();
    await adapter.write({ ...data, inProgress });
  }

  async function finishWorkout(record: LogDocument): Promise<void> {
    const data = await read();
    const program = data.programs.find((item) => item.id === record.programId);
    let progress = data.progress;
    if (program !== undefined && progress.currentProgramId === program.id) {
      const index = program.workouts.findIndex((workout) => workout.id === record.workoutId);
      if (index === progress.nextWorkoutIndex) {
        const nextIndex = index + 1;
        progress =
          nextIndex >= program.workouts.length
            ? { ...progress, nextWorkoutIndex: 0, lap: progress.lap + 1 }
            : { ...progress, nextWorkoutIndex: nextIndex };
      }
    }
    await adapter.write({
      ...data,
      log: [...data.log, record],
      inProgress: null,
      progress,
    });
  }

  return {
    read,
    importProgram,
    setDeviceKey,
    saveLog,
    replaceLog,
    enqueueOutbox,
    dequeueOutbox,
    saveInProgress,
    addExercise,
    finishWorkout,
  };
}

export type PhoneStore = ReturnType<typeof createPhoneStorage>;

export function createMemoryAdapter(initial: PhoneData = emptyPhoneData()): PhoneStorage {
  let data = structuredClone(initial);
  return {
    async read() {
      return structuredClone(data);
    },
    async write(next) {
      data = structuredClone(next);
    },
  };
}
