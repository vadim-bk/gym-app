import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FORMAT_VERSION, check } from "@gym/core";
import { expect, it } from "vitest";
import { schematicFrames } from "../../../apps/gym/src/schematics/frames.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

const KNEE_BANNED = [
  "leg-extension",
  "smith-squat",
  "hack-squat",
  "barbell-back-squat",
  "smith-lunge",
  "bulgarian-split-squat",
] as const;

const APP_DRAWINGS = [
  "one-arm-dumbbell-row",
  "chest-supported-row",
  "single-leg-rdl",
  "one-arm-cable-lateral",
  "side-lying-lateral",
  "reverse-pec-deck",
  "overhead-cable-rope",
] as const;

const MUSCLE_IDS = [
  "abs",
  "back",
  "biceps",
  "chest",
  "front-delts",
  "legs",
  "rear-delts",
  "side-delts",
  "triceps",
] as const;

type Equipment = "dumbbell" | "barbell" | "smith" | "plate-loaded" | "pin-stack" | "cable" | "assisted" | "bodyweight";
type Pattern = "horizontal-push" | "horizontal-pull" | "vertical-push" | "vertical-pull" | "leg-press" | "hip-hinge";
type MuscleGroup = "chest" | "back" | "delts" | "biceps" | "triceps" | "legs" | "abs";

type Row = {
  id: string;
  name: string;
  otherNames: string[];
  equipment: Equipment;
  kind: "compound" | "isolation";
  primaryMuscle: string;
  helperMuscles: string[];
  muscleGroup: MuscleGroup;
  movementPattern?: Pattern;
  perSide?: true;
  kneeBanned?: true;
  repsOnly?: true;
  pictureId: string;
  caption?: string;
};

function row(
  id: string,
  name: string,
  otherNames: string,
  equipment: Equipment,
  kind: Row["kind"],
  primaryMuscle: string,
  helpers: string,
  muscleGroup: MuscleGroup,
  pattern: Pattern | "-",
  flags: string,
  pictureId: string,
  caption?: string,
): Row {
  const result: Row = {
    id,
    name,
    otherNames: otherNames.split("; "),
    equipment,
    kind,
    primaryMuscle,
    helperMuscles: helpers === "-" ? [] : helpers.split(", "),
    muscleGroup,
    pictureId,
  };
  if (pattern !== "-") result.movementPattern = pattern;
  if (flags !== "-") {
    for (const flag of flags.split(",").map((item) => item.trim())) {
      if (flag === "perSide") result.perSide = true;
      else if (flag === "kneeBanned") result.kneeBanned = true;
      else if (flag === "repsOnly") result.repsOnly = true;
      else throw new Error(`unknown flag ${flag} on ${id}`);
    }
  }
  if (caption !== undefined) result.caption = caption;
  return result;
}

const ROWS: readonly Row[] = [
  row("barbell-bench-press", "Жим штанги лежачи на горизонтальній лавці", "Barbell bench press; Жим штанги лежачі на горизонтальній лавці; Жим штанги лежачи", "barbell", "compound", "chest", "triceps, front-delts", "chest", "horizontal-push", "-", "0042"),
  row("smith-bench-press", "Жим на горизонтальній лавці у сміті", "Smith bench press; Жим лежачи в Сміті", "smith", "compound", "chest", "triceps, front-delts", "chest", "horizontal-push", "-", "0078"),
  row("incline-barbell-bench-press", "Жим штангою на похилій лаві", "Incline barbell bench press; Жим лежачі штанги під нахилом", "barbell", "compound", "chest", "triceps, front-delts", "chest", "horizontal-push", "-", "0043"),
  row("smith-incline-bench-press", "Жим штангою на похилій лаві в сміті", "Smith incline bench press", "smith", "compound", "chest", "triceps, front-delts", "chest", "horizontal-push", "-", "0081"),
  row("incline-dumbbell-press", "Жим гантелей на похилій лавці", "Incline dumbbell press; Жим лежачі під нахилом з гантелями", "dumbbell", "compound", "chest", "triceps, front-delts", "chest", "horizontal-push", "-", "0061"),
  row("hammer-strength-chest-press", "Жим на груди в хамері", "Hammer Strength chest press", "plate-loaded", "compound", "chest", "triceps, front-delts", "chest", "horizontal-push", "-", "0066", "На малюнку: звичайний тренажер для жиму, не важіль Hammer"),
  row("pec-deck", "Батерфляй", "Pec deck; Бабочка", "pin-stack", "isolation", "chest", "-", "chest", "-", "-", "0047", "На малюнку: упори під лікті, у залі тренажер із рукоятками"),
  row("flat-dumbbell-fly", "Розводки гантелей на горизонтальній лавці", "Flat dumbbell fly", "dumbbell", "isolation", "chest", "-", "chest", "-", "-", "0056"),
  row("standing-cable-crossover", "Зведення у кросовері", "Standing cable crossover; Кросовер", "cable", "isolation", "chest", "-", "chest", "-", "-", "0048"),
  row("incline-bench-cable-fly", "Зведення рук у кросовері на похилій лаві", "Incline-bench cable fly", "cable", "isolation", "chest", "-", "chest", "-", "-", "0060"),
  row("push-up", "Віджимання", "Push-up", "bodyweight", "compound", "chest", "triceps, front-delts", "chest", "horizontal-push", "repsOnly", "0077"),
  row("dips", "Бруси", "Dips", "bodyweight", "compound", "chest", "triceps, front-delts", "chest", "horizontal-push", "-", "0054"),
  row("lat-pulldown", "Вертикальна тяга верхнього блока", "Lat pulldown; Вертикальна тяга блока; Вертикальна тяга; Верхня тяга", "pin-stack", "compound", "back", "biceps, rear-delts", "back", "vertical-pull", "-", "0097"),
  row("close-grip-lat-pulldown", "Верхня тяга вузьким", "Close-grip lat pulldown", "pin-stack", "compound", "back", "biceps, rear-delts", "back", "vertical-pull", "-", "0096"),
  row("hammer-strength-lever-pulldown", "Ричажна тяга вертикальна", "Hammer Strength lever pulldown", "plate-loaded", "compound", "back", "biceps, rear-delts", "back", "vertical-pull", "-", "0097", "На малюнку: блок, не важіль Hammer"),
  row("assisted-pull-up", "Підтягування в гравітроні", "Assisted pull-up (gravitron); підтягування в гравітрроні; Підтягування (можна у гравітроні або з резинками)", "assisted", "compound", "back", "biceps, rear-delts", "back", "vertical-pull", "-", "0087", "На малюнку: звичайний турнік, без платформи гравітрона"),
  row("seated-cable-row", "Горизонтальна тяга нижнього блока", "Seated cable row; Нижня тяга", "pin-stack", "compound", "back", "biceps, rear-delts", "back", "horizontal-pull", "-", "0025"),
  row("wide-grip-seated-cable-row", "Нижня тяга широким хватом", "Wide-grip seated cable row", "pin-stack", "compound", "back", "biceps, rear-delts", "back", "horizontal-pull", "-", "0025", "На малюнку: вузька V-рукоятка, не широкий хват"),
  row("barbell-bent-over-row", "Тяга штанги в нахилі", "Barbell bent-over row; Тяга в нахилі зі штангою; Тяга штанги у нахилі акцент на трапецію; Тяга штанги у нахилі акцент на найширші", "barbell", "compound", "back", "biceps, rear-delts", "back", "horizontal-pull", "-", "0298"),
  row("one-arm-dumbbell-row", "Тяга однієї гантелі під нахилом", "One-arm dumbbell row", "dumbbell", "compound", "back", "biceps, rear-delts", "back", "horizontal-pull", "perSide", "one-arm-dumbbell-row"),
  row("chest-supported-incline-dumbbell-row", "Тяга гантелей на похилій лаві", "Chest-supported incline dumbbell row", "dumbbell", "compound", "back", "biceps, rear-delts", "back", "horizontal-pull", "-", "chest-supported-row"),
  row("t-bar-row", "Т-тяга", "T-bar row", "plate-loaded", "compound", "back", "biceps, rear-delts", "back", "horizontal-pull", "-", "0029"),
  row("hammer-strength-row", "Тяга в хаммері", "Hammer Strength row", "plate-loaded", "compound", "back", "biceps, rear-delts", "back", "horizontal-pull", "-", "0025", "На малюнку: нижній блок, не важіль Hammer"),
  row("cable-straight-arm-pullover", "Пуловер у кросовері", "Cable straight-arm pullover", "cable", "isolation", "back", "-", "back", "-", "-", "0092"),
  row("back-extension", "Гіперекстензія", "Back extension", "bodyweight", "isolation", "legs", "-", "legs", "hip-hinge", "-", "0103"),
  row("leg-extension", "Розгинання ніг у тренажері", "Leg extension; Розгинання в тренажері на ноги", "pin-stack", "isolation", "legs", "-", "legs", "-", "kneeBanned", "0142"),
  row("seated-leg-curl", "Згинання ніг сидячи у тренажері", "Seated leg curl", "pin-stack", "isolation", "legs", "-", "legs", "-", "-", "0119"),
  row("lying-leg-curl", "Згинання ніг в тренажері лежачи", "Lying leg curl; Згинання в тренажері на ноги; Згинання в тренажері", "pin-stack", "isolation", "legs", "-", "legs", "-", "-", "0117"),
  row("hip-adduction-machine", "Зведення ніг у тренажері", "Hip adduction machine; Зведення в тренажері на ноги; Зведення ніг в тренажері", "pin-stack", "isolation", "legs", "-", "legs", "-", "-", "0157"),
  row("hip-abduction-machine", "Розведення ніг у тренажері", "Hip abduction machine", "pin-stack", "isolation", "legs", "-", "legs", "-", "-", "0156"),
  row("leg-press", "Жим ногами", "Leg press", "plate-loaded", "compound", "legs", "-", "legs", "leg-press", "-", "0127"),
  row("smith-squat", "Присідання в сміті", "Smith squat; Присід у сміті; Присід у гакку або сміті", "smith", "compound", "legs", "-", "legs", "-", "kneeBanned", "0124"),
  row("hack-squat", "Присід у гакку", "Hack squat", "plate-loaded", "compound", "legs", "-", "legs", "-", "kneeBanned", "0123"),
  row("barbell-back-squat", "Присідання зі штангою", "Barbell back squat", "barbell", "compound", "legs", "-", "legs", "-", "kneeBanned", "0122"),
  row("smith-lunge", "Випади у сміті", "Smith lunge", "smith", "compound", "legs", "-", "legs", "-", "perSide, kneeBanned", "0114", "На малюнку: випади зі штангою, не в сміті"),
  row("bulgarian-split-squat", "Болгарські випади", "Bulgarian split squat", "dumbbell", "compound", "legs", "-", "legs", "-", "perSide, kneeBanned", "0147", "На малюнку: присідання на одній нозі зі штангою"),
  row("smith-romanian-deadlift", "Румунська тяга у сміті", "Smith Romanian deadlift", "smith", "compound", "legs", "back", "legs", "hip-hinge", "-", "0100", "На малюнку: станова тяга в сміті, не румунська"),
  row("barbell-romanian-deadlift", "Румунська тяга", "Barbell Romanian deadlift", "barbell", "compound", "legs", "back", "legs", "hip-hinge", "-", "0118"),
  row("single-leg-romanian-deadlift", "Румунська тяга на одній нозі", "Single-leg Romanian deadlift", "dumbbell", "compound", "legs", "-", "legs", "hip-hinge", "perSide", "single-leg-rdl"),
  row("seated-dumbbell-shoulder-press", "Жим гантелей сидячи", "Seated dumbbell shoulder press; Жим сидячи гантелей на плечі", "dumbbell", "compound", "front-delts", "side-delts, triceps", "delts", "vertical-push", "-", "0012"),
  row("standing-dumbbell-lateral-raise", "Махи гантелей в сторони стоячи", "Standing dumbbell lateral raise; Махи стоячи", "dumbbell", "isolation", "side-delts", "-", "delts", "-", "-", "0018"),
  row("seated-dumbbell-lateral-raise", "Махи гантелями в сторони сидячи", "Seated dumbbell lateral raise", "dumbbell", "isolation", "side-delts", "-", "delts", "-", "-", "0018", "На малюнку: махи стоячи, не сидячи"),
  row("one-arm-cable-lateral-raise", "Відведення однією рукою в кросовері на середню дельту", "One-arm cable lateral raise", "cable", "isolation", "side-delts", "-", "delts", "-", "perSide", "one-arm-cable-lateral"),
  row("side-lying-one-arm-lateral-raise", "Відведення однією рукою лежачи", "Side-lying one-arm lateral raise", "dumbbell", "isolation", "side-delts", "-", "delts", "-", "perSide", "side-lying-lateral"),
  row("dumbbell-front-raise", "Махи перед собою з гантелями", "Dumbbell front raise", "dumbbell", "isolation", "front-delts", "-", "delts", "-", "-", "0033"),
  row("dumbbell-raises-three-ways", "Махи гантелей у три варіації", "Dumbbell raises, three ways", "dumbbell", "isolation", "side-delts", "front-delts, rear-delts", "delts", "-", "-", "0018", "На малюнку: лише махи в сторони, без підйомів перед собою та в нахилі"),
  row("prone-rear-delt-raise-on-bench", "Махи гантелей на задню дельту лежачи на лавці", "Prone rear-delt raise on a bench", "dumbbell", "isolation", "rear-delts", "-", "delts", "-", "-", "0023"),
  row("bent-over-dumbbell-rear-delt-raise", "Махи гантелей у нахилі", "Bent-over dumbbell rear-delt raise", "dumbbell", "isolation", "rear-delts", "-", "delts", "-", "-", "0032", "На малюнку: голова спирається на лавку"),
  row("reverse-pec-deck", "Зворотній метелик", "Reverse pec deck", "pin-stack", "isolation", "rear-delts", "-", "delts", "-", "-", "reverse-pec-deck"),
  row("standing-barbell-curl", "Згинання рук зі штангою на біцепс", "Standing barbell curl; Стоячи підйом на біцепс грифом", "barbell", "isolation", "biceps", "-", "biceps", "-", "-", "0211"),
  row("standing-dumbbell-curl", "Згинання рук з гантелями стоячи", "Standing dumbbell curl", "dumbbell", "isolation", "biceps", "-", "biceps", "-", "-", "0224"),
  row("incline-dumbbell-curl", "Згинання рук з гантелями сидячи на похилій лавці", "Incline dumbbell curl", "dumbbell", "isolation", "biceps", "-", "biceps", "-", "-", "0231"),
  row("hammer-curl", "Молотки", "Hammer curl", "dumbbell", "isolation", "biceps", "-", "biceps", "-", "-", "0227"),
  row("incline-hammer-curl", "Молотки сидячи на похилій лавці", "Incline hammer curl", "dumbbell", "isolation", "biceps", "-", "biceps", "-", "-", "0227", "На малюнку: молотки стоячи, не сидячи на похилій лавці"),
  row("dumbbell-spider-curl", "Spider curls з гантелями", "Dumbbell spider curl", "dumbbell", "isolation", "biceps", "-", "biceps", "-", "-", "0225"),
  row("scott-curl", "Згинання рук у тренажері скотта", "Scott curl", "pin-stack", "isolation", "biceps", "-", "biceps", "-", "-", "0236"),
  row("cable-curl-straight-bar", "Згинання рук в кросовері з прямою рукояткою", "Cable curl, straight bar", "cable", "isolation", "biceps", "-", "biceps", "-", "-", "0212"),
  row("cable-rope-curl", "Згинання двома руками з канатом у кросовері", "Cable rope curl", "cable", "isolation", "biceps", "-", "biceps", "-", "-", "0216"),
  row("one-arm-cable-curl", "Згинання рук в кросовері однією рукою", "One-arm cable curl", "cable", "isolation", "biceps", "-", "biceps", "-", "perSide", "0247"),
  row("rope-pushdown", "Розгинання рук у кросовері з канатом", "Rope pushdown; Розгинання в блоці з канатом на тріцепс", "cable", "isolation", "triceps", "-", "triceps", "-", "-", "0206"),
  row("overhead-cable-rope-extension", "Розгинання рук з канатом з-за голови", "Overhead cable rope extension; Розгинання в блоці з канатом стоячи із голови на тріцепс; Розгинання в блоці з канатом стоячи із голови", "cable", "isolation", "triceps", "-", "triceps", "-", "-", "overhead-cable-rope"),
  row("straight-bar-pushdown", "Розгинання на трицепс у кросовері з прямою рукояткою", "Straight-bar pushdown", "cable", "isolation", "triceps", "-", "triceps", "-", "-", "0205"),
  row("one-arm-cable-pushdown", "Розгинання на трицепс у кросовері однією рукою", "One-arm cable pushdown", "cable", "isolation", "triceps", "-", "triceps", "-", "perSide", "0166"),
  row("standing-one-arm-overhead-dumbbell-extension", "Стоячи розгинання однією рукою із голови на тріцепс", "Standing one-arm overhead dumbbell extension", "dumbbell", "isolation", "triceps", "-", "triceps", "-", "perSide", "0200"),
  row("two-hand-overhead-dumbbell-extension", "Розгинання з-за голови двома руками з гантелею", "Two-hand overhead dumbbell extension", "dumbbell", "isolation", "triceps", "-", "triceps", "-", "-", "0198"),
  row("lying-dumbbell-triceps-extension", "Французький жим гантелей", "Lying dumbbell triceps extension", "dumbbell", "isolation", "triceps", "-", "triceps", "-", "-", "0181"),
  row("crunch", "Прес, скручення", "Crunch; Прес", "bodyweight", "isolation", "abs", "-", "abs", "-", "-", "0291"),
];

function settledExercise(entry: Row): Record<string, unknown> {
  const schematic: { pictureId: string; caption?: string } = { pictureId: entry.pictureId };
  if (entry.caption !== undefined) schematic.caption = entry.caption;
  const exercise: Record<string, unknown> = {
    id: entry.id,
    name: entry.name,
    otherNames: entry.otherNames,
    equipment: entry.equipment,
    kind: entry.kind,
    primaryMuscle: entry.primaryMuscle,
    helperMuscles: entry.helperMuscles,
    muscleGroup: entry.muscleGroup,
    perSide: entry.perSide === true,
    kneeBanned: entry.kneeBanned === true,
    repsOnly: entry.repsOnly === true,
    schematic,
    unchecked: false,
  };
  if (entry.movementPattern !== undefined) exercise.movementPattern = entry.movementPattern;
  return exercise;
}

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, "utf8")) as unknown;
}

function asExercises(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) throw new Error("writer/catalogue.json must be a JSON array");
  return value.map((item, index) => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      throw new Error(`catalogue[${index}] must be an object`);
    }
    return item as Record<string, unknown>;
  });
}

function withoutHint(exercise: Record<string, unknown>): Record<string, unknown> {
  const { hint: _hint, ...fields } = exercise;
  return fields;
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function allowedMuscleIds(rules: string): Set<string> {
  const section = rules.split(/^## /m).find((part) => part.startsWith("Muscle IDs\n"));
  if (section === undefined) throw new Error("writer/rules.md has no Muscle IDs section");
  return new Set([...section.matchAll(/`([a-z]+(?:-[a-z]+)*)`/g)].map((match) => match[1]).filter((id): id is string => id !== undefined));
}

function pictureOf(exercise: Record<string, unknown>): { pictureId: string; caption?: string } {
  const schematic = exercise.schematic;
  if (typeof schematic !== "object" || schematic === null || Array.isArray(schematic)) {
    throw new Error(`${text(exercise.id)} has no Schematic`);
  }
  const record = schematic as Record<string, unknown>;
  const pictureId = record.pictureId;
  const caption = record.caption;
  if (typeof pictureId !== "string" || pictureId === "") throw new Error(`${text(exercise.id)} has no pictureId`);
  if (caption !== undefined && typeof caption !== "string") throw new Error(`${text(exercise.id)} caption`);
  if (typeof caption === "string") return { pictureId, caption };
  return { pictureId };
}

it("loads the 67 starting Exercises and accepts them as a Program", () => {
  const raw = readFileSync(path.join(repoRoot, "writer", "catalogue.json"), "utf8");
  const catalogue = asExercises(readJson(path.join(repoRoot, "writer", "catalogue.json")));
  const ids = catalogue.map((exercise) => exercise.id);

  expect(catalogue).toHaveLength(67);
  expect(ids).toEqual(ROWS.map((entry) => entry.id));
  expect(raw.toLowerCase()).not.toContain("upright");
  expect(raw.toLowerCase()).not.toContain("протяжк");
  expect(catalogue.map(withoutHint)).toEqual(ROWS.map(settledExercise));
  expect(catalogue.filter((exercise) => exercise.kneeBanned === true).map((exercise) => exercise.id)).toEqual([...KNEE_BANNED]);
  expect(catalogue.filter((exercise) => exercise.kneeBanned === false)).toHaveLength(61);
  for (const exercise of catalogue) {
    expect(exercise.unchecked, text(exercise.id)).toBe(false);
    expect(exercise, text(exercise.id)).not.toHaveProperty("weightStep");
  }

  const allowed = allowedMuscleIds(readFileSync(path.join(repoRoot, "writer", "rules.md"), "utf8"));
  expect([...allowed].sort()).toEqual([...MUSCLE_IDS]);
  for (const exercise of catalogue) {
    const id = text(exercise.id);
    expect(allowed.has(text(exercise.primaryMuscle)), id).toBe(true);
    const helpers = exercise.helperMuscles;
    expect(Array.isArray(helpers), id).toBe(true);
    if (!Array.isArray(helpers)) continue;
    for (const helper of helpers) {
      expect(typeof helper, id).toBe("string");
      if (typeof helper === "string") expect(allowed.has(helper), `${id} ${helper}`).toBe(true);
    }
  }

  for (const exercise of catalogue) {
    const id = text(exercise.id);
    const hint = exercise.hint;
    expect(typeof hint, id).toBe("string");
    if (typeof hint !== "string") continue;
    const sentences = hint.split(/(?<=[.!?])\s+/).filter((sentence) => sentence !== "");
    expect(sentences.length, id).toBeGreaterThanOrEqual(1);
    expect(sentences.length, id).toBeLessThanOrEqual(3);
    expect(hint, id).toMatch(/\p{Script=Cyrillic}/u);
    expect(hint, id).not.toMatch(/(?<!\p{L})(ти|ви)(?!\p{L})/iu);
    expect(hint, id).not.toMatch(/(?<!\p{L})\p{L}+(?:йте|іте)(?!\p{L})/u);
  }

  const appDrawings = new Set<string>(APP_DRAWINGS);
  let exact = 0;
  let close = 0;
  let drawn = 0;
  for (const exercise of catalogue) {
    if (exercise.kneeBanned === true) continue;
    const { pictureId, caption } = pictureOf(exercise);
    if (appDrawings.has(pictureId)) {
      expect(caption, pictureId).toBeUndefined();
      drawn += 1;
    } else if (caption !== undefined) {
      expect(caption.startsWith("На малюнку:"), pictureId).toBe(true);
      expect(pictureId, pictureId).toMatch(/^\d{4}$/);
      close += 1;
    } else {
      expect(pictureId, pictureId).toMatch(/^\d{4}$/);
      exact += 1;
    }
  }
  expect({ exact, close, drawn }).toEqual({ exact: 43, close: 11, drawn: 7 });

  const first = catalogue[0];
  if (first === undefined || typeof first.id !== "string") throw new Error("catalogue is empty");
  const result = check({
    version: FORMAT_VERSION,
    id: "starting-catalogue",
    name: "Starting catalogue",
    writtenOn: "2026-12-17",
    exercises: catalogue,
    workouts: [
      {
        id: "a",
        label: "A",
        prescriptions: [
          {
            id: "a-1",
            exerciseId: first.id,
            setGroups: [{ count: 1, reps: 8, weight: 20, role: "working", effort: { kind: "rir", min: 1, max: 2 } }],
          },
        ],
      },
    ],
  });
  expect(result.ok ? { ok: true } : result).toEqual({ ok: true });
  if (result.ok && "exercises" in result.document) {
    expect(result.document.exercises.map((exercise) => exercise.id)).toEqual(ids);
  }

  for (const exercise of catalogue) {
    const { pictureId } = pictureOf(exercise);
    const frames = schematicFrames(pictureId);
    expect(frames, pictureId).not.toBeNull();
    if (frames === null) continue;
    for (const frame of [frames.start, frames.end]) {
      if (frame === null) continue;
      const file = path.join(repoRoot, "apps/gym/public", frame.slice(1));
      expect(existsSync(file), `${pictureId} ${frame}`).toBe(true);
    }
  }
});
