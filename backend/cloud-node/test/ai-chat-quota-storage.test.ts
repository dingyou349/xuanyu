import { describe, expect, it } from "vitest";

import * as quota from "../src/ai/chatQuota.js";

describe("persistent server chat quotas", () => {
  it("exposes the PostgreSQL reservation adapter", () => {
    expect(typeof quota.createPgChatQuota).toBe("function");
  });

  it("uses the requested defaults and rejects malformed or unsafe configured limits", () => {
    expect(quota.resolveChatQuotaLimits({})).toEqual({ userDailyLimit: 10, globalDailyLimit: 200 });
    expect(quota.resolveChatQuotaLimits({ HOROSA_AI_USER_DAILY_LIMIT: "15", HOROSA_AI_GLOBAL_DAILY_LIMIT: "300" }))
      .toEqual({ userDailyLimit: 15, globalDailyLimit: 300 });
    for (const value of ["0", "-1", "1.1", "NaN", "1000001", "1e3"]) {
      expect(() => quota.resolveChatQuotaLimits({ HOROSA_AI_USER_DAILY_LIMIT: value })).toThrow();
      expect(() => quota.resolveChatQuotaLimits({ HOROSA_AI_GLOBAL_DAILY_LIMIT: value })).toThrow();
    }
  });
});
