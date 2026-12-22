import { createHash } from "node:crypto";
import path from "node:path";
import manifest from "../fixtures/project-display-source-adaptations.json";
import { restoreV3170IfAtTip } from "./restoreV3161Source";

type Adaptation = {
  beforeSha256: string;
  afterSha256: string;
  operations: Array<{ start: number; from: string; to: string }>;
};
const records = manifest.files as Record<string, Adaptation>;
const sha = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

/** Undo only the frozen display edits, retaining all historical oracle hashes. */
export function restoreProjectDisplaySource(bytes: Buffer, file: string): Buffer {
  const baselineBytes = restoreV3170IfAtTip(bytes, file);
  const relative = path.isAbsolute(file) ? path.relative(process.cwd(), file) : file;
  const normalized = relative.replaceAll("\\", "/");
  const key = normalized.startsWith("web/") ? normalized : `web/${normalized}`;
  const record = records[key];
  if (!record || sha(baselineBytes) === record.beforeSha256) return baselineBytes;
  if (sha(baselineBytes) !== record.afterSha256) throw new Error(`${key}: source differs from the recorded display adaptation`);
  let restored = baselineBytes;
  for (const edit of [...record.operations].reverse()) {
    const after = Buffer.from(edit.to);
    if (!restored.subarray(edit.start, edit.start + after.length).equals(after)) {
      throw new Error(`${key}: display edit cannot be reversed`);
    }
    restored = Buffer.concat([restored.subarray(0, edit.start), Buffer.from(edit.from), restored.subarray(edit.start + after.length)]);
  }
  if (sha(restored) !== record.beforeSha256) throw new Error(`${key}: historical source hash differs after restoring display edits`);
  return restored;
}

const removedGlyphs = new Set(manifest.removedDisplayGlyphs);

/** The source hash gate separately freezes where these display edits occurred. */
export function withoutRecordedDisplayGlyphs<T>(value: T): T {
  const visit = (item: unknown): unknown => {
    if (typeof item === "string") return Array.from(item).filter(char => !removedGlyphs.has(char)).join("");
    if (Array.isArray(item)) return item.map(visit);
    if (item && typeof item === "object") return Object.fromEntries(Object.entries(item).map(([key, child]) => [key, visit(child)]));
    return item;
  };
  return visit(value) as T;
}
