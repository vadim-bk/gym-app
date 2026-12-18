import path from "node:path";
import { fileURLToPath } from "node:url";
import { report } from "./report.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function flag(argv: string[], name: string): string | undefined {
  const index = argv.indexOf(name);
  if (index === -1) return undefined;
  return argv[index + 1];
}

function resolveArg(argv: string[], name: string, fallback: string): string {
  const value = flag(argv, name);
  if (value === undefined) return path.join(repoRoot, fallback);
  return path.resolve(process.cwd(), value);
}

const argv = process.argv.slice(2);
if (argv[0] === "report") argv.shift();

report({
  logPath: resolveArg(argv, "--log", "writer/log.json"),
  programsDir: resolveArg(argv, "--programs", "writer/programs"),
  currentPath: resolveArg(argv, "--current", "writer/current.json"),
  cataloguePath: resolveArg(argv, "--catalogue", "writer/catalogue.json"),
  weightsPath: resolveArg(argv, "--weights", "writer/trainer-weights.json"),
  outPath: resolveArg(argv, "--out", "writer/report.json"),
  asOf: flag(argv, "--as-of") ?? todayUtc(),
});
