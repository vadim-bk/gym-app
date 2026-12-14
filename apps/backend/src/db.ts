import type { Exercise, LogDocument, ProgramDocument } from "@gym/core";
import type { Env } from "./env.js";

const CURRENT_PROGRAM_KEY = "current_program_id";

export async function upsertLogRecord(env: Env, record: LogDocument): Promise<void> {
  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO log_records (id, program_id, date, body, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       program_id = excluded.program_id,
       date = excluded.date,
       body = excluded.body,
       updated_at = excluded.updated_at`,
  )
    .bind(record.id, record.programId, record.date, JSON.stringify(record), now)
    .run();
}

export async function upsertExercises(env: Env, exercises: Exercise[]): Promise<void> {
  if (exercises.length === 0) return;
  const now = new Date().toISOString();
  const statement = env.DB.prepare(
    `INSERT INTO exercises (id, body, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET body = excluded.body, updated_at = excluded.updated_at`,
  );
  const batch = exercises.map((exercise) => statement.bind(exercise.id, JSON.stringify(exercise), now));
  await env.DB.batch(batch);
}

export async function upsertLogExercises(env: Env, exercises: Exercise[]): Promise<void> {
  if (exercises.length === 0) return;
  const now = new Date().toISOString();
  const statement = env.DB.prepare(
    `INSERT INTO exercises (id, body, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       body = excluded.body,
       updated_at = excluded.updated_at
     WHERE json_extract(exercises.body, '$.unchecked') = 1`,
  );
  const batch = exercises.map((exercise) => statement.bind(exercise.id, JSON.stringify(exercise), now));
  await env.DB.batch(batch);
}

export async function acceptProgram(env: Env, program: ProgramDocument): Promise<void> {
  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO programs (id, body, accepted_at)
     VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET body = excluded.body, accepted_at = excluded.accepted_at`,
  )
    .bind(program.id, JSON.stringify(program), now)
    .run();
  await env.DB.prepare(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
  )
    .bind(CURRENT_PROGRAM_KEY, program.id)
    .run();
  await upsertExercises(env, program.exercises);
}

export async function readLog(env: Env): Promise<{ records: LogDocument[]; exercises: Exercise[] }> {
  const recordRows = await env.DB.prepare("SELECT body FROM log_records ORDER BY date, id").all<{ body: string }>();
  const exerciseRows = await env.DB.prepare("SELECT body FROM exercises ORDER BY id").all<{ body: string }>();
  const records = (recordRows.results ?? []).map((row) => JSON.parse(row.body) as LogDocument);
  const exercises = (exerciseRows.results ?? []).map((row) => JSON.parse(row.body) as Exercise);
  return { records, exercises };
}

export async function readRestore(env: Env): Promise<{
  currentProgram: ProgramDocument | null;
  programs: ProgramDocument[];
}> {
  const currentRow = await env.DB.prepare("SELECT value FROM settings WHERE key = ?")
    .bind(CURRENT_PROGRAM_KEY)
    .first<{ value: string }>();

  const logPrograms = await env.DB.prepare("SELECT DISTINCT program_id FROM log_records").all<{
    program_id: string;
  }>();
  const ids = new Set((logPrograms.results ?? []).map((row) => row.program_id));
  if (currentRow !== null) ids.add(currentRow.value);

  if (ids.size === 0) {
    return { currentProgram: null, programs: [] };
  }

  const placeholders = [...ids].map(() => "?").join(", ");
  const programRows = await env.DB.prepare(`SELECT id, body FROM programs WHERE id IN (${placeholders})`)
    .bind(...ids)
    .all<{ id: string; body: string }>();

  const programs = (programRows.results ?? []).map((row) => JSON.parse(row.body) as ProgramDocument);
  const currentProgram =
    currentRow === null ? null : (programs.find((program) => program.id === currentRow.value) ?? null);

  return { currentProgram, programs };
}