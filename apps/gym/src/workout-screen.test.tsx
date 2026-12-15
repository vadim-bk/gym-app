import { check, sampleProgram, type LogDocument, type LogSet } from "@gym/core";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { renderGymApp, useFakeFetchStub } from "./test/render-app.js";
import { createMemoryAdapter, createPhoneStorage, type PhoneStore } from "./storage/phone-storage.js";
import { emptyPhoneData, type PhoneData } from "./storage/types.js";

const now = () => new Date("2026-12-14T08:00:00.000Z");

function phoneWithSample(nextWorkoutIndex = 0): PhoneData {
  return {
    ...emptyPhoneData(),
    programs: [sampleProgram],
    exercises: sampleProgram.exercises,
    progress: {
      ...emptyPhoneData().progress,
      currentProgramId: sampleProgram.id,
      nextWorkoutIndex,
      lap: 1,
    },
  };
}

function done(weight: number | null, reps: number | null): LogSet {
  return {
    role: "working",
    prefilledWeight: weight,
    prefilledReps: reps,
    actualWeight: weight,
    actualReps: reps,
    skipped: false,
  };
}

function repeated(weight: number | null, reps: number | null, count: number): LogSet[] {
  return Array.from({ length: count }, () => done(weight, reps));
}

function benchAtTop(): LogDocument {
  return {
    version: 1,
    id: "bench-top",
    date: "2026-12-01",
    programId: sampleProgram.id,
    workoutId: "a1",
    lap: 1,
    entries: [
      {
        prescriptionId: "a1-bench",
        exerciseId: "bench",
        skipped: false,
        sets: repeated(55, 12, 3),
      },
    ],
  };
}

function openApp(initial: PhoneData = phoneWithSample(), store?: PhoneStore) {
  return renderGymApp({
    initial,
    fetch: useFakeFetchStub(),
    now,
    ...(store === undefined ? {} : { store }),
  });
}

async function finishOpenWorkout(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Завершити" }));
  const dialog = await screen.findByRole("dialog", { name: "Підсумок тренування" });
  await user.click(within(dialog).getByRole("button", { name: "Зберегти" }));
  await waitFor(() => {
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
}

it("opens Workout A on the first exercise with today's targets", async () => {
  openApp();

  expect(await screen.findByRole("heading", { name: "Тренування A" })).toBeInTheDocument();
  expect(screen.getByText("Програма 1")).toBeInTheDocument();
  expect(screen.getByText("1 з 8")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Жим штанги лежачи" })).toBeInTheDocument();
  expect(screen.getByRole("columnheader", { name: "Вага" })).toBeInTheDocument();
  expect(screen.getByRole("columnheader", { name: "Повтори" })).toBeInTheDocument();
  expect(screen.getByText("щоб останні два повтори було складно")).toBeInTheDocument();
  expect(screen.getByText("Розминочний підхід · 20 кг × 20 · 37.5 кг × 12")).toBeInTheDocument();
  expect(screen.getAllByRole("cell", { name: "55 кг" })).toHaveLength(3);
  expect(screen.getAllByRole("cell", { name: "8" })).toHaveLength(3);
  expect(screen.queryByRole("heading", { name: "Вертикальна тяга верхнього блока" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Вертикальна тяга верхнього блока/ })).toHaveTextContent(
    "35 × 10, 35 × 10, 35 × 10, 35 × 10",
  );
  expect(screen.queryByRole("button", { name: "Минулого разу" })).not.toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("opens a shortened note on a tap", async () => {
  const user = userEvent.setup();
  openApp();

  const note = await screen.findByRole("button", { name: /^Нотатка/ });
  expect(note).toHaveAttribute("aria-expanded", "false");
  expect(note.textContent).not.toContain("відпочинок");
  expect(screen.queryByText("Суперсет: 4а, одразу 4б, відпочинок, і знову")).not.toBeInTheDocument();

  await user.click(note);

  expect(note).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByText("1–2 повтори в запасі в кожному підході.")).toBeInTheDocument();
  expect(screen.getByText("Суперсет: 4а, одразу 4б, відпочинок, і знову")).toBeInTheDocument();
});

it("shows the previous non-Deload Workout and leaves a Deload out", async () => {
  const program = structuredClone(sampleProgram);
  program.workouts = [
    ...program.workouts,
    {
      id: "deload-1",
      label: "D",
      deload: true,
      prescriptions: [
        {
          id: "deload-1-bench",
          exerciseId: "bench",
          setGroups: [
            {
              count: 1,
              reps: 8,
              weight: 40,
              role: "working",
              effort: { kind: "rir", min: 1, max: 2 },
            },
          ],
        },
      ],
    },
  ];
  const working = (weight: number, reps: number) => done(weight, reps);
  const user = userEvent.setup();
  openApp({
    ...emptyPhoneData(),
    programs: [program],
    exercises: program.exercises,
    progress: { ...emptyPhoneData().progress, currentProgramId: program.id, nextWorkoutIndex: 2, lap: 1 },
    log: [
      {
        version: 1,
        id: "older",
        date: "2026-11-01",
        programId: program.id,
        workoutId: "a1",
        lap: 1,
        entries: [
          {
            prescriptionId: "a1-bench",
            exerciseId: "bench",
            skipped: false,
            sets: [working(50, 10), working(50, 10), working(50, 10)],
          },
        ],
      },
      {
        version: 1,
        id: "newer-deload",
        date: "2026-12-10",
        programId: program.id,
        workoutId: "deload-1",
        lap: 1,
        entries: [
          {
            prescriptionId: "deload-1-bench",
            exerciseId: "bench",
            skipped: false,
            sets: [working(40, 8)],
          },
        ],
      },
    ],
  });

  await user.click(await screen.findByRole("button", { name: "Минулого разу" }));
  expect(screen.getByText("50 × 10, 50 × 10, 50 × 10")).toBeInTheDocument();
  expect(screen.queryByText(/40 × 8/)).not.toBeInTheDocument();
});

it("reveals the latest non-Deload Workout, including a drop, when that Workout was skipped or painful", async () => {
  const program = structuredClone(sampleProgram);
  program.workouts = [
    ...program.workouts,
    {
      id: "deload-1",
      label: "D",
      deload: true,
      prescriptions: [
        {
          id: "deload-1-bench",
          exerciseId: "bench",
          setGroups: [
            {
              count: 1,
              reps: 8,
              weight: 40,
              role: "working",
              effort: { kind: "rir", min: 1, max: 2 },
            },
          ],
        },
      ],
    },
  ];
  const user = userEvent.setup();
  openApp({
    ...emptyPhoneData(),
    programs: [program],
    exercises: program.exercises,
    progress: { ...emptyPhoneData().progress, currentProgramId: program.id, nextWorkoutIndex: 0, lap: 1 },
    log: [
      {
        version: 1,
        id: "older",
        date: "2026-11-01",
        programId: program.id,
        workoutId: "a1",
        lap: 1,
        entries: [
          {
            prescriptionId: "a1-bench",
            exerciseId: "bench",
            skipped: false,
            sets: repeated(50, 10, 3),
          },
        ],
      },
      {
        version: 1,
        id: "latest-non-deload",
        date: "2026-12-01",
        programId: program.id,
        workoutId: "a2",
        lap: 1,
        entries: [
          {
            prescriptionId: "a2-bench",
            exerciseId: "bench",
            skipped: true,
            reason: { kind: "pain", place: "shoulder" },
            sets: [
              done(60, 8),
              {
                role: "working",
                prefilledWeight: 62,
                prefilledReps: 5,
                actualWeight: null,
                actualReps: null,
                skipped: true,
              },
              {
                role: "drop",
                parentSetIndex: 1,
                prefilledWeight: 45,
                prefilledReps: 6,
                actualWeight: 45,
                actualReps: 6,
                skipped: false,
              },
            ],
          },
        ],
      },
      {
        version: 1,
        id: "newer-deload",
        date: "2026-12-10",
        programId: program.id,
        workoutId: "deload-1",
        lap: 1,
        entries: [
          {
            prescriptionId: "deload-1-bench",
            exerciseId: "bench",
            skipped: false,
            sets: [done(40, 8)],
          },
        ],
      },
    ],
  });

  await user.click(await screen.findByRole("button", { name: "Минулого разу" }));
  expect(screen.getByText("60 × 8, 62 × 5, 45 × 6")).toBeInTheDocument();
  expect(screen.queryByText(/50 × 10/)).not.toBeInTheDocument();
  expect(screen.queryByText(/40 × 8/)).not.toBeInTheDocument();
});

it("moves with Далі and opens an exercise from its row", async () => {
  const user = userEvent.setup();
  openApp();
  await screen.findByRole("heading", { name: "Жим штанги лежачи" });

  await user.click(screen.getByRole("button", { name: "Далі" }));

  expect(await screen.findByRole("heading", { name: "Вертикальна тяга верхнього блока" })).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Жим штанги лежачи" })).not.toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByText("щоб останні три повтори було складно")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Жим штанги лежачи/ })).toHaveTextContent("55 × 8, 55 × 8, 55 × 8");

  await user.click(screen.getByRole("button", { name: /Жим ногами/ }));

  expect(await screen.findByRole("heading", { name: "Жим ногами" })).toBeInTheDocument();
  expect(screen.getByText("Розминочний підхід · 2.5 кг × 15")).toBeInTheDocument();
});

it("opens a superset as one block and shows the drop on its parent set", async () => {
  const user = userEvent.setup();
  openApp();

  await user.click(await screen.findByRole("button", { name: /Махи гантелей в сторони стоячи/ }));

  const block = await screen.findByRole("region", { name: "Суперсет" });
  expect(within(block).getByRole("heading", { name: "Махи гантелей в сторони стоячи" })).toBeInTheDocument();
  expect(within(block).getByRole("heading", { name: "Розгинання на трицепс у блоці з канатом" })).toBeInTheDocument();
  expect(within(block).getByRole("rowheader", { name: "Дроп" })).toBeInTheDocument();
  expect(within(block).getByRole("cell", { name: "10 кг" })).toBeInTheDocument();
  expect(within(block).getAllByRole("cell", { name: "6 кг" })).toHaveLength(3);
});

it("shows Власна вага on a closed bodyweight exercise and a dash when the weight is empty", async () => {
  openApp();

  expect(await screen.findByRole("button", { name: /Скручення на прес/ })).toHaveTextContent(
    "Власна вага × 20, Власна вага × 20, Власна вага × 20",
  );
  expect(screen.getByRole("button", { name: /Підйом гантелей на біцепс/ })).toHaveTextContent(
    "— × 12, — × 12, — × 12",
  );
});

it("leaves a weight empty when there is no figure and no history", async () => {
  const user = userEvent.setup();
  openApp();

  await user.click(await screen.findByRole("button", { name: /Підйом гантелей на біцепс/ }));
  expect(await screen.findByRole("heading", { name: "Підйом гантелей на біцепс на похилій лавці" })).toBeInTheDocument();
  expect(screen.getAllByRole("cell", { name: "Ввести" })).toHaveLength(3);
  expect(screen.getAllByRole("cell", { name: "12" })).toHaveLength(3);

  await user.click(screen.getByRole("button", { name: /Скручення на прес/ }));
  expect(await screen.findByRole("heading", { name: "Скручення на прес" })).toBeInTheDocument();
  expect(screen.getAllByRole("cell", { name: "Власна вага" })).toHaveLength(3);
  await user.click(screen.getByRole("button", { name: "До підсумку" }));
  expect(await screen.findByRole("dialog", { name: "Підсумок тренування" })).toBeInTheDocument();
});

it("keeps working out targets from the Log until the first press", async () => {
  const first = openApp();
  expect(await screen.findByRole("heading", { name: "Жим штанги лежачи" })).toBeInTheDocument();
  expect(screen.getAllByRole("cell", { name: "55 кг" })).toHaveLength(3);
  first.unmount();

  await first.store.saveLog(benchAtTop());
  openApp(phoneWithSample(), first.store);

  expect(await screen.findByRole("heading", { name: "Жим штанги лежачи" })).toBeInTheDocument();
  expect(screen.getAllByRole("cell", { name: "57.5 кг" })).toHaveLength(3);
  expect(screen.queryByRole("cell", { name: "55 кг" })).not.toBeInTheDocument();
});

it("returns to the same open exercise after a relaunch once the Workout is under way", async () => {
  const user = userEvent.setup();
  const first = openApp();
  await screen.findByRole("heading", { name: "Жим штанги лежачи" });
  await user.click(screen.getByRole("button", { name: "Далі" }));
  expect(await screen.findByRole("heading", { name: "Вертикальна тяга верхнього блока" })).toBeInTheDocument();
  first.unmount();

  await first.store.saveLog(benchAtTop());
  openApp(phoneWithSample(), first.store);

  expect(await screen.findByRole("heading", { name: "Вертикальна тяга верхнього блока" })).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Жим штанги лежачи" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Жим штанги лежачи/ })).toHaveTextContent("55 × 8, 55 × 8, 55 × 8");
  expect(screen.queryByText(/57\.5/)).not.toBeInTheDocument();
});

it("opens the summary for untouched exercises and warns when a working set has no weight", async () => {
  const user = userEvent.setup();
  openApp();
  await screen.findByRole("heading", { name: "Тренування A" });
  await user.click(screen.getByRole("button", { name: "Завершити" }));

  const dialog = await screen.findByRole("dialog", { name: "Підсумок тренування" });
  expect(within(dialog).getByText("Є Робочий підхід без ваги.")).toBeInTheDocument();
  expect(within(dialog).getAllByRole("button", { name: "Змінити" })).toHaveLength(7);
  expect(within(dialog).getAllByRole("button", { name: "Не виконано" })).toHaveLength(7);
  expect(within(dialog).getAllByText("Як призначено")).toHaveLength(7);

  const legPress = within(dialog).getByRole("listitem", { name: /Жим ногами/ });
  await user.click(within(legPress).getByRole("button", { name: "Змінити" }));

  await waitFor(() => {
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  expect(screen.getByRole("heading", { name: "Жим ногами" })).toBeInTheDocument();
});

it("marks an exercise Не виконано in the summary and records it skipped", async () => {
  const user = userEvent.setup();
  const view = openApp();
  await screen.findByRole("heading", { name: "Тренування A" });
  await user.click(screen.getByRole("button", { name: "Завершити" }));
  const dialog = await screen.findByRole("dialog", { name: "Підсумок тренування" });
  const crunch = within(dialog).getByRole("listitem", { name: /Скручення на прес/ });
  await user.click(within(crunch).getByRole("button", { name: "Не виконано" }));

  await waitFor(() => {
    const updated = within(screen.getByRole("dialog")).getByRole("listitem", { name: /Скручення на прес/ });
    expect(within(updated).queryByRole("button", { name: "Змінити" })).not.toBeInTheDocument();
    expect(within(updated).getByText("Не виконано")).toBeInTheDocument();
    const text = screen.getByRole("dialog").textContent ?? "";
    expect(text.indexOf("Скручення на прес")).toBeLessThan(text.indexOf("Як призначено"));
  });

  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Зберегти" }));
  await screen.findByRole("heading", { name: "Тренування B" });

  const saved = await view.store.read();
  const crunchEntry = saved.log[0]?.entries.find((entry) => entry.exerciseId === "crunch");
  expect(crunchEntry?.skipped).toBe(true);
  expect(crunchEntry?.sets.every((set) => set.skipped && set.actualWeight === null && set.actualReps === null)).toBe(true);
  expect(crunchEntry?.sets.every((set) => set.prefilledReps === 20 && set.prefilledWeight === null)).toBe(true);
  const bench = saved.log[0]?.entries.find((entry) => entry.exerciseId === "bench");
  expect(bench?.skipped).toBe(false);
  expect(bench?.sets[0]).toMatchObject({ actualWeight: 55, actualReps: 8, prefilledWeight: 55, prefilledReps: 8 });
});

it("saves the Log on the local date when Finish is after local midnight", async () => {
  vi.stubEnv("TZ", "Europe/Kyiv");
  try {
    const user = userEvent.setup();
    const view = renderGymApp({
      initial: phoneWithSample(),
      fetch: useFakeFetchStub(),
      now: () => new Date("2026-12-14T22:30:00.000Z"),
    });
    await screen.findByRole("heading", { name: "Тренування A" });
    await user.click(screen.getByRole("button", { name: "Завершити" }));
    const dialog = await screen.findByRole("dialog", { name: "Підсумок тренування" });
    await user.click(within(dialog).getByRole("button", { name: "Зберегти" }));
    await screen.findByRole("heading", { name: "Тренування B" });

    const saved = await view.store.read();
    expect(saved.log[0]?.date).toBe("2026-12-15");
  } finally {
    vi.unstubAllEnvs();
  }
});

it("finishes sample Workout A untouched, then the next Workout A adds a rep below the top", async () => {
  const user = userEvent.setup();
  const view = openApp();
  await screen.findByRole("heading", { name: "Тренування A" });
  await user.click(screen.getByRole("button", { name: "Завершити" }));
  const dialog = await screen.findByRole("dialog", { name: "Підсумок тренування" });
  expect(within(dialog).getByText("Є Робочий підхід без ваги.")).toBeInTheDocument();
  await user.click(within(dialog).getByRole("button", { name: "Зберегти" }));

  expect(await screen.findByRole("heading", { name: "Тренування B" })).toBeInTheDocument();
  expect(screen.getByText("2 з 8")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Тяга штанги в нахилі" })).toBeInTheDocument();

  await finishOpenWorkout(user);
  expect(await screen.findByRole("heading", { name: "Тренування A" })).toBeInTheDocument();
  expect(screen.getByText("3 з 8")).toBeInTheDocument();
  expect(screen.getAllByRole("cell", { name: "55 кг" })).toHaveLength(3);
  expect(screen.getAllByRole("cell", { name: "9" })).toHaveLength(3);
  expect(screen.getByRole("button", { name: /Вертикальна тяга верхнього блока/ })).toHaveTextContent(
    "35 × 11, 35 × 11, 35 × 11, 35 × 11",
  );
  expect(screen.getByRole("button", { name: /Жим ногами/ })).toHaveTextContent("80 × 13, 80 × 13, 80 × 13");
  expect(screen.getByRole("button", { name: /Махи гантелей в сторони стоячи/ })).toHaveTextContent(
    "6 × 13, 6 × 13, 6 × 13",
  );
  expect(screen.getByRole("button", { name: /Розгинання на трицепс/ })).toHaveTextContent(
    "15 × 13, 15 × 13, 15 × 13, 10 × —",
  );
  expect(screen.getByRole("button", { name: /Підйом гантелей на біцепс/ })).toHaveTextContent("— × 12, — × 12, — × 12");
  expect(screen.getByRole("button", { name: /Скручення на прес/ })).toHaveTextContent("2.5 × 20, 2.5 × 20, 2.5 × 20");

  await user.click(screen.getByRole("button", { name: "Минулого разу" }));
  expect(screen.getByText("55 × 8, 55 × 8, 55 × 8")).toBeInTheDocument();

  const saved = await view.store.read();
  expect(saved.log).toHaveLength(2);
  const workoutA = saved.log[0];
  expect(workoutA).toMatchObject({
    version: 1,
    date: "2026-12-14",
    programId: "program-1",
    workoutId: "a1",
    lap: 1,
  });
  expect(workoutA?.entries).toEqual([
    { prescriptionId: "a1-bench", exerciseId: "bench", skipped: false, sets: repeated(55, 8, 3) },
    { prescriptionId: "a1-pulldown", exerciseId: "pulldown", skipped: false, sets: repeated(35, 10, 4) },
    { prescriptionId: "a1-leg_press", exerciseId: "leg_press", skipped: false, sets: repeated(80, 12, 3) },
    { prescriptionId: "a1-lateral", exerciseId: "lateral", skipped: false, sets: repeated(6, 12, 3) },
    {
      prescriptionId: "a1-pushdown",
      exerciseId: "pushdown",
      skipped: false,
      sets: [
        ...repeated(15, 12, 3),
        {
          role: "drop",
          parentSetIndex: 2,
          prefilledWeight: 10,
          prefilledReps: null,
          actualWeight: 10,
          actualReps: null,
          skipped: false,
        },
      ],
    },
    { prescriptionId: "a1-incline_curl", exerciseId: "incline_curl", skipped: false, sets: repeated(null, 12, 3) },
    { prescriptionId: "a1-crunch", exerciseId: "crunch", skipped: false, sets: repeated(null, 20, 3) },
  ]);
  expect(check(workoutA)).toMatchObject({ ok: true });
  expect(saved.log[1]).toMatchObject({ workoutId: "b1", programId: "program-1", lap: 1, date: "2026-12-14" });
  expect(saved.inProgress).toBeNull();
});

function rowIn(regionName: string, setLabel: string): HTMLElement {
  const region = screen.getByRole("region", { name: regionName });
  const header = within(region).getByRole("rowheader", { name: setLabel });
  const row = header.closest("tr");
  if (!(row instanceof HTMLElement)) throw new Error(`missing set row ${setLabel}`);
  return row;
}

function loggedWorkoutA(): LogDocument {
  return {
    version: 1,
    id: "log-a1",
    date: "2026-12-01",
    programId: sampleProgram.id,
    workoutId: "a1",
    lap: 1,
    entries: [
      { prescriptionId: "a1-bench", exerciseId: "bench", skipped: false, sets: repeated(55, 8, 3) },
      { prescriptionId: "a1-pulldown", exerciseId: "pulldown", skipped: false, sets: repeated(35, 10, 4) },
      { prescriptionId: "a1-leg_press", exerciseId: "leg_press", skipped: false, sets: repeated(80, 12, 3) },
      { prescriptionId: "a1-lateral", exerciseId: "lateral", skipped: false, sets: repeated(6, 12, 3) },
      {
        prescriptionId: "a1-pushdown",
        exerciseId: "pushdown",
        skipped: false,
        sets: [
          ...repeated(15, 12, 3),
          {
            role: "drop",
            parentSetIndex: 2,
            prefilledWeight: 10,
            prefilledReps: null,
            actualWeight: 10,
            actualReps: null,
            skipped: false,
          },
        ],
      },
      { prescriptionId: "a1-incline_curl", exerciseId: "incline_curl", skipped: false, sets: repeated(null, 12, 3) },
      { prescriptionId: "a1-crunch", exerciseId: "crunch", skipped: false, sets: repeated(null, 20, 3) },
    ],
  };
}

function varied(
  prefilledWeight: number | null,
  prefilledReps: number | null,
  actualWeight: number | null,
  actualReps: number | null,
  skipped = false,
): LogSet {
  return {
    role: "working",
    prefilledWeight,
    prefilledReps,
    actualWeight,
    actualReps,
    skipped,
  };
}

it("takes one rep off a tap, marks it, and keeps it after a relaunch", async () => {
  const user = userEvent.setup();
  const first = openApp();
  await screen.findByRole("heading", { name: "Жим штанги лежачи" });
  await user.click(within(rowIn("Жим штанги лежачи", "3")).getByRole("button", { name: "8" }));
  const changed = await within(rowIn("Жим штанги лежачи", "3")).findByRole("button", { name: "7" });
  expect(changed.style.color).toBe("var(--edit)");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

  first.unmount();
  openApp(phoneWithSample(), first.store);
  await screen.findByRole("heading", { name: "Жим штанги лежачи" });
  expect(within(rowIn("Жим штанги лежачи", "3")).getByRole("button", { name: "7" })).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Далі" }));
  const closed = await screen.findByRole("button", { name: /Жим штанги лежачи/ });
  const sets = within(closed).getByText("55 × 8, 55 × 8, 55 × 7");
  expect(sets.style.color).toBe("var(--edit)");
});

it("takes another rep off when reps is tapped again while the phone write is still in flight", async () => {
  const memory = createMemoryAdapter(phoneWithSample());
  let holdWrites = false;
  const waiting: Array<() => void> = [];
  const store = createPhoneStorage({
    read: () => memory.read(),
    async write(next) {
      if (holdWrites) {
        await new Promise<void>((resolve) => {
          waiting.push(resolve);
        });
      }
      await memory.write(next);
    },
  });

  const first = openApp(phoneWithSample(), store);
  await screen.findByRole("heading", { name: "Жим штанги лежачи" });

  holdWrites = true;
  const reps = within(rowIn("Жим штанги лежачи", "3")).getByRole("button", { name: "8" });
  fireEvent.click(reps);
  fireEvent.click(reps);
  await waitFor(() => {
    expect(waiting.length).toBeGreaterThan(0);
  });
  holdWrites = false;
  waiting.splice(0).forEach((release) => release());

  expect(await within(rowIn("Жим штанги лежачи", "3")).findByRole("button", { name: "6" })).toBeInTheDocument();

  first.unmount();
  openApp(phoneWithSample(), store);
  await screen.findByRole("heading", { name: "Жим штанги лежачи" });
  expect(within(rowIn("Жим штанги лежачи", "3")).getByRole("button", { name: "6" })).toBeInTheDocument();
});

it("opens a reps number pad from the context menu or Shift+Enter and applies the typed count", async () => {
  const user = userEvent.setup();
  openApp();
  await screen.findByRole("heading", { name: "Жим штанги лежачи" });
  const reps = within(rowIn("Жим штанги лежачи", "1")).getByRole("button", { name: "8" });
  await user.pointer({ keys: "[MouseRight]", target: reps });
  const menuPad = await screen.findByRole("dialog", { name: "Повтори" });
  expect(within(rowIn("Жим штанги лежачи", "1")).getByRole("button", { name: "8" })).toBeInTheDocument();
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

  reps.focus();
  await user.keyboard("{Shift>}{Enter}{/Shift}");
  const pad = await screen.findByRole("dialog", { name: "Повтори" });
  const input = within(pad).getByRole("textbox", { name: "Повтори" });
  await user.clear(input);
  await user.type(input, "5");
  await user.click(within(pad).getByRole("button", { name: "Застосувати" }));
  expect(await within(rowIn("Жим штанги лежачи", "1")).findByRole("button", { name: "5" })).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(menuPad).not.toBeInTheDocument();
});

it("opens the reps number pad when the rep button is held, without taking a rep off", async () => {
  const user = userEvent.setup();
  openApp();
  await screen.findByRole("heading", { name: "Жим штанги лежачи" });
  const reps = within(rowIn("Жим штанги лежачи", "1")).getByRole("button", { name: "8" });
  await user.pointer({ keys: "[MouseLeft>]", target: reps });
  await new Promise((resolve) => setTimeout(resolve, 600));
  expect(await screen.findByRole("dialog", { name: "Повтори" })).toBeInTheDocument();
  expect(within(rowIn("Жим штанги лежачи", "1")).getByRole("button", { name: "8" })).toBeInTheDocument();
  await user.pointer({ keys: "[/MouseLeft]", target: reps });
  expect(screen.getByRole("dialog", { name: "Повтори" })).toBeInTheDocument();
  expect(within(rowIn("Жим штанги лежачи", "1")).getByRole("button", { name: "8" })).toBeInTheDocument();
});

it("offers two Weight steps each way, and a changed weight carries to later sets he has not set by hand", async () => {
  const user = userEvent.setup();
  const lateralName = "Махи гантелей в сторони стоячи";
  const first = openApp();
  await screen.findByRole("heading", { name: "Жим штанги лежачи" });
  await user.click(screen.getByRole("button", { name: new RegExp(lateralName) }));
  const lateral = await screen.findByRole("region", { name: lateralName });
  await user.click(within(lateral).getAllByRole("button", { name: "6 кг" })[0] as HTMLElement);
  const steps = await screen.findByRole("dialog", { name: "Вага" });
  expect(within(steps).getAllByRole("button").map((button) => button.textContent)).toEqual([
    "4 кг",
    "5 кг",
    "7 кг",
    "8 кг",
    "Інша",
  ]);
  await user.click(within(steps).getByRole("button", { name: "Інша" }));
  expect(await screen.findByRole("dialog", { name: "Вага, кг" })).toBeInTheDocument();
  await user.keyboard("{Escape}");

  await user.click(within(screen.getByRole("region", { name: lateralName })).getAllByRole("button", { name: "6 кг" })[0] as HTMLElement);
  await user.click(within(await screen.findByRole("dialog", { name: "Вага" })).getByRole("button", { name: "7 кг" }));
  await waitFor(() => {
    expect(within(screen.getByRole("region", { name: lateralName })).getAllByRole("button", { name: "7 кг" })).toHaveLength(3);
  });

  await user.click(within(rowIn(lateralName, "3")).getByRole("button", { name: "7 кг" }));
  await user.click(within(await screen.findByRole("dialog", { name: "Вага" })).getByRole("button", { name: "8 кг" }));
  await waitFor(() => {
    expect(within(rowIn(lateralName, "3")).getByRole("button", { name: "8 кг" })).toBeInTheDocument();
  });

  await user.click(within(rowIn(lateralName, "1")).getByRole("button", { name: "7 кг" }));
  await user.click(within(await screen.findByRole("dialog", { name: "Вага" })).getByRole("button", { name: "5 кг" }));
  await waitFor(() => {
    expect(within(rowIn(lateralName, "1")).getByRole("button", { name: "5 кг" })).toBeInTheDocument();
  });
  expect(within(rowIn(lateralName, "2")).getByRole("button", { name: "5 кг" })).toBeInTheDocument();
  expect(within(rowIn(lateralName, "3")).getByRole("button", { name: "8 кг" })).toBeInTheDocument();

  first.unmount();
  openApp(phoneWithSample(), first.store);
  await screen.findByRole("region", { name: lateralName });
  expect(within(rowIn(lateralName, "1")).getByRole("button", { name: "5 кг" })).toBeInTheDocument();
  expect(within(rowIn(lateralName, "2")).getByRole("button", { name: "5 кг" })).toBeInTheDocument();
  expect(within(rowIn(lateralName, "3")).getByRole("button", { name: "8 кг" })).toBeInTheDocument();
});

it("opens the number pad at once for an empty weight and carries the typed weight", async () => {
  const user = userEvent.setup();
  const curlName = "Підйом гантелей на біцепс на похилій лавці";
  openApp();
  await screen.findByRole("heading", { name: "Жим штанги лежачи" });
  await user.click(screen.getByRole("button", { name: new RegExp(curlName) }));
  const curl = await screen.findByRole("region", { name: curlName });
  await user.click(within(curl).getAllByRole("button", { name: "Ввести" })[0] as HTMLElement);
  const pad = await screen.findByRole("dialog", { name: "Вага, кг" });
  expect(screen.queryByRole("dialog", { name: "Вага" })).not.toBeInTheDocument();
  await user.type(within(pad).getByRole("textbox", { name: "Вага, кг" }), "10");
  await user.click(within(pad).getByRole("button", { name: "Застосувати" }));
  await waitFor(() => {
    expect(within(screen.getByRole("region", { name: curlName })).getAllByRole("button", { name: "10 кг" })).toHaveLength(3);
  });
  expect(within(screen.getByRole("region", { name: curlName })).getAllByRole("button", { name: "12" })).toHaveLength(3);
});

it("turns skip into reset once a set differs, and reset restores the target", async () => {
  const user = userEvent.setup();
  openApp();
  const bench = await screen.findByRole("region", { name: "Жим штанги лежачи" });
  await user.click(within(bench).getByRole("button", { name: "Пропустити: Підхід 1" }));
  expect(await screen.findByRole("button", { name: "Скинути зміни: Підхід 1" })).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Скинути зміни: Підхід 1" }));
  expect(await screen.findByRole("button", { name: "Пропустити: Підхід 1" })).toBeInTheDocument();
  expect(within(rowIn("Жим штанги лежачи", "1")).getByRole("button", { name: "55 кг" })).toBeInTheDocument();
  expect(within(rowIn("Жим штанги лежачи", "1")).getByRole("button", { name: "8" })).toBeInTheDocument();

  await user.click(within(rowIn("Жим штанги лежачи", "3")).getByRole("button", { name: "8" }));
  expect(await screen.findByRole("button", { name: "Скинути зміни: Підхід 3" })).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Скинути зміни: Підхід 3" }));
  expect(await within(rowIn("Жим штанги лежачи", "3")).findByRole("button", { name: "8" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Пропустити: Підхід 3" })).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Пропустити: Підхід 3" }));
  expect(await screen.findByRole("button", { name: "Скинути зміни: Підхід 3" })).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Далі" }));
  const closed = await screen.findByRole("button", { name: /Жим штанги лежачи/ });
  const sets = within(closed).getByText("55 × 8, 55 × 8, пропущено");
  expect(sets.style.color).toBe("var(--edit)");
});

it("lists Substitution choices as alternatives, then the same muscle group, and leaves out knee-banned exercises", async () => {
  const user = userEvent.setup();
  openApp();
  await screen.findByRole("heading", { name: "Жим штанги лежачи" });
  await user.click(screen.getByRole("button", { name: /Вертикальна тяга верхнього блока/ }));
  const pull = await screen.findByRole("region", { name: "Вертикальна тяга верхнього блока" });
  await user.click(within(pull).getByRole("button", { name: "Дії для вправи" }));
  const pullMenu = await screen.findByRole("dialog", { name: "Дії для вправи" });
  expect(within(pullMenu).getAllByRole("button").map((button) => button.textContent)).toEqual([
    "Підтягування в гравітроні",
    "Ричажна тяга вертикальна",
    "Тяга штанги в нахилі",
    "Застосувати",
    "Пропустити вправу",
  ]);
  const pullText = pullMenu.textContent ?? "";
  expect(pullText.indexOf("Тяга штанги в нахилі")).toBeLessThan(pullText.indexOf("Інша вправа"));
  expect(within(pullMenu).queryByRole("button", { name: /Розгинання ніг/ })).not.toBeInTheDocument();
  expect(within(pullMenu).queryByRole("button", { name: /Жим гантелей/ })).not.toBeInTheDocument();
  expect(within(pullMenu).queryByRole("button", { name: /Додати/ })).not.toBeInTheDocument();
  await user.keyboard("{Escape}");

  await user.click(screen.getByRole("button", { name: /Жим ногами/ }));
  const legs = await screen.findByRole("region", { name: "Жим ногами" });
  await user.click(within(legs).getByRole("button", { name: "Дії для вправи" }));
  const legMenu = await screen.findByRole("dialog", { name: "Дії для вправи" });
  expect(within(legMenu).getAllByRole("button").map((button) => button.textContent)).toEqual([
    "Застосувати",
    "Пропустити вправу",
  ]);
  expect(within(legMenu).queryByRole("button", { name: /Розгинання/ })).not.toBeInTheDocument();
  expect(screen.getAllByRole("listitem")).toHaveLength(7);

  await user.click(within(legMenu).getByRole("button", { name: "Пропустити вправу" }));
  expect(await within(await screen.findByRole("region", { name: "Жим ногами" })).findByText("Не виконано")).toBeInTheDocument();
  await user.click(within(screen.getByRole("region", { name: "Жим ногами" })).getByRole("button", { name: "Дії для вправи" }));
  await user.click(within(await screen.findByRole("dialog", { name: "Дії для вправи" })).getByRole("button", { name: "Повернути вправу" }));
  await waitFor(() => {
    expect(within(screen.getByRole("region", { name: "Жим ногами" })).queryByText("Не виконано")).not.toBeInTheDocument();
  });
  expect(screen.getAllByRole("listitem")).toHaveLength(7);
});

it("creates an unchecked Exercise from a typed name and keeps the Prescription sets and reps", async () => {
  const user = userEvent.setup();
  const view = openApp();
  const bench = await screen.findByRole("region", { name: "Жим штанги лежачи" });
  await user.click(within(bench).getByRole("button", { name: "Дії для вправи" }));
  const menu = await screen.findByRole("dialog", { name: "Дії для вправи" });
  await user.type(within(menu).getByRole("textbox", { name: "Інша вправа" }), "Жим у тренажері");
  await user.click(within(menu).getByRole("button", { name: "Застосувати" }));

  const createdRegion = await screen.findByRole("region", { name: "Жим у тренажері" });
  expect(within(createdRegion).getAllByRole("button", { name: "Ввести" })).toHaveLength(3);
  expect(within(createdRegion).getAllByRole("button", { name: "8" })).toHaveLength(3);
  expect(screen.getByText("Розминочний підхід · — × 20 · — × 12")).toBeInTheDocument();
  expect(screen.getAllByRole("listitem")).toHaveLength(7);

  await user.click(screen.getByRole("button", { name: "Завершити" }));
  await user.click(within(await screen.findByRole("dialog", { name: "Підсумок тренування" })).getByRole("button", { name: "Зберегти" }));
  await screen.findByRole("heading", { name: "Тренування B" });

  const saved = await view.store.read();
  const created = saved.exercises.find((exercise) => exercise.name === "Жим у тренажері");
  expect(created).toMatchObject({ unchecked: true });
  expect(created).not.toHaveProperty("schematic");
  expect(created).not.toHaveProperty("hint");
  const entry = saved.log[0]?.entries.find((item) => item.prescriptionId === "a1-bench");
  expect(entry).toMatchObject({
    exerciseId: created?.id,
    replacedPrescriptionId: "a1-bench",
    skipped: false,
  });
  expect(entry?.sets).toEqual([
    varied(null, 8, null, 8),
    varied(null, 8, null, 8),
    varied(null, 8, null, 8),
  ]);
  expect(check(saved.log[0])).toMatchObject({ ok: true });
});

it("records the prototype Workout: 8 reps on the third bench set, a pulldown Substitution, carried lateral weight, a typed curl, and knee pain on a skipped leg-press set", async () => {
  const user = userEvent.setup();
  const view = openApp({ ...phoneWithSample(2), log: [loggedWorkoutA()] });
  expect(await screen.findByRole("heading", { name: "Тренування A" })).toBeInTheDocument();
  expect(screen.getByText("3 з 8")).toBeInTheDocument();
  expect(screen.getAllByRole("cell", { name: "9" })).toHaveLength(3);

  await user.click(within(rowIn("Жим штанги лежачи", "3")).getByRole("button", { name: "9" }));
  expect(await screen.findByRole("button", { name: "8" })).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Далі" }));
  const pull = await screen.findByRole("region", { name: "Вертикальна тяга верхнього блока" });
  await user.click(within(pull).getByRole("button", { name: "Дії для вправи" }));
  await user.click(
    within(await screen.findByRole("dialog", { name: "Дії для вправи" })).getByRole("button", {
      name: "Підтягування в гравітроні",
    }),
  );
  const gravitron = await screen.findByRole("region", { name: "Підтягування в гравітроні" });
  expect(within(gravitron).getAllByRole("button", { name: "Ввести" })).toHaveLength(4);
  expect(within(gravitron).getAllByRole("button", { name: "10" })).toHaveLength(4);

  await user.click(screen.getByRole("button", { name: "Далі" }));
  const legs = await screen.findByRole("region", { name: "Жим ногами" });
  await user.click(within(legs).getByRole("button", { name: "Пропустити: Підхід 3" }));
  expect(await screen.findByRole("button", { name: "Скинути зміни: Підхід 3" })).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Далі" }));
  const lateralName = "Махи гантелей в сторони стоячи";
  const lateral = await screen.findByRole("region", { name: lateralName });
  await user.click(within(lateral).getAllByRole("button", { name: "6 кг" })[0] as HTMLElement);
  await user.click(within(await screen.findByRole("dialog", { name: "Вага" })).getByRole("button", { name: "7 кг" }));
  await waitFor(() => {
    expect(within(screen.getByRole("region", { name: lateralName })).getAllByRole("button", { name: "7 кг" })).toHaveLength(3);
  });

  await user.click(screen.getByRole("button", { name: "Далі" }));
  const curlName = "Підйом гантелей на біцепс на похилій лавці";
  const curl = await screen.findByRole("region", { name: curlName });
  await user.click(within(curl).getAllByRole("button", { name: "Ввести" })[0] as HTMLElement);
  const pad = await screen.findByRole("dialog", { name: "Вага, кг" });
  await user.type(within(pad).getByRole("textbox", { name: "Вага, кг" }), "10");
  await user.click(within(pad).getByRole("button", { name: "Застосувати" }));
  await waitFor(() => {
    expect(within(screen.getByRole("region", { name: curlName })).getAllByRole("button", { name: "10 кг" })).toHaveLength(3);
  });

  await user.click(screen.getByRole("button", { name: "Завершити" }));
  const dialog = await screen.findByRole("dialog", { name: "Підсумок тренування" });
  expect(within(dialog).getByText("Є Робочий підхід без ваги.")).toBeInTheDocument();
  const text = dialog.textContent ?? "";
  const at = (label: string) => text.indexOf(label);
  expect(at("Жим штанги лежачи")).toBeLessThan(at("Підтягування в гравітроні"));
  expect(at("Підтягування в гравітроні")).toBeLessThan(at("Жим ногами"));
  expect(at("Жим ногами")).toBeLessThan(at("Махи гантелей в сторони стоячи"));
  expect(at("Махи гантелей в сторони стоячи")).toBeLessThan(at("Підйом гантелей на біцепс на похилій лавці"));
  expect(at("Підйом гантелей на біцепс на похилій лавці")).toBeLessThan(at("Як призначено"));
  expect(at("Як призначено")).toBeLessThan(at("Скручення на прес"));

  const bench = within(dialog).getByRole("listitem", { name: /Жим штанги лежачи/ });
  expect(within(bench).getByText("55 × 9, 55 × 9, 55 × 8")).toBeInTheDocument();
  expect(within(bench).queryByRole("button", { name: "Змінити" })).not.toBeInTheDocument();

  const pullItem = within(dialog).getByRole("listitem", { name: /Підтягування в гравітроні/ });
  expect(within(pullItem).getByText("Заміна для «Вертикальна тяга верхнього блока»")).toBeInTheDocument();
  expect(within(pullItem).getByText("— × 10, — × 10, — × 10, — × 10")).toBeInTheDocument();

  const legItem = within(dialog).getByRole("listitem", { name: /Жим ногами/ });
  expect(within(legItem).getByText("80 × 13, 80 × 13, пропущено")).toBeInTheDocument();
  expect(within(legItem).getByRole("button", { name: "Плече" })).toBeInTheDocument();
  expect(within(legItem).getByRole("button", { name: "Лікоть" })).toBeInTheDocument();
  expect(within(legItem).getByRole("button", { name: "Поперек" })).toBeInTheDocument();
  expect(within(legItem).getByRole("button", { name: "Інше" })).toBeInTheDocument();
  await user.click(within(legItem).getByRole("button", { name: "Коліно" }));
  await waitFor(() => {
    expect(within(screen.getByRole("listitem", { name: /Жим ногами/ })).getByRole("button", { name: "Коліно" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  expect(within(dialog).getByRole("listitem", { name: /Махи гантелей в сторони стоячи/ })).toHaveTextContent(
    "7 × 13, 7 × 13, 7 × 13",
  );
  expect(within(dialog).getByRole("listitem", { name: /Підйом гантелей на біцепс/ })).toHaveTextContent(
    "10 × 12, 10 × 12, 10 × 12",
  );
  const pushdown = within(dialog).getByRole("listitem", { name: /Розгинання на трицепс/ });
  expect(within(pushdown).getByText("Як призначено")).toBeInTheDocument();
  expect(within(pushdown).getByRole("button", { name: "Змінити" })).toBeInTheDocument();
  expect(within(pushdown).getByRole("button", { name: "Не виконано" })).toBeInTheDocument();

  await user.click(within(screen.getByRole("dialog", { name: "Підсумок тренування" })).getByRole("button", { name: "Зберегти" }));
  await screen.findByRole("heading", { name: "Тренування B" });

  const saved = await view.store.read();
  expect(saved.inProgress).toBeNull();
  expect(saved.log).toHaveLength(2);
  const record = saved.log[1];
  expect(record).toMatchObject({
    version: 1,
    date: "2026-12-14",
    programId: "program-1",
    workoutId: "a2",
    lap: 1,
  });
  expect(record?.entries).toEqual([
    {
      prescriptionId: "a2-bench",
      exerciseId: "bench",
      skipped: false,
      sets: [varied(55, 9, 55, 9), varied(55, 9, 55, 9), varied(55, 9, 55, 8)],
    },
    {
      prescriptionId: "a2-pulldown",
      exerciseId: "gravitron",
      replacedPrescriptionId: "a2-pulldown",
      skipped: false,
      sets: [varied(null, 10, null, 10), varied(null, 10, null, 10), varied(null, 10, null, 10), varied(null, 10, null, 10)],
    },
    {
      prescriptionId: "a2-leg_press",
      exerciseId: "leg_press",
      skipped: false,
      reason: { kind: "pain", place: "knee" },
      sets: [varied(80, 13, 80, 13), varied(80, 13, 80, 13), varied(80, 13, null, null, true)],
    },
    {
      prescriptionId: "a2-lateral",
      exerciseId: "lateral",
      skipped: false,
      sets: [varied(6, 13, 7, 13), varied(6, 13, 7, 13), varied(6, 13, 7, 13)],
    },
    {
      prescriptionId: "a2-pushdown",
      exerciseId: "pushdown",
      skipped: false,
      sets: [
        varied(15, 13, 15, 13),
        varied(15, 13, 15, 13),
        varied(15, 13, 15, 13),
        {
          role: "drop",
          parentSetIndex: 2,
          prefilledWeight: 10,
          prefilledReps: null,
          actualWeight: 10,
          actualReps: null,
          skipped: false,
        },
      ],
    },
    {
      prescriptionId: "a2-incline_curl",
      exerciseId: "incline_curl",
      skipped: false,
      sets: [varied(null, 12, 10, 12), varied(null, 12, 10, 12), varied(null, 12, 10, 12)],
    },
    {
      prescriptionId: "a2-crunch",
      exerciseId: "crunch",
      skipped: false,
      sets: [varied(2.5, 20, 2.5, 20), varied(2.5, 20, 2.5, 20), varied(2.5, 20, 2.5, 20)],
    },
  ]);
  expect(check(record)).toMatchObject({ ok: true });
});

it("keeps a past Workout edit on the phone before Finish", async () => {
  const user = userEvent.setup();
  const initial = phoneWithSample();
  initial.log = [loggedWorkoutA()];
  const first = openApp(initial);
  await screen.findByRole("heading", { name: "Жим штанги лежачи" });
  await user.click(screen.getByRole("button", { name: "Минулі Тренування" }));
  await user.click(await screen.findByRole("button", { name: "01.12.2026 Тренування A" }));
  await screen.findByRole("heading", { name: "Жим штанги лежачи" });
  await user.click(within(rowIn("Жим штанги лежачи", "1")).getByRole("button", { name: "8" }));
  expect(await within(rowIn("Жим штанги лежачи", "1")).findByRole("button", { name: "7" })).toBeInTheDocument();

  const beforeFinish = await first.store.read();
  const bench = beforeFinish.log[0]?.entries.find((entry) => entry.exerciseId === "bench");
  expect(bench?.sets[0]).toMatchObject({ actualReps: 8 });
  expect(beforeFinish.outbox).toEqual([]);

  first.unmount();
  openApp(phoneWithSample(), first.store);
  await screen.findByRole("heading", { name: "Жим штанги лежачи" });
  await user.click(screen.getByRole("button", { name: "Минулі Тренування" }));
  await user.click(await screen.findByRole("button", { name: "01.12.2026 Тренування A" }));
  expect(await within(rowIn("Жим штанги лежачи", "1")).findByRole("button", { name: "7" })).toBeInTheDocument();
});

it("opens another exercise of a past Workout with Далі, its row, and Змінити", async () => {
  const user = userEvent.setup();
  const initial = phoneWithSample();
  initial.log = [loggedWorkoutA()];
  openApp(initial);
  await screen.findByRole("heading", { name: "Жим штанги лежачи" });
  await user.click(screen.getByRole("button", { name: "Минулі Тренування" }));
  await user.click(await screen.findByRole("button", { name: "01.12.2026 Тренування A" }));
  expect(await screen.findByRole("heading", { name: "Жим штанги лежачи" })).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Далі" }));
  expect(await screen.findByRole("heading", { name: "Вертикальна тяга верхнього блока" })).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Жим штанги лежачи" })).not.toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: /Жим ногами/ }));
  expect(await screen.findByRole("heading", { name: "Жим ногами" })).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Завершити" }));
  const dialog = await screen.findByRole("dialog", { name: "Підсумок тренування" });
  const crunch = within(dialog).getByRole("listitem", { name: /Скручення на прес/ });
  await user.click(within(crunch).getByRole("button", { name: "Змінити" }));
  await waitFor(() => {
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  expect(screen.getByRole("heading", { name: "Скручення на прес" })).toBeInTheDocument();
});

it("shows the warm-up line on a past Workout when that exercise prescribes warm-ups", async () => {
  const user = userEvent.setup();
  const initial = phoneWithSample();
  initial.log = [loggedWorkoutA()];
  openApp(initial);
  await screen.findByRole("heading", { name: "Жим штанги лежачи" });
  await user.click(screen.getByRole("button", { name: "Минулі Тренування" }));
  await user.click(await screen.findByRole("button", { name: "01.12.2026 Тренування A" }));
  expect(await screen.findByRole("heading", { name: "Жим штанги лежачи" })).toBeInTheDocument();
  expect(screen.getByText("щоб останні два повтори було складно")).toBeInTheDocument();
  expect(screen.getByText("Розминочний підхід · 20 кг × 20 · 37.5 кг × 12")).toBeInTheDocument();
});

it("carries a past Workout weight change onto later untouched sets and leaves a set whose weight already differs", async () => {
  const user = userEvent.setup();
  const record = loggedWorkoutA();
  const loggedLateral = record.entries.find((entry) => entry.exerciseId === "lateral");
  const alreadyDifferent = loggedLateral?.sets[2];
  if (alreadyDifferent === undefined) throw new Error("missing lateral set");
  alreadyDifferent.actualWeight = 8;
  const initial = phoneWithSample();
  initial.log = [record];
  openApp(initial);
  await screen.findByRole("heading", { name: "Жим штанги лежачи" });
  await user.click(screen.getByRole("button", { name: "Минулі Тренування" }));
  await user.click(await screen.findByRole("button", { name: "01.12.2026 Тренування A" }));
  await screen.findByRole("heading", { name: "Жим штанги лежачи" });
  const lateralName = "Махи гантелей в сторони стоячи";
  await user.click(screen.getByRole("button", { name: new RegExp(lateralName) }));
  expect(await screen.findByRole("heading", { name: lateralName })).toBeInTheDocument();
  expect(within(rowIn(lateralName, "1")).getByRole("button", { name: "6 кг" })).toBeInTheDocument();
  expect(within(rowIn(lateralName, "2")).getByRole("button", { name: "6 кг" })).toBeInTheDocument();
  expect(within(rowIn(lateralName, "3")).getByRole("button", { name: "8 кг" })).toBeInTheDocument();

  await user.click(within(rowIn(lateralName, "1")).getByRole("button", { name: "6 кг" }));
  await user.click(within(await screen.findByRole("dialog", { name: "Вага" })).getByRole("button", { name: "7 кг" }));

  await waitFor(() => {
    expect(within(rowIn(lateralName, "1")).getByRole("button", { name: "7 кг" })).toBeInTheDocument();
  });
  expect(within(rowIn(lateralName, "2")).getByRole("button", { name: "7 кг" })).toBeInTheDocument();
  expect(within(rowIn(lateralName, "3")).getByRole("button", { name: "8 кг" })).toBeInTheDocument();
});
