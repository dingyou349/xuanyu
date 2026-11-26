import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import oracle from "./fixtures/liureng-original-source-oracle.json";
import { restoreProjectDisplaySource } from "./helpers/restoreProjectDisplaySource";

const file = "src/platform/liureng/ChuangChart.js";

it("restores the recorded comment cleanup to the unchanged original source digest", () => {
  const restored = restoreProjectDisplaySource(readFileSync(file), file);
  expect(createHash("sha256").update(restored).digest("hex")).toBe(oracle.meta.normalizedFiles["ChuangChart.js"]);
});

it("rejects source drift instead of accepting a new digest as a display change", () => {
  const changed = Buffer.from(readFileSync(file));
  changed[0] ^= 1;
  expect(() => restoreProjectDisplaySource(changed, file)).toThrow("source differs from the recorded display adaptation");
});

it("leaves unregistered files untouched for their existing source checks", () => {
  const input = Buffer.from("a new algorithm");
  expect(restoreProjectDisplaySource(input, "src/platform/unregistered.js")).toEqual(input);
});
