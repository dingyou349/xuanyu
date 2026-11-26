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

export async function loadElectionReferenceCases() {
  const groups = await Promise.all(electionReferenceRecordings.map(async recording => {
    const file = new URL("../../rust/horosa-contract/test-data/" + recording.file, import.meta.url);
    const bytes = await readFile(file);
    assert.equal(createHash("sha256").update(bytes).digest("hex"), recording.sha256, recording.file);
    const { cases } = JSON.parse(gunzipSync(bytes));
    assert.equal(cases.length, recording.count, recording.file);
    return cases;
  }));
  const cases = groups.flat();
  assert.equal(new Set(cases.map(row => row.id)).size, cases.length, "duplicate election fixture IDs");
  return cases;
}
