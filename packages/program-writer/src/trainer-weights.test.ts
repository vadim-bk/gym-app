import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

type Reps = number | { min: number; max: number };
type WeightKg = number | { min: number; max: number } | null;

type SetGroup = {
  role: "warm-up" | "working";
  count: number;
  reps: Reps;
  weightKg: WeightKg;
};

type TrainerRow = {
  exerciseId: string;
  trainerName: string;
  week: number;
  sets: SetGroup[];
};

function warmUp(count: number, reps: Reps, weightKg: WeightKg): SetGroup {
  return { role: "warm-up", count, reps, weightKg };
}

function working(count: number, reps: Reps, weightKg: WeightKg): SetGroup {
  return { role: "working", count, reps, weightKg };
}

function range(min: number, max: number): { min: number; max: number } {
  return { min, max };
}

const RESOLVED: readonly TrainerRow[] = [
  {
    exerciseId: "barbell-bench-press",
    trainerName: "Жим штанги лежачі на горизонтальній лавці",
    week: 4,
    sets: [warmUp(1, 20, 20), warmUp(1, 12, 40), working(3, 10, 55)],
  },
  {
    exerciseId: "lat-pulldown",
    trainerName: "Вертикальна тяга",
    week: 4,
    sets: [working(4, 15, range(30, 40))],
  },
  {
    exerciseId: "standing-cable-crossover",
    trainerName: "Кросовер",
    week: 4,
    sets: [working(4, 15, range(15, 20))],
  },
  {
    exerciseId: "seated-cable-row",
    trainerName: "Горизонтальна тяга нижнього блока",
    week: 4,
    sets: [working(4, 20, range(30, 35))],
  },
  {
    exerciseId: "standing-barbell-curl",
    trainerName: "Стоячи підйом на біцепс грифом",
    week: 4,
    sets: [working(4, 12, null)],
  },
  {
    exerciseId: "crunch",
    trainerName: "Прес, скручення",
    week: 4,
    sets: [working(3, 30, null)],
  },
  {
    exerciseId: "leg-extension",
    trainerName: "Розгинання в тренажері на ноги",
    week: 4,
    sets: [working(4, 15, range(30, 40))],
  },
  {
    exerciseId: "leg-press",
    trainerName: "Жим ногами",
    week: 4,
    sets: [working(4, 15, range(50, 100))],
  },
  {
    exerciseId: "lying-leg-curl",
    trainerName: "Згинання в тренажері на ноги",
    week: 4,
    sets: [working(4, 15, range(20, 35))],
  },
  {
    exerciseId: "hip-adduction-machine",
    trainerName: "Зведення в тренажері на ноги",
    week: 4,
    sets: [working(4, 20, range(20, 25))],
  },
  {
    exerciseId: "seated-dumbbell-shoulder-press",
    trainerName: "Жим сидячи гантелей на плечі",
    week: 4,
    sets: [working(2, 15, range(8, 10)), working(2, 12, range(12, 14))],
  },
  {
    exerciseId: "standing-dumbbell-lateral-raise",
    trainerName: "Махи гантелей в сторони стоячи",
    week: 4,
    sets: [working(4, 15, range(4, 6))],
  },
  {
    exerciseId: "back-extension",
    trainerName: "Гіперекстензія",
    week: 4,
    sets: [working(4, 15, 5)],
  },
  {
    exerciseId: "incline-barbell-bench-press",
    trainerName: "Жим лежачі штанги під нахилом",
    week: 4,
    sets: [warmUp(1, 20, 20), working(2, 12, 35), working(3, 10, range(40, 45))],
  },
  {
    exerciseId: "hammer-strength-lever-pulldown",
    trainerName: "Ричажна тяга вертикальна",
    week: 4,
    sets: [working(4, 12, range(30, 40))],
  },
  {
    exerciseId: "push-up",
    trainerName: "Віджимання",
    week: 4,
    sets: [working(3, 10, null)],
  },
  {
    exerciseId: "barbell-bent-over-row",
    trainerName: "Тяга в нахилі зі штангою",
    week: 4,
    sets: [working(4, 12, range(30, 45))],
  },
  {
    exerciseId: "overhead-cable-rope-extension",
    trainerName: "Розгинання в блоці з канатом стоячи із голови на тріцепс",
    week: 4,
    sets: [working(4, 15, range(15, 25))],
  },
  {
    exerciseId: "smith-squat",
    trainerName: "Присідання в сміті",
    week: 3,
    sets: [warmUp(1, 20, 0), working(3, 12, range(40, 45))],
  },
  {
    exerciseId: "incline-dumbbell-press",
    trainerName: "Жим лежачі під нахилом з гантелями",
    week: 3,
    sets: [working(4, 12, range(10, 16))],
  },
  {
    exerciseId: "pec-deck",
    trainerName: "Бабочка",
    week: 3,
    sets: [working(4, 15, range(25, 30))],
  },
  {
    exerciseId: "standing-one-arm-overhead-dumbbell-extension",
    trainerName: "Стоячи розгинання однією рукою із голови на тріцепс",
    week: 3,
    sets: [working(4, 15, range(5, 8))],
  },
  {
    exerciseId: "assisted-pull-up",
    trainerName: "підтягування в гравітрроні",
    week: 2,
    sets: [working(4, 15, null)],
  },
  {
    exerciseId: "dips",
    trainerName: "Бруси",
    week: 2,
    sets: [working(4, range(10, 12), null)],
  },
  {
    exerciseId: "flat-dumbbell-fly",
    trainerName: "Розводки гантелей на горизонтальній лавці",
    week: 1,
    sets: [working(4, 12, range(8, 10))],
  },
  {
    exerciseId: "rope-pushdown",
    trainerName: "Розгинання в блоці з канатом на тріцепс",
    week: 1,
    sets: [working(4, 15, range(15, 25))],
  },
];

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, "utf8")) as unknown;
}

type CatalogueExercise = {
  id: string;
  name: string;
  otherNames: string[];
};

function asCatalogue(value: unknown): CatalogueExercise[] {
  if (!Array.isArray(value)) throw new Error("writer/catalogue.json must be a JSON array");
  return value.map((item, index) => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      throw new Error(`catalogue[${index}] must be an object`);
    }
    const record = item as Record<string, unknown>;
    const { id, name, otherNames } = record;
    if (typeof id !== "string" || typeof name !== "string" || !Array.isArray(otherNames)) {
      throw new Error(`catalogue[${index}] is missing id, name or otherNames`);
    }
    if (!otherNames.every((entry) => typeof entry === "string")) {
      throw new Error(`catalogue[${index}] otherNames must be strings`);
    }
    return { id, name, otherNames };
  });
}

function weekSections(program: string): Map<number, string> {
  const sections = new Map<number, string>();
  for (const part of program.split(/^## Week /m).slice(1)) {
    const match = /^(\d+)\n/.exec(part);
    if (match === null || match[1] === undefined) throw new Error("trainer-program.md week heading");
    sections.set(Number(match[1]), part);
  }
  return sections;
}

function collapse(text: string): string {
  return text.replace(/\s+/g, " ");
}

function asRows(value: unknown): TrainerRow[] {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("writer/trainer-weights.json must be an object");
  }
  const rows = (value as { rows?: unknown }).rows;
  if (!Array.isArray(rows)) throw new Error("writer/trainer-weights.json rows must be an array");
  return rows as TrainerRow[];
}

it("records the trainer's latest prescribed figures for each Exercise", () => {
  const file = path.join(repoRoot, "writer", "trainer-weights.json");
  const raw = readFileSync(file, "utf8");
  const table = readJson(file);
  const rows = asRows(table);

  expect(raw).not.toContain("Протяжка");
  expect(raw).not.toContain("upright-row");
  expect(rows.map((entry) => entry.exerciseId)).not.toContain("upright-row");
  expect(new Set(rows.map((entry) => entry.exerciseId)).size).toBe(rows.length);

  const catalogue = asCatalogue(readJson(path.join(repoRoot, "writer", "catalogue.json")));
  const byId = new Map(catalogue.map((exercise) => [exercise.id, exercise]));
  expect(byId.has("upright-row")).toBe(false);
  for (const entry of rows) {
    const exercise = byId.get(entry.exerciseId);
    expect(exercise, entry.exerciseId).toBeDefined();
    if (exercise === undefined) continue;
    expect([exercise.name, ...exercise.otherNames], entry.exerciseId).toContain(entry.trainerName);
  }

  const program = readFileSync(path.join(repoRoot, "writer", "samples", "trainer-program.md"), "utf8");
  expect(program).toContain("Протяжка на плечі");
  const sections = weekSections(program);
  expect([...sections.keys()]).toEqual([1, 2, 3, 4]);
  for (const entry of rows) {
    const hits = [...sections.entries()]
      .filter(([, text]) => collapse(text).includes(entry.trainerName))
      .map(([week]) => week);
    expect(hits, entry.trainerName).not.toEqual([]);
    expect(Math.max(...hits), entry.trainerName).toBe(entry.week);
  }

  const week3 = sections.get(3) ?? "";
  const week4 = sections.get(4) ?? "";
  expect(week3).toContain("Протяжка на плечі 4х15; вага 10-15кг");
  expect(week3).toContain("Згинання в тренажері 1х20; 20кг 3х15; 30кг");
  expect(week4).toContain("4х15; 20-35кг");
  expect(week4).toContain("Жим штанги лежачі на горизонтальній лавці 1х20 (розминаємося) 1х12; 40 кг 3х10; 55кг");
  expect(week4).toContain("Вертикальна тяга 4х15; 30-40кг");
  expect(week4).toContain("1х20(з пустим грифом) 2х12; 35кг 3х10; 40-45кг");
  expect(week4).toContain("2х15; гантелі по 8-10кг");
  expect(week4).toContain("2х12; гантелі по 12-14кг");
  expect(week4).toContain("Прес, скручення 4х30");
  expect(week4).toContain("Прес, скручення 3х30");
  expect(week4).not.toContain("Протяжка");

  const found = (exerciseId: string) => rows.find((entry) => entry.exerciseId === exerciseId);
  expect(found("lying-leg-curl")).toEqual({
    exerciseId: "lying-leg-curl",
    trainerName: "Згинання в тренажері на ноги",
    week: 4,
    sets: [working(4, 15, range(20, 35))],
  });
  expect(found("barbell-bench-press")?.sets).toEqual([warmUp(1, 20, 20), warmUp(1, 12, 40), working(3, 10, 55)]);
  expect(found("incline-barbell-bench-press")?.sets).toEqual([
    warmUp(1, 20, 20),
    working(2, 12, 35),
    working(3, 10, range(40, 45)),
  ]);
  expect(found("crunch")?.sets).toEqual([working(3, 30, null)]);
  expect(found("seated-dumbbell-shoulder-press")?.sets).toEqual([
    working(2, 15, range(8, 10)),
    working(2, 12, range(12, 14)),
  ]);
  expect(table).toEqual({ rows: RESOLVED });
});
