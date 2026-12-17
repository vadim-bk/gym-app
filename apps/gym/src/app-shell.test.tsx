import { sampleProgram } from "@gym/core";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { renderGymApp, useFakeFetchStub } from "./test/render-app.js";

const emptyHomeText =
  "Щоб почати, треба відкрити файл Програми в налаштуваннях («Відкрити файл»).";

async function importSampleProgram() {
  const user = userEvent.setup();
  const fetch = useFakeFetchStub();
  renderGymApp({ fetch });

  await waitFor(() => {
    expect(screen.getByText(emptyHomeText)).toBeInTheDocument();
  });

  await user.click(screen.getByRole("button", { name: "Налаштування" }));
  await user.click(screen.getByRole("button", { name: "Відкрити файл" }));

  const file = new File([JSON.stringify(sampleProgram)], "program.json", {
    type: "application/json",
  });
  const input = document.querySelector('input[type="file"]');
  expect(input).toBeInstanceOf(HTMLInputElement);
  await user.upload(input as HTMLInputElement, file);

  await waitFor(() => {
    expect(screen.getByText("Жим штанги лежачи")).toBeInTheDocument();
  });
}

it("imports the sample Program and shows Workout A exercises", async () => {
  await importSampleProgram();
  expect(screen.getByRole("heading", { name: "Тренування A" })).toBeInTheDocument();
  expect(screen.getByText("Вертикальна тяга верхнього блока")).toBeInTheDocument();
  expect(screen.getByText("Жим ногами")).toBeInTheDocument();
  expect(screen.getByText("Махи гантелей в сторони стоячи")).toBeInTheDocument();
  expect(screen.getAllByRole("cell", { name: "55 кг" })).toHaveLength(3);
});

it("shows a Ukrainian error for a bad Program file and keeps the empty home state", async () => {
  const user = userEvent.setup();
  renderGymApp({ fetch: useFakeFetchStub() });

  await waitFor(() => {
    expect(screen.getByRole("button", { name: "Налаштування" })).toBeInTheDocument();
  });

  await user.click(screen.getByRole("button", { name: "Налаштування" }));
  await user.click(screen.getByRole("button", { name: "Відкрити файл" }));

  const file = new File(["not json"], "bad.json", { type: "application/json" });
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  await user.upload(input, file);

  expect((await screen.findByRole("alert")).textContent).toBe(
    "Не вдалося прочитати файл. Очікується файл Програми у форматі JSON.",
  );

  await user.click(screen.getByRole("button", { name: "Назад" }));
  expect(await screen.findByText(emptyHomeText)).toBeInTheDocument();
});

it("rejects another format version and keeps the empty home state", async () => {
  const user = userEvent.setup();
  renderGymApp({ fetch: useFakeFetchStub() });

  await waitFor(() => {
    expect(screen.getByRole("button", { name: "Налаштування" })).toBeInTheDocument();
  });

  await user.click(screen.getByRole("button", { name: "Налаштування" }));
  await user.click(screen.getByRole("button", { name: "Відкрити файл" }));

  const badProgram = { ...sampleProgram, version: 99 };
  const file = new File([JSON.stringify(badProgram)], "program.json", {
    type: "application/json",
  });
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  await user.upload(input, file);

  expect((await screen.findByRole("alert")).textContent).toBe(
    "Непідтримувана версія файлу. Версія файлу не збігається з версією застосунку.",
  );

  await user.click(screen.getByRole("button", { name: "Назад" }));
  expect(await screen.findByText(emptyHomeText)).toBeInTheDocument();
});

it("shows a Ukrainian error when the Program file fails the format check and keeps the empty home state", async () => {
  const user = userEvent.setup();
  renderGymApp({ fetch: useFakeFetchStub() });

  await waitFor(() => {
    expect(screen.getByRole("button", { name: "Налаштування" })).toBeInTheDocument();
  });

  await user.click(screen.getByRole("button", { name: "Налаштування" }));
  await user.click(screen.getByRole("button", { name: "Відкрити файл" }));

  const file = new File([JSON.stringify({ version: 1 })], "program.json", {
    type: "application/json",
  });
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  await user.upload(input, file);

  expect((await screen.findByRole("alert")).textContent).toBe("Некоректний файл Програми.");

  await user.click(screen.getByRole("button", { name: "Назад" }));
  expect(await screen.findByText(emptyHomeText)).toBeInTheDocument();
});