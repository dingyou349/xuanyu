import { describe, expect, it, vi } from "vitest";
import fixtures from "../../shared/ai/agent-protocol-fixtures.json";
import { createAgentContextStore } from "../src/ai/agent/agentContextStore";
import { DEFAULT_INSTANT_CASE_LOCATION } from "../src/ai/agent/dimensionCalculators";
import { classifyIntentLocally, planAgentTurn } from "../src/ai/agent/intentRouter";
import { orchestrateMultiDimServices } from "../src/ai/agent/multiDimOrchestrator";
import { buildSmartFollowups } from "../src/ai/agent/smartFollowups";
import type { AgentPlanRequest } from "../src/ai/agent/types";
import { calculateChartOffline } from "../src/platform/offlineCalculationEngine";
import type { UserProfile } from "../src/profile/profileManager";

const SELF_PROFILE: UserProfile = {
  id: "test-self",
  name: "测试命主",
  gender: "male",
  date: "1992-05-16",
  time: "09:30:00",
  zone: "+08:00",
  longitude: 120.15,
  latitude: 30.28,
  cityName: "杭州",
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
};

const PARTNER_PROFILE: UserProfile = {
  id: "test-partner",
  name: "合盘对象",
  gender: "female",
  date: "1994-10-20",
  time: "14:15:00",
  zone: "+08:00",
  longitude: 121.47,
  latitude: 31.23,
  cityName: "上海",
  createdAt: 1700000000001,
  updatedAt: 1700000000001,
};

describe("intentRouter & Go↔TS golden fixture parity", () => {
  it("matches every planCase in shared/ai/agent-protocol-fixtures.json", () => {
    for (const testCase of fixtures.planCases) {
      const result = classifyIntentLocally(testCase.request as AgentPlanRequest);
      expect(result, `fixture case: ${testCase.name}`).toEqual(testCase.expected);
    }
  });

  it("planAgentTurn enriches from /api/v2/ai/agent/plan when reachable and falls back locally on network failure", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify(fixtures.planCases[0].expected), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    const prevFetch = globalThis.fetch;
    globalThis.fetch = fetchMock as any;
    try {
      const serverPlan = await planAgentTurn(fixtures.planCases[0].request as AgentPlanRequest);
      expect(serverPlan.source).toBe("server");
      expect(serverPlan.intent).toBe("annual_luck");
      expect(fetchMock).toHaveBeenCalledTimes(1);
    } finally {
      globalThis.fetch = prevFetch;
    }

    const failingFetch = vi.fn(async () => {
      throw new TypeError("network down");
    });
    globalThis.fetch = failingFetch as any;
    try {
      const fallbackPlan = await planAgentTurn(fixtures.planCases[2].request as AgentPlanRequest);
      expect(fallbackPlan.source).toBe("local");
      expect(fallbackPlan.intent).toBe("career_wealth");
      expect(fallbackPlan.primaryStageKind).toBe("ziwei");
    } finally {
      globalThis.fetch = prevFetch;
    }
  });

  it("preserves user-pinned techniques when preferredMode is custom", () => {
    const plan = classifyIntentLocally({
      query: "帮我看看今年的运势",
      hasSelfProfile: true,
      hasPartnerProfile: false,
      preferredMode: "custom",
      mountedTechniques: ["qizheng"],
    });
    expect(plan.recommendedTechniques.some((t) => t.key === "qizheng")).toBe(true);
  });
});

describe("multiDimOrchestrator 6-dimension computation & grounding", () => {
  it("computes real bazi & ziwei Chart objects and honest missing astro facts for annual_luck", async () => {
    const plan = classifyIntentLocally({
      query: "我今年下半年事业和感情会有转机吗？",
      hasSelfProfile: true,
      hasPartnerProfile: false,
      activeChartKind: "bazi",
    });

    const result = await orchestrateMultiDimServices({
      query: "我今年下半年事业和感情会有转机吗？",
      plan,
      selfProfile: SELF_PROFILE,
    });

    expect(result.projection.primaryChart?.kind).toBe("bazi");
    expect(result.projection.secondaryCharts.bazi).toBeDefined();
    expect(result.projection.secondaryCharts.ziwei).toBeDefined();

    const baziFact = result.groundedFacts.find((f) => f.key === "bazi");
    const ziweiFact = result.groundedFacts.find((f) => f.key === "ziwei");
    expect(baziFact?.status).toBe("computed");
    expect(baziFact?.sourceSignature.length).toBeGreaterThan(5);
    expect(baziFact?.anchor?.menuId).toBe("bazi");
    expect(ziweiFact?.status).toBe("computed");
    expect(ziweiFact?.anchor?.menuId).toBe("ziwei");
  });

  it("Dimension 3: flags missingPartnerProfile and completes single-chart read when partner is absent", async () => {
    const plan = classifyIntentLocally({
      query: "我和对象合盘怎么样？",
      hasSelfProfile: true,
      hasPartnerProfile: false,
    });

    const singleRes = await orchestrateMultiDimServices({
      query: "我和对象合盘怎么样？",
      plan,
      selfProfile: SELF_PROFILE,
      partnerProfile: null,
    });

    expect(singleRes.actions.missingPartnerProfile).toBe(true);
    expect(singleRes.projection.primaryChart).not.toBeNull();
    expect(singleRes.groundedFacts.some((f) => f.key === "bazi" && f.status === "computed")).toBe(true);
    expect(singleRes.groundedFacts.some((f) => f.key === "relative" && f.status === "missing")).toBe(true);
  });

  it("Dimension 3: executes bazi hehun & ziwei dual-chart computation when partner is provided", async () => {
    const plan = classifyIntentLocally({
      query: "我和对象合盘怎么样？",
      hasSelfProfile: true,
      hasPartnerProfile: true,
    });

    const pairRes = await orchestrateMultiDimServices({
      query: "我和对象合盘怎么样？",
      plan,
      selfProfile: SELF_PROFILE,
      partnerProfile: PARTNER_PROFILE,
    });

    expect(pairRes.actions.missingPartnerProfile).toBeUndefined();
    expect(pairRes.projection.partnerChart).not.toBeNull();
    const baziHehun = pairRes.groundedFacts.find((f) => f.key === "bazi");
    const zwPair = pairRes.groundedFacts.find((f) => f.key === "ziwei");
    expect(baziHehun?.status).toBe("computed");
    expect(baziHehun?.detail).toContain("日柱");
    expect(zwPair?.status).toBe("computed");
    expect(zwPair?.detail).toContain("四化");
  });

  it("Dimension 5: uses fallback coordinates (116.40°E, 39.90°N, +08:00) with explicit disclosure when location missing", async () => {
    const plan = classifyIntentLocally({
      query: "起一卦问这次合作能成吗？",
      hasSelfProfile: false,
      hasPartnerProfile: false,
    });

    const divRes = await orchestrateMultiDimServices({
      query: "起一卦问这次合作能成吗？",
      plan,
      selfProfile: null,
    });

    expect(divRes.actions.usedDefaultLocation).toBe(true);
    expect(divRes.actions.locationDisclosure).toContain("116.40°E");
    expect(divRes.actions.locationDisclosure).toContain("39.90°N");
    expect(divRes.actions.locationDisclosure).toContain("+08:00");
    expect(DEFAULT_INSTANT_CASE_LOCATION.longitude).toBe(116.4);
    expect(divRes.projection.primaryChart?.kind).toBe("qimen");
    expect(divRes.projection.secondaryCharts.guazhan).toBeDefined();
    expect(divRes.projection.secondaryCharts["liureng-gods"]).toBeDefined();
    expect(divRes.groundedFacts.some((f) => f.key === "qimen" && f.status === "computed" && Boolean(f.disclosure))).toBe(true);
  });

  it("Dimension 6: executes bounded 7-14 day huangli/rizi zeri scan and projects a calendar Chart", async () => {
    const plan = classifyIntentLocally({
      query: "下周哪天适合搬家、签约？",
      hasSelfProfile: true,
      hasPartnerProfile: false,
    });

    const electionRes = await orchestrateMultiDimServices({
      query: "下周哪天适合搬家、签约？",
      plan,
      selfProfile: SELF_PROFILE,
      electionOptions: { startDate: "2026-12-14", windowDays: 30 }, // clamped to 14
    });

    expect(electionRes.actions.zeriWindow?.days).toBe(14);
    expect(electionRes.actions.zeriWindow?.startDate).toBe("2026-12-14");
    expect(electionRes.actions.zeriWindow?.endDate).toBe("2026-12-27");
    expect(electionRes.projection.primaryChart?.kind).toBe("calendar");
    expect(electionRes.groundedFacts.some((f) => f.key === "huangli" && f.status === "computed")).toBe(true);
    expect(electionRes.groundedFacts.some((f) => f.key === "rizi" && f.status === "computed")).toBe(true);
  });
});

describe("agentContextStore abort-safe subject switching", () => {
  it("aborts in-flight turn on profile switch and prevents stale data bleed", async () => {
    const store = createAgentContextStore({ selfProfile: SELF_PROFILE });
    const signals: AbortSignal[] = [];

    const slowTurnPromise = store.submitTurn({
      query: "看看我的事业运势",
      mode: "offline",
      preferRemotePlan: false,
      calculateChart: async (kind, name, params, signal) => {
        if (signal) signals.push(signal);
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(resolve, 60);
          signal?.addEventListener(
            "abort",
            () => {
              clearTimeout(timer);
              reject(new DOMException("aborted", "AbortError"));
            },
            { once: true },
          );
        });
        return {
          kind,
          name,
          params: params as any,
          coreVersion: "test",
          result: {},
          calculatedAt: new Date().toISOString(),
        };
      },
    });

    await new Promise((r) => setTimeout(r, 10));
    expect(store.getSnapshot().busy).toBe(true);
    store.setSelfProfile(PARTNER_PROFILE);

    const snapAfterSwitch = store.getSnapshot();
    expect(snapAfterSwitch.busy).toBe(false);
    expect(snapAfterSwitch.selfProfile?.id).toBe(PARTNER_PROFILE.id);
    expect(snapAfterSwitch.orchestration).toBeNull();
    expect(snapAfterSwitch.switchNotification).toContain(PARTNER_PROFILE.name);
    expect(signals[0]?.aborted).toBe(true);

    const turnResult = await slowTurnPromise;
    expect(turnResult).toBeNull();
    expect(store.getSnapshot().orchestration).toBeNull();
  });

  it("uses historyOverride when provided so restored/compacted sessions keep prior context", async () => {
    const store = createAgentContextStore({ selfProfile: SELF_PROFILE });
    const prevFetch = globalThis.fetch;
    let capturedBody: any = null;
    globalThis.fetch = vi.fn(async (_url, init) => {
      capturedBody = JSON.parse(String(init?.body));
      return new Response(
        new ReadableStream({
          start(controller) {
            const enc = new TextEncoder();
            controller.enqueue(enc.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: "承接历史继续解答" } }] })}\n\n`));
            controller.enqueue(enc.encode("data: [DONE]\n\n"));
            controller.close();
          },
        }),
        { status: 200, headers: { "Content-Type": "text/event-stream" } },
      );
    }) as any;

    try {
      const turn = await store.submitTurn({
        query: "那下一步怎么做？",
        mode: "server",
        trial: { device: "dev-test" },
        preferRemotePlan: false,
        historyOverride: [
          { role: "user", content: "上一轮问题" },
          { role: "assistant", content: "上一轮实算摘要" },
        ],
      });
      expect(turn?.status).toBe("done");
      expect(capturedBody?.messages?.slice(0, 3)).toEqual([
        { role: "user", content: "上一轮问题" },
        { role: "assistant", content: "上一轮实算摘要" },
        { role: "user", content: "那下一步怎么做？" },
      ]);
    } finally {
      globalThis.fetch = prevFetch;
    }
  });

  it("does not allow an in-flight precomputeInitialOrchestration to overwrite a subsequent submitTurn orchestration", async () => {
    const store = createAgentContextStore({ selfProfile: SELF_PROFILE });
    const resolvers: Array<() => void> = [];

    const precomputePromise = store.precomputeInitialOrchestration({
      calculateChart: (kind, name, params) =>
        new Promise((resolve) => {
          resolvers.push(() =>
            resolve({
              kind,
              name,
              params: params as any,
              coreVersion: "test",
              result: { pillars: {} },
              calculatedAt: new Date().toISOString(),
            }),
          );
        }),
    });

    await new Promise((r) => setTimeout(r, 10));

    const divTurn = await store.submitTurn({
      query: "起一卦问这次合作能成吗？",
      mode: "offline",
      preferRemotePlan: false,
      calculateChart: async (kind, name, params) =>
        calculateChartOffline({ kind, name, params }) as any,
    });
    expect(divTurn?.orchestration?.projection.primaryKind).toBe("qimen");
    expect(store.getSnapshot().orchestration?.projection.primaryKind).toBe("qimen");

    for (const resolve of resolvers) resolve();
    await precomputePromise;

    expect(store.getSnapshot().orchestration?.projection.primaryKind).toBe("qimen");
  });

  it("filters out all forbidden user-copy and internal terms in buildSmartFollowups", () => {
    const forbiddenCandidates = [
      "请前往PC端查看完整命盘解析",
      "在PC 宿主打开更多设置项",
      "对比原版引擎的流年推演结果",
      "检查本仓数据是否已完成同步",
      "切换到源码工作台查看盘面",
      "右侧视图（chart）如何导出",
      "触发窗口回传后继续提问",
      "无需确认码即可进入下一步",
      "如何配置接口凭据与API密钥",
      "您的未取数退化方案是什么",
    ];
    const result = buildSmartFollowups({
      llmFollowups: forbiddenCandidates,
    });
    expect(result).toHaveLength(3);
    for (const item of result) {
      for (const bad of [
        "您",
        "接口",
        "凭据",
        "未取数",
        "PC端",
        "PC 宿主",
        "原版引擎",
        "本仓",
        "源码工作台",
        "退化方案",
        "ChartComp",
        "（chart）",
        "窗口回传",
        "无需确认码",
        "API",
      ]) {
        expect(item).not.toContain(bad);
      }
    }
  });
});
