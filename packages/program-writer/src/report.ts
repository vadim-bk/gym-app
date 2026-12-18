import { mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import {
  exerciseStalled,
  isBetterResult,
  nextWeight,
  roundWeightDown,
  weightStepsAt,
} from "@gym/core";
import type {
  Exercise,
  LogDocument,
  LogEntry,
  PainPlace,
  Prescription,
  ProgramDocument,
  Quantity,
  SetGroup,
  Workout,
} from "@gym/core";
import type { NextWeightContext, SetTarget, WorkoutResult } from "@gym/core";

export const MUSCLE_KEYS = [
  "chest",
  "back",
  "side-delts",
  "rear-delts",
  "biceps",
  "triceps",
  "legs",
  "abs",
] as const;

export type MuscleKey = (typeof MUSCLE_KEYS)[number];

export type VolumeReason = "grow" | "stall" | "deload" | "fits" | "hold";

export type ExerciseReport = {
  exerciseId: string;
  next: SetTarget[];
  firstWeight: SetTarget[];
  restartWeight: SetTarget[];
  stalled: boolean;
  source: "log" | "trainer" | "empty";
  lastDoneOn: string | null;
};

export type PainReport = {
  exerciseId: string;
  date: string;
  workoutId: string;
  place?: PainPlace;
};

export type LogReport = {
  workoutsPerWeek: number;
  setsPerMuscle: Record<MuscleKey, number>;
  volumeStep: Record<MuscleKey, { add: number; reason: VolumeReason }>;
  exercises: ExerciseReport[];
  stalledMainIds: string[];
  deloadDue: boolean;
  pain: PainReport[];
};

export type ReportOptions = {
  logPath: string;
  programsDir: string;
  currentPath: string;
  cataloguePath: string;
  weightsPath: string;
  outPath: string;
  asOf: string;
};

type TrainerWeight = number | { min: number; max: number } | null;
type TrainerReps = number | { min: number; max: number };

type TrainerSet = {
  role: "warm-up" | "working";
  count: number;
  reps: TrainerReps;
  weightKg: TrainerWeight;
};

type TrainerRow = {
  exerciseId: string;
  sets: TrainerSet[];
};

type LogFile = {
  records: LogDocument[];
  exercises: Exercise[];
};

type CountedResult = {
  date: string;
  lap: number;
  order: number;
  result: WorkoutResult;
};

const WEEK_MS = 7 * 86_400_000;
const TARGET_MIN = 12;
const TARGET_MAX = 16;
const PAIR_CEILING = 58;
const MAX_EXERCISES = 7;
const SET_CAP = 4;
const ISOLATION_CAP = 5;
const ISOLATION_MUSCLES = new Set<MuscleKey>(["side-delts", "rear-delts", "biceps", "triceps"]);
const PRIORITY = new Set<MuscleKey>(["chest", "back", "side-delts", "rear-delts", "biceps", "triceps"]);

const STARTING_SETS: Record<MuscleKey, number> = {
  chest: 7.5,
  back: 8,
  "side-delts": 2,
  "rear-delts": 2,
  biceps: 2,
  triceps: 2,
  legs: 6,
  abs: 3,
};

const DEFAULT_EFFORT = { kind: "rir" as const, min: 1, max: 2 };

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, "utf8")) as unknown;
}

function readLog(file: string): LogFile {
  if (!existsSync(file)) return { records: [], exercises: [] };
  const parsed = readJson(file) as LogFile;
  return {
    records: parsed.records ?? [],
    exercises: parsed.exercises ?? [],
  };
}

function readCurrent(file: string): string | null {
  if (!existsSync(file)) return null;
  const parsed = readJson(file) as { programId?: string | null };
  return parsed.programId ?? null;
}

function readPrograms(dir: string): ProgramDocument[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => readJson(path.join(dir, name)) as ProgramDocument);
}

function readCatalogue(file: string): Exercise[] {
  const parsed = readJson(file);
  if (!Array.isArray(parsed)) throw new Error("catalogue must be a JSON array");
  return parsed as Exercise[];
}

function readWeights(file: string): TrainerRow[] {
  const parsed = readJson(file) as { rows?: TrainerRow[] };
  return parsed.rows ?? [];
}

function isMuscleKey(value: string): value is MuscleKey {
  return (MUSCLE_KEYS as readonly string[]).includes(value);
}

function zeroMuscles(): Record<MuscleKey, number> {
  return {
    chest: 0,
    back: 0,
    "side-delts": 0,
    "rear-delts": 0,
    biceps: 0,
    triceps: 0,
    legs: 0,
    abs: 0,
  };
}

function dateMs(iso: string): number {
  const [year, month, day] = iso.split("-").map(Number);
  return Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1);
}

function calendarMonthsBetween(earlier: string, later: string): number {
  const start = new Date(earlier);
  const end = new Date(later);
  return (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
}

function workoutsPerWeek(records: LogDocument[], programId: string | null): number {
  if (!programId) return 0;
  const dates = records
    .filter((record) => record.programId === programId)
    .map((record) => record.date)
    .sort();
  if (dates.length === 0) return 0;
  if (dates.length === 1) return 1;
  const span = dateMs(dates[dates.length - 1]!) - dateMs(dates[0]!);
  return dates.length / Math.max(1, span / WEEK_MS);
}

function workingCount(prescription: Prescription): number {
  let count = 0;
  for (const group of prescription.setGroups) {
    if (group.role === "working") count += group.count;
  }
  return count;
}

function firstLabeled(program: ProgramDocument, label: "A" | "B"): Workout | undefined {
  return program.workouts.find((workout) => workout.label === label && workout.deload !== true);
}

function setsPerMuscle(
  program: ProgramDocument | undefined,
  exercises: Map<string, Exercise>,
): { sets: Record<MuscleKey, number>; pairSets: number; pair: { a?: Workout; b?: Workout } } {
  if (!program) return { sets: { ...STARTING_SETS }, pairSets: 0, pair: {} };
  const a = firstLabeled(program, "A");
  const b = firstLabeled(program, "B");
  const halves = zeroMuscles();
  let pairSets = 0;
  for (const workout of [a, b]) {
    if (!workout) continue;
    for (const prescription of workout.prescriptions) {
      const sets = workingCount(prescription);
      pairSets += sets;
      const exercise = exercises.get(prescription.exerciseId);
      if (!exercise || sets === 0) continue;
      if (isMuscleKey(exercise.primaryMuscle)) halves[exercise.primaryMuscle] += sets * 2;
      for (const helper of exercise.helperMuscles) {
        if (isMuscleKey(helper)) halves[helper] += sets;
      }
    }
  }
  const sets = zeroMuscles();
  for (const key of MUSCLE_KEYS) sets[key] = halves[key] / 2;
  const pair: { a?: Workout; b?: Workout } = {};
  if (a) pair.a = a;
  if (b) pair.b = b;
  return { sets, pairSets, pair };
}

function dedupe(lists: Exercise[][]): Exercise[] {
  const seen = new Set<string>();
  const out: Exercise[] = [];
  for (const list of lists) {
    for (const exercise of list) {
      if (seen.has(exercise.id)) continue;
      seen.add(exercise.id);
      out.push(exercise);
    }
  }
  return out;
}

function reportExercises(catalogue: Exercise[], logExercises: Exercise[]): Exercise[] {
  const out: Exercise[] = [];
  const seen = new Set<string>();
  for (const exercise of catalogue) {
    if (exercise.kneeBanned) continue;
    seen.add(exercise.id);
    out.push(exercise);
  }
  for (const exercise of logExercises) {
    if (exercise.kneeBanned || exercise.unchecked || seen.has(exercise.id)) continue;
    seen.add(exercise.id);
    out.push(exercise);
  }
  return out;
}

function historyIds(exercise: Exercise, exercises: Exercise[]): Set<string> {
  const ids = new Set<string>([exercise.id]);
  for (const other of exercises) {
    if (other.unchecked && other.mapsTo === exercise.id) ids.add(other.id);
  }
  return ids;
}

function findWorkout(programs: ProgramDocument[], programId: string, workoutId: string): Workout | undefined {
  return programs.find((program) => program.id === programId)?.workouts.find((workout) => workout.id === workoutId);
}

function countsForProgress(entry: LogEntry, workout: Workout): boolean {
  if (workout.deload) return false;
  if (entry.skipped) return false;
  if (entry.reason?.kind === "pain") return false;
  if (!workout.prescriptions.some((prescription) => prescription.id === entry.prescriptionId)) return false;
  const working = entry.sets.filter((set) => set.role === "working");
  if (working.length === 0 || working.some((set) => set.skipped)) return false;
  return true;
}

function snapshot(entry: LogEntry): WorkoutResult {
  return {
    sets: entry.sets
      .filter((set) => set.role === "working")
      .map((set) => ({
        weight: set.actualWeight ?? set.prefilledWeight,
        reps: set.actualReps ?? set.prefilledReps ?? 0,
      })),
  };
}

function countedResults(
  exercise: Exercise,
  records: LogDocument[],
  programs: ProgramDocument[],
  exercises: Exercise[],
  accept: (record: LogDocument) => boolean,
): CountedResult[] {
  const ids = historyIds(exercise, exercises);
  const out: CountedResult[] = [];
  records.forEach((record, order) => {
    if (!accept(record)) return;
    const workout = findWorkout(programs, record.programId, record.workoutId);
    if (!workout) return;
    for (const entry of record.entries) {
      if (!ids.has(entry.exerciseId) || !countsForProgress(entry, workout)) continue;
      out.push({ date: record.date, lap: record.lap, order, result: snapshot(entry) });
    }
  });
  out.sort((left, right) => left.date.localeCompare(right.date) || left.lap - right.lap || left.order - right.order);
  return out;
}

function bestResult(exercise: Exercise, results: WorkoutResult[]): WorkoutResult {
  let best = results[0]!;
  for (const result of results.slice(1)) {
    if (isBetterResult(exercise, best, result)) best = result;
  }
  return best;
}

function stalled(
  exercise: Exercise,
  currentId: string | null,
  records: LogDocument[],
  programs: ProgramDocument[],
  exercises: Exercise[],
): boolean {
  if (!currentId) return false;
  const current = countedResults(exercise, records, programs, exercises, (record) => record.programId === currentId);
  if (current.length === 0) return false;
  const prior = countedResults(exercise, records, programs, exercises, (record) => record.programId !== currentId);
  if (prior.length > 0) {
    return exerciseStalled(
      exercise,
      current.map((item) => item.result),
      bestResult(exercise, prior.map((item) => item.result)),
    );
  }
  if (current.length < 2) return false;
  return exerciseStalled(
    exercise,
    current.slice(1).map((item) => item.result),
    current[0]!.result,
  );
}

function hasRecentLog(
  exercise: Exercise,
  records: LogDocument[],
  programs: ProgramDocument[],
  exercises: Exercise[],
  asOf: string,
): boolean {
  const ids = historyIds(exercise, exercises);
  for (const record of records) {
    if (calendarMonthsBetween(record.date, asOf) > 3) continue;
    const workout = findWorkout(programs, record.programId, record.workoutId);
    if (!workout) continue;
    for (const entry of record.entries) {
      if (ids.has(entry.exerciseId) && countsForProgress(entry, workout)) return true;
    }
  }
  return false;
}

function lastDoneOn(exercise: Exercise, records: LogDocument[], exercises: Exercise[]): string | null {
  const ids = historyIds(exercise, exercises);
  let latest: string | null = null;
  for (const record of records) {
    for (const entry of record.entries) {
      if (!ids.has(entry.exerciseId) || entry.skipped) continue;
      if (latest === null || record.date > latest) latest = record.date;
    }
  }
  return latest;
}

function bottomReps(reps: Quantity): number | null {
  if (reps === null) return null;
  if (typeof reps === "number") return reps;
  return reps.min;
}

function emptyTargets(setGroups: SetGroup[]): SetTarget[] {
  const out: SetTarget[] = [];
  for (const group of setGroups) {
    if (group.role !== "working") continue;
    const reps = bottomReps(group.reps);
    for (let index = 0; index < group.count; index += 1) out.push({ weight: null, reps });
  }
  return out;
}

function defaultGroups(exercise: Exercise): SetGroup[] {
  const reps = exercise.kind === "isolation" ? { min: 12, max: 20 } : { min: 8, max: 15 };
  return [{ count: 3, reps, weight: null, role: "working", effort: DEFAULT_EFFORT }];
}

function trainerGroups(row: TrainerRow): SetGroup[] {
  return row.sets
    .filter((set) => set.role === "working")
    .map((set) => ({
      count: set.count,
      reps: set.reps,
      weight: set.weightKg,
      role: "working" as const,
      effort: DEFAULT_EFFORT,
    }));
}

function isRange(value: TrainerWeight | TrainerReps): value is { min: number; max: number } {
  return typeof value === "object" && value !== null;
}

function resolveTrainerSet(exercise: Exercise, set: TrainerSet): SetTarget {
  let weight: number | null = null;
  if (typeof set.weightKg === "number") weight = roundWeightDown(exercise, set.weightKg);
  else if (isRange(set.weightKg)) weight = roundWeightDown(exercise, (set.weightKg.min + set.weightKg.max) / 2);
  const reps = typeof set.reps === "number" ? set.reps : set.reps.min;
  return { weight, reps };
}

function expandTrainer(exercise: Exercise, row: TrainerRow): SetTarget[] {
  const out: SetTarget[] = [];
  for (const set of row.sets) {
    if (set.role !== "working") continue;
    const resolved = resolveTrainerSet(exercise, set);
    for (let index = 0; index < set.count; index += 1) out.push({ ...resolved });
  }
  return out;
}

function equalSetTemplate(setGroups: SetGroup[]): { count: number } | undefined {
  const working = setGroups.filter((group) => group.role === "working");
  if (working.length === 1 && working[0]!.count > 1) return { count: working[0]!.count };
  return undefined;
}

function heavier(candidate: SetTarget, current: SetTarget): boolean {
  if (candidate.weight === null) return false;
  if (current.weight === null) return true;
  return candidate.weight > current.weight;
}

function trainerTargets(exercise: Exercise, row: TrainerRow, template: SetGroup[]): SetTarget[] {
  const expanded = expandTrainer(exercise, row);
  if (expanded.length === 0) return emptyTargets(template);
  const equal = equalSetTemplate(template);
  if (!equal) return expanded;
  let heavy = expanded[0]!;
  for (const set of expanded.slice(1)) {
    if (heavier(set, heavy)) heavy = set;
  }
  return Array.from({ length: equal.count }, () => ({ weight: heavy.weight, reps: heavy.reps }));
}

function easier(exercise: Exercise, targets: SetTarget[]): SetTarget[] {
  return targets.map((set) => {
    if (set.weight === null || set.weight === 0) return { weight: set.weight, reps: set.reps };
    const { down } = weightStepsAt(exercise, set.weight);
    const shifted = exercise.equipment === "assisted" ? set.weight + down : set.weight - down;
    return { weight: roundWeightDown(exercise, shifted), reps: set.reps };
  });
}

function firstPrescription(program: ProgramDocument, exerciseId: string): Prescription | undefined {
  for (const workout of program.workouts) {
    if (workout.deload) continue;
    const found = workout.prescriptions.find((prescription) => prescription.exerciseId === exerciseId);
    if (found) return found;
  }
  return undefined;
}

function templateFor(
  exercise: Exercise,
  program: ProgramDocument | undefined,
  trainers: Map<string, TrainerRow>,
): { setGroups: SetGroup[]; prescriptionId: string; superset?: string } {
  const prescription = program ? firstPrescription(program, exercise.id) : undefined;
  if (prescription) {
    const template: { setGroups: SetGroup[]; prescriptionId: string; superset?: string } = {
      setGroups: prescription.setGroups,
      prescriptionId: prescription.id,
    };
    if (prescription.superset !== undefined) template.superset = prescription.superset;
    return template;
  }
  const row = trainers.get(exercise.id);
  if (row) return { setGroups: trainerGroups(row), prescriptionId: `report-${exercise.id}` };
  return { setGroups: defaultGroups(exercise), prescriptionId: `report-${exercise.id}` };
}

function placementRoom(
  muscle: MuscleKey,
  pair: { a?: Workout; b?: Workout },
  exercises: Map<string, Exercise>,
  pairSets: number,
): number {
  let structural = 0;
  for (const workout of [pair.a, pair.b]) {
    if (!workout) continue;
    for (const prescription of workout.prescriptions) {
      const exercise = exercises.get(prescription.exerciseId);
      if (!exercise || exercise.primaryMuscle !== muscle) continue;
      const cap = exercise.kind === "isolation" && ISOLATION_MUSCLES.has(muscle) ? ISOLATION_CAP : SET_CAP;
      structural += Math.max(0, cap - workingCount(prescription));
    }
    structural += Math.max(0, MAX_EXERCISES - workout.prescriptions.length) * SET_CAP;
  }
  return Math.min(structural, Math.max(0, PAIR_CEILING - pairSets));
}

function growthAdd(sets: number, room: number): { add: number; reason: "grow" | "fits" } {
  if (sets >= TARGET_MIN) return { add: 0, reason: "fits" };
  let add = sets < 8 ? 4 : 2;
  if (sets + add > TARGET_MAX) add = TARGET_MAX - sets;
  if (add <= 0 || add > room) return { add: 0, reason: "fits" };
  return { add, reason: "grow" };
}

function mainIds(program: ProgramDocument | undefined): string[] {
  if (!program) return [];
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const workout of program.workouts) {
    for (const prescription of workout.prescriptions) {
      if (!prescription.mainExercise || seen.has(prescription.exerciseId)) continue;
      seen.add(prescription.exerciseId);
      ids.push(prescription.exerciseId);
    }
  }
  return ids;
}

function volumeSteps(input: {
  program: ProgramDocument | undefined;
  sets: Record<MuscleKey, number>;
  pair: { a?: Workout; b?: Workout };
  pairSets: number;
  exercises: Map<string, Exercise>;
  stalledById: Map<string, boolean>;
  deloadDue: boolean;
}): Record<MuscleKey, { add: number; reason: VolumeReason }> {
  const steps = {} as Record<MuscleKey, { add: number; reason: VolumeReason }>;
  const mains = mainIds(input.program);
  for (const muscle of MUSCLE_KEYS) {
    if (!PRIORITY.has(muscle)) {
      steps[muscle] = { add: 0, reason: "hold" };
      continue;
    }
    if (!input.program) {
      steps[muscle] = { add: 0, reason: "hold" };
      continue;
    }
    if (input.deloadDue) {
      steps[muscle] = { add: 0, reason: "deload" };
      continue;
    }
    const mainStalled = mains.some((id) => {
      const exercise = input.exercises.get(id);
      return exercise?.primaryMuscle === muscle && input.stalledById.get(id) === true;
    });
    if (mainStalled) {
      steps[muscle] = { add: 0, reason: "stall" };
      continue;
    }
    const room = placementRoom(muscle, input.pair, input.exercises, input.pairSets);
    steps[muscle] = growthAdd(input.sets[muscle], room);
  }
  return steps;
}

function painReports(records: LogDocument[], programId: string | null): PainReport[] {
  if (!programId) return [];
  const out: PainReport[] = [];
  for (const record of records) {
    if (record.programId !== programId) continue;
    for (const entry of record.entries) {
      if (entry.reason?.kind !== "pain") continue;
      const item: PainReport = {
        exerciseId: entry.exerciseId,
        date: record.date,
        workoutId: record.workoutId,
      };
      if (entry.reason.place !== undefined) item.place = entry.reason.place;
      out.push(item);
    }
  }
  return out;
}

export function report(options: ReportOptions): LogReport {
  const log = readLog(options.logPath);
  const programId = readCurrent(options.currentPath);
  const programs = readPrograms(options.programsDir);
  const catalogue = readCatalogue(options.cataloguePath);
  const trainers = new Map(readWeights(options.weightsPath).map((row) => [row.exerciseId, row]));
  const current = programId ? programs.find((program) => program.id === programId) : undefined;
  if (programId && !current) throw new Error(`No Program file for ${programId}`);

  const known = dedupe([
    catalogue,
    log.exercises,
    ...programs.map((program) => program.exercises),
  ]);
  const byId = new Map(known.map((exercise) => [exercise.id, exercise]));
  const listed = reportExercises(catalogue, log.exercises);

  const perWeek = workoutsPerWeek(log.records, programId);
  const muscles = setsPerMuscle(current, byId);

  const stalledById = new Map<string, boolean>();
  for (const exercise of listed) {
    stalledById.set(exercise.id, stalled(exercise, programId, log.records, programs, known));
  }
  for (const id of mainIds(current)) {
    if (stalledById.has(id)) continue;
    const exercise = byId.get(id);
    if (!exercise) continue;
    stalledById.set(id, stalled(exercise, programId, log.records, programs, known));
  }

  const exerciseReports: ExerciseReport[] = listed.map((exercise) => {
    const template = templateFor(exercise, current, trainers);
    const context: NextWeightContext = {
      exercise,
      setGroups: template.setGroups,
      prescriptionId: template.prescriptionId,
    };
    if (template.superset !== undefined) context.superset = template.superset;
    const next = nextWeight(context, {
      log: log.records,
      programs,
      exercises: known,
      asOf: options.asOf,
    }).working;
    const fromLog = hasRecentLog(exercise, log.records, programs, known, options.asOf);
    const source = fromLog ? "log" : trainers.has(exercise.id) ? "trainer" : "empty";
    const first =
      source === "log"
        ? next
        : source === "trainer"
          ? trainerTargets(exercise, trainers.get(exercise.id)!, template.setGroups)
          : emptyTargets(template.setGroups);
    return {
      exerciseId: exercise.id,
      next,
      firstWeight: first,
      restartWeight: easier(exercise, first),
      stalled: stalledById.get(exercise.id) ?? false,
      source,
      lastDoneOn: lastDoneOn(exercise, log.records, known),
    };
  });

  const stalledMainIds = mainIds(current).filter((id) => stalledById.get(id) === true);
  const deloadDue = stalledMainIds.length >= 3;
  const written: LogReport = {
    workoutsPerWeek: perWeek,
    setsPerMuscle: muscles.sets,
    volumeStep: volumeSteps({
      program: current,
      sets: muscles.sets,
      pair: muscles.pair,
      pairSets: muscles.pairSets,
      exercises: byId,
      stalledById,
      deloadDue,
    }),
    exercises: exerciseReports,
    stalledMainIds,
    deloadDue,
    pain: painReports(log.records, programId),
  };

  mkdirSync(path.dirname(options.outPath), { recursive: true });
  writeFileSync(options.outPath, `${JSON.stringify(written, null, 2)}\n`);
  return written;
}
