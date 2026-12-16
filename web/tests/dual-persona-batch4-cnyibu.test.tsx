import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { buildCnyibuPlainModel, type CnyibuKind } from "../src/renderers/divination/cnyibuPlainInsights";
import { CnyibuDualPersonaWrapper } from "../src/renderers/divination/CnyibuDualPersonaWrapper";
import { XiaoChengTuPanel } from "../src/renderers/divination/XiaoChengTuPanel";
import { TongSheFaPanel } from "../src/renderers/tongshefa/TongSheFaPanel";

const ALL_14_KINDS: CnyibuKind[] = [
  "suzhan",
  "jinkou",
  "tongshefa",
  "wangji",
  "wuzhao",
  "taixuan",
  "guice",
  "xiaoliuren",
  "xiaochengtu",
  "feigong",
  "jingjue",
  "shenyishu",
  "geomancy",
  "lingqijing",
];

beforeEach(() => {
  localStorage.clear();
});

describe("Batch 4 · 卜·其他（14 技 cnyibu）双身份工作台", () => {
  it("builds authentic plain models for all 14 cnyibu oracles without fabricating missing results", () => {
    const manualCastKinds = new Set<CnyibuKind>(["xiaoliuren", "xiaochengtu", "lingqijing"]);
    for (const kind of ALL_14_KINDS) {
      const { model } = buildCnyibuPlainModel({ kind, result: {} });
      expect(model.eyebrow).toContain("简明解读");
      expect(model.guideLine.length).toBeGreaterThan(8);
      expect(model.primerPoints.length).toBeGreaterThanOrEqual(3);
      expect(model.highlights.length).toBeGreaterThanOrEqual(1);
      if (manualCastKinds.has(kind)) {
        // Manual-cast oracles hide AI quick-ask prompts until a reading actually exists
        expect(model.aiPrompts).toHaveLength(0);
        expect(model.headline).not.toContain("工作台就绪");
      } else {
        expect(model.aiPrompts.length).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it("extracts real engine data for structured oracles (jinkou, geomancy, lingqijing, wangji, shenyishu)", () => {
    const jinkou = buildCnyibuPlainModel({
      kind: "jinkou",
      result: {
        difen: "午",
        yuejiang: "戌",
        rows: [
          { label: "人元", ganZhi: "甲" },
          { label: "贵神", ganZhi: "腾蛇" },
          { label: "将神", ganZhi: "寅" },
          { label: "地分", ganZhi: "午" },
        ],
      },
    });
    expect(jinkou.model.headline).toContain("人元:甲");
    expect(jinkou.summaryText).toContain("大六壬金口诀");

    const geo = buildCnyibuPlainModel({
      kind: "geomancy",
      result: {
        judge: { cn: "得利 (Acquisitio)" },
        rightWitness: { cn: "大吉 (Fortuna Major)" },
        leftWitness: { cn: "道路 (Via)" },
      },
    });
    expect(geo.model.headline).toContain("得利");
    expect(geo.model.highlights[0].label).toContain("大吉");

    const lingqi = buildCnyibuPlainModel({
      kind: "lingqijing",
      result: { guaName: "大通卦", verdict: "大吉", counts: [1, 1, 1] },
    });
    expect(lingqi.model.headline).toContain("大通卦");
    expect(lingqi.model.metrics.some((m) => m.value.includes("上1 · 中1 · 下1"))).toBe(true);

    const shenyishu = buildCnyibuPlainModel({
      kind: "shenyishu",
      result: { shenyishu: { total: 42, bagua: "乾", jixiong: { level: "上吉", score: 88, detail: "主客相生" } } },
    });
    expect(shenyishu.model.headline).toContain("42");
    expect(shenyishu.model.headline).toContain("上吉");
  });

  it("CnyibuDualPersonaWrapper switches seamlessly between 简明解读 and 专业研盘", () => {
    render(
      <CnyibuDualPersonaWrapper kind="geomancy" result={{ judge: { cn: "得利" }, rightWitness: { cn: "大吉" }, leftWitness: { cn: "道路" } }}>
        <div data-testid="pro-board-inner">Pro Board Content</div>
      </CnyibuDualPersonaWrapper>,
    );

    expect(screen.getByTestId("cnyibu-geomancy-dual-studio")).toHaveAttribute("data-studio-mode", "plain");
    expect(screen.getByTestId("cnyibu-geomancy-plain-deck")).toBeInTheDocument();
    expect(screen.getByTestId("pro-board-inner")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: "专业研盘" }));
    expect(screen.getByTestId("cnyibu-geomancy-dual-studio")).toHaveAttribute("data-studio-mode", "pro");
    expect(screen.queryByTestId("cnyibu-geomancy-plain-deck")).toBeNull();
  });

  it("mounts dual-persona frame cleanly inside XiaoChengTuPanel and TongSheFaPanel", () => {
    const { unmount } = render(<XiaoChengTuPanel />);
    expect(screen.getByTestId("cnyibu-xiaochengtu-dual-studio")).toBeInTheDocument();
    expect(screen.getByTestId("cnyibu-xiaochengtu-plain-deck")).toBeInTheDocument();
    unmount();

    render(<TongSheFaPanel chart={{ params: { date: "2026-05-01", time: "12:00", zone: "+08:00" } }} />);
    expect(screen.getByTestId("cnyibu-tongshefa-dual-studio")).toBeInTheDocument();
    expect(screen.getByTestId("cnyibu-tongshefa-plain-deck")).toBeInTheDocument();
  });
});
