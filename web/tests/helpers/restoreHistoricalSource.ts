import { createHash } from "node:crypto";

type Migration = {
  beforeSha256: string;
  afterSha256: string;
  operations: Array<{ op: string; from: string; to: string; count: number }>;
};

/** Reverse the documented release changes before checking a historical source oracle. */
export function restoreHistoricalSource(bytes: Buffer, migration: Migration, label: string): string {
  const sha256 = (value: Buffer | string) => createHash("sha256").update(value).digest("hex");
  if (sha256(bytes) !== migration.afterSha256) throw new Error(`${label}: current source hash differs from the recorded migration`);
  let text = bytes.toString("utf8");
  for (const op of [...migration.operations].reverse()) {
    if (op.op !== "sub" || !op.to || text.split(op.to).length - 1 !== op.count) {
      throw new Error(`${label}: cannot reverse a recorded substitution`);
    }
    text = text.split(op.to).join(op.from);
  }
  if (sha256(text) !== migration.beforeSha256) throw new Error(`${label}: restored historical source hash differs`);
  return text;
}
