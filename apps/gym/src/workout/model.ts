import {
  FORMAT_VERSION,
  nextWeight,
  warmUpTargets,
  type DropLogSet,
  type Effort,
  type Exercise,
  type LogDocument,
  type LogEntry,
  type LoggedFigures,
  type NextWeightContext,
  type Prescription,
  type ProgramDocument,
  type Workout,
  type WorkingLogSet,
} from "@gym/core";
import type { InProgressWorkout, SessionEntry, SessionFigures, SessionTarget } from "../storage/types.js";
import { figuresFromTarget } from "./deviations.js";

export type WorkoutUnit = {
  id: string;
  prescriptions: Prescription[];
};

export function formatWorkoutDate(now: Date): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatLogDate(isoDay: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDay);
  if (match === null) return isoDay;
  return `${match[3]}.${match[2]}.${match[1]}`;
}

export function workoutUnits(workout: Workout): WorkoutUnit[] {
  const units: WorkoutUnit[] = [];
  for (const prescription of workout.prescriptions) {
    const superset = prescription.superset;
    const last = units.at(-1);
    if (superset !== undefined && last !== undefined && last.id === `superset:${superset}`) {
      last.prescriptions.push(prescription);
      continue;
    }
    units.push({
      id: superset === undefined ? prescription.id : `superset:${superset}`,
      prescriptions: [prescription],
    });
  }
  return units;
}

export function sessionForWorkout(
  inProgress: InProgressWorkout | null,
  programId: string,
  workoutId: string,
): InProgressWorkout | null {
  if (inProgress === null) return null;
  if (inProgress.programId !== programId || inProgress.workoutId !== workoutId) return null;
  return inProgress;
}

export function freshEntries(
  workout: Workout,
  exercises: Exercise[],
  programs: ProgramDocument[],
  log: LogDocument[],
  asOf: string,
): SessionEntry[] {
  return workout.prescriptions.map((prescription) => {
    const exercise = exercises.find((item) => item.id === prescription.exerciseId);
    if (exercise === undefined) {
      return {
        prescriptionId: prescription.id,
        exerciseId: prescription.exerciseId,
        skipped: false,
        warmUps: [],
        sets: [],
        drops: [],
      };
    }
    const context: NextWeightContext = {
      exercise,
      setGroups: prescription.setGroups,
      prescriptionId: prescription.id,
    };
    if (prescription.drops !== undefined) context.drops = prescription.drops;
    if (prescription.superset !== undefined) context.superset = prescription.superset;
    const targets = nextWeight(context, { log, programs, exercises, asOf });
    return {
      prescriptionId: prescription.id,
      exerciseId: prescription.exerciseId,
      skipped: false,
      warmUps: targets.warmUps,
      sets: targets.working.map(figuresFromTarget),
      drops: targets.drops.map(figuresFromTarget),
    };
  });
}

function effortPhrase(effort: Effort): string {
  if (effort.kind === "to-failure") return "до відмови";
  if (effort.max === 1) return "щоб останнє повторення було складним";
  if (effort.max === 2) return "щоб останні два повтори було складно";
  if (effort.max === 3) return "щоб останні три повтори було складно";
  return `щоб останні ${effort.max} повторень було складно`;
}

export function effortLine(prescription: Prescription): string | null {
  for (const group of prescription.setGroups) {
    if (group.role === "working") return effortPhrase(group.effort);
  }
  return null;
}

export function formatWarmUpLine(warmUps: SessionTarget[]): string | null {
  if (warmUps.length === 0) return null;
  const parts = warmUps.map((set) => `${formatKg(set.weight)} × ${formatReps(set.reps)}`);
  return `Розминочний підхід · ${parts.join(" · ")}`;
}

export function formatClosedSets(entry: SessionEntry, exercise: Exercise | undefined): string {
  if (entry.skipped) return "Не виконано";
  return [...entry.sets, ...entry.drops]
    .map((set) =>
      set.skipped ? "пропущено" : `${formatClosedWeight(exercise, set.actualWeight)} × ${formatReps(set.actualReps)}`,
    )
    .join(", ");
}

export function formatKilograms(weight: number): string {
  return `${formatNumber(weight)} кг`;
}

export function formatOpenWeight(exercise: Exercise, weight: number | null): string {
  if ((weight === null || weight === 0) && exercise.equipment === "bodyweight") return "Власна вага";
  if (weight === null) return "Ввести";
  return `${formatNumber(weight)} кг`;
}

export function formatReps(reps: number | null): string {
  if (reps === null) return "—";
  return String(reps);
}

export function noteCopy(
  prescriptionNote: string | undefined,
  workoutNote: string | undefined,
): { preview: string; parts: string[] } | null {
  const parts = [prescriptionNote, workoutNote].filter(
    (part): part is string => part !== undefined && part.trim() !== "",
  );
  if (parts.length === 0) return null;
  const oneLine = parts.join(" · ");
  const max = 42;
  const preview = oneLine.length <= max ? oneLine : `${oneLine.slice(0, max).trimEnd()}…`;
  return { preview, parts };
}

function countedExerciseIds(exerciseId: string, exercises: Exercise[]): Set<string> {
  const ids = new Set<string>([exerciseId]);
  for (const exercise of exercises) {
    if (exercise.unchecked && exercise.mapsTo === exerciseId) ids.add(exercise.id);
  }
  return ids;
}

export function lastTimeText(
  exerciseId: string,
  programs: ProgramDocument[],
  log: LogDocument[],
  exercises: Exercise[],
): string | null {
  const ids = countedExerciseIds(exerciseId, exercises);
  const ordered = log.map((record, index) => ({ record, index }));
  ordered.sort((a, b) => {
    const byDate = b.record.date.localeCompare(a.record.date);
    if (byDate !== 0) return byDate;
    return b.index - a.index;
  });
  for (const { record } of ordered) {
    const program = programs.find((item) => item.id === record.programId);
    const workout = program?.workouts.find((item) => item.id === record.workoutId);
    if (workout === undefined || workout.deload === true) continue;
    const entry = record.entries.find((item) => ids.has(item.exerciseId));
    if (entry === undefined || entry.sets.length === 0) continue;
    return entry.sets
      .map((set) => {
        const weight = formatPlain(set.actualWeight ?? set.prefilledWeight);
        const reps = formatReps(set.actualReps ?? set.prefilledReps);
        return `${weight} × ${reps}`;
      })
      .join(", ");
  }
  return null;
}

export function isUntouched(entry: SessionEntry): boolean {
  if (entry.skipped) return false;
  return [...entry.sets, ...entry.drops].every(
    (set) => !set.skipped && set.actualWeight === set.prefilledWeight && set.actualReps === set.prefilledReps,
  );
}

export function entryChanged(entry: SessionEntry, prescribedExerciseId: string): boolean {
  if (entry.reason !== undefined) return true;
  if (entry.exerciseId !== prescribedExerciseId) return true;
  if (entry.replacedPrescriptionId !== undefined) return true;
  return !isUntouched(entry);
}

export function hasMissingWeight(entries: SessionEntry[], exercises: Exercise[]): boolean {
  return entries.some((entry) => {
    if (entry.skipped) return false;
    const exercise = exercises.find((item) => item.id === entry.exerciseId);
    if (exercise?.equipment === "bodyweight") return false;
    return entry.sets.some((set) => !set.skipped && set.actualWeight === null);
  });
}

export function entriesFromLog(workout: Workout, record: LogDocument, exercises: Exercise[]): SessionEntry[] {
  const used = new Set<string>();
  const fromWorkout = workout.prescriptions.map((prescription) => {
    const logged = record.entries.find((entry) => entry.prescriptionId === prescription.id);
    if (logged === undefined) {
      return {
        prescriptionId: prescription.id,
        exerciseId: prescription.exerciseId,
        skipped: false,
        warmUps: [],
        sets: [],
        drops: [],
      };
    }
    used.add(logged.prescriptionId);
    const exercise = exercises.find((item) => item.id === logged.exerciseId);
    return sessionFromLogged(logged, warmUpsFromLogged(prescription, exercise, logged));
  });
  const extras = record.entries
    .filter((entry) => !used.has(entry.prescriptionId))
    .map((entry) => sessionFromLogged(entry, []));
  return [...fromWorkout, ...extras];
}

function warmUpsFromLogged(
  prescription: Prescription,
  exercise: Exercise | undefined,
  logged: LogEntry,
): SessionTarget[] {
  if (exercise === undefined) return [];
  const working = logged.sets
    .filter((set) => set.role === "working")
    .map((set) => ({ weight: set.prefilledWeight, reps: set.prefilledReps }));
  return warmUpTargets(exercise, prescription.setGroups, working);
}

function sessionFromLogged(logged: LogEntry, warmUps: SessionTarget[]): SessionEntry {
  const entry: SessionEntry = {
    prescriptionId: logged.prescriptionId,
    exerciseId: logged.exerciseId,
    skipped: logged.skipped,
    warmUps,
    sets: logged.sets.filter((set) => set.role === "working").map(figuresFromLog),
    drops: logged.sets.filter((set) => set.role === "drop").map(figuresFromLog),
  };
  if (logged.replacedPrescriptionId !== undefined) entry.replacedPrescriptionId = logged.replacedPrescriptionId;
  if (logged.reason !== undefined) entry.reason = logged.reason;
  return entry;
}

function figuresFromLog(set: LoggedFigures): SessionFigures {
  return {
    prefilledWeight: set.prefilledWeight,
    prefilledReps: set.prefilledReps,
    actualWeight: set.actualWeight,
    actualReps: set.actualReps,
    skipped: set.skipped,
    weightEdited: set.actualWeight !== set.prefilledWeight,
  };
}

export function toLogDocument(
  entries: SessionEntry[],
  meta: { id: string; date: string; programId: string; workoutId: string; lap: number },
): LogDocument {
  return {
    version: FORMAT_VERSION,
    id: meta.id,
    date: meta.date,
    programId: meta.programId,
    workoutId: meta.workoutId,
    lap: meta.lap,
    entries: entries.map((entry) => {
      const parentSetIndex = entry.sets.length - 1;
      const sets: Array<WorkingLogSet | DropLogSet> = entry.sets.map((set) => toWorking(entry.skipped, set));
      if (parentSetIndex >= 0) {
        for (const drop of entry.drops) sets.push(toDrop(entry.skipped, drop, parentSetIndex));
      }
      const loggedEntry: LogDocument["entries"][number] = {
        prescriptionId: entry.prescriptionId,
        exerciseId: entry.exerciseId,
        skipped: entry.skipped,
        sets,
      };
      if (entry.replacedPrescriptionId !== undefined) {
        loggedEntry.replacedPrescriptionId = entry.replacedPrescriptionId;
      }
      if (entry.reason !== undefined) loggedEntry.reason = entry.reason;
      return loggedEntry;
    }),
  };
}

function toWorking(entrySkipped: boolean, set: SessionFigures): WorkingLogSet {
  return { role: "working", ...logged(entrySkipped, set) };
}

function toDrop(entrySkipped: boolean, set: SessionFigures, parentSetIndex: number): DropLogSet {
  return { role: "drop", parentSetIndex, ...logged(entrySkipped, set) };
}

function logged(entrySkipped: boolean, set: SessionFigures) {
  const skipped = entrySkipped || set.skipped;
  return {
    prefilledWeight: set.prefilledWeight,
    prefilledReps: set.prefilledReps,
    actualWeight: skipped ? null : set.actualWeight,
    actualReps: skipped ? null : set.actualReps,
    skipped,
  };
}

function formatKg(weight: number | null): string {
  if (weight === null) return "—";
  return `${formatNumber(weight)} кг`;
}

function formatClosedWeight(exercise: Exercise | undefined, weight: number | null): string {
  if ((weight === null || weight === 0) && exercise?.equipment === "bodyweight") return "Власна вага";
  return formatPlain(weight);
}

function formatPlain(weight: number | null): string {
  if (weight === null) return "—";
  return formatNumber(weight);
}

function formatNumber(weight: number): string {
  const rounded = Math.round(weight * 1000) / 1000;
  return String(rounded);
}
