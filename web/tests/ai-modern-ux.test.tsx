import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  inferModelCapabilities,
  modelCapabilitySearchTerms,
  resolveProviderIconForConfig,
} from "../../shared/ai/model-capabilities";
import {
  consumeOpenRouterOAuthCallback,
  exchangeOpenRouterAuthCode,
  prepareOpenRouterOAuthRedirect,
  upsertOpenRouterProfileFromKey,
} from "../src/ai/openRouterAuth";
import {
  appendMessageVariant,
  applyVariantSelection,
  formatElapsedDuration,
} from "../src/ai/messageVariants";
import { AiComposerModelControls } from "../src/ai/AiComposerModelControls";
import { OracleChronicle } from "../src/ai/oracle/OracleChronicle";
import { OracleCommandBar } from "../src/ai/oracle/OracleCommandBar";
import { AiChatStreamView } from "../src/ai/AiChatStreamView";
import { loadObservationPreferences } from "../src/pages/home/observation/observationPrefs";
import {
  getDefaultCustomConfig,
  getStoredAiMode,
  loadCustomApiProfiles,
  type ChatMessage,
  type CustomApiProfile,
} from "../src/aiModelService";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("模型能力徽标与品牌图标推导", () => {
  it("准确推导推理、免费、长上下文、工具与视觉能力，并支持中文关键词搜索", () => {
    const r1 = inferModelCapabilities("deepseek-reasoner");
    expect(r1.map((b) => b.id)).toEqual(expect.arrayContaining(["reasoning", "long", "tools"]));
    expect(modelCapabilitySearchTerms("deepseek-reasoner")).toContain("推理");

    const openRouterFree = inferModelCapabilities("deepseek/deepseek-chat-v3-0324:free");
    expect(openRouterFree.map((b) => b.id)).toContain("free");

    const localOllama = inferModelCapabilities("qwen2.5:latest", {
      endpoint: "http://127.0.0.1:11434/v1",
      protocol: "ollama",
    });
    expect(localOllama.map((b) => b.id)).toContain("free");

    const gpt4o = inferModelCapabilities("gpt-4o");
    expect(gpt4o.map((b) => b.id)).toEqual(expect.arrayContaining(["long", "tools", "vision"]));
  });

  it("按接口基址、协议与模型名推导官方品牌图标", () => {
    expect(resolveProviderIconForConfig({ endpoint: "https://api.deepseek.com/v1" })).toBe("deepseek-color");
    expect(resolveProviderIconForConfig({ endpoint: "https://openrouter.ai/api/v1" })).toBe("openrouter");
    expect(resolveProviderIconForConfig({ protocol: "anthropic" })).toBe("anthropic");
    expect(resolveProviderIconForConfig({ model: "claude-sonnet-4" })).toBe("anthropic");
    expect(resolveProviderIconForConfig({ model: "glm-4.5-flash" })).toBe("zhipu-color");
  });
});

describe("OpenRouter OAuth PKCE 一键授权", () => {
  it("生成 PKCE 挑战地址、消费回调清理 URL 并将密钥写入本机供应商配置", async () => {
    const authUrl = await prepareOpenRouterOAuthRedirect({
      origin: "http://127.0.0.1:5173",
      pathname: "/",
      returnPath: "/ai",
    });
    const parsed = new URL(authUrl);
    expect(parsed.origin).toBe("https://openrouter.ai");
    expect(parsed.pathname).toBe("/auth");
    expect(parsed.searchParams.get("code_challenge_method")).toBe("S256");
    expect(parsed.searchParams.get("code_challenge")).toBeTruthy();
    expect(parsed.searchParams.get("callback_url")).toBe("http://127.0.0.1:5173/?openrouter_oauth=1");

    window.history.replaceState({}, "", "/?openrouter_oauth=1&code=or-code-test-123");
    const callback = consumeOpenRouterOAuthCallback();
    expect(callback).not.toBeNull();
    expect(callback?.code).toBe("or-code-test-123");
    expect(callback?.verifier.length).toBeGreaterThanOrEqual(32);
    expect(window.location.search).toBe("");

    const mockFetch = vi.fn(async () =>
      new Response(JSON.stringify({ key: "sk-or-v1-live-test-key" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    const exchanged = await exchangeOpenRouterAuthCode(
      callback!.code,
      callback!.verifier,
      mockFetch as unknown as typeof fetch,
    );
    expect(exchanged.key).toBe("sk-or-v1-live-test-key");
    expect(mockFetch).toHaveBeenCalledWith(
      "https://openrouter.ai/api/v1/auth/keys",
      expect.objectContaining({ method: "POST" }),
    );

    const saved = upsertOpenRouterProfileFromKey(exchanged.key);
    expect(saved.profile.name).toBe("OpenRouter");
    expect(saved.profile.config.apiKey).toBe("sk-or-v1-live-test-key");
    expect(getStoredAiMode()).toBe("custom");
    expect(loadCustomApiProfiles().state.profiles).toHaveLength(1);
  });
});

describe("统一品牌模型面板（搜索、能力徽标、星标收藏、一步切换）", () => {
  const providers: CustomApiProfile[] = [
    {
      id: "p-deepseek",
      name: "DeepSeek",
      models: ["deepseek-chat", "deepseek-reasoner"],
      config: {
        ...getDefaultCustomConfig(),
        providerPreset: "deepseek",
        endpoint: "https://api.deepseek.com/v1",
        model: "deepseek-chat",
      },
    },
    {
      id: "p-zhipu",
      name: "智谱 GLM",
      models: ["glm-4.5-flash"],
      config: {
        ...getDefaultCustomConfig(),
        providerPreset: "custom",
        endpoint: "https://open.bigmodel.cn/api/paas/v4",
        model: "glm-4.5-flash",
      },
    },
  ];

  it("支持按能力关键词搜索、星标置顶收藏及一键切换自定义/云端模型", () => {
    const onModelChange = vi.fn();
    render(
      <AiComposerModelControls
        mode="custom"
        model="deepseek-chat"
        providers={providers}
        customSelection={{ providerId: "p-deepseek", modelId: "deepseek-chat" }}
        serverModel="gpt-4o"
        serverModels={["gpt-4o"]}
        serverModelWeights={{ "gpt-4o": 2 }}
        serverCatalogState="ready"
        thinkingLevel="default"
        reasoningAvailable={false}
        disabled={false}
        onModelChange={onModelChange}
        onThinkingChange={() => {}}
        onManageProviders={() => {}}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "选择模型和推理程度" }));

    const listbox = screen.getByRole("listbox", { name: "对话模型" });
    expect(within(listbox).getByRole("option", { name: "DeepSeek · deepseek-reasoner" })).toBeInTheDocument();
    expect(within(listbox).getByRole("option", { name: "智谱 GLM · glm-4.5-flash" })).toBeInTheDocument();

    // 收藏常用模型
    fireEvent.click(screen.getByRole("button", { name: "收藏常用模型 deepseek-reasoner" }));
    expect(within(listbox).getByRole("group", { name: "收藏" })).toBeInTheDocument();

    // 搜索「免费」只留下免费模型
    fireEvent.change(screen.getByRole("combobox", { name: "对话模型" }), {
      target: { value: "免费" },
    });
    expect(within(listbox).getByRole("option", { name: "智谱 GLM · glm-4.5-flash" })).toBeInTheDocument();
    expect(within(listbox).queryByRole("option", { name: "DeepSeek · deepseek-chat" })).toBeNull();

    // 一键选中自定义模型
    fireEvent.click(within(listbox).getByRole("option", { name: "智谱 GLM · glm-4.5-flash" }));
    expect(onModelChange).toHaveBeenCalledWith({
      providerId: "p-zhipu",
      modelId: "glm-4.5-flash",
    });
  });
});

describe("推演手记（实时秒表 + 自动展开/自动收起）", () => {
  it("思考中自动展开并实时计时，正文开始输出时自动平滑收起", () => {
    vi.useFakeTimers();
    const start = Date.now();
    const { rerender } = render(
      <OracleChronicle
        reasoning="先核对四柱日主强弱，再观流年冲合。"
        streaming={true}
        hasAnswerText={false}
        startedAt={start}
      />,
    );

    const trigger = screen.getByRole("button", { name: /思考中/ });
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(/先核对四柱日主强弱/)).toBeVisible();

    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(trigger).toHaveTextContent(/1\.5s/);

    // 正文开始输出 -> 自动收起，且折叠条不泄露思考尾句（如「最终用中文。」）或「已归卷」
    rerender(
      <OracleChronicle
        reasoning={"先核对四柱日主强弱，再观流年冲合。\n最终用中文。"}
        streaming={false}
        hasAnswerText={true}
        durationMs={2700}
      />,
    );
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveTextContent("思考");
    expect(trigger).toHaveTextContent("2.7s");
    expect(trigger).not.toHaveTextContent("最终用中文");
    expect(trigger).not.toHaveTextContent("已归卷");
  });
});

describe("消息多版本对比、常驻追问芯片与报错就地恢复", () => {
  it("appendMessageVariant 与 applyVariantSelection 正确维护多版本并镜像顶层字段", () => {
    const first: ChatMessage = {
      id: "a1",
      role: "assistant",
      content: "DeepSeek 回答内容",
      createdAt: 1000,
      modelInfo: { provider: "custom", model: "deepseek-chat", providerName: "DeepSeek", durationMs: 3200 },
    };
    const merged = appendMessageVariant(first, {
      id: "a1-v2",
      content: "云端模型回答内容",
      createdAt: 2000,
      modelInfo: { provider: "server", model: "gpt-4o", providerName: "云端模型", durationMs: 4800 },
    });
    expect(merged.variants).toHaveLength(2);
    expect(merged.activeVariantIndex).toBe(1);
    expect(merged.content).toBe("云端模型回答内容");
    expect(merged.modelInfo?.model).toBe("gpt-4o");

    const backToFirst = applyVariantSelection(merged, 0);
    expect(backToFirst.activeVariantIndex).toBe(0);
    expect(backToFirst.content).toBe("DeepSeek 回答内容");
    expect(formatElapsedDuration(5400)).toBe("5.4s");
    expect(formatElapsedDuration(72000)).toBe("1m 12s");
  });

  it("在气泡中渲染模型耗时角标、< 1/2 > 切换器、常驻追问芯片直发，以及报错就地恢复按钮", () => {
    const onSendFollowup = vi.fn();
    const onSelectVariant = vi.fn();
    const onRegenerateTurn = vi.fn();
    const onOpenCustomConfig = vi.fn();

    const messages: ChatMessage[] = [
      { id: "u1", role: "user", content: "今年财运如何？", createdAt: 1000 },
      {
        id: "a1",
        role: "assistant",
        content: "今年财运稳中有进，适合稳健理财。",
        createdAt: 2000,
        modelInfo: {
          provider: "custom",
          providerId: "p-ds",
          providerName: "DeepSeek",
          providerIcon: "deepseek-color",
          model: "deepseek-reasoner",
          durationMs: 5400,
        },
        turnContext: { kind: "general" },
        variants: [
          {
            id: "a1-v1",
            content: "第一版回答",
            createdAt: 1500,
            modelInfo: { provider: "custom", model: "deepseek-chat", durationMs: 2100 },
          },
          {
            id: "a1-v2",
            content: "今年财运稳中有进，适合稳健理财。",
            createdAt: 2000,
            modelInfo: { provider: "custom", model: "deepseek-reasoner", durationMs: 5400 },
          },
        ],
        activeVariantIndex: 1,
      },
    ];

    const onBranch = vi.fn();
    const onReview = vi.fn();
    const { rerender } = render(
      <AiChatStreamView
        chatMessages={messages}
        isStreaming={false}
        streamingText=""
        streamingReasoning=""
        onSendFollowup={onSendFollowup}
        onSelectVariant={onSelectVariant}
        onRegenerateTurn={onRegenerateTurn}
        onOpenCustomConfig={onOpenCustomConfig}
        onBranch={onBranch}
        onReview={onReview}
        hasSession={true}
        serverModels={["gpt-4o"]}
        activeServerModel="gpt-4o"
      />,
    );

    // 模型与耗时归属（无胶囊单行头部，含官方品牌 SVG 与耗时）
    expect(screen.getByText("deepseek-reasoner")).toBeVisible();
    expect(document.querySelector('[data-brand-icon="deepseek-color"]')).not.toBeNull();
    expect(screen.getByText(/5\.4s/)).toBeVisible();

    // 多版本切换 < 2/2 >
    expect(screen.getByText("2/2")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "上一版本回答" }));
    expect(onSelectVariant).toHaveBeenCalledWith("a1", 0);

    // 极简操作栏：低频动作收纳在「更多操作」溢出菜单中，点击展开可用
    expect(screen.queryByRole("button", { name: "生成典藏命书海报" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "更多操作" }));
    expect(screen.getByRole("button", { name: "生成典藏命书海报" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "审阅本条回答" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "审阅本条回答" }));
    expect(onReview).toHaveBeenCalledWith("a1");

    // 常驻追问芯片（无需展开 <details>）点击直接发问
    const followupRegion = screen.getByRole("region", { name: "继续追问" });
    const chips = within(followupRegion).getAllByRole("button");
    expect(chips.length).toBeGreaterThanOrEqual(2);
    fireEvent.click(chips[0]!);
    expect(onSendFollowup).toHaveBeenCalledTimes(1);

    // 中途报错时渲染就地恢复条与一键切云端模型重答
    rerender(
      <AiChatStreamView
        chatMessages={[
          { id: "u1", role: "user", content: "测试报错恢复", createdAt: 1000 },
          {
            id: "a-err",
            role: "assistant",
            content: "",
            partial: true,
            errorDetail: "HTTP 429 rate limit exceeded",
            interruption: { userId: "u1", state: "failed" },
            createdAt: 2000,
            modelInfo: {
              provider: "custom",
              providerId: "p-ds",
              providerName: "DeepSeek",
              model: "deepseek-chat",
            },
          },
        ]}
        isStreaming={false}
        streamingText=""
        streamingReasoning=""
        onRegenerateTurn={onRegenerateTurn}
        onOpenCustomConfig={onOpenCustomConfig}
        hasSession={true}
        serverModels={["gpt-4o"]}
        activeServerModel="gpt-4o"
      />,
    );

    const recovery = screen.getByRole("alert", { name: "本轮生成异常恢复" });
    expect(recovery).toHaveTextContent(/额度不足或触发限流/);
    expect(recovery.querySelector("details > summary")).toHaveTextContent("详情");
    fireEvent.click(within(recovery).getByRole("button", { name: /换云端模型/ }));
    expect(onRegenerateTurn).toHaveBeenCalledWith("a-err", { kind: "server", model: "gpt-4o" });
  });
});

describe("供应商配额、上游同步、上下文窗口仪表与 Token 速度遥测", () => {
  it("模型面板展示供应商实时配额、上下文窗口与自动识别推理提示，并支持一键查配额和同步上游", () => {
    const onRefreshQuota = vi.fn();
    const onSyncModels = vi.fn();
    const providers: CustomApiProfile[] = [
      {
        id: "p-deepseek",
        name: "DeepSeek",
        models: ["deepseek-reasoner"],
        config: {
          ...getDefaultCustomConfig(),
          providerPreset: "deepseek",
          endpoint: "https://api.deepseek.com/v1",
          apiKey: "sk-live-test",
          model: "deepseek-reasoner",
        },
      },
    ];

    render(
      <AiComposerModelControls
        mode="custom"
        model="deepseek-reasoner"
        providers={providers}
        customSelection={{ providerId: "p-deepseek", modelId: "deepseek-reasoner" }}
        thinkingLevel="high"
        reasoningAvailable={true}
        reasoningHint="已从上游目录自动识别推理能力"
        reasoningSource="upstream"
        providerQuotas={{
          "p-deepseek": {
            status: "ok",
            fetchedAt: Date.now(),
            headline: "余 ¥14.00",
            detail: "充值 ¥10.00 · 赠送 ¥4.00",
            currency: "CNY",
          },
        }}
        upstreamMetaMap={{
          "p-deepseek": {
            fetchedAt: Date.now(),
            models: {
              "deepseek-reasoner": {
                id: "deepseek-reasoner",
                contextLength: 131072,
                supportsReasoning: true,
              },
            },
          },
        }}
        onRefreshProviderQuota={onRefreshQuota}
        onSyncProviderModels={onSyncModels}
        disabled={false}
        onModelChange={() => {}}
        onThinkingChange={() => {}}
        onManageProviders={() => {}}
      />,
    );

    const trigger = screen.getByRole("button", { name: "选择模型和推理程度" });
    expect(trigger).not.toHaveTextContent("余 ¥14.00");
    fireEvent.click(trigger);
    expect(screen.getByText("余 ¥14.00")).toBeInTheDocument();

    expect(screen.getAllByText(/131K 上下文/).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "查额度" }));
    expect(onRefreshQuota).toHaveBeenCalledWith("p-deepseek");

    fireEvent.click(screen.getByRole("button", { name: "更新" }));
    expect(onSyncModels).toHaveBeenCalledWith("p-deepseek");
  });

  it("在对话气泡头部仅展示耗时与时间，并将速度、首字耗时与用量收进悬停提示", () => {
    const messages: ChatMessage[] = [
      { id: "u1", role: "user", content: "分析命局", createdAt: 1000 },
      {
        id: "a1",
        role: "assistant",
        content: "命局平和清透，行运顺遂。",
        createdAt: 2000,
        modelInfo: {
          provider: "custom",
          providerName: "DeepSeek",
          model: "deepseek-reasoner",
          durationMs: 4200,
          firstTokenMs: 860,
          promptTokens: 2400,
          completionTokens: 320,
          tokensPerSecond: 78.5,
          usageEstimated: false,
        },
      },
    ];

    render(
      <AiChatStreamView
        chatMessages={messages}
        isStreaming={false}
        streamingText=""
        streamingReasoning=""
      />,
    );

    const meta = document.querySelector(".ai-oracle-header-meta");
    expect(meta).not.toBeNull();
    expect(meta).toHaveTextContent(/4\.2s/);
    expect(screen.queryByText("78.5 tok/s")).toBeNull();
    expect(meta?.getAttribute("title")).toContain("78.5 tok/s");
    expect(meta?.getAttribute("title")).toContain("首字 0.9s");
    expect(meta?.getAttribute("title")).toContain("输入 2,400");
    expect(meta?.getAttribute("title")).toContain("输出 320");
  });

  it("OracleCommandBar 渲染上下文占用圆环仪表与明细浮层，流式输出时展示实时速度", () => {
    const onCompact = vi.fn();
    const onToggleAutoCompact = vi.fn();
    const defaultPrefs = loadObservationPreferences();
    const { rerender } = render(
      <OracleCommandBar
        placement="docked"
        question="后续运势如何？"
        onSetQuestion={() => {}}
        isStreaming={false}
        onSend={() => {}}
        activeChart={null}
        onQuickMountProfile={() => {}}
        onOpenFullMountSheet={() => {}}
        selectedTechniques={["bazi"]}
        techniqueChips={[]}
        onApplyPreset={() => {}}
        onToggleTechnique={() => {}}
        prefs={defaultPrefs}
        onUpdatePrefs={() => {}}
        thinkingLevel="default"
        thinkingAvailable={false}
        onThinkingChange={() => {}}
        aiMode="custom"
        engineLabel="deepseek-chat"
        askMode="chat"
        piToolsAvailable={false}
        onAskModeChange={() => {}}
        onModeChange={() => {}}
        onOpenCustomConfig={() => {}}
        contextMeter={{
          usedTokens: 24500,
          windowTokens: 128000,
          windowSource: "upstream",
          usageExact: true,
          breakdown: {
            systemAndChart: 8200,
            history: 15800,
            draft: 500,
          },
          autoCompact: {
            enabled: true,
            thresholdPercent: 90,
            willCompactOnSend: false,
          },
          onToggleAutoCompact,
          canCompact: true,
          onCompact,
        }}
      />,
    );

    const ctxBtn = screen.getByRole("button", { name: /对话容量已用/ });
    expect(ctxBtn).toHaveTextContent("19%");
    fireEvent.click(ctxBtn);

    expect(screen.getByText("对话容量")).toBeInTheDocument();
    expect(screen.getByText("满 90% 自动压缩")).toBeInTheDocument();
    expect(screen.getByText("25K / 128K")).toBeInTheDocument();
    expect(screen.queryByText("上游实测上限")).toBeNull();
    const autoToggle = screen.getByRole("checkbox", { name: "自动精简对话" });
    expect(autoToggle).toBeChecked();
    fireEvent.click(autoToggle);
    expect(onToggleAutoCompact).toHaveBeenCalledWith(false);
    fireEvent.click(screen.getByRole("button", { name: "压缩记录" }));
    expect(onCompact).toHaveBeenCalledTimes(1);

    rerender(
      <OracleCommandBar
        placement="docked"
        question=""
        onSetQuestion={() => {}}
        isStreaming={true}
        onSend={() => {}}
        onStopStream={() => {}}
        activeChart={null}
        onQuickMountProfile={() => {}}
        onOpenFullMountSheet={() => {}}
        selectedTechniques={["bazi"]}
        techniqueChips={[]}
        onApplyPreset={() => {}}
        onToggleTechnique={() => {}}
        prefs={defaultPrefs}
        onUpdatePrefs={() => {}}
        thinkingLevel="default"
        thinkingAvailable={false}
        onThinkingChange={() => {}}
        aiMode="custom"
        engineLabel="deepseek-chat"
        askMode="chat"
        piToolsAvailable={false}
        onAskModeChange={() => {}}
        onModeChange={() => {}}
        onOpenCustomConfig={() => {}}
        liveStreamStats={{ tokensPerSecond: 64.2, outputTokens: 180 }}
      />,
    );

    expect(screen.getByText("64.2 tok/s")).toBeVisible();
    expect(screen.getByText("约 180")).toBeVisible();
  });

  it("模型面板直接渲染 ClinePass 三窗口滚动配额条与余额，不渲染任何外部控制台跳转", () => {
    const providers: CustomApiProfile[] = [
      {
        id: "p-cline",
        name: "ClinePass",
        models: ["cline-pass/deepseek-v4-pro"],
        config: {
          ...getDefaultCustomConfig(),
          providerPreset: "custom",
          endpoint: "https://api.cline.bot/api/v1",
          apiKey: "sk-cline-demo",
          model: "cline-pass/deepseek-v4-pro",
        },
      },
    ];

    render(
      <AiComposerModelControls
        mode="custom"
        model="cline-pass/deepseek-v4-pro"
        providers={providers}
        customSelection={{ providerId: "p-cline", modelId: "cline-pass/deepseek-v4-pro" }}
        thinkingLevel="default"
        reasoningAvailable={true}
        providerQuotas={{
          "p-cline": {
            status: "ok",
            fetchedAt: Date.now(),
            headline: "5h 13% · 周 24%",
            planName: "Cline Pass (Monthly)",
            balanceLabel: "预付余额 $0.50",
            usedPercent: 24,
            windows: [
              { id: "five_hour", label: "5 小时窗口", shortLabel: "5h", percentUsed: 12.5 },
              { id: "weekly", label: "7 日窗口", shortLabel: "周", percentUsed: 24 },
              { id: "monthly", label: "月度窗口", shortLabel: "月", percentUsed: 6 },
            ],
          },
        }}
        disabled={false}
        onModelChange={() => {}}
        onThinkingChange={() => {}}
        onManageProviders={() => {}}
      />,
    );

    const trigger = screen.getByRole("button", { name: "选择模型和推理程度" });
    // 配额胶囊已迁至融合监测胶囊，模型按钮保持简洁不被挤占
    expect(trigger).not.toHaveTextContent("5h 13%");
    fireEvent.click(trigger);

    expect(screen.getByText("12.5%")).toBeInTheDocument();
    expect(screen.getByText("24%")).toBeInTheDocument();
    expect(screen.getByText("6%")).toBeInTheDocument();
    expect(screen.getByText("预付余额 $0.50")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /控制台/ })).toBeNull();
  });

  it("底部栏将上下文与配额合二为一为单颗融合胶囊，并按模型能力独立显隐动态推理胶囊（支持关闭档）", () => {
    const onRefreshQuota = vi.fn();
    const onThinkingChange = vi.fn();
    const onCompact = vi.fn();
    const defaultPrefs = loadObservationPreferences();

    const { rerender } = render(
      <OracleCommandBar
        placement="docked"
        question=""
        onSetQuestion={() => {}}
        isStreaming={false}
        onSend={() => {}}
        activeChart={null}
        onQuickMountProfile={() => {}}
        onOpenFullMountSheet={() => {}}
        selectedTechniques={["bazi"]}
        techniqueChips={[]}
        onApplyPreset={() => {}}
        onToggleTechnique={() => {}}
        prefs={defaultPrefs}
        onUpdatePrefs={() => {}}
        thinkingLevel="medium"
        thinkingAvailable={true}
        reasoningModel="cline-pass/deepseek-v4.1-flash-1017"
        reasoningSupport={{
          supported: true,
          supportsOff: true,
          source: "upstream",
          levels: ["off", "default", "low", "medium", "high"],
          wireFormat: "openai-compatible-effort",
          offWireFormat: "reasoning-effort-none",
          hint: "已从上游目录自动识别推理能力",
        }}
        onThinkingChange={onThinkingChange}
        aiMode="custom"
        engineLabel="ClinePass · deepseek-v4.1-flash-1017"
        askMode="chat"
        piToolsAvailable={false}
        onAskModeChange={() => {}}
        onModeChange={() => {}}
        onOpenCustomConfig={() => {}}
        contextMeter={{
          usedTokens: 453,
          windowTokens: 1_048_576,
          windowSource: "upstream",
          usageExact: false,
          breakdown: { systemAndChart: 300, history: 120, draft: 33 },
          canCompact: true,
          onCompact,
        }}
        quotaMeter={{
          mode: "custom",
          providerId: "p-cline",
          providerName: "ClinePass",
          customQuota: {
            status: "ok",
            fetchedAt: Date.now(),
            planName: "Cline Pass (Monthly)",
            periodEnd: "2026-12-18T00:00:00Z",
            balanceLabel: "预付余额 $0.50",
            headline: "5h 0% · 周 0%",
            usedPercent: 15,
            windows: [
              { id: "five_hour", label: "5 小时窗口", shortLabel: "5h", percentUsed: 0 },
              { id: "weekly", label: "7 日窗口", shortLabel: "周", percentUsed: 0 },
              { id: "monthly", label: "月度窗口", shortLabel: "月", percentUsed: 15 },
            ],
            rateLimit: { capturedAt: Date.now(), requestsLimit: 100, requestsRemaining: 98 },
          },
          onRefresh: onRefreshQuota,
        }}
      />,
    );

    // 1. 单颗融合胶囊同时呈现对话容量与额度
    const telemetryBtn = screen.getByRole("button", { name: /对话容量已用.*剩余额度 5h 0% · 周 0%/ });
    expect(telemetryBtn).toHaveTextContent("453/1.0M");
    expect(telemetryBtn).toHaveTextContent("5h 0% · 周 0%");

    fireEvent.click(telemetryBtn);
    expect(screen.getByText("对话容量")).toBeInTheDocument();
    expect(screen.getByText("ClinePass 额度")).toBeInTheDocument();
    expect(screen.getByText("Cline Pass (Monthly)")).toBeInTheDocument();
    expect(screen.getByText("预付余额 $0.50")).toBeInTheDocument();
    expect(screen.getByText("5 小时")).toBeInTheDocument();
    expect(screen.getByText("7 天")).toBeInTheDocument();
    expect(screen.getByText("本月")).toBeInTheDocument();
    expect(screen.getByText(/请求余 98\/100/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /控制台/ })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "刷新" }));
    expect(onRefreshQuota).toHaveBeenCalledTimes(1);

    // 2. 独立推理按钮展示动态支持档位并可一步切换关闭/高档
    const reasoningBtn = screen.getByRole("button", { name: /模型推理程度：中/ });
    expect(reasoningBtn).toHaveTextContent("中");
    fireEvent.click(reasoningBtn);
    expect(screen.getByText("思考深度")).toBeInTheDocument();
    expect(screen.queryByText("上游自动识别")).toBeNull();
    expect(screen.getByRole("button", { name: "关闭" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "极高" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "关闭" }));
    expect(onThinkingChange).toHaveBeenCalledWith("off");

    // 3. 极简「+」三合一菜单内切换到「口径」，确认不再存在重复的「思考深度」控件
    fireEvent.click(screen.getByRole("button", { name: "添加参考资料与偏好" }));
    fireEvent.click(screen.getByRole("button", { name: /口径/ }));
    expect(screen.getByText("解读口径")).toBeInTheDocument();
    expect(screen.queryByText("思考深度")).toBeNull();

    // 4. 不支持推理的模型自动隐藏独立推理按钮；挂载命盘时顶部显示轻量上下文芯片
    rerender(
      <OracleCommandBar
        placement="docked"
        question=""
        onSetQuestion={() => {}}
        isStreaming={false}
        onSend={() => {}}
        activeChart={{ id: "c1", name: "林清", recordType: "natal" } as any}
        onQuickMountProfile={() => {}}
        onOpenFullMountSheet={() => {}}
        selectedTechniques={["bazi"]}
        techniqueChips={[{ key: "bazi", label: "八字", category: "eastern", categoryLabel: "中式命理", status: "ready", chars: 120, snippet: "" }]}
        onApplyPreset={() => {}}
        onToggleTechnique={() => {}}
        prefs={defaultPrefs}
        onUpdatePrefs={() => {}}
        thinkingLevel="default"
        thinkingAvailable={false}
        onThinkingChange={onThinkingChange}
        aiMode="custom"
        engineLabel="deepseek-chat"
        askMode="chat"
        piToolsAvailable={false}
        onAskModeChange={() => {}}
        onModeChange={() => {}}
        onOpenCustomConfig={() => {}}
      />,
    );
    expect(screen.queryByRole("button", { name: /模型推理程度/ })).toBeNull();
    expect(screen.getByRole("group", { name: "当前已关联资料" })).toHaveTextContent("林清");
  });

  it("OracleChronicle 折叠不挂 hidden 属性而用 inert 与 aria-hidden 保留平滑弹簧过渡", () => {
    const { container } = render(
      <OracleChronicle
        reasoning="先校对真太阳时，再核对命宫主星与四化飞星。"
        streaming={false}
        hasAnswerText={true}
        durationMs={1400}
      />,
    );

    const collapse = container.querySelector(".xy-chronicle-collapse") as HTMLElement | null;
    expect(collapse).not.toBeNull();
    expect(collapse).not.toHaveAttribute("hidden");
    expect(collapse).toHaveAttribute("data-open", "false");
    expect(collapse).toHaveAttribute("aria-hidden", "true");
    expect(collapse).toHaveAttribute("inert");

    const trigger = screen.getByRole("button", { name: /思考/ });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveAttribute("aria-controls", collapse!.id);

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(collapse).not.toHaveAttribute("hidden");
    expect(collapse).toHaveAttribute("data-open", "true");
    expect(collapse).toHaveAttribute("aria-hidden", "false");
    expect(collapse).not.toHaveAttribute("inert");
  });

  it("OracleChronicle 渲染查阅资料记录时使用人话「查询条件：」而非「入参：」", () => {
    render(
      <OracleChronicle
        hasAnswerText={false}
        toolTraces={[
          {
            id: "trace-1",
            toolName: "search_materials",
            label: "检索本机资料",
            state: "sent",
            argsSummary: "关键词：用神",
            resultPreview: "找到 1 条匹配资料",
            resultChars: 120,
            timestamp: 1000,
          },
        ]}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /步骤/ }));
    expect(screen.getByText("查阅资料记录")).toBeVisible();
    expect(screen.getByText("查询条件：关键词：用神")).toBeVisible();
    expect(screen.queryByText(/入参：/)).toBeNull();
  });

  it("AiChatStreamView 流式输出使用内联微光竖针并清洗未闭合证据标记", () => {
    const messages: ChatMessage[] = [
      { id: "u1", role: "user", content: "推演流年", createdAt: 1000 },
    ];
    const { container } = render(
      <AiChatStreamView
        chatMessages={messages}
        isStreaming={true}
        streamingText={"命局透干【依据:bazi-daymaster】可参看【依据:half"}
        streamingReasoning=""
      />,
    );

    expect(container.querySelector(".xy-streaming-needle")).not.toBeNull();
    expect(container.querySelector(".xy-streaming-evidence")).toHaveTextContent("[依据 1]");
    expect(container.textContent).not.toContain("【依据:half");
  });
});
