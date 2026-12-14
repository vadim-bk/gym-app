import { expect, it } from "vitest";
import { weightStepsAt } from "./index.js";

it("steps dumbbells by 1 kg up to 10 kg and by 2 kg above", () => {
  const dumbbell = { equipment: "dumbbell" as const };

  expect(weightStepsAt(dumbbell, 8)).toEqual({ up: 1, down: 1 });
  expect(weightStepsAt(dumbbell, 10)).toEqual({ up: 2, down: 1 });
  expect(weightStepsAt(dumbbell, 12)).toEqual({ up: 2, down: 2 });
});

it("uses one default step for every other equipment type", () => {
  expect(weightStepsAt({ equipment: "barbell" }, 20)).toEqual({ up: 2.5, down: 2.5 });
  expect(weightStepsAt({ equipment: "smith" }, 20)).toEqual({ up: 2.5, down: 2.5 });
  expect(weightStepsAt({ equipment: "plate-loaded" }, 80)).toEqual({ up: 2.5, down: 2.5 });
  expect(weightStepsAt({ equipment: "pin-stack" }, 40)).toEqual({ up: 5, down: 5 });
  expect(weightStepsAt({ equipment: "cable" }, 5)).toEqual({ up: 2.5, down: 2.5 });
  expect(weightStepsAt({ equipment: "bodyweight" }, 0)).toEqual({ up: 2.5, down: 2.5 });
  expect(weightStepsAt({ equipment: "assisted" }, 30)).toEqual({ up: 5, down: 5 });
});

it("lets an Exercise override its equipment step", () => {
  expect(
    weightStepsAt({ equipment: "dumbbell", weightStep: { kind: "fixed", kilograms: 2.5 } }, 8),
  ).toEqual({ up: 2.5, down: 2.5 });
});
