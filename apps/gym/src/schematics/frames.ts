export type SchematicFrames = {
  start: string;
  end: string | null;
};

const APP_DRAWINGS: readonly { pictureId: string; file: string; name: string }[] = [
  {
    pictureId: "one-arm-dumbbell-row",
    file: "one-arm-dumbbell-row.png",
    name: "Тяга однієї гантелі під нахилом",
  },
  {
    pictureId: "chest-supported-row",
    file: "chest-supported-row.png",
    name: "Тяга гантелей на похилій лаві",
  },
  {
    pictureId: "single-leg-rdl",
    file: "single-leg-rdl.png",
    name: "Румунська тяга на одній нозі",
  },
  {
    pictureId: "one-arm-cable-lateral",
    file: "one-arm-cable-lateral.png",
    name: "Відведення однією рукою в кросовері на середню дельту",
  },
  {
    pictureId: "side-lying-lateral",
    file: "side-lying-lateral.png",
    name: "Відведення однією рукою лежачи",
  },
  {
    pictureId: "reverse-pec-deck",
    file: "reverse-pec-deck.png",
    name: "Зворотній метелик",
  },
  {
    pictureId: "overhead-cable-rope",
    file: "overhead-cable-rope.png",
    name: "Розгинання рук з канатом з-за голови",
  },
];

export const CHANGED_DRAWINGS: readonly string[] = APP_DRAWINGS.map((drawing) => drawing.name);

const WEB_PNG_ONLY: Record<string, { start: string; end: string }> = {
  "0012": { start: "dumbbell-shoulder-press-1.png", end: "dumbbell-shoulder-press-2.png" },
  "0047": { start: "butterfly-machine-1.png", end: "butterfly-machine-2.png" },
  // Upstream names frame 2 as the start (arms up) and frame 1 as the end.
  "0097": { start: "wide-grip-lat-pull-down-2.png", end: "wide-grip-lat-pull-down-1.png" },
  "0200": {
    start: "standing-one-arm-triceps-extension-with-dumbbell-1.png",
    end: "standing-one-arm-triceps-extension-with-dumbbell-2.png",
  },
  // dist/svg has only the tension frame.
  "0244": {
    start: "seated-inner-biceps-curl-with-dumbbell-1.png",
    end: "seated-inner-biceps-curl-with-dumbbell-2.png",
  },
};

const APP_DRAWING_NAME = /^[A-Za-z][A-Za-z0-9]*(-[A-Za-z0-9]+)*$/;

export function schematicFrames(pictureId: string): SchematicFrames | null {
  const number = everkineticNumber(pictureId);
  if (number === null) {
    if (!APP_DRAWING_NAME.test(pictureId)) return null;
    const madeForTheApp = APP_DRAWINGS.find((drawing) => drawing.pictureId === pictureId);
    if (madeForTheApp !== undefined) {
      return { start: `/schematics/app/${madeForTheApp.file}`, end: null };
    }
    return {
      start: `/schematics/app/${pictureId}-relaxation.svg`,
      end: `/schematics/app/${pictureId}-tension.svg`,
    };
  }
  const webFrames = WEB_PNG_ONLY[number];
  if (webFrames !== undefined) {
    return {
      start: `/schematics/web/${webFrames.start}`,
      end: `/schematics/web/${webFrames.end}`,
    };
  }
  if (number === "0298") {
    return {
      start: "/schematics/wger/Barbell-rear-delt-row-1.png",
      end: "/schematics/wger/Barbell-rear-delt-row-2.png",
    };
  }
  return {
    start: `/schematics/everkinetic/${number}-relaxation.svg`,
    end: `/schematics/everkinetic/${number}-tension.svg`,
  };
}

function everkineticNumber(pictureId: string): string | null {
  if (!/^\d{1,4}$/.test(pictureId)) return null;
  return pictureId.padStart(4, "0");
}
