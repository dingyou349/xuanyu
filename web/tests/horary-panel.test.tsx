import React from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { HoraryPanel } from "../src/renderers/horary/HoraryPanel";
import { chooseSelectOption } from "./helpers/select";
import { runHorary } from "../src/platform/horary/horaryEngine.js";
import { horaryJudgeOpts } from "../src/platform/horary/horarySchools.js";
import { buildHorarySnapshot } from "../src/platform/horary/horarySnapshot.js";
import { turnedHouseOf } from "../src/platform/horary/significators.js";
import { collectAiSnapshots, collectMountedAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";

/**
 * 卜卦移动端面板：输入（所问之事 / 问题类别 / 流派 / 判读参数 / 起盘阵营）→ 真实判定明细。
 * 全部数值来自 vendored 原版引擎现算（金标见 horary-original-source-parity.test.ts）；
 * 缺排盘结果时显式「未取数」，不以示例盘冒充，也不注册任何 AI 快照。
 */

const oracle: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/horary-original-source-oracle.json"), "utf8"),
);
const RESULT = (oracle.inputs as Array<any>).find((i) => i.kind === "real").result;

const assessments = { sincerityConfirmed: true, confirmYouthMatch: false, isEventChart: false };
const judge = (category: string, school: string, overrides?: Record<string, unknown> | null) =>
  runHorary(RESULT, category, { ...horaryJudgeOpts(school, overrides || null, {}), ...assessments });

beforeEach(() => {
  __resetAiSnapshots();
});

describe("卜卦面板 · 未取数（fail-closed）", () => {
  it("无 chart：显式暂无数据、不画判定、不注册快照", () => {
    const view = render(<HoraryPanel />);
    const status = screen.getByLabelText("卜卦暂无数据");
    expect(status.textContent).toContain("暂无数据");
    expect(status.textContent).toContain("排盘结果");
    expect(status).not.toHaveTextContent(/\/chart|Result|未传入 chart/);
    expect(view.container.textContent).not.toContain("undefined");
    expect(collectAiSnapshots()).toHaveLength(0);
    expect(screen.queryByLabelText("卜卦裁决")).toBeNull();
  });

  it("chart 非原版排盘结果（缺星体/宫位）：暂无数据并说明缺什么，不冒充完整判定", () => {
    const view = render(<HoraryPanel chart={{ chart: { objects: [], houses: [] } }} />);
    const status = screen.getByLabelText("卜卦暂无数据");
    expect(status.textContent).toContain("暂无数据");
    expect(status.textContent).toMatch(/星体|宫位/);
    expect(collectAiSnapshots()).toHaveLength(0);
    expect(view.container.textContent).not.toContain("undefined");
  });

  it("calculate_chart 外壳 { kind, result } 会解包为真实排盘结果", () => {
    render(<HoraryPanel chart={{ kind: "astrology", result: RESULT }} />);
    expect(screen.queryByLabelText("卜卦暂无数据")).toBeNull();
    expect(screen.getByLabelText("卜卦裁决")).toBeTruthy();
  });
});

describe("卜卦面板 · 真实判定明细", () => {
  it("参考布局将起卦设置、星盘和判读分栏，并按页签切换判读", () => {
    render(<HoraryPanel chart={RESULT} referenceLayout timeLocationControls={<div>时间地点控件</div>} wheel={<div role="img" aria-label="卜卦星盘" />} />);
    const settings = screen.getByLabelText("卜卦设置栏");
    const wheel = screen.getByLabelText("卜卦星盘");
    const output = screen.getByLabelText("卜卦判读栏");
    expect(settings).toHaveTextContent("时间地点控件");
    expect(settings.compareDocumentPosition(wheel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(wheel.compareDocumentPosition(output) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole("tab", { name: "裁决" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("卜卦裁决")).toBeVisible();
    expect(screen.getByLabelText("卜卦完成")).not.toBeVisible();
    fireEvent.click(screen.getByRole("tab", { name: "完成" }));
    expect(screen.getByLabelText("卜卦裁决")).not.toBeVisible();
    expect(screen.getByLabelText("卜卦完成")).toBeVisible();
  });

  it("默认（经典主流 / 综合）：裁决文本、宫主星、19 条考量、完成法与引擎现算逐字一致", () => {
    render(<HoraryPanel chart={RESULT} />);
    const j = judge("general", "classical");
    const verdict = screen.getByLabelText("卜卦裁决");
    expect(verdict.textContent).toContain("经典主流");
    for (const item of j.verdict.positive.slice(0, 3)) {
      expect(verdict.textContent, `有利证词 ${item.text}`).toContain(item.text);
    }
    for (const item of j.verdict.negative.slice(0, 3)) {
      expect(verdict.textContent, `不利证词 ${item.text}`).toContain(item.text);
    }
    // 宫主星（征象星）＝ 水星（1 宫主）+ 事项主
    const sig = screen.getByLabelText("卜卦征象");
    expect(sig.textContent).toContain("命宫主星");
    expect(sig.textContent).toContain("水星");
    expect(sig.textContent).toContain("时主星");
    // 定盘 19 条考量三态
    const grounding = screen.getByLabelText("卜卦定盘");
    const cons = j.radicality.considerations.items;
    expect(cons.length).toBe(19);
    expect(grounding.textContent).toContain(cons[0].text_zh);
    expect(grounding.textContent).toContain(cons[18].text_zh);
    // 完成法明细
    const perf = screen.getByLabelText("卜卦完成");
    if (j.perfection) {
      for (const d of j.perfection.detail) expect(perf.textContent).toContain(d);
    }
    expect(perf.textContent).toContain(`${j.thirds.count}/${j.thirds.total}`);
    // 应期
    if (j.timing) expect(screen.getByLabelText("卜卦时空").textContent).toContain(j.timing.text);
  });

  it("AI 快照 horary.judgment 等于原版 buildHorarySnapshot 现算文本；改类别/流派后随真实判定更新", () => {
    render(<HoraryPanel chart={RESULT} />);
    let snaps = collectAiSnapshots();
    expect(snaps).toHaveLength(1);
    expect(snaps[0].id).toBe("horary.judgment");
    expect(snaps[0].title).toContain("卜卦");
    const base = judge("general", "classical");
    expect(snaps[0].text).toBe(buildHorarySnapshot(base, RESULT, { questionText: "", castingCamp: "astrologer" }));

    chooseSelectOption("问题类别", "婚姻 · 感情（七宫）");
    const marriage = judge("marriage", "classical");
    snaps = collectAiSnapshots();
    expect(snaps[0].text).toBe(buildHorarySnapshot(marriage, RESULT, { questionText: "", castingCamp: "astrologer" }));
    expect(snaps[0].text).not.toBe(buildHorarySnapshot(base, RESULT, { questionText: "", castingCamp: "astrologer" }));

    chooseSelectOption("判读流派", "当代严谨");
    const strict = judge("marriage", "strict");
    expect(collectAiSnapshots()[0].text).toBe(buildHorarySnapshot(strict, RESULT, { questionText: "", castingCamp: "astrologer" }));
    expect(screen.getByLabelText("卜卦裁决").textContent).toContain("当代严谨");
  });

  it("所问之事与起盘阵营进快照（原版 opts3 口径）；问卜者时地走球面中点", () => {
    render(<HoraryPanel chart={RESULT} dateStr="1990-06-15" timeStr="10:30:00" zone="+08:00" />);
    fireEvent.change(screen.getByLabelText("所问之事"), { target: { value: "这桩买卖能成吗" } });
    chooseSelectOption("起盘阵营", "时空中点");
    fireEvent.change(screen.getByLabelText("问卜者经度"), { target: { value: "121.28" } });
    fireEvent.change(screen.getByLabelText("问卜者纬度"), { target: { value: "31.14" } });
    const text = collectAiSnapshots()[0].text;
    expect(text).toContain("这桩买卖能成吗");
    expect(text).toContain("起盘阵营：时空中点（关系盘）");
    const mid = screen.getByLabelText("时空中点");
    expect(mid.textContent).toMatch(/东经|经度/);
  });

  it("判读参数覆盖即时生效（含三王星 / 裁决算法 v2 / 偶然尊贵满分表）", () => {
    render(<HoraryPanel chart={RESULT} />);
    expect(screen.queryByText(/全证词池五档判语/)).toBeNull();
    chooseSelectOption("裁决算法", "全证词池＋置信度");
    const v2 = judge("general", "classical", { verdictProfile: "v2" });
    expect(v2.verdict.profile).toBe("v2");
    expect(screen.getByLabelText("卜卦裁决").textContent).toContain(v2.verdict.bandCn);
    expect(collectAiSnapshots()[0].text).toBe(
      buildHorarySnapshot(v2, RESULT, { questionText: "", castingCamp: "astrologer" }),
    );

    fireEvent.click(screen.getByText("尊贵计分", { selector: "summary" }));
    chooseSelectOption("偶然尊贵计分", "1647 满分表（±38）");
    const lilly = judge("general", "classical", { verdictProfile: "v2", accidentalMode: "lilly" });
    expect(Object.values(lilly.conditions).some((c: any) => c.accidental)).toBe(true);
    const classical = screen.getByLabelText("卜卦古典").textContent as string;
    expect(classical).toContain("偶然尊贵满分表");
    const firstAccidental = Object.values(lilly.conditions).find((c: any) => c.accidental) as any;
    expect(classical).toContain(firstAccidental.accidental.items[0].text_zh);
  });

  it("转宫速查（P 宫人物的第 T 宫事）与引擎同法", () => {
    render(<HoraryPanel chart={RESULT} />);
    chooseSelectOption("转宫人物宫", "7 宫人物");
    chooseSelectOption("转宫事项宫", "第 10 宫事");
    expect(turnedHouseOf(7, 10)).toBe(4);
    expect(screen.getByLabelText("转宫速查").textContent).toContain("第 4 宫");
  });

  it("卸载后快照注销（无结果不留存）", () => {
    const view = render(<HoraryPanel chart={RESULT} />);
    expect(collectMountedAiSnapshots()).toHaveLength(1);
    view.unmount();
    // 卸载只注销「组件挂载注册表」；持久化模块快照（原版 saveModuleAISnapshot 语义）按设计留存旧值。
    expect(collectMountedAiSnapshots()).toHaveLength(0);
  });
});
