import { chooseSelectValue } from "./helpers/select";
import React from "react";
import { beforeEach, describe, expect, it, afterEach, vi } from "vitest";
import { writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";
import { stubLiuyaoDesktop } from "./helpers/liuyaoDesktop";
beforeEach(() => { stubLiuyaoDesktop(); });
afterEach(() => { vi.unstubAllGlobals(); });
beforeEach(() => { writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); });
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { LiuYaoNativeBoard } from "../src/renderers/liuyao/LiuYaoNativeBoard";
import { collectAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";
import oracle from "./fixtures/liuyao-doctrine-original-source-oracle.json";

/**
 * 原生可达性：六爻工作台必须挂上「占类三栏」（《断易天机》断语库 + 占类对照卡）。
 * 此前 478KB 断语库数据虽在仓内（本次随包），却无任何显示层调用 → 用户不可达。
 */
const chart = {
  kind: "guazhan",
  name: "六爻",
  params: {
    date: "2026-10-17", time: "12:00:00", zone: "+08:00",
    castMode: "manual", lines: "1,1,1,0,0,0", moving: "2", askType: "self",
  },
  result: {},
};

const menRow = (name: string) => (oracle.men as any[]).find((m) => m.men === name)!;

/** 右栏六页签之一（概览/装卦/断诀/占类/参考/卦辞） */
const openPanel = (label: string) => fireEvent.click(screen.getByRole("tab", { name: label }));

beforeEach(() => {
  __resetAiSnapshots();
});

describe("六爻工作台 · 占类三栏可达性", () => {
  it("「占类」页渲染三栏，断语库按占测事项显示原版条数", async () => {
    render(<LiuYaoNativeBoard chart={chart} />);
    await screen.findByRole("tablist", { name: "六爻页签" });
    openPanel("占类");

    const zhanlei = screen.getByLabelText("六爻占类三栏");
    expect(zhanlei).toBeTruthy();

    // 默认 askType=self → ASK_TO_DOCTRINE.self = 身命/求事
    const card = await waitFor(() => within(zhanlei).getByLabelText("占类卡·歌赋断语库(断易天机·按占测事项筛选)"));
    const shenming = menRow("占身命第七");
    const header = await waitFor(() => within(card).getByText(/占身命第七/));
    expect(header.parentElement?.textContent).toContain(`(${shenming.count} 条)`);
    expect(within(card).getByText(new RegExp(`全库 ${oracle.meta.menCount} 门 ${oracle.meta.totalRows} 条`))).toBeTruthy();
  });

  it("AI 快照带上断易天机占类断语（按占测事项筛选的原版摘要）", async () => {
    render(<LiuYaoNativeBoard chart={chart} />);
    await screen.findByRole("tablist", { name: "六爻页签" });
    const expected = (oracle.summaries as any).self as any[];
    expect(expected.length).toBeGreaterThan(0);
    const snap = await waitFor(() => {
      const found = collectAiSnapshots().find((s) => s.id === "liuyao.hexagram");
      expect(found).toBeTruthy();
      return found!;
    });
    await waitFor(() => expect(snap.text).toContain(expected[0].text));
    expect(snap.text).toContain(expected[0].men);
    expect(snap.text).toContain(`〔${expected[0].source}〕`);
  });

  it("切换占测事项为疾病 → 占类卡切换为疾病专用卡与疾病门", async () => {
    render(<LiuYaoNativeBoard chart={chart} />);
    await screen.findByRole("tablist", { name: "六爻页签" });
    openPanel("占类");
    chooseSelectValue("六爻占测事项", "illness");

    const zhanlei = screen.getByLabelText("六爻占类三栏");
    await waitFor(() => expect(within(zhanlei).getByLabelText("占类卡·疾病对照(病位三套/症候/治法/祭禳)")).toBeTruthy());
    const illness = menRow("占疾病第二十四");
    const card = within(zhanlei).getByLabelText("占类卡·歌赋断语库(断易天机·按占测事项筛选)");
    await waitFor(() => expect(within(card).getByText(new RegExp(`\\(${illness.count} 条\\)`))).toBeTruthy());
  });
});
