import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const writerSkillPath = path.join(repoRoot, "writer/SKILL.md");
const agentsSkillPath = path.join(repoRoot, ".agents/skills/program-writer/SKILL.md");
const claudeSkillPath = path.join(repoRoot, ".claude/skills/program-writer/SKILL.md");

const CHECK_IN_PROMPTS = [
  "Чи змінилось щось у графіку, травмі чи цілі?",
  "Як пройшла ця програма: що сподобалось і що ні?",
  "Це <назва>, чи нова вправа?",
] as const;

const REVIEW_HEADINGS = [
  "Тренування A і B",
  "Підходи за тиждень",
  "Що змінилось",
  "Скільки тренувань на тиждень виходило",
  "Нові вправи",
  "Зауваження",
] as const;

const CLI_COMMANDS = [
  "pnpm --filter @gym/program-writer pull",
  "pnpm --filter @gym/program-writer lap",
  "pnpm --filter @gym/program-writer report",
  "pnpm --filter @gym/program-writer check",
  "pnpm --filter @gym/program-writer push",
] as const;

function readSkill(file: string): string {
  return readFileSync(file, "utf8");
}

function frontmatter(skill: string): string {
  expect(skill.startsWith("---\n")).toBe(true);
  const end = skill.indexOf("\n---\n", 4);
  expect(end).toBeGreaterThan(4);
  return skill.slice(4, end);
}

function isGitignored(relativePath: string): boolean {
  const result = spawnSync("git", ["check-ignore", "-q", "--", relativePath], {
    cwd: repoRoot,
    encoding: "utf8",
  });
  return result.status === 0;
}

it("exposes the Program Writer skill with frontmatter, workflow, and discovery links", () => {
  expect(existsSync(writerSkillPath)).toBe(true);
  const skill = readSkill(writerSkillPath);
  const yaml = frontmatter(skill);

  expect(yaml).toMatch(/^name:\s*program-writer\s*$/m);
  expect(yaml).toMatch(/^description:\s*\S/m);
  expect(yaml).toContain("Program");
  expect(yaml).toContain("athlete-profile.md");

  for (const command of CLI_COMMANDS) {
    expect(skill, command).toContain(command);
  }
  for (const prompt of CHECK_IN_PROMPTS) {
    expect(skill, prompt).toContain(prompt);
  }
  for (const heading of REVIEW_HEADINGS) {
    expect(skill, heading).toContain(heading);
  }
  expect(skill).toContain("без малюнка");
  for (const step of [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
    expect(skill, `step ${step}`).toMatch(new RegExp(`^${step}\\.\\s`, "m"));
  }

  expect(existsSync(agentsSkillPath)).toBe(true);
  expect(existsSync(claudeSkillPath)).toBe(true);
  const writerContent = readSkill(realpathSync(writerSkillPath));
  expect(readSkill(realpathSync(agentsSkillPath))).toBe(writerContent);
  expect(readSkill(realpathSync(claudeSkillPath))).toBe(writerContent);
  expect(isGitignored(".agents/skills/program-writer/SKILL.md")).toBe(false);
  expect(isGitignored(".claude/skills/program-writer/SKILL.md")).toBe(false);
});
