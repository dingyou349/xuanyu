import { describe, expect, it } from "vitest";
import {
  BACKEND_QIMEN_OPTION_KEYS,
  QIMEN_PAIPAN_TYPES,
  buildBackendQimenParams,
  buildLocalQimenChart,
  describeQimenRoute,
  paiPanTypeToBackendMode,
  resolveQimenRoute,
  stripLocalQimenOptions,
  PAIPAN_UI_OPTIONS,
} from "../src/platform/qimen/route";
import { computeQimenFull } from "../src/platform/qimen/qimenAdapter";
import { PAIPAN_OPTIONS } from "../src/platform/qimen/DunJiaCalc";

/**
 * 奇门模式路由单测（task-28）。
 *
 * 事实基线（实测，勿凭记忆改）：
 * - 后端 options 只认 qimenMode/qijuMethod/school；ModuleInput 其它键一律 400；
 * - 后端 qimenMode ∈ {hour,year,minute,golden,overall}，**不支持月家/日家**；
 * - 后端 qijuMethod 只认 zhirun/chaibu（maoshan/wurun/shuzi 是本地口径，**不偷换**）；
 * - 本地引擎 computeQimenFull 支持全部 7 种 paiPanType。
 */

const baseParams = (options: Record<string, any> = {}, extra: Record<string, any> = {}) => ({
  date: "2026-06-21",
  time: "23:30",
  zone: "+08:00",
  longitude: 116.4,
  latitude: 39.9,
  gender: "male",
  options: { paiPanType: 3, qijuMethod: "chaibu", school: "转盘", ...options },
  ...extra,
});

describe("奇门盘家 → 后端模式映射（全用例）", () => {
  const expected: Array<[number, string | null]> = [
    [0, "year"],
    [1, null], // 月家：核心不支持
    [2, null], // 日家：核心不支持
    [3, "hour"],
    [4, "minute"],
    [5, "overall"],
    [6, "golden"],
  ];

  it.each(expected)("paiPanType %i → %s", (paiPanType, mode) => {
    expect(paiPanTypeToBackendMode(paiPanType)).toBe(mode);
  });

  it("非整数/未知盘家没有后端模式（按本地处理，不当成 hour 硬塞）", () => {
    expect(paiPanTypeToBackendMode(undefined)).toBeNull();
    expect(paiPanTypeToBackendMode("3.5")).toBeNull();
    expect(paiPanTypeToBackendMode(9)).toBeNull();
  });

  it("PAIPAN_UI_OPTIONS 与参考端一致（6 项，不含「综合排盘」）；PAIPAN_OPTIONS 保持逐字 6 项", () => {
    const values = PAIPAN_UI_OPTIONS.map((option) => Number(option.value));
    // 参考端 DunJiaCalc.js::PAIPAN_OPTIONS 显式注释掉 5（综合）：
    // 「综合(5):暂无确切算法,不暴露(引擎/后端分支保留,待校准后再开)」。UI 必须与之一致。
    expect(values).toEqual([0, 1, 2, 3, 4, 6]);
    expect(values).not.toContain(5);
    //  vendored 选项表不得追加（qimen-entire-original-module-parity 金标）
    expect(PAIPAN_OPTIONS.map((option: any) => Number(option.value))).toEqual([0, 1, 2, 3, 4, 6]);
    // 引擎仍支持 5（只是不暴露）
    expect([...QIMEN_PAIPAN_TYPES]).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });
});

describe("路由判定：哪些参数必须走本地引擎", () => {
  it("月家 → 本地（month-local-only）", () => {
    const decision = resolveQimenRoute(baseParams({ paiPanType: 1 }), { backendAvailable: true });
    expect(decision.needsLocalEngine).toBe(true);
    expect(decision.reason).toBe("month-local-only");
    expect(decision.backendMode).toBeNull();
  });

  it("日家 → 本地（day-local-only）", () => {
    const decision = resolveQimenRoute(baseParams({ paiPanType: 2 }), { backendAvailable: true });
    expect(decision.needsLocalEngine).toBe(true);
    expect(decision.reason).toBe("day-local-only");
  });

  it("阴盘·报数 shuzi → 本地引擎（参考端唯一单列的本地起局口径）", () => {
    const decision = resolveQimenRoute(baseParams({ paiPanType: 3, qijuMethod: "shuzi" }), { backendAvailable: true });
    expect(decision.needsLocalEngine).toBe(true);
    expect(decision.reason).toBe("qiju-method-local-only");
  });

  // 茅山/无闰**不是**本地口径：两端后端都认（参考端 webqimensrv.py 的 _qm_option_map=拆补1/置闰2/茅山3/无闰4；
  // 本端契约 QIJU_METHODS=zhirun/chaibu/maoshan/wurun）。时家·转盘·其余口径全缺省时与参考端一样走后端。
  it.each(["zhirun", "chaibu", "maoshan", "wurun"])("起局口径 %s 在时家·转盘·缺省口径下走核心", (qijuMethod) => {
    const decision = resolveQimenRoute(baseParams({ paiPanType: 3, qijuMethod }), { backendAvailable: true });
    expect(decision.needsLocalEngine).toBe(false);
    expect(decision.reason).toBe("backend-core");
    expect(decision.backendMode).toBe("hour");
  });

  it.each([
    [3, "hour"],
    [5, "overall"],
  ])("paiPanType %i 且口径为拆补 → 走核心（%s）", (paiPanType, mode) => {
    const decision = resolveQimenRoute(baseParams({ paiPanType, qijuMethod: "chaibu" }), { backendAvailable: true });
    expect(decision.needsLocalEngine).toBe(false);
    expect(decision.reason).toBe("backend-core");
    expect(decision.backendMode).toBe(mode);
  });

  // 参考端 isKinqimenMode = (type===3 || type===5)：年/月/日/刻/金函 家一律本地全盘
  // （各家局法与各柱锚点只在本地引擎实现）。此前本端把年家/刻家/金函发去后端，是错的。
  it.each([
    [0, "paipan-local-only"],
    [1, "month-local-only"],
    [2, "day-local-only"],
    [4, "paipan-local-only"],
    [6, "paipan-local-only"],
  ])("paiPanType %i → 本地引擎（%s）", (paiPanType, reason) => {
    const decision = resolveQimenRoute(baseParams({ paiPanType, qijuMethod: "chaibu" }), { backendAvailable: true });
    expect(decision.needsLocalEngine).toBe(true);
    expect(decision.reason).toBe(reason);
  });

  it.each(["飞盘", "混合"])("盘式 %s → 本地引擎（核心只承接转盘默认口径）", (school) => {
    const decision = resolveQimenRoute(baseParams({ paiPanType: 3, school }), { backendAvailable: true });
    expect(decision.needsLocalEngine).toBe(true);
    expect(decision.reason).toBe("school-local-only");
  });

  // 七组本地专有口径：后端白名单不收这些键，任一非缺省都必须切本地，
  // 否则「页面按缺省出盘、快照却标所选」。逐键与参考端 qimenLocalOnlyOverrides 对齐。
  it.each([
    ["zhiShiType", 1],
    ["godsPreset", "gouchen_zhuque"],
    ["jiGongMode", "gen"],
    ["anGanMode", "dipan"],
    ["kongMarkBoth", true],
  ])("本地专有口径 %s=%s → 本地引擎（local-only-override）", (key, value) => {
    const decision = resolveQimenRoute(baseParams({ paiPanType: 3, [key]: value }), { backendAvailable: true });
    expect(decision.needsLocalEngine).toBe(true);
    expect(decision.reason).toBe("local-only-override");
  });

  it("置闰天数只在置闰法下算非缺省（拆补下改它无意义，与参考端同判）", () => {
    const zhirun = resolveQimenRoute(baseParams({ paiPanType: 3, qijuMethod: "zhirun", zhirunLeapDays: 8 }), { backendAvailable: true });
    expect(zhirun.needsLocalEngine).toBe(true);
    expect(zhirun.reason).toBe("local-only-override");
    const chaibu = resolveQimenRoute(baseParams({ paiPanType: 3, qijuMethod: "chaibu", zhirunLeapDays: 8 }), { backendAvailable: true });
    expect(chaibu.needsLocalEngine).toBe(false);
  });

  it("移星后重定值符值使：仅当真的移了星才切本地（shiftPalace 非 0）", () => {
    const shifted = resolveQimenRoute(baseParams({ paiPanType: 3, shiftPalace: 1, shiftZhiFuMode: "recalc" }), { backendAvailable: true });
    expect(shifted.needsLocalEngine).toBe(true);
    expect(shifted.reason).toBe("local-only-override");
    // 未移星时「重定」无意义 → 仍可走后端（与参考端同）
    const notShifted = resolveQimenRoute(baseParams({ paiPanType: 3, shiftPalace: 0, shiftZhiFuMode: "recalc" }), { backendAvailable: true });
    expect(notShifted.needsLocalEngine).toBe(false);
  });

  it("无核心后端时一律本地引擎（backend-unavailable），不得发请求", () => {
    const decision = resolveQimenRoute(baseParams({ paiPanType: 5 }), { backendAvailable: false });
    expect(decision.needsLocalEngine).toBe(true);
    expect(decision.reason).toBe("backend-unavailable");
  });
});

describe("请求体只发后端合法键（本地口径键全部剥离）", () => {
  it("构造的核心请求体只含白名单键，本地口径键一个不漏地剥掉", () => {
    // 口径必须全缺省，否则按参考端判据会切本地、根本构造不出核心请求（见上一条 describe）。
    const params = baseParams({
      paiPanType: 3,
      qijuMethod: "zhirun",
      school: "转盘",
      godsPreset: "baihu_xuanwu",
      jiGongMode: "kun",
      anGanMode: "off",
      zhiShiType: 0,
      kongMarkBoth: false,
      zhirunLeapDays: 9,
      // 下面这些是「本地/无关口径键」，必须一个不漏地剥掉
      kongMode: "kong",
      yimaMode: "yima",
      fengJu: true,
      shuziReportNumber: "1234",
      timeAlg: 0,
    });
    const body = buildBackendQimenParams(params, { name: "奇门测试" });

    expect(body.kind).toBe("qimen");
    expect(body.name).toBe("奇门测试");
    expect(Object.keys(body.params).sort()).toEqual(
      ["date", "gender", "latitude", "longitude", "options", "time", "zone"].sort(),
    );
    // options 只允许 qimenMode/qijuMethod/school
    for (const key of Object.keys(body.params.options)) {
      expect(BACKEND_QIMEN_OPTION_KEYS as readonly string[]).toContain(key);
    }
    expect(body.params.options.qimenMode).toBe("hour");
    expect(body.params.options.qijuMethod).toBe("zhirun");
    expect(body.params.options.school).toBe("转盘");
    // 序列化后全文不得出现本地口径键值
    const serialized = JSON.stringify(body);
    for (const forbidden of ["paiPanType", "kongMode", "fengJu", "anGanMode", "godsPreset", "shuziReportNumber", "timeAlg", "zhirunLeapDays", "jiGongMode", "zhiShiType"]) {
      expect(serialized).not.toContain(forbidden);
    }
  });

  it("茅山/无闰可走后端（两端后端都认），请求体带上原口径", () => {
    for (const method of ["maoshan", "wurun"]) {
      const body = buildBackendQimenParams(baseParams({ paiPanType: 3, qijuMethod: method }));
      expect(body.params.options.qijuMethod).toBe(method);
    }
  });

  it("综合(5) → 发 overall，且不带 paiPanType（金函(6) 已改走本地，不再构造核心请求）", () => {
    const overall = buildBackendQimenParams(baseParams({ paiPanType: 5, qijuMethod: "chaibu" }));
    expect(overall.params.options.qimenMode).toBe("overall");
    expect(JSON.stringify(overall)).not.toContain("paiPanType");
    // 金函(6) 属「非时家/综合」，参考端判据 isKinqimenMode(6)=false → 本地全盘
    expect(() => buildBackendQimenParams(baseParams({ paiPanType: 6, qijuMethod: "chaibu" }))).toThrow(/本地引擎/);
  });

  it("月家/日家/年家/刻家/金函/飞盘/本地口径 调 buildBackendQimenParams 直接抛错（宁可不发请求，也不伪造参数）", () => {
    expect(() => buildBackendQimenParams(baseParams({ paiPanType: 1 }))).toThrow(/本地引擎/);
    expect(() => buildBackendQimenParams(baseParams({ paiPanType: 2 }))).toThrow(/本地引擎/);
    expect(() => buildBackendQimenParams(baseParams({ paiPanType: 0 }))).toThrow(/本地引擎/);
    expect(() => buildBackendQimenParams(baseParams({ paiPanType: 4 }))).toThrow(/本地引擎/);
    expect(() => buildBackendQimenParams(baseParams({ paiPanType: 3, qijuMethod: "shuzi" }))).toThrow(/本地口径/);
    expect(() => buildBackendQimenParams(baseParams({ paiPanType: 3, school: "飞盘" }))).toThrow(/本地引擎/);
    expect(() => buildBackendQimenParams(baseParams({ paiPanType: 3, anGanMode: "dipan" }))).toThrow(/本地引擎/);
  });

  it("stripLocalQimenOptions 只留白名单键（空值不写入）", () => {
    expect(stripLocalQimenOptions({ qimenMode: "hour", qijuMethod: "chaibu", school: "", paiPanType: 3, fengJu: true })).toEqual({
      qimenMode: "hour",
      qijuMethod: "chaibu",
    });
    expect(stripLocalQimenOptions(null)).toEqual({});
  });
});

describe("本地引擎出盘（7 盘家）并打 provenance", () => {
  it.each([...QIMEN_PAIPAN_TYPES])("paiPanType %i 由 computeQimenFull 真实出盘且标注 local-original-engine", (paiPanType) => {
    const chart = buildLocalQimenChart(baseParams({ paiPanType, qijuMethod: "chaibu" }), { computeQimenFull });
    expect(chart.kind).toBe("qimen");
    expect(chart.provenance.source).toBe("local-original-engine");
    expect(chart.provenance.engine).toBe("computeQimenFull");
    expect(chart.provenance.paiPanType).toBe(paiPanType);
    expect(chart.coreVersion).toBe("local-original-engine-1.0");
    // result 必须带真实盘面（不是空壳）：pan 有内容，且 provenance 同时出现在 result 里
    expect(chart.result.pan && typeof chart.result.pan === "object").toBe(true);
    expect(Object.keys(chart.result.pan as Record<string, unknown>).length).toBeGreaterThan(5);
    expect((chart.result as any).provenance?.source).toBe("local-original-engine");
    expect(chart.result.snapshotText === undefined || typeof chart.result.snapshotText === "string").toBe(true);
  });

  it("月家/日家本地出盘的 provenance 标明不是核心结果（但盘名不再挂来源后缀）", () => {
    const month = buildLocalQimenChart(baseParams({ paiPanType: 1 }), { computeQimenFull });
    expect(month.provenance.reason).toBe("month-local-only");
    expect(month.provenance.note).toContain("本地引擎");
    const day = buildLocalQimenChart(baseParams({ paiPanType: 2 }), { computeQimenFull });
    expect(day.provenance.reason).toBe("day-local-only");
    // 盘名不再挂「（本地引擎）」：用户要求「无需说明计算来源」，且该名字会显示在页头、随存档落库。
    // 出处仍可从 provenance / coreVersion 查到。
    expect(day.name).not.toContain("本地引擎");
    expect(day.coreVersion).toBe("local-original-engine-1.0");
    expect(day.provenance.source).toBe("local-original-engine");
  });

  it("shuzi 出盘时口径原样保留（provenance.qijuMethod 仍是 shuzi，不出现 chaibu 替换）", () => {
    const chart = buildLocalQimenChart(baseParams({ paiPanType: 3, qijuMethod: "shuzi" }), { computeQimenFull });
    expect(chart.provenance.qijuMethod).toBe("shuzi");
    expect(chart.provenance.reason).toBe("qiju-method-local-only");
    expect(chart.provenance.note).toContain("未替换口径");
  });

  it("年家/刻家/金函本地出盘的 provenance.reason 为 paipan-local-only", () => {
    for (const paiPanType of [0, 4, 6]) {
      const chart = buildLocalQimenChart(baseParams({ paiPanType }), { computeQimenFull });
      expect(chart.provenance.reason, `paiPanType ${paiPanType}`).toBe("paipan-local-only");
    }
  });
});

describe("describeQimenRoute 文案（UI 提示直出）", () => {
  it("按路由给出可展示说明，且月家/本地口径都点明来源", () => {
    const month = resolveQimenRoute(baseParams({ paiPanType: 1 }));
    expect(describeQimenRoute(month, "chaibu")).toContain("月家盘由本地引擎计算");
    const local = resolveQimenRoute(baseParams({ paiPanType: 3, qijuMethod: "shuzi" }));
    expect(describeQimenRoute(local, "shuzi")).toContain("未替换口径");
    const core = resolveQimenRoute(baseParams({ paiPanType: 5 }));
    expect(describeQimenRoute(core, "chaibu")).toContain("核心（overall模式）");
  });
});

