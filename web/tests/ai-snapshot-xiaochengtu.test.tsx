import { beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { buildXiaoChengTuSnapshotText } from "../src/ai/original/mantic/xiaochengtuSnapshot";
import {
  buildPan,
  klineYongGong,
} from "../src/platform/xiaochengtu/xiaochengtuPan.js";
import { qiGuaManual } from "../src/platform/xiaochengtu/xiaochengtuQiGua.js";
import { klineOpt } from "../src/platform/xiaochengtu/adapter";
import { XiaoChengTuPanel } from "../src/renderers/XiaoChengTuPanel";
import { readSmallDivinationWorkspace, smallDivinationCaseForArchive } from "../src/platform/smallDivinationCase";
import { chooseSelectValue } from "./helpers/select";
import {
  __resetTechniqueSnapshots,
  loadTechniqueSnapshot,
  saveTechniqueSnapshot,
} from "../src/ai/techniqueSnapshots";

/**
 * 小成图 AI 快照（QA P1-1 接线）。
 *
 * 期望文本来自 `web/src/ai/original/mantic/xiaochengtuSnapshot.ts` —— 逐字抽取自原版
 * `components/xiaochengtu/XiaoChengTuMain.js:59-150`（sha256 63F9FC43…17AB），
 * 依赖走本仓已随包的 platform/xiaochengtu 内核（同名符号，无副本）。
 * 断言：真实盘面 → 原版七段结构 + 真实卦名/用宫推演；无盘/无卦 → 空串且不落库。
 */
/** 手动起卦：乾上兑下 + 动爻 1/2/5 → 天泽履 之 火地晋（古籍载例） */
const castLvZhiJin = () => qiGuaManual({ up: "乾", lo: "兑", dongYaos: [1, 2, 5] });

beforeEach(() => {
  __resetTechniqueSnapshots();
  localStorage.clear();
});

describe("小成图快照 · 原版 builder 真实字段", () => {
  it("真实盘面 → 问事/起卦/佈局/推导/四象/应期六段，卦名与九宫天盘来自内核实算", () => {
    const qi = castLvZhiJin();
    const pan = buildPan(qi);
    expect(pan).toBeTruthy();
    const text = buildXiaoChengTuSnapshotText(pan, qi, {
      yongGong: 1,
      piKoujing: "zheng",
      askEvent: "求财",
      kline: null,
      timeLines: [],
    });
    expect(text).toContain("[问事]");
    expect(text).toContain("所问:求财");
    expect(text).toContain("[起卦]");
    expect(text).toContain("本卦:天泽履;之卦:火地晋;动爻:1、2、5");
    expect(text).toContain("[佈局]");
    // 洛书九宫：3 行 × 8 宫（中宫五·十无卦）
    expect(text.split("\n").filter((line) => line.includes(" | "))).toHaveLength(3);
    expect(text).toContain("五(中)");
    expect(text).toContain("[推导]");
    expect(text).toContain("用宫所主:1宫");
    expect(text).toContain("用宫 1(坎):");
    expect(text).toContain("[四象]");
    expect(text).toContain("本卦天泽履:");
    expect(text).toContain("闢卦细判口径:正传(得配害·失配利)");
    expect(text).toContain("[应期]");
    expect(text).not.toMatch(/undefined|NaN|\[object Object\]/);
    // 九宫天盘值必须与内核一致（非静态示例）
    for (const g of [1, 2, 3, 4, 6, 7, 8, 9]) {
      if (pan.tianPan[g]) expect(text).toContain(`${g}${pan.tianPan[g]}`);
    }
  });

  it("异文口径与 K 线用宫如实改变文本；无盘/无卦 → 空串", () => {
    const qi = castLvZhiJin();
    const pan = buildPan(qi);
    const zheng = buildXiaoChengTuSnapshotText(pan, qi, {
      yongGong: 1,
      piKoujing: "zheng",
      askEvent: "",
      timeLines: [],
    });
    const yiwen = buildXiaoChengTuSnapshotText(pan, qi, {
      yongGong: 1,
      piKoujing: "yiwen",
      askEvent: "",
      timeLines: [],
    });
    expect(zheng).toContain("闢卦细判口径:正传");
    expect(yiwen).toContain("闢卦细判口径:异文(得配利·失配害)");
    expect(yiwen).not.toBe(zheng);
    // 空路径
    expect(buildXiaoChengTuSnapshotText(null, qi, {})).toBe("");
    expect(buildXiaoChengTuSnapshotText(pan, null, {})).toBe("");
    expect(saveTechniqueSnapshot("xiaochengtu", "", { tab: "xiaochengtu" })).toBeNull();
    expect(loadTechniqueSnapshot("xiaochengtu")).toBeNull();
  });

  it("K 线定用宫（klineOpt → klineYongGong）来自真实内核，非法形态不入文", () => {
    const qi = castLvZhiJin();
    const pan = buildPan(qi);
    const kline = klineOpt({ body: "阳", upper: true, lower: false });
    expect(klineYongGong(kline)).toBeTruthy();
    const text = buildXiaoChengTuSnapshotText(pan, qi, {
      yongGong: 1,
      piKoujing: "zheng",
      askEvent: "",
      kline,
      timeLines: [],
    });
    // kline 段仅在股市模式出；普通模式不得出现未选形态的臆造行
    expect(text).not.toContain("K线定用宫:");
  });
});

describe("小成图面板接线 · 真实本地盘面 → 快照", () => {
  it("占问纪元跟随时地变更并保存在事盘中", () => {
    const chart: any = { kind:"xiaochengtu", recordType:"case", id:"xct-bc",
      params:{ date:"0044-03-15", ad:-1, time:"12:00:00", zone:"+08:00", latitude:30, longitude:120, cityName:"测试地" },
      result:{ qi:castLvZhiJin(), options:{yongGong:1,piKoujing:"zheng"} } };
    render(<XiaoChengTuPanel chart={chart} />);
    expect(screen.getByRole("button", { name:"小成图时间" })).toHaveTextContent("-0044-03-15");
    fireEvent.click(screen.getByRole("button", { name:"小成图时间" }));
    chooseSelectValue("纪元", "1");
    const record = loadTechniqueSnapshot("xiaochengtu")!;
    const saved: any = smallDivinationCaseForArchive(chart, record);
    expect(saved.params.ad).toBe(1);
    expect(saved.params.date).not.toMatch(/^-/);
    expect(readSmallDivinationWorkspace(saved)?.snapshotText).toBe(record.content);
    cleanup();
  });
  it("占问时地只更新上下文，旧事盘正文与卦象不变并可保存重开", () => {
    const qi = castLvZhiJin();
    const legacy: any = { kind:"xiaochengtu", name:"小成图时地", recordType:"case", id:"xct-old",
      params:{ date:"1990-01-01", time:"12:00:00", zone:"+08:00", latitude:30, longitude:120, cityName:"测试地" },
      result:{ qi, options:{yongGong:1,piKoujing:"zheng"}, askEvent:"求财" } };
    const oldText = readSmallDivinationWorkspace(legacy)!.snapshotText;
    const view = render(<XiaoChengTuPanel chart={legacy} />);
    expect(loadTechniqueSnapshot("xiaochengtu")!.content).toBe(oldText);
    expect(screen.getByRole("group", { name: "本卦 天泽履 之 火地晋" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name:"小成图时间" }));
    chooseSelectValue("分钟", "5");
    expect(screen.getByRole("group", { name: "本卦 天泽履 之 火地晋" })).toBeInTheDocument();
    const record = loadTechniqueSnapshot("xiaochengtu")!;
    expect(record.content).toContain("时间:1990-01-01 12:05:00 +08:00");
    const saved: any = smallDivinationCaseForArchive(legacy, record);
    expect(saved.params).toMatchObject({date:"1990-01-01",time:"12:05:00",zone:"+08:00"});
    expect(readSmallDivinationWorkspace(saved)?.snapshotText).toBe(record.content);
    view.unmount(); __resetTechniqueSnapshots();
    render(<XiaoChengTuPanel chart={saved} />);
    expect(screen.getByRole("button", { name:"小成图时间" })).toHaveTextContent("1990-01-01 12:05:00");
    expect(screen.getByRole("group", { name: "本卦 天泽履 之 火地晋" })).toBeInTheDocument();
    expect(loadTechniqueSnapshot("xiaochengtu")!.content).toBe(record.content);
    cleanup();
  });
  it("预置真实盘（冻结卦）→ 挂载即落库，正文与 builder 同源", () => {
    const qi = castLvZhiJin();
    const expected = buildXiaoChengTuSnapshotText(buildPan(qi), qi, {
      yongGong: 1,
      piKoujing: "zheng",
      askEvent: "求财",
      kline: null,
      timeLines: [],
    });
    render(
      <XiaoChengTuPanel
        chart={{ kind: "xiaochengtu", result: { qi, options: { yongGong: 1, piKoujing: "zheng" }, askEvent: "求财" } }}
      />,
    );
    const record = loadTechniqueSnapshot("xiaochengtu");
    expect(record).not.toBeNull();
    expect(record!.content).toBe(expected);
    expect(record!.content).toContain("本卦:天泽履");
    expect(record!.meta).toMatchObject({
      tab: "xiaochengtu",
      builder: "buildXiaoChengTuSnapshotText",
      source: "ai/original/mantic/xiaochengtuSnapshot",
    });
  });

  it("未起卦 → 零写入，且不覆盖已有真实快照", () => {
    const qi = castLvZhiJin();
    render(
      <XiaoChengTuPanel
        chart={{ kind: "xiaochengtu", result: { qi, options: { yongGong: 1 }, askEvent: "" } }}
      />,
    );
    const saved = loadTechniqueSnapshot("xiaochengtu")!;
    expect(saved.content).toContain("[佈局]");
    __resetTechniqueSnapshots();
    saveTechniqueSnapshot("xiaochengtu", "OLD-REAL", { tab: "xiaochengtu" });
    render(<XiaoChengTuPanel />);
    expect(loadTechniqueSnapshot("xiaochengtu")!.content).toBe("OLD-REAL");
  });
});
