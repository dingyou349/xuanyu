// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  extractUpstreamModelMetadata,
  getModelUpstreamMetadata,
  mergePublicRegistryModelMeta,
  resolveModelReasoningSupport,
  resolveServerReasoningEffort,
  saveProviderUpstreamModelMeta,
  SERVER_CATALOG_META_PROVIDER_ID,
} from "../src/ai/providerTelemetry";
import { clearAdmissionMemoryCache, readAiAdmissionMode } from "../src/ai/admissionMode";

afterEach(() => {
  localStorage.clear();
  clearAdmissionMemoryCache();
  vi.restoreAllMocks();
});

describe("Automatic Reasoning Capability Parsing & Multi-Layer Resolution", () => {
  it("extracts effort arrays from Anthropic native, OpenAI extended, and models.dev/Vercel reasoning_options", () => {
    const anthropicMeta = extractUpstreamModelMetadata(
      {
        id: "claude-sonnet-5-5",
        max_input_tokens: 1_048_576,
        max_tokens: 131_072,
        capabilities: {
          thinking: {
            supported: true,
            types: { disabled: { supported: false }, adaptive: { supported: true } },
          },
          effort: {
            supported: true,
            values: ["low", "medium", "high", "xhigh", "max"],
          },
        },
      },
      "anthropic",
    );
    expect(anthropicMeta?.supportsReasoning).toBe(true);
    expect(anthropicMeta?.supportsOff).toBe(false);
    expect(anthropicMeta?.reasoningEfforts).toEqual(["low", "medium", "high", "xhigh", "max"]);

    const modelsDevMeta = extractUpstreamModelMetadata(
      {
        id: "gpt-6.1-terra",
        reasoning: true,
        reasoning_options: [
          { type: "effort", values: ["none", "minimal", "medium", "high", "xhigh", "max"] },
        ],
        limit: { context: 1_050_000, output: 128_000 },
      },
      "openai",
    );
    expect(modelsDevMeta?.supportsReasoning).toBe(true);
    expect(modelsDevMeta?.supportsOff).toBe(true);
    expect(modelsDevMeta?.reasoningEfforts).toEqual(["off", "low", "medium", "high", "xhigh", "max"]);
    expect(modelsDevMeta?.contextLength).toBe(1_050_000);

    const openaiExtended = extractUpstreamModelMetadata(
      {
        id: "o5-preview",
        capabilities: {
          reasoning: true,
          reasoning_effort_levels: ["low", "medium", "high", "xhigh"],
        },
      },
      "openai",
    );
    expect(openaiExtended?.reasoningEfforts).toEqual(["low", "medium", "high", "xhigh"]);
  });

  it("auto-applies server-synced public registry efforts to resolveModelReasoningSupport and wire payloads", () => {
    saveProviderUpstreamModelMeta(SERVER_CATALOG_META_PROVIDER_ID, [
      {
        id: "grok-4.7",
        supportsReasoning: true,
        supportsOff: false,
        reasoningEfforts: ["low", "medium", "high", "xhigh"],
        contextLength: 500_000,
        capabilitySource: "models.dev",
      },
      {
        id: "brand-new-2027-thinker",
        supportsReasoning: true,
        supportsOff: true,
        reasoningEfforts: ["off", "low", "high", "max"],
        capabilitySource: "models.dev",
      },
      {
        id: "brand-new-fast-chat",
        supportsReasoning: false,
        capabilitySource: "models.dev",
      },
    ]);

    const grokSupport = resolveModelReasoningSupport("grok-4.7", "server");
    expect(grokSupport.supported).toBe(true);
    expect(grokSupport.supportsOff).toBe(false);
    expect(grokSupport.levels).toEqual(["default", "low", "medium", "high", "xhigh"]);
    expect(grokSupport.hint).toContain("已自动同步该模型支持的思考档位");
    expect(resolveServerReasoningEffort("grok-4.7", "xhigh")).toBe("xhigh");
    expect(resolveServerReasoningEffort("grok-4.7", "max")).toBe("xhigh"); // clamps down cleanly

    // Unknown brand-new model name (not in any regex!) gets full exact ladder automatically!
    const newThinker = resolveModelReasoningSupport("brand-new-2027-thinker", "server");
    expect(newThinker.supported).toBe(true);
    expect(newThinker.supportsOff).toBe(true);
    expect(newThinker.levels).toEqual(["off", "default", "low", "high", "max"]);
    expect(resolveServerReasoningEffort("brand-new-2027-thinker", "max")).toBe("max");
    expect(resolveServerReasoningEffort("brand-new-2027-thinker", "off")).toBe("none");

    // Explicitly non-reasoning model stays disabled.
    expect(resolveModelReasoningSupport("brand-new-fast-chat", "server").supported).toBe(false);
  });

  it("falls back to public registry metadata for custom BYOK providers whose /v1/models omitted effort lists", () => {
    saveProviderUpstreamModelMeta("custom-newapi-1", [
      { id: "x-ai/grok-4.7" }, // Typical OneAPI/NewAPI response with only `id`
    ]);
    mergePublicRegistryModelMeta([
      {
        id: "x-ai/grok-4.7",
        supportsReasoning: true,
        supportsOff: false,
        reasoningEfforts: ["low", "medium", "high", "xhigh"],
        contextLength: 500_000,
        capabilitySource: "models.dev",
      },
    ]);

    const merged = getModelUpstreamMetadata("custom-newapi-1", "x-ai/grok-4.7");
    expect(merged?.reasoningEfforts).toEqual(["low", "medium", "high", "xhigh"]);
    expect(merged?.contextLength).toBe(500_000);
    const support = resolveModelReasoningSupport("x-ai/grok-4.7", "custom", merged);
    expect(support.levels).toEqual(["default", "low", "medium", "high", "xhigh"]);
  });

  it("parses enriched reasoning capability fields from GET /api/v2/ai/mode publicModels", async () => {
    const prevFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async () =>
      Response.json({
        mode: "commerce",
        paused: false,
        defaultModel: "grok-4.7",
        publicModels: [
          {
            id: "grok-4.7",
            displayName: "Grok 4.7",
            isDefault: true,
            available: true,
            supportsChat: true,
            supportsReasoning: true,
            supportsOff: false,
            reasoningEfforts: ["low", "medium", "high", "xhigh"],
            contextLength: 500000,
            capabilitySource: "models.dev",
          },
        ],
      }),
    ) as typeof fetch;
    try {
      const admission = await readAiAdmissionMode();
      expect(admission.publicModels?.[0]?.reasoningEfforts).toEqual(["low", "medium", "high", "xhigh"]);
      expect(admission.publicModels?.[0]?.supportsOff).toBe(false);
      expect(admission.publicModels?.[0]?.capabilitySource).toBe("models.dev");
    } finally {
      globalThis.fetch = prevFetch;
    }
  });
});
