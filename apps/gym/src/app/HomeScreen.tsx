import type { ProgramDocument, Workout } from "@gym/core";
import { useState } from "react";
import type { PhoneData } from "../storage/types.js";
import { formatWorkoutDate } from "../workout/model.js";
import { useAppDeps } from "./AppDeps.js";
import { CloudLines } from "./CloudLines.js";
import { usePhoneData } from "./usePhoneData.js";
import { WorkoutScreen } from "./WorkoutScreen.js";

function beganOnEarlierDay(startedOn: string, today: string): boolean {
  return startedOn < today;
}

function currentProgram(data: PhoneData): ProgramDocument | null {
  const { currentProgramId } = data.progress;
  if (currentProgramId === null) return null;
  return data.programs.find((item) => item.id === currentProgramId) ?? null;
}

function workoutById(program: ProgramDocument, workoutId: string): Workout | undefined {
  return program.workouts.find((workout) => workout.id === workoutId);
}

function openedWorkout(data: PhoneData, today: string, reviewUnfinished: boolean): { program: ProgramDocument; workout: Workout } | null {
  const program = currentProgram(data);
  if (program === null) return null;
  const inProgress = data.inProgress;
  const resumeInProgress =
    inProgress !== null &&
    inProgress.programId === program.id &&
    (reviewUnfinished || !beganOnEarlierDay(inProgress.startedOn, today));
  if (resumeInProgress && inProgress !== null) {
    const workout = workoutById(program, inProgress.workoutId);
    if (workout !== undefined) return { program, workout };
  }
  const workout = program.workouts[data.progress.nextWorkoutIndex];
  if (workout === undefined) return null;
  return { program, workout };
}

function asksAboutUnfinished(data: PhoneData, today: string): boolean {
  const program = currentProgram(data);
  const inProgress = data.inProgress;
  if (program === null || inProgress === null || inProgress.programId !== program.id) return false;
  if (workoutById(program, inProgress.workoutId) === undefined) return false;
  return beganOnEarlierDay(inProgress.startedOn, today);
}

type HomeScreenProps = {
  onOpenSettings: () => void;
};

export function HomeScreen({ onOpenSettings }: HomeScreenProps) {
  const { data, refresh } = usePhoneData();
  const { store, now } = useAppDeps();
  const [reviewUnfinished, setReviewUnfinished] = useState(false);
  if (data === null) return null;

  const today = formatWorkoutDate(now());
  const program = currentProgram(data);
  if (program === null) {
    return (
      <main className="screen">
        <CloudLines data={data} now={now()} />
        <p className="empty-state">
          Щоб почати, треба відкрити файл Програми в налаштуваннях («Відкрити файл»).
        </p>
        <button type="button" className="link-button" onClick={onOpenSettings}>
          Налаштування
        </button>
      </main>
    );
  }

  const reviewing = reviewUnfinished && data.inProgress !== null;
  if (asksAboutUnfinished(data, today) && !reviewing) {
    return (
      <main className="screen">
        <div className="summary-backdrop">
          <div role="dialog" aria-modal="true" aria-label="Незавершене Тренування" className="summary">
            <CloudLines data={data} now={now()} />
            <h1>Незавершене Тренування</h1>
            <p>Почалось іншого дня.</p>
            <div className="summary-actions">
              <button type="button" className="primary-button" onClick={() => setReviewUnfinished(true)}>
                Виконано
              </button>
              <button
                type="button"
                className="quiet-button"
                onClick={() => {
                  void store.skipUnfinishedWorkout().then(refresh);
                }}
              >
                Пропущено
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const active = openedWorkout(data, today, reviewing);
  if (active === null) {
    return (
      <main className="screen">
        <CloudLines data={data} now={now()} />
        <p className="empty-state">У цій Програмі немає такого Тренування.</p>
      </main>
    );
  }

  const timeForNewProgram = active.program.workouts.length === 8 && data.progress.nextWorkoutIndex >= 6;

  return (
    <WorkoutScreen
      key={`${active.program.id}:${active.workout.id}`}
      data={data}
      refresh={refresh}
      program={active.program}
      workout={active.workout}
      notice={data.progress.newProgramNotice}
      timeForNewProgram={timeForNewProgram}
      startOnSummary={reviewing}
      onOpenSettings={onOpenSettings}
    />
  );
}
