import { FORMAT_VERSION, check, type Exercise, type LogDocument, type ProgramDocument } from "@gym/core";

function probeProgramExercises(exercises: unknown[]): Exercise[] | Response {
  const parsed: Exercise[] = [];
  for (let index = 0; index < exercises.length; index += 1) {
    const exercise = exercises[index];
    if (typeof exercise !== "object" || exercise === null || !("id" in exercise)) {
      return new Response(`exercises[${index}]: expected an Exercise`, { status: 400 });
    }
    const exerciseId = (exercise as { id: unknown }).id;
    if (typeof exerciseId !== "string" || exerciseId === "") {
      return new Response(`exercises[${index}].id: expected a non-empty string`, { status: 400 });
    }
    const probe = check({
      version: FORMAT_VERSION,
      id: "probe",
      name: "probe",
      writtenOn: "2026-01-01",
      exercises: [exercise],
      workouts: [
        {
          id: "probe-w",
          label: "A",
          prescriptions: [
            {
              id: "probe-p",
              exerciseId,
              setGroups: [
                {
                  count: 1,
                  reps: 8,
                  weight: 20,
                  role: "working",
                  effort: { kind: "rir", min: 1, max: 2 },
                },
              ],
            },
          ],
        },
      ],
    });
    if (!probe.ok) {
      return new Response(probe.message, { status: 400 });
    }
    parsed.push((probe.document as ProgramDocument).exercises[0]!);
  }
  return parsed;
}

export function parseLogUpload(body: unknown):
  | { record: LogDocument; exercises: Exercise[] }
  | Response {
  if (typeof body !== "object" || body === null) {
    return new Response("expected an object", { status: 400 });
  }
  const payload = body as Record<string, unknown>;
  if (!("record" in payload)) {
    return new Response("record: required", { status: 400 });
  }
  const recordResult = check(payload.record);
  if (!recordResult.ok) {
    return new Response(recordResult.message, { status: 400 });
  }
  if (!("entries" in recordResult.document)) {
    return new Response("record: expected a Log record", { status: 400 });
  }
  const record = recordResult.document as LogDocument;

  let exercises: Exercise[] = [];
  if ("exercises" in payload) {
    if (!Array.isArray(payload.exercises)) {
      return new Response("exercises: expected a list", { status: 400 });
    }
    const parsed = probeProgramExercises(payload.exercises);
    if (parsed instanceof Response) return parsed;
    for (const exercise of parsed) {
      if (!exercise.unchecked) {
        return new Response(`exercises: ${exercise.id} must be unchecked`, { status: 400 });
      }
    }
    exercises = parsed;
  }
  return { record, exercises };
}

export function parseProgram(body: unknown): ProgramDocument | Response {
  const result = check(body);
  if (!result.ok) {
    return new Response(result.message, { status: 400 });
  }
  if (!("workouts" in result.document)) {
    return new Response("expected a Program", { status: 400 });
  }
  return result.document as ProgramDocument;
}