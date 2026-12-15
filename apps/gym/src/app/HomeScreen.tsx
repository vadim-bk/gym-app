import type { LogDocument, ProgramDocument, Workout } from "@gym/core";
import { useState } from "react";
import type { PhoneData } from "../storage/types.js";
import { entriesFromLog, formatWorkoutDate } from "../workout/model.js";
import { useAppDeps } from "./AppDeps.js";
import { CloudLines } from "./CloudLines.js";
import { CreditLine } from "./CreditsScreen.js";
import { PastWorkoutsScreen } from "./PastWorkoutsScreen.js";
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

function pastWorkout(
  data: PhoneData,
  recordId: string,
): { program: ProgramDocument; workout: Workout; record: LogDocument } | null {
  const record = data.log.find((item) => item.id === recordId);
  if (record === undefined) return null;
  const program = data.programs.find((item) => item.id === record.programId);
  const workout = program?.workouts.find((item) => item.id === record.workoutId);
  if (program === undefined || workout === undefined) return null;
  return { program, workout, record };
}

type PastPlace = "list" | { recordId: string };

type HomeScreenProps = {
  onOpenSettings: () => void;
  onOpenCredits: () => void;
};

export function HomeScreen({ onOpenSettings, onOpenCredits }: HomeScreenProps) {
  const { data, refresh } = usePhoneData();
  const { store, now } = useAppDeps();
  const [reviewUnfinished, setReviewUnfinished] = useState(false);
  const [pastPlace, setPastPlace] = useState<PastPlace | null>(null);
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
        <CreditLine onOpen={onOpenCredits} />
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
            <CreditLine onOpen={onOpenCredits} />
          </div>
        </div>
      </main>
    );
  }

  if (pastPlace !== null) {
    if (typeof pastPlace !== "string") {
      const opened = pastWorkout(data, pastPlace.recordId);
      if (opened !== null) {
        const draft = data.pastDraft?.recordId === opened.record.id ? data.pastDraft : null;
        return (
          <WorkoutScreen
            key={opened.record.id}
            data={data}
            refresh={refresh}
            program={opened.program}
            workout={opened.workout}
            notice={null}
            timeForNewProgram={false}
            onOpenSettings={onOpenSettings}
            pastEdit={{
              recordId: opened.record.id,
              date: opened.record.date,
              lap: opened.record.lap,
              ...(draft === null ? {} : { openUnitId: draft.openUnitId }),
              entries: draft?.entries ?? entriesFromLog(opened.workout, opened.record, data.exercises),
            }}
            onPastSaved={() => setPastPlace(null)}
            onLeavePast={() => setPastPlace("list")}
          />
        );
      }
    }
    return (
      <PastWorkoutsScreen data={data} onBack={() => setPastPlace(null)} onOpen={(recordId) => setPastPlace({ recordId })} />
    );
  }

  const active = openedWorkout(data, today, reviewing);
  if (active === null) {
    return (
      <main className="screen">
        <CloudLines data={data} now={now()} />
        <p className="empty-state">У цій Програмі немає такого Тренування.</p>
        <button type="button" className="link-button" onClick={() => setPastPlace("list")}>
          Минулі Тренування
        </button>
        <CreditLine onOpen={onOpenCredits} />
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
      onOpenCredits={onOpenCredits}
      onOpenPast={() => setPastPlace("list")}
    />
  );
}
