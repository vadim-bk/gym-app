import { sampleProgram, type Exercise, type ProgramDocument } from "@gym/core";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { renderGymApp, useFakeFetchStub } from "./test/render-app.js";
import { emptyPhoneData, type PhoneData } from "./storage/types.js";

const now = () => new Date("2026-12-14T08:00:00.000Z");

const benchHint =
  "Лопатки зведені й притиснуті до лавки, ноги впираються в підлогу. Гриф опускай до низу грудей, лікті приблизно під 45°.";

function phoneWithProgram(program: ProgramDocument, nextWorkoutIndex = 0): PhoneData {
  return {
    ...emptyPhoneData(),
    programs: [program],
    exercises: program.exercises,
    progress: {
      ...emptyPhoneData().progress,
      currentProgramId: program.id,
      nextWorkoutIndex,
      lap: 1,
    },
  };
}

function openApp(initial: PhoneData) {
  return renderGymApp({ initial, fetch: useFakeFetchStub(), now });
}

function programWithBenchPicture(pictureId: string): ProgramDocument {
  const program = structuredClone(sampleProgram);
  const bench = program.exercises.find((exercise) => exercise.id === "bench");
  if (bench === undefined) throw new Error("sample bench is missing");
  const schematic: Exercise["schematic"] = { pictureId };
  bench.schematic = schematic;
  return program;
}

it("opens an exact drawing beside the hint, with no credit on the card", async () => {
  const user = userEvent.setup();
  openApp(phoneWithProgram(sampleProgram));

  await user.click(await screen.findByRole("button", { name: /^i$/ }));

  const card = await screen.findByRole("dialog", { name: "Жим штанги лежачи" });
  expect(within(card).getByText(benchHint)).toBeInTheDocument();
  expect(within(card).getByRole("img", { name: "Початок" })).toHaveAttribute(
    "src",
    "/schematics/everkinetic/0042-relaxation.svg",
  );
  expect(within(card).getByRole("img", { name: "Кінець" })).toHaveAttribute(
    "src",
    "/schematics/everkinetic/0042-tension.svg",
  );
  expect(within(card).queryByText(/На малюнку/)).not.toBeInTheDocument();
  expect(within(card).queryByText(/Everkinetic/)).not.toBeInTheDocument();
  expect(within(card).queryByText(/CC BY-SA/)).not.toBeInTheDocument();

  await user.click(within(card).getByRole("button", { name: "Закрити" }));
  expect(screen.queryByRole("dialog", { name: "Жим штанги лежачи" })).not.toBeInTheDocument();
});

it("opens a close drawing with its caption and no credit on the card", async () => {
  const user = userEvent.setup();
  const program = structuredClone(sampleProgram);
  const first = program.workouts[0]?.prescriptions[0];
  if (first === undefined) throw new Error("sample workout is missing its first exercise");
  first.exerciseId = "lever_pulldown";
  openApp(phoneWithProgram(program));

  await user.click(await screen.findByRole("button", { name: /^i$/ }));

  const card = await screen.findByRole("dialog", { name: "Ричажна тяга вертикальна" });
  expect(
    within(card).getByText("Груди до упору, тягни ліктями вниз. Угорі повністю випрямляй руки."),
  ).toBeInTheDocument();
  expect(within(card).getByText("На малюнку блочна тяга, не ричажна.")).toBeInTheDocument();
  expect(within(card).getByRole("img", { name: "Початок" })).toHaveAttribute(
    "src",
    "/schematics/web/wide-grip-lat-pull-down-2.png",
  );
  expect(within(card).getByRole("img", { name: "Кінець" })).toHaveAttribute(
    "src",
    "/schematics/web/wide-grip-lat-pull-down-1.png",
  );
  expect(within(card).queryByText(/Everkinetic/)).not.toBeInTheDocument();
  expect(within(card).queryByText(/CC BY-SA/)).not.toBeInTheDocument();
});

it("opens only the hint when the exercise has no drawing", async () => {
  const user = userEvent.setup();
  openApp(phoneWithProgram(sampleProgram, 1));

  await user.click(await screen.findByRole("button", { name: /^i$/ }));

  const card = await screen.findByRole("dialog", { name: "Тяга штанги в нахилі" });
  expect(within(card).getByText("Спина рівна, нахил близько 45°. Тягни гриф до низу живота.")).toBeInTheDocument();
  expect(within(card).queryByRole("img")).not.toBeInTheDocument();
  expect(within(card).queryByText(/На малюнку/)).not.toBeInTheDocument();
  expect(within(card).queryByText(/Everkinetic/)).not.toBeInTheDocument();
});

it("uses the Everkinetic drawing wger holds for the barbell row", async () => {
  const user = userEvent.setup();
  openApp(phoneWithProgram(programWithBenchPicture("0298")));

  await user.click(await screen.findByRole("button", { name: /^i$/ }));

  const card = await screen.findByRole("dialog", { name: "Жим штанги лежачи" });
  expect(within(card).getByRole("img", { name: "Початок" })).toHaveAttribute(
    "src",
    "/schematics/wger/Barbell-rear-delt-row-1.png",
  );
  expect(within(card).getByRole("img", { name: "Кінець" })).toHaveAttribute(
    "src",
    "/schematics/wger/Barbell-rear-delt-row-2.png",
  );
});

const drawingsMadeForTheApp = [
  ["one-arm-dumbbell-row", "/schematics/app/one-arm-dumbbell-row.png", "Тяга однієї гантелі під нахилом"],
  ["chest-supported-row", "/schematics/app/chest-supported-row.png", "Тяга гантелей на похилій лаві"],
  ["single-leg-rdl", "/schematics/app/single-leg-rdl.png", "Румунська тяга на одній нозі"],
  [
    "one-arm-cable-lateral",
    "/schematics/app/one-arm-cable-lateral.png",
    "Відведення однією рукою в кросовері на середню дельту",
  ],
  ["side-lying-lateral", "/schematics/app/side-lying-lateral.png", "Відведення однією рукою лежачи"],
  ["reverse-pec-deck", "/schematics/app/reverse-pec-deck.png", "Зворотній метелик"],
  [
    "overhead-cable-rope",
    "/schematics/app/overhead-cable-rope.png",
    "Розгинання рук з канатом з-за голови",
  ],
] as const;

it.each(drawingsMadeForTheApp)(
  "shows the drawing made for %s on the hint card, start and end in one picture",
  async (pictureId, src) => {
    const user = userEvent.setup();
    openApp(phoneWithProgram(programWithBenchPicture(pictureId)));

    await user.click(await screen.findByRole("button", { name: /^i$/ }));

    const card = await screen.findByRole("dialog", { name: "Жим штанги лежачи" });
    expect(within(card).getByRole("img", { name: "Початок і кінець" })).toHaveAttribute("src", src);
    expect(within(card).queryByRole("img", { name: "Початок" })).not.toBeInTheDocument();
    expect(within(card).queryByRole("img", { name: "Кінець" })).not.toBeInTheDocument();
  },
);

it("shows the pec deck from the Everkinetic web drawing", async () => {
  const user = userEvent.setup();
  openApp(phoneWithProgram(programWithBenchPicture("0047")));
  await user.click(await screen.findByRole("button", { name: /^i$/ }));
  const card = await screen.findByRole("dialog", { name: "Жим штанги лежачи" });
  expect(within(card).getByRole("img", { name: "Початок" })).toHaveAttribute(
    "src",
    "/schematics/web/butterfly-machine-1.png",
  );
  expect(within(card).getByRole("img", { name: "Кінець" })).toHaveAttribute(
    "src",
    "/schematics/web/butterfly-machine-2.png",
  );
});

it("shows the seated dumbbell press from the Everkinetic web drawing", async () => {
  const user = userEvent.setup();
  openApp(phoneWithProgram(programWithBenchPicture("0012")));
  await user.click(await screen.findByRole("button", { name: /^i$/ }));
  const card = await screen.findByRole("dialog", { name: "Жим штанги лежачи" });
  expect(within(card).getByRole("img", { name: "Початок" })).toHaveAttribute(
    "src",
    "/schematics/web/dumbbell-shoulder-press-1.png",
  );
  expect(within(card).getByRole("img", { name: "Кінець" })).toHaveAttribute(
    "src",
    "/schematics/web/dumbbell-shoulder-press-2.png",
  );
});

it("shows the one-arm overhead extension from the Everkinetic web drawing", async () => {
  const user = userEvent.setup();
  openApp(phoneWithProgram(programWithBenchPicture("0200")));
  await user.click(await screen.findByRole("button", { name: /^i$/ }));
  const card = await screen.findByRole("dialog", { name: "Жим штанги лежачи" });
  expect(within(card).getByRole("img", { name: "Початок" })).toHaveAttribute(
    "src",
    "/schematics/web/standing-one-arm-triceps-extension-with-dumbbell-1.png",
  );
  expect(within(card).getByRole("img", { name: "Кінець" })).toHaveAttribute(
    "src",
    "/schematics/web/standing-one-arm-triceps-extension-with-dumbbell-2.png",
  );
});

it("shows the seated inner curl from the web pair when dist has one frame", async () => {
  const user = userEvent.setup();
  openApp(phoneWithProgram(programWithBenchPicture("0244")));
  await user.click(await screen.findByRole("button", { name: /^i$/ }));
  const card = await screen.findByRole("dialog", { name: "Жим штанги лежачи" });
  expect(within(card).getByRole("img", { name: "Початок" })).toHaveAttribute(
    "src",
    "/schematics/web/seated-inner-biceps-curl-with-dumbbell-1.png",
  );
  expect(within(card).getByRole("img", { name: "Кінець" })).toHaveAttribute(
    "src",
    "/schematics/web/seated-inner-biceps-curl-with-dumbbell-2.png",
  );
});

it("shows the two-hand overhead extension as Everkinetic 0198", async () => {
  const user = userEvent.setup();
  openApp(phoneWithProgram(programWithBenchPicture("0198")));
  await user.click(await screen.findByRole("button", { name: /^i$/ }));
  const card = await screen.findByRole("dialog", { name: "Жим штанги лежачи" });
  expect(within(card).getByRole("img", { name: "Початок" })).toHaveAttribute(
    "src",
    "/schematics/everkinetic/0198-relaxation.svg",
  );
  expect(within(card).getByRole("img", { name: "Кінець" })).toHaveAttribute(
    "src",
    "/schematics/everkinetic/0198-tension.svg",
  );
});

it("keeps the seated two-arm extension on Everkinetic 0192", async () => {
  const user = userEvent.setup();
  openApp(phoneWithProgram(programWithBenchPicture("0192")));
  await user.click(await screen.findByRole("button", { name: /^i$/ }));
  const card = await screen.findByRole("dialog", { name: "Жим штанги лежачи" });
  expect(within(card).getByRole("img", { name: "Початок" })).toHaveAttribute(
    "src",
    "/schematics/everkinetic/0192-relaxation.svg",
  );
  expect(within(card).getByRole("img", { name: "Кінець" })).toHaveAttribute(
    "src",
    "/schematics/everkinetic/0192-tension.svg",
  );
});

it("opens the credits page from the home screen", async () => {
  const user = userEvent.setup();
  openApp(phoneWithProgram(sampleProgram));

  await user.click(await screen.findByRole("button", { name: "Малюнки: Everkinetic, CC BY-SA 4.0" }));

  expect(await screen.findByRole("heading", { name: "Малюнки" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Everkinetic" })).toHaveAttribute(
    "href",
    "https://github.com/everkinetic/data",
  );
  expect(screen.getByRole("link", { name: "CC BY-SA 4.0" })).toHaveAttribute(
    "href",
    "https://creativecommons.org/licenses/by-sa/4.0/",
  );
  expect(screen.getByRole("link", { name: "CC BY-SA 3.0" })).toHaveAttribute(
    "href",
    "https://creativecommons.org/licenses/by-sa/3.0/",
  );
  expect(
    within(screen.getByRole("list", { name: "Змінені малюнки" }))
      .getAllByRole("listitem")
      .map((item) => item.textContent),
  ).toEqual(drawingsMadeForTheApp.map(([, , name]) => name));

  await user.click(screen.getByRole("button", { name: "Назад" }));
  expect(screen.getByRole("heading", { name: "Тренування A" })).toBeInTheDocument();
});

it("shows the credit line on an empty home screen", async () => {
  renderGymApp({ fetch: useFakeFetchStub(), now });
  expect(await screen.findByRole("button", { name: "Малюнки: Everkinetic, CC BY-SA 4.0" })).toBeInTheDocument();
});
