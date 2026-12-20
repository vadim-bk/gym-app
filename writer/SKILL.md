---
name: program-writer
description: Write the next training Program after a Program's last Workout by pulling the Log, running check-in, generating the report, writing the 8-Workout A/B Program, passing hard checks, presenting the Ukrainian Program review, and pushing on approval. Update writer/athlete-profile.md with a dated entry whenever the lifter reports a schedule, injury, or goal change between Programs.
---

# Program Writer

Instructions in this file are English. Every sentence you say to the lifter is Ukrainian. Exercise names, notes, hints, and the Program review are Ukrainian. Code and these instructions stay English.

Code computes. You choose Exercises, rotation, order inside each Workout, notes, and how sets spread across Exercises, then you write the Program file. Never set a weight or a weekly volume yourself.

Run every command from the repository root. This skill uses only the repo scripts and files; it does not depend on tools that exist only in Claude Code.

## When to use

1. After a Program's last Workout, write the next Program. Follow the nine steps below in order.
2. Between Programs, when the lifter reports a schedule, injury, or goal change, update `writer/athlete-profile.md` with a dated entry and stop. Do not pull, write, or push a Program unless he also asks to write the next Program.

## Between Programs: Athlete profile

When he reports a change to schedule, injuries, equipment, or goal:

- Edit the matching section in `writer/athlete-profile.md`.
- Append `- YYYY-MM-DD: <summary>` under `## Changes`.
- Confirm the update in Ukrainian.

## Write the next Program

1. **Pull**: Run `pnpm --filter @gym/program-writer pull`. If the command exits non-zero, stop. A missing or rejected `GYM_DEVICE_KEY` is a stop. Tell him in Ukrainian that the Log could not be pulled.

2. **Lap check**: Run `pnpm --filter @gym/program-writer lap`. If it exits `1`, show its exact Ukrainian output (`На Mac немає <N>-го Тренування з кола <lap>. Треба відкрити застосунок на телефоні з інтернетом.`) and stop. Continue only if the lifter explicitly says to run anyway, then run `pnpm --filter @gym/program-writer lap -- --anyway`.

3. **Check-in**: Ask these three questions in Ukrainian and wait for his reply after each:
   - `Чи змінилось щось у графіку, травмі чи цілі?`
   - `Як пройшла ця програма: що сподобалось і що ні?`
   - For each Exercise in `writer/log.json` with `unchecked: true` and no `mapsTo`: propose the closest match from `writer/catalogue.json` and ask `Це <назва>, чи нова вправа?`

4. **Update profile and catalogue**:
   - When the lifter reports any change to schedule, injuries, equipment, or goal, update the relevant bullet in `writer/athlete-profile.md` and append `- YYYY-MM-DD: <summary>` under `## Changes`.
   - For each unchecked Exercise: if it is not already in `writer/catalogue.json`, copy the unchecked record there first. If he confirms a match, set `mapsTo: "<catalogueId>"` on that Exercise in `writer/catalogue.json` and leave `unchecked: true`. If he keeps it as a new Exercise, add a full catalogue entry (`id`, Ukrainian `name`, `otherNames`, `equipment`, `kind`, `primaryMuscle`, `helperMuscles`, `muscleGroup`, `perSide`, `kneeBanned`, `repsOnly`, `unchecked: false`, `hint`, and a `schematic` picked from `writer/everkinetic-index.json` with a `caption` when the drawing is close, or no `schematic`) and map the unchecked record to it with `mapsTo`. Use only equipment listed in the Athlete profile. Never generate a drawing.

5. **Report**: Run `pnpm --filter @gym/program-writer report`. Read `writer/report.json`. Never invent weights or weekly set steps: every Exercise's first-Workout weight comes from `firstWeight` (or `restartWeight` when a stalled Exercise is kept) and every muscle's set addition comes from `volumeStep`.

6. **Write the Program**: Read `writer/athlete-profile.md`, `writer/rules.md`, and the style samples `writer/samples/trainer-program.md` and `writer/samples/fitnessfeel.md`. Write the new `ProgramDocument` JSON (`writer/programs/<id>.json`) with 8 Workouts (`A, B, A, B, A, B, A, B`), exact weight × reps on each Exercise's first Workout in the Program and rep ranges with `weight: null` on later Workouts, `mainExercise: true` on the 6 movement-pattern compounds, 1–2 rotated accessories per muscle, 1–2 warm-up groups on the first 1–2 compounds, and Ukrainian notes/effort cues in the trainer's style.

   Follow `writer/rules.md` as written. On top of the hard checks:
   - A and B open with different upper-body compounds. 11 of the 14 Exercise places in a pair go to the upper body. Legs get one Exercise of about 3 sets in each Workout. Abs get 3–4 sets at the end of one Workout.
   - A Deload is due when `deloadDue` is true in the report. The first A and B then carry `deload: true`: same weight, half the sets, reps at the bottom of the range.
   - Keep each main compound for about 2 Programs. Replace it earlier on a Stall or a knee-pain reason. Replace any Exercise that caused knee pain.
   - Rotate 1–2 accessories per muscle, chosen from those not used recently. An Exercise stays the same across the Workouts of one Program.
   - No supersets unless he asked for them in check-in. Drop sets: up to 2 per Workout, only on the last set of an isolation Exercise on a machine or the cable crossover.
   - Ladders are free; each set's rep range sits inside the Exercise's range.
   - Effort: compounds 2–3 reps in reserve, isolation 1–2. The last set on a machine may go to failure. No planned failure on heavy free-weight compounds.
   - Push-ups at 20 reps across all sets are replaced by a harder Exercise.
   - No rest times and no added cardio.
   - Put every Exercise the Program uses in the Program's `exercises` array, copied from the catalogue.

7. **Hard checks loop**: Run `pnpm --filter @gym/program-writer check -- --program writer/programs/<id>.json`. If `failures` is non-empty, fix the Program JSON and re-run `check` until `failures` is empty (`[]`). Never show a Program to the lifter before `failures` is empty.

8. **Program review**: Present the review in Ukrainian under these six headings:
   - `Тренування A і B` — exercise by exercise, with sets, reps, weights, ladders marked (`драбинка`), and every first weight visible.
   - `Підходи за тиждень` — table of weekly fractional sets per muscle: target (`Ціль`), last Program (`Минула програма`), new Program (`Нова програма`).
   - `Що змінилось` — what changed and why (stalls, pain reasons, accessory rotation, volume steps, Deload).
   - `Скільки тренувань на тиждень виходило` — `workoutsPerWeek` from `writer/report.json`.
   - `Нові вправи` — each new Exercise outside the starting catalogue with its Ukrainian `hint`, drawing `pictureId` and `caption`, or `без малюнка`. He can accept or reject each before starting.
   - `Зауваження` — the soft-check `warnings` from `check`.

9. **Approval & Push**: If the lifter asks for any change (for example «заміни це», equal sets instead of a ladder, or rejecting a new Exercise), rewrite the Program and return to step 7 (`check`). Nothing reaches the backend until he approves. On his explicit OK, run `pnpm --filter @gym/program-writer push -- --program writer/programs/<id>.json`.
