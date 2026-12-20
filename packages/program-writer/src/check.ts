import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { check as checkFormat } from "@gym/core";
import type { Exercise, Prescription, ProgramDocument, Quantity, Workout } from "@gym/core";
import { MUSCLE_KEYS, type LogReport, type MuscleKey } from "./report.js";

export type ProgramCheck = {
  failures: string[];
  warnings: string[];
  setsPerMuscle: Record<string, number>;
};

export type CheckOptions = {
  programPath: string;
  cataloguePath: string;
  reportPath?: string;
  currentProgramPath?: string;
  outPath?: string;
};

const PRIORITY: MuscleKey[] = ["chest", "back", "side-delts", "rear-delts", "biceps", "triceps"];
const ISOLATION_MUSCLES = new Set<string>(["side-delts", "rear-delts", "biceps", "triceps"]);
const FREE_WEIGHT_OR_SMITH = new Set(["barbell", "dumbbell", "bodyweight", "smith"]);
const LABELS = ["A", "B", "A", "B", "A", "B", "A", "B"] as const;
const MOVEMENT_PATTERNS = [
  "horizontal-push",
  "horizontal-pull",
  "vertical-push",
  "vertical-pull",
  "leg-press",
  "hip-hinge",
] as const;

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, "utf8")) as unknown;
}

function readCatalogue(file: string): Exercise[] {
  const parsed = readJson(file);
  if (!Array.isArray(parsed)) throw new Error("catalogue must be a JSON array");
  return parsed as Exercise[];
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

function workingSets(prescription: Prescription): number {
  let count = 0;
  for (const group of prescription.setGroups) {
    if (group.role === "working") count += group.count;
  }
  return count;
}

function workoutWorkingSets(workout: Workout): number {
  let count = 0;
  for (const prescription of workout.prescriptions) count += workingSets(prescription);
  return count;
}

function lookup(
  exerciseId: string,
  program: ProgramDocument,
  catalogue: Map<string, Exercise>,
): Exercise | undefined {
  return program.exercises.find((exercise) => exercise.id === exerciseId) ?? catalogue.get(exerciseId);
}

function firstNormal(program: ProgramDocument, label: "A" | "B"): Workout | undefined {
  return program.workouts.find((workout) => workout.label === label && workout.deload !== true);
}

function weeklySets(program: ProgramDocument, catalogue: Map<string, Exercise>): Record<MuscleKey, number> {
  const halves = zeroMuscles();
  for (const workout of [firstNormal(program, "A"), firstNormal(program, "B")]) {
    if (!workout) continue;
    for (const prescription of workout.prescriptions) {
      const sets = workingSets(prescription);
      const exercise = lookup(prescription.exerciseId, program, catalogue);
      if (!exercise || sets === 0) continue;
      if (isMuscleKey(exercise.primaryMuscle)) halves[exercise.primaryMuscle] += sets * 2;
      for (const helper of exercise.helperMuscles) {
        if (isMuscleKey(helper)) halves[helper] += sets;
      }
    }
  }
  const sets = zeroMuscles();
  for (const key of MUSCLE_KEYS) sets[key] = halves[key] / 2;
  return sets;
}

function labelsAlternate(program: ProgramDocument): boolean {
  if (program.workouts.length !== 8) return false;
  return program.workouts.every((workout, index) => workout.label === LABELS[index]);
}

function kneeBannedUsed(program: ProgramDocument, catalogue: Map<string, Exercise>): boolean {
  for (const workout of program.workouts) {
    for (const prescription of workout.prescriptions) {
      const exercise = lookup(prescription.exerciseId, program, catalogue);
      if (exercise?.kneeBanned) return true;
      for (const alternativeId of prescription.alternatives ?? []) {
        if (lookup(alternativeId, program, catalogue)?.kneeBanned) return true;
      }
    }
  }
  return false;
}

function workoutLengthFails(program: ProgramDocument): boolean {
  return program.workouts.some(
    (workout) => workout.prescriptions.length < 5 || workout.prescriptions.length > 7,
  );
}

function musclesInWorkout(
  workout: Workout,
  program: ProgramDocument,
  catalogue: Map<string, Exercise>,
): Set<string> {
  const muscles = new Set<string>();
  for (const prescription of workout.prescriptions) {
    const exercise = lookup(prescription.exerciseId, program, catalogue);
    if (!exercise) continue;
    muscles.add(exercise.primaryMuscle);
    if (exercise.kind === "compound") {
      for (const helper of exercise.helperMuscles) muscles.add(helper);
    }
  }
  return muscles;
}

function priorityMusclesFail(program: ProgramDocument, catalogue: Map<string, Exercise>): boolean {
  return program.workouts.some((workout) => {
    const muscles = musclesInWorkout(workout, program, catalogue);
    return PRIORITY.some((muscle) => !muscles.has(muscle));
  });
}

function hasPrimary(
  workout: Workout,
  muscle: string,
  program: ProgramDocument,
  catalogue: Map<string, Exercise>,
): boolean {
  return workout.prescriptions.some(
    (prescription) => lookup(prescription.exerciseId, program, catalogue)?.primaryMuscle === muscle,
  );
}

function legsAndAbsFail(program: ProgramDocument, catalogue: Map<string, Exercise>): boolean {
  const labeled = program.workouts.filter((workout) => workout.label === "A" || workout.label === "B");
  if (labeled.some((workout) => !hasPrimary(workout, "legs", program, catalogue))) return true;
  const workoutsA = labeled.filter((workout) => workout.label === "A");
  const workoutsB = labeled.filter((workout) => workout.label === "B");
  const absInA = workoutsA.some((workout) => hasPrimary(workout, "abs", program, catalogue));
  const absInB = workoutsB.some((workout) => hasPrimary(workout, "abs", program, catalogue));
  return absInA === absInB;
}

function repBounds(reps: Quantity): number[] {
  if (reps === null) return [];
  if (typeof reps === "number") return [reps];
  return [reps.min, reps.max];
}

function repsOutside(exercise: Exercise, reps: Quantity): boolean {
  if (reps === null) return true;
  const bounds = repBounds(reps);
  if (bounds.some((value) => value < 8)) return true;
  if (exercise.repsOnly) return bounds.some((value) => value > 20);
  if (exercise.kind === "compound") return bounds.some((value) => value > 15);
  return bounds.some((value) => value < 12 || value > 20);
}

function repsAndEffortFail(program: ProgramDocument, catalogue: Map<string, Exercise>): boolean {
  for (const workout of program.workouts) {
    for (const prescription of workout.prescriptions) {
      const exercise = lookup(prescription.exerciseId, program, catalogue);
      if (!exercise) continue;
      for (const group of prescription.setGroups) {
        if (group.role !== "working") continue;
        if (repsOutside(exercise, group.reps)) return true;
        if (
          exercise.kind === "compound" &&
          FREE_WEIGHT_OR_SMITH.has(exercise.equipment) &&
          group.effort.kind === "to-failure"
        ) {
          return true;
        }
      }
    }
  }
  return false;
}

function setCap(exercise: Exercise): number {
  if (exercise.kind === "isolation" && ISOLATION_MUSCLES.has(exercise.primaryMuscle)) return 5;
  return 4;
}

function setsPerExerciseFail(program: ProgramDocument, catalogue: Map<string, Exercise>): boolean {
  for (const workout of program.workouts) {
    if (workout.deload) continue;
    for (const prescription of workout.prescriptions) {
      const exercise = lookup(prescription.exerciseId, program, catalogue);
      if (!exercise) continue;
      const sets = workingSets(prescription);
      if (sets < 2 || sets > setCap(exercise)) return true;
    }
  }
  return false;
}

function muscleCeilingFail(program: ProgramDocument, catalogue: Map<string, Exercise>): boolean {
  for (const workout of program.workouts) {
    if (workout.deload) continue;
    const totals = new Map<string, number>();
    for (const prescription of workout.prescriptions) {
      const exercise = lookup(prescription.exerciseId, program, catalogue);
      if (!exercise) continue;
      const sets = workingSets(prescription);
      totals.set(exercise.primaryMuscle, (totals.get(exercise.primaryMuscle) ?? 0) + sets);
      for (const helper of exercise.helperMuscles) {
        totals.set(helper, (totals.get(helper) ?? 0) + sets * 0.5);
      }
    }
    for (const value of totals.values()) {
      if (value > 10) return true;
    }
  }
  return false;
}

function movementPatternsFail(program: ProgramDocument, catalogue: Map<string, Exercise>): boolean {
  const covered = new Set<string>();
  for (const workout of [firstNormal(program, "A"), firstNormal(program, "B")]) {
    if (!workout) continue;
    for (const prescription of workout.prescriptions) {
      const pattern = lookup(prescription.exerciseId, program, catalogue)?.movementPattern;
      if (pattern !== undefined) covered.add(pattern);
    }
  }
  return MOVEMENT_PATTERNS.some((pattern) => !covered.has(pattern));
}

function followingNormal(program: ProgramDocument, index: number, label: string): Workout | undefined {
  return program.workouts.slice(index + 1).find((workout) => workout.label === label && workout.deload !== true);
}

function deloadVolumeFail(program: ProgramDocument): boolean {
  for (let index = 0; index < program.workouts.length; index += 1) {
    const workout = program.workouts[index];
    if (!workout?.deload) continue;
    const normal = followingNormal(program, index, workout.label);
    if (!normal) return true;
    const normalByExercise = new Map<string, number>();
    let expectedWorkingSets = 0;
    for (const prescription of normal.prescriptions) {
      const sets = workingSets(prescription);
      normalByExercise.set(prescription.exerciseId, sets);
      expectedWorkingSets += Math.max(1, Math.round(sets / 2));
    }
    if (workoutWorkingSets(workout) !== expectedWorkingSets) return true;
    for (const prescription of workout.prescriptions) {
      const normalSets = normalByExercise.get(prescription.exerciseId);
      if (normalSets === undefined) return true;
      if (workingSets(prescription) !== Math.max(1, Math.round(normalSets / 2))) return true;
    }
  }
  return false;
}

function isDeloadProgram(program: ProgramDocument): boolean {
  return program.workouts.some((workout) => workout.deload === true);
}

function volumeTargetWarn(
  program: ProgramDocument,
  report: LogReport,
  setsPerMuscle: Record<MuscleKey, number>,
): boolean {
  if (MUSCLE_KEYS.some((muscle) => report.volumeStep[muscle]?.reason === "fits")) return true;
  if (!isDeloadProgram(program)) {
    for (const muscle of PRIORITY) {
      const expected = (report.setsPerMuscle[muscle] ?? 0) + (report.volumeStep[muscle]?.add ?? 0);
      const actual = setsPerMuscle[muscle];
      if (actual !== expected) return true;
      if (expected >= 12 && (actual < 12 || actual > 16)) return true;
    }
  }
  if (setsPerMuscle.legs < 4 || setsPerMuscle.legs > 6) return true;
  if (setsPerMuscle.abs < 2 || setsPerMuscle.abs > 4) return true;
  return false;
}

function mainIds(program: ProgramDocument): string[] {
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

function mainReplacedWarn(program: ProgramDocument, current: ProgramDocument, report: LogReport): boolean {
  const nextMains = new Set(mainIds(program));
  const stalled = new Set(report.stalledMainIds);
  const pain = new Set(report.pain.map((item) => item.exerciseId));
  return mainIds(current).some((id) => !nextMains.has(id) && !stalled.has(id) && !pain.has(id));
}

function newExerciseWarn(program: ProgramDocument, catalogueIds: Set<string>): boolean {
  for (const workout of program.workouts) {
    for (const prescription of workout.prescriptions) {
      if (!catalogueIds.has(prescription.exerciseId)) return true;
      for (const alternativeId of prescription.alternatives ?? []) {
        if (!catalogueIds.has(alternativeId)) return true;
      }
    }
  }
  return false;
}

function readReport(file: string): LogReport {
  return readJson(file) as LogReport;
}

function readCurrentProgram(file: string): ProgramDocument | undefined {
  if (!existsSync(file)) return undefined;
  const parsed = checkFormat(readJson(file));
  if (!parsed.ok || !("workouts" in parsed.document)) return undefined;
  return parsed.document;
}

export function check(options: CheckOptions): ProgramCheck {
  const catalogueList = readCatalogue(options.cataloguePath);
  const catalogue = new Map(catalogueList.map((exercise) => [exercise.id, exercise]));
  const catalogueIds = new Set(catalogue.keys());
  const payload = readJson(options.programPath);
  const formatted = checkFormat(payload);
  if (!formatted.ok || !("workouts" in formatted.document)) {
    const failed: ProgramCheck = { failures: ["format"], warnings: [], setsPerMuscle: {} };
    writeResult(options, failed);
    return failed;
  }
  const program = formatted.document;
  const failures: string[] = [];
  if (!labelsAlternate(program)) failures.push("format");
  if (kneeBannedUsed(program, catalogue)) failures.push("knee");
  if (workoutLengthFails(program)) failures.push("workout-length");
  if (priorityMusclesFail(program, catalogue)) failures.push("priority-muscles");
  if (legsAndAbsFail(program, catalogue)) failures.push("legs-and-abs");
  if (repsAndEffortFail(program, catalogue)) failures.push("reps-and-effort");
  if (setsPerExerciseFail(program, catalogue)) failures.push("sets-per-exercise");
  if (muscleCeilingFail(program, catalogue)) failures.push("muscle-ceiling");
  if (movementPatternsFail(program, catalogue)) failures.push("movement-patterns");
  if (deloadVolumeFail(program)) failures.push("deload-volume");

  const setsPerMuscle = weeklySets(program, catalogue);
  const warnings: string[] = [];
  const report = options.reportPath !== undefined && existsSync(options.reportPath) ? readReport(options.reportPath) : undefined;
  if (report !== undefined) {
    if (volumeTargetWarn(program, report, setsPerMuscle)) warnings.push("volume-target");
    const current =
      options.currentProgramPath !== undefined ? readCurrentProgram(options.currentProgramPath) : undefined;
    if (current !== undefined && mainReplacedWarn(program, current, report)) warnings.push("main-replaced");
  }
  if (newExerciseWarn(program, catalogueIds)) warnings.push("new-exercise");

  const written: ProgramCheck = { failures, warnings, setsPerMuscle };
  writeResult(options, written);
  return written;
}

function writeResult(options: CheckOptions, result: ProgramCheck): void {
  if (options.outPath === undefined) return;
  mkdirSync(path.dirname(options.outPath), { recursive: true });
  writeFileSync(options.outPath, `${JSON.stringify(result, null, 2)}\n`);
}
