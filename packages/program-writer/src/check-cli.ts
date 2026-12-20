import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { check } from "./check.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

function flag(argv: string[], name: string): string | undefined {
  const index = argv.indexOf(name);
  if (index === -1) return undefined;
  const value = argv[index + 1];
  if (value === undefined || value.startsWith("--")) return undefined;
  return value;
}

function resolveArg(argv: string[], name: string, fallback: string): string {
  const value = flag(argv, name);
  if (value === undefined) return path.join(repoRoot, fallback);
  return path.resolve(process.cwd(), value);
}

function currentProgramPath(reportPath: string | undefined): string | undefined {
  const writerDir = reportPath === undefined ? path.join(repoRoot, "writer") : path.dirname(reportPath);
  const currentFile = path.join(writerDir, "current.json");
  if (!existsSync(currentFile)) return undefined;
  const parsed = JSON.parse(readFileSync(currentFile, "utf8")) as { programId?: string | null };
  if (parsed.programId === undefined || parsed.programId === null || parsed.programId === "") return undefined;
  const programFile = path.join(writerDir, "programs", `${parsed.programId}.json`);
  return existsSync(programFile) ? programFile : undefined;
}

const argv = process.argv.slice(2);
if (argv[0] === "check") argv.shift();

const programFlag = flag(argv, "--program");
if (programFlag === undefined) {
  process.stderr.write("Missing Program file\n");
  process.exit(1);
}

const reportFlag = flag(argv, "--report");
const defaultReport = path.join(repoRoot, "writer/report.json");
const reportPath =
  reportFlag !== undefined
    ? path.resolve(process.cwd(), reportFlag)
    : existsSync(defaultReport)
      ? defaultReport
      : undefined;

const outFlag = flag(argv, "--out");
const options: Parameters<typeof check>[0] = {
  programPath: path.resolve(process.cwd(), programFlag),
  cataloguePath: resolveArg(argv, "--catalogue", "writer/catalogue.json"),
};
if (reportPath !== undefined) options.reportPath = reportPath;
const currentPath = currentProgramPath(reportPath);
if (currentPath !== undefined) options.currentProgramPath = currentPath;
if (outFlag !== undefined) options.outPath = path.resolve(process.cwd(), outFlag);

const written = check(options);
process.stdout.write(`${JSON.stringify(written, null, 2)}\n`);
process.exit(written.failures.length === 0 ? 0 : 1);
