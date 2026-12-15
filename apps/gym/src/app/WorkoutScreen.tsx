import type { Exercise, Prescription, ProgramDocument, Workout } from "@gym/core";
import { useState } from "react";
import type { InProgressWorkout, PhoneData, SessionEntry } from "../storage/types.js";
import { useAppDeps } from "./AppDeps.js";
import {
  effortLine,
  formatClosedSets,
  formatOpenWeight,
  formatReps,
  formatWarmUpLine,
  formatWorkoutDate,
  freshEntries,
  hasMissingWeight,
  isUntouched,
  lastTimeText,
  noteCopy,
  sessionForWorkout,
  toLogDocument,
  workoutUnits,
} from "../workout/model.js";

type WorkoutScreenProps = {
  data: PhoneData;
  refresh: () => Promise<void>;
  program: ProgramDocument;
  workout: Workout;
  onOpenSettings: () => void;
};

function exerciseById(exercises: Exercise[], exerciseId: string): Exercise | undefined {
  return exercises.find((item) => item.id === exerciseId);
}

function exerciseName(exercises: Exercise[], exerciseId: string): string {
  return exerciseById(exercises, exerciseId)?.name ?? exerciseId;
}

export function WorkoutScreen({ data, refresh, program, workout, onOpenSettings }: WorkoutScreenProps) {
  const { store, now } = useAppDeps();
  const [summaryFor, setSummaryFor] = useState<string | null>(null);
  const [openNoteId, setOpenNoteId] = useState<string | null>(null);
  const [openLastTimeId, setOpenLastTimeId] = useState<string | null>(null);

  const asOf = formatWorkoutDate(now());
  const session = sessionForWorkout(data.inProgress, program.id, workout.id);
  const entries = session?.entries ?? freshEntries(workout, data.exercises, data.programs, data.log, asOf);
  const units = workoutUnits(workout);
  const currentUnit = units.find((unit) => unit.id === session?.openUnitId) ?? units[0];
  const summaryOpen = summaryFor === workout.id;

  function draft(openUnitId: string): InProgressWorkout {
    return {
      programId: program.id,
      workoutId: workout.id,
      openUnitId,
      entries,
    };
  }

  async function commit(next: InProgressWorkout) {
    await store.saveInProgress(next);
    await refresh();
  }

  async function onFinish() {
    if (currentUnit === undefined) return;
    await commit(draft(currentUnit.id));
    setSummaryFor(workout.id);
  }

  async function onNext() {
    if (currentUnit === undefined) return;
    const index = units.findIndex((unit) => unit.id === currentUnit.id);
    const next = units[index + 1];
    if (next === undefined) {
      await onFinish();
      return;
    }
    await commit(draft(next.id));
  }

  async function markSkipped(prescriptionId: string) {
    if (currentUnit === undefined) return;
    await commit({
      ...draft(currentUnit.id),
      entries: entries.map((entry) =>
        entry.prescriptionId === prescriptionId ? { ...entry, skipped: true } : entry,
      ),
    });
  }

  async function onSave() {
    const record = toLogDocument(entries, {
      id: crypto.randomUUID(),
      date: asOf,
      programId: program.id,
      workoutId: workout.id,
      lap: data.progress.lap,
    });
    await store.finishWorkout(record);
    setSummaryFor(null);
    await refresh();
  }

  if (currentUnit === undefined) {
    return (
      <main className="screen">
        <p className="empty-state">У цьому тренуванні немає вправ.</p>
      </main>
    );
  }

  const atEnd = units.at(-1)?.id === currentUnit.id;

  return (
    <main className="screen workout-screen">
      <header className="workout-header">
        <h1>Тренування {workout.label}</h1>
        <p className="workout-meta">
          <span>{program.name}</span>
          <span>
            {data.progress.nextWorkoutIndex + 1} з {program.workouts.length}
          </span>
        </p>
      </header>
      <ul className="exercise-list">
        {units.flatMap((unit) => {
          if (unit.id === currentUnit.id) {
            return [
              <li key={unit.id}>
                <section
                  className="current"
                  aria-label={unit.prescriptions.length > 1 ? "Суперсет" : exerciseName(data.exercises, unit.prescriptions[0]?.exerciseId ?? "")}
                >
                  {unit.prescriptions.map((prescription) => (
                    <OpenExercise
                      key={prescription.id}
                      prescription={prescription}
                      entry={entries.find((item) => item.prescriptionId === prescription.id)}
                      exercises={data.exercises}
                      programs={data.programs}
                      log={data.log}
                      workoutNote={workout.notes}
                      openNoteId={openNoteId}
                      openLastTimeId={openLastTimeId}
                      onToggleNote={setOpenNoteId}
                      onToggleLastTime={setOpenLastTimeId}
                    />
                  ))}
                  <button type="button" className="primary-button next-button" onClick={() => void onNext()}>
                    {atEnd ? "До підсумку" : "Далі"}
                  </button>
                </section>
              </li>,
            ];
          }
          return unit.prescriptions.map((prescription) => {
            const entry = entries.find((item) => item.prescriptionId === prescription.id);
            return (
              <li key={prescription.id}>
                <button type="button" className="exercise-row" onClick={() => void commit(draft(unit.id))}>
                  <span className="exercise-name">{exerciseName(data.exercises, prescription.exerciseId)}</span>
                  <span className="exercise-sets">
                    {entry === undefined ? "" : formatClosedSets(entry, exerciseById(data.exercises, prescription.exerciseId))}
                  </span>
                </button>
              </li>
            );
          });
        })}
      </ul>
      <button type="button" className="finish-button" onClick={() => void onFinish()}>
        Завершити
      </button>
      <button type="button" className="link-button" onClick={onOpenSettings}>
        Налаштування
      </button>
      {summaryOpen ? (
        <Summary
          entries={entries}
          exercises={data.exercises}
          onChange={(prescriptionId) => {
            const unit = units.find((item) => item.prescriptions.some((prescription) => prescription.id === prescriptionId));
            setSummaryFor(null);
            if (unit === undefined) return;
            void commit(draft(unit.id));
          }}
          onSkip={(prescriptionId) => void markSkipped(prescriptionId)}
          onSave={() => void onSave()}
        />
      ) : null}
    </main>
  );
}

function OpenExercise({
  prescription,
  entry,
  exercises,
  programs,
  log,
  workoutNote,
  openNoteId,
  openLastTimeId,
  onToggleNote,
  onToggleLastTime,
}: {
  prescription: Prescription;
  entry: SessionEntry | undefined;
  exercises: Exercise[];
  programs: ProgramDocument[];
  log: PhoneData["log"];
  workoutNote: string | undefined;
  openNoteId: string | null;
  openLastTimeId: string | null;
  onToggleNote: (id: string | null) => void;
  onToggleLastTime: (id: string | null) => void;
}) {
  const exercise = exerciseById(exercises, prescription.exerciseId);
  const name = exercise?.name ?? prescription.exerciseId;
  const phrase = effortLine(prescription);
  const warmUp = entry === undefined ? null : formatWarmUpLine(entry.warmUps);
  const previous = lastTimeText(prescription.exerciseId, programs, log);
  const note = noteCopy(prescription.notes, workoutNote);
  const noteOpen = openNoteId === prescription.id;
  const lastTimeOpen = openLastTimeId === prescription.id;

  return (
    <div className="open-exercise">
      <h3>{name}</h3>
      {phrase !== null ? <p className="effort">{phrase}</p> : null}
      {warmUp !== null ? <p className="warm-up">{warmUp}</p> : null}
      {entry !== undefined && exercise !== undefined ? (
        <table className="set-table">
          <thead>
            <tr>
              <th scope="col">
                <span className="sr-only">Підхід</span>
              </th>
              <th scope="col">Вага</th>
              <th scope="col">Повтори</th>
            </tr>
          </thead>
          <tbody>
            {entry.sets.map((set, index) => (
              <tr key={`set-${index}`}>
                <th scope="row">{index + 1}</th>
                <td>{formatOpenWeight(exercise, set.actualWeight)}</td>
                <td>{formatReps(set.actualReps)}</td>
              </tr>
            ))}
            {entry.drops.map((drop, index) => (
              <tr key={`drop-${index}`}>
                <th scope="row">Дроп</th>
                <td>{formatOpenWeight(exercise, drop.actualWeight)}</td>
                <td>{formatReps(drop.actualReps)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {previous !== null ? (
        <div className="disclosure">
          <button
            type="button"
            aria-expanded={lastTimeOpen}
            onClick={() => onToggleLastTime(lastTimeOpen ? null : prescription.id)}
          >
            Минулого разу
          </button>
          {lastTimeOpen ? <p>{previous}</p> : null}
        </div>
      ) : null}
      {note !== null ? (
        <div className="disclosure">
          <button
            type="button"
            aria-expanded={noteOpen}
            onClick={() => onToggleNote(noteOpen ? null : prescription.id)}
          >
            Нотатка · {note.preview}
          </button>
          {noteOpen
            ? note.parts.map((part, index) => (
                <p key={index}>{part}</p>
              ))
            : null}
        </div>
      ) : null}
    </div>
  );
}

function Summary({
  entries,
  exercises,
  onChange,
  onSkip,
  onSave,
}: {
  entries: SessionEntry[];
  exercises: Exercise[];
  onChange: (prescriptionId: string) => void;
  onSkip: (prescriptionId: string) => void;
  onSave: () => void;
}) {
  const skipped = entries.filter((entry) => entry.skipped);
  const untouched = entries.filter((entry) => isUntouched(entry));
  return (
    <div className="summary-backdrop">
      <div role="dialog" aria-modal="true" aria-label="Підсумок тренування" className="summary">
        <h2>Підсумок тренування</h2>
        {hasMissingWeight(entries, exercises) ? <p className="summary-warning">Є Робочий підхід без ваги.</p> : null}
        {skipped.length > 0 ? (
          <ul className="summary-list">
            {skipped.map((entry) => {
              const labelId = `summary-${entry.prescriptionId}`;
              return (
                <li key={entry.prescriptionId} aria-labelledby={labelId}>
                  <h3 id={labelId}>{exerciseName(exercises, entry.exerciseId)}</h3>
                  <p>Не виконано</p>
                </li>
              );
            })}
          </ul>
        ) : null}
        <ul className="summary-list">
          {untouched.map((entry) => {
            const labelId = `summary-${entry.prescriptionId}`;
            return (
            <li key={entry.prescriptionId} aria-labelledby={labelId}>
              <h3 id={labelId}>{exerciseName(exercises, entry.exerciseId)}</h3>
              <p>Як призначено</p>
              <div className="summary-actions">
                <button type="button" className="primary-button" onClick={() => onChange(entry.prescriptionId)}>
                  Змінити
                </button>
                <button type="button" className="quiet-button" onClick={() => onSkip(entry.prescriptionId)}>
                  Не виконано
                </button>
              </div>
            </li>
            );
          })}
        </ul>
        <button type="button" className="primary-button next-button" onClick={onSave}>
          Зберегти
        </button>
      </div>
    </div>
  );
}
