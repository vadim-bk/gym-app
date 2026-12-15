import type { Exercise, PainPlace, Prescription, ProgramDocument, Workout } from "@gym/core";
import { useEffect, useRef, useState } from "react";
import type { InProgressWorkout, PhoneData, SessionEntry } from "../storage/types.js";
import { useAppDeps } from "./AppDeps.js";
import { CloudLines } from "./CloudLines.js";
import { CreditLine } from "./CreditsScreen.js";
import { HintCard } from "./HintCard.js";
import {
  applyWeight,
  decrementReps,
  parseKilograms,
  parseReps,
  resetSet,
  restoreWholeExercise,
  setDiffers,
  setPain,
  setReps,
  skipSet,
  skipWholeExercise,
  substituteEntry,
  substitutionOptions,
  uncheckedExercise,
  weightStepOptions,
  type SetList,
} from "../workout/deviations.js";
import {
  effortLine,
  entryChanged,
  formatClosedSets,
  formatKilograms,
  formatLogDate,
  formatOpenWeight,
  formatReps,
  formatWarmUpLine,
  formatWorkoutDate,
  freshEntries,
  hasMissingWeight,
  lastTimeText,
  noteCopy,
  sessionForWorkout,
  toLogDocument,
  workoutUnits,
} from "../workout/model.js";

type PastEdit = {
  recordId: string;
  date: string;
  lap: number;
  openUnitId?: string;
  entries: SessionEntry[];
};

type WorkoutScreenProps = {
  data: PhoneData;
  refresh: () => Promise<void>;
  program: ProgramDocument;
  workout: Workout;
  notice: string | null;
  timeForNewProgram: boolean;
  startOnSummary?: boolean;
  onOpenSettings: () => void;
  onOpenCredits?: () => void;
  onOpenPast?: () => void;
  pastEdit?: PastEdit;
  onPastSaved?: () => void;
  onLeavePast?: () => void;
};

type SetRef = { prescriptionId: string; list: SetList; index: number };

type Editor =
  | ({ kind: "weight-steps" } & SetRef)
  | ({ kind: "weight-pad"; initial: string } & SetRef)
  | ({ kind: "reps-pad" } & SetRef)
  | { kind: "menu"; prescriptionId: string };

const PAIN_CHOICES: { place: PainPlace; label: string }[] = [
  { place: "knee", label: "Коліно" },
  { place: "shoulder", label: "Плече" },
  { place: "elbow", label: "Лікоть" },
  { place: "lower-back", label: "Поперек" },
  { place: "other", label: "Інше" },
];

const changedFigureStyle = { background: "var(--edit-bg)", color: "var(--edit)" };

function exerciseById(exercises: Exercise[], exerciseId: string): Exercise | undefined {
  return exercises.find((item) => item.id === exerciseId);
}

function exerciseName(exercises: Exercise[], exerciseId: string): string {
  return exerciseById(exercises, exerciseId)?.name ?? exerciseId;
}

function skipLabel(list: SetList, index: number, differs: boolean, dropCount: number): string {
  const which = list === "sets" ? `Підхід ${index + 1}` : dropCount > 1 ? `Дроп ${index + 1}` : "Дроп";
  return differs ? `Скинути зміни: ${which}` : `Пропустити: ${which}`;
}

export function WorkoutScreen({
  data,
  refresh,
  program,
  workout,
  notice,
  timeForNewProgram,
  startOnSummary = false,
  onOpenSettings,
  onOpenCredits,
  onOpenPast,
  pastEdit,
  onPastSaved,
  onLeavePast,
}: WorkoutScreenProps) {
  const { store, now, sync } = useAppDeps();
  const [summaryFor, setSummaryFor] = useState<string | null>(startOnSummary ? workout.id : null);
  const [openNoteId, setOpenNoteId] = useState<string | null>(null);
  const [openLastTimeId, setOpenLastTimeId] = useState<string | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [picking, setPicking] = useState(false);
  const [hintExerciseId, setHintExerciseId] = useState<string | null>(null);

  const asOf = formatWorkoutDate(now());
  const session = pastEdit === undefined ? sessionForWorkout(data.inProgress, program.id, workout.id) : null;
  const liveEntries = session?.entries ?? freshEntries(workout, data.exercises, data.programs, data.log, asOf);
  const entries = pastEdit === undefined ? liveEntries : pastEdit.entries;
  const entriesRef = useRef(entries);
  const updatesInFlight = useRef(0);
  const updateChain = useRef(Promise.resolve());
  if (updatesInFlight.current === 0) entriesRef.current = entries;
  const units = workoutUnits(workout);
  const openUnitId = pastEdit !== undefined ? pastEdit.openUnitId : session?.openUnitId;
  const currentUnit = units.find((unit) => unit.id === openUnitId) ?? units[0];
  const summaryOpen = summaryFor === workout.id;

  useEffect(() => {
    if (editor === null && !picking && hintExerciseId === null) return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setEditor(null);
      setPicking(false);
      setHintExerciseId(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editor, picking, hintExerciseId]);

  function draft(openUnitId: string, nextEntries: SessionEntry[] = entries): InProgressWorkout {
    return {
      programId: program.id,
      workoutId: workout.id,
      openUnitId,
      startedOn: session?.startedOn ?? asOf,
      entries: nextEntries,
    };
  }

  async function commit(next: InProgressWorkout) {
    if (pastEdit !== undefined) {
      await store.savePastDraft({
        recordId: pastEdit.recordId,
        openUnitId: next.openUnitId,
        entries: next.entries,
      });
      await refresh();
      return;
    }
    await store.saveInProgress(next);
    await refresh();
  }

  async function updateEntry(prescriptionId: string, change: (entry: SessionEntry) => SessionEntry) {
    if (currentUnit === undefined) return;
    const unitId = currentUnit.id;
    updatesInFlight.current += 1;
    const nextEntries = entriesRef.current.map((entry) =>
      entry.prescriptionId === prescriptionId ? change(entry) : entry,
    );
    entriesRef.current = nextEntries;
    const run = updateChain.current.then(() => commit(draft(unitId, nextEntries)));
    updateChain.current = run.then(
      () => undefined,
      () => undefined,
    );
    try {
      await run;
    } finally {
      updatesInFlight.current -= 1;
    }
  }

  async function onFinish() {
    if (currentUnit === undefined) return;
    setEditor(null);
    await commit(draft(currentUnit.id));
    setSummaryFor(workout.id);
  }

  async function onNext() {
    if (currentUnit === undefined) return;
    setEditor(null);
    const index = units.findIndex((unit) => unit.id === currentUnit.id);
    const next = units[index + 1];
    if (next === undefined) {
      await onFinish();
      return;
    }
    await commit(draft(next.id));
  }

  async function onPick(nextWorkout: Workout) {
    setPicking(false);
    if (nextWorkout.id === workout.id) return;
    const openUnitId = workoutUnits(nextWorkout)[0]?.id;
    if (openUnitId === undefined) return;
    await store.saveInProgress({
      programId: program.id,
      workoutId: nextWorkout.id,
      openUnitId,
      startedOn: asOf,
      entries: freshEntries(nextWorkout, data.exercises, data.programs, data.log, asOf),
    });
    await refresh();
  }

  async function onSave() {
    if (pastEdit !== undefined) {
      const record = toLogDocument(entries, {
        id: pastEdit.recordId,
        date: pastEdit.date,
        programId: program.id,
        workoutId: workout.id,
        lap: pastEdit.lap,
      });
      await store.replaceLog(record, asOf);
      setSummaryFor(null);
      onPastSaved?.();
      return;
    }
    const record = toLogDocument(entries, {
      id: crypto.randomUUID(),
      date: session?.startedOn ?? asOf,
      programId: program.id,
      workoutId: workout.id,
      lap: data.progress.lap,
    });
    await store.finishWorkout(record, asOf);
    await sync.afterLocalChange();
    setSummaryFor(null);
    await refresh();
  }

  function onWeight(ref: SetRef) {
    const entry = entries.find((item) => item.prescriptionId === ref.prescriptionId);
    const exercise = entry === undefined ? undefined : exerciseById(data.exercises, entry.exerciseId);
    const weight = entry?.[ref.list]?.[ref.index]?.actualWeight ?? null;
    if (exercise === undefined) return;
    if (weight === null && exercise.equipment !== "bodyweight") {
      setEditor({ kind: "weight-pad", initial: "", ...ref });
      return;
    }
    setEditor({ kind: "weight-steps", ...ref });
  }

  async function onApplyWeight(ref: SetRef, raw: string) {
    const weight = parseKilograms(raw);
    if (weight === null) return;
    setEditor(null);
    await updateEntry(ref.prescriptionId, (entry) => applyWeight(entry, ref.list, ref.index, weight));
  }

  async function onApplyReps(ref: SetRef, raw: string) {
    const reps = parseReps(raw);
    if (reps === null) return;
    setEditor(null);
    await updateEntry(ref.prescriptionId, (entry) => setReps(entry, ref.list, ref.index, reps));
  }

  async function onSubstitute(prescription: Prescription, exercise: Exercise) {
    const entry = entries.find((item) => item.prescriptionId === prescription.id);
    const original = exerciseById(data.exercises, prescription.exerciseId);
    if (entry === undefined || original === undefined || currentUnit === undefined) return;
    setEditor(null);
    await store.addExercise(exercise);
    const latest = await store.read();
    const nextEntry = substituteEntry({
      entry,
      prescription,
      original,
      exercise,
      exercises: latest.exercises,
      programs: latest.programs,
      log: latest.log,
      asOf,
    });
    await commit(
      draft(
        currentUnit.id,
        entries.map((item) => (item.prescriptionId === prescription.id ? nextEntry : item)),
      ),
    );
  }

  if (currentUnit === undefined) {
    return (
      <main className="screen">
        <p className="empty-state">У цьому тренуванні немає вправ.</p>
      </main>
    );
  }

  const atEnd = units.at(-1)?.id === currentUnit.id;
  const openedPlace = program.workouts.findIndex((item) => item.id === workout.id) + 1;
  const menuPrescription = editor?.kind === "menu" ? workout.prescriptions.find((item) => item.id === editor.prescriptionId) : undefined;
  const menuEntry = menuPrescription === undefined ? undefined : entries.find((item) => item.prescriptionId === menuPrescription.id);
  const hintExercise = hintExerciseId === null ? undefined : exerciseById(data.exercises, hintExerciseId);

  return (
    <main className="screen workout-screen">
      <CloudLines data={data} now={now()} />
      {timeForNewProgram ? <p className="home-line">Час для нової Програми.</p> : null}
      {notice !== null ? <p className="home-line">Нова програма: {notice}</p> : null}
      <header className="workout-header">
        <h1>Тренування {workout.label}</h1>
        <p className="workout-meta">
          <span>{program.name}</span>
          <span>
            {pastEdit === undefined ? `${openedPlace} з ${program.workouts.length}` : formatLogDate(pastEdit.date)}
          </span>
        </p>
      </header>
      {pastEdit === undefined ? (
        <button type="button" className="link-button" onClick={() => setPicking(true)}>
          Інше тренування
        </button>
      ) : (
        <button type="button" className="link-button" onClick={() => onLeavePast?.()}>
          Назад
        </button>
      )}
      <ul className="exercise-list">
        {units.flatMap((unit) => {
          if (unit.id === currentUnit.id) {
            return [
              <li key={unit.id}>
                <section className="current" aria-label={unit.prescriptions.length > 1 ? "Суперсет" : undefined}>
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
                      onOpenHint={() => {
                        const entry = entries.find((item) => item.prescriptionId === prescription.id);
                        setHintExerciseId(entry?.exerciseId ?? prescription.exerciseId);
                      }}
                      onOpenMenu={() => setEditor({ kind: "menu", prescriptionId: prescription.id })}
                      onWeight={onWeight}
                      onRepTap={(ref) => void updateEntry(ref.prescriptionId, (entry) => decrementReps(entry, ref.list, ref.index))}
                      onRepEdit={(ref) => setEditor({ kind: "reps-pad", ...ref })}
                      onSkipOrReset={(ref) => {
                        const entry = entries.find((item) => item.prescriptionId === ref.prescriptionId);
                        const set = entry?.[ref.list]?.[ref.index];
                        if (set === undefined) return;
                        void updateEntry(ref.prescriptionId, (current) =>
                          setDiffers(set) ? resetSet(current, ref.list, ref.index) : skipSet(current, ref.list, ref.index),
                        );
                      }}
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
            const shownId = entry?.exerciseId ?? prescription.exerciseId;
            const changed = entry !== undefined && entryChanged(entry, prescription.exerciseId);
            return (
              <li key={prescription.id}>
                <button type="button" className="exercise-row" onClick={() => void commit(draft(unit.id))}>
                  <span className="exercise-name">{exerciseName(data.exercises, shownId)}</span>
                  <span className="exercise-sets" style={changed ? { color: "var(--edit)" } : undefined}>
                    {entry === undefined ? "" : formatClosedSets(entry, exerciseById(data.exercises, shownId))}
                    <ChangedMark on={changed} />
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
      {onOpenPast !== undefined ? (
        <button type="button" className="link-button" onClick={onOpenPast}>
          Минулі Тренування
        </button>
      ) : null}
      <button type="button" className="link-button" onClick={onOpenSettings}>
        Налаштування
      </button>
      {onOpenCredits !== undefined ? <CreditLine onOpen={onOpenCredits} /> : null}
      {picking ? (
        <div className="sheet-backdrop" onClick={() => setPicking(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Інше тренування"
            className="sheet"
            onClick={(event) => event.stopPropagation()}
          >
            <h2>Інше тренування</h2>
            <div className="choice-list">
              {program.workouts.map((item, index) => (
                <button key={item.id} type="button" onClick={() => void onPick(item)}>
                  {index + 1}. Тренування {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}
      {summaryOpen ? (
        <Summary
          entries={entries}
          prescriptions={workout.prescriptions}
          exercises={data.exercises}
          onChange={(prescriptionId) => {
            const unit = units.find((item) => item.prescriptions.some((prescription) => prescription.id === prescriptionId));
            setSummaryFor(null);
            if (unit === undefined) return;
            void commit(draft(unit.id));
          }}
          onSkip={(prescriptionId) => void updateEntry(prescriptionId, skipWholeExercise)}
          onPain={(prescriptionId, place) => void updateEntry(prescriptionId, (entry) => setPain(entry, place))}
          onSave={() => void onSave()}
        />
      ) : null}
      {editor?.kind === "weight-steps" ? (
        <WeightSteps
          editor={editor}
          entries={entries}
          exercises={data.exercises}
          onPick={(weight) => void onApplyWeight(editor, String(weight))}
          onOther={() => {
            const entry = entries.find((item) => item.prescriptionId === editor.prescriptionId);
            const weight = entry?.[editor.list]?.[editor.index]?.actualWeight;
            setEditor({
              kind: "weight-pad",
              initial: weight === undefined || weight === null ? "" : String(weight),
              prescriptionId: editor.prescriptionId,
              list: editor.list,
              index: editor.index,
            });
          }}
          onClose={() => setEditor(null)}
        />
      ) : null}
      {editor?.kind === "weight-pad" ? (
        <NumberPad
          title="Вага, кг"
          initial={editor.initial}
          inputMode="decimal"
          onApply={(raw) => void onApplyWeight(editor, raw)}
          onClose={() => setEditor(null)}
        />
      ) : null}
      {editor?.kind === "reps-pad" ? (
        <NumberPad
          title="Повтори"
          initial={repsInitial(entries, editor)}
          inputMode="numeric"
          onApply={(raw) => void onApplyReps(editor, raw)}
          onClose={() => setEditor(null)}
        />
      ) : null}
      {hintExercise !== undefined ? <HintCard exercise={hintExercise} onClose={() => setHintExerciseId(null)} /> : null}
      {editor?.kind === "menu" && menuPrescription !== undefined && menuEntry !== undefined ? (
        <ExerciseMenu
          prescription={menuPrescription}
          entry={menuEntry}
          exercises={data.exercises}
          onSubstitute={(exercise) => void onSubstitute(menuPrescription, exercise)}
          onTypeName={(name) => {
            const original = exerciseById(data.exercises, menuPrescription.exerciseId);
            if (original === undefined) return;
            void onSubstitute(menuPrescription, uncheckedExercise(name, original));
          }}
          onToggleSkip={() => {
            setEditor(null);
            void updateEntry(menuPrescription.id, menuEntry.skipped ? restoreWholeExercise : skipWholeExercise);
          }}
          onClose={() => setEditor(null)}
        />
      ) : null}
    </main>
  );
}

function repsInitial(entries: SessionEntry[], ref: SetRef): string {
  const reps = entries.find((item) => item.prescriptionId === ref.prescriptionId)?.[ref.list]?.[ref.index]?.actualReps;
  return reps === undefined || reps === null ? "" : String(reps);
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
  onOpenHint,
  onOpenMenu,
  onWeight,
  onRepTap,
  onRepEdit,
  onSkipOrReset,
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
  onOpenHint: () => void;
  onOpenMenu: () => void;
  onWeight: (ref: SetRef) => void;
  onRepTap: (ref: SetRef) => void;
  onRepEdit: (ref: SetRef) => void;
  onSkipOrReset: (ref: SetRef) => void;
}) {
  const shownId = entry?.exerciseId ?? prescription.exerciseId;
  const exercise = exerciseById(exercises, shownId);
  const name = exercise?.name ?? shownId;
  const headingId = `exercise-${prescription.id}`;
  const phrase = effortLine(prescription);
  const warmUp = entry === undefined ? null : formatWarmUpLine(entry.warmUps);
  const previous = lastTimeText(shownId, programs, log, exercises);
  const note = noteCopy(prescription.notes, workoutNote);
  const noteOpen = openNoteId === prescription.id;
  const lastTimeOpen = openLastTimeId === prescription.id;
  const rows =
    entry === undefined
      ? []
      : [
          ...entry.sets.map((set, index) => ({ set, list: "sets" as const, index, label: String(index + 1) })),
          ...entry.drops.map((set, index) => ({ set, list: "drops" as const, index, label: "Дроп" })),
        ];

  return (
    <section className="open-exercise" aria-labelledby={headingId}>
      <div className="exercise-title">
        <h3 id={headingId}>{name}</h3>
        <div className="exercise-actions">
          <button type="button" className="icon-button" onClick={onOpenHint}>
            i
          </button>
          <button type="button" className="icon-button" aria-label="Дії для вправи" onClick={onOpenMenu}>
            ⋯
          </button>
        </div>
      </div>
      {entry?.skipped ? <p style={{ color: "var(--edit)" }}>Не виконано</p> : null}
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
              <th scope="col">
                <span className="sr-only">Дія</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const ref: SetRef = { prescriptionId: prescription.id, list: row.list, index: row.index };
              const differs = setDiffers(row.set);
              const weightChanged = row.set.skipped || row.set.actualWeight !== row.set.prefilledWeight;
              const repsChanged = row.set.skipped || row.set.actualReps !== row.set.prefilledReps;
              return (
                <tr key={`${row.list}-${row.index}`}>
                  <th scope="row">{row.label}</th>
                  <td>
                    <button
                      type="button"
                      className={weightChanged ? "figure-button changed" : "figure-button"}
                      style={weightChanged ? changedFigureStyle : undefined}
                      onClick={() => onWeight(ref)}
                    >
                      {formatOpenWeight(exercise, row.set.actualWeight)}
                      <ChangedMark on={weightChanged} />
                    </button>
                  </td>
                  <td>
                    <RepsControl
                      reps={row.set.actualReps}
                      changed={repsChanged}
                      onTap={() => onRepTap(ref)}
                      onEdit={() => onRepEdit(ref)}
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={skipLabel(row.list, row.index, differs, entry.drops.length)}
                      onClick={() => onSkipOrReset(ref)}
                    >
                      <span aria-hidden="true">{differs ? "↩" : "✕"}</span>
                    </button>
                  </td>
                </tr>
              );
            })}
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
          {noteOpen ? note.parts.map((part, index) => <p key={index}>{part}</p>) : null}
        </div>
      ) : null}
    </section>
  );
}

function RepsControl({
  reps,
  changed,
  onTap,
  onEdit,
}: {
  reps: number | null;
  changed: boolean;
  onTap: () => void;
  onEdit: () => void;
}) {
  const suppressClick = useRef(false);
  const timer = useRef<number | null>(null);

  function clearTimer() {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  }

  useEffect(() => clearTimer, []);

  return (
    <button
      type="button"
      className={changed ? "figure-button changed" : "figure-button"}
      style={changed ? changedFigureStyle : undefined}
      onPointerDown={() => {
        clearTimer();
        timer.current = window.setTimeout(() => {
          timer.current = null;
          suppressClick.current = true;
          onEdit();
        }, 500);
      }}
      onPointerUp={clearTimer}
      onPointerCancel={clearTimer}
      onContextMenu={(event) => {
        event.preventDefault();
        clearTimer();
        suppressClick.current = true;
        onEdit();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Enter" || !event.shiftKey) return;
        event.preventDefault();
        clearTimer();
        suppressClick.current = true;
        onEdit();
      }}
      onClick={() => {
        if (suppressClick.current) {
          suppressClick.current = false;
          return;
        }
        onTap();
      }}
    >
      {formatReps(reps)}
      <ChangedMark on={changed} />
    </button>
  );
}

function ChangedMark({ on }: { on: boolean }) {
  if (!on) return null;
  return (
    <span
      aria-hidden="true"
      style={{
        display: "inline-block",
        width: "0.45rem",
        height: "0.45rem",
        marginLeft: "0.35rem",
        borderRadius: "999px",
        background: "var(--edit)",
        verticalAlign: "middle",
      }}
    />
  );
}

function WeightSteps({
  editor,
  entries,
  exercises,
  onPick,
  onOther,
  onClose,
}: {
  editor: { prescriptionId: string; list: SetList; index: number };
  entries: SessionEntry[];
  exercises: Exercise[];
  onPick: (weight: number) => void;
  onOther: () => void;
  onClose: () => void;
}) {
  const entry = entries.find((item) => item.prescriptionId === editor.prescriptionId);
  const exercise = entry === undefined ? undefined : exerciseById(exercises, entry.exerciseId);
  const weight = entry?.[editor.list]?.[editor.index]?.actualWeight ?? 0;
  const options = exercise === undefined ? [] : weightStepOptions(exercise, weight);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Вага" className="sheet" onClick={(event) => event.stopPropagation()}>
        <h2>Вага</h2>
        <div className="choice-list">
          {options.map((option) => (
            <button key={option} type="button" onClick={() => onPick(option)}>
              {formatKilograms(option)}
            </button>
          ))}
          <button type="button" onClick={onOther}>
            Інша
          </button>
        </div>
      </div>
    </div>
  );
}

function NumberPad({
  title,
  initial,
  inputMode,
  onApply,
  onClose,
}: {
  title: string;
  initial: string;
  inputMode: "decimal" | "numeric";
  onApply: (raw: string) => void;
  onClose: () => void;
}) {
  const [raw, setRaw] = useState(initial);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <form
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="sheet"
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => {
          event.preventDefault();
          onApply(raw);
        }}
      >
        <h2>{title}</h2>
        <label>
          {title}
          <input autoFocus inputMode={inputMode} value={raw} onChange={(event) => setRaw(event.target.value)} />
        </label>
        <button type="submit" className="primary-button">
          Застосувати
        </button>
      </form>
    </div>
  );
}

function ExerciseMenu({
  prescription,
  entry,
  exercises,
  onSubstitute,
  onTypeName,
  onToggleSkip,
  onClose,
}: {
  prescription: Prescription;
  entry: SessionEntry;
  exercises: Exercise[];
  onSubstitute: (exercise: Exercise) => void;
  onTypeName: (name: string) => void;
  onToggleSkip: () => void;
  onClose: () => void;
}) {
  const { alternatives, sameGroup } = substitutionOptions(prescription, exercises, entry.exerciseId);
  const [name, setName] = useState("");
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Дії для вправи"
        className="sheet"
        onClick={(event) => event.stopPropagation()}
      >
        <h2>Дії для вправи</h2>
        <div className="choice-list">
          {alternatives.map((exercise) => (
            <button key={exercise.id} type="button" onClick={() => onSubstitute(exercise)}>
              {exercise.name}
            </button>
          ))}
          {sameGroup.map((exercise) => (
            <button key={exercise.id} type="button" onClick={() => onSubstitute(exercise)}>
              {exercise.name}
            </button>
          ))}
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const trimmed = name.trim();
            if (trimmed === "") return;
            onTypeName(trimmed);
          }}
        >
          <label>
            Інша вправа
            <input value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <button type="submit" className="primary-button">
            Застосувати
          </button>
        </form>
        <button type="button" onClick={onToggleSkip}>
          {entry.skipped ? "Повернути вправу" : "Пропустити вправу"}
        </button>
      </div>
    </div>
  );
}

function Summary({
  entries,
  prescriptions,
  exercises,
  onChange,
  onSkip,
  onPain,
  onSave,
}: {
  entries: SessionEntry[];
  prescriptions: Prescription[];
  exercises: Exercise[];
  onChange: (prescriptionId: string) => void;
  onSkip: (prescriptionId: string) => void;
  onPain: (prescriptionId: string, place: PainPlace | null) => void;
  onSave: () => void;
}) {
  const rows = entries.flatMap((entry) => {
    const prescription = prescriptions.find((item) => item.id === entry.prescriptionId);
    if (prescription === undefined) return [];
    return [{ entry, prescription, changed: entryChanged(entry, prescription.exerciseId) }];
  });
  const changed = rows.filter((row) => row.changed);
  const untouched = rows.filter((row) => !row.changed);

  return (
    <div className="summary-backdrop">
      <div role="dialog" aria-modal="true" aria-label="Підсумок тренування" className="summary">
        <h2>Підсумок тренування</h2>
        {hasMissingWeight(entries, exercises) ? <p className="summary-warning">Є Робочий підхід без ваги.</p> : null}
        {changed.length > 0 ? (
          <ul className="summary-list">
            {changed.map(({ entry, prescription }) => {
              const labelId = `summary-${entry.prescriptionId}`;
              const shown = exerciseById(exercises, entry.exerciseId);
              const substituted = entry.exerciseId !== prescription.exerciseId;
              return (
                <li key={entry.prescriptionId} aria-labelledby={labelId}>
                  <h3 id={labelId}>{shown?.name ?? entry.exerciseId}</h3>
                  {substituted ? <p>Заміна для «{exerciseName(exercises, prescription.exerciseId)}»</p> : null}
                  <p>{formatClosedSets(entry, shown)}</p>
                  <div className="pain-choices" role="group" aria-label="Біль">
                    {PAIN_CHOICES.map((choice) => {
                      const pressed = entry.reason?.place === choice.place;
                      return (
                        <button
                          key={choice.place}
                          type="button"
                          aria-pressed={pressed}
                          onClick={() => onPain(entry.prescriptionId, pressed ? null : choice.place)}
                        >
                          {choice.label}
                        </button>
                      );
                    })}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : null}
        {untouched.length > 0 ? (
          <ul className="summary-list">
            {untouched.map(({ entry }) => {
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
        ) : null}
        <button type="button" className="primary-button next-button" onClick={onSave}>
          Зберегти
        </button>
      </div>
    </div>
  );
}
