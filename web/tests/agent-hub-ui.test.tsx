// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AgentObservatoryCoordinatorProvider } from "../src/ai/hub/coordinatorContext";
import { AgentHubWorkspace } from "../src/ai/hub/AgentHubWorkspace";
import { loadCustomApiProfiles, saveCustomApiProfiles, setStoredAiMode } from "../src/aiModelService";
import { setMobileHomePane } from "../src/mobile/mobileHomeBridge";
import { DualCoreObservatory } from "../src/pages/observatory/DualCoreObservatory";
import { closeMobileArtifactSheet, openMobileArtifactSheet } from "../src/mobile/mobileHomeBridge";
import { saveProfile, setActiveProfileId, type UserProfile } from "../src/profile/profileManager";
import { useAgentObservatoryCoordinator } from "../src/app/useAgentObservatoryCoordinator";
import type { Chart } from "../src/types";

const SAMPLE_PROFILE: UserProfile = {
  id: "sample-demo-1",
  name: "示例命主",
  gender: "female",
  date: "1996-05-18",
  time: "08:30:00",
  zone: "+08:00",
  cityName: "上海",
  longitude: 121.47,
  latitude: 31.23,
  isSample: true,
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_000,
};

const SELF_PROFILE: UserProfile = {
  id: "real-self-1",
  name: "林清晏",
  gender: "female",
  date: "1995-08-12",
  time: "14:20:00",
  zone: "+08:00",
  cityName: "杭州",
  longitude: 120.15,
  latitude: 30.28,
  createdAt: 1_700_000_000_100,
  updatedAt: 1_700_000_000_100,
};

const PARTNER_PROFILE: UserProfile = {
  id: "real-partner-1",
  name: "沈知行",
  gender: "male",
  date: "1994-11-03",
  time: "09:15:00",
  zone: "+08:00",
  cityName: "南京",
  longitude: 118.79,
  latitude: 32.06,
  createdAt: 1_700_000_000_200,
  updatedAt: 1_700_000_000_200,
};

function makeCalculatedChart(kind: string, name: string): Chart {
  if (kind === "bazi") {
    return {
      kind: "bazi",
      params: { date: "1995-08-12", time: "14:20:00", zone: "+08:00", latitude: 30.28, longitude: 120.15 },
      result: {
        dayMaster: "丙火",
        pillars: [
          { label: "年柱", stem: "乙", branch: "亥" },
          { label: "月柱", stem: "甲", branch: "申" },
          { label: "日柱", stem: "丙", branch: "午" },
          { label: "时柱", stem: "乙", branch: "未" },
        ],
      },
    } as unknown as Chart;
  }
  return {
    kind,
    params: { date: "1995-08-12", time: "14:20:00", zone: "+08:00", latitude: 30.28, longitude: 120.15 },
    result: { summary: `${name} 已实算`, kind },
  } as unknown as Chart;
}

function createSseStreamResponse(chunks: string[]): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
  return new Response(stream, {
    status: 200,
    headers: { "Content-Type": "text/event-stream; charset=utf-8" },
  });
}

function setDesktopMatchMedia(desktop: boolean) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("min-width: 1024px") ? desktop : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

function seedCustomModel() {
  const current = loadCustomApiProfiles();
  saveCustomApiProfiles(
    {
      version: 2,
      profiles: [
        {
          id: "prov-1",
          name: "测试模型",
          config: {
            providerPreset: "deepseek",
            endpoint: "https://api.deepseek.com/v1",
            apiKey: "sk-test-123456",
            model: "deepseek-chat",
            temperature: 0.7,
            maxTokens: 4096,
          },
          models: ["deepseek-chat"],
        },
      ],
      selection: { providerId: "prov-1", modelId: "deepseek-chat" },
    },
    current.snapshot,
  );
  setStoredAiMode("custom");
}

function ObservatoryHarness({ initialProfile }: { initialProfile: UserProfile }) {
  const coordinator = useAgentObservatoryCoordinator({
    activeProfile: initialProfile,
    appChart: null,
    onSelectSelfProfile: vi.fn(),
    onOpenProfileModal: vi.fn(),
    onPrepareSave: vi.fn(),
    onOpenStudio: vi.fn(),
    onProjectToWorkbench: vi.fn(),
    onNotice: vi.fn(),
  });

  const stageChart = coordinator.activeStageChart;
  return (
    <AgentObservatoryCoordinatorProvider value={coordinator}>
      <DualCoreObservatory
        activeProfile={coordinator.snapshot.selfProfile ?? initialProfile}
        theme="ink"
        oracleSlot={<AgentHubWorkspace visible embedded />}
        activeChartSlot={
          stageChart ? (
            <div data-testid="right-stage-chart" data-chart-kind={stageChart.kind}>
              当前实盘：{stageChart.kind}
            </div>
          ) : undefined
        }
        activeChartLabel={stageChart?.kind}
        stageModeRequest={coordinator.stageModeRequest}
        onOpenCommandPalette={vi.fn()}
        onSelectTechnique={vi.fn()}
        onOpenFullStudio={vi.fn()}
        onOpenProfile={vi.fn()}
        onNavigatePage={vi.fn()}
      />
    </AgentObservatoryCoordinatorProvider>
  );
}

beforeEach(() => {
  localStorage.clear();
  setDesktopMatchMedia(true);
  setMobileHomePane("oracle");
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("灵枢 Agent Hub 工作台全链路集成测试", () => {
  it("渲染 #home 开场六大服务卡、示例档案提示并支持绑定合盘对象", async () => {
    saveProfile(SAMPLE_PROFILE);
    saveProfile(SELF_PROFILE);
    saveProfile(PARTNER_PROFILE);
    setActiveProfileId(SAMPLE_PROFILE.id);

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/charts/calculate")) {
          return new Response(JSON.stringify(makeCalculatedChart("bazi", "八字")), { status: 200 });
        }
        return new Response(JSON.stringify({ ok: false }), { status: 404 });
      }),
    );

    render(<AgentHubWorkspace visible embedded />);

    const serviceGrid = screen.getByRole("group", { name: "快捷问策入口" });
    const pills = within(serviceGrid).getAllByRole("button");
    expect(pills).toHaveLength(5);
    expect(screen.getByRole("button", { name: "填写生辰" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "今日一签" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "看本命底色" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "今年流年" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "更多" })).toBeInTheDocument();

    // 按需展开填写生辰与今日一签，初始零卡片堆砌
    fireEvent.click(screen.getByRole("button", { name: "填写生辰" }));
    expect(screen.getByRole("button", { name: "收起填写生辰" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "今日一签" }));
    expect(screen.getByRole("button", { name: "收起今日一签" })).toBeInTheDocument();

    expect(screen.getByRole("button", { name: "切换或编辑命主档案" })).toHaveTextContent(/示例/);

    fireEvent.click(screen.getByRole("button", { name: "选择合盘对象" }));
    fireEvent.click(await screen.findByRole("button", { name: /沈知行/ }));
    expect(screen.getByText(/已绑定合盘对象「沈知行」/)).toBeInTheDocument();
  });

  it("提交问题后执行多维实算、渲染合参摘要卡与三条追问，点击锚点徽章同步更新右侧实盘舞台", async () => {
    saveProfile(SELF_PROFILE);
    setActiveProfileId(SELF_PROFILE.id);
    seedCustomModel();

    const sseBody = [
      `data: ${JSON.stringify({
        choices: [
          {
            delta: {
              content:
                "结合【丙火日主】与紫微命宫来看，下半年事业推进较稳。\n" +
                '<<<XUANYU_AGENT_JSON>>>{"synthesis":[{"id":"syn-1","title":"跨体系合参结论","summary":"八字与紫微均显示下半年宜稳步进阶","consensus":["丙火得印生助，判断力较稳"],"divergence":["短期流月波动需防急躁"]}],"followups":["具体哪个月适合签约？","今年贵人方位在哪里？","财运偏正财还是偏财？"]}<<<END_XUANYU_AGENT_JSON>>>',
            },
          },
        ],
      })}\n\n`,
      "data: [DONE]\n\n",
    ];

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes("/charts/calculate")) {
          const parsed = init?.body ? JSON.parse(String(init.body)) : {};
          return new Response(JSON.stringify(makeCalculatedChart(parsed.kind || "bazi", SELF_PROFILE.name)), {
            status: 200,
          });
        }
        if (url.includes("/chat/completions")) {
          return createSseStreamResponse(sseBody);
        }
        return new Response(JSON.stringify({}), { status: 200 });
      }),
    );

    render(<ObservatoryHarness initialProfile={SELF_PROFILE} />);

    fireEvent.click(screen.getByRole("button", { name: /看本命底色/ }));

    expect(await screen.findByText("跨体系合参结论")).toBeInTheDocument();
    expect(screen.getByText("丙火得印生助，判断力较稳")).toBeInTheDocument();

    const followupBar = screen.getByRole("group", { name: "智能追问建议" });
    const chips = within(followupBar).getAllByRole("button");
    expect(chips).toHaveLength(3);
    expect(chips.map((c) => c.textContent)).toEqual([
      "具体哪个月适合签约？",
      "今年贵人方位在哪里？",
      "财运偏正财还是偏财？",
    ]);

    const badgeGroup = screen.getByRole("group", { name: "本轮实算术数徽章" });
    const ziweiBadge = within(badgeGroup).getByRole("button", { name: /紫微/ });
    fireEvent.click(ziweiBadge);

    await waitFor(() => {
      const stage = screen.getByTestId("right-stage-chart");
      expect(stage).toHaveAttribute("data-chart-kind", "ziwei");
    });
  });

  it("无可用模型时展示离线预览提示，提问仍产出实算真盘依据与结构化摘要卡", async () => {
    saveProfile(SELF_PROFILE);
    setActiveProfileId(SELF_PROFILE.id);

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes("/charts/calculate")) {
          const parsed = init?.body ? JSON.parse(String(init.body)) : {};
          return new Response(JSON.stringify(makeCalculatedChart(parsed.kind || "bazi", SELF_PROFILE.name)), {
            status: 200,
          });
        }
        if (url.includes("/ai/status")) {
          return new Response(JSON.stringify({ configured: false }), { status: 200 });
        }
        return new Response(JSON.stringify({}), { status: 404 });
      }),
    );

    render(<AgentHubWorkspace visible embedded />);

    expect(screen.getByText(/当前为无模型推演预览模式/)).toBeInTheDocument();

    const input = screen.getByRole("textbox", { name: "输入研判问题" });
    fireEvent.change(input, { target: { value: "帮我看看八字和紫微格局" } });
    fireEvent.click(screen.getByRole("button", { name: "发送消息" }));

    expect(await screen.findByText(/真实排盘速览/)).toBeInTheDocument();
    expect(screen.getByText(/实算综述/)).toBeInTheDocument();
  });

  it("流式请求中途失败时展示清晰错误恢复与重试按钮，重新推演可恢复完成", async () => {
    saveProfile(SELF_PROFILE);
    setActiveProfileId(SELF_PROFILE.id);
    seedCustomModel();

    let attempt = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes("/charts/calculate")) {
          const parsed = init?.body ? JSON.parse(String(init.body)) : {};
          return new Response(JSON.stringify(makeCalculatedChart(parsed.kind || "bazi", SELF_PROFILE.name)), {
            status: 200,
          });
        }
        if (url.includes("/chat/completions")) {
          attempt += 1;
          if (attempt === 1) {
            return new Response(JSON.stringify({ error: { message: "上游服务暂忙，请稍后重试" } }), {
              status: 503,
            });
          }
          return createSseStreamResponse([
            `data: ${JSON.stringify({ choices: [{ delta: { content: "重试推演已完成。" } }] })}\n\n`,
            "data: [DONE]\n\n",
          ]);
        }
        return new Response(JSON.stringify({}), { status: 200 });
      }),
    );

    render(<AgentHubWorkspace visible embedded />);

    const input = screen.getByRole("textbox", { name: "输入研判问题" });
    fireEvent.change(input, { target: { value: "看看近期事业推进" } });
    fireEvent.click(screen.getByRole("button", { name: "发送消息" }));

    expect(await screen.findByText("推演遇到中断")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "重新推演" }));

    expect(await screen.findByText(/重试推演已完成/)).toBeInTheDocument();
  });

  it("推演进行中切换命主档案时安全中止旧请求并弹出重置提示", async () => {
    saveProfile(SELF_PROFILE);
    saveProfile(PARTNER_PROFILE);
    setActiveProfileId(SELF_PROFILE.id);
    seedCustomModel();

    let abortSignalled = false;
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes("/charts/calculate")) {
          return Promise.resolve(new Response(JSON.stringify(makeCalculatedChart("bazi", SELF_PROFILE.name)), { status: 200 }));
        }
        if (url.includes("/chat/completions")) {
          return new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => {
              abortSignalled = true;
              reject(new DOMException("Aborted", "AbortError"));
            });
          });
        }
        return Promise.resolve(new Response(JSON.stringify({}), { status: 200 }));
      }),
    );

    render(<AgentHubWorkspace visible embedded />);

    const input = screen.getByRole("textbox", { name: "输入研判问题" });
    fireEvent.change(input, { target: { value: "帮我看流年走势" } });
    fireEvent.click(screen.getByRole("button", { name: "发送消息" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "停止生成" })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "切换或编辑命主档案" }));
    fireEvent.click(await screen.findByRole("button", { name: /沈知行/ }));

    await waitFor(() => {
      expect(abortSignalled).toBe(true);
      expect(screen.getByText(/已切换命主为「沈知行」/)).toBeInTheDocument();
    });
  });

  it("在小于 1024px 窄屏视口下默认纯对话展示，并通过 Artifact 原盘抽屉按需展开实盘舞台", () => {
    setDesktopMatchMedia(false);
    closeMobileArtifactSheet();
    render(
      <DualCoreObservatory
        activeProfile={SELF_PROFILE}
        theme="ink"
        oracleSlot={<div>左核问答内容</div>}
        activeChartSlot={<div>右核实盘视图</div>}
        activeChartLabel="八字命盘"
        onOpenCommandPalette={vi.fn()}
        onSelectTechnique={vi.fn()}
        onOpenFullStudio={vi.fn()}
        onOpenProfile={vi.fn()}
        onNavigatePage={vi.fn()}
      />,
    );

    expect(screen.getByText("左核问答内容")).toBeInTheDocument();
    expect(screen.queryByRole("tablist", { name: "对话与实盘切换" })).toBeNull();

    act(() => {
      openMobileArtifactSheet({ mode: "chart", snap: "full" });
    });

    expect(screen.getByText("右核实盘视图")).toBeInTheDocument();
    const modeList = screen.getByRole("tablist", { name: "原盘视图切换" });
    expect(within(modeList).getByRole("tab", { name: /实盘/ })).toHaveAttribute("aria-selected", "true");

    fireEvent.click(screen.getByRole("button", { name: "关闭原盘抽屉" }));
    expect(screen.queryByText("右核实盘视图")).toBeNull();
  });
});
