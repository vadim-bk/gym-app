import type { Exercise } from "@gym/core";

export function mergeExercises(known: Exercise[], incoming: Exercise[]): Exercise[] {
  const byId = new Map(known.map((exercise) => [exercise.id, exercise]));
  for (const exercise of incoming) {
    byId.set(exercise.id, exercise);
  }
  return [...byId.values()];
}