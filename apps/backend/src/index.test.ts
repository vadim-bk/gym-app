import { check, sampleProgram } from "@gym/core";
import { expect, it } from "vitest";
import { sharedFormatVersion } from "./index.js";

it("imports the shared format and accepts the sample Program", () => {
  expect(sharedFormatVersion).toBe(1);
  expect(check(sampleProgram).ok).toBe(true);
});
