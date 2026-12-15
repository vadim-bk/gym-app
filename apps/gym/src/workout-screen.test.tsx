import { check, sampleProgram, type LogDocument, type LogSet } from "@gym/core";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { renderGymApp, useFakeFetchStub } from "./test/render-app.js";
import type { PhoneStore } from "./storage/phone-storage.js";
import { emptyPhoneData, type PhoneData } from "./storage/types.js";

const now = () => new Date("2026-12-14T08:00:00.000Z");

function phoneWithSample(nextWorkoutIndex = 0): PhoneData {
  return {
    ...emptyPhoneData(),
    programs: [sampleProgram],
    exercises: sampleProgram.exercises,
    progress: {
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
    progress: { currentProgramId: program.id, nextWorkoutIndex: 2, lap: 1 },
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
    progress: { currentProgramId: program.id, nextWorkoutIndex: 0, lap: 1 },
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
