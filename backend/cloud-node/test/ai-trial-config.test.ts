import { describe, expect, it } from "vitest";
import { resolveTrialConfig } from "../src/ai/trialConfig.js";

const base = { HOROSA_AI_TRIAL_ENABLED: "1", HOROSA_TURNSTILE_SECRET: "synthetic-secret",
  HOROSA_TRIAL_HMAC_SECRET: "synthetic-stable-hmac-secret-at-least-32-bytes", HOROSA_TRIAL_HOSTNAMES: "xuanyu.app,www.xuanyu.app" };

describe("trial configuration", () => {
  it("is disabled by default and enables only with all safety settings", () => {
    expect(resolveTrialConfig({})).toBeNull();
    expect(resolveTrialConfig(base)).toEqual({ secret: base.HOROSA_TURNSTILE_SECRET,
      hmacSecret: base.HOROSA_TRIAL_HMAC_SECRET, hostnames: ["xuanyu.app", "www.xuanyu.app"], globalTrialLimit: 500 });
  });
  it("rejects missing secrets, invalid hosts and invalid limits when enabled", () => {
    for (const env of [
      { ...base, HOROSA_TURNSTILE_SECRET: "" }, { ...base, HOROSA_TRIAL_HMAC_SECRET: "short" },
      { ...base, HOROSA_TRIAL_HOSTNAMES: "https://xuanyu.app" }, { ...base, HOROSA_TRIAL_HOSTNAMES: "" },
      { ...base, HOROSA_TRIAL_GLOBAL_LIMIT: "0" }, { ...base, HOROSA_TRIAL_GLOBAL_LIMIT: "NaN" },
      { ...base, HOROSA_AI_TRIAL_ENABLED: "yes" },
    ]) expect(() => resolveTrialConfig(env)).toThrow();
  });
});
