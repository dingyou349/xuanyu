import { createHash } from "node:crypto";
import { expect } from "vitest";
import source from "../fixtures/eastasia-zhufang-v314-source.json";
import owned from "../fixtures/zeri-owned-source-adaptations.json";
import v316 from "../fixtures/zeri-v316-bazi-source-adaptations.json";

type OwnedAdaptation = {
  sourceCommit?: string;
  beforeSha256: string;
  afterSha256: string;
  changes: Array<{ start: number; end: number; before: string; after: string }>;
};

const adaptations = owned.files as Record<string, OwnedAdaptation>;
const current = owned.v315.files as Record<string, OwnedAdaptation>;
const baziV316 = v316.files as Record<string, OwnedAdaptation>;
const sha = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

/** Reverse the exact Git-recorded app-owned edits before earlier source layers. */
export function restoreOwnedZeriSource(bytes: Buffer, name: string): Buffer {
  for (const adaptation of [baziV316[name], current[name], adaptations[name]].filter(Boolean)) {
    expect(sha(bytes), `${name} reviewed app-owned adaptation`).toBe(adaptation.afterSha256);
    for (const edit of [...adaptation.changes].reverse()) {
      expect(bytes.subarray(edit.start, edit.end).equals(Buffer.from(edit.after, "base64")), `${name} exact adapter edit`).toBe(true);
      bytes = Buffer.concat([bytes.subarray(0, edit.start), Buffer.from(edit.before, "base64"), bytes.subarray(edit.end)]);
    }
    expect(sha(bytes), `${name} restores the historical source`).toBe(adaptation.beforeSha256);
  }
  return bytes;
}

/** Restore shared solar-time edits once, then the earlier 3.14 Bazi facts. */
export function restoreBaziV314Source(bytes: Buffer): Buffer {
  const name = "baziLunarLocal.js";
  const bazi = source.bazi;
  const solar = bazi.sharedSolarTimeAdaptation;
  const adaptation = adaptations[name];
  expect(adaptation, "shared solar-time adaptation record").toBeDefined();
  expect(adaptation.sourceCommit, "shared solar-time commit").toBe(solar.commit);
  expect(adaptation.afterSha256, "3.14 current Bazi hash").toBe(bazi.updatedSha256);
  expect(adaptation.beforeSha256, "3.14 facts layer hash").toBe(solar.priorPortedSha256);
  bytes = restoreOwnedZeriSource(bytes, name);

  let text = bytes.toString("utf8");
  expect(text.split(bazi.inserted).length - 1, "3.14 exact reference facts block").toBe(1);
  text = text.replace(bazi.inserted, "");
  for (const operation of [...bazi.substitutions].reverse()) {
    expect(text.split(operation.to).length - 1, "reversible Bazi facts adaptation").toBe(1);
    text = text.replace(operation.to, operation.from);
  }
  bytes = Buffer.from(text, "utf8");
  expect(sha(bytes), "3.14 layer restores previous Bazi bytes").toBe(bazi.beforeSha256);
  return bytes;
}
