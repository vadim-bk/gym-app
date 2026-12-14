import type { Env } from "./env.js";
import { authenticate, requireRole } from "./auth.js";
import { acceptProgram, readLog, readRestore, upsertLogExercises, upsertLogRecord } from "./db.js";
import { parseLogUpload, parseProgram } from "./validate.js";

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export async function handleApi(request: Request, env: Env): Promise<Response> {
  const auth = await authenticate(request, env);
  if (auth instanceof Response) return auth;

  const url = new URL(request.url);
  const path = url.pathname;

  if (path === "/api/log" && request.method === "GET") {
    return json(await readLog(env));
  }

  if (path === "/api/log/records" && request.method === "PUT") {
    const denied = requireRole(auth, "phone");
    if (denied !== undefined) return denied;
    const body = await readJson(request);
    const parsed = parseLogUpload(body);
    if (parsed instanceof Response) return parsed;
    await upsertLogRecord(env, parsed.record);
    await upsertLogExercises(env, parsed.exercises);
    return new Response(null, { status: 204 });
  }

  if (path === "/api/program" && request.method === "PUT") {
    const denied = requireRole(auth, "mac");
    if (denied !== undefined) return denied;
    const body = await readJson(request);
    const program = parseProgram(body);
    if (program instanceof Response) return program;
    await acceptProgram(env, program);
    return new Response(null, { status: 204 });
  }

  if (path === "/api/restore" && request.method === "GET") {
    return json(await readRestore(env));
  }

  return new Response("Not Found", { status: 404 });
}