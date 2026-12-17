import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

function readSample(name: string): string {
  return readFileSync(path.join(repoRoot, "writer", "samples", name), "utf8");
}

const TRAINER_WEEKS = [
  ["1", "1 тиждень"],
  ["2", "2 тиждень"],
  ["3", "3 тиждень"],
  ["4", "4 тиждень"],
] as const;

it("reads the trainer's four weeks as style samples", () => {
  const program = readSample("trainer-program.md");
  const headings = [...program.matchAll(/^## Week (\d+)$/gm)].map((match) => match[1]);
  expect(headings).toEqual(TRAINER_WEEKS.map(([week]) => week));

  const sections = program.split(/^## Week /m).slice(1);
  expect(sections).toHaveLength(TRAINER_WEEKS.length);
  for (const [index, [, label]] of TRAINER_WEEKS.entries()) {
    expect(sections[index], label).toContain(label);
  }
});

const FITNESSFEEL_WEEKS = [
  "2025-10-20",
  "2025-10-27",
  "2025-11-03",
  "2025-11-17",
  "2025-11-24",
  "2025-12-01",
  "2025-12-08",
  "2026-01-05",
] as const;

const FITNESSFEEL_DAYS = ["День 1", "День 2", "День 3"] as const;

it("reads the eight FitnessFeel weeks as style samples", () => {
  const weeks = readSample("fitnessfeel.md");
  const headings = [...weeks.matchAll(/^## Week of (\d{4}-\d{2}-\d{2})$/gm)].map((match) => match[1]);
  expect(headings).toEqual([...FITNESSFEEL_WEEKS]);

  const sections = weeks.split(/^## Week of /m).slice(1);
  expect(sections).toHaveLength(FITNESSFEEL_WEEKS.length);
  for (const [index, date] of FITNESSFEEL_WEEKS.entries()) {
    const section = sections[index];
    expect(section, date).toMatch(new RegExp(`^${date}\\n`));
    for (const day of FITNESSFEEL_DAYS) {
      expect(section, `${date} ${day}`).toContain(day);
    }
  }
});
