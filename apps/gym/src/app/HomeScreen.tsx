import type { ProgramDocument, Workout } from "@gym/core";
import type { PhoneData } from "../storage/types.js";
import { usePhoneData } from "./usePhoneData.js";
import { WorkoutScreen } from "./WorkoutScreen.js";

function currentWorkout(data: PhoneData): { program: ProgramDocument; workout: Workout } | null {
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
  const { data, refresh } = usePhoneData();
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

  return (
    <WorkoutScreen
      data={data}
      refresh={refresh}
      program={active.program}
      workout={active.workout}
      onOpenSettings={onOpenSettings}
    />
  );
}
