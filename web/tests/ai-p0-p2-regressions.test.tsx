import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSessionGeneration, setSession } from "../src/api";
import { buildAiSendContext } from "../src/ai/aiSendContext";
import { DEFAULT_ADVANCED_SETTINGS } from "../src/ai/aiWorkspaceStore";
import { OracleCommandBar } from "../src/ai/oracle/OracleCommandBar";
import { loadCurrentScheduledRuntime, scheduledOwner } from "../src/ai/scheduledTaskRuntime";
import { LiveArmillaryDial } from "../src/pages/observatory/LiveArmillaryDial";
import { OnboardingWelcomeFlow } from "../src/pages/observatory/OnboardingWelcomeFlow";
import { DEFAULT_PROFILES } from "../src/profile/profileManager";
import { HelpSheet } from "../src/renderers/help/HelpSheet";
import type { Chart } from "../src/types";

describe("P0–P2 regressions: /ai/status guard, context preview, onboarding, copy, dial coords", () => {
  beforeEach(() => {
    localStorage.clear();
    setSession(null);
    vi.restoreAllMocks();
  });

  it("loadCurrentScheduledRuntime never calls /ai/status when signed out", async () => {
    localStorage.setItem("xuanyu.ai.mode", "server");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const owner = scheduledOwner(null);
    const generation = getSessionGeneration();
    await expect(loadCurrentScheduledRuntime(owner, generation)).rejects.toThrow(/请先登录/);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("OracleCommandBar 对话容量抽屉展示发送前本命盘/推运/系统摘要结构化预览", async () => {
    const activeChart = {
      id: "chart-1",
      name: "林清",
      recordType: "chart",
      kind: "bazi",
      params: { date: "1995-03-15", time: "14:20:00", zone: "+08:00" },
    } as unknown as Chart;

    render(
      <OracleCommandBar
        placement="centered"
        question="今年运势"
        onSetQuestion={vi.fn()}
        isStreaming={false}
        onSend={vi.fn()}
        activeChart={activeChart}
        onQuickMountProfile={vi.fn()}
        onOpenFullMountSheet={vi.fn()}
        selectedTechniques={["bazi", "astrology"]}
        techniqueChips={[
          { key: "bazi", label: "八字", category: "eastern", categoryLabel: "东方命理", status: "ready", chars: 320, snippet: "乙亥 己卯" },
          { key: "astrology", label: "西洋占星", category: "western", categoryLabel: "西方占星", status: "ready", chars: 280, snippet: "太阳双鱼" },
        ]}
        onApplyPreset={vi.fn()}
        onToggleTechnique={vi.fn()}
        prefs={{ version: 1, readingTone: "plain", focusTopics: ["career"], preferredMenus: [], updatedAt: 1 }}
        onUpdatePrefs={vi.fn()}
        thinkingLevel="default"
        thinkingAvailable={false}
        onThinkingChange={vi.fn()}
        aiMode="server"
        engineLabel="云端·免登录试用"
        askMode="chat"
        piToolsAvailable={false}
        onAskModeChange={vi.fn()}
        onModeChange={vi.fn()}
        onOpenCustomConfig={vi.fn()}
        contextMeter={{
          usedTokens: 8300,
          windowTokens: 128000,
          windowSource: "estimated",
          usageExact: false,
          breakdown: { systemAndChart: 8200, history: 0, draft: 100 },
        }}
        sendContext={buildAiSendContext({
          userPrompt: "今年运势",
          techniqueText: "【命盘】\n姓名：林清 1995-03-15 14:20\n【八字】\n乙亥 己卯 丁酉 丁未",
          materials: [],
          template: null,
          conversationMessages: [],
          settings: DEFAULT_ADVANCED_SETTINGS,
          model: "test-model",
        })}
      />,
    );

    const telemetryTrigger = screen.getByRole("button", { name: /对话容量已用/ });
    fireEvent.click(telemetryTrigger);

    const previewRegion = await screen.findByLabelText("发送前上下文摘要预览");
    await waitFor(() => expect(previewRegion).toBeInTheDocument());
    expect(within(previewRegion).getByText("本命盘")).toBeInTheDocument();
    expect(within(previewRegion).getByText(/本命盘 · 林清 \(1995-03-15 14:20\)/)).toBeInTheDocument();
    expect(within(previewRegion).getByText("推运/技法")).toBeInTheDocument();
    expect(within(previewRegion).getByText(/八字、西洋占星/)).toBeInTheDocument();
    expect(within(previewRegion).getByText("系统摘要")).toBeInTheDocument();
    expect(within(previewRegion).getByText(/展开附带摘要正文/)).toBeInTheDocument();
  });

  it("OnboardingWelcomeFlow 切换步骤时重置 scrollTop 且文案为 29 门（无 30+）", async () => {
    const { container } = render(
      <OnboardingWelcomeFlow
        onSelectTechnique={vi.fn()}
        onSwitchToOracle={vi.fn()}
        onFocusDial={vi.fn()}
      />,
    );

    const region = screen.getByRole("region", { name: "新手 3 步引导" });
    expect(region).toHaveTextContent(/29 门/);
    expect(region).not.toHaveTextContent(/30\+/);

    const card = container.querySelector(".xy-onb-card") as HTMLElement;
    card.scrollTop = 180;
    expect(card.scrollTop).toBe(180);

    fireEvent.click(within(region).getByRole("button", { name: /初探入门 · 白话解读/ }));
    expect(within(region).getByText(/第 2 \/ 3 步/)).toBeVisible();
    expect(card.scrollTop).toBe(0);

    card.scrollTop = 240;
    fireEvent.click(within(region).getByRole("button", { name: "先用示例盘看看" }));
    expect(within(region).getByText(/第 3 \/ 3 步/)).toBeVisible();
    expect(card.scrollTop).toBe(0);
  });

  it("HelpSheet 工作台手册使用 29 门（无 30+）", () => {
    const homeView = render(<HelpSheet open kind="home" onClose={vi.fn()} />);
    expect(screen.getByText(/29 门术数/)).toBeVisible();
    expect(screen.queryByText(/30\+/)).toBeNull();
    homeView.unmount();

    render(<HelpSheet open kind="techniques" onClose={vi.fn()} />);
    expect(screen.getByText(/29 门术数/)).toBeVisible();
    expect(screen.queryByText(/30\+/)).toBeNull();
  });

  it("LiveArmillaryDial 中心经纬度将经度与纬度组合展示以免裁切 E/N", () => {
    const sample = DEFAULT_PROFILES[0]!;
    const { container } = render(
      <LiveArmillaryDial
        activeProfile={sample}
        theme="paper"
        onOpenCommandPalette={vi.fn()}
        onSelectTechnique={vi.fn()}
        onOpenProfile={vi.fn()}
        onNavigatePage={vi.fn()}
      />,
    );

    const coordPair = container.querySelector(".xy-armillary-center-coord-pair") as HTMLElement;
    expect(coordPair).not.toBeNull();
    expect(coordPair).toHaveTextContent(/°[EW]/);
    expect(coordPair).toHaveTextContent(/°[NS]/);
  });
});
