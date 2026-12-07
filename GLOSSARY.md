# Gym Coach

A personal tool for one lifter: it writes the next training cycle and walks him through each session in the gym, recording what he actually lifted.

## Language

**Program** (Програма):
A full training cycle from a trainer or the Program Writer: an ordered list of Workouts done one after another whatever the weekday, such as eight Workouts alternating between A and B.
_Avoid_: Plan, monthly plan, weekly plan

**Workout** (Тренування):
One session of a Program, such as Workout A.
_Avoid_: Day, session, training

**Exercise** (Вправа):
One movement on one piece of equipment, so the same weight means the same load. Different wording is only another name for it, while another implement, machine, grip or handle makes a different Exercise.
_Avoid_: Movement, lift, variation

**Prescription** (Призначення):
What a Program says to do for one Exercise in a Workout: sets, reps and weight.
_Avoid_: Target, suggestion, plan

**Working set** (Робочий підхід):
A set of an exercise that counts toward progress and weekly volume.
_Avoid_: Main set, real set

**Weight step** (Крок ваги):
The smallest change of weight that exists for an Exercise in his gym, such as the next dumbbell or the next pin on a stack.
_Avoid_: Increment, jump

**Stall** (Застій):
An Exercise that went a whole Program without beating its best earlier result, neither by weight nor by reps.
_Avoid_: Plateau, stuck lift

**Deload** (Розвантаження):
Lighter Workouts, with about half the usual sets, that shed fatigue after several main Exercises stall.
_Avoid_: Rest week, light week, deload week

**Warm-up set** (Розминочний підхід):
A lighter set before an exercise's working sets that prepares for them. It does not count toward progress.
_Avoid_: Prep set

**Substitution** (Заміна):
An exercise the lifter does in place of the prescribed one, in a single Workout.
_Avoid_: Swap, replacement (a trainer changing a Prescription from one week to the next is just a different Prescription)

**Deviation** (Відхилення):
A difference between a Prescription and what the lifter did in a Workout: other weight or reps, a skipped set or exercise, or a Substitution.
_Avoid_: Change, mistake, edit

**Log** (Журнал):
The record of what the lifter actually did in each set: weight and reps.
_Avoid_: History, results, workout history

**Gym app** (Застосунок для залу):
What the lifter uses on his iPhone during a Workout: it shows the next Workout of his Program and records what he did into the Log.
_Avoid_: Tracker, workout app, PWA

**Program Writer** (Автор програм):
The skill that writes the next Program from the Athlete profile, the Log and the training rules, and checks it before the lifter trains on it.
_Avoid_: AI, generator, planner

**Program review** (Огляд програми):
What the Program Writer shows before a new Program is used: both Workouts, weekly sets per muscle against the target, what changed and why, and any warnings. A Program is used only after the lifter approves its review.
_Avoid_: Preview, report, summary

**Athlete profile** (Профіль атлета):
What the Program Writer knows about the lifter beyond the Log: his goal, priority muscles, limits such as injuries, weekly schedule and preferences.
_Avoid_: Questionnaire, settings, user profile

**Exercise hint** (Підказка до вправи):
A short reminder attached to an Exercise, a simple schematic plus two or three lines on what to watch, so the lifter can tell which Exercise a name means. It reminds, it does not teach technique.
_Avoid_: Instruction, tutorial, info

**Schematic** (Схема):
The line drawing in an Exercise hint, showing the start and the end of the movement on its equipment. It may show a similar Exercise instead, with a caption saying what differs.
_Avoid_: Picture, image, illustration
