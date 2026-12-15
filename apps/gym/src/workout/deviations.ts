import {
  nextWeight,
  weightStepsAt,
  type Exercise,
  type LogDocument,
  type NextWeightContext,
  type PainPlace,
  type Prescription,
  type ProgramDocument,
  type SetTarget,
} from "@gym/core";
import type { SessionEntry, SessionFigures } from "../storage/types.js";

export type SetList = "sets" | "drops";

export function figuresFromTarget(target: SetTarget): SessionFigures {
  return {
    prefilledWeight: target.weight,
    prefilledReps: target.reps,
    actualWeight: target.weight,
    actualReps: target.reps,
    skipped: false,
    weightEdited: false,
  };
}

export function setDiffers(set: SessionFigures): boolean {
  return set.skipped || set.actualWeight !== set.prefilledWeight || set.actualReps !== set.prefilledReps;
}

export function decrementReps(entry: SessionEntry, list: SetList, index: number): SessionEntry {
  const set = entry[list][index];
  if (set === undefined || set.actualReps === null || set.actualReps <= 1) return entry;
  return setReps(entry, list, index, set.actualReps - 1);
}

export function setReps(entry: SessionEntry, list: SetList, index: number, reps: number): SessionEntry {
  return mapSet(entry, list, index, (set) => ({ ...set, actualReps: reps, skipped: false }));
}

export function applyWeight(entry: SessionEntry, list: SetList, index: number, weight: number): SessionEntry {
  const sets = entry[list];
  if (sets[index] === undefined) return entry;
  const next = sets.map((set, setIndex) => {
    if (setIndex === index) {
      return { ...set, actualWeight: weight, weightEdited: true, skipped: false };
    }
    if (setIndex > index && set.weightEdited !== true && !set.skipped) {
      return { ...set, actualWeight: weight };
    }
    return set;
  });
  if (list === "sets") return { ...entry, sets: next };
  return { ...entry, drops: next };
}

export function skipSet(entry: SessionEntry, list: SetList, index: number): SessionEntry {
  return mapSet(entry, list, index, (set) => ({ ...set, skipped: true }));
}

export function resetSet(entry: SessionEntry, list: SetList, index: number): SessionEntry {
  return mapSet(entry, list, index, (set) => ({
    ...set,
    actualWeight: set.prefilledWeight,
    actualReps: set.prefilledReps,
    skipped: false,
    weightEdited: false,
  }));
}

export function skipWholeExercise(entry: SessionEntry): SessionEntry {
  return { ...entry, skipped: true };
}

export function restoreWholeExercise(entry: SessionEntry): SessionEntry {
  return { ...entry, skipped: false };
}

export function setPain(entry: SessionEntry, place: PainPlace | null): SessionEntry {
  const next: SessionEntry = {
    prescriptionId: entry.prescriptionId,
    exerciseId: entry.exerciseId,
    skipped: entry.skipped,
    warmUps: entry.warmUps,
    sets: entry.sets,
    drops: entry.drops,
  };
  if (entry.replacedPrescriptionId !== undefined) next.replacedPrescriptionId = entry.replacedPrescriptionId;
  if (place !== null) next.reason = { kind: "pain", place };
  return next;
}

export function weightStepOptions(exercise: Pick<Exercise, "equipment" | "weightStep">, weight: number): number[] {
  const lower: number[] = [];
  let cursor = weight;
  for (let step = 0; step < 2; step += 1) {
    const down = weightStepsAt(exercise, cursor).down;
    const next = roundKg(cursor - down);
    if (!(down > 0) || next < 0 || next === cursor) break;
    lower.push(next);
    cursor = next;
  }
  const higher: number[] = [];
  cursor = weight;
  for (let step = 0; step < 2; step += 1) {
    const up = weightStepsAt(exercise, cursor).up;
    const next = roundKg(cursor + up);
    if (!(up > 0) || next === cursor) break;
    higher.push(next);
    cursor = next;
  }
  return [...lower.reverse(), ...higher];
}

export function substitutionOptions(
  prescription: Prescription,
  exercises: Exercise[],
  currentExerciseId: string,
): { alternatives: Exercise[]; sameGroup: Exercise[] } {
  const prescribed = exercises.find((item) => item.id === prescription.exerciseId);
  const byId = new Map(exercises.map((item) => [item.id, item]));
  const alternatives: Exercise[] = [];
  for (const id of prescription.alternatives ?? []) {
    const exercise = byId.get(id);
    if (exercise === undefined || exercise.id === currentExerciseId) continue;
    alternatives.push(exercise);
  }
  const listed = new Set(alternatives.map((item) => item.id));
  const sameGroup = exercises.filter((exercise) => {
    if (prescribed === undefined) return false;
    if (exercise.muscleGroup !== prescribed.muscleGroup) return false;
    if (exercise.id === prescribed.id || exercise.id === currentExerciseId) return false;
    if (listed.has(exercise.id)) return false;
    if (exercise.kneeBanned || exercise.unchecked) return false;
    return true;
  });
  return { alternatives, sameGroup };
}

export function uncheckedExercise(name: string, basedOn: Exercise): Exercise {
  return {
    id: `unchecked-${crypto.randomUUID()}`,
    name,
    otherNames: [],
    equipment: basedOn.equipment,
    kind: basedOn.kind,
    primaryMuscle: basedOn.primaryMuscle,
    helperMuscles: [],
    muscleGroup: basedOn.muscleGroup,
    perSide: basedOn.perSide,
    kneeBanned: false,
    repsOnly: basedOn.repsOnly,
    unchecked: true,
  };
}

export function substituteEntry(input: {
  entry: SessionEntry;
  prescription: Prescription;
  original: Exercise;
  exercise: Exercise;
  exercises: Exercise[];
  programs: ProgramDocument[];
  log: LogDocument[];
  asOf: string;
}): SessionEntry {
  const substituted = input.exercise.id !== input.prescription.exerciseId;
  const context: NextWeightContext = {
    exercise: input.original,
    setGroups: input.prescription.setGroups,
    prescriptionId: input.prescription.id,
  };
  if (input.prescription.drops !== undefined) context.drops = input.prescription.drops;
  if (input.prescription.superset !== undefined) context.superset = input.prescription.superset;
  if (substituted) context.substitution = { substitutedExercise: input.exercise };
  const targets = nextWeight(context, {
    log: input.log,
    programs: input.programs,
    exercises: input.exercises,
    asOf: input.asOf,
  });
  const next: SessionEntry = {
    prescriptionId: input.entry.prescriptionId,
    exerciseId: input.exercise.id,
    skipped: false,
    warmUps: targets.warmUps,
    sets: targets.working.map(figuresFromTarget),
    drops: targets.drops.map(figuresFromTarget),
  };
  if (substituted) next.replacedPrescriptionId = input.prescription.id;
  return next;
}

export function parseKilograms(raw: string): number | null {
  const normalized = raw.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(normalized)) return null;
  const value = Number(normalized);
  if (!Number.isFinite(value) || value < 0) return null;
  return roundKg(value);
}

export function parseReps(raw: string): number | null {
  const normalized = raw.trim();
  if (!/^\d+$/.test(normalized)) return null;
  const value = Number(normalized);
  if (!Number.isInteger(value) || value < 1) return null;
  return value;
}

function mapSet(
  entry: SessionEntry,
  list: SetList,
  index: number,
  update: (set: SessionFigures) => SessionFigures,
): SessionEntry {
  const sets = entry[list];
  if (sets[index] === undefined) return entry;
  const next = sets.map((set, setIndex) => (setIndex === index ? update(set) : set));
  if (list === "sets") return { ...entry, sets: next };
  return { ...entry, drops: next };
}

function roundKg(value: number): number {
  return Math.round(value * 1000) / 1000;
}
