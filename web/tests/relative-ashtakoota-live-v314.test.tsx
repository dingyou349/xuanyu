import { describe, expect, it } from "vitest";
import oracle from "./fixtures/ashtakoota-v314.json";
import { invokeUniversalBackendRpc } from "../src/platform/tauriBridge";

// Opt-in against an owned local gateway; the reference results are synthetic.
const gateway = process.env.HOROSA_TEST_GATEWAY;
describe.skipIf(!gateway)("八重合真实工作台端点", () => {
  it("Lahiri、Raman、KP 两种男方选择均与参考端完整结果一致", async () => {
    window.HOROSA_API_BASE_URL = gateway;
    try {
      for (const item of oracle.cases) {
        const result = await invokeUniversalBackendRpc("astroextra/ashtakoota", item.request);
        expect(result).toEqual({ ResultCode: 0, Result: item.expected });
      }
    } finally { delete window.HOROSA_API_BASE_URL; }
  }, 60_000);
});
