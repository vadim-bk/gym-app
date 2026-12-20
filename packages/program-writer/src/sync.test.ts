import { spawn, spawnSync } from "node:child_process";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { check } from "@gym/core";
import { expect, it } from "vitest";

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const deviceKey = "mac-device-key";

type SeenRequest = {
  method: string;
  path: string;
  authorization: string | null;
};

function git(repoDir: string, args: string[]): string {
  const result = spawnSync("git", args, { cwd: repoDir, encoding: "utf8" });
  expect(result.status, result.stderr).toBe(0);
  return result.stdout;
}

function initRepo(): string {
  const repoDir = mkdtempSync(path.join(tmpdir(), "gym-sync-"));
  git(repoDir, ["init", "-b", "main"]);
  git(repoDir, ["config", "user.name", "Lifter"]);
  git(repoDir, ["config", "user.email", "lifter@example.com"]);
  writeFileSync(path.join(repoDir, "other.txt"), "leave me staged\n");
  git(repoDir, ["add", "other.txt"]);
  git(repoDir, ["commit", "-m", "Initial"]);
  writeFileSync(path.join(repoDir, "other.txt"), "still staged, not part of the pull\n");
  git(repoDir, ["add", "other.txt"]);
  return repoDir;
}

function run(
  command: string,
  args: string[],
  env: NodeJS.ProcessEnv,
): Promise<{ status: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [
        "--experimental-strip-types",
        "--import",
        path.join(packageRoot, "src/register-ts.mjs"),
        path.join(packageRoot, "src/sync-cli.ts"),
        command,
        ...args,
      ],
      { env },
    );
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (status) => {
      resolve({ status, stdout, stderr });
    });
  });
}

function listen(
  handler: (request: IncomingMessage, response: ServerResponse) => void,
): Promise<{ url: string; close: () => Promise<void> }> {
  const server = createServer(handler);
  return new Promise((resolve, reject) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (address === null || typeof address === "string") {
        reject(new Error("no port"));
        return;
      }
      resolve({
        url: `http://127.0.0.1:${address.port}`,
        close: () =>
          new Promise((done, fail) => {
            server.close((error) => (error ? fail(error) : done()));
          }),
      });
    });
  });
}

it("pull writes the Log, Programs and current Program and commits only those files", async () => {
  const seen: SeenRequest[] = [];
  const currentProgram = {
    version: 1,
    id: "program-1",
    name: "Програма 1",
    writtenOn: "2026-12-01",
    exercises: [exercise("bench")],
    workouts: [{ id: "w8", label: "B", prescriptions: [prescription("w8-bench", "bench")] }],
  };
  const olderProgram = {
    version: 1,
    id: "program-0",
    name: "Програма 0",
    writtenOn: "2026-11-01",
    exercises: [exercise("bench")],
    workouts: [{ id: "a", label: "A", prescriptions: [prescription("a-bench", "bench")] }],
  };
  expect(check(currentProgram).ok).toBe(true);
  expect(check(olderProgram).ok).toBe(true);
  const unchecked = {
    id: "typed-row",
    name: "Тяга блоку",
    otherNames: ["тяга"],
    equipment: "cable",
    kind: "compound",
    primaryMuscle: "back",
    helperMuscles: [],
    muscleGroup: "back",
    perSide: false,
    kneeBanned: false,
    repsOnly: false,
    unchecked: true,
  };
  const log = {
    records: [
      {
        version: 1,
        id: "log-1",
        date: "2026-12-18",
        programId: "program-1",
        workoutId: "w8",
        lap: 1,
        entries: [],
      },
    ],
    exercises: [unchecked],
  };
  const server = await listen((request, response) => {
    seen.push({
      method: request.method ?? "",
      path: request.url ?? "",
      authorization: request.headers.authorization ?? null,
    });
    if (request.url === "/api/log") {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify(log));
      return;
    }
    if (request.url === "/api/restore") {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ currentProgram, programs: [olderProgram, currentProgram] }));
      return;
    }
    response.writeHead(404);
    response.end();
  });
  const repoDir = initRepo();
  const env: NodeJS.ProcessEnv = { ...process.env, GYM_DEVICE_KEY: deviceKey };
  delete env.GYM_BACKEND_URL;
  try {
    const result = await run("pull", ["--url", server.url, "--repo", repoDir], env);
    expect(result.status, result.stderr).toBe(0);
    expect(seen).toEqual([
      { method: "GET", path: "/api/log", authorization: `Bearer ${deviceKey}` },
      { method: "GET", path: "/api/restore", authorization: `Bearer ${deviceKey}` },
    ]);
    expect(JSON.parse(readFileSync(path.join(repoDir, "writer/log.json"), "utf8"))).toEqual(log);
    expect(JSON.parse(readFileSync(path.join(repoDir, "writer/current.json"), "utf8"))).toEqual({
      programId: "program-1",
    });
    expect(JSON.parse(readFileSync(path.join(repoDir, "writer/programs/program-1.json"), "utf8"))).toEqual(
      currentProgram,
    );
    expect(JSON.parse(readFileSync(path.join(repoDir, "writer/programs/program-0.json"), "utf8"))).toEqual(
      olderProgram,
    );
    expect(git(repoDir, ["show", "--name-only", "--pretty=format:", "HEAD"]).trim().split("\n").sort()).toEqual([
      "writer/current.json",
      "writer/log.json",
      "writer/programs/program-0.json",
      "writer/programs/program-1.json",
    ]);
    expect(git(repoDir, ["log", "-1", "--format=%B"])).not.toMatch(/Co-Authored-By|Claude/);
    expect(git(repoDir, ["log", "-1", "--format=%an"]).trim()).toBe("Lifter");
    expect(git(repoDir, ["diff", "--cached", "--name-only"]).trim()).toBe("other.txt");
    expect(git(repoDir, ["show", "HEAD"])).not.toContain(deviceKey);

    seen.length = 0;
    const again = await run("pull", ["--url", server.url, "--repo", repoDir], env);
    expect(again.status, again.stderr).toBe(0);
    expect(git(repoDir, ["rev-list", "--count", "HEAD"]).trim()).toBe("2");
  } finally {
    await server.close();
  }
});

it("pull with a rejected key or a failed restore writes nothing and does not commit", async () => {
  for (const status of [401, 500]) {
    const seen: SeenRequest[] = [];
    const server = await listen((request, response) => {
      seen.push({
        method: request.method ?? "",
        path: request.url ?? "",
        authorization: request.headers.authorization ?? null,
      });
      if (request.url === "/api/log") {
        response.writeHead(status);
        response.end("no");
        return;
      }
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ currentProgram: null, programs: [] }));
    });
    const repoDir = initRepo();
    const logPath = path.join(repoDir, "writer/log.json");
    mkdirSync(path.dirname(logPath), { recursive: true });
    writeFileSync(logPath, "{\"sentinel\":true}\n");
    const env = { ...process.env, GYM_DEVICE_KEY: deviceKey };
    try {
      const result = await run("pull", ["--url", server.url, "--repo", repoDir], env);
      expect(result.status, `${status} ${result.stderr}`).not.toBe(0);
      expect(result.stdout + result.stderr).not.toContain(deviceKey);
      expect(readFileSync(logPath, "utf8")).toBe("{\"sentinel\":true}\n");
      expect(existsSync(path.join(repoDir, "writer/current.json"))).toBe(false);
      expect(existsSync(path.join(repoDir, "writer/programs"))).toBe(false);
      expect(git(repoDir, ["log", "-1", "--format=%s"]).trim()).toBe("Initial");
      expect(seen.some((item) => item.authorization === `Bearer ${deviceKey}`)).toBe(true);
    } finally {
      await server.close();
    }
  }

  const seen: SeenRequest[] = [];
  const server = await listen((request, response) => {
    seen.push({
      method: request.method ?? "",
      path: request.url ?? "",
      authorization: request.headers.authorization ?? null,
    });
    if (request.url === "/api/log") {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ records: [], exercises: [] }));
      return;
    }
    response.writeHead(401);
    response.end("no");
  });
  const repoDir = initRepo();
  const logPath = path.join(repoDir, "writer/log.json");
  mkdirSync(path.dirname(logPath), { recursive: true });
  writeFileSync(logPath, "{\"sentinel\":true}\n");
  const env = { ...process.env };
  delete env.GYM_DEVICE_KEY;
  try {
    const missing = await run("pull", ["--url", server.url, "--repo", repoDir], env);
    expect(missing.status).not.toBe(0);
    expect(seen).toEqual([]);
    expect(readFileSync(logPath, "utf8")).toBe("{\"sentinel\":true}\n");
    expect(git(repoDir, ["log", "-1", "--format=%s"]).trim()).toBe("Initial");

    env.GYM_DEVICE_KEY = deviceKey;
    const rejectedRestore = await run("pull", ["--url", server.url, "--repo", repoDir], env);
    expect(rejectedRestore.status).not.toBe(0);
    expect(readFileSync(logPath, "utf8")).toBe("{\"sentinel\":true}\n");
    expect(existsSync(path.join(repoDir, "writer/current.json"))).toBe(false);
    expect(git(repoDir, ["log", "-1", "--format=%s"]).trim()).toBe("Initial");
  } finally {
    await server.close();
  }
});

function writeLapRepo(records: { programId: string; workoutId: string; lap: number }[], programId: string | null, workoutCount = 8): string {
  const repoDir = initRepo();
  const writer = path.join(repoDir, "writer");
  mkdirSync(path.join(writer, "programs"), { recursive: true });
  writeFileSync(path.join(writer, "current.json"), JSON.stringify({ programId }));
  writeFileSync(path.join(writer, "log.json"), JSON.stringify({ records, exercises: [] }));
  if (programId !== null) {
    writeFileSync(
      path.join(writer, "programs", `${programId}.json`),
      JSON.stringify({
        id: programId,
        workouts: Array.from({ length: workoutCount }, (_, index) => ({ id: `w${index + 1}` })),
      }),
    );
  }
  return repoDir;
}

it("lap stops when the current lap has no record of the last Workout", async () => {
  const repoDir = writeLapRepo(
    [
      { programId: "p", workoutId: "w8", lap: 1 },
      { programId: "p", workoutId: "w1", lap: 2 },
      { programId: "other", workoutId: "w8", lap: 9 },
    ],
    "p",
  );
  const result = await run("lap", ["--repo", repoDir], process.env);
  expect(result.status, result.stderr).toBe(1);
  expect(result.stdout + result.stderr).toContain(
    "На Mac немає 8-го Тренування з кола 2. Треба відкрити застосунок на телефоні з інтернетом.",
  );
});

it("lap goes on when the last Workout is logged, when told to run anyway, or when there is no current Program", async () => {
  const missing = writeLapRepo(
    [
      { programId: "p", workoutId: "w8", lap: 1 },
      { programId: "p", workoutId: "w1", lap: 2 },
    ],
    "p",
  );
  const anyway = await run("lap", ["--anyway", "--repo", missing], process.env);
  expect(anyway.status, anyway.stderr).toBe(0);
  expect(anyway.stdout + anyway.stderr).not.toContain("На Mac немає");

  const done = writeLapRepo(
    [
      { programId: "p", workoutId: "w1", lap: 2 },
      { programId: "p", workoutId: "w8", lap: 2 },
    ],
    "p",
  );
  const finished = await run("lap", ["--repo", done], process.env);
  expect(finished.status, finished.stderr).toBe(0);
  expect(finished.stdout + finished.stderr).not.toContain("На Mac немає");

  const empty = writeLapRepo([], "p");
  const firstLap = await run("lap", ["--repo", empty], process.env);
  expect(firstLap.status).toBe(1);
  expect(firstLap.stdout + firstLap.stderr).toContain(
    "На Mac немає 8-го Тренування з кола 1. Треба відкрити застосунок на телефоні з інтернетом.",
  );

  const repoDir = initRepo();
  mkdirSync(path.join(repoDir, "writer"), { recursive: true });
  writeFileSync(path.join(repoDir, "writer/current.json"), JSON.stringify({ programId: null }));
  const none = await run("lap", ["--repo", repoDir], process.env);
  expect(none.status, none.stderr).toBe(0);
});

function prescription(id: string, exerciseId: string) {
  return {
    id,
    exerciseId,
    setGroups: [{ count: 3, reps: 8, weight: 60, role: "working", effort: { kind: "rir", min: 1, max: 2 } }],
  };
}

function exercise(id: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    name: id,
    otherNames: [],
    equipment: "barbell",
    kind: "compound",
    primaryMuscle: "chest",
    helperMuscles: [],
    muscleGroup: "chest",
    perSide: false,
    kneeBanned: false,
    repsOnly: false,
    unchecked: false,
    ...extra,
  };
}

it("push sends the Program with the merged catalogue and commits it after 204", async () => {
  const bench = exercise("bench", { hint: "Лопатки зведені" });
  const typed = exercise("typed-row", { unchecked: true, name: "Тяга блоку", mapsTo: "seated-cable-row" });
  const custom = exercise("custom-press", { unchecked: true, name: "Жим свій" });
  const fly = exercise("new-fly", { name: "Розводки" });
  const draft = {
    version: 1,
    id: "program-2",
    name: "Програма 2",
    writtenOn: "2026-12-18",
    exercises: [exercise("bench"), exercise("typed-row", { unchecked: true, name: "Тяга блоку" }), custom],
    workouts: [{ id: "a", label: "A", prescriptions: [prescription("a-bench", "bench")] }],
  };
  expect(check(draft).ok).toBe(true);
  const merged = { ...draft, exercises: [bench, typed, custom, fly] };
  expect(check(merged).ok).toBe(true);
  const seen: { method: string; path: string; authorization: string | null; contentType: string | null; body: string }[] = [];
  const server = await listen((request, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
    request.on("end", () => {
      const body = Buffer.concat(chunks).toString("utf8");
      seen.push({
        method: request.method ?? "",
        path: request.url ?? "",
        authorization: request.headers.authorization ?? null,
        contentType: request.headers["content-type"] ?? null,
        body,
      });
      if (!check(JSON.parse(body)).ok) {
        response.writeHead(400);
        response.end();
        return;
      }
      response.writeHead(204);
      response.end();
    });
  });
  const env: NodeJS.ProcessEnv = { ...process.env, GYM_DEVICE_KEY: deviceKey };
  delete env.GYM_BACKEND_URL;

  const repoDir = initRepo();
  const profile = path.join(repoDir, "writer/athlete-profile.md");
  mkdirSync(path.dirname(profile), { recursive: true });
  writeFileSync(profile, "Goal: strength\n");
  git(repoDir, ["add", "writer/athlete-profile.md"]);
  git(repoDir, ["commit", "-m", "Profile", "--only", "--", "writer/athlete-profile.md"]);
  writeFileSync(profile, "Goal: strength\n\nKnee: avoid squats\n");
  writeFileSync(path.join(repoDir, "writer/catalogue.json"), JSON.stringify([bench, typed, fly]));
  const programPath = path.join(repoDir, "next-program.json");
  writeFileSync(programPath, JSON.stringify(draft));

  try {
    const result = await run(
      "push",
      ["--program", programPath, "--url", server.url, "--repo", repoDir],
      env,
    );
    expect(result.status, result.stderr).toBe(0);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({
      method: "PUT",
      path: "/api/program",
      authorization: `Bearer ${deviceKey}`,
    });
    expect(seen[0]?.contentType).toContain("application/json");
    expect(JSON.parse(seen[0]?.body ?? "")).toEqual(merged);
    expect(JSON.parse(readFileSync(programPath, "utf8"))).toEqual(merged);
    expect(JSON.parse(readFileSync(path.join(repoDir, "writer/programs/program-2.json"), "utf8"))).toEqual(merged);
    expect(JSON.parse(readFileSync(path.join(repoDir, "writer/catalogue.json"), "utf8"))).toEqual([bench, typed, fly, custom]);
    expect(JSON.parse(readFileSync(path.join(repoDir, "writer/current.json"), "utf8"))).toEqual({ programId: "program-2" });
    expect(git(repoDir, ["show", "--name-only", "--pretty=format:", "HEAD"]).trim().split("\n").sort()).toEqual([
      "next-program.json",
      "writer/athlete-profile.md",
      "writer/catalogue.json",
      "writer/current.json",
      "writer/programs/program-2.json",
    ]);
    expect(git(repoDir, ["show", "HEAD:writer/athlete-profile.md"])).toBe("Goal: strength\n\nKnee: avoid squats\n");
    expect(git(repoDir, ["log", "-1", "--format=%B"])).not.toMatch(/Co-Authored-By|Claude/);
    expect(git(repoDir, ["log", "-1", "--format=%an"]).trim()).toBe("Lifter");
    expect(git(repoDir, ["diff", "--cached", "--name-only"]).trim()).toBe("other.txt");
    expect(git(repoDir, ["show", "HEAD"])).not.toContain(deviceKey);

    const clean = initRepo();
    const cleanProfile = path.join(clean, "writer/athlete-profile.md");
    mkdirSync(path.dirname(cleanProfile), { recursive: true });
    writeFileSync(cleanProfile, "Goal: strength\n");
    git(clean, ["add", "writer/athlete-profile.md"]);
    git(clean, ["commit", "-m", "Profile", "--only", "--", "writer/athlete-profile.md"]);
    writeFileSync(path.join(clean, "writer/catalogue.json"), JSON.stringify([bench, typed, fly]));
    const cleanProgram = path.join(clean, "next-program.json");
    writeFileSync(cleanProgram, JSON.stringify(draft));
    const second = await run("push", ["--program", cleanProgram, "--url", server.url, "--repo", clean], env);
    expect(second.status, second.stderr).toBe(0);
    expect(git(clean, ["show", "--name-only", "--pretty=format:", "HEAD"])).not.toContain("athlete-profile.md");
  } finally {
    await server.close();
  }
});

it("push with a rejected key writes nothing and does not commit", async () => {
  const draft = {
    version: 1,
    id: "program-2",
    name: "Програма 2",
    writtenOn: "2026-12-18",
    exercises: [exercise("bench")],
    workouts: [{ id: "a", label: "A", prescriptions: [prescription("a-bench", "bench")] }],
  };
  expect(check(draft).ok).toBe(true);
  const catalogue = [exercise("bench", { mapsTo: "do-not-apply", unchecked: true })];
  for (const status of [401, 403]) {
    let calls = 0;
    const server = await listen((request, response) => {
      request.resume();
      calls += 1;
      response.writeHead(status);
      response.end("no");
    });
    const repoDir = initRepo();
    const programPath = path.join(repoDir, "next-program.json");
    const cataloguePath = path.join(repoDir, "writer/catalogue.json");
    mkdirSync(path.dirname(cataloguePath), { recursive: true });
    const programText = JSON.stringify(draft);
    const catalogueText = JSON.stringify(catalogue);
    writeFileSync(programPath, programText);
    writeFileSync(cataloguePath, catalogueText);
    writeFileSync(path.join(repoDir, "writer/athlete-profile.md"), "dirty\n");
    const env = { ...process.env, GYM_DEVICE_KEY: deviceKey };
    try {
      const result = await run("push", ["--program", programPath, "--url", server.url, "--repo", repoDir], env);
      expect(result.status, `${status} ${result.stderr}`).not.toBe(0);
      expect(result.stdout + result.stderr).not.toContain(deviceKey);
      expect(calls).toBe(1);
      expect(readFileSync(programPath, "utf8")).toBe(programText);
      expect(readFileSync(cataloguePath, "utf8")).toBe(catalogueText);
      expect(existsSync(path.join(repoDir, "writer/current.json"))).toBe(false);
      expect(existsSync(path.join(repoDir, "writer/programs"))).toBe(false);
      expect(readFileSync(path.join(repoDir, "writer/athlete-profile.md"), "utf8")).toBe("dirty\n");
      expect(git(repoDir, ["log", "-1", "--format=%s"]).trim()).toBe("Initial");
    } finally {
      await server.close();
    }
  }
});

it("pull reads the device key from a file and does not store it", async () => {
  const keyFile = path.join(mkdtempSync(path.join(tmpdir(), "gym-key-")), "device-key");
  writeFileSync(keyFile, "file-key\n");
  const seen: SeenRequest[] = [];
  const server = await listen((request, response) => {
    seen.push({
      method: request.method ?? "",
      path: request.url ?? "",
      authorization: request.headers.authorization ?? null,
    });
    response.writeHead(200, { "Content-Type": "application/json" });
    if (request.url === "/api/log") {
      response.end(JSON.stringify({ records: [], exercises: [] }));
      return;
    }
    response.end(JSON.stringify({ currentProgram: null, programs: [] }));
  });
  const repoDir = initRepo();
  const env: NodeJS.ProcessEnv = { ...process.env, GYM_DEVICE_KEY: "env-key" };
  try {
    const result = await run("pull", ["--url", server.url, "--repo", repoDir, "--key-file", keyFile], env);
    expect(result.status, result.stderr).toBe(0);
    expect(seen.map((item) => item.authorization)).toEqual(["Bearer file-key", "Bearer file-key"]);
    expect(JSON.parse(readFileSync(path.join(repoDir, "writer/current.json"), "utf8"))).toEqual({ programId: null });
    expect(git(repoDir, ["show", "HEAD"])).not.toContain("file-key");
    expect(git(repoDir, ["show", "HEAD"])).not.toContain("env-key");
  } finally {
    await server.close();
  }
});

it("push reads the catalogue from --catalogue", async () => {
  const bench = exercise("bench");
  const fly = exercise("new-fly", { name: "Розводки" });
  const draft = {
    version: 1,
    id: "program-3",
    name: "Програма 3",
    writtenOn: "2026-12-18",
    exercises: [bench],
    workouts: [{ id: "a", label: "A", prescriptions: [prescription("a-bench", "bench")] }],
  };
  expect(check(draft).ok).toBe(true);
  const seen: string[] = [];
  const server = await listen((request, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
    request.on("end", () => {
      const body = Buffer.concat(chunks).toString("utf8");
      seen.push(body);
      if (!check(JSON.parse(body)).ok) {
        response.writeHead(400);
        response.end();
        return;
      }
      response.writeHead(204);
      response.end();
    });
  });
  const repoDir = initRepo();
  const cataloguePath = path.join(repoDir, "side-catalogue.json");
  writeFileSync(cataloguePath, JSON.stringify([bench, fly]));
  const programPath = path.join(repoDir, "next-program.json");
  writeFileSync(programPath, JSON.stringify(draft));
  const env: NodeJS.ProcessEnv = { ...process.env, GYM_DEVICE_KEY: deviceKey };
  try {
    const result = await run(
      "push",
      ["--program", programPath, "--catalogue", cataloguePath, "--url", server.url, "--repo", repoDir],
      env,
    );
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(seen[0] ?? "")).toEqual({ ...draft, exercises: [bench, fly] });
    expect(JSON.parse(readFileSync(cataloguePath, "utf8"))).toEqual([bench, fly]);
    expect(existsSync(path.join(repoDir, "writer/catalogue.json"))).toBe(false);
    expect(git(repoDir, ["show", "--name-only", "--pretty=format:", "HEAD"])).toContain("side-catalogue.json");
  } finally {
    await server.close();
  }
});
