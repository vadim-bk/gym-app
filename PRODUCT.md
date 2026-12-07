# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Decided in `.scratch/gym-app/spec.md` (section "Platform") and `.scratch/gym-coach/issues/11-platform.md`, before any code exists:

- Gym app: a Home Screen web app (PWA) in React, TypeScript and Vite, with a service worker for offline use and IndexedDB behind one storage module. Opened once in Safari and added to the Home Screen of an iPhone on iOS 17 or newer.
- Backend: one Cloudflare Worker with a D1 database that serves both the site and the API at a free `workers.dev` address.
- One repository holds the app, the backend and the Program Writer's Node scripts, sharing one TypeScript description of the Program, Exercise and Log format.
- Tests: Vitest with Testing Library for the app, Cloudflare's Vitest integration for the Worker.
- $0: free tiers only, no Xcode, no Apple Developer Program, no native shell.

## Users

One person: the lifter, who is also the developer. 30 years old, trains on and off for 5-7 years, not a beginner. Strength Workouts on Tuesday and, when he can, on Saturday, always in the same fully equipped gym (SportLife, Rivne); swimming on Thursday is outside the app.

His job in the app: between sets, see what to do now and at what weight, and record only what went differently. He holds the phone in one hand between sets (confirmed). He did not report reading it from a distance, wearing gloves, or trouble with small text.

There is no other audience. No sign-in, no other users, no App Store. Anyone who opens the public link gets an empty app that cannot reach his data. The Program Writer on his Mac reads the Log through the backend, not through this UI.

## Product Purpose

The Gym app opens the next undone Workout of his current Program, with every Working set already filled in with today's target, and lets him change only the Deviations with as few presses as possible. One Finish press at the end saves the Workout. The Log it keeps must be honest, must survive a lost phone, and must be readable by the Program Writer when it writes the next Program.

It replaces scrolling a Program written as text in Telegram or on a FitnessFeel page, and an earlier app whose Log mostly recorded its own AI suggestions.

Success: a set that went as planned costs no press; a typical Deviation costs one or two; the Log records what he actually lifted; the record reaches the backend whenever there is internet.

## Positioning

- Targets come from a fixed next-weight rule (double progression on exact weight × reps per set), the same code the Program Writer runs, so the first weights written into a Program and the targets the app shows never disagree. No AI picks a weight.
- An untouched set means "done as shown", so he confirms nothing. Only a Deviation costs a press.
- The Log stores the pre-filled figure next to the actual one for every set, so an untouched set can always be told from a changed one. Honesty is built into the record, not left to discipline.
- "Next" follows the Program's order, never the weekday, so a skipped Saturday removes nothing.
- Only the phone writes the Log and only the Mac writes Programs, so nothing ever needs merging.

## Operating Context

- In the gym, between sets, phone in one hand. Workouts take 50-60 minutes with 5-7 exercises (each superset half counts as one).
- The signal in the gym may be weak or absent. The whole Workout must work offline; sending, updates and new Programs happen on a launch with internet.
- A new app version installs only on a launch with internet and never while a Workout is unfinished. A new Program becomes current only from the next Workout.
- The Program Writer runs on his Mac (Codex or Claude Code) after a Program's last Workout, pulls the Log from the backend, and pushes the next Program after he approves its Program review on the Mac. The app never shows a Program review.
- The device key is entered once, for example pasted from a note sent by AirDrop.
- Backups: automatic sending to the backend, plus "Зберегти файл" through the iOS Share sheet. "Відкрити файл" imports a Program file when the backend is down.

## Capabilities and Constraints

Surfaces in v1 (behaviour fixed by the spec; visual design is open and done during the build):

- Workout screen: a list of exercises with one open at a time (variant D of the prototype). An open exercise shows its name with "i" and "⋯", the Prescription line with the effort phrase, Warm-up sets as one compact line (shown, not logged), the "last time" line, notes as one shortened line, and one row per Working set with weight, reps and a skip/reset button. A drop is an extra row; a superset opens as one block. A Next button at the bottom moves to the next exercise. A closed exercise is one row: name and sets as weight × reps, with anything changed in another colour.
- Controls: a tap on reps takes one off, holding opens a number pad; a tap on weight offers two Weight steps down, two up and "other"; an empty weight opens the number pad at once; a changed weight carries over to the following untouched sets.
- "⋯" menu: Substitution (Prescription's alternatives, then same-muscle-group Exercises, never knee-banned ones, then a typed name) and skipping the whole exercise.
- "i" card: Exercise hint plus the Schematic as start and end frames side by side, with a one-line caption under a close drawing; hint only when there is no Schematic.
- Finish summary: changed exercises with what changed, untouched ones with "Change" and "Not done", a warning for a working set with no weight, and an optional pain reason with its place (knee, shoulder, elbow, lower back, other).
- Next launch after an unfinished Workout: one question, done or skipped.
- Home screen lines: last cloud save time, a warning after 3 days unsent or at once on a rejected key, "time for a new Program" after Workout 6 of 8, a one-time "new Program" line, and the grey credit line opening a credits page.
- Settings: device key, "Зберегти файл", "Відкрити файл". Restore on an empty app reports how many Workouts it restored and which comes next.
- Past Workouts: a plain list of date and label, each editable with the same controls. Low priority within v1.

Constraints:

- Nothing is asked during a Workout. Reasons are given only in the Finish summary.
- No haptic feedback: iOS Safari has no vibration API, so every press needs a visible response.
- Every change is saved on the phone the moment it is made.
- Kilograms only, as read off the equipment; what the figure means depends on the equipment type (one dumbbell, one cable side, barbell with its bar, plates only on Smith and plate-loaded machines, the gravitron's counterweight where lower is harder, added weight only on bodyweight work).
- No way to add an Exercise the Program does not have.
- The screen carries less text than the prototype did; he found every prototype variant too wordy.
- Out of scope for v1: rest timer, progress charts, reps in reserve, swimming, notifications, widgets, Apple Health and Watch, exercise videos, nutrition.

Terminology: UI text uses the terms in `GLOSSARY.md` with their Ukrainian names (Програма, Тренування, Вправа, Призначення, Робочий підхід, Розминочний підхід, Крок ваги, Заміна, Відхилення, Журнал, Розвантаження, Підказка до вправи, Схема) and avoids the words it lists under "Avoid".

Undecided:

- Which lines of an open exercise are always visible and which open on a tap.
- Screen Wake Lock to keep the screen on during a Workout: it works only from iOS 18.4, while the app supports iOS 17.
- The app's name and Home Screen icon.
- The Ukrainian wording of labels the spec names only in English ("Change", "Not done", "Next", "Finish", the skip and reset buttons).

## Brand Commitments

- Language: Ukrainian UI. Files, code and specs stay in English.
- Voice: impersonal and short (confirmed), as in the spec's fixed strings. No "ти" or "ви" address.
- Fixed strings from the spec: "Збережено в хмарі: <date and time>", "Зберегти файл", "Відкрити файл", "Нова програма: <name>", "Відновлено: <N> Тренування, наступне: <Workout> програми <name>", "Малюнки: Everkinetic, CC BY-SA 4.0", and a close drawing's caption in the form "На малюнку: блок, не важіль Hammer".
- Effort is a short phrase in his trainer's style, for example "щоб останні три повтори було складно", not a reps-in-reserve number.
- Schematics use one style: Everkinetic's line drawings, start and end side by side. Drawings made for the app follow that style.
- Name and icon: none yet. They will be chosen together during the build; iOS truncates the Home Screen name after about 12 characters.

## Evidence on Hand

- Behaviour reference: `.scratch/gym-coach/prototypes/workout-screen-prototype.html`, variant D (`?variant=D`), with its scripted six-step task. Its look is not a reference, and its amount of text is explicitly too much.
- Schematic contact sheet: `.scratch/gym-coach/prototypes/schematic-contact-sheet.html`.
- Everkinetic drawing set (about 10.7 MB, both frames, CC BY-SA 4.0, credit required on the public link, with a list of changed drawings), not yet in the repo. Of the 61 starting Exercises that can reach the screen, 43 get an exact drawing, 11 a close one with a caption, and 7 a drawing generated for the app.
- Real sample content: his trainer's Program in `.scratch/gym-coach/assets/trainer-program.md` (exercise names, weights, warm-ups, ladders).
- The starting list of 67 known Exercises will be written on the Mac by the Program Writer; it does not exist yet.
- Absent, and not to be fabricated: any Log data (the past-Workouts list and "last time" lines start empty, and the old Firestore archive is never shown or imported), an app name, an icon or logo.

## Product Principles

1. Untouched means done. A set that went as planned costs no press, and only a Deviation costs one.
2. Glance first. An open exercise shows what the next set needs; everything else is one tap away.
3. The Log never lies or guesses. A figure with no Program value and no history starts empty and asks; pre-filled and actual figures are kept side by side.
4. Nothing interrupts a Workout. No questions, no updates and no Program change until it is finished, and no signal is needed.
5. The Program is the plan. The app follows the Program Writer's Program and offers no way to add to it.

## Accessibility & Inclusion

- One-handed use between sets is the primary posture, so every control used during a Workout must work with one thumb.
- Text and figures must read at a glance in a moment between sets.
- With no haptics, every press must give an immediate visible response.
- No vision, glove or distance-reading needs were reported, and no formal standard was set.
