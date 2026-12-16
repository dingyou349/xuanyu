import fs from "node:fs";
import path from "node:path";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";
import { stubLiuyaoDesktop } from "./helpers/liuyaoDesktop";
beforeEach(() => { stubLiuyaoDesktop(); });
afterEach(() => { vi.unstubAllGlobals(); });
import { LiuYaoNativeBoard } from "../src/renderers/liuyao/LiuYaoNativeBoard";
import { LiuYaoHexagramBoard } from "../src/renderers/liuyao/LiuYaoHexagramBoard";
import type { LiuYaoAnalysis } from "../src/renderers/liuyao/liuyaoTypes";
import { LiuYaoZhanLeiPanel } from "../src/renderers/liuyao/LiuYaoZhanLeiPanel";
import { zhouyiOrdinal } from "../src/platform/liuyao/zhouyiOrdinal";
import { computeLiuyaoCase } from "../src/platform/liuyao/compute";
import { buildLiuyaoNongli } from "../src/platform/liuyao/nongli";
import { xunWuCompute } from "../src/platform/liuyao/xunWu.js";
import { buildLiuYaoSnapshotText } from "../src/renderers/liuyao/liuyaoSnapshotText";
import { buildLiuYaoExportText } from "../src/renderers/liuyao/liuyaoExport";
import { buildGuazhanGt } from "../src/ai/original/mantic/guazhanGtSnapshot";
import { CLIENT_STANDALONE_MODULES } from "../src/components/module-form/moduleConstants";
import { serializeOptions } from "../src/components/module-form/ModuleOptions";
import { writeGlobalSettings } from "../src/shell/globalSettings";
import { loadTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import timeOracle from "./fixtures/liuyao-time-v3132.json";
import doctrineOracle from "./fixtures/liuyao-doctrine-original-source-oracle.json";

describe("liuyao-ordinal-v3132", () => {
  const params = {
    date: "2026-11-06", time: "22:59:00", zone: "+08:00", castMode: "manual" as const,
    lines: "1,1,1,0,0,0", moving: "2",
    nongli: { year: "丙午", monthGanZi: "戊戌", dayGanZi: "甲申", timeGanZi: "乙亥", time: "乙亥", monthInt: 9, dayInt: 28 },
  };

  beforeEach(() => {
    localStorage.clear();
    writeStudioViewMode("liuyao", "pro");
    writeStudioPinnedSidebar("liuyao", true);
  });

  it("地天泰在卦盘和概览中显示周易第十一卦，而非内部八宫索引", async () => {
    render(<LiuYaoNativeBoard chart={{ kind: "guazhan", params }} />);
    await screen.findByRole("list", { name: "本卦六爻 地天泰" });
    const board = screen.getByRole("region", { name: "六爻本变卦盘" });
    expect(within(board).getByText("第 11 卦")).toBeInTheDocument();
    expect(within(board).queryByText("第 52 卦")).toBeNull();
    const overview = screen.getByRole("tabpanel", { name: "概览" });
    expect(within(overview).getByText("第 11 卦")).toBeInTheDocument();
  });

  it("文本、TXT 和结构化结果区分周易卦序与内部索引", () => {
    const result = computeLiuyaoCase(params);
    expect(result.ok).toBe(true);
    const snapshot = buildLiuYaoSnapshotText({ result: result.analysis, cast: result.cast, nongli: result.nongli, params, settings: result.analysis!.settings });
    const exported = buildLiuYaoExportText({ result: result.analysis, cast: result.cast, nongli: result.nongli, params });
    expect(snapshot).toContain("本卦：地天泰（第 11 卦）");
    expect(exported).toContain("本卦：地天泰（第 11 卦）");
    const gt = buildGuazhanGt({ analysis: result.analysis, cast: result.cast });
    expect(gt.ok).toBe(true);
    if (gt.ok) expect(gt.structuredGT.elements?.gua).toMatchObject({ zhouyiOrdinal: 11, index: 51 });
  });

  it("六十四卦周易卦序与随包原版卦库逐项一致", () => {
    const dir = path.resolve(__dirname, "../public/data/auxiliary/gua");
    const files = fs.readdirSync(dir).filter((file) => /^[01]{6}\.json$/.test(file));
    expect(files).toHaveLength(64);
    const ordinals = new Set<number>();
    for (const file of files) {
      const gua = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
      expect(gua.yao.join("")).toBe(file.slice(0, 6));
      expect(zhouyiOrdinal(gua.yao), file).toBe(gua.ord);
      ordinals.add(gua.ord);
    }
    expect(ordinals.size).toBe(64);
  });

  it("缺失或错误线值不会被当成第一个有效卦序", () => {
    for (const value of [undefined, null, [], new Array(6), [1, , 1, 0, 0, 0], [1, 1, 1, 0, 0], [1, 1, 1, 0, 0, 0, 0], [2, 1, 1, 0, 0, 0], ["1", 1, 1, 0, 0, 0], [NaN, 1, 1, 0, 0, 0]]) {
      expect(zhouyiOrdinal(value)).toBeNull();
    }
    const computed = computeLiuyaoCase(params);
    const analysis = { ...computed.analysis!, gua: { ...computed.analysis!.gua, value: [2, 1, 1, 0, 0, 0] } };
    render(<LiuYaoHexagramBoard analysis={analysis as unknown as LiuYaoAnalysis} cast={computed.cast} nongli={computed.nongli} />);
    expect(within(screen.getByRole("region", { name: "六爻本变卦盘" })).queryByText(/^第 \d+ 卦$/)).toBeNull();
    const input = { result: analysis, cast: computed.cast, nongli: computed.nongli, params, settings: analysis.settings };
    expect(buildLiuYaoSnapshotText(input)).not.toMatch(/本卦：地天泰（第 \d+ 卦）/);
    expect(buildLiuYaoExportText(input)).not.toMatch(/本卦：地天泰（第 \d+ 卦）/);
    const gt = buildGuazhanGt({ analysis, cast: computed.cast });
    if (gt.ok) expect(gt.structuredGT.elements?.gua).toMatchObject({ zhouyiOrdinal: null });
  });
});

describe("六爻农历时间算法与 3.13.2 参考服务", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.removeItem("globalSetup"));

  it("起盘表单提供三个可序列化的独立时间口径", () => {
    const module = CLIENT_STANDALONE_MODULES.find((entry) => entry.kind === "guazhan")!;
    const fields = module.optionFields.filter((field) => ["timeAlg", "after23NewDay", "lateZiHourUseNextDay"].includes(field.key));
    expect(fields.map((field) => field.key)).toEqual(["timeAlg", "after23NewDay", "lateZiHourUseNextDay"]);
    const data = new FormData();
    data.set("option.timeAlg", "3");
    data.set("option.after23NewDay", "0");
    data.set("option.lateZiHourUseNextDay", "1");
    expect(serializeOptions(data, module)).toMatchObject({ timeAlg: 3, after23NewDay: 0, lateZiHourUseNextDay: 1 });
    const inherited = new FormData();
    inherited.set("option.timeAlg", "0");
    expect(serializeOptions(inherited, module)).not.toHaveProperty("after23NewDay");
    expect(serializeOptions(inherited, module)).not.toHaveProperty("lateZiHourUseNextDay");
  });

  it("四档与子时选项按参考样例计算四柱、农历与起课时刻", () => {
    for (const sample of timeOracle.cases) {
      const actual = buildLiuyaoNongli(sample.input);
      expect(actual, sample.id).not.toBeNull();
      for (const [key, value] of Object.entries(sample.expected)) {
        expect((actual as any)?.[key], `${sample.id}.${key}`).toEqual(value);
      }
    }
  });

  it("表单选项优先并影响时间起卦和分析，不改变手动卦爻", () => {
    const params = { date: "2026-11-06", time: "23:05:00", zone: "+08:00", lon: "116e24", timeAlg: 0 };
    const solar = computeLiuyaoCase(params);
    const mean = computeLiuyaoCase({ ...params, options: { timeAlg: 3 } });
    expect(solar.nongli?.time).toBe("丙子");
    expect(mean.nongli?.time).toBe("乙亥");
    expect(mean.cast).not.toEqual(solar.cast);

    const manual = computeLiuyaoCase({ ...params, options: { timeAlg: 3, castMode: "manual", lines: "1,1,1,0,0,0", moving: "2" } });
    expect(manual.cast?.lines).toEqual([1, 1, 1, 0, 0, 0]);
    expect(manual.cast?.moving).toEqual([2]);
    expect(manual.context?.dayGan).toBe("甲");
  });

  it("工作台沿用表单内的时间算法和日界选项", async () => {
    const { container } = render(
      <LiuYaoNativeBoard
        chart={{
          kind: "guazhan",
          params: {
            date: "2026-11-06", time: "23:05:00", zone: "+08:00", lon: "116e24", timeAlg: 0,
            options: { timeAlg: 3, after23NewDay: 1, lateZiHourUseNextDay: 1, castMode: "manual", lines: "1,1,1,0,0,0", moving: "2" },
          },
        }}
      />,
    );
    expect(container.querySelector(".xy-ly-timeline")).toHaveTextContent(/四柱：\s*丙午\s*戊戌\s*甲申\s*乙亥/);
    expect(screen.getAllByText(/地天泰/).length).toBeGreaterThan(0);
  });

  it("未单独设置时跟随全局日界，显式选项不被全局修改覆盖", async () => {
    writeGlobalSettings({ dayBoundary: "after24", lateZiHourMode: "today" });
    const params = { date: "2026-11-06", time: "23:05:00", zone: "+08:00", lon: "120e00", timeAlg: 1 };
    expect(computeLiuyaoCase(params).nongli).toMatchObject({ dayGanZi: "甲申", time: "甲子" });
    const { container, rerender } = render(<LiuYaoNativeBoard chart={{ kind: "guazhan", params }} />);
    const timeline = () => container.querySelector(".xy-ly-timeline");
    expect(timeline()).toHaveTextContent(/甲申\s*甲子/);
    act(() => { writeGlobalSettings({ dayBoundary: "after23", lateZiHourMode: "nextDay" }); });
    await waitFor(() => expect(timeline()).toHaveTextContent(/乙酉\s*丙子/));
    await waitFor(() => expect(loadTechniqueSnapshot("sixyao")?.content).toMatch(/四柱：丙午 戊戌 乙酉 丙子/));

    rerender(<LiuYaoNativeBoard chart={{ kind: "guazhan", params: { ...params, options: { after23NewDay: 0, lateZiHourUseNextDay: 0 } } }} />);
    await waitFor(() => expect(timeline()).toHaveTextContent(/甲申\s*甲子/));
    await waitFor(() => expect(loadTechniqueSnapshot("sixyao")?.content).toMatch(/四柱：丙午 戊戌 甲申 甲子/));
    act(() => { writeGlobalSettings({ dayBoundary: "after24", lateZiHourMode: "today" }); });
    act(() => { writeGlobalSettings({ dayBoundary: "after23", lateZiHourMode: "nextDay" }); });
    expect(timeline()).toHaveTextContent(/甲申\s*甲子/);
  });
});

describe("六爻 · 占类三栏（原版金标对照）", () => {
  const menRow = (name: string) => (doctrineOracle.men as any[]).find((m) => m.men === name)!;

  beforeEach(() => { localStorage.clear(); });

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
    render(<LiuYaoZhanLeiPanel analysis={{ settings: { askType: "illness" } }} currentGuaName="山地剥" castLines={[1, 0, 1, 0, 1, 0]} />);
    const bingWei = (doctrineOracle.cards as any).BING_WEI.yaoSunBin.join("/");
    expect(await screen.findByText(new RegExp(bingWei.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))).toBeTruthy();
    const hitRow = (doctrineOracle.cards as any).SIGUA_ILLNESS.find((t: any) => t.guas.includes("山地剥"));
    expect(hitRow).toBeTruthy();
    const siguaCard = screen.getByLabelText("占类卡·占病凶卦表(多家并存)");
    expect(within(siguaCard).getByText(new RegExp(hitRow.source))).toBeTruthy();
    expect(within(siguaCard).getAllByText(/本卦命中/).length).toBeGreaterThan(0);
  });

  it("占类断语库：按占测事项筛门，条数为原版真值并照录原文", async () => {
    render(<LiuYaoZhanLeiPanel analysis={{ settings: { askType: "illness" } }} currentGuaName="乾为天" castLines={[1, 1, 1, 1, 1, 1]} />);
    const illness = menRow("占疾病第二十四");
    const zong = menRow("总断门第一");
    expect(await screen.findByText(new RegExp("占疾病第二十四"))).toBeTruthy();
    expect(screen.getByText(new RegExp(`\\(${illness.count} 条\\)`))).toBeTruthy();
    expect(screen.getByText(new RegExp(`\\(${zong.count} 条\\)`))).toBeTruthy();
    expect(screen.getByText(new RegExp(`全库 ${doctrineOracle.meta.menCount} 门 ${doctrineOracle.meta.totalRows} 条`))).toBeTruthy();
    expect(screen.getByText(new RegExp(zong.men))).toBeTruthy();
    const doctrineCard = screen.getByLabelText("占类卡·歌赋断语库(断易天机·按占测事项筛选)");
    expect(within(doctrineCard).getByText(illness.first.source, { exact: true })).toBeTruthy();
    const bodyRow = (await import("../src/platform/liuyao/data/tianjiDoctrine.js")).DOCTRINE as any;
    expect(within(doctrineCard).getByText(bodyRow["占疾病第二十四"][1].text)).toBeTruthy();
  });

  it("盗贼/遗失占：寻物方位小盘按原版公式合成方向", async () => {
    const lines = [1, 0, 1, 0, 1, 0];
    const expected = (doctrineOracle.xunWu as any).cases.find((c: any) => Array.isArray(c.lines) && c.lines.join(",") === lines.join(",")).expected;
    render(<LiuYaoZhanLeiPanel analysis={{ settings: { askType: "thief" } }} currentGuaName="乾为天" castLines={lines} />);
    const card = await waitFor(() => screen.getByLabelText("占类卡·寻物方位小盘(今法·双向量)"));
    expect(within(card).getByText(/合成方位/)).toBeTruthy();
    expect(within(card).getByText(new RegExp(expected.combined.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))).toBeTruthy();
    expect(within(card).getByText(new RegExp(`先天${expected.upFang}`))).toBeTruthy();
  });

  it("本卦历史占例：诸卦得之例照录（原版 tianjiGuaLore）", async () => {
    const lore = (doctrineOracle.loreSample as any)["乾为天"];
    render(<LiuYaoZhanLeiPanel analysis={{ settings: { askType: "self" } }} currentGuaName="乾为天" castLines={[1, 1, 1, 1, 1, 1]} />);
    await waitFor(() => expect(screen.getByText(/本卦历史占例/)).toBeTruthy());
    expect(screen.getByText(new RegExp(lore.who))).toBeTruthy();
    expect(screen.getByText(new RegExp(lore.event))).toBeTruthy();
  });

  it("xunWuCompute 与原版纯函数段逐例一致（含 6 爻以外的非法输入返 null）", () => {
    for (const item of (doctrineOracle.xunWu as any).cases) {
      expect(xunWuCompute(item.lines), JSON.stringify(item.lines)).toEqual(item.expected);
    }
    expect((doctrineOracle.xunWu as any).cases.length).toBeGreaterThanOrEqual(15);
  });
});
