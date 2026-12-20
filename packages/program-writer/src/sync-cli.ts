import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { lap, pull, push } from "./sync.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

function flag(argv: string[], name: string): string | undefined {
  const index = argv.indexOf(name);
  if (index === -1) return undefined;
  const value = argv[index + 1];
  if (value === undefined || value.startsWith("--")) return undefined;
  return value;
}

function repoDir(argv: string[]): string {
  const value = flag(argv, "--repo");
  if (value === undefined) return repoRoot;
  return path.resolve(process.cwd(), value);
}

function deviceKey(argv: string[], env: NodeJS.ProcessEnv): string | undefined {
  const file = flag(argv, "--key-file");
  if (file !== undefined) {
    try {
      const text = readFileSync(path.resolve(process.cwd(), file), "utf8").trim();
      return text === "" ? undefined : text;
    } catch {
      return undefined;
    }
  }
  const fromEnv = env.GYM_DEVICE_KEY?.trim();
  return fromEnv === "" ? undefined : fromEnv;
}

function baseUrl(argv: string[], env: NodeJS.ProcessEnv): string | undefined {
  const value = (flag(argv, "--url") ?? env.GYM_BACKEND_URL)?.trim();
  return value === "" ? undefined : value;
}

const command = process.argv[2];
const argv = process.argv.slice(3);

function credentials(argv: string[]): { baseUrl: string; deviceKey: string } | undefined {
  const key = deviceKey(argv, process.env);
  const url = baseUrl(argv, process.env);
  if (key === undefined) {
    process.stderr.write("Missing device key\n");
    return undefined;
  }
  if (url === undefined) {
    process.stderr.write("Missing backend URL\n");
    return undefined;
  }
  return { baseUrl: url, deviceKey: key };
}

async function main(): Promise<number> {
  if (command === "pull") {
    const auth = credentials(argv);
    if (auth === undefined) return 1;
    return pull({ repoDir: repoDir(argv), baseUrl: auth.baseUrl, deviceKey: auth.deviceKey });
  }
  if (command === "lap") {
    return lap({ repoDir: repoDir(argv), anyway: argv.includes("--anyway") });
  }
  if (command === "push") {
    const programFlag = flag(argv, "--program");
    if (programFlag === undefined) {
      process.stderr.write("Missing Program file\n");
      return 1;
    }
    const auth = credentials(argv);
    if (auth === undefined) return 1;
    const catalogueFlag = flag(argv, "--catalogue");
    return push({
      repoDir: repoDir(argv),
      baseUrl: auth.baseUrl,
      deviceKey: auth.deviceKey,
      programPath: path.resolve(process.cwd(), programFlag),
      cataloguePath: catalogueFlag === undefined ? undefined : path.resolve(process.cwd(), catalogueFlag),
    });
  }
  process.stderr.write(`Unknown command ${command ?? ""}\n`);
  return 1;
}

main().then(
  (code) => {
    process.exit(code);
  },
  () => {
    process.exit(1);
  },
);
