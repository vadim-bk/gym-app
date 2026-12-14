import type {
  Drop,
  Exercise,
  LogDocument,
  LogEntry,
  LogSet,
  Prescription,
  ProgramDocument,
  Quantity,
  SetGroup,
  WarmUpGroup,
  WorkingGroup,
  WorkingLogSet,
} from "./format.js";
import { DEFAULT_WEIGHT_STEPS, weightStepsAt } from "./weight-step.js";

export type SetTarget = {
  weight: number | null;
  reps: number | null;
};

export type NextWeightTargets = {
  warmUps: SetTarget[];
  working: SetTarget[];
  drops: SetTarget[];
};

export type NextWeightContext = {
  exercise: Exercise;
  setGroups: SetGroup[];
  drops?: Drop[];
  prescriptionId: string;
  superset?: string;
  substitution?: {
    substitutedExercise: Exercise;
  };
};

export type NextWeightOptions = {
  log: LogDocument[];
  programs: ProgramDocument[];
  exercises: Exercise[];
  asOf: string;
};

export type WorkingSetSnapshot = {
  weight: number | null;
  reps: number;
};

export type WorkoutResult = {
  sets: WorkingSetSnapshot[];
};

const BARBELL_EMPTY_KG = 20;

type ExpandedWorking = {
  repsMin: number;
  repsMax: number;
  prescriptionWeight: Quantity;
  prescriptionReps: Quantity;
};

type ReplaySet = {
  weight: number | null;
  reps: number;
  repsMin: number;
  repsMax: number;
};

type ReplayState = {
  sets: ReplaySet[];
  failuresAfterLastWeightStep: number;
  steppedBack: boolean;
  awaitingMissCheck: boolean;
};

function quantityBounds(q: Quantity): { min: number; max: number } | null {
  if (q === null) return null;
  if (typeof q === "number") return { min: q, max: q };
  return { min: q.min, max: q.max };
}

function isRange(q: Quantity): q is { min: number; max: number } {
  return q !== null && typeof q === "object";
}

function expandWorkingGroups(setGroups: SetGroup[]): ExpandedWorking[] {
  const out: ExpandedWorking[] = [];
  for (const group of setGroups) {
    if (group.role !== "working") continue;
    const bounds = quantityBounds(group.reps);
    if (!bounds) continue;
    for (let i = 0; i < group.count; i += 1) {
      out.push({
        repsMin: bounds.min,
        repsMax: bounds.max,
        prescriptionWeight: group.weight,
        prescriptionReps: group.reps,
      });
    }
  }
  return out;
}

function warmUpGroups(setGroups: SetGroup[]): WarmUpGroup[] {
  return setGroups.filter((g): g is WarmUpGroup => g.role === "warm-up");
}

export function roundWeightDown(exercise: Pick<Exercise, "equipment" | "weightStep">, kilograms: number): number {
  if (kilograms <= 0) return 0;
  const step = exercise.weightStep ?? DEFAULT_WEIGHT_STEPS[exercise.equipment];
  if (step.kind === "fixed") {
    return Math.floor(kilograms / step.kilograms) * step.kilograms;
  }
  let w = kilograms;
  for (let guard = 0; guard < 500; guard += 1) {
    const { down } = weightStepsAt(exercise, w);
    if (down <= 0) break;
    const snapped = Math.floor((w + 1e-9) / down) * down;
    if (snapped >= w - 1e-9) return snapped;
    w = snapped;
  }
  return 0;
}

function stepWeight(exercise: Exercise, weight: number, direction: "up" | "down"): number {
  const { up, down } = weightStepsAt(exercise, weight);
  const delta = direction === "up" ? up : down;
  if (exercise.equipment === "assisted") {
    return roundWeightDown(exercise, direction === "up" ? weight - delta : weight + delta);
  }
  return roundWeightDown(exercise, direction === "up" ? weight + delta : weight - delta);
}

function exerciseIdsForLookup(exercise: Exercise, exercises: Exercise[]): string[] {
  const ids = new Set<string>([exercise.id]);
  for (const e of exercises) {
    if (e.unchecked && e.mapsTo === exercise.id) ids.add(e.id);
  }
  return [...ids];
}

function findProgram(programs: ProgramDocument[], programId: string): ProgramDocument | undefined {
  return programs.find((p) => p.id === programId);
}

function findWorkout(program: ProgramDocument, workoutId: string) {
  return program.workouts.find((w) => w.id === workoutId);
}

function findPrescription(workout: { prescriptions: Prescription[] }, prescriptionId: string) {
  return workout.prescriptions.find((p) => p.id === prescriptionId);
}

function monthsBetween(earlier: string, later: string): number {
  const a = new Date(earlier);
  const b = new Date(later);
  return (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
}

function workingLogSets(entry: LogEntry): WorkingLogSet[] {
  return entry.sets.filter((s): s is WorkingLogSet => s.role === "working");
}

function resolvedFigures(set: LogSet): { weight: number | null; reps: number | null } {
  return {
    weight: set.actualWeight ?? set.prefilledWeight,
    reps: set.actualReps ?? set.prefilledReps,
  };
}

function entryExcluded(entry: LogEntry): boolean {
  if (entry.skipped) return true;
  if (entry.reason?.kind === "pain") return true;
  return workingLogSets(entry).some((s) => s.skipped);
}

type CountedEntry = {
  log: LogDocument;
  entry: LogEntry;
  prescription: Prescription;
};

function collectCountedEntries(
  context: NextWeightContext,
  options: NextWeightOptions,
): CountedEntry[] {
  const historyExercise = context.substitution?.substitutedExercise ?? context.exercise;
  const lookupIds = new Set(exerciseIdsForLookup(historyExercise, options.exercises));

  const sorted = [...options.log].sort((a, b) => a.date.localeCompare(b.date));
  const out: CountedEntry[] = [];

  for (const log of sorted) {
    if (monthsBetween(log.date, options.asOf) > 3) continue;
    const program = findProgram(options.programs, log.programId);
    if (!program) continue;
    const workout = findWorkout(program, log.workoutId);
    if (!workout || workout.deload) continue;

    for (const entry of log.entries) {
      if (!lookupIds.has(entry.exerciseId)) continue;
      if (
        entry.replacedPrescriptionId === context.prescriptionId &&
        entry.exerciseId !== historyExercise.id
      ) {
        continue;
      }
      if (entryExcluded(entry)) continue;

      const prescription = findPrescription(workout, entry.prescriptionId);
      if (!prescription) continue;

      if ((context.superset ?? null) !== (prescription.superset ?? null)) continue;

      out.push({ log, entry, prescription });
    }
  }

  return out;
}

function actualWorkingSets(entry: LogEntry): WorkingSetSnapshot[] {
  return workingLogSets(entry).map((s) => {
    const fig = resolvedFigures(s);
    return {
      weight: fig.weight,
      reps: fig.reps ?? 0,
    };
  });
}

function baselineTargetsFromPrescription(template: ExpandedWorking[], exercise: Exercise): ReplaySet[] {
  return template.map((slot) => {
    let weight: number | null = null;
    if (typeof slot.prescriptionWeight === "number") {
      weight = roundWeightDown(exercise, slot.prescriptionWeight);
    } else if (isRange(slot.prescriptionWeight)) {
      weight = roundWeightDown(exercise, slot.prescriptionWeight.min);
    }
    return { weight, reps: slot.repsMin, repsMin: slot.repsMin, repsMax: slot.repsMax };
  });
}

function topGoal(state: ReplayState, set: ReplaySet): number {
  return state.steppedBack ? set.repsMax + 2 : set.repsMax;
}

function copyState(state: ReplayState): ReplayState {
  return {
    sets: state.sets.map((s) => ({ ...s })),
    failuresAfterLastWeightStep: state.failuresAfterLastWeightStep,
    steppedBack: state.steppedBack,
    awaitingMissCheck: state.awaitingMissCheck,
  };
}

function weightFromActual(set: ReplaySet, actual: WorkingSetSnapshot | undefined): number | null {
  return actual?.weight ?? set.weight;
}

function stepAllWeights(
  exercise: Exercise,
  sets: ReplaySet[],
  actual: WorkingSetSnapshot[],
): ReplaySet[] {
  return sets.map((s, i) => {
    let weight = weightFromActual(s, actual[i]);
    if (exercise.repsOnly) {
      return { ...s, weight: null, reps: s.repsMin };
    }
    if (exercise.equipment === "bodyweight") {
      if (weight === null || weight === 0) {
        weight = roundWeightDown(exercise, weightStepsAt(exercise, 0).up);
      } else {
        weight = stepWeight(exercise, weight, "up");
      }
    } else if (weight !== null) {
      weight = stepWeight(exercise, weight, "up");
    }
    return { ...s, weight, reps: s.repsMin };
  });
}

function progressedTargets(
  exercise: Exercise,
  state: ReplayState,
  actual: WorkingSetSnapshot[],
): ReplayState {
  const next = copyState(state);

  if (exercise.repsOnly) {
    const allAtTop = next.sets.every((s, j) => (actual[j]?.reps ?? s.reps) >= s.repsMax);
    next.sets = next.sets.map((s, i) => {
      const done = actual[i]?.reps ?? s.reps;
      if (done >= 20) return { ...s, reps: 20, weight: null };
      if (allAtTop) {
        return { ...s, reps: Math.min(20, s.repsMin + 1), weight: null };
      }
      if (done < s.repsMax) {
        return { ...s, reps: Math.min(20, done + 1), weight: null };
      }
      return { ...s, reps: done, weight: null };
    });
    next.awaitingMissCheck = false;
    next.failuresAfterLastWeightStep = 0;
    return next;
  }

  const performed = actual.map((a, i) => ({
    weight: weightFromActual(next.sets[i]!, a),
    reps: a.reps,
  }));

  if (next.awaitingMissCheck) {
    const belowBottom = performed.some((a, i) => a.reps < next.sets[i]!.repsMin);
    if (belowBottom) {
      next.failuresAfterLastWeightStep += 1;
      if (next.failuresAfterLastWeightStep < 2) {
        return next;
      }
      next.sets = next.sets.map((s) => {
        if (s.weight === null || s.weight === 0) {
          return { ...s, reps: s.repsMin };
        }
        return { ...s, weight: stepWeight(exercise, s.weight, "down"), reps: s.repsMin };
      });
      next.failuresAfterLastWeightStep = 0;
      next.awaitingMissCheck = false;
      next.steppedBack = true;
      return next;
    }
    next.awaitingMissCheck = false;
    next.failuresAfterLastWeightStep = 0;
  }

  const readyForWeightStep = performed.every((a, i) => a.reps >= topGoal(next, next.sets[i]!));
  if (readyForWeightStep) {
    next.sets = stepAllWeights(exercise, next.sets, performed);
    next.awaitingMissCheck = true;
    next.failuresAfterLastWeightStep = 0;
    next.steppedBack = false;
    return next;
  }

  next.sets = next.sets.map((s, i) => {
    const done = performed[i]!.reps;
    const w = performed[i]!.weight;
    if (done < topGoal(next, s)) {
      return { ...s, weight: w, reps: done + 1 };
    }
    return { ...s, weight: w, reps: done };
  });
  next.awaitingMissCheck = false;
  return next;
}

function equalSetTemplate(groups: SetGroup[]): boolean {
  const working = groups.filter((g): g is WorkingGroup => g.role === "working");
  if (working.length !== 1) return false;
  return working[0]!.count > 1;
}

function adoptLadderFromEqualSets(
  template: ExpandedWorking[],
  prescriptionGroups: SetGroup[],
  actual: WorkingSetSnapshot[],
): ReplaySet[] | null {
  if (!equalSetTemplate(prescriptionGroups)) return null;
  if (actual.length !== template.length || template.length < 3) return null;
  const reps = actual.map((a) => a.reps);
  if (reps.every((r) => r === reps[0])) return null;
  if (reps[reps.length - 1]! < template[0]!.repsMax) return null;
  if (reps.some((r, i) => i > 0 && r < reps[i - 1]!)) return null;
  const weight =
    actual[0]?.weight ??
    (typeof template[0]?.prescriptionWeight === "number" ? template[0].prescriptionWeight : null);
  return actual.map((a) => ({
    weight,
    reps: a.reps,
    repsMin: a.reps,
    repsMax: a.reps,
  }));
}

function replayProgression(
  exercise: Exercise,
  template: ExpandedWorking[],
  counted: CountedEntry[],
): { sets: ReplaySet[]; steppedBack: boolean } {
  let shape = template;
  let state: ReplayState = {
    sets: baselineTargetsFromPrescription(template, exercise),
    failuresAfterLastWeightStep: 0,
    steppedBack: false,
    awaitingMissCheck: false,
  };

  for (const { entry, prescription } of counted) {
    let actual = actualWorkingSets(entry);
    if (actual.length !== state.sets.length) continue;

    if (shape === template && actual.length >= 2 && equalSetTemplate(prescription.setGroups)) {
      const adopted = adoptLadderFromEqualSets(template, prescription.setGroups, actual);
      if (adopted) {
        shape = adopted.map((s) => ({
          repsMin: s.repsMin,
          repsMax: s.repsMax,
          prescriptionWeight: template[0]!.prescriptionWeight,
          prescriptionReps: s.repsMin,
        }));
        state.sets = adopted;
      }
    }

    state = progressedTargets(exercise, state, actual);
  }

  const sets = state.sets.map((s, i) => {
    const slot = shape[i] ?? template[i]!;
    return { ...s, repsMin: slot.repsMin, repsMax: slot.repsMax };
  });
  return { sets, steppedBack: state.steppedBack };
}

function applyPrefill(
  exercise: Exercise,
  template: ExpandedWorking[],
  ruleSets: ReplaySet[],
  hasHistory: boolean,
  steppedBack: boolean,
): SetTarget[] {
  return template.map((slot, i) => {
    const rule = ruleSets[i];
    let weight: number | null = rule?.weight ?? null;
    let reps: number | null = rule?.reps ?? null;

    if (typeof slot.prescriptionWeight === "number") {
      if (!hasHistory || typeof slot.prescriptionReps === "number") {
        weight = roundWeightDown(exercise, slot.prescriptionWeight);
      }
    } else if (isRange(slot.prescriptionWeight)) {
      if (!hasHistory) {
        weight = roundWeightDown(exercise, slot.prescriptionWeight.min);
      } else if (weight !== null) {
        const clamped = Math.min(slot.prescriptionWeight.max, Math.max(slot.prescriptionWeight.min, weight));
        weight = roundWeightDown(exercise, clamped);
      }
    } else if (slot.prescriptionWeight === null && !hasHistory) {
      weight = null;
    }

    if (typeof slot.prescriptionReps === "number" && !hasHistory) {
      reps = slot.prescriptionReps;
    } else if (isRange(slot.prescriptionReps)) {
      if (!hasHistory) {
        reps = slot.prescriptionReps.min;
      } else if (reps !== null) {
        const ceiling = steppedBack ? slot.prescriptionReps.max + 2 : slot.prescriptionReps.max;
        reps = Math.min(ceiling, Math.max(slot.prescriptionReps.min, reps));
      }
    } else if (slot.prescriptionReps === null && !hasHistory) {
      reps = null;
    }

    if (weight !== null) weight = roundWeightDown(exercise, weight);
    return { weight, reps };
  });
}

function warmUpWeight(exercise: Exercise, workingWeight: number | null, reps: Quantity): number | null {
  if (workingWeight === null) return null;
  const bounds = quantityBounds(reps);
  const repTarget = bounds?.max ?? bounds?.min ?? 12;
  if (repTarget >= 15) {
    if (exercise.equipment === "barbell") return BARBELL_EMPTY_KG;
    const { up } = weightStepsAt(exercise, workingWeight);
    return roundWeightDown(exercise, up);
  }
  return roundWeightDown(exercise, workingWeight * 0.7);
}

function computeWarmUps(exercise: Exercise, setGroups: SetGroup[], working: SetTarget[]): SetTarget[] {
  const groups = warmUpGroups(setGroups);
  if (groups.length === 0) return [];
  const mainWorkingWeight = working.find((w) => w.weight !== null)?.weight ?? working[0]?.weight ?? null;

  if (groups.length === 1) {
    const g = groups[0]!;
    return [{ weight: warmUpWeight(exercise, mainWorkingWeight, g.reps), reps: quantityBounds(g.reps)?.min ?? null }];
  }

  return groups.map((g) => ({
    weight: warmUpWeight(exercise, mainWorkingWeight, g.reps),
    reps: quantityBounds(g.reps)?.min ?? null,
  }));
}

function computeDrops(exercise: Exercise, drops: Drop[] | undefined, working: SetTarget[]): SetTarget[] {
  if (!drops?.length) return [];
  return drops.map((drop) => {
    const parent = working[working.length - 1];
    if (!parent || parent.weight === null) {
      if (typeof drop.weight === "number") {
        return { weight: roundWeightDown(exercise, drop.weight), reps: quantityBounds(drop.reps)?.min ?? null };
      }
      return { weight: null, reps: quantityBounds(drop.reps)?.min ?? null };
    }
    const weight = roundWeightDown(exercise, parent.weight * 0.75);
    return {
      weight,
      reps: drop.reps === null ? null : (quantityBounds(drop.reps)?.min ?? parent.reps),
    };
  });
}

export function nextWeight(context: NextWeightContext, options: NextWeightOptions): NextWeightTargets {
  const template = expandWorkingGroups(context.setGroups);
  const progressionExercise = context.substitution?.substitutedExercise ?? context.exercise;
  const counted = collectCountedEntries(context, options);
  const replayed =
    template.length === 0
      ? { sets: [] as ReplaySet[], steppedBack: false }
      : replayProgression(progressionExercise, template, counted);
  const working = applyPrefill(
    progressionExercise,
    template,
    replayed.sets,
    counted.length > 0,
    replayed.steppedBack,
  );
  return {
    warmUps: computeWarmUps(progressionExercise, context.setGroups, working),
    working,
    drops: computeDrops(progressionExercise, context.drops, working),
  };
}

function totalRepsAtWeights(sets: WorkingSetSnapshot[]): number {
  return sets.reduce((sum, s) => sum + s.reps, 0);
}

function maxWeight(exercise: Exercise, sets: WorkingSetSnapshot[]): number | null {
  const weights = sets.map((s) => s.weight).filter((w): w is number => w !== null);
  if (weights.length === 0) return null;
  if (exercise.equipment === "assisted") return Math.min(...weights);
  return Math.max(...weights);
}

export function isBetterResult(exercise: Exercise, earlier: WorkoutResult, later: WorkoutResult): boolean {
  const w1 = maxWeight(exercise, earlier.sets);
  const w2 = maxWeight(exercise, later.sets);
  if (w1 !== null && w2 !== null && w1 !== w2) {
    return exercise.equipment === "assisted" ? w2 < w1 : w2 > w1;
  }
  if (w1 !== null && w2 !== null && w1 === w2) {
    const sameWeights =
      earlier.sets.length === later.sets.length &&
      earlier.sets.every((s, i) => s.weight === later.sets[i]?.weight);
    if (sameWeights && totalRepsAtWeights(later.sets) > totalRepsAtWeights(earlier.sets)) {
      return true;
    }
  }
  if (w1 === null && w2 === null) {
    return totalRepsAtWeights(later.sets) > totalRepsAtWeights(earlier.sets);
  }
  return false;
}

export function exerciseStalled(
  exercise: Exercise,
  programResults: WorkoutResult[],
  baseline: WorkoutResult | null,
): boolean {
  let best = baseline;
  for (const result of programResults) {
    if (best === null) {
      best = result;
      continue;
    }
    if (isBetterResult(exercise, best, result)) {
      best = result;
    }
  }
  if (best === null) return false;
  return programResults.every((r) => !isBetterResult(exercise, best!, r));
}