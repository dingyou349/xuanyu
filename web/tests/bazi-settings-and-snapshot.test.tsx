import React, { useState } from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { chooseSelectOption } from "./helpers/select";
import { BaZiSettingsSidebar, DEFAULT_BAZI_OPT } from "../src/renderers/bazi/BaZiSettingsSidebar";
import { restoreBaZiChartOptions } from "../src/renderers/bazi/settings/baziChartRestore";
import { computeBazi } from "../src/platform/offline/offlineBazi";
import * as zeri from "../src/platform/zeri/baziShenShaLocal.js";
import { buildBaziSnapshotText } from "../src/ai/original/eastern/baziSnapshot";
import { extractChartTechniqueContext } from "../src/aiTechniqueContext";
import { baziGenderLabel, baziOriginalContextLines, baziOriginalLuckLines } from "../src/renderers/bazi/baziOriginalContext";
import { BaZiAppInfoPanel } from "../src/renderers/bazi/BaZiAppInfoPanel";
import { getBaZiLuckList } from "../src/renderers/bazi/BaZiLuckFlowPanel";
import { alignBaziChartIfRaw, alignJavaBaziAges, isJavaRawBaziAges } from "../src/platform/bazi/baziAgeAlign";
import { enrichBaziChart } from "../src/platform/bazi/baziChartEnrich";

describe("八字设置的时间与地点控件", () => {
  const chartData = {
    params: { date: "1990-01-01", time: "12:00:00", cityName: "测试城市", latitude: 30, longitude: 120, zone: "+08:00" },
  };

  it.each([true, false])("分层后计算口径仍触发排盘，显示选项只更新偏好（手机=%s）", (isDrawerMode) => {
    const recalculate = vi.fn();
    function Harness() {
      const [options, setOptions] = useState(DEFAULT_BAZI_OPT);
      return (
        <BaZiSettingsSidebar
          chartData={chartData}
          baziOpt={options}
          onUpdateBaziOpt={setOptions}
          onRecalculate={recalculate}
          isDrawerMode={isDrawerMode}
        />
      );
    }
    render(<Harness />);
    const tabs = within(screen.getByRole("tablist", { name: "八字参数分类" }));
    expect(tabs.getByRole("tab", { name: "起盘" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("button", { name: "出生日期与时间" })).toBeVisible();
    expect(screen.queryByRole("combobox", { name: "藏干版本" })).toBeNull();
    fireEvent.click(tabs.getByRole("tab", { name: "口径" }));
    chooseSelectOption("藏干版本", "分野加权");
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ options: expect.objectContaining({ cangVersion: "fenye" }) }));
    fireEvent.click(tabs.getByRole("tab", { name: "显示" }));
    const shenShaSwitch = screen.getByRole("switch", { name: "神煞" });
    expect(shenShaSwitch).toHaveAttribute("aria-checked", "true");
    fireEvent.click(shenShaSwitch);
    expect(recalculate).toHaveBeenCalledOnce();
    expect(screen.queryByRole("combobox", { name: "神煞查法" })).toBeNull();
    fireEvent.click(tabs.getByRole("tab", { name: "口径" }));
    expect(screen.getByRole("combobox", { name: "藏干版本" })).toHaveTextContent("分野加权");
    fireEvent.click(tabs.getByRole("tab", { name: "显示" }));
    expect(screen.getByRole("switch", { name: "神煞" })).toHaveAttribute("aria-checked", "false");
  });

  it("提供明确名称并保持步长、时间和坐标操作", () => {
    const recalculate = vi.fn();
    render(<BaZiSettingsSidebar chartData={chartData} baziOpt={DEFAULT_BAZI_OPT} onUpdateBaziOpt={vi.fn()} onRecalculate={recalculate} isDrawerMode />);
    const clock = screen.getByRole("button", { name: "出生日期与时间" });
    expect(clock).toHaveTextContent("1990-01-01 12:00:00");
    chooseSelectOption("时间步长", "一小时");
    fireEvent.click(screen.getByRole("button", { name: "前进一个时间步长" }));
    expect(clock).toHaveTextContent("1990-01-01 13:00:00");
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ date: "1990-01-01", time: "13:00:00" }));
    fireEvent.click(screen.getByRole("button", { name: "后退一个时间步长" }));
    expect(clock).toHaveTextContent("1990-01-01 12:00:00");

    recalculate.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "选择地点" }));
    const picker = within(screen.getByRole("dialog", { name: "经纬度查找" }));
    expect(picker.getByLabelText("手输经度")).toHaveValue("120");
    fireEvent.click(picker.getByRole("option", { name: /^东京/ }));
    expect(recalculate).not.toHaveBeenCalled();
    fireEvent.click(picker.getByRole("button", { name: "确定" }));
    expect(recalculate).toHaveBeenCalledOnce();
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({
      longitude: 139.6503, latitude: 35.6762, zone: "+09:00", date: "1990-01-01", time: "12:00:00",
    }));
    expect(screen.queryByRole("dialog", { name: "经纬度查找" })).toBeNull();
  });

  it("弹层分项先改草稿，确认时提交时区和钟面", () => {
    const recalculate = vi.fn();
    render(<BaZiSettingsSidebar chartData={chartData} baziOpt={DEFAULT_BAZI_OPT} onUpdateBaziOpt={vi.fn()} onRecalculate={recalculate} isDrawerMode />);
    fireEvent.click(screen.getByRole("button", { name: "出生日期与时间" }));
    const editor = within(screen.getByRole("dialog", { name: "出生时间编辑器" }));
    chooseSelectOption("月份", "7月");
    chooseSelectOption("时区", "-05:00");
    expect(recalculate).not.toHaveBeenCalled();
    fireEvent.click(editor.getByRole("button", { name: "确定" }));
    expect(recalculate).toHaveBeenCalledOnce();
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ date: "1990-07-01", time: "12:00:00", zone: "-05:00" }));
  });
});

describe("星阙 3.13.1 八字神煞口径", () => {
  const p = (g: string, z: string) => ({ stem: { cell: g }, branch: { cell: z } });
  const four = (mz: string, yg = "甲", yz = "子", dg = "戊", dz = "午", tg = "壬", tz = "丑") => ({
    year: p(yg, yz), month: p("丙", mz), day: p(dg, dz), time: p(tg, tz),
  });

  it.each([zeri])("天德十二月同时查柱干或柱支；卯月月德为甲", (engine) => {
    const tiande: Record<string, string> = { 寅: "丁", 卯: "申", 辰: "壬", 巳: "辛", 午: "亥", 未: "甲", 申: "癸", 酉: "寅", 戌: "丙", 亥: "乙", 子: "巳", 丑: "庚" };
    for (const [month, hit] of Object.entries(tiande)) {
      const onStem = "甲乙丙丁戊己庚辛壬癸".includes(hit);
      const g = onStem ? hit : "甲", z = onStem ? "子" : hit;
      const chart = four(month, "甲", "子", g, z);
      expect(engine.calcFourPillarShenSha(chart, "年").day, month).toContain("天德贵人");
      expect(engine.calcFlowShenSha(chart, g, z), month).toContain("天德贵人");
      expect(engine.calcPillarShenSha({ monthZhi: month }, { gan: g, zhi: z }, "年"), month).toContain("天德贵人");
    }
    const chart = four("卯", "丙", "子", "甲", "午");
    expect(engine.calcFourPillarShenSha(chart, "年").day).toContain("月德贵人");
    expect(engine.calcFlowShenSha(chart, "甲", "午")).toContain("月德贵人");
  });

  it.each([zeri])("年柱以日支查破碎", (engine) => {
    const chart = four("辰", "丁", "巳", "甲", "子");
    expect(engine.calcFourPillarShenSha(chart, "日").year).toContain("破碎");
    expect(engine.calcFourPillarShenSha(chart, "年").year).not.toContain("破碎");
  });

  it.each([zeri])("寅月天医两家互斥，本命、流运和单柱一致", (engine) => {
    const base = { yearGan: "甲", yearZhi: "子", monthZhi: "寅", dayGan: "戊", dayZhi: "午" };
    for (const [school, expected] of [["xieji", "戌"], ["ziping", "丑"]]) {
      for (const branch of ["戌", "丑", "辰"]) {
        const opts = { tianyiSchool: school };
        const chart = four("寅", "甲", "子", "戊", "午", "壬", branch);
        const has = branch === expected;
        expect(engine.calcFourPillarShenSha(chart, "年", opts).time.includes("天医")).toBe(has);
        expect(engine.calcFlowShenSha(chart, "壬", branch, opts).includes("天医")).toBe(has);
        expect(engine.calcPillarShenSha(base, { gan: "壬", zhi: branch }, "年", opts).includes("天医")).toBe(has);
        expect(engine.calcFlowShenSha(chart, "壬", branch, opts).includes("地医")).toBe(school === "xieji" && branch === "辰");
      }
    }
  });

  it("选择天医口径触发计算，并随命盘恢复", () => {
    const recalc = vi.fn();
    render(<BaZiSettingsSidebar chartData={{ params: { date: "2000-04-15", time: "12:00:00", zone: "+08:00" } }} baziOpt={DEFAULT_BAZI_OPT} onUpdateBaziOpt={() => {}} onRecalculate={recalc} />);
    fireEvent.click(screen.getByRole("tab", { name: "口径" }));
    chooseSelectOption("天医口径", /子平/);
    expect(recalc.mock.lastCall?.[0]).toMatchObject({ tianyiSchool: "ziping", options: { tianyiSchool: "ziping" } });
    expect(restoreBaZiChartOptions(recalc.mock.lastCall?.[0], DEFAULT_BAZI_OPT).tianyiSchool).toBe("ziping");
  });

  it("快照说明实际天医口径", () => {
    const text = buildBaziSnapshotText({ tianyiSchool: "ziping" } as any, { bazi: { fourColumns: four("寅") } } as any);
    expect(text).toContain("天医口径：子平");
  });

  it("离线排盘使用嵌套天医选项，并记录实际计算口径", () => {
    const base = { date: "2026-02-08", time: "10:00:00", zone: "+08:00", timeAlg: 1 };
    const result = computeBazi({ ...base, tianyiSchool: "xieji", options: { tianyiSchool: "ziping" } }).bazi.fourColumns;
    expect(result.tianyiSchool).toBe("ziping");
    expect(restoreBaZiChartOptions({ tianyiSchool: "xieji", options: { tianyiSchool: "ziping" } }, DEFAULT_BAZI_OPT).tianyiSchool).toBe("ziping");
    expect(result.day.neutralGods).toContain("天医");
  });

  it("快照优先使用已计算结果的天医口径，并兼容档案嵌套选项", () => {
    const computed = { ...four("寅"), tianyiSchool: "ziping" };
    expect(buildBaziSnapshotText({ tianyiSchool: "xieji" } as any, { bazi: { fourColumns: computed } } as any)).toContain("天医口径：子平");
    expect(buildBaziSnapshotText({ options: { tianyiSchool: "ziping" } } as any, { bazi: { fourColumns: four("寅") } } as any)).toContain("天医口径：子平");
  });
});

describe("bazi-source-ai-snapshot-restore", () => {
  const frozen = JSON.parse(readFileSync(resolve(process.cwd(), "src-tauri/test-data/bazi-ui-oracle.json"), "utf8"));
  function decode(i: number, m = new Map<number, any>()): any {
    if (m.has(i)) return m.get(i);
    const n = frozen.nodes[i];
    if ("atom" in n) return n.atom;
    const v: any = n.array ? [] : {};
    m.set(i, v);
    if (n.array) n.array.forEach((j: number) => v.push(decode(j, m)));
    else n.object.forEach(([key, j]: [string, number]) => (v[key] = decode(j, m)));
    return v;
  }
  function caseChart(id: string) {
    const c = frozen.cases.find((item: any) => item.id === id);
    if (!c || typeof c.expectedRef !== "number") throw Error("Missing original Windows case " + id);
    return { kind: "bazi", name: "原典八字", params: c.params, result: decode(c.expectedRef) };
  }
  const male = caseChart("baseline"), female = caseChart("option-0-0-0-0-0-shufa");

  describe("八字源盘AI上下文：不把已有原盘标成待推算", () => {
    it("男命原版四柱、胎命身宫、分野、五行、格局用神逐项来自 source pan", () => {
      const ctx = extractChartTechniqueContext(male, ["bazi", "dayun"]);
      const b = male.result.bazi;
      expect(ctx.techniquesUsed).toEqual(["八字四柱与十神", "大运交运与流年"]);
      for (const key of ["year", "month", "day", "time", "tai", "ming", "shen"]) expect(ctx.fullText).toContain(b.fourColumns[key].ganzi);
      expect(ctx.fullText).toContain(b.fenYe.ruler.gan + "（");
      expect(ctx.fullText).toContain(b.gejuYongShen.geju.name);
      expect(ctx.fullText).toContain(b.wuxingStat.dayMaster.verdict);
      expect(ctx.fullText).toContain(b.direction[0].mainDirect.ganzi);
      expect(ctx.fullText).toContain(b.directInfo);
      expect(ctx.fullText).toContain(b.directTime);
      expect(ctx.fullText).not.toContain("待推算");
      expect(ctx.fullText).not.toContain("按万年历农历精确推衍");
    });

    it("坤造数字0和原版大写Female，展示、AI基础生辰和原生正文均为女", () => {
      const ctx = extractChartTechniqueContext(female, ["bazi", "dayun"]);
      expect(female.result.bazi.gender).toBe("Female");
      expect(ctx.fullText).toContain("女命 (坤造)");
      expect(ctx.fullText).toContain("· 命造：坤造");
      expect(ctx.fullText).not.toContain("男命 (乾造)");
      render(<BaZiAppInfoPanel baziResult={female.result.bazi} />);
      expect(screen.getByText(/坤造/)).toBeTruthy();
    });

    it("原版男女、旧字符串与未知值规范化，不臆造未知性别", () => {
      for (const x of [0, "0", "Female", "female", "坤造", "女"]) expect(baziGenderLabel(x)).toBe("坤造");
      for (const x of [1, "1", "Male", "male", "乾造", "男"]) expect(baziGenderLabel(x)).toBe("乾造");
      for (const x of [-1, null, undefined, "未定"]) expect(baziGenderLabel(x)).toBe("未知");
    });

    it("正式结论以真实原版数据为来源，顶层遗留格式仍可提取", () => {
      expect(baziOriginalContextLines(male.result).length).toBeGreaterThan(12);
      expect(baziOriginalLuckLines(male.result).length).toBeGreaterThan(6);
      const legacy = { kind: "bazi", name: "旧八字", params: { gender: "female" }, result: { fourColumns: male.result.bazi.fourColumns, direction: male.result.bazi.direction } };
      const ctx = extractChartTechniqueContext(legacy, ["bazi", "dayun"]);
      expect(ctx.fullText).toContain(male.result.bazi.fourColumns.day.ganzi);
      expect(ctx.fullText).toContain("女命 (坤造)");
    });

    it("未有原生排盘时AI不得编造大运顺逆和起运年龄", () => {
      const ctx = extractChartTechniqueContext({ kind: "bazi", name: "待计算", params: { gender: 0 }, result: { bazi: {} } }, ["dayun"]);
      expect(ctx.fullText).toContain("未提供经原版历法计算的大运");
      expect(ctx.fullText).not.toContain("判定起运岁数与顺逆行大运");
    });
  });

  describe("异常原典小运/大运不能生成伪甲子、伪年龄或无来源童限", () => {
    it("小运缺实际历年柱或大运缺起运年时不产生假十年干支", () => {
      const invalid = {
        nongli: { year: 1990, clockTime: "1990-05-18 23:30:00" },
        fourColumns: male.result.bazi.fourColumns,
        direction: [{ mainDirect: {}, startYear: null, age: null }],
        smallDirection: [{ year: 1990, direct: { ganzi: "甲子" } }],
      };
      expect(getBaZiLuckList(invalid)).toEqual([]);
    });

    it("完整未修改的Windows原版大运与童限仍可完整正常显示", () => {
      const list = getBaZiLuckList(male.result.bazi);
      expect(list.length).toBeGreaterThan(1);
      const dirs = list.filter((x: any) => x.type !== "small");
      expect(dirs[0].ganzi).toBe(male.result.bazi.direction[0].mainDirect.ganzi);
      expect(dirs[0].startYear).toBe(male.result.bazi.direction[0].startYear);
      expect(list[0].subYears.some((x: any) => x.ganzi === male.result.bazi.smallDirection[0].direct.ganzi)).toBe(true);
    });
  });

  describe("八字已存档原典算法参数优先于其他盘的全局设置", () => {
    it("实际源 options覆盖全局过期的计算口径，保持显示偏好", () => {
      const pref = { ...DEFAULT_BAZI_OPT, gender: 1, timeAlg: 0, cangVersion: "common" as const, school: "nayin" as const, showShenSha: false, showXiaoyun: false };
      const result = restoreBaZiChartOptions(female.params, pref);
      expect(result.gender).toBe(0);
      expect(result.timeAlg).toBe(0);
      expect(result.minggongMethod).toBe("shufa");
      expect(result.school).toBe("nayin");
      expect(result.showShenSha).toBe(false);
      expect(result.showXiaoyun).toBe(false);
    });

    it("旧档男女字符串、子时双标志和根级与嵌套选项优先级", () => {
      const result = restoreBaZiChartOptions(
        {
          gender: "female", timeAlg: 3, after23NewDay: 0, lateZiHourUseNextDay: 1,
          options: { gender: 1, timeAlg: 1, cangVersion: "fenye", godKeyPos: "年日", minggongMethod: "shufa", dayunPrecision: "integer", unknownOption: "noise" },
        },
        DEFAULT_BAZI_OPT,
      );
      expect(result).toMatchObject({ gender: 0, timeAlg: 3, ziHourMode: "yezi", cangVersion: "fenye", godKeyPos: "年日", minggongMethod: "shufa", dayunPrecision: "integer" });
      expect((result as any).unknownOption).toBeUndefined();
    });

    it("畸形档案不污染本地合法设置；若不存在原典字段，保持默认", () => {
      const pref = { ...DEFAULT_BAZI_OPT, gender: 0, timeAlg: 3, ziHourMode: "zizheng" as const, showRelations: false };
      const result = restoreBaZiChartOptions({ gender: "other", timeAlg: 999, cangVersion: "fake", options: { phaseType: 99 } }, pref);
      expect(result).toMatchObject(pref);
      expect(restoreBaZiChartOptions(undefined, pref)).toEqual(pref);
    });
  });
});

describe("alignJavaBaziAges（原版取数入口岁数对齐）", () => {
  const javaShape = () => ({
    bazi: {
      nongli: { clockTime: "1990-01-01 12:00:00" },
      fourColumns: { day: { stem: { cell: "丙" }, branch: { cell: "寅" } } },
      direction: [{
        age: 8, startYear: 1998, mainDirect: { ganzi: "乙亥", stem: { cell: "乙" }, branch: { cell: "亥" } },
        subDirect: Array.from({ length: 10 }, (_, i) => ({
          year: 1998 + i, ganzi: `${"甲乙丙丁戊己庚辛壬癸"[i]}${"亥子丑寅卯辰巳午未申"[i]}`,
          stem: { cell: "甲乙丙丁戊己庚辛壬癸"[i] }, branch: { cell: "亥子丑寅卯辰巳午未申"[i] },
        })),
      }],
      smallDirection: Array.from({ length: 8 }, (_, i) => ({ year: 1990 + i, age: i, direct: { ganzi: "癸巳" }, yearGanzi: { ganzi: "己巳" } })),
    },
  });

  it("大运岁 = 起运年 − 出生年 + 1；小运岁 = Java 值 + 1", () => {
    const result = javaShape();
    alignJavaBaziAges(result);
    expect(result.bazi.direction.map((d) => d.age)).toEqual([9]);
    expect(result.bazi.smallDirection.map((d) => d.age)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("起运缺 startYear 时退回 age + 1；对齐后流盘 1-8 岁、首运 9 岁", () => {
    const result = javaShape();
    alignJavaBaziAges(result);
    const items = getBaZiLuckList(result.bazi, true);
    expect(items[0].type).toBe("small");
    expect(items[0].sub).toBe("1-8岁");
    expect(items[0].subYears).toHaveLength(8);
    expect(items[0].top).toBe("1990");
    expect(items[1].sub).toBe("9岁");
    expect(items[1].startYear).toBe(1998);
  });

  it("周岁档只改展示值，不改变虚岁数据", () => {
    const result = javaShape();
    alignJavaBaziAges(result);
    const items = getBaZiLuckList(result.bazi, true, "real");
    expect(items[0].sub).toBe("0-7岁");
    expect(items[1].sub).toBe("8岁");
    expect(result.bazi.direction[0].age).toBe(9);
  });

  it("enrichBaziChart 先对齐岁数再补齐派生段，并保留原始 chart 外壳", () => {
    const chart = { kind: "bazi", name: "t", result: javaShape(), params: {} };
    const out = enrichBaziChart(chart, { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male" });
    expect(out.kind).toBe("bazi");
    expect(out.result.bazi.direction[0].age).toBe(9);
    expect(out.result.bazi.smallDirection[0].age).toBe(1);
    expect((out.result.bazi as { localDerived?: unknown }).localDerived).toBeTruthy();
  });

  it("原版工作台八字已包含虚岁与判读，直接消费完整结果", () => {
    const chart = { result: { local: true, bazi: { directTime: "1996-08-07 15:19:38", smallDirection: [{ age: 1 }] } } };
    expect(enrichBaziChart(chart, {})).toBe(chart);
    expect(chart.result.bazi.smallDirection[0].age).toBe(1);
  });

  it("旧档案还原：仅对 Java 0 基岁数对齐，已对齐/异常岁数不重复改", () => {
    const rawChart = { kind: "bazi", result: { bazi: javaShape().bazi } };
    expect(isJavaRawBaziAges(rawChart.result)).toBe(true);
    const restored = alignBaziChartIfRaw(rawChart);
    expect(restored.result.bazi.direction[0].age).toBe(9);
    expect(restored.result.bazi.smallDirection[0].age).toBe(1);
    expect(isJavaRawBaziAges(restored.result)).toBe(false);
    expect(alignBaziChartIfRaw(restored)).toBe(restored);

    const odd = { result: { bazi: { nongli: { clockTime: "1990-09-02 12:00:00" }, direction: [{ age: 7, startYear: 2010, mainDirect: { ganzi: "壬戌" } }] } } };
    expect(isJavaRawBaziAges(odd.result)).toBe(false);
    expect(alignBaziChartIfRaw(odd)).toBe(odd);
  });
});
