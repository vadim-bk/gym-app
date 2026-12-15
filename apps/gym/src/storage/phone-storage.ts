import type { Exercise, LogDocument, ProgramDocument } from "@gym/core";
import { mergeExercises } from "./merge-exercises.js";
import type {
  AppProgress,
  InProgressWorkout,
  OutboxRecord,
  PastWorkoutDraft,
  PhoneData,
  PhoneStorage,
  RestoreNotice,
} from "./types.js";
import { emptyPhoneData } from "./types.js";

export type CloudSnapshot = {
  records: LogDocument[];
  exercises: Exercise[];
  programs: ProgramDocument[];
  currentProgram: ProgramDocument;
};

function normalize(data: PhoneData): PhoneData {
  const empty = emptyPhoneData();
  return {
    ...empty,
    ...data,
    progress: { ...empty.progress, ...data.progress },
    inProgress: data.inProgress ?? null,
    pastDraft: data.pastDraft ?? null,
    outbox: (data.outbox ?? []).map((item) => ({
      ...item,
      exercises: item.exercises ?? [],
    })),
    cloudSavedAt: data.cloudSavedAt ?? null,
    keyRejected: data.keyRejected ?? false,
    restoreNotice: data.restoreNotice ?? null,
  };
}

function outboxRecord(exercises: Exercise[], record: LogDocument, queuedOn: string): OutboxRecord {
  const used = new Set(record.entries.map((entry) => entry.exerciseId));
  return {
    id: record.id,
    kind: "log",
    body: record,
    exercises: exercises.filter((exercise) => exercise.unchecked && used.has(exercise.id)),
    queuedOn,
  };
}

function nextUndone(program: ProgramDocument, records: LogDocument[]): { index: number; lap: number } {
  const mine = records.filter((record) => record.programId === program.id);
  if (mine.length === 0) return { index: 0, lap: 1 };
  const lap = mine.reduce((highest, record) => Math.max(highest, record.lap), 1);
  const done = new Set(mine.filter((record) => record.lap === lap).map((record) => record.workoutId));
  const index = program.workouts.findIndex((workout) => !done.has(workout.id));
  if (index < 0) return { index: 0, lap: lap + 1 };
  return { index, lap };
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

type PastWorkoutEdited = () => void | Promise<void>;

export function createPhoneStorage(adapter: PhoneStorage) {
  const pastWorkoutEdited = new Set<PastWorkoutEdited>();

  function onPastWorkoutEdited(listener: PastWorkoutEdited): () => void {
    pastWorkoutEdited.add(listener);
    return () => {
      pastWorkoutEdited.delete(listener);
    };
  }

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
    await adapter.write({ ...data, deviceKey, keyRejected: false });
  }

  async function saveLog(record: LogDocument): Promise<void> {
    const data = await read();
    await adapter.write({ ...data, log: [...data.log, record] });
  }

  async function replaceLog(record: LogDocument, queuedOn = record.date): Promise<void> {
    const data = await read();
    const known = data.log.some((item) => item.id === record.id);
    const log = data.log.map((item) => (item.id === record.id ? record : item));
    const outbox = known
      ? [...data.outbox.filter((item) => item.id !== record.id), outboxRecord(data.exercises, record, queuedOn)]
      : data.outbox;
    const pastDraft = data.pastDraft?.recordId === record.id ? null : data.pastDraft;
    await adapter.write({ ...data, log, outbox, pastDraft });
    if (!known) return;
    for (const listener of [...pastWorkoutEdited]) await listener();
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

  async function savePastDraft(pastDraft: PastWorkoutDraft): Promise<void> {
    const data = await read();
    await adapter.write({ ...data, pastDraft });
  }

  async function clearLaunchNotices(): Promise<void> {
    const data = await read();
    if (data.progress.newProgramNotice === null && data.restoreNotice === null) return;
    await adapter.write({
      ...data,
      restoreNotice: null,
      progress: { ...data.progress, newProgramNotice: null },
    });
  }

  async function noteLogAccepted(id: string, savedAt: string): Promise<void> {
    const data = await read();
    await adapter.write({
      ...data,
      outbox: data.outbox.filter((item) => item.id !== id),
      cloudSavedAt: savedAt,
      keyRejected: false,
    });
  }

  async function noteKeyRejected(): Promise<void> {
    const data = await read();
    if (data.keyRejected) return;
    await adapter.write({ ...data, keyRejected: true });
  }

  async function noteKeyAccepted(): Promise<void> {
    const data = await read();
    if (!data.keyRejected) return;
    await adapter.write({ ...data, keyRejected: false });
  }

  async function restoreEmpty(snapshot: CloudSnapshot): Promise<void> {
    const data = await read();
    if (data.programs.length > 0 || data.log.length > 0) return;
    const programsById = new Map<string, ProgramDocument>();
    for (const program of snapshot.programs) programsById.set(program.id, program);
    programsById.set(snapshot.currentProgram.id, snapshot.currentProgram);
    const programs = [...programsById.values()];
    let exercises = snapshot.exercises;
    for (const program of programs) {
      if (program.id === snapshot.currentProgram.id) continue;
      exercises = mergeExercises(exercises, program.exercises);
    }
    exercises = mergeExercises(exercises, snapshot.currentProgram.exercises);
    const place = nextUndone(snapshot.currentProgram, snapshot.records);
    const workout = snapshot.currentProgram.workouts[place.index];
    const restoreNotice: RestoreNotice | null =
      workout === undefined
        ? null
        : {
            workoutCount: snapshot.records.length,
            nextWorkoutLabel: workout.label,
            programName: snapshot.currentProgram.name,
          };
    await adapter.write({
      ...data,
      programs,
      exercises,
      log: snapshot.records,
      inProgress: null,
      keyRejected: false,
      restoreNotice,
      progress: {
        currentProgramId: snapshot.currentProgram.id,
        nextWorkoutIndex: place.index,
        lap: place.lap,
        pendingProgramId: null,
        pendingUntilWorkoutId: null,
        newProgramNotice: null,
      },
    });
  }

  async function skipUnfinishedWorkout(): Promise<void> {
    const data = await read();
    await adapter.write({ ...data, inProgress: null });
  }

  async function finishWorkout(record: LogDocument, queuedOn = record.date): Promise<void> {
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
      outbox: [...data.outbox.filter((item) => item.id !== record.id), outboxRecord(data.exercises, record, queuedOn)],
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
    onPastWorkoutEdited,
    enqueueOutbox,
    dequeueOutbox,
    saveInProgress,
    savePastDraft,
    addExercise,
    clearLaunchNotices,
    noteLogAccepted,
    noteKeyRejected,
    noteKeyAccepted,
    restoreEmpty,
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
