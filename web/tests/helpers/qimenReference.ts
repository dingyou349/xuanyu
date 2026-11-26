import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { calcDunJia } from "../../src/platform/qimen/DunJiaCalc";

export const qimenReferenceDigest = (value: Buffer | string) => createHash("sha256").update(value).digest("hex");

const archive = readFileSync("../rust/horosa-qimen/test-data/qimen-all-families-original-module-oracle.json.gz");
export const currentQimenReference = JSON.parse(gunzipSync(readFileSync("tests/fixtures/qimen-module-v315-reference.json.gz")).toString("utf8")) as {
  tag: string;
  commit: string;
  historicalSha256: string;
  cases: Array<{ id: number; pan: string; text: string }>;
};
if (currentQimenReference.tag !== "v3.15.0" || currentQimenReference.commit !== "b4c252f0d8aa7844c2983baf4bc727f72e2670fc"
    || currentQimenReference.historicalSha256 !== qimenReferenceDigest(archive)) {
  throw Error("The Qimen v3.15 recording must be paired with the recorded inputs");
}

const byId = new Map(currentQimenReference.cases.map(row => [row.id, row]));
export const qimenReferenceCases = JSON.parse(gunzipSync(archive).toString("utf8"));

export function currentQimenReferenceCase({ id, inputs }: { id: number; inputs: {
  date: string; time: string; options: Record<string, unknown>; nongli: unknown; context: unknown;
} }) {
  const expected = byId.get(id);
  if (!expected) throw Error("Missing Qimen v3.15 case " + id);
  const { date, time, options, nongli, context } = inputs;
  const fields = { date: { value: { format: () => date } }, time: { value: { format: () => time } }, zone: { value: "+08:00" } };
  const replay = { ...options, after23NewDay: options.after23NewDay ?? options.daySwitch ?? 0,
    lateZiHourUseNextDay: options.lateZiHourUseNextDay ?? 1 };
  return { pan: calcDunJia(fields, nongli, replay, context), expected };
}
