import React from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  SanShiUnitedPanel, pickSanshiPromotedSections, SANSHI_PROMOTED_SECTIONS,
} from "../src/renderers/sanshi/SanShiUnitedPanel";
import { __resetAiSnapshots } from "../src/ai/snapshotRegistry";
import { calculateZiweiFull } from "../src/platform/ziwei/ziweiCalculation";
import { buildSanShiZiweiSihuaSnapshotLines } from "../src/platform/sanshi/sanShiZiWeiSihuaSlice.js";

/**
 * B. 三式合一补「用神 / 化解 / 紫微四化」三段（Top11）。
 *
 * 真值 = 原版金标快照（tests/fixtures/sanshi-original-source-oracle.json 的
 * buildSanShiUnitedSnapshotText panel 口径）。三段只从该快照的【段名】取正文：
 *  · 【奇门用神分论】/【奇门化解方案】在原版段单里（遁甲挑段重发）；
 *  · 【紫微四化】宿主是否给性别决定粒度：给了 → 生年/大运/流年四化三行；缺 → 只出生年四化，
 *    并把「缺性别」写在段内（compute 层 unavailable 透传），不得静默略过，也不得搬别的段冒充。
 */
const oracle: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/sanshi-original-source-oracle.json"), "utf8"),
);
const PANEL_CASE = oracle.cases.find(
  (c: any) => c.fn === "buildSanShiUnitedSnapshotText" && c.args[0].panel === true && c.args[0].panelIndex === 0,
);
const PANEL_SNAPSHOT: string = PANEL_CASE.expected;
const CHART = oracle.charts["rel0-ts"];
const DATE = PANEL_CASE.args[0].date as string;
const TIME = PANEL_CASE.args[0].time as string;

/** 从金标快照里取某段的正文首行（真值，非手写）。 */
function goldenSectionBody(name: string): string {
  const lines = PANEL_SNAPSHOT.split("\n");
  const at = lines.findIndex((line) => line.trim() === `【${name}】`);
  if (at < 0) throw Error(`金标缺【${name}】段`);
  const first = lines[at + 1];
  if (!first) throw Error(`金标【${name}】段无正文`);
  return first.trim();
}

beforeEach(() => {
  __resetAiSnapshots();
});

function openSection(group: string, section?: string) {
  fireEvent.click(within(screen.getByRole("tablist", { name: "三式信息分类" })).getByRole("tab", { name: group }));
  if (section) fireEvent.click(within(screen.getByRole("tablist", { name: `${group}分论` })).getByRole("tab", { name: section }));
}

describe("用神 / 化解 / 紫微四化 三段独立呈现", () => {
  it("有星历盘：用神与化解渲染原版合参段正文（逐字取自【奇门用神分论】/【奇门化解方案】）", () => {
    render(<SanShiUnitedPanel chart={CHART} dateStr={DATE} timeStr={TIME} zone="+08:00" />);
    openSection("遁甲", "用神");
    const yongshen = screen.getByRole("region", { name: "三式分论·奇门用神分论" });
    expect(yongshen.textContent).toContain("奇门用神分论");
    expect(yongshen.textContent).toContain(goldenSectionBody("奇门用神分论"));
    openSection("遁甲", "化解");
    const huajie = screen.getByRole("region", { name: "三式分论·奇门化解方案" });
    expect(huajie.textContent).toContain("奇门化解方案");
    const remedies = PANEL_SNAPSHOT.split("【奇门化解方案】")[1].trim().split("\n");
    const [palace, ...values] = remedies[2].split("|").slice(1, -1).map(cell => cell.trim());
    const card = within(huajie).getByRole("region", { name: palace });
    for (const value of values) expect(card.textContent).toContain(value);
    // 三段都存在（第三段：宿主无性别 → 只出生年四化）
    openSection("紫微四化");
    expect(screen.getByRole("region", { name: "三式分论·紫微四化" })).toBeTruthy();
  });

  it("紫微四化：宿主未给性别 → 只出生年四化并写明缺性别（真实引擎，不搬别的段冒充）", () => {
    render(<SanShiUnitedPanel chart={CHART} dateStr={DATE} timeStr={TIME} zone="+08:00" />);
    openSection("紫微四化");
    const sihua = screen.getByRole("region", { name: "三式分论·紫微四化" });
    const noGender: any = calculateZiweiFull({ date: DATE, time: TIME });
    const birthLine = buildSanShiZiweiSihuaSnapshotLines(noGender.chart, 0, 0)[0];
    expect(birthLine).toContain("◆ 生年四化");
    expect(sihua.textContent).toContain(birthLine);
    expect(sihua.textContent).not.toContain("◆ 大运四化");
    expect(sihua.textContent).toContain("紫微大运/流年四化（缺性别");
    // 不得渲染其它段的正文冒充
    expect(sihua.textContent).not.toContain(goldenSectionBody("奇门用神分论"));
  });

  it("无星历盘（月将退中气过宫）时遁甲仍在 → 用神/化解仍为真实段；外圈未取数照旧标注", () => {
    const { container } = render(<SanShiUnitedPanel dateStr={DATE} timeStr={TIME} />);
    expect(container.textContent).toContain("中气过宫");
    openSection("遁甲", "用神");
    const yongshen = screen.getByRole("region", { name: "三式分论·奇门用神分论" });
    expect(yongshen.textContent).toContain(goldenSectionBody("奇门用神分论"));
  });

  it("缺起局时刻：不产出任何盘面与三段（整页如实未取数）", () => {
    const { container } = render(<SanShiUnitedPanel chart={CHART} />);
    expect(container.textContent).toContain("三式合一需要「起局时刻」");
    expect(screen.queryByLabelText("三式·用神")).toBeNull();
    expect(screen.queryByLabelText("三式·紫微四化")).toBeNull();
  });
});

describe("pickSanshiPromotedSections（纯函数：按原版段名取正文）", () => {
  it("三段都在时全取；段名逐字与 sanshiSnapshotSections 挑段单一一致", () => {
    expect(SANSHI_PROMOTED_SECTIONS.map((s) => s.sectionName)).toEqual([
      "奇门用神分论", "奇门化解方案", "紫微四化",
    ]);
    const picked = pickSanshiPromotedSections([
      { name: "起盘信息", body: "x" },
      { name: "奇门用神分论", body: "用神：甲木为财" },
      { name: "奇门化解方案", body: "化解：移门避煞" },
      { name: "紫微四化", body: "◆ 生年四化（丙）：化忌廉贞·命宫" },
    ]);
    expect(picked.yongshen?.body).toBe("用神：甲木为财");
    expect(picked.huajie?.body).toBe("化解：移门避煞");
    expect(picked.sihua?.body).toContain("生年四化");
  });

  it("段缺失 → null（UI 侧据此显式未取数，不补造正文）", () => {
    const picked = pickSanshiPromotedSections([{ name: "起盘信息", body: "x" }]);
    expect(picked.yongshen).toBeNull();
    expect(picked.huajie).toBeNull();
    expect(picked.sihua).toBeNull();
  });
});
