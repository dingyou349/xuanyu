import { strict as assert } from "node:assert";
import test from "node:test";
import { parseTimingArgs, summarizeReport } from "../test-timing.mjs";

test("timing arguments require an explicit selection and valid repeat and worker counts", () => {
  assert.deepEqual(parseTimingArgs(["--repeat", "2", "--workers", "3", "--", "tests/ai.test.tsx", "--bail=1"]), {
    repeat: 2, workers: 3, top: 10, vitestArgs: ["tests/ai.test.tsx", "--bail=1"],
  });
  for (const args of [[], ["--", "--bail=1"], ["--repeat", "0", "--", "tests/foo.test.ts"],
    ["--workers", "-1", "--", "tests/foo.test.ts"], ["--", "tests/foo.test.ts", "--reporter=json"],
    ["--", "tests/foo.test.ts", "--watch"], ["--", "tests/foo.test.ts", "-w"],
    ["--", "tests/foo.test.ts", "--mergeReports=folder"], ["--", "tests/foo.test.ts", "--retry=1"],
    ["--", "tests/foo.test.ts", "--update"], ["--", "tests/foo.test.ts", "-u"],
    ["--", "tests/foo.test.ts", "--dangerouslyIgnoreUnhandledErrors"]]) {
    assert.throws(() => parseTimingArgs(args));
  }
});

test("report summaries preserve failures and sort measured files and cases", () => {
  const report = {
    success: false, numTotalTests: 3, numPassedTests: 1, numFailedTests: 1, numPendingTests: 1,
    testResults: [
      { name: "/web/tests/one.test.ts", status: "passed", startTime: 100, endTime: 130,
        assertionResults: [{ fullName: "slow", status: "passed", duration: 25 }, { fullName: "skipped", status: "pending" }] },
      { name: "/web/tests/two.test.ts", status: "failed", startTime: 100, endTime: 115,
        assertionResults: [{ fullName: "failure", status: "failed", duration: 10 }] },
    ],
  };
  const result = summarizeReport(report);
  assert.equal(result.success, false);
  assert.equal(result.failed, 1);
  assert.equal(result.pending, 1);
  assert.deepEqual(result.files.map((item) => item.durationMs), [30, 15]);
  assert.deepEqual(result.cases.map((item) => item.name), ["slow", "failure"]);
  assert.throws(() => summarizeReport({ success: true, testResults: null }));
});
