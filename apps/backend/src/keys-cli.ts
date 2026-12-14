import { createHash, randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

type DeviceRole = "phone" | "mac";

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function hashDeviceKey(secret: string): string {
  return createHash("sha256").update(secret, "utf8").digest("hex");
}

function runWrangler(args: string[]): void {
  const result = spawnSync("pnpm", ["exec", "wrangler", ...args], {
    cwd: backendRoot,
    stdio: "inherit",
    env: process.env,
  });
  if (result.status !== 0) {
    process.exit(result.status === null ? 1 : result.status);
  }
}

function sqlString(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

function issue(role: DeviceRole, remote: boolean): void {
  const id = randomBytes(8).toString("hex");
  const secret = randomBytes(32).toString("base64url");
  const keyHash = hashDeviceKey(secret);
  const createdAt = new Date().toISOString();
  const sql = `INSERT INTO device_keys (id, key_hash, role, created_at) VALUES (${sqlString(id)}, ${sqlString(keyHash)}, ${sqlString(role)}, ${sqlString(createdAt)});`;
  const args = ["d1", "execute", "gym", "--command", sql];
  if (remote) args.push("--remote");
  else args.push("--local");
  runWrangler(args);
  process.stdout.write(`${id}\n${secret}\n`);
}

function revoke(keyId: string, remote: boolean): void {
  const revokedAt = new Date().toISOString();
  const sql = `UPDATE device_keys SET revoked_at = ${sqlString(revokedAt)} WHERE id = ${sqlString(keyId)} AND revoked_at IS NULL;`;
  const args = ["d1", "execute", "gym", "--command", sql];
  if (remote) args.push("--remote");
  else args.push("--local");
  runWrangler(args);
}

function usage(): void {
  process.stderr.write("Usage: keys issue <phone|mac> [--remote] | keys revoke <id> [--remote]\n");
  process.exit(1);
}

const [, , command, arg, ...rest] = process.argv;
const remote = rest.includes("--remote");

if (command === "issue") {
  if (arg !== "phone" && arg !== "mac") {
    usage();
  } else {
    issue(arg, remote);
  }
} else if (command === "revoke") {
  if (arg === undefined || arg === "") {
    usage();
  } else {
    revoke(arg, remote);
  }
} else {
  usage();
}