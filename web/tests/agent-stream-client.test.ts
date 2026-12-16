import { beforeEach, describe, expect, it, vi } from "vitest";
import fixtures from "../../shared/ai/agent-protocol-fixtures.json";
import { ApiError, apiV2Anonymous, apiV2Stream, setSession } from "../src/api";
import type { Session } from "../src/types";
import {
  AGENT_ANTI_HALLUCINATION_DIRECTIVE,
  buildAgentSystemPrompt,
  buildAgentTurnContextPayload,
  compactSourceSignature,
  runAgentTurn,
} from "../src/ai/agent/agentStreamClient";
import { classifyIntentLocally } from "../src/ai/agent/intentRouter";
import { buildSmartFollowups } from "../src/ai/agent/smartFollowups";
import {
  AGENT_ENVELOPE_END_TAG,
  AGENT_ENVELOPE_START_TAG,
  buildFallbackSynthesisCards,
  createEnvelopeStreamStripper,
  resolveSynthesisCards,
} from "../src/ai/agent/synthesisCards";
import type { AgentPlanResponse, GroundedFact, OrchestrationResult } from "../src/ai/agent/types";
import type { CustomApiConfig } from "../src/aiModelService";
import type { UserProfile } from "../src/profile/profileManager";

function makeSseStream(events: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of events) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
}

function makeOrchestration(
  intentName: AgentPlanResponse["intent"],
  groundedFacts: GroundedFact[],
  primaryStageKind = "bazi",
): OrchestrationResult {
  const sampleQueryByIntent: Record<AgentPlanResponse["intent"], string> = {
    comprehensive_natal: "帮我全面看看性格天赋、事业和感情",
    annual_luck: "我今年下半年事业和感情会有转机吗？",
    career_wealth: "适合跳槽还是创业？正财偏财哪个强？",
    relationship: "我和对象合盘怎么样？",
    divination: "起一卦问这次合作能成吗？",
    election: "下周哪天适合搬家、签约？",
    classical_study: "《滴天髓》里说的伤官见官怎么理解？",
    general_guidance: "你好，了解一下怎么开始排盘",
  };
  const plan = classifyIntentLocally({
    query: sampleQueryByIntent[intentName],
    hasSelfProfile: true,
    hasPartnerProfile: false,
    activeChartKind: primaryStageKind,
  });
  return {
    plan: { ...plan, intent: intentName, primaryStageKind },
    projection: {
      primaryChart: null,
      secondaryCharts: {},
      primaryKind: primaryStageKind,
    },
    groundedFacts,
    steps: [],
    actions: {},
    computedAt: Date.now(),
    subjectSignature: "test-sig",
  };
}

describe("Envelope streaming stripper & Go↔TS fixture parity", () => {
  it("matches envelope tags from shared/ai/agent-protocol-fixtures.json", () => {
    expect(AGENT_ENVELOPE_START_TAG).toBe(fixtures.envelope.startTag);
    expect(AGENT_ENVELOPE_END_TAG).toBe(fixtures.envelope.endTag);
  });

  it("passes all 5 envelopeCases in shared/ai/agent-protocol-fixtures.json", () => {
    for (const testCase of fixtures.envelopeCases) {
      const stripper = createEnvelopeStreamStripper();
      let visible = "";
      for (const chunk of testCase.chunks) {
        visible += stripper.push(chunk);
      }
      const tail = stripper.finish();
      visible += tail.remainingMarkdown;

      expect(visible, `visible markdown for ${testCase.name}`).toBe(testCase.expectedVisibleMarkdown);
      expect(visible).not.toContain(AGENT_ENVELOPE_START_TAG);
      expect(visible).not.toContain(AGENT_ENVELOPE_END_TAG);

      const resolved = resolveSynthesisCards({
        envelope: tail.envelope,
        groundedFacts: (testCase.agentContext.groundedFacts ?? []) as GroundedFact[],
      });
      const followups = buildSmartFollowups({
        llmFollowups: tail.envelope?.followups,
        groundedFacts: (testCase.agentContext.groundedFacts ?? []) as GroundedFact[],
      });

      expect(resolved.fallbackUsed, `fallbackUsed for ${testCase.name}`).toBe(testCase.expectFallback);
      expect(resolved.cards.length).toBeGreaterThanOrEqual(testCase.expectedMinSynthesisCards);
      expect(followups.length).toBe(testCase.expectedFollowupCount);
    }
  });

  it("never leaks envelope tags when streamed 1 character at a time", () => {
    const raw = `这是结论。<滴天髓>${AGENT_ENVELOPE_START_TAG}{"synthesis":[{"title":"合参","summary":"稳健"}],"followups":["A问","B问","C问"]}${AGENT_ENVELOPE_END_TAG}`;
    const stripper = createEnvelopeStreamStripper();
    let visible = "";
    for (const ch of raw) {
      visible += stripper.push(ch);
    }
    const tail = stripper.finish();
    visible += tail.remainingMarkdown;

    expect(visible).toBe("这是结论。<滴天髓>");
    expect(tail.envelope?.followups).toEqual(["A问", "B问", "C问"]);
  });
});

describe("apiV2Anonymous & apiV2Stream transport helpers", () => {
  const prevFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.fetch = prevFetch;
  });

  it("apiV2Anonymous omits Authorization and throws ApiError on non-2xx JSON", async () => {
    globalThis.fetch = vi.fn(async (_url, init) => {
      const headers = new Headers(init?.headers);
      expect(headers.get("Authorization")).toBeNull();
      return new Response(JSON.stringify({ code: "INVALID_INPUT", message: "问题不能为空" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }) as any;

    await expect(apiV2Anonymous("/ai/agent/plan", "POST", { query: "" })).rejects.toMatchObject({
      name: "ApiError",
      status: 400,
      code: "INVALID_INPUT",
      message: "问题不能为空",
    });
  });

  it("apiV2Stream refreshes expired token on 401 before reading SSE stream", async () => {
    const oldSession: Session = {
      accessToken: "expired-token",
      refreshToken: "valid-refresh",
      expiresIn: 3600,
      user: {
        id: "u-1",
        email: "test@example.com",
        displayName: "测试用户",
        role: "USER",
        status: "ACTIVE",
      },
    };
    localStorage.clear();
    setSession(oldSession);

    let turnAttempts = 0;
    globalThis.fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes("/auth/refresh")) {
        return new Response(
          JSON.stringify({ ...oldSession, accessToken: "fresh-token", refreshToken: "fresh-refresh" }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      turnAttempts++;
      const headers = new Headers(init?.headers);
      if (turnAttempts === 1) {
        expect(headers.get("Authorization")).toBe("Bearer expired-token");
        return new Response(JSON.stringify({ code: "UNAUTHORIZED", message: "expired" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        });
      }
      expect(headers.get("Authorization")).toBe("Bearer fresh-token");
      return new Response(makeSseStream(["data: [DONE]\n\n"]), {
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
      });
    }) as any;

    try {
      const response = await apiV2Stream("/ai/agent/turn", { messages: [{ role: "user", content: "hi" }] });
      expect(response.ok).toBe(true);
      expect(turnAttempts).toBe(2);
    } finally {
      setSession(null);
      localStorage.clear();
      globalThis.fetch = prevFetch;
    }
  });

  it("apiV2Stream passes trial without Authorization and throws ApiError on 429", async () => {
    globalThis.fetch = vi.fn(async (_url, init) => {
      const headers = new Headers(init?.headers);
      expect(headers.get("Authorization")).toBeNull();
      const parsedBody = JSON.parse(String(init?.body));
      expect(parsedBody.trial).toEqual({ device: "dev-1", token: "cf-tok" });
      return new Response(JSON.stringify({ code: "AI_QUOTA_EXCEEDED", message: "今日试用额度已用完" }), {
        status: 429,
        headers: { "Content-Type": "application/json", "Retry-After": "60" },
      });
    }) as any;

    try {
      await apiV2Stream("/ai/agent/turn", { messages: [{ role: "user", content: "hi" }] }, { trial: { device: "dev-1", token: "cf-tok" } });
      expect.unreachable("should throw ApiError");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).status).toBe(429);
      expect((error as ApiError).code).toBe("AI_QUOTA_EXCEEDED");
      expect((error as ApiError).retryAfter).toBe(60);
    } finally {
      globalThis.fetch = prevFetch;
    }
  });
});

describe("runAgentTurn Server, Custom/Ollama & Offline modes", () => {
  const prevFetch = globalThis.fetch;

  it("Server Mode consumes turnSSEEvents wire shapes and falls back on mid-stream error", async () => {
    const orchestration = makeOrchestration("annual_luck", [
      { key: "bazi", label: "四柱八字", status: "computed", summary: "日主甲木", sourceSignature: "s1" },
      { key: "ziwei", label: "紫微斗数", status: "computed", summary: "命宫天府", sourceSignature: "s2" },
    ]);

    const sseLines = [
      `event: ${fixtures.turnSSEEvents.phase.event}\ndata: ${JSON.stringify(fixtures.turnSSEEvents.phase.data)}\n\n`,
      `data: ${JSON.stringify(fixtures.turnSSEEvents.delta.data)}\n\n`,
      `event: ${fixtures.turnSSEEvents.synthesis.event}\ndata: ${JSON.stringify(fixtures.turnSSEEvents.synthesis.data)}\n\n`,
      `event: ${fixtures.turnSSEEvents.followups.event}\ndata: ${JSON.stringify(fixtures.turnSSEEvents.followups.data)}\n\n`,
      fixtures.turnSSEEvents.done,
    ];

    globalThis.fetch = vi.fn(async () =>
      new Response(makeSseStream(sseLines), { status: 200, headers: { "Content-Type": "text/event-stream" } }),
    ) as any;

    const phases: string[] = [];
    try {
      const res = await runAgentTurn({
        query: "今年运势如何？",
        orchestration,
        mode: "server",
        trial: { device: "dev-test" },
        callbacks: { onPhase: (p) => phases.push(p.phase) },
      });

      expect(phases).toEqual(["synthesizing"]);
      expect(res.markdown).toBe("从八字与紫微来看");
      expect(res.fallbackUsed).toBe(false);
      expect(res.synthesisCards[0].title).toBe("多维合参结论");
      expect(res.followups).toHaveLength(3);
    } finally {
      globalThis.fetch = prevFetch;
    }

    // Mid-stream interruption preserves partial markdown and emits deterministic fallback
    globalThis.fetch = vi.fn(async () =>
      new Response(
        makeSseStream([
          `data: ${JSON.stringify({ choices: [{ delta: { content: "部分研判内容" } }] })}\n\n`,
          `event: error\ndata: AI_UNAVAILABLE\n\n`,
        ]),
        { status: 200, headers: { "Content-Type": "text/event-stream" } },
      ),
    ) as any;

    try {
      const partialRes = await runAgentTurn({
        query: "今年运势如何？",
        orchestration,
        mode: "server",
        trial: { device: "dev-test" },
      });
      expect(partialRes.partial).toBe(true);
      expect(partialRes.interruptedError).toBe("AI_UNAVAILABLE");
      expect(partialRes.markdown).toBe("部分研判内容");
      expect(partialRes.fallbackUsed).toBe(true);
      expect(partialRes.synthesisCards.length).toBeGreaterThanOrEqual(1);
      expect(partialRes.followups).toHaveLength(3);
    } finally {
      globalThis.fetch = prevFetch;
    }
  });

  it("Custom/Ollama Mode strips split envelope JSON and produces deterministic fallback if omitted", async () => {
    const orchestration = makeOrchestration("career_wealth", [
      { key: "bazi", label: "四柱八字", status: "computed", summary: "正官格配印", sourceSignature: "s1" },
    ]);
    const customConfig: CustomApiConfig = {
      providerPreset: "ollama",
      endpoint: "http://127.0.0.1:11434/v1",
      apiKey: "",
      model: "qwen2.5:latest",
      temperature: 0.7,
      maxTokens: 2048,
    };

    const envelope = `${AGENT_ENVELOPE_START_TAG}{"synthesis":[{"title":"事业结论","summary":"宜稳健进取","consensus":["官印相生"]}],"followups":["何时利晋升？","合作方怎么看？","副业方向如何？"]}${AGENT_ENVELOPE_END_TAG}`;
    const chunks = ["事业上宜", "稳健深耕。", envelope.slice(0, 28), envelope.slice(28)];

    globalThis.fetch = vi.fn(async () =>
      new Response(
        makeSseStream([
          ...chunks.map((c) => `data: ${JSON.stringify({ choices: [{ delta: { content: c } }] })}\n\n`),
          "data: [DONE]\n\n",
        ]),
        { status: 200, headers: { "Content-Type": "text/event-stream" } },
      ),
    ) as any;

    try {
      const res = await runAgentTurn({
        query: "适合跳槽还是创业？",
        orchestration,
        mode: "custom",
        customConfig,
      });
      expect(res.markdown).toBe("事业上宜稳健深耕。");
      expect(res.markdown).not.toContain("XUANYU_AGENT_JSON");
      expect(res.fallbackUsed).toBe(false);
      expect(res.synthesisCards[0].title).toBe("事业结论");
      expect(res.followups).toEqual(["何时利晋升？", "合作方怎么看？", "副业方向如何？"]);
    } finally {
      globalThis.fetch = prevFetch;
    }
  });

  it("Offline Mode produces grounding preview Markdown, fallback SynthesisCard & 3 followups", async () => {
    const orchestration = makeOrchestration("comprehensive_natal", [
      { key: "bazi", label: "四柱八字", status: "computed", summary: "年柱壬申", sourceSignature: "b1" },
      { key: "natal", label: "西洋占星", status: "missing", summary: "尚未成盘", sourceSignature: "" },
    ]);

    const res = await runAgentTurn({
      query: "全面看看我的命盘",
      orchestration,
      mode: "offline",
    });

    expect(res.mode).toBe("offline");
    expect(res.fallbackUsed).toBe(true);
    expect(res.markdown).toContain("四柱八字");
    expect(res.markdown).toContain("尚未成盘");
    expect(res.synthesisCards[0].actions.some((a) => a.kind === "configure_model")).toBe(true);
    expect(res.followups).toHaveLength(3);
  });

  it("builds anti-hallucination prompt, wire agentContext payload, and deterministic fallback cards", () => {
    const orchestration = makeOrchestration("career_wealth", [
      { key: "bazi", label: "四柱八字", status: "computed", summary: "财官相生", sourceSignature: "sig-bz" },
      { key: "natal", label: "西洋占星", status: "missing", summary: "尚未成盘", sourceSignature: "" },
    ]);
    const prompt = buildAgentSystemPrompt({
      query: "事业方向怎么选？",
      orchestration,
      mode: "custom",
    });
    expect(prompt).toContain(AGENT_ANTI_HALLUCINATION_DIRECTIVE);
    expect(prompt).toContain("[已实算] 四柱八字");
    expect(prompt).toContain("[尚未成盘] 西洋占星");

    const ctx = buildAgentTurnContextPayload({
      query: "事业方向怎么选？",
      orchestration,
      mode: "server",
    });
    expect(ctx.intent).toBe("career_wealth");
    expect(ctx.groundedFacts).toHaveLength(2);
    expect(ctx.requestedDimensions.length).toBeGreaterThan(0);

    const fallbackCards = buildFallbackSynthesisCards({
      plan: orchestration.plan,
      groundedFacts: orchestration.groundedFacts,
      actions: { missingPartnerProfile: true },
    });
    expect(fallbackCards[0].isFallback).toBe(true);
    expect(fallbackCards[0].missing.length).toBe(1);
    expect(fallbackCards[0].divergence.some((d) => d.includes("合盘"))).toBe(true);
  });

  it("forwards thinkingLevel, routeOverride, and systemPromptOverride in custom mode", async () => {
    const orchestration = makeOrchestration("career_wealth", [
      { key: "bazi", label: "四柱八字", status: "computed", summary: "正官格配印", sourceSignature: "s1" },
    ]);
    const customConfig: CustomApiConfig = {
      providerPreset: "openai",
      endpoint: "https://api.openai.com/v1",
      apiKey: "sk-test",
      model: "gpt-5.2",
      temperature: 0.7,
      maxTokens: 2048,
    };

    const overriddenPrompt = buildAgentSystemPrompt({
      query: "适合跳槽吗？",
      orchestration,
      mode: "custom",
      systemPromptOverride: "自定义发送上下文系统提示",
    });
    expect(overriddenPrompt).toContain("自定义发送上下文系统提示");
    expect(overriddenPrompt).toContain(AGENT_ENVELOPE_START_TAG);

    let capturedBody: any = null;
    globalThis.fetch = vi.fn(async (_url, init) => {
      capturedBody = JSON.parse(String(init?.body));
      return new Response(
        makeSseStream([
          `data: ${JSON.stringify({ choices: [{ delta: { content: "稳健推进" } }] })}\n\n`,
          "data: [DONE]\n\n",
        ]),
        { status: 200, headers: { "Content-Type": "text/event-stream" } },
      );
    }) as any;

    try {
      const res = await runAgentTurn({
        query: "适合跳槽吗？",
        orchestration,
        mode: "custom",
        customConfig,
        thinkingLevel: "high",
        routeOverride: { model: "override-final-model", thinkingLevel: "high" },
        systemPromptOverride: "自定义发送上下文系统提示",
      });
      expect(res.markdown).toBe("稳健推进");
      expect(capturedBody?.model).toBe("override-final-model");
      expect(capturedBody?.messages?.[0]?.content).toContain("自定义发送上下文系统提示");
    } finally {
      globalThis.fetch = prevFetch;
    }
  });

  it("uses resolved string from streamChatCompletion when onChunk is not invoked (non-streaming mock)", async () => {
    const orchestration = makeOrchestration("career_wealth", [
      { key: "bazi", label: "四柱八字", status: "computed", summary: "正官格配印", sourceSignature: "s1" },
    ]);
    const customConfig: CustomApiConfig = {
      providerPreset: "openai",
      endpoint: "https://api.openai.com/v1",
      apiKey: "sk-test",
      model: "gpt-4o",
      temperature: 0.7,
      maxTokens: 2048,
    };

    const aiMod = await import("../src/aiModelService");
    const spy = vi.spyOn(aiMod, "streamChatCompletion").mockResolvedValueOnce(
      `回答正文${AGENT_ENVELOPE_START_TAG}{"synthesis":[{"title":"汇总","summary":"稳健"}],"followups":["何时利晋升？","合作方怎么看？","副业方向如何？"]}${AGENT_ENVELOPE_END_TAG}`,
    );

    const emitted: string[] = [];
    try {
      const res = await runAgentTurn({
        query: "适合跳槽吗？",
        orchestration,
        mode: "custom",
        customConfig,
        callbacks: {
          onChunk: (delta) => emitted.push(delta),
        },
      });
      expect(res.markdown).toBe("回答正文");
      expect(emitted.join("")).toBe("回答正文");
      expect(spy).toHaveBeenCalledWith(expect.objectContaining({ task: "final" }));
      expect(res.fallbackUsed).toBe(false);
      expect(res.synthesisCards[0].title).toBe("汇总");
      expect(res.followups).toEqual(["何时利晋升？", "合作方怎么看？", "副业方向如何？"]);
    } finally {
      spy.mockRestore();
    }
  });

  it("prepends extraSystemPrompt as a system message in server mode when non-empty", async () => {
    const orchestration = makeOrchestration("career_wealth", [
      { key: "bazi", label: "四柱八字", status: "computed", summary: "正官格配印", sourceSignature: "s1" },
    ]);
    let capturedBody: any = null;
    globalThis.fetch = vi.fn(async (_url, init) => {
      capturedBody = JSON.parse(String(init?.body));
      return new Response(
        makeSseStream([
          `data: ${JSON.stringify({ choices: [{ delta: { content: "服务端已结合风格作答" } }] })}\n\n`,
          "data: [DONE]\n\n",
        ]),
        { status: 200, headers: { "Content-Type": "text/event-stream" } },
      );
    }) as any;

    try {
      const res = await runAgentTurn({
        query: "适合跳槽吗？",
        orchestration,
        mode: "server",
        trial: { device: "dev-test" },
        extraSystemPrompt: "请保持白话精简口径",
      });
      expect(res.markdown).toBe("服务端已结合风格作答");
      expect(capturedBody?.messages?.[0]).toEqual({
        role: "system",
        content: "【补充要求】\n请保持白话精简口径",
      });
      expect(capturedBody?.messages?.[1]).toEqual({
        role: "user",
        content: "适合跳槽吗？",
      });
    } finally {
      globalThis.fetch = prevFetch;
    }
  });

  it("marks server SSE stream as partial with uncertainty message when stream closes before data: [DONE]", async () => {
    const orchestration = makeOrchestration("career_wealth", [
      { key: "bazi", label: "四柱八字", status: "computed", summary: "正官格配印", sourceSignature: "s1" },
    ]);
    globalThis.fetch = vi.fn(async () =>
      new Response(
        makeSseStream([
          `data: ${JSON.stringify({ choices: [{ delta: { content: "部分回答内容" } }] })}\n\n`,
        ]),
        { status: 200, headers: { "Content-Type": "text/event-stream" } },
      ),
    ) as any;

    try {
      const res = await runAgentTurn({
        query: "适合跳槽吗？",
        orchestration,
        mode: "server",
        trial: { device: "dev-test" },
      });
      expect(res.markdown).toBe("部分回答内容");
      expect(res.partial).toBe(true);
      expect(res.interruptedError).toContain("未收到结束标记");
      expect(res.fallbackUsed).toBe(true);
      expect(res.synthesisCards.length).toBeGreaterThanOrEqual(1);
    } finally {
      globalThis.fetch = prevFetch;
    }
  });

  it("matches canonical subject & compacts long sourceSignature per turnRequestCases fixtures", async () => {
    const canonicalCase = fixtures.turnRequestCases.find(
      (c) => c.name === "browser_canonical_subject_and_long_signature",
    );
    expect(canonicalCase).toBeDefined();
    const expectedCtx = canonicalCase!.request.agentContext;
    const rawLongSig = expectedCtx.groundedFacts![0].sourceSignature!;
    expect(Array.from(rawLongSig).length).toBeGreaterThan(200);

    const selfProfile: UserProfile = {
      id: "profile-self-sample",
      name: expectedCtx.subject!.displayName!,
      gender: "female",
      date: "1995-03-14",
      time: "10:30:00",
      zone: "+08:00",
      longitude: 116.4074,
      latitude: 39.9042,
      isSample: true,
      createdAt: 1,
      updatedAt: 1,
    };
    const partnerProfile: UserProfile = {
      id: "profile-partner-1",
      name: expectedCtx.subject!.partnerLabel!,
      gender: "male",
      date: "1994-05-20",
      time: "08:00:00",
      zone: "+08:00",
      longitude: 116.4074,
      latitude: 39.9042,
      createdAt: 1,
      updatedAt: 1,
    };
    const orchestration = makeOrchestration("comprehensive_natal", [
      {
        key: "bazi",
        label: "四柱八字",
        status: "computed",
        summary: expectedCtx.groundedFacts![0].summary,
        sourceSignature: rawLongSig,
        kind: "bazi",
        menuId: "bazi",
      },
    ]);

    const payloadA = buildAgentTurnContextPayload({
      query: canonicalCase!.request.messages[0].content,
      orchestration,
      selfProfile,
      partnerProfile,
      mode: "server",
    });
    const payloadB = buildAgentTurnContextPayload({
      query: canonicalCase!.request.messages[0].content,
      orchestration,
      selfProfile,
      partnerProfile,
      mode: "server",
    });

    expect(payloadA.subject).toEqual({
      displayName: "示例命主",
      gender: "female",
      hasBirth: true,
      hasPartner: true,
      partnerLabel: "伴侣档案",
      isSample: true,
    });
    expect(payloadA.subject).not.toHaveProperty("name");
    expect(payloadA.subject).not.toHaveProperty("partnerName");

    const sigA = payloadA.groundedFacts[0].sourceSignature!;
    const sigB = payloadB.groundedFacts[0].sourceSignature!;
    expect(sigA).toBe(sigB);
    expect(sigA).toMatch(/^sig:bazi:\d+:[0-9a-f]{16}$/);
    expect(Array.from(sigA).length).toBeLessThan(128);
    expect(compactSourceSignature("sha256:abc123def456", "relative")).toBe("sha256:abc123def456");

    let sentBody: any = null;
    globalThis.fetch = vi.fn(async (_url, init) => {
      sentBody = JSON.parse(String(init?.body));
      return new Response(
        makeSseStream([
          `data: ${JSON.stringify({ choices: [{ delta: { content: "已实算" } }] })}\n\n`,
          "data: [DONE]\n\n",
        ]),
        { status: 200, headers: { "Content-Type": "text/event-stream" } },
      );
    }) as any;

    try {
      await runAgentTurn({
        query: canonicalCase!.request.messages[0].content,
        orchestration,
        selfProfile,
        partnerProfile,
        mode: "server",
        trial: { device: "dev-test" },
      });
      expect(sentBody?.agentContext?.subject).toEqual(payloadA.subject);
      expect(sentBody?.agentContext?.groundedFacts?.[0]?.sourceSignature).toBe(sigA);
    } finally {
      globalThis.fetch = prevFetch;
    }
  });
});
