import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

export type PullOptions = {
  repoDir: string;
  baseUrl: string | undefined;
  deviceKey: string | undefined;
};

export type LapOptions = {
  repoDir: string;
  anyway: boolean;
};

export type PushOptions = {
  repoDir: string;
  baseUrl: string | undefined;
  deviceKey: string | undefined;
  programPath: string | undefined;
  cataloguePath: string | undefined;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function filled(value: string | undefined): value is string {
  return value !== undefined && value.trim() !== "";
}

function writeJson(file: string, value: unknown): void {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

function readId(value: unknown): string | null {
  if (!isRecord(value) || typeof value.id !== "string" || value.id === "") return null;
  return value.id;
}

async function getJson(
  baseUrl: string,
  pathname: string,
  deviceKey: string,
): Promise<{ ok: true; body: unknown } | { ok: false }> {
  try {
    const response = await fetch(new URL(pathname, baseUrl), {
      method: "GET",
      headers: { Authorization: `Bearer ${deviceKey}` },
      cache: "no-store",
    });
    if (!response.ok) {
      await response.arrayBuffer().catch(() => undefined);
      return { ok: false };
    }
    return { ok: true, body: await response.json() };
  } catch {
    return { ok: false };
  }
}

function commitPaths(repoDir: string, paths: string[], message: string): boolean {
  const add = spawnSync("git", ["add", "--", ...paths], { cwd: repoDir, encoding: "utf8" });
  if (add.status !== 0) {
    process.stderr.write(add.stderr);
    return false;
  }
  const diff = spawnSync("git", ["diff", "--cached", "--quiet", "--", ...paths], {
    cwd: repoDir,
    encoding: "utf8",
  });
  if (diff.status === 0) return true;
  if (diff.status !== 1) {
    process.stderr.write(diff.stderr);
    return false;
  }
  const commit = spawnSync("git", ["commit", "-m", message, "--only", "--", ...paths], {
    cwd: repoDir,
    encoding: "utf8",
  });
  if (commit.status !== 0) process.stderr.write(commit.stderr);
  return commit.status === 0;
}

export async function pull(options: PullOptions): Promise<number> {
  if (!filled(options.baseUrl) || !filled(options.deviceKey)) return 1;
  const baseUrl = options.baseUrl.trim();
  const deviceKey = options.deviceKey.trim();

  const log = await getJson(baseUrl, "/api/log", deviceKey);
  if (!log.ok || !isRecord(log.body) || !Array.isArray(log.body.records) || !Array.isArray(log.body.exercises)) {
    return 1;
  }
  const restore = await getJson(baseUrl, "/api/restore", deviceKey);
  if (!restore.ok || !isRecord(restore.body) || !Array.isArray(restore.body.programs)) return 1;

  const programs = new Map<string, unknown>();
  for (const program of restore.body.programs) {
    const id = readId(program);
    if (id === null) return 1;
    programs.set(id, program);
  }
  const current = "currentProgram" in restore.body ? restore.body.currentProgram : null;
  let currentId: string | null = null;
  if (current !== null && current !== undefined) {
    const id = readId(current);
    if (id === null) return 1;
    currentId = id;
    programs.set(id, current);
  }

  const writer = path.join(options.repoDir, "writer");
  writeJson(path.join(writer, "log.json"), { records: log.body.records, exercises: log.body.exercises });
  writeJson(path.join(writer, "current.json"), { programId: currentId });
  for (const [id, program] of programs) {
    writeJson(path.join(writer, "programs", `${id}.json`), program);
  }
  const paths = ["writer/log.json", "writer/current.json"];
  if (programs.size > 0) paths.push("writer/programs");
  const committed = commitPaths(options.repoDir, paths, "Pull the Log and Programs");
  return committed ? 0 : 1;
}

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, "utf8"));
}

export function lap(options: LapOptions): number {
  let current: unknown;
  try {
    current = readJson(path.join(options.repoDir, "writer/current.json"));
  } catch {
    return 1;
  }
  if (!isRecord(current) || !("programId" in current)) return 1;
  if (current.programId === null) return 0;
  if (typeof current.programId !== "string" || current.programId === "") return 1;
  const programId = current.programId;

  let log: unknown;
  let program: unknown;
  try {
    log = readJson(path.join(options.repoDir, "writer/log.json"));
    program = readJson(path.join(options.repoDir, "writer/programs", `${programId}.json`));
  } catch {
    return 1;
  }
  if (!isRecord(log) || !Array.isArray(log.records)) return 1;
  if (!isRecord(program) || !Array.isArray(program.workouts) || program.workouts.length === 0) return 1;

  const laps: number[] = [];
  for (const record of log.records) {
    if (!isRecord(record) || record.programId !== programId || typeof record.lap !== "number") continue;
    laps.push(record.lap);
  }
  const lapNumber = laps.length === 0 ? 1 : Math.max(...laps);
  const last = program.workouts[program.workouts.length - 1];
  if (!isRecord(last) || typeof last.id !== "string") return 1;
  const finished = log.records.some((record) => {
    return isRecord(record) && record.programId === programId && record.lap === lapNumber && record.workoutId === last.id;
  });
  if (finished || options.anyway) return 0;
  process.stderr.write(
    `На Mac немає ${program.workouts.length}-го Тренування з кола ${lapNumber}. Треба відкрити застосунок на телефоні з інтернетом.\n`,
  );
  return 1;
}

function exerciseList(value: unknown): Record<string, unknown>[] | null {
  if (!Array.isArray(value)) return null;
  const exercises: Record<string, unknown>[] = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item.id !== "string" || item.id === "") return null;
    exercises.push(item);
  }
  return exercises;
}

function mergeCatalogue(
  programExercises: Record<string, unknown>[],
  catalogue: Record<string, unknown>[],
): { exercises: Record<string, unknown>[]; catalogue: Record<string, unknown>[] } {
  const catalogueById = new Map(catalogue.map((exercise) => [String(exercise.id), exercise]));
  const seen = new Set<string>();
  const exercises: Record<string, unknown>[] = [];
  for (const exercise of programExercises) {
    const id = String(exercise.id);
    seen.add(id);
    exercises.push(catalogueById.get(id) ?? exercise);
  }
  for (const exercise of catalogue) {
    if (!seen.has(String(exercise.id))) exercises.push(exercise);
  }
  const catalogueIds = new Set(catalogue.map((exercise) => String(exercise.id)));
  const added = programExercises.filter((exercise) => !catalogueIds.has(String(exercise.id)));
  return { exercises, catalogue: [...catalogue, ...added] };
}

function gitPath(repoDir: string, file: string): string {
  const relative = path.relative(repoDir, path.resolve(file));
  if (relative.startsWith("..") || path.isAbsolute(relative)) return path.resolve(file);
  return relative;
}

function isDirty(repoDir: string, file: string): boolean {
  if (!existsSync(file)) return false;
  const status = spawnSync("git", ["status", "--porcelain", "--", gitPath(repoDir, file)], {
    cwd: repoDir,
    encoding: "utf8",
  });
  return status.status === 0 && status.stdout.trim() !== "";
}

async function putProgram(baseUrl: string, deviceKey: string, program: unknown): Promise<boolean> {
  try {
    const response = await fetch(new URL("/api/program", baseUrl), {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${deviceKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(program),
      cache: "no-store",
    });
    await response.arrayBuffer().catch(() => undefined);
    return response.ok;
  } catch {
    return false;
  }
}

export async function push(options: PushOptions): Promise<number> {
  if (!filled(options.baseUrl) || !filled(options.deviceKey) || !filled(options.programPath)) return 1;
  const cataloguePath = options.cataloguePath ?? path.join(options.repoDir, "writer/catalogue.json");
  let program: unknown;
  let catalogueValue: unknown;
  try {
    program = readJson(options.programPath);
    catalogueValue = readJson(cataloguePath);
  } catch {
    return 1;
  }
  if (!isRecord(program) || typeof program.id !== "string" || program.id === "") return 1;
  const programExercises = exerciseList(program.exercises);
  const catalogue = exerciseList(catalogueValue);
  if (programExercises === null || catalogue === null) return 1;

  const merged = mergeCatalogue(programExercises, catalogue);
  const document = { ...program, exercises: merged.exercises };
  const accepted = await putProgram(options.baseUrl.trim(), options.deviceKey.trim(), document);
  if (!accepted) return 1;

  const stored = path.join(options.repoDir, "writer/programs", `${program.id}.json`);
  const currentPath = path.join(options.repoDir, "writer/current.json");
  writeJson(options.programPath, document);
  writeJson(cataloguePath, merged.catalogue);
  writeJson(currentPath, { programId: program.id });
  writeJson(stored, document);

  const paths = [
    gitPath(options.repoDir, options.programPath),
    gitPath(options.repoDir, stored),
    gitPath(options.repoDir, currentPath),
    gitPath(options.repoDir, cataloguePath),
  ];
  const profile = path.join(options.repoDir, "writer/athlete-profile.md");
  if (isDirty(options.repoDir, profile)) paths.push(gitPath(options.repoDir, profile));
  return commitPaths(options.repoDir, paths, "Push the Program") ? 0 : 1;
}
