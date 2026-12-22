import { createHash } from "node:crypto";
import path from "node:path";
import manifest from "../fixtures/v3161-source-adaptations.json";
import manifestV3170 from "../fixtures/v3170-source-adaptations.json";

type ByteDelta = {
  referenceCommit: string;
  upstreamSource: string;
  upstreamSha256: string;
  beforeSha256: string;
  afterSha256: string;
  changes: Array<{ start: number; end: number; before: string; after: string }>;
};

const records = manifest.files as Record<string, ByteDelta>;
const recordsV3170 = manifestV3170.files as Record<string, ByteDelta>;
const afterDisplayRecords = (manifest.afterDisplayFiles ?? {}) as Record<string, ByteDelta>;
const sha = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

function reverseRecord(bytes: Buffer, file: string, table: Record<string, ByteDelta>, label = "v3.16.1"): Buffer {
  const relative = path.isAbsolute(file) ? path.relative(process.cwd(), file) : file;
  const normalized = relative.replaceAll("\\", "/");
  const key = normalized.startsWith("web/") ? normalized : `web/${normalized}`;
  const record = table[key];
  if (!record || sha(bytes) === record.beforeSha256) return bytes;
  if (sha(bytes) !== record.afterSha256) {
    throw new Error(`${key}: source differs from recorded Horosa ${label} (${record.referenceCommit}) sync bytes`);
  }
  let restored = bytes;
  for (const edit of [...record.changes].reverse()) {
    const after = Buffer.from(edit.after, "base64");
    if (!restored.subarray(edit.start, edit.end).equals(after)) {
      throw new Error(`${key}: ${label} sync edit slice cannot be reversed`);
    }
    restored = Buffer.concat([
      restored.subarray(0, edit.start),
      Buffer.from(edit.before, "base64"),
      restored.subarray(edit.end),
    ]);
  }
  if (sha(restored) !== record.beforeSha256) {
    throw new Error(`${key}: restored baseline hash mismatch after reversing ${label} sync`);
  }
  return restored;
}

/** Reverse exact byte-level Horosa v3.17.0 (`04345656`) sync edits back to the v3.16.1 chain. */
export function restoreV3170Source(bytes: Buffer, file: string): Buffer {
  return reverseRecord(bytes, file, recordsV3170, "v3.17.0");
}

/**
 * Reverse v3.17.0 sync edits when the input bytes are still at the on-disk v3.17.0 hash.
 * Used by `restoreProjectDisplaySource` so callers that already ran `restoreV3161Source`
 * (which already unwound both v3.17.0 and v3.16.1) do not fail trying to re-unwind v3.17.0.
 */
export function restoreV3170IfAtTip(bytes: Buffer, file: string): Buffer {
  const relative = path.isAbsolute(file) ? path.relative(process.cwd(), file) : file;
  const normalized = relative.replaceAll("\\", "/");
  const key = normalized.startsWith("web/") ? normalized : `web/${normalized}`;
  const record = recordsV3170[key];
  if (!record || sha(bytes) !== record.afterSha256) return bytes;
  return reverseRecord(bytes, file, recordsV3170, "v3.17.0");
}

/** Reverse exact byte-level Horosa v3.17.0 + v3.16.0/v3.16.1 sync edits back to the recorded chain. */
export function restoreV3161Source(bytes: Buffer, file: string): Buffer {
  return reverseRecord(restoreV3170Source(bytes, file), file, records, "v3.16.1");
}

/** Reverse exact `af4264b71` (v3.16.0) deltas whose `6a9a7eb98` display edits sit chronologically on top. */
export function restoreV3160AfterDisplaySource(bytes: Buffer, file: string): Buffer {
  return reverseRecord(bytes, file, afterDisplayRecords, "v3.16.0");
}
