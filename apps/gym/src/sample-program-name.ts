import { check, sampleProgram } from "@gym/core";

export function sampleProgramName(): string | undefined {
  const result = check(sampleProgram);
  if (!result.ok || !("workouts" in result.document)) return undefined;
  return result.document.name;
}
