// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_TECHNIQUE_KEYS } from "../src/aiTechniqueContext";
import { WENCE_CHART_PRESETS } from "../src/ai/wenceTechniquePresets";
import { DEFAULT_OVERVIEW_EXTENSION_KEYS } from "../src/ai/agent/overviewPreferences";
import { classifyIntentLocally } from "../src/ai/agent/intentRouter";
import { runAgentTurn } from "../src/ai/agent/agentStreamClient";
import type { OrchestrationResult } from "../src/ai/agent/types";
import {
  resolveModelReasoningSupport,
  resolveServerReasoningEffort,
} from "../src/ai/providerTelemetry";
import { ChatGPTReasoningSelector } from "../src/ai/ChatGPTReasoningSelector";
import { AgentModelSelector } from "../src/ai/hub/AgentModelSelector";

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("Default 5 core techniques configuration", () => {
  it("defaults to 占星、八字、紫微斗数、七政四余 and 印度占星 across catalog, presets, overview, and planner", () => {
    expect(DEFAULT_TECHNIQUE_KEYS).toEqual(["natal", "bazi", "ziwei", "qizheng", "vedic"]);
    expect(WENCE_CHART_PRESETS[0]?.keys).toEqual(["natal", "bazi", "ziwei", "qizheng", "vedic"]);
    expect(DEFAULT_OVERVIEW_EXTENSION_KEYS).toEqual(["natal", "qizheng", "vedic"]);

    const compPlan = classifyIntentLocally({
      query: "帮我全面看看性格天赋、事业和感情",
      hasSelfProfile: true,
      hasPartnerProfile: false,
      preferredMode: "auto",
    });
    const compKeys = compPlan.recommendedTechniques.map((t) => t.key);
    for (const k of ["natal", "bazi", "ziwei", "qizheng", "vedic"]) {
      expect(compKeys).toContain(k);
    }

    const guidancePlan = classifyIntentLocally({
      query: "帮我先整体看看近况",
      hasSelfProfile: true,
      hasPartnerProfile: false,
      preferredMode: "auto",
    });
    expect(guidancePlan.recommendedTechniques.map((t) => t.key)).toEqual([
      "natal",
      "bazi",
      "ziwei",
      "qizheng",
      "vedic",
    ]);
  });
});

describe("Cloud & Custom Reasoning Effort Detection, Wire Forwarding & ChatGPT UI", () => {
  it("detects cloud model reasoning support and maps wire reasoning_effort accurately", () => {
    const ds = resolveModelReasoningSupport("cline-pass/deepseek-v4.1-flash-1214", "server");
    expect(ds.supported).toBe(true);
    expect(ds.supportsOff).toBe(true);
    expect(ds.levels).toEqual(["off", "default", "low", "medium", "high"]);

    const grok = resolveModelReasoningSupport("grok-4.7", "server");
    expect(grok.supported).toBe(true);
    expect(grok.supportsOff).toBe(false);
    expect(grok.levels).toEqual(["default", "low", "medium", "high"]);

    expect(resolveModelReasoningSupport("deepseek-chat", "server").supported).toBe(false);
    expect(resolveServerReasoningEffort("cline-pass/deepseek-v4.1-flash-1214", "off")).toBe("none");
    expect(resolveServerReasoningEffort("cline-pass/deepseek-v4.1-flash-1214", "high")).toBe("high");
    expect(resolveServerReasoningEffort("grok-4.7", "off")).toBeUndefined();
    expect(resolveServerReasoningEffort("grok-4.7", "xhigh")).toBe("high");
    expect(resolveServerReasoningEffort("grok-4.7", "default")).toBeUndefined();
  });

  it("forwards reasoning_effort in server mode POST /api/v2/ai/agent/turn", async () => {
    const prevFetch = globalThis.fetch;
    const capturedBodies: Array<Record<string, unknown>> = [];
    globalThis.fetch = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      capturedBodies.push(JSON.parse(String(init?.body || "{}")) as Record<string, unknown>);
      const encoder = new TextEncoder();
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"星象已明"}}]}\n\n'));
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          controller.close();
        },
      });
      return new Response(stream, { status: 200, headers: { "Content-Type": "text/event-stream" } });
    }) as typeof fetch;

    const orchestration: OrchestrationResult = {
      plan: {
        intent: "general_guidance",
        intentLabel: "综合问策引导",
        serviceMode: "guidance",
        recommendedTechniques: [],
        needsSelfBirth: false,
        needsPartnerBirth: false,
        needsInstantCase: false,
        primaryStageKind: "bazi",
        followupHints: [],
        source: "local",
      },
      projection: { primaryChart: null, secondaryCharts: {}, partnerChart: null, primaryKind: "bazi" },
      groundedFacts: [],
      steps: [],
      actions: {},
      computedAt: Date.now(),
      subjectSignature: "sig",
    };

    try {
      await runAgentTurn({
        query: "测试推理程度",
        orchestration,
        mode: "server",
        serverModel: "grok-4.7",
        allowTrialModel: true,
        trial: { device: "a".repeat(43) },
        thinkingLevel: "high",
      });
      expect(capturedBodies[0]?.reasoning_effort).toBe("high");
      expect(capturedBodies[0]?.model).toBe("grok-4.7");
    } finally {
      globalThis.fetch = prevFetch;
    }
  });

  it("renders ChatGPT-style pill popover menu and updates selection with radio semantics", () => {
    const onChange = vi.fn();
    const support = resolveModelReasoningSupport("cline-pass/deepseek-v4.1-flash-1214", "server");
    const { rerender } = render(
      <ChatGPTReasoningSelector
        variant="pill"
        thinkingLevel="default"
        reasoningSupport={support}
        modelLabel="deepseek-v4.1-flash-1214"
        onChange={onChange}
      />,
    );

    const trigger = screen.getByRole("button", { name: "思考深度：自动" });
    fireEvent.click(trigger);

    expect(screen.getByRole("radiogroup", { name: "选择思考深度" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /^高/ })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /^关闭/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: /^高/ }));
    expect(onChange).toHaveBeenCalledWith("high");

    rerender(
      <ChatGPTReasoningSelector
        variant="pill"
        thinkingLevel="high"
        reasoningSupport={support}
        modelLabel="deepseek-v4.1-flash-1214"
        onChange={onChange}
      />,
    );
    expect(screen.getByRole("button", { name: "思考深度：高" })).toHaveTextContent("思考 · 高");
  });

  it("exposes ChatGPT-style inline reasoning effort inside AgentModelSelector for cloud models", () => {
    const onThinkingChange = vi.fn();
    const onSelectServerModel = vi.fn();

    render(
      <AgentModelSelector
        aiMode="server"
        activeModelLabel="grok-4.7"
        serverModels={["cline-pass/deepseek-v4.1-flash-1214", "grok-4.7"]}
        activeServerModel="grok-4.7"
        activeModelId="grok-4.7"
        customProfiles={[]}
        customSelection={null}
        thinkingLevel="medium"
        onThinkingChange={onThinkingChange}
        signedIn
        trialAvailable
        unlimited
        onSelectServerModel={onSelectServerModel}
        onSelectCustomModel={vi.fn()}
        onOpenModelConfig={vi.fn()}
        onOpenAuth={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "切换推演模型" }));
    const radios = screen.getByRole("radiogroup", { name: "选择思考深度" });
    expect(radios).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "中" })).toHaveAttribute("aria-checked", "true");

    fireEvent.click(screen.getByRole("radio", { name: "高" }));
    expect(onThinkingChange).toHaveBeenCalledWith("high");
  });
});
