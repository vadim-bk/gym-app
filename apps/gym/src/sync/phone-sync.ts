import { check, type Exercise, type LogDocument, type ProgramDocument } from "@gym/core";
import { getAppFetch } from "../network/fetch.js";
import type { CloudSnapshot, PhoneStore } from "../storage/phone-storage.js";

type SendResult = "sent" | "idle" | "rejected" | "stopped";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asProgram(value: unknown): ProgramDocument | null {
  const result = check(value);
  if (!result.ok || !("workouts" in result.document)) return null;
  return result.document;
}

function asLog(value: unknown): LogDocument | null {
  const result = check(value);
  if (!result.ok || !("entries" in result.document)) return null;
  return result.document;
}

function asExercise(value: unknown): Exercise | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== "string" || value.id === "") return null;
  if (typeof value.name !== "string" || typeof value.unchecked !== "boolean") return null;
  if (typeof value.equipment !== "string") return null;
  return value as Exercise;
}

function listOf<T>(body: unknown, key: string, parse: (value: unknown) => T | null): T[] {
  if (!isRecord(body) || !Array.isArray(body[key])) return [];
  return body[key].flatMap((item) => {
    const parsed = parse(item);
    return parsed === null ? [] : [parsed];
  });
}

function authHeaders(key: string): HeadersInit {
  return { Authorization: `Bearer ${key}` };
}

async function readBody(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export function createPhoneSync(store: PhoneStore, now: () => Date) {
  async function request(url: string, init: RequestInit): Promise<Response | "offline"> {
    if (!navigator.onLine) return "offline";
    try {
      // A cached GET would keep yesterday's Program after the Mac pushed a new one.
      return await getAppFetch()(url, { ...init, cache: "no-store" });
    } catch {
      return "offline";
    }
  }

  async function sendOutbox(key: string): Promise<SendResult> {
    const data = await store.read();
    if (data.outbox.length === 0) return "idle";
    let sent = false;
    for (const item of data.outbox) {
      const response = await request("/api/log/records", {
        method: "PUT",
        headers: { ...authHeaders(key), "Content-Type": "application/json" },
        body: JSON.stringify({ record: item.body, exercises: item.exercises }),
      });
      if (response === "offline") return sent ? "sent" : "stopped";
      if (response.status === 401 || response.status === 403) {
        await store.noteKeyRejected();
        return "rejected";
      }
      if (!response.ok) return sent ? "sent" : "stopped";
      await store.noteLogAccepted(item.id, now().toISOString());
      sent = true;
    }
    return "sent";
  }

  async function pullProgram(key: string): Promise<void> {
    const response = await request("/api/restore", { headers: authHeaders(key) });
    if (response === "offline") return;
    if (response.status === 401 || response.status === 403) {
      await store.noteKeyRejected();
      return;
    }
    if (!response.ok) return;
    await store.noteKeyAccepted();
    const body = await readBody(response);
    const current = isRecord(body) ? asProgram(body.currentProgram) : null;
    if (current === null) return;
    await store.importProgram(current);
  }

  async function restoreEmptyApp(key: string): Promise<void> {
    const headers = authHeaders(key);
    const logResponse = await request("/api/log", { headers });
    if (logResponse === "offline") return;
    if (logResponse.status === 401 || logResponse.status === 403) {
      await store.noteKeyRejected();
      return;
    }
    const programResponse = await request("/api/restore", { headers });
    if (programResponse === "offline") return;
    if (programResponse.status === 401 || programResponse.status === 403) {
      await store.noteKeyRejected();
      return;
    }
    if (!logResponse.ok || !programResponse.ok) return;

    const logBody = await readBody(logResponse);
    const programBody = await readBody(programResponse);
    const records = listOf(logBody, "records", asLog);
    const exercises = listOf(logBody, "exercises", asExercise);
    const programs = listOf(programBody, "programs", asProgram);
    const currentProgram = isRecord(programBody) ? asProgram(programBody.currentProgram) : null;
    if (currentProgram === null) return;

    const snapshot: CloudSnapshot = { records, exercises, programs, currentProgram };
    await store.restoreEmpty(snapshot);
  }

  async function onLaunch(): Promise<void> {
    const data = await store.read();
    if (data.deviceKey === null || data.deviceKey.trim() === "") return;
    const key = data.deviceKey;
    if (data.programs.length === 0 && data.log.length === 0) {
      await restoreEmptyApp(key);
      return;
    }
    const result = await sendOutbox(key);
    if (result === "rejected" || result === "stopped") return;
    await pullProgram(key);
  }

  async function afterLocalChange(): Promise<void> {
    const data = await store.read();
    if (data.deviceKey === null || data.deviceKey.trim() === "") return;
    await sendOutbox(data.deviceKey);
  }

  async function saveDeviceKey(key: string): Promise<void> {
    const trimmed = key.trim();
    await store.setDeviceKey(trimmed === "" ? null : trimmed);
    await onLaunch();
  }

  async function shareFile(): Promise<void> {
    const data = await store.read();
    const payload = {
      version: 1,
      log: data.log,
      exercises: data.exercises,
      programs: data.programs,
    };
    const file = new File([JSON.stringify(payload)], "zhurnal.json", { type: "application/json" });
    const share = navigator.share;
    if (typeof share === "function") {
      const shareData: ShareData = { files: [file], title: "Журнал" };
      const canShare = navigator.canShare;
      if (typeof canShare !== "function" || canShare(shareData)) {
        try {
          await share(shareData);
          return;
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError") return;
        }
      }
    }
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    link.click();
    URL.revokeObjectURL(url);
  }

  return { onLaunch, afterLocalChange, saveDeviceKey, shareFile };
}

export type PhoneSync = ReturnType<typeof createPhoneSync>;
