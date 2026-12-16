import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { gunzipSync } from "node:zlib";

const hash = bytes => createHash("sha256").update(bytes).digest("hex");
export const legacyV316Revision = "3c71f9d45a8d393ee18bfb9a300a5547b1f06b99";
const index = "scripts/audit/manifests/desktop-legacy-v316.json.gz";
const indexSha256 = "3ccfb3ba3b47e86c35653a17b51ee7629cf64c7446fd47fd4a3bd76c6cedd690";

export function loadDesktopLegacyV316(root) {
  function read(file, expected) {
    const bytes = readFileSync(resolve(root, file));
    assert.equal(hash(bytes), expected, `Desktop legacy source digest ${file}`);
    return JSON.parse(file.endsWith(".gz") ? gunzipSync(bytes) : bytes);
  }
  const manifest = read(index, indexSha256);
  assert.equal(manifest.referenceRevision, legacyV316Revision);
  assert.equal(Object.keys(manifest.cases).length, 780);
  const used = new Set();
  for (const folder of Object.values(manifest.witnesses)) {
    const reports = folder.reports.map((sha, i) => read(`${folder.path}/repetition-${i + 1}/report.json`, sha));
    for (const report of reports) {
      assert.equal(report.referenceRevision, legacyV316Revision);
      assert.equal(report.complete, true);
      assert.equal(report.faults, 0);
      assert.deepStrictEqual(report.identityBefore, report.identityAfter);
      assert.deepStrictEqual(report.snapshotBefore, report.snapshotAfter);
      assert.equal(report.snapshotBefore.javaSourceBuildVerified, true);
    }
    assert.deepStrictEqual(reports[0].snapshotBefore, reports[1].snapshotBefore);
    for (const kind of ["python", "java"]) {
      const [a, b] = reports.map(r => r.identityBefore[kind]);
      assert.ok(a.pid !== b.pid || a.startTicks !== b.startTicks, "Expected independent original instances");
    }
  }
  return {
    references: [{ file: index, sha256: indexSha256, commit: legacyV316Revision, count: 780 }],
    reference(id, kind, endpoint, request) {
      const caseInfo = manifest.cases[id];
      assert.ok(caseInfo && !used.has(id), `Missing or repeated v3.16 desktop legacy source ${id}`);
      const requestText = JSON.stringify(request);
      assert.equal(hash(requestText), caseInfo.requestSha256, `${id}: v3.16 legacy request bytes`);
      const folder = manifest.witnesses[caseInfo.witness];
      const row = read(`${folder.path}/repetition-1/responses/${String(caseInfo.index).padStart(5, "0")}.json.gz`,
        caseInfo.evidenceSha256);
      assert.equal(row.index, caseInfo.index);
      assert.equal(row.caseId, caseInfo.caseId);
      assert.equal(row.sourceId, caseInfo.sourceId);
      assert.equal(row.kind, kind);
      assert.equal(row.endpoint, endpoint);
      assert.equal(row.httpStatus, caseInfo.httpStatus);
      assert.equal(row.requestText, requestText);
      assert.equal(row.requestSha256, caseInfo.requestSha256);
      assert.equal(row.decodedSha256, caseInfo.decodedSha256);
      assert.equal(hash(row.decodedText), row.decodedSha256);
      assert.equal(hash(Buffer.from(row.rawBodyBase64, "base64")), row.rawBodySha256);
      used.add(id);
      return row;
    },
    verifyComplete() {
      assert.equal(used.size, Object.keys(manifest.cases).length, "Missing v3.16 desktop legacy expectations");
    },
  };
}
