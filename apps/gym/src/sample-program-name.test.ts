import { expect, it } from "vitest";
import { sampleProgramName } from "./sample-program-name.js";

it("reads the shared sample Program", () => {
  expect(sampleProgramName()).toBe("Програма 1");
});
