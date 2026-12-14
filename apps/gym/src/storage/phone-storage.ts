import type { LogDocument, ProgramDocument } from "@gym/core";
import { mergeExercises } from "./merge-exercises.js";
import type { OutboxRecord, PhoneData, PhoneStorage } from "./types.js";
import { emptyPhoneData } from "./types.js";

export function createPhoneStorage(adapter: PhoneStorage) {
  async function read(): Promise<PhoneData> {
    return adapter.read();
  }

  async function importProgram(program: ProgramDocument): Promise<void> {
    const data = await adapter.read();
    const programs = data.programs.some((item) => item.id === program.id)
      ? data.programs.map((item) => (item.id === program.id ? program : item))
      : [...data.programs, program];
    const next: PhoneData = {
      ...data,
      programs,
      exercises: mergeExercises(data.exercises, program.exercises),
      progress: {
        currentProgramId: program.id,
        nextWorkoutIndex: 0,
        lap: data.progress.currentProgramId === program.id ? data.progress.lap : 1,
      },
    };
    await adapter.write(next);
  }

  async function setDeviceKey(deviceKey: string | null): Promise<void> {
    const data = await adapter.read();
    await adapter.write({ ...data, deviceKey });
  }

  async function saveLog(record: LogDocument): Promise<void> {
    const data = await adapter.read();
    await adapter.write({ ...data, log: [...data.log, record] });
  }

  async function replaceLog(record: LogDocument): Promise<void> {
    const data = await adapter.read();
    const log = data.log.map((item) => (item.id === record.id ? record : item));
    await adapter.write({ ...data, log });
  }

  async function enqueueOutbox(record: OutboxRecord): Promise<void> {
    const data = await adapter.read();
    await adapter.write({ ...data, outbox: [...data.outbox, record] });
  }

  async function dequeueOutbox(id: string): Promise<void> {
    const data = await adapter.read();
    await adapter.write({ ...data, outbox: data.outbox.filter((item) => item.id !== id) });
  }

  return {
    read,
    importProgram,
    setDeviceKey,
    saveLog,
    replaceLog,
    enqueueOutbox,
    dequeueOutbox,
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