import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { readShuSuanPageSettings, writeShuSuanPageSettings } from "../src/renderers/shusuan/shusuanPageSettings";
import { chooseSelectOption } from "./helpers/select";
import { sanitizeCalculateBody } from "../src/platform/calculateContractParams";
import { calculateChartNative } from "../src/platform/tauriBridge";
import { useTechniqueCalculation } from "../src/hooks/useTechniqueCalculation";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/module-form/completeModuleDirectory";
import { deriveShuSuanLocalCalendar, isCompletePillarSet, isShuSuanGanzhi } from "../src/renderers/shusuan/shusuanLocalCalendar";

const state = vi.hoisted(() => ({ invoke: vi.fn(), mockTiebanPanel: false }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: state.invoke }));
vi.mock("../src/renderers/shusuan/TiebanFrameworkPanel", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/renderers/shusuan/TiebanFrameworkPanel")>();
  return {
    ...actual,
    TiebanFrameworkPanel: (props: any) =>
      state.mockTiebanPanel ? (
        <output aria-label="铁板实际出生年">{String(props.opts.birthYear)}</output>
      ) : (
        <actual.TiebanFrameworkPanel {...props} />
      ),
  };
});

import { ShuSuanBoard } from "../src/renderers/shusuan/ShuSuanBoard";

describe("数算与太乙工作台选项", () => {
  const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male", cityName: "测试地点" };

  beforeEach(() => {
    state.mockTiebanPanel = false;
    state.invoke.mockReset();
  });
  afterEach(() => {
    delete (window as any).__TAURI_INTERNALS__;
    delete (window as any).__TAURI__;
    vi.clearAllMocks();
    localStorage.removeItem("xuanyu.shusuan.settings.v1");
  });

  it("邵子修改刻数与钥匙后提交真实契约字段，显示返回的钥匙", () => {
    const recalculate = vi.fn();
    const chart: any = {
      kind: "shaozi",
      params: { ...params, options: { ke: "三刻", useKey: true } },
      result: { ke: "三刻", useKey: true, basic: { year_gz: "己巳", gua_name: "卦" }, shaozi: { tiaowenId: "2771" }, full: { input: { ke: "午三" }, key: { 名稱: "震 泰爻", 時辰資訊: "参考信息" } }, snapshot: "刻数：三刻" },
    };
    render(<ShuSuanBoard chart={chart} onRecalculate={recalculate} />);
    expect(screen.getByLabelText("邵子神数盘面")).toHaveTextContent("震 泰爻");
    chooseSelectOption("刻数", "七刻");
    chooseSelectOption("64钥匙细调", "关闭");
    const patch = recalculate.mock.calls.at(-1)![0];
    expect(patch.options).toMatchObject({ ke: "七刻", useKey: false });
    const body: any = sanitizeCalculateBody({ kind: "shaozi", name: "test", params: { ...params, ...patch } });
    expect(body.params.options).toEqual({ ke: "七刻", useKey: false, shaoziSex: "male" });
  });

  it("工作台重算替换旧查询选项，并更新当前结果而不另开盘页", async () => {
    (window as any).__TAURI_INTERNALS__ = {};
    const chart = { kind: "beiji", name: "测试", params: { ...params, options: { beijiKeMode: "manual", beijiKe: 4, beijiLookupCode: "1111", beijiKeyword: "姻缘" } }, result: {}, coreVersion: "test" } as any;
    state.invoke.mockImplementation(async (_command: string, body: any) => ({ ...chart, ...body }));
    const openResult = vi.fn();
    const { result } = renderHook(() => useTechniqueCalculation({
      modules: COMPLETE_MODULE_DIRECTORY, chart, activeProfile: { ...params, name: "测试" } as any,
      setKind: vi.fn(), setMobileView: vi.fn(), setShowTimeEdit: vi.fn(), setCoordinatesCollapsed: vi.fn(), setWorkspaceWide: vi.fn(), setNotice: vi.fn(), openResult,
    }));
    act(() => result.current.triggerTechnique("beiji", { options: { beijiKeMode: "auto", beijiKe: 4 } }, undefined, { force: true, updateShuSuan: true }));
    await waitFor(() => expect(openResult).toHaveBeenCalledTimes(1));
    const normalized = state.invoke.mock.calls[0]![1].params.options;
    expect(normalized).toMatchObject({ beijiKeMode: "auto", beijiKe: 4 });
    expect(normalized).not.toHaveProperty("beijiLookupCode");
    expect(normalized).not.toHaveProperty("beijiKeyword");
    expect(openResult.mock.calls[0]![2]).toBe(chart);

    act(() => result.current.triggerTechnique("beiji", { options: { beijiKe: 5 } }, undefined, { force: true }));
    await waitFor(() => expect(openResult).toHaveBeenCalledTimes(2));
    expect(state.invoke.mock.calls[1]![1].params.options).toMatchObject({ beijiKe: 5, beijiLookupCode: "1111", beijiKeyword: "姻缘" });
  });

  it("鬼谷手动取干提交两头钳参数，自动模式保留明确的关闭状态", () => {
    const recalculate = vi.fn();
    const chart: any = { kind: "fendjing", params, result: { fendjing: { twoGanKey: "己甲", yearStem: "己", hourStem: "甲", stemOverride: false } } };
    render(<ShuSuanBoard chart={chart} onRecalculate={recalculate} />);
    chooseSelectOption("两头钳", "手动指定");
    chooseSelectOption("年干", "甲");
    chooseSelectOption("时干", "乙");
    fireEvent.click(within(screen.getByRole("complementary", { name: "数算设置" })).getByRole("button", { name: "起盘" }));
    let patch = recalculate.mock.calls.at(-1)![0];
    let body: any = sanitizeCalculateBody({ kind: "fendjing", name: "test", params: { ...params, ...patch } });
    expect(body.params.options).toEqual({ stemOverride: true, yearStem: "甲", hourStem: "乙", fendjingSex: "male" });
    chooseSelectOption("两头钳", "自动换算");
    fireEvent.click(within(screen.getByRole("complementary", { name: "数算设置" })).getByRole("button", { name: "起盘" }));
    patch = recalculate.mock.calls.at(-1)![0];
    body = sanitizeCalculateBody({ kind: "fendjing", name: "test", params: { ...params, ...patch } }) as any;
    expect(body.params.options.stemOverride).toBe(false);
  });

  it("太乙网页请求保留工作台字段且不发送界面性别键", () => {
    const body: any = sanitizeCalculateBody({
      kind: "taiyi",
      name: "test",
      params: { ...params, options: { style: 3, tn: 0, sex: 0, timeBasis: "trueSolar", after23NewDay: false, lateZiHourUseNextDay: false, gameTheory: true, includeDisplayMetadata: true, unrelated: 1 } },
    });
    expect(body.params.options).toEqual({ style: 3, tn: 0, timeBasis: "trueSolar", after23NewDay: false, lateZiHourUseNextDay: false, gameTheory: true, includeDisplayMetadata: true });
  });

  it.each(["taiyi", "shaozi", "fendjing"])("%s 原生端使用同一契约并保留地点", async (kind) => {
    (window as any).__TAURI_INTERNALS__ = {};
    state.invoke.mockImplementation(async (_command: string, body: any) => ({ ...body, result: { real: true } }));
    const options = kind === "taiyi" ? { style: 3, tn: 0, gameTheory: true, includeDisplayMetadata: true }
      : kind === "shaozi" ? { ke: "七刻", useKey: false } : { stemOverride: true, yearStem: "甲", hourStem: "乙" };
    const mappedOptions = kind === "taiyi" ? options : { ...options, [`${kind}Sex`]: params.gender };
    const result: any = await calculateChartNative({ kind, name: "test", params: { ...params, options } });
    expect(state.invoke).toHaveBeenCalledWith("calculate_contract_chart", expect.objectContaining({ kind, params: expect.objectContaining({ options: mappedOptions }) }));
    expect(state.invoke.mock.calls[0][1].params).not.toHaveProperty("cityName");
    expect(result.params.cityName).toBe("测试地点");
    expect(result.params.options).toEqual(mappedOptions);
  });

  it("主邵子/铁板保留四柱覆写和完整六亲选项，旧数算别名使用主邵子契约", () => {
    const shaozi = sanitizeCalculateBody({ kind: "shaozi", params: { options: { yearGz: "甲子", monthGz: "丙寅" } } }) as any;
    expect(shaozi.params.options).toMatchObject({ yearGz: "甲子", monthGz: "丙寅" });
    const tieban = sanitizeCalculateBody({ kind: "tieban", params: { options: { fatherBirthYear: 1960, siblingsInfo: "兄弟二人", childrenInfo: "一子一女", startAge: 0 } } }) as any;
    expect(tieban.params.options).toMatchObject({ fatherBirthYear: 1960, siblingsInfo: "兄弟二人", childrenInfo: "一子一女", startAge: 0 });
    expect((sanitizeCalculateBody({ kind: "shusuan", params: { options: { ke: "二刻" } } }) as any).kind).toBe("shaozi");
  });

  it("数算偏好拒绝未登记值和逐盘输入，存储不可写时仍可继续操作", () => {
    localStorage.setItem("xuanyu.shusuan.settings.v1", JSON.stringify({ version: 1, values: { zhengchuanSchool: "未知", tiebanDayunSteps: 99, useKey: "0", nanjiLunarYear: 1989, yearGz: "甲子" } }));
    expect(readShuSuanPageSettings()).toEqual({});
    expect(writeShuSuanPageSettings({ zhengchuanSchool: "xinyi", heluoHuangdiOffset: "0", fatherBirthYear: 1960 })).toBe(true);
    expect(readShuSuanPageSettings()).toEqual({ zhengchuanSchool: "xinyi", heluoHuangdiOffset: "0" });
    const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("quota"); });
    expect(writeShuSuanPageSettings({ zhengchuanSchool: "tieban" })).toBe(false);
    write.mockRestore();
    localStorage.removeItem("xuanyu.shusuan.settings.v1");
  });
});

describe("数算本地历法推导（只读复用 offlineBazi 金标）", () => {
  it("从 chart.params date/time/zone 推出真实四柱与农历", () => {
    const out = deriveShuSuanLocalCalendar({ date: "2003-11-28", time: "16:30:25", zone: "+08:00" });
    expect(out.complete).toBe(true);
    expect(out.error).toBe("");
    expect(out.pillars).toEqual({ year: "癸未", month: "癸亥", day: "乙巳", hour: "甲申" });
    expect(out.lunar).toMatchObject({ month: 11, day: 5, leap: false });
  });

  it("缺日期或时刻时 fail-closed，不返回示例四柱", () => {
    for (const input of [{}, { date: "2003-11-28" }, { time: "16:30:25" }, { date: "", time: "16:30:25" }]) {
      const out = deriveShuSuanLocalCalendar(input);
      expect(out.complete).toBe(false);
      expect(out.pillars).toEqual({ year: "", month: "", day: "", hour: "" });
      expect(out.lunar).toBeNull();
      expect(out.error).toContain("缺少出生日期或时刻");
    }
  });

  it("非法日期不抛异常，返回空四柱与原因", () => {
    const out = deriveShuSuanLocalCalendar({ date: "not-a-date", time: "08:00:00" });
    expect(out.complete).toBe(false);
    expect(out.pillars).toEqual({ year: "", month: "", day: "", hour: "" });
    expect(out.error).not.toBe("");
  });

  it("干支校验与原版 normalizeGanzhiInput 同口径（两位、非空、合法）", () => {
    expect(isShuSuanGanzhi("甲子")).toBe(true);
    expect(isShuSuanGanzhi("癸亥")).toBe(true);
    for (const bad of ["", "甲", "甲子丑", "子甲", "甲子 ", "XX"]) expect(isShuSuanGanzhi(bad)).toBe(false);
  });

  it("四柱齐才算完整；任一柱缺失/非法即不完整", () => {
    expect(isCompletePillarSet({ year: "甲子", month: "乙丑", day: "丙寅", hour: "丁卯" })).toBe(true);
    expect(isCompletePillarSet({ year: "甲子", month: "乙丑", day: "丙寅", hour: "" })).toBe(false);
    expect(isCompletePillarSet({ year: "XX", month: "乙丑", day: "丙寅", hour: "丁卯" })).toBe(false);
    expect(isCompletePillarSet(null)).toBe(false);
  });
});

describe("v3.12 shusuan civil birth year", () => {
  beforeEach(() => { state.mockTiebanPanel = true; });
  it.each([["-0044-03-15", -44], ["-44/03/15", -44], ["1/01/01", 1], ["0001-01-01", 1], ["2003-11-28", 2003]])("passes the full year from %s to the actual panel", (date, year) => {
    render(<ShuSuanBoard chart={{ kind: "tieban", params: { date, time: "12:00:00", zone: "+08:00", gender: "male" }, result: {} } as any} />);
    expect(screen.getByLabelText("铁板实际出生年")).toHaveTextContent(String(year));
  });
});
