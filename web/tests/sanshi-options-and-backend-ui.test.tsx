import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { collectMountedAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";
import { __resetTechniqueSnapshots, resolveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { computeSanshiUnited } from "../src/platform/sanshi/compute";
import { buildLocalNongliLite } from "../src/platform/zeri/baziLunarLocal.js";
import * as lunar from "../src/platform/zeri/baziLunarLocal.js";
import * as qimen from "../src/platform/qimen/DunJiaCalc.js";
import * as taiyiEngine from "../src/platform/taiyi/compute";
import { jianChuRing } from "../src/platform/calendar/jianChu";
import { SanShiUnitedPanel } from "../src/renderers/sanshi/SanShiUnitedPanel";
import { SanShiOptions } from "../src/renderers/sanshi/SanShiOptions";
import { writeGlobalSettings } from "../src/shell/globalSettings";
import { chooseSelectValue } from "./helpers/select";
import taiyiFixture from "./fixtures/taiyi-historical-v312.json";
import oracle from "./fixtures/sanshi-v3132-golden.json";

const base = { date: "2026-05-27", time: "23:30:00", zone: "+08:00", lon: 113, lat: 23 };

afterEach(() => {
  localStorage.removeItem("globalSetup");
  localStorage.removeItem("horosa.sidebar.collapse.v1");
  __resetAiSnapshots();
  __resetTechniqueSnapshots();
});

describe("三式后端太乙与换将选取", () => {
  const geoBase = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", lat: 30, lon: 120 };

  it("共用同一时基的四柱和节气种子，已有后端太乙时无需再算盘", () => {
    const nongli = vi.spyOn(lunar, "buildLocalNongliLite");
    const jieqi = vi.spyOn(qimen, "buildLocalJieqiYearSeed");
    const taiyi = vi.spyOn(taiyiEngine, "computeTaiyiPan");
    const input = {
      ...geoBase,
      date: "2026-11-20",
      preferBackendTaiyi: true,
      taiyiBackendPan: taiyiFixture.cases[0].result,
      options: { timeAlg: 0, taiyiTimeBasis: "trueSolar", after23NewDay: 1, lateZiHourUseNextDay: 1 },
    };
    try {
      const first = computeSanshiUnited(input);
      const again = computeSanshiUnited({ ...input, time: "12:20:00" });
      expect(first.taiyiSource).toBe("backend");
      expect(again.taiyi?.palace16).toEqual(first.taiyi?.palace16);
      expect(again.dunjia?.realSunTime).not.toBe(first.dunjia?.realSunTime);
      expect(nongli).toHaveBeenCalledTimes(2);
      expect(jieqi.mock.calls.map(([year]) => year)).toEqual([2025, 2026, 2027]);
      expect(taiyi).not.toHaveBeenCalled();
    } finally {
      nongli.mockRestore();
      jieqi.mockRestore();
      taiyi.mockRestore();
    }
  });

  it("后端太乙优先，并禁止非默认时基退回本地盘冒充", () => {
    const pan = taiyiFixture.cases[0].result;
    const withBackend = computeSanshiUnited({
      ...geoBase, preferBackendTaiyi: true, taiyiBackendPan: pan,
      options: { timeAlg: 1, taiyiTimeBasis: "direct", after23NewDay: 1, lateZiHourUseNextDay: 1 },
    });
    expect(withBackend.taiyiSource).toBe("backend");
    expect(withBackend.taiyi?.sf).toEqual(pan.sf);
    expect(withBackend.taiyi?.palace16).toEqual(pan.palace16);
    const missing = computeSanshiUnited({
      ...geoBase, preferBackendTaiyi: true,
      options: { timeAlg: 1, taiyiTimeBasis: "trueSolar", after23NewDay: 1, lateZiHourUseNextDay: 1 },
    });
    expect(missing.taiyi).toBeNull();
    expect(missing.taiyiSource).toBe("none");
    expect(missing.unavailable.join(" ")).toContain("后端结果未取到");
  });

  it("无星历时只允许中气的本地近似，其他换将法不会用虚构太阳黄经", () => {
    const standard = computeSanshiUnited({ ...geoBase, options: { timeAlg: 1, yueJiangMethod: "zhongqi" } });
    expect(standard.yuejiangSource).toBe("zhongqi");
    expect(standard.unavailable.join(" ")).toContain("晨昏");
    for (const method of ["jieqi", "richan"]) {
      const result = computeSanshiUnited({ ...geoBase, options: { timeAlg: 1, yueJiangMethod: method } });
      expect(result.lrLayout).toBeNull();
      expect(result.unavailable.join(" ")).toContain("所选换将法需要当前星历盘");
    }
  });
});

describe("三式合一 3.13.2 重算口径", () => {
  it("三式参数标签通过共享字段行关联到真实控件", () => {
    const noop = () => {};
    render(<SanShiOptions
      sex={1} setSex={noop} paiPanType={0} setPaiPanType={noop} school="转盘" setSchool={noop}
      qijuMethod="jieqi" setQijuMethod={noop} shuziReportNumber="" setShuziReportNumber={noop}
      taiyiStyle={0} setTaiyiStyle={noop} taiyiAccum={0} setTaiyiAccum={noop} timeAlg={0} setTimeAlg={noop}
      taiyiTimeBasis="direct" setTaiyiTimeBasis={noop} after23NewDay={1} setAfter23NewDay={noop}
      lateZiHourUseNextDay={1} setLateZiHourUseNextDay={noop} chartCategory="shi" setChartCategory={noop}
      faRelatedPeople="" setFaRelatedPeople={noop} guireng={0} setGuireng={noop}
      yueJiangMethod="zhongqi" setYueJiangMethod={noop} fenZhouYe="chenhun" setFenZhouYe={noop}
      question="" setQuestion={noop} extra={{ hsys: 0, zodiacal: 0, siderealAyanamsa: "lahiri", outerCoord: "ecliptic", showWeakSolid: true }} setExtra={noop}
    />);
    const label = screen.getByText("奇门时间算法").closest("label");
    expect(label).toBeTruthy();
    const control = screen.getByRole("combobox", { name: "三式奇门时间算法" });
    expect(label).toHaveAttribute("for", control.getAttribute("id"));
  });

  it.each([
    [1, 1, "壬寅", "庚子"],
    [1, 0, "壬寅", "戊子"],
    [0, 1, "辛丑", "庚子"],
    [0, 0, "辛丑", "戊子"],
  ])("日界 %i、晚子时 %i 分别传给太乙与奇门", (after23NewDay, lateZiHourUseNextDay, day, hour) => {
    const result = computeSanshiUnited({
      ...base,
      options: { timeAlg: 1, taiyiTimeBasis: "direct", after23NewDay, lateZiHourUseNextDay },
    });
    expect(result.taiyi?.ganzhi).toMatchObject({ day, time: hour });
    expect(result.dunjia?.ganzhi).toMatchObject({ day, time: hour });
    expect(result.snapshot).toContain(day);
    expect(result.snapshot).toContain(hour);
  });

  it("太乙真太阳时独立于奇门时基，按实际时区经度重算", () => {
    const location = { ...base, lon: 90 };
    const options = { timeAlg: 1, after23NewDay: 1, lateZiHourUseNextDay: 1 };
    const direct = computeSanshiUnited({ ...location, options: { ...options, taiyiTimeBasis: "direct" } });
    const solar = computeSanshiUnited({ ...location, options: { ...options, taiyiTimeBasis: "trueSolar" } });
    const expected = buildLocalNongliLite({ ...location, ...options, timeAlg: 0, gender: 1 });
    const [solarDate, solarTime] = expected.bazi.nongli.birth.split(" ");
    expect(direct.taiyi?.dateStr).toBe(base.date);
    expect(direct.taiyi?.timeStr).toBe(base.time);
    expect(solar.taiyi?.dateStr).toBe(solarDate);
    expect(solar.taiyi?.timeStr).toBe(solarTime);
    expect(solar.taiyi?.ganzhi?.time).toBe(expected.bazi.fourColumns.time.ganzi);
    expect(solar.taiyi?.accNum).not.toBe(direct.taiyi?.accNum);
    expect(solar.dunjia?.ganzhi).toEqual(direct.dunjia?.ganzhi);
    expect(solar.dunjia?.juText).toEqual(direct.dunjia?.juText);
  });

  it("缺失真太阳时所需经度或时区时不冒充已换算的太乙盘", () => {
    for (const location of [{ zone: "+08:00" }, { lon: 113 }, { zone: "invalid", lon: 113 }]) {
      const result = computeSanshiUnited({ date: base.date, time: base.time, ...location, options: { taiyiTimeBasis: "trueSolar" } });
      expect(result.taiyi).toBeNull();
      expect(result.unavailable.join(" ")).toMatch(/太乙.*真太阳时/);
    }
  });

  it("时间基准独立切换，太阳时缺失时不把钟表时冒充太阳时", () => {
    const options = { timeAlg: 0, taiyiTimeBasis: "direct", after23NewDay: 1, lateZiHourUseNextDay: 1 };
    const missing = computeSanshiUnited({ date: base.date, time: base.time, zone: base.zone, options });
    expect(missing.snapshot).toContain("真太阳时：未取数");
    expect(missing.snapshot).toContain("时间算法：真太阳时（缺少有效时区或经度，本次按直接时间计算）");
    expect(missing.dunjia?.realSunTime).toBe("");
    const withLocation = computeSanshiUnited({ ...base, lon: 90, options: { ...options, timeAlg: 1 } });
    const solar = buildLocalNongliLite({ ...base, lon: 90, timeAlg: 0, after23NewDay: 1, lateZiHourUseNextDay: 1, gender: 1 });
    expect(withLocation.snapshot).toContain(`真太阳时：${solar.bazi.nongli.birth.slice(0, 16)}`);
    expect(withLocation.snapshot).toContain("时间算法：直接时间");
    expect(withLocation.taiyi?.realSunTime).toBe(solar.bazi.nongli.birth);
  });

  it("十进制时区与同一时区的时分格式得出相同结果", () => {
    const options = { timeAlg: 0, taiyiTimeBasis: "trueSolar", after23NewDay: 1, lateZiHourUseNextDay: 1 };
    const decimal = computeSanshiUnited({ ...base, zone: "+5.5", lon: 80, options });
    const hhmm = computeSanshiUnited({ ...base, zone: "+05:30", lon: 80, options });
    expect(decimal.nongli?.birth).toBe(hhmm.nongli?.birth);
    expect(decimal.taiyi?.ganzhi).toEqual(hhmm.taiyi?.ganzhi);
    expect(decimal.dunjia?.ganzhi).toEqual(hhmm.dunjia?.ganzhi);
  });

  it("新输入无效时停用旧的持久化及页面 AI 快照，重新成盘后恢复", async () => {
    __resetTechniqueSnapshots();
    const props = { dateStr: base.date, timeStr: base.time, zone: base.zone, lon: base.lon, lat: base.lat };
    const { rerender } = render(<SanShiUnitedPanel {...props} />);
    await waitFor(() => expect(resolveTechniqueSnapshot("sanshiunited")).toBeTruthy());
    for (const invalid of [{ dateStr: "bad-date" }, { timeStr: "" }, { timeStr: "99:99" }]) {
      rerender(<SanShiUnitedPanel {...props} {...invalid} />);
      await waitFor(() => expect(resolveTechniqueSnapshot("sanshiunited")).toBeNull());
      expect(collectMountedAiSnapshots().find((item) => item.id === "sanshi.united")).toBeUndefined();
      rerender(<SanShiUnitedPanel {...props} />);
      await waitFor(() => expect(resolveTechniqueSnapshot("sanshiunited")).toBeTruthy());
    }
  });

  it("奇门盘类和相关人员随选项进入判读与快照", () => {
    const result = computeSanshiUnited({
      ...base,
      options: { timeAlg: 1, chartCategory: "ming", faRelatedPeople: "甲，乙" },
    });
    expect(result.dunjia?.options?.chartCategory).toBe("ming");
    expect(result.snapshot).toContain("内心");
    expect(result.snapshot).toContain("生年干·相关人员 1(甲)");
    expect(result.snapshot).toContain("生年干·相关人员 2(乙)");
  });

  it("十二建星在交节当天使用新月建，外圈、右栏与快照随同一开关更新", async () => {
    const chart = { params: { gender: "female", options: { timeAlg: 1 } } };
    render(<SanShiUnitedPanel chart={chart} dateStr="2026-02-04" timeStr="00:05:00" zone="+08:00" lon={120} lat={30} />);
    const snapshot = () => collectMountedAiSnapshots().find((item) => item.id === "sanshi.united")?.text || "";
    expect(snapshot()).not.toContain("十二建星：");
    fireEvent.click(screen.getByRole("button", { name: "奇门流派" }));
    chooseSelectValue("三式十二建星", "1");
    const board = screen.getByTestId("sanshi-unified-board");
    expect(board.querySelectorAll("[data-jianchu]")).toHaveLength(12);
    expect(within(board).getByTitle("寅 值建（平）")).toHaveTextContent("建");
    expect(within(board).getByTitle("酉 值危（平） · 今日日值")).toHaveTextContent("危");
    const reading = screen.getByRole("region", { name: "三式分论·概览" });
    expect(within(reading).getByText("日值")).toBeVisible();
    expect(within(reading).getByText("危（平）")).toBeVisible();
    expect(within(reading).getByText("时值")).toBeVisible();
    expect(within(reading).getByText("平（平）")).toBeVisible();
    await waitFor(() => expect(snapshot()).toContain("十二建星：日值危（平）、时值平（平）"));
    chooseSelectValue("三式十二建星", "0");
    expect(board.querySelectorAll("[data-jianchu]")).toHaveLength(0);
    await waitFor(() => expect(snapshot()).not.toContain("十二建星："));
  });

  it("十二建星按盘的日柱跨午夜，远古年份使用本盘月建", () => {
    const pillars = { month: "己丑", day: "己酉", time: "甲子" };
    const advanced = jianChuRing(pillars, "2026-02-03");
    expect(advanced?.monthZhi).toBe("寅");
    expect(advanced?.day?.name).toBe("危");
    expect(advanced?.byZhi.酉).toMatchObject({ name: "危", isDay: true });
    const ancient = jianChuRing(pillars, "-0500-02-03");
    expect(ancient?.monthZhi).toBe("丑");
    expect(ancient?.day?.name).toBe("成");
  });

  it("共用奇门寄干、天禽和推演控件，更新盘面、右栏和快照", async () => {
    render(<SanShiUnitedPanel dateStr={base.date} timeStr={base.time} zone={base.zone} lon={base.lon} lat={base.lat} />);
    const board = screen.getByTestId("sanshi-unified-board");
    expect(board.querySelector("[data-qimen-overlay]")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "奇门流派" }));
    chooseSelectValue("三式寄干", "1");
    chooseSelectValue("三式天禽", "1");
    chooseSelectValue("三式推演显示", "fan");
    expect(board.querySelector('[data-qimen-overlay-mark="sky-stem"]')).not.toBeNull();
    expect(board.querySelector('[data-qimen-overlay-mark="earth-stem"]')).not.toBeNull();
    expect(board.querySelector('[data-qimen-overlay-mark="tian-qin"]')).toHaveTextContent("天禽");
    expect(screen.getByRole("region", { name: "寄干 · 天禽" })).toBeVisible();
    expect(screen.getByRole("region", { name: "推演 · 翻宫" })).toBeVisible();
    await waitFor(() => expect(collectMountedAiSnapshots().find((item) => item.id === "sanshi.united")?.text).toContain("推演 · 翻宫："));
  });

  it("历史字符串口径可恢复，损坏选项不会阻断全局日界", async () => {
    writeGlobalSettings({ dayBoundary: "after23", lateZiHourMode: "nextDay" });
    const chart = { params: { options: { timeAlg: "1", after23NewDay: "0", lateZiHourUseNextDay: "invalid" } } };
    render(<SanShiUnitedPanel chart={chart} dateStr={base.date} timeStr={base.time} zone={base.zone} lon={base.lon} />);
    expect(screen.getByRole("combobox", { name: "三式日界点" })).toHaveTextContent("24点算第二天");
    writeGlobalSettings({ dayBoundary: "after23", lateZiHourMode: "today" });
    await waitFor(() => expect(screen.getByRole("combobox", { name: "三式晚子时时干" })).toHaveTextContent("当日日干起子时"));
    expect(screen.getByRole("combobox", { name: "三式日界点" })).toHaveTextContent("24点算第二天");
  });

  it("更换档案时恢复新档案选项，不把前一盘的选择写给新盘", async () => {
    const changed = vi.fn();
    const first = { params: { options: { taiyiTimeBasis: "trueSolar", after23NewDay: 0, guireng: 3 } } };
    const second = { params: { options: { taiyiTimeBasis: "direct", after23NewDay: 1, guireng: 1 } } };
    const props = { dateStr: base.date, timeStr: base.time, zone: base.zone, lon: base.lon, onOptionsChange: changed };
    const view = render(<SanShiUnitedPanel {...props} chart={first} />);
    for (const name of ["奇门流派", "太乙流派", "六壬流派"]) fireEvent.click(screen.getByRole("button", { name }));
    fireEvent.change(screen.getByLabelText("三式相关人员生年干"), { target: { value: "甲" } });
    view.rerender(<SanShiUnitedPanel {...props} chart={second} />);
    await waitFor(() => expect(screen.getByRole("combobox", { name: "三式太乙时间基准" })).toHaveTextContent("直接时间"));
    expect(screen.getByRole("combobox", { name: "三式日界点" })).toHaveTextContent("23点算第二天");
    expect(screen.getByRole("combobox", { name: "三式六壬贵人法" })).toHaveTextContent("遁甲法");
    expect(screen.getByLabelText("三式相关人员生年干")).toHaveValue("");
    const secondCalls = changed.mock.calls.filter(([source]) => source === second);
    expect(secondCalls.length).toBeGreaterThan(0);
    expect(secondCalls.every(([, options]) => options.taiyiTimeBasis === "direct" && options.faRelatedPeople === "")).toBe(true);
  });

  it("页面切换时基、盘类与全局日界后同步重算快照", async () => {
    __resetAiSnapshots();
    writeGlobalSettings({ dayBoundary: "after23", lateZiHourMode: "nextDay" });
    render(<SanShiUnitedPanel dateStr={base.date} timeStr={base.time} zone={base.zone} lon={90} lat={base.lat} />);
    const snapshot = () => collectMountedAiSnapshots().find((item) => item.id === "sanshi.united")?.text || "";
    chooseSelectValue("三式奇门时间算法", "1");
    await waitFor(() => expect(snapshot()).toContain("壬寅"));
    fireEvent.click(screen.getByRole("button", { name: "太乙流派" }));
    chooseSelectValue("三式太乙时间基准", "trueSolar");
    await waitFor(() => expect(snapshot()).toContain("真太阳时"));
    fireEvent.click(screen.getByRole("button", { name: "奇门流派" }));
    chooseSelectValue("三式奇门盘类", "ming");
    fireEvent.change(screen.getByLabelText("三式相关人员生年干"), { target: { value: "甲" } });
    await waitFor(() => expect(snapshot()).toContain("生年干·相关人员 1(甲)"));
    writeGlobalSettings({ dayBoundary: "after24", lateZiHourMode: "today" });
    await waitFor(() => expect(snapshot()).toContain("辛丑"));
    expect(snapshot()).toContain("戊子");
  });
});

describe("三式 3.13.2 时间口径来源对照", () => {
  it("64 组时区、时基和晚子时组合与上游本地算法一致", () => {
    expect(oracle.revision).toBe("3ce47211ae9a433cc4a621d9c0496c980a8a4750");
    expect(oracle.cases).toHaveLength(64);
    for (const row of oracle.cases) {
      const result = computeSanshiUnited(row.input);
      const context = JSON.stringify(row.input);
      expect(result.nongli?.birth, context).toBe(row.qimen.birth);
      expect(result.dunjia?.ganzhi, context).toMatchObject(row.qimen.pillars);
      expect(result.dunjia?.realSunTime, context).toBe(row.solarTime);
      expect(result.taiyi, context).toMatchObject(row.taiyi);
    }
  });
});
