import {
  EQUIPMENT,
  EXERCISE_KINDS,
  FORMAT_VERSION,
  MOVEMENT_PATTERNS,
  MUSCLE_GROUPS,
  PAIN_PLACES,
  type CheckFailure,
  type CheckResult,
  type Drop,
  type Effort,
  type Exercise,
  type LogDocument,
  type LogEntry,
  type LogSet,
  type PainReason,
  type Prescription,
  type ProgramDocument,
  type Quantity,
  type Schematic,
  type SetGroup,
  type WeightStep,
  type Workout,
} from "./format.js";

type Ok<T> = { ok: true; value: T };
type Parsed<T> = Ok<T> | CheckFailure;

function fail(field: string, problem: string): CheckFailure {
  return { ok: false, field, message: `${field}: ${problem}` };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(value: unknown, field: string): Parsed<string> {
  if (typeof value !== "string" || value.trim() === "") return fail(field, "expected a non-empty string");
  return { ok: true, value };
}

function readBoolean(value: unknown, field: string): Parsed<boolean> {
  if (typeof value !== "boolean") return fail(field, "expected true or false");
  return { ok: true, value };
}

function readNumber(value: unknown, field: string, min: number, integer = false): Parsed<number> {
  if (typeof value !== "number" || !Number.isFinite(value)) return fail(field, "expected a number");
  if (integer && !Number.isInteger(value)) return fail(field, "expected a whole number");
  if (value < min) return fail(field, `expected at least ${min}`);
  return { ok: true, value };
}

function readEnum<T extends string>(value: unknown, field: string, allowed: readonly T[]): Parsed<T> {
  if (typeof value === "string" && allowed.includes(value as T)) return { ok: true, value: value as T };
  return fail(field, `expected one of ${allowed.join(", ")}`);
}

function readIsoDate(value: unknown, field: string): Parsed<string> {
  const read = readString(value, field);
  if (!read.ok) return read;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(read.value);
  if (!match) return fail(field, "expected a date as YYYY-MM-DD");
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return fail(field, "expected a real date");
  }
  return { ok: true, value: read.value };
}

function readOptionalString(record: Record<string, unknown>, key: string, field: string): Parsed<string | undefined> {
  if (!(key in record)) return { ok: true, value: undefined };
  return readString(record[key], field);
}

function readOptionalBoolean(record: Record<string, unknown>, key: string, field: string): Parsed<boolean | undefined> {
  if (!(key in record)) return { ok: true, value: undefined };
  return readBoolean(record[key], field);
}

function readQuantity(value: unknown, field: string, min: number): Parsed<Quantity> {
  if (value === null) return { ok: true, value: null };
  if (typeof value === "number") return readNumber(value, field, min);
  if (!isRecord(value)) return fail(field, "expected a figure, a range, or empty");
  const low = readNumber(value.min, field, min);
  if (!low.ok) return low;
  const high = readNumber(value.max, field, min);
  if (!high.ok) return high;
  if (low.value > high.value) return fail(field, "expected the range minimum to be at most the maximum");
  return { ok: true, value: { min: low.value, max: high.value } };
}

function readWeightStep(value: unknown, field: string): Parsed<WeightStep> {
  if (!isRecord(value)) return fail(field, "expected a Weight step");
  if (value.kind === "fixed") {
    const kilograms = readNumber(value.kilograms, field, 0.1);
    if (!kilograms.ok) return kilograms;
    return { ok: true, value: { kind: "fixed", kilograms: kilograms.value } };
  }
  if (value.kind === "split") {
    const untilKilograms = readNumber(value.untilKilograms, field, 0);
    if (!untilKilograms.ok) return untilKilograms;
    const belowKilograms = readNumber(value.belowKilograms, field, 0.1);
    if (!belowKilograms.ok) return belowKilograms;
    const aboveKilograms = readNumber(value.aboveKilograms, field, 0.1);
    if (!aboveKilograms.ok) return aboveKilograms;
    return {
      ok: true,
      value: {
        kind: "split",
        untilKilograms: untilKilograms.value,
        belowKilograms: belowKilograms.value,
        aboveKilograms: aboveKilograms.value,
      },
    };
  }
  return fail(field, 'expected kind "fixed" or "split"');
}

function readEffort(value: unknown, field: string): Parsed<Effort> {
  if (!isRecord(value)) return fail(field, "expected effort");
  if (value.kind === "to-failure") return { ok: true, value: { kind: "to-failure" } };
  if (value.kind === "rir") {
    const min = readNumber(value.min, field, 0, true);
    if (!min.ok) return min;
    const max = readNumber(value.max, field, 0, true);
    if (!max.ok) return max;
    if (min.value > max.value) return fail(field, "expected the reserve minimum to be at most the maximum");
    return { ok: true, value: { kind: "rir", min: min.value, max: max.value } };
  }
  return fail(field, 'expected a reps-in-reserve range or "to-failure"');
}

function readStringList(value: unknown, field: string): Parsed<string[]> {
  if (!Array.isArray(value)) return fail(field, "expected a list");
  const items: string[] = [];
  for (let index = 0; index < value.length; index += 1) {
    const item = readString(value[index], `${field}[${index}]`);
    if (!item.ok) return item;
    items.push(item.value);
  }
  return { ok: true, value: items };
}

function readSchematic(value: unknown, field: string): Parsed<Schematic> {
  if (!isRecord(value)) return fail(field, "expected a Schematic");
  const pictureId = readString(value.pictureId, `${field}.pictureId`);
  if (!pictureId.ok) return pictureId;
  const caption = readOptionalString(value, "caption", `${field}.caption`);
  if (!caption.ok) return caption;
  const schematic: Schematic = { pictureId: pictureId.value };
  if (caption.value !== undefined) schematic.caption = caption.value;
  return { ok: true, value: schematic };
}

function readExercise(value: unknown, field: string): Parsed<Exercise> {
  if (!isRecord(value)) return fail(field, "expected an Exercise");
  const id = readString(value.id, `${field}.id`);
  if (!id.ok) return id;
  const name = readString(value.name, `${field}.name`);
  if (!name.ok) return name;
  const otherNames = readStringList(value.otherNames, `${field}.otherNames`);
  if (!otherNames.ok) return otherNames;
  const equipment = readEnum(value.equipment, `${field}.equipment`, EQUIPMENT);
  if (!equipment.ok) return equipment;
  let weightStep: WeightStep | undefined;
  if ("weightStep" in value) {
    const read = readWeightStep(value.weightStep, `${field}.weightStep`);
    if (!read.ok) return read;
    weightStep = read.value;
  }
  const kind = readEnum(value.kind, `${field}.kind`, EXERCISE_KINDS);
  if (!kind.ok) return kind;
  const primaryMuscle = readString(value.primaryMuscle, `${field}.primaryMuscle`);
  if (!primaryMuscle.ok) return primaryMuscle;
  const helperMuscles = readStringList(value.helperMuscles, `${field}.helperMuscles`);
  if (!helperMuscles.ok) return helperMuscles;
  const muscleGroup = readEnum(value.muscleGroup, `${field}.muscleGroup`, MUSCLE_GROUPS);
  if (!muscleGroup.ok) return muscleGroup;
  let movementPattern: Exercise["movementPattern"];
  if ("movementPattern" in value) {
    const read = readEnum(value.movementPattern, `${field}.movementPattern`, MOVEMENT_PATTERNS);
    if (!read.ok) return read;
    movementPattern = read.value;
  }
  const perSide = readBoolean(value.perSide, `${field}.perSide`);
  if (!perSide.ok) return perSide;
  const kneeBanned = readBoolean(value.kneeBanned, `${field}.kneeBanned`);
  if (!kneeBanned.ok) return kneeBanned;
  const repsOnly = readBoolean(value.repsOnly, `${field}.repsOnly`);
  if (!repsOnly.ok) return repsOnly;
  const hint = readOptionalString(value, "hint", `${field}.hint`);
  if (!hint.ok) return hint;
  let schematic: Schematic | undefined;
  if ("schematic" in value) {
    const read = readSchematic(value.schematic, `${field}.schematic`);
    if (!read.ok) return read;
    schematic = read.value;
  }
  const unchecked = readBoolean(value.unchecked, `${field}.unchecked`);
  if (!unchecked.ok) return unchecked;
  const mapsTo = readOptionalString(value, "mapsTo", `${field}.mapsTo`);
  if (!mapsTo.ok) return mapsTo;
  if (mapsTo.value !== undefined && !unchecked.value) return fail(`${field}.mapsTo`, "only an unchecked Exercise can map to a known one");

  const exercise: Exercise = {
    id: id.value,
    name: name.value,
    otherNames: otherNames.value,
    equipment: equipment.value,
    kind: kind.value,
    primaryMuscle: primaryMuscle.value,
    helperMuscles: helperMuscles.value,
    muscleGroup: muscleGroup.value,
    perSide: perSide.value,
    kneeBanned: kneeBanned.value,
    repsOnly: repsOnly.value,
    unchecked: unchecked.value,
  };
  if (weightStep !== undefined) exercise.weightStep = weightStep;
  if (movementPattern !== undefined) exercise.movementPattern = movementPattern;
  if (hint.value !== undefined) exercise.hint = hint.value;
  if (schematic !== undefined) exercise.schematic = schematic;
  if (mapsTo.value !== undefined) exercise.mapsTo = mapsTo.value;
  return { ok: true, value: exercise };
}

function readSetGroup(value: unknown, field: string): Parsed<SetGroup> {
  if (!isRecord(value)) return fail(field, "expected a set group");
  const count = readNumber(value.count, `${field}.count`, 1, true);
  if (!count.ok) return count;
  const reps = readQuantity(value.reps, `${field}.reps`, 1);
  if (!reps.ok) return reps;
  const weight = readQuantity(value.weight, `${field}.weight`, 0);
  if (!weight.ok) return weight;
  const role = readEnum(value.role, `${field}.role`, ["warm-up", "working"] as const);
  if (!role.ok) return role;
  if (role.value === "warm-up") {
    if ("effort" in value) return fail(`${field}.effort`, "a warm-up group has no effort");
    return { ok: true, value: { count: count.value, reps: reps.value, weight: weight.value, role: "warm-up" } };
  }
  if (!("effort" in value)) return fail(`${field}.effort`, "a working group carries effort");
  const effort = readEffort(value.effort, `${field}.effort`);
  if (!effort.ok) return effort;
  return {
    ok: true,
    value: { count: count.value, reps: reps.value, weight: weight.value, role: "working", effort: effort.value },
  };
}

function readDrop(value: unknown, field: string): Parsed<Drop> {
  if (!isRecord(value)) return fail(field, "expected a drop");
  const weight = "weight" in value ? readQuantity(value.weight, `${field}.weight`, 0) : { ok: true as const, value: null };
  if (!weight.ok) return weight;
  const reps = "reps" in value ? readQuantity(value.reps, `${field}.reps`, 1) : { ok: true as const, value: null };
  if (!reps.ok) return reps;
  return { ok: true, value: { weight: weight.value, reps: reps.value } };
}

function readPrescription(value: unknown, field: string, exerciseIds: ReadonlySet<string>): Parsed<Prescription> {
  if (!isRecord(value)) return fail(field, "expected a Prescription");
  const id = readString(value.id, `${field}.id`);
  if (!id.ok) return id;
  const exerciseId = readString(value.exerciseId, `${field}.exerciseId`);
  if (!exerciseId.ok) return exerciseId;
  if (!exerciseIds.has(exerciseId.value)) return fail(`${field}.exerciseId`, "unknown Exercise");
  if (!Array.isArray(value.setGroups) || value.setGroups.length === 0) return fail(`${field}.setGroups`, "expected at least one set group");
  const setGroups: SetGroup[] = [];
  for (let index = 0; index < value.setGroups.length; index += 1) {
    const group = readSetGroup(value.setGroups[index], `${field}.setGroups[${index}]`);
    if (!group.ok) return group;
    setGroups.push(group.value);
  }
  let drops: Drop[] | undefined;
  if ("drops" in value) {
    if (!Array.isArray(value.drops) || value.drops.length === 0) return fail(`${field}.drops`, "expected at least one drop");
    if (!setGroups.some((group) => group.role === "working")) return fail(`${field}.drops`, "a drop follows a working group");
    const parsed: Drop[] = [];
    for (let index = 0; index < value.drops.length; index += 1) {
      const drop = readDrop(value.drops[index], `${field}.drops[${index}]`);
      if (!drop.ok) return drop;
      parsed.push(drop.value);
    }
    drops = parsed;
  }
  const superset = readOptionalString(value, "superset", `${field}.superset`);
  if (!superset.ok) return superset;
  let alternatives: string[] | undefined;
  if ("alternatives" in value) {
    const read = readStringList(value.alternatives, `${field}.alternatives`);
    if (!read.ok) return read;
    if (read.value.length === 0) return fail(`${field}.alternatives`, "expected at least one Exercise");
    const seen = new Set<string>();
    for (let index = 0; index < read.value.length; index += 1) {
      const alternativeId = read.value[index];
      if (alternativeId === undefined) return fail(`${field}.alternatives[${index}]`, "expected an Exercise");
      if (alternativeId === exerciseId.value || !exerciseIds.has(alternativeId)) {
        return fail(`${field}.alternatives[${index}]`, "unknown Exercise");
      }
      if (seen.has(alternativeId)) return fail(`${field}.alternatives[${index}]`, "repeated Exercise");
      seen.add(alternativeId);
    }
    alternatives = read.value;
  }
  const notes = readOptionalString(value, "notes", `${field}.notes`);
  if (!notes.ok) return notes;
  const mainExercise = readOptionalBoolean(value, "mainExercise", `${field}.mainExercise`);
  if (!mainExercise.ok) return mainExercise;

  const prescription: Prescription = { id: id.value, exerciseId: exerciseId.value, setGroups };
  if (drops !== undefined) prescription.drops = drops;
  if (superset.value !== undefined) prescription.superset = superset.value;
  if (alternatives !== undefined) prescription.alternatives = alternatives;
  if (notes.value !== undefined) prescription.notes = notes.value;
  if (mainExercise.value !== undefined) prescription.mainExercise = mainExercise.value;
  return { ok: true, value: prescription };
}

function readWorkout(value: unknown, field: string, exerciseIds: ReadonlySet<string>): Parsed<Workout> {
  if (!isRecord(value)) return fail(field, "expected a Workout");
  const id = readString(value.id, `${field}.id`);
  if (!id.ok) return id;
  const label = readString(value.label, `${field}.label`);
  if (!label.ok) return label;
  const deload = readOptionalBoolean(value, "deload", `${field}.deload`);
  if (!deload.ok) return deload;
  const notes = readOptionalString(value, "notes", `${field}.notes`);
  if (!notes.ok) return notes;
  if (!Array.isArray(value.prescriptions) || value.prescriptions.length === 0) {
    return fail(`${field}.prescriptions`, "expected at least one Prescription");
  }
  const prescriptions: Prescription[] = [];
  const supersetCounts = new Map<string, number>();
  for (let index = 0; index < value.prescriptions.length; index += 1) {
    const prescription = readPrescription(value.prescriptions[index], `${field}.prescriptions[${index}]`, exerciseIds);
    if (!prescription.ok) return prescription;
    prescriptions.push(prescription.value);
    if (prescription.value.superset !== undefined) {
      supersetCounts.set(prescription.value.superset, (supersetCounts.get(prescription.value.superset) ?? 0) + 1);
    }
  }
  for (let index = 0; index < prescriptions.length; index += 1) {
    const mark = prescriptions[index]?.superset;
    if (mark !== undefined && supersetCounts.get(mark) === 1) {
      return fail(`${field}.prescriptions[${index}].superset`, "needs another Prescription with the same mark");
    }
  }
  const workout: Workout = { id: id.value, label: label.value, prescriptions };
  if (deload.value !== undefined) workout.deload = deload.value;
  if (notes.value !== undefined) workout.notes = notes.value;
  return { ok: true, value: workout };
}

function repeatedId(ids: readonly string[]): string | undefined {
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) return id;
    seen.add(id);
  }
  return undefined;
}

function checkProgram(payload: Record<string, unknown>): CheckResult {
  const id = readString(payload.id, "id");
  if (!id.ok) return id;
  const name = readString(payload.name, "name");
  if (!name.ok) return name;
  const writtenOn = readIsoDate(payload.writtenOn, "writtenOn");
  if (!writtenOn.ok) return writtenOn;
  if (!Array.isArray(payload.exercises) || payload.exercises.length === 0) return fail("exercises", "expected at least one Exercise");
  const exercises: Exercise[] = [];
  for (let index = 0; index < payload.exercises.length; index += 1) {
    const exercise = readExercise(payload.exercises[index], `exercises[${index}]`);
    if (!exercise.ok) return exercise;
    exercises.push(exercise.value);
  }
  const duplicateExercise = repeatedId(exercises.map((exercise) => exercise.id));
  if (duplicateExercise !== undefined) return fail("exercises", `repeated id ${duplicateExercise}`);
  const exerciseIds = new Set(exercises.map((exercise) => exercise.id));
  if (!Array.isArray(payload.workouts) || payload.workouts.length === 0) return fail("workouts", "expected at least one Workout");
  const workouts: Workout[] = [];
  for (let index = 0; index < payload.workouts.length; index += 1) {
    const workout = readWorkout(payload.workouts[index], `workouts[${index}]`, exerciseIds);
    if (!workout.ok) return workout;
    workouts.push(workout.value);
  }
  const duplicateWorkout = repeatedId(workouts.map((workout) => workout.id));
  if (duplicateWorkout !== undefined) return fail("workouts", `repeated id ${duplicateWorkout}`);
  const prescriptionIds = workouts.flatMap((workout) => workout.prescriptions.map((prescription) => prescription.id));
  const duplicatePrescription = repeatedId(prescriptionIds);
  if (duplicatePrescription !== undefined) return fail("workouts", `repeated Prescription id ${duplicatePrescription}`);

  const document: ProgramDocument = {
    version: FORMAT_VERSION,
    id: id.value,
    name: name.value,
    writtenOn: writtenOn.value,
    exercises,
    workouts,
  };
  return { ok: true, document };
}

function readNullableNumber(value: unknown, field: string, min: number): Parsed<number | null> {
  if (value === null) return { ok: true, value: null };
  return readNumber(value, field, min);
}

function readLogSet(value: unknown, field: string): Parsed<LogSet> {
  if (!isRecord(value)) return fail(field, "expected a set");
  const role = readEnum(value.role, `${field}.role`, ["working", "drop"] as const);
  if (!role.ok) return role;
  const prefilledWeight = readNullableNumber(value.prefilledWeight, `${field}.prefilledWeight`, 0);
  if (!prefilledWeight.ok) return prefilledWeight;
  const prefilledReps = readNullableNumber(value.prefilledReps, `${field}.prefilledReps`, 1);
  if (!prefilledReps.ok) return prefilledReps;
  const actualWeight = readNullableNumber(value.actualWeight, `${field}.actualWeight`, 0);
  if (!actualWeight.ok) return actualWeight;
  const actualReps = readNullableNumber(value.actualReps, `${field}.actualReps`, 1);
  if (!actualReps.ok) return actualReps;
  const skipped = readBoolean(value.skipped, `${field}.skipped`);
  if (!skipped.ok) return skipped;
  const figures = {
    prefilledWeight: prefilledWeight.value,
    prefilledReps: prefilledReps.value,
    actualWeight: actualWeight.value,
    actualReps: actualReps.value,
    skipped: skipped.value,
  };
  if (role.value === "working") {
    if ("parentSetIndex" in value) return fail(`${field}.parentSetIndex`, "only a drop points at a parent set");
    return { ok: true, value: { role: "working", ...figures } };
  }
  const parentSetIndex = readNumber(value.parentSetIndex, `${field}.parentSetIndex`, 0, true);
  if (!parentSetIndex.ok) return parentSetIndex;
  return { ok: true, value: { role: "drop", parentSetIndex: parentSetIndex.value, ...figures } };
}

function readReason(value: unknown, field: string): Parsed<PainReason> {
  if (!isRecord(value)) return fail(field, "expected a pain reason");
  if (value.kind !== "pain") return fail(`${field}.kind`, 'expected "pain"');
  const reason: PainReason = { kind: "pain" };
  if ("place" in value) {
    const place = readEnum(value.place, `${field}.place`, PAIN_PLACES);
    if (!place.ok) return place;
    reason.place = place.value;
  }
  return { ok: true, value: reason };
}

function readLogEntry(value: unknown, field: string): Parsed<LogEntry> {
  if (!isRecord(value)) return fail(field, "expected a Log entry");
  const prescriptionId = readString(value.prescriptionId, `${field}.prescriptionId`);
  if (!prescriptionId.ok) return prescriptionId;
  const exerciseId = readString(value.exerciseId, `${field}.exerciseId`);
  if (!exerciseId.ok) return exerciseId;
  const replacedPrescriptionId = readOptionalString(value, "replacedPrescriptionId", `${field}.replacedPrescriptionId`);
  if (!replacedPrescriptionId.ok) return replacedPrescriptionId;
  const skipped = readBoolean(value.skipped, `${field}.skipped`);
  if (!skipped.ok) return skipped;
  let reason: PainReason | undefined;
  if ("reason" in value) {
    const read = readReason(value.reason, `${field}.reason`);
    if (!read.ok) return read;
    reason = read.value;
  }
  if (!Array.isArray(value.sets)) return fail(`${field}.sets`, "expected a list");
  if (!skipped.value && value.sets.length === 0) return fail(`${field}.sets`, "expected a set");
  const sets: LogSet[] = [];
  for (let index = 0; index < value.sets.length; index += 1) {
    const set = readLogSet(value.sets[index], `${field}.sets[${index}]`);
    if (!set.ok) return set;
    if (set.value.role === "drop") {
      const parent = sets[set.value.parentSetIndex];
      if (parent === undefined || parent.role !== "working") {
        return fail(`${field}.sets[${index}].parentSetIndex`, "expected an earlier working set");
      }
    }
    sets.push(set.value);
  }
  const entry: LogEntry = {
    prescriptionId: prescriptionId.value,
    exerciseId: exerciseId.value,
    skipped: skipped.value,
    sets,
  };
  if (replacedPrescriptionId.value !== undefined) entry.replacedPrescriptionId = replacedPrescriptionId.value;
  if (reason !== undefined) entry.reason = reason;
  return { ok: true, value: entry };
}

function checkLog(payload: Record<string, unknown>): CheckResult {
  const id = readString(payload.id, "id");
  if (!id.ok) return id;
  const date = readIsoDate(payload.date, "date");
  if (!date.ok) return date;
  const programId = readString(payload.programId, "programId");
  if (!programId.ok) return programId;
  const workoutId = readString(payload.workoutId, "workoutId");
  if (!workoutId.ok) return workoutId;
  const lap = readNumber(payload.lap, "lap", 1, true);
  if (!lap.ok) return lap;
  if (!Array.isArray(payload.entries)) return fail("entries", "expected a list");
  const entries: LogEntry[] = [];
  for (let index = 0; index < payload.entries.length; index += 1) {
    const entry = readLogEntry(payload.entries[index], `entries[${index}]`);
    if (!entry.ok) return entry;
    entries.push(entry.value);
  }
  const document: LogDocument = {
    version: FORMAT_VERSION,
    id: id.value,
    date: date.value,
    programId: programId.value,
    workoutId: workoutId.value,
    lap: lap.value,
    entries,
  };
  return { ok: true, document };
}

export function check(payload: unknown): CheckResult {
  if (!isRecord(payload)) return fail("payload", "expected an object");
  if (payload.version !== FORMAT_VERSION) return fail("version", `expected ${FORMAT_VERSION}`);
  if ("workouts" in payload || "exercises" in payload) return checkProgram(payload);
  if ("entries" in payload || "programId" in payload) return checkLog(payload);
  return fail("workouts", "expected a Program's workouts or a Log's entries");
}
