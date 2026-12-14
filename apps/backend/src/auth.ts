import type { DeviceRole, Env } from "./env.js";

export type AuthContext = {
  keyId: string;
  role: DeviceRole;
};

const encoder = new TextEncoder();

export async function hashDeviceKey(secret: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(secret));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function unauthorized(): Response {
  return new Response("Unauthorized", { status: 401 });
}

function forbidden(): Response {
  return new Response("Forbidden", { status: 403 });
}

export async function authenticate(request: Request, env: Env): Promise<AuthContext | Response> {
  const header = request.headers.get("Authorization");
  if (header === null || !header.startsWith("Bearer ")) return unauthorized();
  const secret = header.slice("Bearer ".length).trim();
  if (secret === "") return unauthorized();

  const keyHash = await hashDeviceKey(secret);
  const row = await env.DB.prepare(
    "SELECT id, role, revoked_at FROM device_keys WHERE key_hash = ?",
  )
    .bind(keyHash)
    .first<{ id: string; role: DeviceRole; revoked_at: string | null }>();

  if (row === null || row.revoked_at !== null) return unauthorized();
  return { keyId: row.id, role: row.role };
}

export function requireRole(auth: AuthContext, role: DeviceRole): Response | undefined {
  if (auth.role !== role) return forbidden();
  return undefined;
}