import type { Exercise, LogDocument, ProgramDocument } from "@gym/core";
import { mergeExercises } from "./merge-exercises.js";
import type { AppProgress, InProgressWorkout, OutboxRecord, PhoneData, PhoneStorage } from "./types.js";
import { emptyPhoneData } from "./types.js";

function normalize(data: PhoneData): PhoneData {
  const empty = emptyPhoneData();
  return {
    ...empty,
    ...data,
    progress: { ...empty.progress, ...data.progress },
    inProgress: data.inProgress ?? null,
  };
}

function activateProgram(program: ProgramDocument): AppProgress {
  return {
    currentProgramId: program.id,
    nextWorkoutIndex: 0,
    lap: 1,
    pendingProgramId: null,
    pendingUntilWorkoutId: null,
    newProgramNotice: program.name,
  };
}

function loggedThisLap(log: LogDocument[], programId: string, workoutId: string, lap: number): boolean {
  return log.some((record) => record.programId === programId && record.workoutId === workoutId && record.lap === lap);
}

function advanceAfterFinish(
  progress: AppProgress,
  program: ProgramDocument,
  log: LogDocument[],
  finishedWorkoutId: string,
): AppProgress {
  const finishedIndex = program.workouts.findIndex((workout) => workout.id === finishedWorkoutId);
  let index = finishedIndex === progress.nextWorkoutIndex ? finishedIndex + 1 : progress.nextWorkoutIndex;
  while (index < program.workouts.length) {
    const workout = program.workouts[index];
    if (workout === undefined || !loggedThisLap(log, program.id, workout.id, progress.lap)) break;
    index += 1;
  }
  if (index >= program.workouts.length) {
    return { ...progress, nextWorkoutIndex: 0, lap: progress.lap + 1 };
  }
  return { ...progress, nextWorkoutIndex: index };
}

export function createPhoneStorage(adapter: PhoneStorage) {
  async function read(): Promise<PhoneData> {
    return normalize(await adapter.read());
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
    };
    if (data.progress.currentProgramId === null) {
      next.progress = {
        currentProgramId: program.id,
        nextWorkoutIndex: 0,
        lap: 1,
        pendingProgramId: null,
        pendingUntilWorkoutId: null,
        newProgramNotice: null,
      };
    } else if (data.progress.currentProgramId === program.id) {
      next.progress = data.progress;
    } else if (data.inProgress !== null) {
      next.progress = {
        ...data.progress,
        pendingProgramId: program.id,
        pendingUntilWorkoutId: data.inProgress.workoutId,
      };
    } else {
      next.progress = activateProgram(program);
    }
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

  async function clearNewProgramNotice(): Promise<void> {
    const data = await read();
    if (data.progress.newProgramNotice === null) return;
    await adapter.write({
      ...data,
      progress: { ...data.progress, newProgramNotice: null },
    });
  }

  async function skipUnfinishedWorkout(): Promise<void> {
    const data = await read();
    await adapter.write({ ...data, inProgress: null });
  }

  async function finishWorkout(record: LogDocument): Promise<void> {
    const data = await read();
    const log = [...data.log, record];
    const pending = data.programs.find((item) => item.id === data.progress.pendingProgramId);
    let progress = data.progress;
    if (pending !== undefined && record.workoutId === data.progress.pendingUntilWorkoutId) {
      progress = activateProgram(pending);
    } else {
      const program = data.programs.find((item) => item.id === record.programId);
      if (program !== undefined && progress.currentProgramId === program.id) {
        progress = advanceAfterFinish(progress, program, log, record.workoutId);
      }
    }
    await adapter.write({
      ...data,
      log,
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
    clearNewProgramNotice,
    skipUnfinishedWorkout,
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
