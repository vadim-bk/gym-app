import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

function readWriterFile(name: string): string {
  return readFileSync(path.join(repoRoot, "writer", name), "utf8");
}

const RULE_IDS = [
  "V1",
  "V2",
  "V3",
  "V4",
  "V5",
  "F1",
  "F2",
  "F3",
  "L1",
  "L2",
  "L3",
  "L4",
  "L5",
  "L6",
  "L7",
  "L8",
  "R1",
  "R2",
  "R3",
  "R4",
  "R5",
  "R6",
  "E1",
  "E2",
  "E3",
  "E4",
  "E5",
  "E6",
  "P1",
  "P2",
  "P3",
  "P4",
  "P5",
  "P6",
  "C1",
] as const;

const MUSCLE_IDS = [
  "chest",
  "back",
  "side-delts",
  "rear-delts",
  "front-delts",
  "biceps",
  "triceps",
  "legs",
  "abs",
] as const;

it("reads the settled Athlete profile from disk", () => {
  const profile = readWriterFile("athlete-profile.md");
  expect(profile.startsWith("Settled: 2026-11-30")).toBe(true);
  expect(profile).toContain("## Changes");
  expect(profile).toContain("2026-12-01");
  expect(profile).toContain("2026-12-02");
  expect(profile).toContain("Scott machine");
  expect(profile).toContain("pec deck with handles");
});

it("reads every settled rule from disk", () => {
  const rules = readWriterFile("rules.md");
  const headings = [...rules.matchAll(/^## ([A-Z]\d+)$/gm)].map((match) => match[1]);
  expect(headings).toEqual([...RULE_IDS]);
  expect(headings).toHaveLength(35);
  for (const muscleId of MUSCLE_IDS) {
    expect(rules, muscleId).toContain(`\`${muscleId}\``);
  }
});
