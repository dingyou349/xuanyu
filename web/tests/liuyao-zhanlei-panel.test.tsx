import React from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { LiuYaoZhanLeiPanel } from "../src/renderers/liuyao/LiuYaoZhanLeiPanel";
import { xunWuCompute } from "../src/platform/liuyao/xunWu.js";
import oracle from "./fixtures/liuyao-doctrine-original-source-oracle.json";

/**
 * 六爻「占类」三栏（原版 components/guazhan/LiuYaoZhanLeiView.js 移植）：
 * 鬼谷辨爻法 + 占类专用对照卡（tianjiZhanleiCore）+ 《断易天机》歌赋断语库（tianjiDoctrine）
 * + 本卦历史占例（tianjiGuaLore）。所有断言取自原版独立执行产出的金标。
 */
const menRow = (name: string) => (oracle.men as any[]).find((m) => m.men === name)!;

beforeEach(() => {
  localStorage.clear();
});
afterEach(() => {
  // 无副作用清理：本面板不写存储
});

describe("六爻 · 占类三栏（原版金标对照）", () => {
  it("makes doctrine sections keyboard-focusable disclosure controls", async () => {
    render(<LiuYaoZhanLeiPanel analysis={{ settings: { askType: "illness" } }} />);
    const trigger = await screen.findByRole("button", { name: /总断门第一/ });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    trigger.focus();
    expect(trigger).toHaveFocus();
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
  });

  it("疾病占：专用对照卡与占病凶卦表命中本卦", async () => {
    render(
      <LiuYaoZhanLeiPanel
        analysis={{ settings: { askType: "illness" } }}
        currentGuaName="山地剥"
        castLines={[1, 0, 1, 0, 1, 0]}
      />,
    );
    // 病位三套之一（原版 BING_WEI.yaoSunBin 真实数据）
    const bingWei = (oracle.cards as any).BING_WEI.yaoSunBin.join("/");
    expect(await screen.findByText(new RegExp(bingWei.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))).toBeTruthy();
    // 占病凶卦表：山地剥 命中孙膑断疾病歌
    const hitRow = (oracle.cards as any).SIGUA_ILLNESS.find((t: any) => t.guas.includes("山地剥"));
    expect(hitRow).toBeTruthy();
    const siguaCard = screen.getByLabelText("占类卡·占病凶卦表(多家并存)");
    expect(within(siguaCard).getByText(new RegExp(hitRow.source))).toBeTruthy();
    expect(within(siguaCard).getAllByText(/本卦命中/).length).toBeGreaterThan(0);
  });

  it("占类断语库：按占测事项筛门，条数为原版真值并照录原文", async () => {
    render(
      <LiuYaoZhanLeiPanel
        analysis={{ settings: { askType: "illness" } }}
        currentGuaName="乾为天"
        castLines={[1, 1, 1, 1, 1, 1]}
      />,
    );
    const illness = menRow("占疾病第二十四");
    const zong = menRow("总断门第一");
    // 门名 + 原始条数（非估算）
    expect(await screen.findByText(new RegExp(`占疾病第二十四`))).toBeTruthy();
    expect(screen.getByText(new RegExp(`\\(${illness.count} 条\\)`))).toBeTruthy();
    expect(screen.getByText(new RegExp(`\\(${zong.count} 条\\)`))).toBeTruthy();
    // 全库统计脚注：40 门 / 2374 条（原版数据真实规模）
    expect(
      screen.getByText(new RegExp(`全库 ${oracle.meta.menCount} 门 ${oracle.meta.totalRows} 条`)),
    ).toBeTruthy();
    // 默认展开命中门（占疾病第二十四）：源名行 + 条文照录原书（首条 text===source 者按原版规则不重复成行）
    expect(screen.getByText(new RegExp(zong.men))).toBeTruthy();
    const doctrineCard = screen.getByLabelText("占类卡·歌赋断语库(断易天机·按占测事项筛选)");
    expect(
      within(doctrineCard).getByText(illness.first.source, { exact: true }),
    ).toBeTruthy();
    const bodyRow = (await import("../src/platform/liuyao/data/tianjiDoctrine.js")).DOCTRINE as any;
    const secondText = bodyRow["占疾病第二十四"][1].text;
    expect(within(doctrineCard).getByText(secondText)).toBeTruthy();
  });

  it("盗贼/遗失占：寻物方位小盘按原版公式合成方向", async () => {
    const lines = [1, 0, 1, 0, 1, 0];
    const expected = (oracle.xunWu as any).cases.find(
      (c: any) => Array.isArray(c.lines) && c.lines.join(",") === lines.join(","),
    ).expected;
    render(
      <LiuYaoZhanLeiPanel
        analysis={{ settings: { askType: "thief" } }}
        currentGuaName="乾为天"
        castLines={lines}
      />,
    );
    const card = await waitFor(() => screen.getByLabelText("占类卡·寻物方位小盘(今法·双向量)"));
    expect(within(card).getByText(/合成方位/)).toBeTruthy();
    expect(within(card).getByText(new RegExp(expected.combined.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))).toBeTruthy();
    expect(within(card).getByText(new RegExp(`先天${expected.upFang}`))).toBeTruthy();
  });

  it("本卦历史占例：诸卦得之例照录（原版 tianjiGuaLore）", async () => {
    const lore = (oracle.loreSample as any)["乾为天"];
    render(
      <LiuYaoZhanLeiPanel
        analysis={{ settings: { askType: "self" } }}
        currentGuaName="乾为天"
        castLines={[1, 1, 1, 1, 1, 1]}
      />,
    );
    await waitFor(() => expect(screen.getByText(/本卦历史占例/)).toBeTruthy());
    expect(screen.getByText(new RegExp(lore.who))).toBeTruthy();
    expect(screen.getByText(new RegExp(lore.event))).toBeTruthy();
  });

  it("xunWuCompute 与原版纯函数段逐例一致（含 6 爻以外的非法输入返 null）", () => {
    for (const item of (oracle.xunWu as any).cases) {
      expect(xunWuCompute(item.lines), JSON.stringify(item.lines)).toEqual(item.expected);
    }
    expect((oracle.xunWu as any).cases.length).toBeGreaterThanOrEqual(15);
  });
});
