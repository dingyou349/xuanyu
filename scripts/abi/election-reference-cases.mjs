import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";

export const electionReferenceRecordings = Object.freeze([
  {
    file: "technique-http-python-scans-final.json.gz",
    sha256: "8a74fee285afb0fbd1102bfea5514d9804e86531d2ca4f61c46bd9170a844159",
    count: 657,
  },
  {
    file: "technique-http-python-scans-historical-types.json.gz",
    sha256: "f2f203b88a8ebfd2b2e56b61f06942fdae298264937439242bb7be7ef9664898",
    count: 84,
  },
]);

export const electionReferenceV316Delta = Object.freeze({
  file: "technique-http-python-scans-v316-delta.json",
  sha256: "651aec72ec591a6fc0a54684d4f5f584f696559bd4170f7fa52838d5887a93a2",
  count: 10,
});

export const electionReferenceV317Delta = Object.freeze({
  file: "technique-http-python-scans-v317-delta.json",
  sha256: "8c736cde4141ac610e2d7e302f0c09727aeb304df056546d04e029127635f6c1",
  count: 2,
});

export async function loadElectionReferenceCases() {
  const groups = await Promise.all(electionReferenceRecordings.map(async recording => {
    const file = new URL("../../rust/xuanyu-contract/test-data/" + recording.file, import.meta.url);
    const bytes = await readFile(file);
    assert.equal(createHash("sha256").update(bytes).digest("hex"), recording.sha256, recording.file);
    const { cases } = JSON.parse(gunzipSync(bytes));
    assert.equal(cases.length, recording.count, recording.file);
    return cases;
  }));
  const cases = groups.flat();
  const byId = new Map(cases.map((row, index) => [row.id, index]));
  for (const delta of [electionReferenceV316Delta, electionReferenceV317Delta]) {
    const deltaUrl = new URL("../../rust/xuanyu-contract/test-data/" + delta.file, import.meta.url);
    const deltaBytes = await readFile(deltaUrl);
    assert.equal(
      createHash("sha256").update(deltaBytes).digest("hex"),
      delta.sha256,
      delta.file,
    );
    const { cases: deltaCases } = JSON.parse(deltaBytes.toString("utf8"));
    assert.equal(deltaCases.length, delta.count, delta.file);
    for (const patch of deltaCases) {
      const index = byId.get(patch.id);
      assert.notEqual(index, undefined, `missing base case for delta ${patch.id}`);
      assert.equal(cases[index].endpoint, patch.endpoint, patch.id);
      assert.equal(cases[index].requestText, patch.requestText, patch.id);
      cases[index] = patch;
    }
  }
  assert.equal(new Set(cases.map(row => row.id)).size, cases.length, "duplicate election fixture IDs");
  return cases;
}
