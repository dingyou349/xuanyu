import { strict as assert } from "node:assert";
import test from "node:test";
import { parseShardArgs } from "../test-shard.mjs";

test("a shard index and total must be explicit and within range", () => {
  assert.deepEqual(parseShardArgs(["2/4", "tests/ai.test.tsx", "--maxWorkers=2"]),
    { shard: "2/4", vitestArgs: ["tests/ai.test.tsx", "--maxWorkers=2"] });
  for (const args of [[], ["0/4"], ["5/4"], ["1/0"], ["1/2/3"], ["x/4"], ["1/4", "--shard=2/4"]]) {
    assert.throws(() => parseShardArgs(args));
  }
});
