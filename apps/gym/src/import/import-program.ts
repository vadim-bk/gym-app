import { check, type ProgramDocument } from "@gym/core";

export type ImportResult = { ok: true; program: ProgramDocument } | { ok: false; message: string };

function parseJson(text: string): { ok: true; payload: unknown } | { ok: false; message: string } {
  try {
    return { ok: true, payload: JSON.parse(text) as unknown };
  } catch {
    return {
      ok: false,
      message: "Не вдалося прочитати файл. Перевірте, що це файл Програми у форматі JSON.",
    };
  }
}

function ukrainianCheckMessage(field: string, message: string): string {
  if (field === "version" && message.includes("expected")) {
    return "Непідтримувана версія файлу. Оновіть застосунок або отримайте файл поточної версії.";
  }
  return `Некоректний файл Програми (${field}): ${message}`;
}

export function parseProgramFile(text: string): ImportResult {
  const parsed = parseJson(text);
  if (!parsed.ok) {
    return parsed;
  }

  const result = check(parsed.payload);
  if (!result.ok) {
    return { ok: false, message: ukrainianCheckMessage(result.field, result.message) };
  }
  if (!("workouts" in result.document)) {
    return { ok: false, message: "Некоректний файл Програми: очікується Програма, а не Журнал." };
  }
  return { ok: true, program: result.document };
}