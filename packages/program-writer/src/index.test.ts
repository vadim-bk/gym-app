import { check, sampleLog } from "@gym/core";
import { expect, it } from "vitest";
import { sharedFormatVersion } from "./index.js";

it("imports the shared format and accepts the sample Log record", () => {
  expect(sharedFormatVersion).toBe(1);
  expect(check(sampleLog).ok).toBe(true);
});
