// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { enhanceCelestialCitationsHtml } from "../src/ai/celestialCitations";
import { clearChartReverseHighlight, publishChartReverseHighlight } from "../src/ai/observatoryBus";
import { AgentTurnList } from "../src/ai/hub/AgentTurnList";
import type { AgentConversationTurn, OrchestrationResult } from "../src/ai/agent/types";

beforeEach(() => {
  localStorage.clear();
  clearChartReverseHighlight();
});

afterEach(() => {
  cleanup();
  clearChartReverseHighlight();
});

describe("典藏彩墨五行与四化语义着色引擎", () => {
  it("assigns authentic mineral pigment tones to WuXing, Ziwei Sihua, Astrology, and Qimen entities", () => {
    const html = enhanceCelestialCitationsHtml(
      "<p>你的丙火日主配甲木与癸水，紫微看武曲化禄、文曲化忌、天梁化科与贪狼化权，西占看太阳摩羯与月亮水瓶，奇门看开门与死门。</p>",
    );
    const host = document.createElement("div");
    host.innerHTML = html;

    const toneOf = (label: string) =>
      Array.from(host.querySelectorAll<HTMLButtonElement>("button.xy-celestial-chip"))
        .find((el) => el.textContent?.trim() === label)
        ?.getAttribute("data-celestial-tone");

    expect(toneOf("丙火日主")).toBe("fire");
    expect(toneOf("甲木")).toBe("wood");
    expect(toneOf("癸水")).toBe("water");
    expect(toneOf("武曲化禄")).toBe("lu");
    expect(toneOf("文曲化忌")).toBe("ji");
    expect(toneOf("天梁化科")).toBe("ke");
    expect(toneOf("贪狼化权")).toBe("quan");
    expect(toneOf("太阳摩羯")).toBe("fire");
    expect(toneOf("月亮水瓶")).toBe("water");
    expect(toneOf("开门")).toBe("lu");
    expect(toneOf("死门")).toBe("ji");
  });
});

describe("AI 输出与本地实盘双向联动 + 一体化思考轨迹", () => {
  const orchestration: OrchestrationResult = {
    plan: {
      intent: "comprehensive_natal",
      intentLabel: "全景命盘合参",
      serviceMode: "multi_synthesis",
      recommendedTechniques: [
        { key: "bazi", label: "四柱八字", reason: "底盘", priority: 1 },
        { key: "ziwei", label: "紫微斗数", reason: "四化", priority: 2 },
      ],
      needsSelfBirth: false,
      needsPartnerBirth: false,
      needsInstantCase: false,
      primaryStageKind: "bazi",
      followupHints: [],
    },
    projection: {
      primaryChart: null,
      secondaryCharts: {},
      primaryKind: "bazi",
    },
    groundedFacts: [
      {
        key: "bazi",
        label: "四柱八字",
        status: "computed",
        summary: "四柱 己巳 · 丙子 · 丙寅 · 甲午 · 丙火日主（身强）· 喜土、金、水",
        sourceSignature: "sig-bazi",
        kind: "bazi",
        menuId: "bazi",
        techniqueKey: "bazi",
        anchor: { kind: "bazi", menuId: "bazi", techniqueKey: "bazi", label: "四柱八字" },
      },
      {
        key: "ziwei",
        label: "紫微斗数",
        status: "computed",
        summary: "土五局 · 命宫天梁 · 四化 禄武曲(田宅) 忌文曲(田宅)",
        sourceSignature: "sig-ziwei",
        kind: "ziwei",
        menuId: "ziwei",
        techniqueKey: "ziwei",
        anchor: { kind: "ziwei", menuId: "ziwei", techniqueKey: "ziwei", label: "紫微斗数" },
      },
    ],
    steps: [{ id: "s1", phase: "calculating", label: "实算四柱八字与紫微斗数", status: "done" }],
    actions: {},
    computedAt: Date.now(),
    subjectSignature: "sig-main",
  };

  const turn: AgentConversationTurn = {
    id: "turn-editorial-1",
    query: "请结合八字与紫微解读今年重点",
    createdAt: Date.now(),
    status: "done",
    plan: orchestration.plan,
    orchestration,
    reasoning: "先核对丙火日主旺衰，再交叉验证田宅宫文曲化忌的文书风险。",
    markdown:
      "## 核心结论\n\n你的丙火日主能量充足，今年重点稳守口碑。\n\n紫微盘面里田宅宫文曲化忌提示合同与资产条款务必逐项落纸。",
    synthesisCards: [],
    followups: ["帮我拆解下半年签约节奏"],
    fallbackUsed: false,
    subjectSignature: "sig-main",
  };

  it("opens real-chart micro-card on entity focus, supports reverse highlight, and unifies thinking disclosure", async () => {
    const onFocusAnchor = vi.fn();
    const onSelectFollowup = vi.fn();

    const { container } = render(
      <AgentTurnList
        turns={[turn]}
        selfProfile={null}
        partnerProfile={null}
        liveOrchestration={orchestration}
        busy={false}
        onFocusAnchor={onFocusAnchor}
        onRetryTurn={vi.fn()}
        onOpenSettings={vi.fn()}
        onSaveArchive={vi.fn()}
        onExportSummary={vi.fn()}
        onActionChip={vi.fn()}
        onSelectFollowup={onSelectFollowup}
      />,
    );

    // 1. Unified trace + thinking disclosure exposes "含思考过程" and reveals reasoning inside same panel
    expect(screen.getByText("含思考过程")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "查看推演与思考过程" }));
    expect(await screen.findByText(/先核对丙火日主旺衰/)).toBeInTheDocument();

    // 2. Focus on inline mineral-pigment entity opens real local chart micro-card
    const baziChip = Array.from(container.querySelectorAll<HTMLButtonElement>("button.xy-celestial-chip")).find(
      (el) => el.textContent?.trim() === "丙火日主",
    );
    expect(baziChip).toBeTruthy();
    expect(baziChip?.getAttribute("data-celestial-tone")).toBe("fire");

    fireEvent.focus(baziChip!);
    const dialog = await screen.findByRole("dialog", { name: "实盘印证：丙火日主" });
    expect(dialog).toHaveTextContent("丙火日主（身强）");
    expect(dialog).toHaveTextContent("本机已实算");

    fireEvent.click(screen.getByRole("button", { name: "定位右侧实盘" }));
    expect(onFocusAnchor).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "bazi", menuId: "bazi" }),
      "bazi",
    );

    // 3. Reverse linkage from right-stage chart illuminates matching paragraph & shows sync bar
    act(() => {
      publishChartReverseHighlight({
        source: "overview",
        label: "紫微斗数",
        kind: "ziwei",
        terms: ["文曲化忌", "田宅宫"],
        promptHint: "深入拆解紫微田宅宫文曲化忌",
        updatedAt: Date.now(),
      });
    });

    await waitFor(() => {
      expect(screen.getByText(/右侧已定位/)).toBeInTheDocument();
      expect(container.querySelectorAll(".is-reverse-highlight").length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByRole("button", { name: "追问此盘" }));
    expect(onSelectFollowup).toHaveBeenCalledWith("深入拆解紫微田宅宫文曲化忌");
  });
});
