import { sampleLog, sampleProgram } from "@gym/core";
import { env, SELF } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { hashDeviceKey } from "./auth.js";

async function insertKey(role: "phone" | "mac", secret: string, revoked = false): Promise<string> {
  const id = crypto.randomUUID();
  const keyHash = await hashDeviceKey(secret);
  const createdAt = new Date().toISOString();
  const revokedAt = revoked ? new Date().toISOString() : null;
  await env.DB.prepare(
    "INSERT INTO device_keys (id, key_hash, role, created_at, revoked_at) VALUES (?, ?, ?, ?, ?)",
  )
    .bind(id, keyHash, role, createdAt, revokedAt)
    .run();
  return secret;
}

function auth(secret: string): HeadersInit {
  return { Authorization: `Bearer ${secret}` };
}

describe("backend API", () => {
  let phoneKey: string;
  let macKey: string;

  beforeEach(async () => {
    await env.DB.prepare("DELETE FROM device_keys").run();
    await env.DB.prepare("DELETE FROM log_records").run();
    await env.DB.prepare("DELETE FROM exercises").run();
    await env.DB.prepare("DELETE FROM programs").run();
    await env.DB.prepare("DELETE FROM settings").run();
    phoneKey = await insertKey("phone", "phone-secret");
    macKey = await insertKey("mac", "mac-secret");
  });

  it("rejects requests without a key", async () => {
    const response = await SELF.fetch("http://example.com/api/log");
    expect(response.status).toBe(401);
  });

  it("rejects a revoked key", async () => {
    await env.DB.prepare("DELETE FROM device_keys").run();
    const revoked = await insertKey("phone", "revoked-phone", true);
    const response = await SELF.fetch("http://example.com/api/log", { headers: auth(revoked) });
    expect(response.status).toBe(401);
  });

  it("rejects writes with the other role's key", async () => {
    const logResponse = await SELF.fetch("http://example.com/api/log/records", {
      method: "PUT",
      headers: { ...auth(macKey), "Content-Type": "application/json" },
      body: JSON.stringify({ record: sampleLog }),
    });
    expect(logResponse.status).toBe(403);

    const programResponse = await SELF.fetch("http://example.com/api/program", {
      method: "PUT",
      headers: { ...auth(phoneKey), "Content-Type": "application/json" },
      body: JSON.stringify(sampleProgram),
    });
    expect(programResponse.status).toBe(403);
  });

  it("creates and replaces a Workout record by id", async () => {
    const replaced = { ...sampleLog, date: "2026-12-03" };

    const create = await SELF.fetch("http://example.com/api/log/records", {
      method: "PUT",
      headers: { ...auth(phoneKey), "Content-Type": "application/json" },
      body: JSON.stringify({ record: sampleLog }),
    });
    expect(create.status).toBe(204);

    const replace = await SELF.fetch("http://example.com/api/log/records", {
      method: "PUT",
      headers: { ...auth(phoneKey), "Content-Type": "application/json" },
      body: JSON.stringify({ record: replaced }),
    });
    expect(replace.status).toBe(204);

    const log = await SELF.fetch("http://example.com/api/log", { headers: auth(phoneKey) });
    expect(log.status).toBe(200);
    const body = (await log.json()) as { records: typeof sampleLog[] };
    expect(body.records).toHaveLength(1);
    expect(body.records[0]?.date).toBe("2026-12-03");
  });

  it("rejects a Log payload that fails the format check", async () => {
    const response = await SELF.fetch("http://example.com/api/log/records", {
      method: "PUT",
      headers: { ...auth(phoneKey), "Content-Type": "application/json" },
      body: JSON.stringify({ record: { version: 1, id: "x" } }),
    });
    expect(response.status).toBe(400);
  });

  it("returns the Log and Exercises", async () => {
    const unchecked = {
      id: "typed-sub",
      name: "Кастомна вправа",
      otherNames: [],
      equipment: "dumbbell",
      kind: "isolation",
      primaryMuscle: "biceps",
      helperMuscles: [],
      muscleGroup: "biceps",
      perSide: false,
      kneeBanned: false,
      repsOnly: false,
      unchecked: true,
    };

    await SELF.fetch("http://example.com/api/program", {
      method: "PUT",
      headers: { ...auth(macKey), "Content-Type": "application/json" },
      body: JSON.stringify(sampleProgram),
    });
    await SELF.fetch("http://example.com/api/log/records", {
      method: "PUT",
      headers: { ...auth(phoneKey), "Content-Type": "application/json" },
      body: JSON.stringify({ record: sampleLog, exercises: [unchecked] }),
    });

    const response = await SELF.fetch("http://example.com/api/log", { headers: auth(macKey) });
    expect(response.status).toBe(200);
    const body = (await response.json()) as { records: unknown[]; exercises: { id: string }[] };
    expect(body.records).toHaveLength(1);
    expect(body.exercises.map((exercise) => exercise.id)).toContain("typed-sub");
    expect(body.exercises.map((exercise) => exercise.id)).toContain("bench");
  });

  it("accepts a Program from the Mac key only and treats the latest as current", async () => {
    const first = { ...sampleProgram, id: "program-a", name: "Program A" };
    const second = { ...sampleProgram, id: "program-b", name: "Program B" };

    const firstResponse = await SELF.fetch("http://example.com/api/program", {
      method: "PUT",
      headers: { ...auth(macKey), "Content-Type": "application/json" },
      body: JSON.stringify(first),
    });
    expect(firstResponse.status).toBe(204);

    const secondResponse = await SELF.fetch("http://example.com/api/program", {
      method: "PUT",
      headers: { ...auth(macKey), "Content-Type": "application/json" },
      body: JSON.stringify(second),
    });
    expect(secondResponse.status).toBe(204);

    const restore = await SELF.fetch("http://example.com/api/restore", { headers: auth(phoneKey) });
    const body = (await restore.json()) as { currentProgram: { id: string } | null };
    expect(body.currentProgram?.id).toBe("program-b");
  });

  it("returns the current Program and every Program the Log points to", async () => {
    const current = { ...sampleProgram, id: "program-current", name: "Current" };
    const older = { ...sampleProgram, id: "program-old", name: "Old" };
    const logForOld = { ...sampleLog, id: "log-old", programId: "program-old" };

    await SELF.fetch("http://example.com/api/program", {
      method: "PUT",
      headers: { ...auth(macKey), "Content-Type": "application/json" },
      body: JSON.stringify(older),
    });
    await SELF.fetch("http://example.com/api/log/records", {
      method: "PUT",
      headers: { ...auth(phoneKey), "Content-Type": "application/json" },
      body: JSON.stringify({ record: logForOld }),
    });
    await SELF.fetch("http://example.com/api/program", {
      method: "PUT",
      headers: { ...auth(macKey), "Content-Type": "application/json" },
      body: JSON.stringify(current),
    });

    const restore = await SELF.fetch("http://example.com/api/restore", { headers: auth(phoneKey) });
    expect(restore.status).toBe(200);
    const body = (await restore.json()) as {
      currentProgram: { id: string } | null;
      programs: { id: string }[];
    };
    expect(body.currentProgram?.id).toBe("program-current");
    expect(body.programs.map((program) => program.id).sort()).toEqual(["program-current", "program-old"]);
  });

  it("serves the built site without exposing data", async () => {
    const response = await SELF.fetch("http://example.com/");
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain('id="root"');

    const data = await SELF.fetch("http://example.com/api/log");
    expect(data.status).toBe(401);
  });
});