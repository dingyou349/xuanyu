import { describe, expect, it } from "vitest";
import { ConfigError, PRODUCTION_REQUIRED_KEYS, requireProductionSettings } from "../src/config.js";

/**
 * B8-13 生产 fail-fast：NODE_ENV=production 缺 HOROSA_JWT_SECRET / HOROSA_CORE_URL /
 * HOROSA_CORE_SIGNATURE_KEY 时启动即失败，并一次列出全部缺项（而不是第一个请求才 503）。
 */
const COMPLETE_ENV = Object.freeze({
  NODE_ENV: "production",
  HOROSA_JWT_SECRET: "prod-jwt-secret",
  HOROSA_CORE_URL: "http://127.0.0.1:19099",
  HOROSA_CORE_SIGNATURE_KEY: "prod-core-key",
});

describe("B8-13 生产 fail-fast", () => {
  it("production 三键全缺 → ConfigError 且一次列出全部缺项", () => {
    let error: unknown = null;
    try {
      requireProductionSettings({ NODE_ENV: "production" });
    } catch (thrown) {
      error = thrown;
    }
    expect(error).toBeInstanceOf(ConfigError);
    const message = (error as Error).message;
    for (const key of PRODUCTION_REQUIRED_KEYS) expect(message).toContain(key);
    expect((error as ConfigError).code).toBe("CONFIG_INVALID");
  });

  it("production 缺少一项 → 只列缺的那一项", () => {
    expect(() =>
      requireProductionSettings({ ...COMPLETE_ENV, HOROSA_CORE_SIGNATURE_KEY: undefined }),
    ).toThrow(/HOROSA_CORE_SIGNATURE_KEY/);
    expect(() =>
      requireProductionSettings({ ...COMPLETE_ENV, HOROSA_CORE_SIGNATURE_KEY: undefined }),
    ).not.toThrow(/HOROSA_JWT_SECRET/);
  });

  it("production 空白字符串按缺失处理", () => {
    expect(() => requireProductionSettings({ ...COMPLETE_ENV, HOROSA_JWT_SECRET: "   " })).toThrow(
      /HOROSA_JWT_SECRET/,
    );
  });

  it("production 三键齐全 → 返回受检键且不抛", () => {
    expect(requireProductionSettings({ ...COMPLETE_ENV })).toEqual([...PRODUCTION_REQUIRED_KEYS]);
  });

  it("非 production（development / test / 未设置）不校验", () => {
    expect(requireProductionSettings({})).toEqual([]);
    expect(requireProductionSettings({ NODE_ENV: "development" })).toEqual([]);
    expect(requireProductionSettings({ NODE_ENV: "test" })).toEqual([]);
  });
});
