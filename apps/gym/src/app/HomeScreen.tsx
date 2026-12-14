import type { Exercise, ProgramDocument, Workout } from "@gym/core";
import { formatWorkingSetsLine } from "../display/format-sets.js";
import { usePhoneData } from "./usePhoneData.js";

function exerciseMap(exercises: Exercise[]): Map<string, Exercise> {
  return new Map(exercises.map((exercise) => [exercise.id, exercise]));
}

function currentWorkout(data: {
  programs: ProgramDocument[];
  exercises: Exercise[];
  progress: { currentProgramId: string | null; nextWorkoutIndex: number };
}): { program: ProgramDocument; workout: Workout } | null {
  const { currentProgramId, nextWorkoutIndex } = data.progress;
  if (currentProgramId === null) return null;
  const program = data.programs.find((item) => item.id === currentProgramId);
  if (program === undefined) return null;
  const workout = program.workouts[nextWorkoutIndex];
  if (workout === undefined) return null;
  return { program, workout };
}

type HomeScreenProps = {
  onOpenSettings: () => void;
};

export function HomeScreen({ onOpenSettings }: HomeScreenProps) {
  const { data } = usePhoneData();
  if (data === null) return null;
  const active = currentWorkout(data);

  if (active === null) {
    return (
      <main className="screen">
        <p className="empty-state">
          Щоб почати, треба відкрити файл Програми в налаштуваннях («Відкрити файл»).
        </p>
        <button type="button" className="link-button" onClick={onOpenSettings}>
          Налаштування
        </button>
      </main>
    );
  }

  const { program, workout } = active;
  const exercises = exerciseMap(data.exercises);

  return (
    <main className="screen">
      <header className="workout-header">
        <h1>
          {program.name}: тренування {workout.label}
        </h1>
      </header>
      <ul className="exercise-list">
        {workout.prescriptions.map((prescription) => {
          const exercise = exercises.get(prescription.exerciseId);
          const name = exercise?.name ?? prescription.exerciseId;
          return (
            <li key={prescription.id} className="exercise-row">
              <span className="exercise-name">{name}</span>
              <span className="exercise-sets">{formatWorkingSetsLine(prescription)}</span>
            </li>
          );
        })}
      </ul>
      <button type="button" className="link-button" onClick={onOpenSettings}>
        Налаштування
      </button>
    </main>
  );
}