import { sampleProgram, type Exercise, type LogDocument, type ProgramDocument } from "@gym/core";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { renderGymApp, useFakeFetchStub } from "./test/render-app.js";
import { emptyPhoneData, type PhoneData } from "./storage/types.js";
import type { AppFetch } from "./network/fetch.js";

const emptyHomeText = "Щоб почати, треба відкрити файл Програми в налаштуваннях («Відкрити файл»).";

function noon(year: number, month: number, day: number): () => Date {
  return () => new Date(year, month - 1, day, 12, 0, 0);
}

function phoneWithSample(): PhoneData {
  return {
    ...emptyPhoneData(),
    programs: [sampleProgram],
    exercises: sampleProgram.exercises,
    progress: {
      ...emptyPhoneData().progress,
      currentProgramId: sampleProgram.id,
      nextWorkoutIndex: 0,
      lap: 1,
    },
  };
}

function programNamed(id: string, name: string): ProgramDocument {
  const program = structuredClone(sampleProgram);
  program.id = id;
  program.name = name;
  return program;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

type Captured = {
  pathname: string;
  method: string;
  body: unknown;
  authorization: string | null;
};

function captureFetch(handle: (call: Captured) => Response | Promise<Response>): {
  fetch: AppFetch;
  calls: Captured[];
} {
  const calls: Captured[] = [];
  const fetch: AppFetch = async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const pathname = new URL(url, "http://phone.local").pathname;
    const method = init?.method ?? "GET";
    let body: unknown = null;
    if (typeof init?.body === "string" && init.body !== "") body = JSON.parse(init.body) as unknown;
    const authorization = new Headers(init?.headers).get("Authorization");
    const call = { pathname, method, body, authorization };
    calls.push(call);
    return handle(call);
  };
  return { fetch, calls };
}

function logRecord(id: string, programId: string, workoutId: string, exerciseId = "bench"): LogDocument {
  return {
    version: 1,
    id,
    date: "2026-12-01",
    programId,
    workoutId,
    lap: 1,
    entries: [
      {
        prescriptionId: `${workoutId}-bench`,
        exerciseId,
        skipped: false,
        sets: [
          {
            role: "working",
            prefilledWeight: 55,
            prefilledReps: 8,
            actualWeight: 55,
            actualReps: 8,
            skipped: false,
          },
        ],
      },
    ],
  };
}

function queued(id: string, date: string): PhoneData["outbox"][number] {
  return {
    id,
    kind: "log",
    exercises: [],
    body: { ...logRecord(id, sampleProgram.id, "a1"), date },
  };
}

function lateral(id: string, name: string, unchecked: boolean, mapsTo?: string): Exercise {
  const item: Exercise = {
    id,
    name,
    otherNames: [],
    equipment: "dumbbell",
    kind: "isolation",
    primaryMuscle: "lateral-deltoid",
    helperMuscles: [],
    muscleGroup: "delts",
    perSide: false,
    kneeBanned: false,
    repsOnly: false,
    unchecked,
  };
  if (mapsTo !== undefined) item.mapsTo = mapsTo;
  return item;
}

function oneWorkoutProgram(id: string, name: string, exercises: Exercise[]): ProgramDocument {
  return {
    version: 1,
    id,
    name,
    writtenOn: "2026-12-01",
    exercises,
    workouts: [
      {
        id: "w1",
        label: "A",
        prescriptions: [
          {
            id: "p1",
            exerciseId: "lat_raise",
            setGroups: [
              {
                count: 1,
                reps: { min: 12, max: 15 },
                weight: 5,
                role: "working",
                effort: { kind: "rir", min: 1, max: 2 },
              },
            ],
          },
        ],
      },
    ],
  };
}

it("sends a finished Workout and its unchecked Exercises on the next launch with internet", async () => {
  const user = userEvent.setup();
  const now = noon(2026, 12, 14);
  const initial = phoneWithSample();
  initial.deviceKey = "phone-secret";
  const offline = captureFetch(async () => {
    throw new TypeError("Failed to fetch");
  });
  const view = renderGymApp({ initial, fetch: offline.fetch, now });

  const bench = await screen.findByRole("region", { name: "Жим штанги лежачи" });
  await user.click(within(bench).getByRole("button", { name: "Дії для вправи" }));
  const menu = await screen.findByRole("dialog", { name: "Дії для вправи" });
  await user.type(within(menu).getByRole("textbox", { name: "Інша вправа" }), "Жим у тренажері");
  await user.click(within(menu).getByRole("button", { name: "Застосувати" }));
  await screen.findByRole("region", { name: "Жим у тренажері" });
  await user.click(screen.getByRole("button", { name: "Завершити" }));
  await user.click(within(await screen.findByRole("dialog", { name: "Підсумок тренування" })).getByRole("button", { name: "Зберегти" }));
  await screen.findByRole("heading", { name: "Тренування B" });

  expect(screen.queryByText(/Збережено в хмарі/)).not.toBeInTheDocument();
  const saved = await view.store.read();
  const created = saved.exercises.find((exercise) => exercise.name === "Жим у тренажері");
  expect(created).toMatchObject({ unchecked: true });
  expect(saved.outbox).toEqual([
    {
      id: saved.log[0]?.id,
      kind: "log",
      body: saved.log[0],
      exercises: [created],
      queuedOn: "2026-12-14",
    },
  ]);
  view.unmount();

  const online = captureFetch(async (call) => {
    if (call.method === "PUT") return new Response(null, { status: 204 });
    return json({ currentProgram: null, programs: [] });
  });
  renderGymApp({ store: view.store, fetch: online.fetch, now });
  expect(await screen.findByText("Збережено в хмарі: 14.12.2026, 12:00")).toBeInTheDocument();
  expect(screen.queryByText("Не збережено в хмарі понад 3 дні.")).not.toBeInTheDocument();
  expect(screen.queryByText("Ключ відхилено.")).not.toBeInTheDocument();

  const put = online.calls.find((call) => call.method === "PUT");
  expect(put?.pathname).toBe("/api/log/records");
  expect(put?.authorization).toBe("Bearer phone-secret");
  expect(put?.body).toEqual({ record: saved.log[0], exercises: [created] });
  expect((await view.store.read()).outbox).toEqual([]);
});

it("does not warn when a finished Workout has waited exactly 3 days", async () => {
  const initial = phoneWithSample();
  initial.deviceKey = "phone-secret";
  initial.outbox = [queued("waiting", "2026-12-11")];
  const offline = captureFetch(async () => {
    throw new TypeError("Failed to fetch");
  });
  renderGymApp({ initial, fetch: offline.fetch, now: noon(2026, 12, 14) });
  expect(await screen.findByRole("heading", { name: "Тренування A" })).toBeInTheDocument();
  expect(screen.queryByText("Не збережено в хмарі понад 3 дні.")).not.toBeInTheDocument();
});

it("warns when a finished Workout has waited more than 3 days and hides it once sending works", async () => {
  const initial = phoneWithSample();
  initial.deviceKey = "phone-secret";
  initial.outbox = [queued("old-workout", "2026-12-10")];
  const offline = captureFetch(async () => {
    throw new TypeError("Failed to fetch");
  });
  const first = renderGymApp({ initial, fetch: offline.fetch, now: noon(2026, 12, 14) });
  expect(await screen.findByText("Не збережено в хмарі понад 3 дні.")).toBeInTheDocument();
  expect(screen.queryByText("Ключ відхилено.")).not.toBeInTheDocument();
  expect(screen.queryByText(/Збережено в хмарі/)).not.toBeInTheDocument();
  first.unmount();

  const online = captureFetch(async (call) => {
    if (call.method === "PUT") return new Response(null, { status: 204 });
    return json({ currentProgram: null, programs: [] });
  });
  renderGymApp({ store: first.store, fetch: online.fetch, now: noon(2026, 12, 14) });
  expect(await screen.findByText("Збережено в хмарі: 14.12.2026, 12:00")).toBeInTheDocument();
  expect(screen.queryByText("Не збережено в хмарі понад 3 дні.")).not.toBeInTheDocument();
  const put = online.calls.find((call) => call.method === "PUT");
  expect(put?.body).toMatchObject({ record: { id: "old-workout" } });
});

it("warns at once when the backend rejects the key and hides the warning once sending works", async () => {
  const initial = phoneWithSample();
  initial.deviceKey = "phone-secret";
  const rejected = captureFetch(async () => new Response("Unauthorized", { status: 401 }));
  const first = renderGymApp({ initial, fetch: rejected.fetch, now: noon(2026, 12, 14) });
  expect(await screen.findByText("Ключ відхилено.")).toBeInTheDocument();
  expect(screen.queryByText("Не збережено в хмарі понад 3 дні.")).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Тренування A" })).toBeInTheDocument();
  first.unmount();

  const accepted = captureFetch(async () => json({ currentProgram: null, programs: [] }));
  renderGymApp({ store: first.store, fetch: accepted.fetch, now: noon(2026, 12, 14) });
  expect(await screen.findByRole("heading", { name: "Тренування A" })).toBeInTheDocument();
  expect(screen.queryByText("Ключ відхилено.")).not.toBeInTheDocument();
});

it("ignores a Program that fails the format check", async () => {
  const initial = phoneWithSample();
  initial.deviceKey = "phone-secret";
  const remote = captureFetch(async () => json({ currentProgram: { version: 1, id: "bad" }, programs: [] }));
  const view = renderGymApp({ initial, fetch: remote.fetch, now: noon(2026, 12, 14) });
  expect(await screen.findByText("Програма 1")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Тренування A" })).toBeInTheDocument();
  expect(screen.queryByText(/Нова програма/)).not.toBeInTheDocument();
  expect((await view.store.read()).progress.currentProgramId).toBe("program-1");
});

it("takes a mapped unchecked Exercise into the last time and the targets without rewriting the Log", async () => {
  const user = userEvent.setup();
  const known = lateral("lat_raise", "Махи гантелей в сторони", false);
  const typed = lateral("typed", "Махи як вийшло", true);
  const local = oneWorkoutProgram("program-1", "Програма 1", [known, typed]);
  const incoming = oneWorkoutProgram("program-2", "Програма 2", [
    known,
    lateral("typed", "Махи як вийшло", true, "lat_raise"),
  ]);
  const initial: PhoneData = {
    ...emptyPhoneData(),
    deviceKey: "phone-secret",
    programs: [local],
    exercises: [known, typed],
    log: [
      {
        version: 1,
        id: "mapped-log",
        date: "2026-12-01",
        programId: "program-1",
        workoutId: "w1",
        lap: 1,
        entries: [
          {
            prescriptionId: "p1",
            exerciseId: "typed",
            skipped: false,
            sets: [
              {
                role: "working",
                prefilledWeight: 5,
                prefilledReps: 12,
                actualWeight: 5,
                actualReps: 12,
                skipped: false,
              },
            ],
          },
        ],
      },
    ],
    progress: {
      ...emptyPhoneData().progress,
      currentProgramId: "program-1",
      nextWorkoutIndex: 0,
      lap: 1,
    },
  };
  const remote = captureFetch(async () => json({ currentProgram: incoming, programs: [incoming] }));
  const view = renderGymApp({ initial, fetch: remote.fetch, now: noon(2026, 12, 14) });

  expect(await screen.findByText("Нова програма: Програма 2")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Махи гантелей в сторони" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "5 кг" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "13" })).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Минулого разу" }));
  expect(screen.getByText("5 × 12")).toBeInTheDocument();

  const saved = await view.store.read();
  expect(saved.log[0]?.entries[0]?.exerciseId).toBe("typed");
  expect(saved.exercises.find((exercise) => exercise.id === "typed")?.mapsTo).toBe("lat_raise");
});

it("holds a Program fetched during a Workout until that Workout is finished", async () => {
  const user = userEvent.setup();
  const now = noon(2026, 12, 14);
  const initial = phoneWithSample();
  initial.deviceKey = "phone-secret";
  const offline = captureFetch(async () => {
    throw new TypeError("Failed to fetch");
  });
  const first = renderGymApp({ initial, fetch: offline.fetch, now });
  await user.click(await screen.findByRole("button", { name: "Далі" }));
  expect(await screen.findByRole("heading", { name: "Вертикальна тяга верхнього блока" })).toBeInTheDocument();
  first.unmount();

  const incoming = programNamed("program-2", "Програма 2");
  const online = captureFetch(async (call) => {
    if (call.method === "PUT") return new Response(null, { status: 204 });
    return json({ currentProgram: incoming, programs: [incoming] });
  });
  const view = renderGymApp({ store: first.store, fetch: online.fetch, now });
  expect(await screen.findByRole("heading", { name: "Вертикальна тяга верхнього блока" })).toBeInTheDocument();
  expect(screen.getByText("Програма 1")).toBeInTheDocument();
  expect(screen.queryByText("Нова програма: Програма 2")).not.toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Завершити" }));
  await user.click(within(await screen.findByRole("dialog", { name: "Підсумок тренування" })).getByRole("button", { name: "Зберегти" }));
  expect(await screen.findByText("Нова програма: Програма 2")).toBeInTheDocument();
  expect(screen.getByText("1 з 8")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Тренування A" })).toBeInTheDocument();
  const saved = await view.store.read();
  expect(saved.log[0]).toMatchObject({ programId: "program-1", workoutId: "a1", lap: 1 });
});

it("restores an empty app once the key is entered and continues from the next undone Workout", async () => {
  const user = userEvent.setup();
  const older = programNamed("program-old", "Стара");
  const current = sampleProgram;
  const records = [logRecord("old-log", older.id, "a1"), logRecord("current-log", current.id, "a1")];
  const remote = captureFetch(async (call) => {
    if (call.pathname === "/api/log") return json({ records, exercises: current.exercises });
    if (call.pathname === "/api/restore") return json({ currentProgram: current, programs: [older, current] });
    return new Response("Not Found", { status: 404 });
  });
  const view = renderGymApp({ fetch: remote.fetch, now: noon(2026, 12, 14) });
  expect(await screen.findByText(emptyHomeText)).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Налаштування" }));
  await user.type(screen.getByRole("textbox", { name: "Ключ" }), "phone-secret");
  await user.click(screen.getByRole("button", { name: "Назад" }));

  expect(
    await screen.findByText("Відновлено: 2 Тренування, наступне: Тренування B програми Програма 1"),
  ).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Тренування B" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Тяга штанги в нахилі" })).toBeInTheDocument();
  expect(screen.getByText("2 з 8")).toBeInTheDocument();

  const saved = await view.store.read();
  expect(saved.deviceKey).toBe("phone-secret");
  expect(saved.log.map((record) => record.id)).toEqual(["old-log", "current-log"]);
  expect(saved.programs.map((program) => program.id).sort()).toEqual(["program-1", "program-old"]);
  expect(remote.calls.every((call) => call.authorization === "Bearer phone-secret")).toBe(true);
  expect(remote.calls.map((call) => call.pathname).sort()).toEqual(["/api/log", "/api/restore"]);
});

it("counts a mapped unchecked Exercise after restore when an older catalogue arrives later", async () => {
  const user = userEvent.setup();
  const known = lateral("lat_raise", "Махи гантелей в сторони", false);
  const typed = lateral("typed", "Махи як вийшло", true);
  const mapped = lateral("typed", "Махи як вийшло", true, "lat_raise");
  const current = oneWorkoutProgram("program-now", "Поточна", [known, mapped]);
  const older = oneWorkoutProgram("program-old", "Стара", [known, typed]);
  const record = logRecord("mapped-log", older.id, "w1", "typed");
  const entry = record.entries[0]!;
  entry.prescriptionId = "p1";
  const set = entry.sets[0]!;
  set.prefilledWeight = 5;
  set.prefilledReps = 12;
  set.actualWeight = 5;
  set.actualReps = 12;
  const remote = captureFetch(async (call) => {
    if (call.pathname === "/api/log") return json({ records: [record], exercises: [known, typed] });
    if (call.pathname === "/api/restore") return json({ currentProgram: current, programs: [current, older] });
    return new Response("Not Found", { status: 404 });
  });
  const view = renderGymApp({ fetch: remote.fetch, now: noon(2026, 12, 14) });

  await user.click(await screen.findByRole("button", { name: "Налаштування" }));
  await user.type(screen.getByRole("textbox", { name: "Ключ" }), "phone-secret");
  await user.click(screen.getByRole("button", { name: "Назад" }));

  expect(await screen.findByRole("heading", { name: "Махи гантелей в сторони" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "5 кг" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "13" })).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Минулого разу" }));
  expect(screen.getByText("5 × 12")).toBeInTheDocument();

  const saved = await view.store.read();
  expect(saved.log[0]?.entries[0]?.exerciseId).toBe("typed");
});

it("fetches the current Program when the outbox send is rejected", async () => {
  const initial = phoneWithSample();
  initial.deviceKey = "phone-secret";
  initial.outbox = [queued("blocked", "2026-12-14")];
  const incoming = programNamed("program-2", "Програма 2");
  const remote = captureFetch(async (call) => {
    if (call.method === "PUT") return new Response("Forbidden", { status: 403 });
    return json({ currentProgram: incoming, programs: [incoming] });
  });
  renderGymApp({ initial, fetch: remote.fetch, now: noon(2026, 12, 14) });
  expect(await screen.findByText("Нова програма: Програма 2")).toBeInTheDocument();
  expect(screen.getByText("Ключ відхилено.")).toBeInTheDocument();
});

it("fetches the current Program when the outbox send stops on a failed Workout", async () => {
  const initial = phoneWithSample();
  initial.deviceKey = "phone-secret";
  initial.outbox = [queued("blocked", "2026-12-14")];
  const incoming = programNamed("program-2", "Програма 2");
  const remote = captureFetch(async (call) => {
    if (call.method === "PUT") return new Response("unavailable", { status: 500 });
    return json({ currentProgram: incoming, programs: [incoming] });
  });
  renderGymApp({ initial, fetch: remote.fetch, now: noon(2026, 12, 14) });
  expect(await screen.findByText("Нова програма: Програма 2")).toBeInTheDocument();
  expect(screen.queryByText("Ключ відхилено.")).not.toBeInTheDocument();
});

it("sends an edited past Workout on the next launch and the next target changes", async () => {
  const program = oneWorkoutProgram("program-1", "Програма 1", [
    lateral("lat_raise", "Махи гантелей в сторони", false),
  ]);
  const past = logRecord("past", program.id, "w1", "lat_raise");
  const entry = past.entries[0]!;
  entry.prescriptionId = "p1";
  const set = entry.sets[0]!;
  set.prefilledWeight = 5;
  set.prefilledReps = 12;
  set.actualWeight = 5;
  set.actualReps = 12;
  const initial: PhoneData = {
    ...emptyPhoneData(),
    deviceKey: "phone-secret",
    programs: [program],
    exercises: program.exercises,
    log: [past],
    progress: {
      ...emptyPhoneData().progress,
      currentProgramId: program.id,
      nextWorkoutIndex: 0,
      lap: 1,
    },
  };
  const offline = captureFetch(async () => {
    throw new TypeError("Failed to fetch");
  });
  const first = renderGymApp({ initial, fetch: offline.fetch, now: noon(2026, 12, 14) });
  expect(await screen.findByRole("button", { name: "5 кг" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "13" })).toBeInTheDocument();

  const edited = structuredClone(past);
  const editedSet = edited.entries[0]!.sets[0]!;
  editedSet.actualReps = 15;
  await first.store.replaceLog(edited);
  first.unmount();

  const online = captureFetch(async (call) => {
    if (call.method === "PUT") return new Response(null, { status: 204 });
    return json({ currentProgram: null, programs: [] });
  });
  renderGymApp({ store: first.store, fetch: online.fetch, now: noon(2026, 12, 14) });
  expect(await screen.findByRole("button", { name: "6 кг" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "12" })).toBeInTheDocument();
  const put = online.calls.find((call) => call.method === "PUT");
  expect(put?.pathname).toBe("/api/log/records");
  expect(put?.authorization).toBe("Bearer phone-secret");
  expect(put?.body).toEqual({ record: edited, exercises: [] });
});

it("sends an edited past Workout while online and the next target changes", async () => {
  const program = oneWorkoutProgram("program-1", "Програма 1", [
    lateral("lat_raise", "Махи гантелей в сторони", false),
  ]);
  const past = logRecord("past", program.id, "w1", "lat_raise");
  const entry = past.entries[0]!;
  entry.prescriptionId = "p1";
  const set = entry.sets[0]!;
  set.prefilledWeight = 5;
  set.prefilledReps = 12;
  set.actualWeight = 5;
  set.actualReps = 12;
  const initial: PhoneData = {
    ...emptyPhoneData(),
    deviceKey: "phone-secret",
    programs: [program],
    exercises: program.exercises,
    log: [past],
    progress: {
      ...emptyPhoneData().progress,
      currentProgramId: program.id,
      nextWorkoutIndex: 0,
      lap: 1,
    },
  };
  const online = captureFetch(async (call) => {
    if (call.method === "PUT") return new Response(null, { status: 204 });
    return json({ currentProgram: null, programs: [] });
  });
  const view = renderGymApp({ initial, fetch: online.fetch, now: noon(2026, 12, 14) });
  expect(await screen.findByRole("button", { name: "5 кг" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "13" })).toBeInTheDocument();
  expect(screen.queryByText(/Збережено в хмарі/)).not.toBeInTheDocument();

  const edited = structuredClone(past);
  const editedSet = edited.entries[0]!.sets[0]!;
  editedSet.actualReps = 15;
  await view.store.replaceLog(edited);

  expect(await screen.findByText("Збережено в хмарі: 14.12.2026, 12:00")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "6 кг" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "12" })).toBeInTheDocument();
  const puts = online.calls.filter((call) => call.method === "PUT");
  expect(puts).toHaveLength(1);
  expect(puts[0]?.pathname).toBe("/api/log/records");
  expect(puts[0]?.authorization).toBe("Bearer phone-secret");
  expect(puts[0]?.body).toEqual({ record: edited, exercises: [] });
  expect((await view.store.read()).outbox).toEqual([]);
});

it("does not warn at once when an offline edit of an older Workout joins the outbox", async () => {
  const user = userEvent.setup();
  const program = oneWorkoutProgram("program-1", "Програма 1", [
    lateral("lat_raise", "Махи гантелей в сторони", false),
  ]);
  const past = logRecord("past", program.id, "w1", "lat_raise");
  const entry = past.entries[0]!;
  entry.prescriptionId = "p1";
  const set = entry.sets[0]!;
  set.prefilledWeight = 5;
  set.prefilledReps = 12;
  set.actualWeight = 5;
  set.actualReps = 12;
  const initial: PhoneData = {
    ...emptyPhoneData(),
    deviceKey: "phone-secret",
    programs: [program],
    exercises: program.exercises,
    log: [past],
    progress: {
      ...emptyPhoneData().progress,
      currentProgramId: program.id,
      nextWorkoutIndex: 0,
      lap: 1,
    },
  };
  const offline = captureFetch(async () => {
    throw new TypeError("Failed to fetch");
  });
  const view = renderGymApp({ initial, fetch: offline.fetch, now: noon(2026, 12, 14) });

  expect(await screen.findByRole("button", { name: "5 кг" })).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Минулі Тренування" }));
  await user.click(await screen.findByRole("button", { name: "01.12.2026 Тренування A" }));
  expect(await screen.findByRole("button", { name: "12" })).toBeInTheDocument();

  const reps = screen.getByRole("button", { name: "12" });
  reps.focus();
  await user.keyboard("{Shift>}{Enter}{/Shift}");
  const pad = await screen.findByRole("dialog", { name: "Повтори" });
  const input = within(pad).getByRole("textbox", { name: "Повтори" });
  await user.clear(input);
  await user.type(input, "15");
  await user.click(within(pad).getByRole("button", { name: "Застосувати" }));
  expect(await screen.findByRole("button", { name: "15" })).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Завершити" }));
  await user.click(within(await screen.findByRole("dialog", { name: "Підсумок тренування" })).getByRole("button", { name: "Зберегти" }));

  expect(await screen.findByRole("button", { name: "6 кг" })).toBeInTheDocument();
  expect(screen.queryByText("Не збережено в хмарі понад 3 дні.")).not.toBeInTheDocument();

  const saved = await view.store.read();
  expect(saved.outbox).toHaveLength(1);
  expect(saved.outbox[0]?.body.date).toBe("2026-12-01");
  expect(saved.outbox[0]?.body.entries[0]?.sets[0]).toMatchObject({ actualReps: 15 });

  view.unmount();
  renderGymApp({ store: view.store, fetch: offline.fetch, now: noon(2026, 12, 18) });
  expect(await screen.findByText("Не збережено в хмарі понад 3 дні.")).toBeInTheDocument();
});

it("editing a past Workout re-sends its record and changes the next target", async () => {
  const user = userEvent.setup();
  const program = oneWorkoutProgram("program-1", "Програма 1", [
    lateral("lat_raise", "Махи гантелей в сторони", false),
  ]);
  const past = logRecord("past", program.id, "w1", "lat_raise");
  const entry = past.entries[0]!;
  entry.prescriptionId = "p1";
  const set = entry.sets[0]!;
  set.prefilledWeight = 5;
  set.prefilledReps = 12;
  set.actualWeight = 5;
  set.actualReps = 12;
  const initial: PhoneData = {
    ...emptyPhoneData(),
    deviceKey: "phone-secret",
    programs: [program],
    exercises: program.exercises,
    log: [past],
    progress: {
      ...emptyPhoneData().progress,
      currentProgramId: program.id,
      nextWorkoutIndex: 0,
      lap: 1,
    },
  };
  const online = captureFetch(async (call) => {
    if (call.method === "PUT") return new Response(null, { status: 204 });
    return json({ currentProgram: null, programs: [] });
  });
  const view = renderGymApp({ initial, fetch: online.fetch, now: noon(2026, 12, 14) });

  expect(await screen.findByRole("button", { name: "5 кг" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "13" })).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Минулі Тренування" }));
  const listed = await screen.findByRole("button", { name: "01.12.2026 Тренування A" });
  await user.click(listed);

  expect(await screen.findByRole("button", { name: "12" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "5 кг" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "13" })).not.toBeInTheDocument();

  const reps = screen.getByRole("button", { name: "12" });
  reps.focus();
  await user.keyboard("{Shift>}{Enter}{/Shift}");
  const pad = await screen.findByRole("dialog", { name: "Повтори" });
  const input = within(pad).getByRole("textbox", { name: "Повтори" });
  await user.clear(input);
  await user.type(input, "15");
  await user.click(within(pad).getByRole("button", { name: "Застосувати" }));
  expect(await screen.findByRole("button", { name: "15" })).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Завершити" }));
  await user.click(within(await screen.findByRole("dialog", { name: "Підсумок тренування" })).getByRole("button", { name: "Зберегти" }));

  expect(await screen.findByRole("button", { name: "6 кг" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "12" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "13" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "15" })).not.toBeInTheDocument();

  const edited = structuredClone(past);
  const editedSet = edited.entries[0]!.sets[0]!;
  editedSet.actualReps = 15;
  const puts = online.calls.filter((call) => call.method === "PUT");
  expect(puts).toHaveLength(1);
  expect(puts[0]?.pathname).toBe("/api/log/records");
  expect(puts[0]?.authorization).toBe("Bearer phone-secret");
  expect(puts[0]?.body).toEqual({ record: edited, exercises: [] });

  const saved = await view.store.read();
  expect(saved.log).toEqual([edited]);
  expect(saved.outbox).toEqual([]);
  expect(saved.progress).toMatchObject({ nextWorkoutIndex: 0, lap: 1 });
  expect(saved.inProgress).toBeNull();
});

it("shares the Log, Exercises and Programs as one file", async () => {
  const user = userEvent.setup();
  const initial = phoneWithSample();
  initial.deviceKey = "secret-key-not-in-file";
  initial.log = [logRecord("kept", sampleProgram.id, "a1")];
  const share = vi.fn(async (_data?: ShareData) => undefined);
  const canShare = vi.fn((data?: ShareData) => data?.files?.every((file) => file.type === "text/plain") ?? false);
  const previousShare = Object.getOwnPropertyDescriptor(navigator, "share");
  const previousCanShare = Object.getOwnPropertyDescriptor(navigator, "canShare");
  Object.defineProperty(navigator, "share", { configurable: true, writable: true, value: share });
  Object.defineProperty(navigator, "canShare", { configurable: true, writable: true, value: canShare });
  try {
    renderGymApp({ initial, fetch: useFakeFetchStub(), now: noon(2026, 12, 14) });
    await user.click(await screen.findByRole("button", { name: "Налаштування" }));
    await user.click(screen.getByRole("button", { name: "Зберегти файл" }));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    const files = share.mock.calls[0]?.[0]?.files ?? [];
    expect(files).toHaveLength(1);
    expect(files[0]?.name).toBe("zhurnal.json");
    expect(files[0]?.type).toBe("text/plain");
    const parsed = JSON.parse(await files[0]!.text()) as {
      log: { id: string }[];
      exercises: { id: string }[];
      programs: { id: string }[];
    };
    expect(parsed.log.map((record) => record.id)).toEqual(["kept"]);
    expect(parsed.exercises.map((exercise) => exercise.id)).toContain("bench");
    expect(parsed.programs.map((program) => program.id)).toEqual([sampleProgram.id]);
    expect(JSON.stringify(parsed)).not.toContain("secret-key-not-in-file");
    expect(document.querySelector("a[download]")).not.toBeInTheDocument();
  } finally {
    if (previousShare === undefined) Reflect.deleteProperty(navigator, "share");
    else Object.defineProperty(navigator, "share", previousShare);
    if (previousCanShare === undefined) Reflect.deleteProperty(navigator, "canShare");
    else Object.defineProperty(navigator, "canShare", previousCanShare);
  }
});

it("shows the cloud line and both warnings while asking about an unfinished Workout", async () => {
  const initial = phoneWithSample();
  const now = noon(2026, 12, 14);
  initial.cloudSavedAt = now().toISOString();
  initial.keyRejected = true;
  initial.outbox = [queued("old-workout", "2026-12-10")];
  initial.inProgress = {
    programId: sampleProgram.id,
    workoutId: "a1",
    openUnitId: "a1-bench",
    startedOn: "2026-12-10",
    entries: [],
  };
  renderGymApp({ initial, fetch: useFakeFetchStub(), now });
  const question = await screen.findByRole("dialog", { name: "Незавершене Тренування" });
  expect(within(question).getByText("Збережено в хмарі: 14.12.2026, 12:00")).toBeInTheDocument();
  expect(within(question).getByText("Не збережено в хмарі понад 3 дні.")).toBeInTheDocument();
  expect(within(question).getByText("Ключ відхилено.")).toBeInTheDocument();
});

it("shows the cloud line and both warnings when the Program has no such Workout", async () => {
  const initial = phoneWithSample();
  const now = noon(2026, 12, 14);
  initial.cloudSavedAt = now().toISOString();
  initial.keyRejected = true;
  initial.outbox = [queued("old-workout", "2026-12-10")];
  initial.progress.nextWorkoutIndex = initial.programs[0]!.workouts.length;
  renderGymApp({ initial, fetch: useFakeFetchStub(), now });
  expect(await screen.findByText("У цій Програмі немає такого Тренування.")).toBeInTheDocument();
  expect(screen.getByText("Збережено в хмарі: 14.12.2026, 12:00")).toBeInTheDocument();
  expect(screen.getByText("Не збережено в хмарі понад 3 дні.")).toBeInTheDocument();
  expect(screen.getByText("Ключ відхилено.")).toBeInTheDocument();
});
