import { describe, expect, it } from "vitest";
import { resolveAiConfig } from "../src/ai/config.js";

const env = {
  HOROSA_AI_BASE_URL: "http://provider.example:8080/v1",
  HOROSA_AI_API_KEY: "fixture-key",
  HOROSA_AI_MODEL: "fixture-model",
  HOROSA_AI_PROVIDER_LABEL: "fixture",
};

describe("explicit HTTP provider configuration", () => {
  it("allows the authorized base URL only in development", () => {
    expect(resolveAiConfig(env, "development")).toBeNull();
    expect(resolveAiConfig({ ...env, HOROSA_AI_ALLOWED_HTTP_BASE_URL: "http://other.example:8080/v1" }, "development")).toBeNull();
    expect(resolveAiConfig({ ...env, HOROSA_AI_ALLOWED_HTTP_BASE_URL: "http://provider.example:8080/other" }, "development")).toBeNull();
    const allowed = { ...env, HOROSA_AI_ALLOWED_HTTP_BASE_URL: "http://provider.example:8080/v1" };
    expect(resolveAiConfig(allowed, "development")?.endpoint).toBe("http://provider.example:8080/v1/chat/completions");
    expect(resolveAiConfig(allowed, "production")).toBeNull();
  });
});
