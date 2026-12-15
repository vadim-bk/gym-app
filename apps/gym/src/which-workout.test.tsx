import { sampleProgram, type ProgramDocument } from "@gym/core";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import type { AppUpdates } from "./app/App.js";
import { createTestStore, renderGymApp, useFakeFetchStub } from "./test/render-app.js";
import { emptyPhoneData, type PhoneData } from "./storage/types.js";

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

function day(isoDay: string): () => Date {
  return () => new Date(`${isoDay}T12:00:00.000Z`);
}

function programNamed(id: string, name: string): ProgramDocument {
  const program = structuredClone(sampleProgram);
  program.id = id;
  program.name = name;
  return program;
}

async function finishOpenWorkout(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Завершити" }));
  const dialog = await screen.findByRole("dialog", { name: "Підсумок тренування" });
  await user.click(within(dialog).getByRole("button", { name: "Зберегти" }));
  await waitFor(() => {
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
}

async function importProgram(user: ReturnType<typeof userEvent.setup>, program: ProgramDocument) {
  await user.click(screen.getByRole("button", { name: "Налаштування" }));
  await user.click(screen.getByRole("button", { name: "Відкрити файл" }));
  const input = document.querySelector('input[type="file"]');
  expect(input).toBeInstanceOf(HTMLInputElement);
  const file = new File([JSON.stringify(program)], "program.json", { type: "application/json" });
  await user.upload(input as HTMLInputElement, file);
}

it("returns to the sets when the Workout began today", async () => {
  vi.stubEnv("TZ", "Europe/Kyiv");
  try {
    const user = userEvent.setup();
    const now = day("2026-12-14");
    const store = createTestStore(phoneWithSample());
    const first = renderGymApp({ store, fetch: useFakeFetchStub(), now });
    await user.click(await screen.findByRole("button", { name: "Далі" }));
    expect(await screen.findByRole("heading", { name: "Вертикальна тяга верхнього блока" })).toBeInTheDocument();
    first.unmount();

    renderGymApp({ store, fetch: useFakeFetchStub(), now });
    expect(await screen.findByRole("heading", { name: "Вертикальна тяга верхнього блока" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Незавершене Тренування" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Пропущено" })).not.toBeInTheDocument();
  } finally {
    vi.unstubAllEnvs();
  }
});

it("leaves a skipped unfinished Workout next in line on any later day", async () => {
  vi.stubEnv("TZ", "Europe/Kyiv");
  try {
    const user = userEvent.setup();
    const store = createTestStore(phoneWithSample());
    const first = renderGymApp({ store, fetch: useFakeFetchStub(), now: day("2026-12-14") });
    await user.click(await screen.findByRole("button", { name: "Далі" }));
    await screen.findByRole("heading", { name: "Вертикальна тяга верхнього блока" });
    first.unmount();

    const nextDay = renderGymApp({ store, fetch: useFakeFetchStub(), now: day("2026-12-16") });
    const question = await screen.findByRole("dialog", { name: "Незавершене Тренування" });
    expect(within(question).getByText("Почалось іншого дня.")).toBeInTheDocument();
    await user.click(within(question).getByRole("button", { name: "Пропущено" }));

    expect(await screen.findByRole("heading", { name: "Жим штанги лежачи" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Тренування A" })).toBeInTheDocument();
    expect(screen.getByText("1 з 8")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Тренування B" })).not.toBeInTheDocument();
    expect((await store.read()).log).toEqual([]);
    nextDay.unmount();

    renderGymApp({ store, fetch: useFakeFetchStub(), now: day("2026-12-19") });
    expect(await screen.findByRole("heading", { name: "Жим штанги лежачи" })).toBeInTheDocument();
    expect(screen.getByText("1 з 8")).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Незавершене Тренування" })).not.toBeInTheDocument();
    expect((await store.read()).log).toEqual([]);
  } finally {
    vi.unstubAllEnvs();
  }
});

it("opens the Finish summary for an unfinished Workout and records the day it began", async () => {
  vi.stubEnv("TZ", "Europe/Kyiv");
  try {
    const user = userEvent.setup();
    const store = createTestStore(phoneWithSample());
    const first = renderGymApp({ store, fetch: useFakeFetchStub(), now: day("2026-12-14") });
    await user.click(await screen.findByRole("button", { name: "Далі" }));
    await screen.findByRole("heading", { name: "Вертикальна тяга верхнього блока" });
    first.unmount();

    renderGymApp({ store, fetch: useFakeFetchStub(), now: day("2026-12-16") });
    const question = await screen.findByRole("dialog", { name: "Незавершене Тренування" });
    await user.click(within(question).getByRole("button", { name: "Виконано" }));

    const summary = await screen.findByRole("dialog", { name: "Підсумок тренування" });
    await user.click(within(summary).getByRole("button", { name: "Зберегти" }));

    expect(await screen.findByRole("heading", { name: "Тренування B" })).toBeInTheDocument();
    expect(screen.getByText("2 з 8")).toBeInTheDocument();
    const saved = await store.read();
    expect(saved.log).toHaveLength(1);
    expect(saved.log[0]).toMatchObject({
      date: "2026-12-14",
      programId: "program-1",
      workoutId: "a1",
      lap: 1,
    });
    expect(saved.inProgress).toBeNull();
  } finally {
    vi.unstubAllEnvs();
  }
});

it("keeps a passed-over Workout next when another is picked by hand", async () => {
  const user = userEvent.setup();
  const view = renderGymApp({ initial: phoneWithSample(), fetch: useFakeFetchStub(), now: day("2026-12-14") });
  expect(await screen.findByRole("heading", { name: "Тренування A" })).toBeInTheDocument();
  expect(screen.getByText("1 з 8")).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Інше тренування" }));
  const picker = await screen.findByRole("dialog", { name: "Інше тренування" });
  await user.click(within(picker).getByRole("button", { name: "2. Тренування B" }));

  expect(await screen.findByRole("heading", { name: "Тренування B" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Тяга штанги в нахилі" })).toBeInTheDocument();
  expect(screen.getByText("2 з 8")).toBeInTheDocument();
  await finishOpenWorkout(user);

  expect(await screen.findByRole("heading", { name: "Тренування A" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Жим штанги лежачи" })).toBeInTheDocument();
  expect(screen.getByText("1 з 8")).toBeInTheDocument();
  expect((await view.store.read()).log.map((record) => record.workoutId)).toEqual(["b1"]);

  await finishOpenWorkout(user);
  expect(await screen.findByText("3 з 8")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Тренування A" })).toBeInTheDocument();
  const saved = await view.store.read();
  expect(saved.log.map((record) => record.workoutId)).toEqual(["b1", "a1"]);
  expect(saved.progress).toMatchObject({ nextWorkoutIndex: 2, lap: 1 });
});

it("says it is time for a new Program after Workout 6 of 8", async () => {
  const user = userEvent.setup();
  renderGymApp({ initial: phoneWithSample(5), fetch: useFakeFetchStub(), now: day("2026-12-14") });
  expect(await screen.findByText("6 з 8")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Тренування B" })).toBeInTheDocument();
  expect(screen.queryByText("Час для нової Програми.")).not.toBeInTheDocument();

  await finishOpenWorkout(user);

  expect(await screen.findByText("7 з 8")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Тренування A" })).toBeInTheDocument();
  expect(screen.getByText("Час для нової Програми.")).toBeInTheDocument();
});

it("starts the next lap at Workout 1 and counts the lap on the record", async () => {
  const user = userEvent.setup();
  const view = renderGymApp({ initial: phoneWithSample(7), fetch: useFakeFetchStub(), now: day("2026-12-14") });
  expect(await screen.findByText("8 з 8")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Тренування B" })).toBeInTheDocument();

  await finishOpenWorkout(user);

  expect(await screen.findByRole("heading", { name: "Тренування A" })).toBeInTheDocument();
  expect(screen.getByText("1 з 8")).toBeInTheDocument();
  expect(screen.queryByText("Час для нової Програми.")).not.toBeInTheDocument();
  expect((await view.store.read()).log[0]).toMatchObject({ workoutId: "b4", lap: 1 });

  await finishOpenWorkout(user);
  expect(await screen.findByText("2 з 8")).toBeInTheDocument();
  const saved = await view.store.read();
  expect(saved.log[1]).toMatchObject({ workoutId: "a1", lap: 2, programId: "program-1" });
  expect(saved.progress).toMatchObject({ nextWorkoutIndex: 1, lap: 2 });
});

it("holds a new Program until the Workout in progress is finished", async () => {
  const user = userEvent.setup();
  const view = renderGymApp({ initial: phoneWithSample(), fetch: useFakeFetchStub(), now: day("2026-12-14") });
  await user.click(await screen.findByRole("button", { name: "Далі" }));
  await screen.findByRole("heading", { name: "Вертикальна тяга верхнього блока" });

  await importProgram(user, programNamed("program-2", "Програма 2"));

  expect(await screen.findByRole("heading", { name: "Вертикальна тяга верхнього блока" })).toBeInTheDocument();
  expect(screen.getByText("Програма 1")).toBeInTheDocument();
  expect(screen.queryByText("Нова програма: Програма 2")).not.toBeInTheDocument();

  await finishOpenWorkout(user);

  expect(await screen.findByText("Нова програма: Програма 2")).toBeInTheDocument();
  expect(screen.getByText("Програма 2")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Тренування A" })).toBeInTheDocument();
  expect(screen.getByText("1 з 8")).toBeInTheDocument();
  const saved = await view.store.read();
  expect(saved.log).toHaveLength(1);
  expect(saved.log[0]).toMatchObject({ programId: "program-1", workoutId: "a1", lap: 1 });
  expect(saved.programs.map((program) => program.id)).toEqual(["program-1", "program-2"]);
  expect(saved.inProgress).toBeNull();
  view.unmount();

  renderGymApp({ store: view.store, fetch: useFakeFetchStub(), now: day("2026-12-16") });
  expect(await screen.findByText("Програма 2")).toBeInTheDocument();
  expect(screen.queryByText("Нова програма: Програма 2")).not.toBeInTheDocument();
});

it("leaves the skipped Workout next when a new Program arrived during it", async () => {
  vi.stubEnv("TZ", "Europe/Kyiv");
  try {
    const user = userEvent.setup();
    const store = createTestStore(phoneWithSample());
    const first = renderGymApp({ store, fetch: useFakeFetchStub(), now: day("2026-12-14") });
    await user.click(await screen.findByRole("button", { name: "Далі" }));
    await screen.findByRole("heading", { name: "Вертикальна тяга верхнього блока" });
    await importProgram(user, programNamed("program-2", "Програма 2"));
    expect(await screen.findByRole("heading", { name: "Вертикальна тяга верхнього блока" })).toBeInTheDocument();
    expect(screen.getByText("Програма 1")).toBeInTheDocument();
    first.unmount();

    const nextDay = renderGymApp({ store, fetch: useFakeFetchStub(), now: day("2026-12-16") });
    const question = await screen.findByRole("dialog", { name: "Незавершене Тренування" });
    await user.click(within(question).getByRole("button", { name: "Пропущено" }));

    expect(await screen.findByRole("heading", { name: "Тренування A" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Жим штанги лежачи" })).toBeInTheDocument();
    expect(screen.getByText("Програма 1")).toBeInTheDocument();
    expect(screen.getByText("1 з 8")).toBeInTheDocument();
    expect(screen.queryByText("Нова програма: Програма 2")).not.toBeInTheDocument();
    expect(screen.queryByText("Програма 2")).not.toBeInTheDocument();
    expect((await store.read()).log).toEqual([]);

    await finishOpenWorkout(user);

    expect(await screen.findByText("Нова програма: Програма 2")).toBeInTheDocument();
    expect(screen.getByText("Програма 2")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Тренування A" })).toBeInTheDocument();
    expect(screen.getByText("1 з 8")).toBeInTheDocument();
    const saved = await store.read();
    expect(saved.log).toHaveLength(1);
    expect(saved.log[0]).toMatchObject({ programId: "program-1", workoutId: "a1", lap: 1 });
    nextDay.unmount();
  } finally {
    vi.unstubAllEnvs();
  }
});

it("keeps the Workout in progress next when a hand-picked Workout is finished while a new Program waits", async () => {
  const user = userEvent.setup();
  const view = renderGymApp({ initial: phoneWithSample(), fetch: useFakeFetchStub(), now: day("2026-12-14") });
  await user.click(await screen.findByRole("button", { name: "Далі" }));
  await screen.findByRole("heading", { name: "Вертикальна тяга верхнього блока" });
  await importProgram(user, programNamed("program-2", "Програма 2"));
  expect(await screen.findByRole("heading", { name: "Вертикальна тяга верхнього блока" })).toBeInTheDocument();
  expect(screen.getByText("Програма 1")).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Інше тренування" }));
  const picker = await screen.findByRole("dialog", { name: "Інше тренування" });
  await user.click(within(picker).getByRole("button", { name: "2. Тренування B" }));
  expect(await screen.findByRole("heading", { name: "Тренування B" })).toBeInTheDocument();
  await finishOpenWorkout(user);

  expect(await screen.findByRole("heading", { name: "Тренування A" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Жим штанги лежачи" })).toBeInTheDocument();
  expect(screen.getByText("Програма 1")).toBeInTheDocument();
  expect(screen.getByText("1 з 8")).toBeInTheDocument();
  expect(screen.queryByText("Нова програма: Програма 2")).not.toBeInTheDocument();
  expect(screen.queryByText("Програма 2")).not.toBeInTheDocument();
  expect((await view.store.read()).log.map((record) => record.workoutId)).toEqual(["b1"]);

  await finishOpenWorkout(user);

  expect(await screen.findByText("Нова програма: Програма 2")).toBeInTheDocument();
  expect(screen.getByText("Програма 2")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Тренування A" })).toBeInTheDocument();
  expect(screen.getByText("1 з 8")).toBeInTheDocument();
  const saved = await view.store.read();
  expect(saved.log.map((record) => record.workoutId)).toEqual(["b1", "a1"]);
  expect(saved.log[0]).toMatchObject({ programId: "program-1", workoutId: "b1", lap: 1 });
  expect(saved.log[1]).toMatchObject({ programId: "program-1", workoutId: "a1", lap: 1 });
});

it("keeps a started lap's Workouts in the Log when a new Program comes next", async () => {
  const user = userEvent.setup();
  const initial = phoneWithSample(1);
  initial.progress.lap = 2;
  initial.log = [
    {
      version: 1,
      id: "lap-2-a1",
      date: "2026-12-10",
      programId: sampleProgram.id,
      workoutId: "a1",
      lap: 2,
      entries: [],
    },
  ];
  const view = renderGymApp({ initial, fetch: useFakeFetchStub(), now: day("2026-12-14") });
  expect(await screen.findByRole("heading", { name: "Тренування B" })).toBeInTheDocument();
  expect(screen.getByText("2 з 8")).toBeInTheDocument();

  await importProgram(user, programNamed("program-2", "Програма 2"));

  expect(await screen.findByText("Нова програма: Програма 2")).toBeInTheDocument();
  expect(screen.getByText("Програма 2")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Тренування A" })).toBeInTheDocument();
  expect(screen.getByText("1 з 8")).toBeInTheDocument();
  const saved = await view.store.read();
  expect(saved.log).toEqual([
    expect.objectContaining({ id: "lap-2-a1", programId: "program-1", workoutId: "a1", lap: 2 }),
  ]);
  expect(saved.programs.map((program) => program.id)).toEqual(["program-1", "program-2"]);
});

it("installs a waiting app version only on an online launch with no Workout in progress", async () => {
  const user = userEvent.setup();
  let installed = false;
  let online = true;
  const gate: { notify: ((install: () => Promise<void>) => Promise<void>) | null } = { notify: null };
  const updates: AppUpdates = {
    online: () => online,
    listen(handler) {
      gate.notify = handler;
    },
  };
  async function reportWaitingUpdate() {
    const notify = gate.notify;
    if (notify === null) throw new Error("update listener missing");
    await notify(async () => {
      installed = true;
    });
  }
  const idle = renderGymApp({
    initial: phoneWithSample(),
    fetch: useFakeFetchStub(),
    now: day("2026-12-14"),
    updates,
  });
  await screen.findByRole("heading", { name: "Тренування A" });
  await reportWaitingUpdate();
  expect(installed).toBe(true);

  installed = false;
  online = false;
  await reportWaitingUpdate();
  expect(installed).toBe(false);

  online = true;
  await user.click(screen.getByRole("button", { name: "Далі" }));
  await screen.findByRole("heading", { name: "Вертикальна тяга верхнього блока" });
  await reportWaitingUpdate();
  expect(installed).toBe(false);
  idle.unmount();

  installed = false;
  online = true;
  const store = createTestStore(phoneWithSample());
  const started = renderGymApp({ store, fetch: useFakeFetchStub(), now: day("2026-12-14") });
  await user.click(await screen.findByRole("button", { name: "Далі" }));
  await screen.findByRole("heading", { name: "Вертикальна тяга верхнього блока" });
  started.unmount();

  gate.notify = null;
  renderGymApp({ store, fetch: useFakeFetchStub(), now: day("2026-12-14"), updates });
  expect(await screen.findByRole("heading", { name: "Вертикальна тяга верхнього блока" })).toBeInTheDocument();
  await reportWaitingUpdate();
  expect(installed).toBe(false);
});
