# Training rules

Settled values for the Program Writer. Read them as written. Overrides from the Athlete profile are already applied, so do not reconcile these values against a research default.

## Muscle IDs

Canonical IDs for weekly volume. Use an ID as `primaryMuscle`, or list it in `helperMuscles`. `muscleGroup` stays the shared-format group: `chest`, `back`, `biceps`, `triceps`, `legs`, and `abs` match the ID. `side-delts`, `rear-delts`, and `front-delts` use `muscleGroup: "delts"`.

Priority (6), grown by the volume step until they reach their target: `chest`, `back`, `side-delts`, `rear-delts`, `biceps`, `triceps`.

Held steady: `legs`, `abs`.

`front-delts` is an additional primary or helper ID. It is trained as a helper on horizontal and vertical pushes, or via front raises. It is not a priority muscle and it has no growing weekly target.

Fractional working sets, used wherever a rule counts sets: the primary muscle counts 1, each helper muscle counts 0.5, working sets only. Drop sets are excluded. Warm-up sets are excluded.

## V1

Priority muscles (`chest`, `back`, `side-delts`, `rear-delts`, `biceps`, `triceps`) grow toward 12–16 weekly fractional working sets per A+B pair, then stop. Count a primary muscle as 1, each helper muscle as 0.5, working sets only, and exclude drop sets.

Basis: Pelland et al. 2025 tiers 11–18; ACSM 2026 diminishing returns past 18–20; Baz-Valle et al. 2022.

## V2

`legs` stay at 4–6 weekly working sets and `abs` stay at 2–4 weekly working sets. Neither grows.

Basis: Athlete profile override of the 6–8 research default.

## V3

The first Program starts near half the trainer's week: `chest` about 7–8 sets, `back` about 8, and `side-delts`, `rear-delts`, `biceps`, and `triceps` about 2 direct sets each.

Each new Program, per priority muscle, per A+B pair, adds:

- +4 sets when that muscle has fewer than 8 weekly sets;
- +2 sets when it has 8 or more;
- 0 when that muscle's main Exercise stalled;
- 0 for every muscle when the Program opens with a Deload.

A one-Workout week is not made up later. Volume goes down only through a Deload, or when he asks for less in the check-in.

Basis: Barsuhn et al. 2025; Enes et al. 2024; Program Writer volume step.

## V4

No muscle receives more than 8–10 fractional working sets in a single Workout. The hard ceiling is 10.

Basis: Remmert et al. 2025.

## V5

2–4 working sets per Exercise. Delt and arm isolation (`side-delts`, `rear-delts`, `biceps`, `triceps` with `kind: "isolation"`) may use 2–5 working sets when a 5th set is needed to fit the volume target within 5–7 Exercises. Compounds stay at 2–4 sets. When a target still does not fit, it stops there, and the Program review says so.

Basis: ACSM 2026; Program shape fit rule.

## F1

Every priority muscle (`chest`, `back`, `side-delts`, `rear-delts`, `biceps`, `triceps`) is trained in both Workout A and Workout B, directly (`primaryMuscle`) or as a compound helper (`helperMuscles`).

Basis: the A/B queue keeps a 1-Workout week hitting every priority muscle.

## F2

`legs` are trained in both Workout A and Workout B: 1 Exercise of about 3 sets in each. `abs` are trained at the end of one of the two Workouts, 3–4 sets.

Basis: Athlete profile.

## F3

A Program is 8 Workouts alternating A and B (`A, B, A, B, A, B, A, B`). Each Workout is written out in full. Of the up to 14 Exercise slots in an A+B pair, 11 go to the upper body, 2 to legs (1 per Workout), and 1 to abs.

Basis: Schoenfeld et al. 2019; Program shape decision.

## L1

Compounds use 8–15 reps (`reps` in `8..15`). There is no 4–6 heavy strength slot.

Basis: Athlete profile; equal hypertrophy across 6–30 reps near failure.

## L2

Isolation uses 12–20 reps (`reps` in `12..20`, or up to 20 for `repsOnly` push-ups). No working set ever uses fewer than 8 reps.

Basis: Athlete profile.

## L3

In each Exercise's first Workout in a Program, working sets carry exact `weight` and `reps` from the report's `firstWeight` or `restartWeight`. In later Workouts of that Program, working sets carry `reps` as a `{"min", "max"}` range and `weight: null`, so the app computes targets from the Log via `nextWeight`.

Basis: ACSM 2009 double progression; `@gym/core`.

## L4

Compound working sets prescribe 2–3 reps in reserve: `{"kind": "rir", "min": 2, "max": 3}`.

Basis: the trainer's effort cue; Refalo et al. 2024; Robinson et al. 2024.

## L5

Isolation working sets prescribe 1–2 reps in reserve: `{"kind": "rir", "min": 1, "max": 2}`. The last working set on a machine (`pin-stack`, `plate-loaded`, `cable`) may prescribe `{"kind": "to-failure"}`.

Basis: the trainer's effort cue; Robinson et al. 2024.

## L6

Never prescribe `{"kind": "to-failure"}` on free-weight (`barbell`, `dumbbell`, `bodyweight`) or Smith compounds.

Basis: Refalo et al. 2022; joint and recovery safety.

## L7

Reps in reserve are not recorded in the Log. `effort` lives only on working `SetGroup` objects in the Program.

Basis: Halperin et al. 2022; Gym app v1 scope.

## L8

Ladders (multiple 1-set working groups with descending or ascending rep targets inside the Exercise's rep range) are used freely. Mark each ladder in the Program review so the lifter can ask for equal sets instead. There is no mandatory heavy or light Workout.

Basis: Moesgaard et al. 2022; trainer style.

## R1

No rest times are written into a Program for compounds. The lifter paces rest himself.

Basis: out of scope for v1.

## R2

No rest times are written into a Program for isolation.

Basis: out of scope for v1.

## R3

No supersets. Omit `superset` unless the lifter asks for them during check-in.

Basis: Zhang et al. 2025; busy gym equipment.

## R4

Never pair two Exercises for the same muscle group in a superset.

Basis: Zhang et al. 2025.

## R5

At most 2 drop sets (`drops`) per Workout. Place them only on the last working set of an isolation Exercise on a machine (`pin-stack`, `plate-loaded`) or `cable`.

Basis: Sødal et al. 2023; Havers et al. 2026; Program Writer spec.

## R6

The first 1–2 compound Exercises of each Workout get 1–2 warm-up set groups (`role: "warm-up"`), for example `1×15–20` and `1×10–12`, with `weight: null` so the app computes warm-up weights from today's working weight.

Basis: Iversen et al. 2021.

## E1

Workout A and Workout B together cover all six movement patterns: `horizontal-push`, `horizontal-pull`, `vertical-push`, `vertical-pull`, `leg-press`, `hip-hinge`. Never prescribe any Exercise with `kneeBanned: true`.

Basis: Iversen et al. 2021; ACSM 2026; knee meniscus rule.

## E2

`side-delts`, `rear-delts`, `biceps`, and `triceps` each get direct Exercises in the A+B pair, not only helper credit from compounds.

Basis: Pelland et al. 2025 fractional counting.

## E3

Exercise hints assume a full, pain-free range of motion.

Basis: Pallarés et al. 2021; ACSM 2026.

## E4

Including a stretched-position Exercise per priority muscle is optional. Examples: incline curl, overhead triceps extension, cable fly, Romanian deadlift.

Basis: Kassiano et al. 2023; Maeo et al. 2023; Varovic et al. 2025.

## E5

Each Workout opens with an upper-body compound, followed by the remaining compounds, then isolation Exercises, with `abs` at the end.

Basis: Nunes et al. 2021.

## E6

Workout A and Workout B open with different upper-body compounds.

Basis: Nunes et al. 2021.

## P1

Working set counts stay fixed across normal Workouts inside a Program. Load and reps progress via `nextWeight` in `@gym/core`. When push-ups (`repsOnly: true`) reach 20 reps across all working sets, the next Program prescribes a weighted chest Exercise.

Basis: ACSM 2009; Barsuhn et al. 2025.

## P2

Every load change uses the Exercise's Weight step in `@gym/core` (`DEFAULT_WEIGHT_STEPS` or `exercise.weightStep`), never a percentage of the current weight.

Basis: ACSM 2009.

## P3

A Deload is reactive only. It is due when 3 or more main Exercises (`mainExercise: true`) stalled in the previous Program. There are no calendar deloads.

Basis: Rogerson et al. 2024; Coleman et al. 2024.

## P4

When a Deload is due, Workouts 1 and 2 of the 8 Workouts (the first A and the first B) carry `deload: true`. They keep the same Exercises and working weights as the normal A and B, halve the working sets per Prescription (`Math.max(1, Math.round(normalSets / 2))`), put reps at the bottom of each set's range, and set effort to `{"kind": "rir", "min": 4, "max": 5}`.

Basis: Program Writer Deload rule.

## P5

Exactly one compound per movement pattern (`horizontal-push`, `horizontal-pull`, `vertical-push`, `vertical-pull`, `leg-press`, `hip-hinge`) is marked `mainExercise: true` across A and B. Keep it for about 2 Programs. On a Stall, or on a logged knee-pain reason, the next Program uses a different Exercise sooner. An Exercise that caused knee pain gets a different Exercise in the next Program in any case.

Basis: Kassiano et al. 2022.

## P6

1–2 accessory Exercises per muscle rotate between Programs. Prefer catalogue Exercises not used in the most recent Program. An Exercise stays the same across the Workouts of one Program.

Basis: Kassiano et al. 2022; Baz-Valle et al. 2019.

## C1

Off. The Program Writer prescribes no cardio, because Thursday swimming covers aerobic work.

Basis: Schumann et al. 2022; WHO 2020.
