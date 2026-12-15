export type SchematicFrames = {
  start: string;
  end: string;
};

export const CHANGED_DRAWINGS: readonly string[] = [];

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
