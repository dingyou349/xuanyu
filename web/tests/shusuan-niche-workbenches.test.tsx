import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { TechniqueQuickFunctionsProvider } from "../src/components/workbench/TechniqueQuickFunctions";
import { chooseSelectOption } from "./helpers/select";
import { ShuSuanBoard } from "../src/renderers/shusuan/ShuSuanBoard";
import { BeijiWorkbench } from "../src/renderers/shusuan/BeijiWorkbench";
import { ChunziWorkbench } from "../src/renderers/shusuan/ChunziWorkbench";
import { NanjiWorkbench } from "../src/renderers/shusuan/NanjiWorkbench";
import { sanitizeCalculateBody } from "../src/platform/calculateContractParams";
import { __resetTechniqueSnapshots, loadTechniqueSnapshot, techniqueSnapshotAvailability } from "../src/ai/techniqueSnapshots";

const femaleParams = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "female" };
const changeInput = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const clickStart = () => fireEvent.click(within(screen.getByRole("complementary", { name: "数算设置" })).getByRole("button", { name: "起盘" }));
const clickQuick = (group: string, name: string) => fireEvent.click(within(screen.getByRole("group", { name: group })).getByRole("button", { name }));

afterEach(() => { cleanup(); __resetTechniqueSnapshots(); localStorage.removeItem("xuanyu.shusuan.settings.v1"); });

describe("北极神数工作台", () => {
  const result = {
    dateStr: "1990-01-01", timeStr: "12:00:00", snapshot: "北极神数快照",
    beiji: {
      yearStem: "己", yearBranch: "巳", yearShengxiao: "蛇", hourBranch: "午", keValue: 1,
      keLabel: "初一刻", keModeLabel: "手动指定", autoKeValue: 5, autoKeLabel: "正一刻", verseCount: 2281,
      queries: [{ type: "parents", label: "父母属相寿亡", code: "1111", palaceName: "干", verse: "本盘条文" }],
      dayun: [{ index: 1, stemBranch: "庚午", direction: "顺", startAge: 1, endAge: 10, code: "1212" }],
      search: { lookup: { code: "1111", verse: "检索条文" } },
    },
    sections: [
      { title: "起盘", rows: [{ label: "刻", value: "1（初一刻）" }] }, { title: "年时", rows: [{ label: "年干", value: "己" }] },
      { title: "条文索引", rows: [{ label: "查询数", value: "1" }] }, { title: "家亲", rows: [{ label: "父母属相寿亡断语", value: "本盘条文" }] },
      { title: "条文检索", rows: [{ label: "代码 1111", value: "检索条文" }] }, { title: "完整条文", rows: [{ label: "父母属相寿亡断语", value: "本盘条文" }] },
    ],
  };

  it("条文码只保留四位数字，并提示单字关键词不能检索", () => {
    render(<ShuSuanBoard chart={{ kind: "beiji", params: femaleParams, result }} />);
    const code = screen.getByLabelText("条文码");
    fireEvent.change(code, { target: { value: "1a2345" } });
    expect(code).toHaveValue("1234");
    expect(code).toHaveAttribute("maxLength", "4");
    changeInput("关键词", "鼠");
    expect(screen.getByText(/须 ≥2 字/)).toBeInTheDocument();
    changeInput(/关键词/, "属鼠");
    expect(screen.queryByText(/须 ≥2 字/)).not.toBeInTheDocument();
  });

  it("仅显示返回的栏目，年时页包含起盘和条文索引", () => {
    render(<BeijiWorkbench chart={{ kind: "beiji", result }} activeTab="yearHour" setActiveTab={() => {}} />);
    const info = screen.getByLabelText("数算信息");
    expect(info).toHaveTextContent("1（初一刻）");
    expect(info).toHaveTextContent("查询数");
    expect(within(info).queryByRole("tab", { name: "财官" })).not.toBeInTheDocument();
    expect(within(info).queryByRole("tab", { name: "大运" })).not.toBeInTheDocument();
  });

  it("发送并恢复检索选项，切到自动后保留手动刻供再次切换", () => {
    const onRecalculate = vi.fn();
    const { rerender } = render(<ShuSuanBoard chart={{ kind: "beiji", params: femaleParams, result }} onRecalculate={onRecalculate} />);
    chooseSelectOption("刻法", "手动指定");
    chooseSelectOption("刻", "初一刻");
    changeInput("条文码", "1111");
    changeInput("关键词", "姻緣");
    const patch = onRecalculate.mock.calls.at(-1)![0];
    const options = { beijiKeMode: "manual", beijiKe: 1, beijiLookupCode: "1111", beijiKeyword: "姻緣" };
    expect(patch.options).toMatchObject(options);
    expect((sanitizeCalculateBody({ kind: "beiji", params: { ...femaleParams, ...patch } }) as any).params.options).toMatchObject({ ...options, beijiSex: "female" });
    rerender(<ShuSuanBoard chart={{ kind: "beiji", params: { ...femaleParams, options }, result }} onRecalculate={onRecalculate} />);
    expect(screen.getByRole("combobox", { name: "刻法" })).toHaveTextContent("手动指定");
    expect(screen.getByLabelText("关键词")).toHaveValue("姻緣");
    chooseSelectOption("刻法", "自动换算");
    clickStart();
    expect(onRecalculate.mock.calls.at(-1)![0].options).toMatchObject({ beijiKeMode: "auto", beijiKe: 1 });
    changeInput("关键词", "");
    expect(onRecalculate.mock.calls.at(-1)![0].options).not.toHaveProperty("beijiKeyword");
  });

  it("盘面和信息页签使用同一结果，顶部快捷栏同步切换", () => {
    render(<TechniqueQuickFunctionsProvider kind="beiji"><ShuSuanBoard chart={{ kind: "beiji", params: femaleParams, result }} /></TechniqueQuickFunctionsProvider>);
    const board = screen.getByLabelText("北极神数盘面");
    expect(board).toHaveTextContent("己巳");
    expect(board).toHaveTextContent("本盘条文");
    const info = screen.getByLabelText("数算信息");
    clickQuick("北极神数快捷功能", "检索");
    expect(within(info).getByRole("tab", { name: "检索" })).toHaveAttribute("aria-selected", "true");
    expect(info).toHaveTextContent("检索条文");
  });
});

describe("蠢子数工作台", () => {
  const result = {
    dateStr: "1990-01-01", timeStr: "12:00:00", snapshot: "蠢子数快照",
    chunzi: {
      genderLabel: "坤造", keModeLabel: "手动指定", keValueLabel: "8刻", lunarModeLabel: "手动月日", lunarText: "5月12日",
      resultLimit: 10, verseCount: 4553, codes: ["毕龙6巳"], pillars: [{ key: "year", label: "年柱", ganzhi: "己巳" }],
      analysis: { parents: { father: "龙" }, spouse: { concubine: true }, children: {}, conflicts: ["刑冲"] },
      verses: [{ code: "毕龙6巳", category: "毕", star: "龙", degree: 6, branch: "巳", verse: "本盘条文" }],
    },
    sections: [
      { title: "起盘", rows: [{ label: "刻", value: "8刻" }] }, { title: "四柱", rows: [{ label: "年柱", value: "己巳" }] },
      { title: "代码来源", rows: [{ label: "起盘代码", value: "毕龙6巳" }] }, { title: "结构解析", rows: [{ label: "父母", value: "父属：龙" }] },
      { title: "候选条文", rows: [{ label: "毕龙6巳", value: "本盘条文" }] },
      { title: "关键词检索", rows: [{ label: "命中数", value: "10" }, { label: "女土9巳", value: "检索条文" }] },
    ],
  };

  it("首次切换手动刻时使用参考默认的三刻", () => {
    render(<ShuSuanBoard chart={{ kind: "chunzi", params: femaleParams, result: { ...result, chunzi: { ...result.chunzi, autoKe: 6 } } }} />);
    chooseSelectOption("刻法（仅标注）", "手动指定");
    expect(screen.getByRole("combobox", { name: "刻数（仅标注）" })).toHaveTextContent("3刻");
  });

  it("查询页展示代码查询，页签只在对应栏目存在时显示", () => {
    const withLookup = { ...result, sections: [...result.sections, { title: "代码查询", rows: [{ label: "毕龙6巳", value: "代码查询正文" }] }] };
    const view = render(<ChunziWorkbench chart={{ kind: "chunzi", result: withLookup }} activeTab="lookup" setActiveTab={() => {}} />);
    const info = screen.getByLabelText("数算信息");
    expect(within(info).getByRole("tab", { name: "查询" })).toHaveAttribute("aria-selected", "true");
    expect(info).toHaveTextContent("代码查询正文");
    expect(info).not.toHaveTextContent("检索条文");
    view.rerender(<ChunziWorkbench chart={{ kind: "chunzi", result: withLookup }} activeTab="search" setActiveTab={() => {}} />);
    expect(info).toHaveTextContent("代码查询正文");
    expect(info).toHaveTextContent("检索条文");
    view.rerender(<ChunziWorkbench chart={{ kind: "chunzi", result: { ...result, sections: result.sections.filter((s) => s.title !== "关键词检索") } }} activeTab="overview" setActiveTab={() => {}} />);
    expect(within(info).queryByRole("tab", { name: "查询" })).not.toBeInTheDocument();
    expect(within(info).queryByRole("tab", { name: "检索" })).not.toBeInTheDocument();
  });

  it("无候选时给出可用的补查方式", () => {
    render(<ChunziWorkbench chart={{ kind: "chunzi", result: { ...result, chunzi: { ...result.chunzi, verses: [] } } }} activeTab="overview" setActiveTab={() => {}} />);
    expect(screen.getByLabelText("候选条文")).toHaveTextContent("手动代码、宿名或关键词检索补查");
  });

  it("发送并恢复刻法、农历月日和检索条件，空选择不保留旧值", () => {
    const onRecalculate = vi.fn();
    const { rerender } = render(<ShuSuanBoard chart={{ kind: "chunzi", params: femaleParams, result }} onRecalculate={onRecalculate} />);
    chooseSelectOption("刻法（仅标注）", "手动指定");
    chooseSelectOption("刻数（仅标注）", "8刻");
    chooseSelectOption("月日匹配", "手动月日");
    changeInput("农历月", "5");
    changeInput("农历日", "12");
    chooseSelectOption("宿名", "虚");
    chooseSelectOption("时辰", "卯");
    chooseSelectOption("显示数量", "10条");
    changeInput("条文代码", "毕龙6巳、室巨9未");
    changeInput("关键词", "妻宫");
    changeInput("多标签", "先去父,石皮");
    clickStart();
    const patch = onRecalculate.mock.calls.at(-1)![0];
    const options = {
      chunziKeMode: "manual", chunziKe: 8, chunziLunarMode: "manual", chunziLunarMonth: 5, chunziLunarDay: 12,
      chunziMansion: "虛", chunziHourBranch: "卯", chunziResultLimit: 10, chunziLookupCode: "毕龙6巳、室巨9未", chunziKeyword: "妻宫", chunziTags: "先去父,石皮",
    };
    expect(patch.options).toMatchObject(options);
    expect((sanitizeCalculateBody({ kind: "chunzi", name: "测试", params: { ...femaleParams, ...patch } }) as any).params.options).toMatchObject({ ...options, chunziSex: "female" });
    rerender(<ShuSuanBoard chart={{ kind: "chunzi", params: { ...femaleParams, options }, result }} onRecalculate={onRecalculate} />);
    expect(screen.getByRole("combobox", { name: "刻法（仅标注）" })).toHaveTextContent("手动指定");
    expect(screen.getByLabelText("农历月")).toHaveValue(5);
    expect(screen.getByLabelText("关键词")).toHaveValue("妻宫");
    chooseSelectOption("月日匹配", "关闭");
    chooseSelectOption("宿名", "缺省（室）");
    clickStart();
    const updated = onRecalculate.mock.calls.at(-1)![0].options;
    expect(updated).toMatchObject({ chunziLunarMonth: 5, chunziLunarDay: 12 });
    expect(updated).not.toHaveProperty("chunziMansion");
    expect(updated.chunziLunarMode).toBe("none");
    chooseSelectOption("月日匹配", "手动月日");
    changeInput("农历月", "13");
    const count = onRecalculate.mock.calls.length;
    clickStart();
    expect(screen.getByRole("alert")).toHaveTextContent("农历月须为 1 至 12 的整数");
    expect(onRecalculate).toHaveBeenCalledTimes(count);
  });

  it("盘面和信息页签展示当前结果，顶部快捷栏控制同一页签", () => {
    render(<TechniqueQuickFunctionsProvider kind="chunzi"><ShuSuanBoard chart={{ kind: "chunzi", params: femaleParams, result }} /></TechniqueQuickFunctionsProvider>);
    const board = screen.getByLabelText("蠢子数盘面");
    expect(board).toHaveTextContent("坤造");
    expect(board).toHaveTextContent("己巳");
    expect(board).toHaveTextContent("本盘条文");
    const info = screen.getByLabelText("数算信息");
    expect(info).toHaveTextContent("父属：龙");
    fireEvent.click(within(info).getByRole("tab", { name: "候选" }));
    expect(info).toHaveTextContent("本盘条文");
    clickQuick("蠢子数快捷功能", "检索");
    expect(within(info).getByRole("tab", { name: "检索" })).toHaveAttribute("aria-selected", "true");
    expect(info).toHaveTextContent("检索条文");
    expect(info).not.toHaveTextContent("本盘条文");
  });
});

describe("鬼谷分定经工作台", () => {
  const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "male" };
  const result = {
    dateStr: params.date, timeStr: params.time, gender: "男", timezoneText: "UTC+8", snapshot: "鬼谷快照",
    pillars: [
      { key: "year", label: "年柱", ganzhi: "己巳" }, { key: "month", label: "月柱", ganzhi: "丁丑" },
      { key: "day", label: "日柱", ganzhi: "丙寅" }, { key: "hour", label: "时柱", ganzhi: "甲午" },
    ],
    fendjing: {
      twoGanKey: "己甲", yearStem: "己", hourStem: "甲", stemOverride: false,
      minggeName: "池长双莲格", minggeText: "本盘格文", judgment: "本盘判断", dataSize: 100,
      sections: { foundation: "本盘基业", siblings: "本盘兄弟", conduct: "本盘行藏", marriage: "本盘婚姻", children: "本盘子息", harvest: "本盘收成" },
    },
    sections: [
      { title: "起盘", rows: [{ label: "性别", value: "男" }] }, { title: "四柱", rows: [{ label: "年柱", value: "己巳" }] },
      { title: "两头钳", rows: [{ label: "两头钳", value: "己甲" }] }, { title: "命格", rows: [{ label: "格文", value: "本盘格文" }] },
      { title: "判断", rows: [{ label: "判断", value: "本盘判断" }] }, { title: "六段断语", rows: [{ label: "基业", value: "本盘基业" }] },
    ],
  };

  it("以同一张真实盘显示判断、六部和信息页签，顶部快捷栏同步切换", () => {
    render(<TechniqueQuickFunctionsProvider kind="fendjing"><ShuSuanBoard chart={{ kind: "fendjing", params, result }} /></TechniqueQuickFunctionsProvider>);
    const board = screen.getByLabelText("鬼谷分定经盘面");
    expect(board).toHaveTextContent("己甲");
    expect(board).toHaveTextContent("本盘判断");
    expect(board).toHaveTextContent("本盘基业");
    const info = screen.getByLabelText("数算信息");
    clickQuick("鬼谷分定经快捷功能", "断语");
    expect(within(info).getByRole("tab", { name: "断语" })).toHaveAttribute("aria-selected", "true");
    expect(info).toHaveTextContent("本盘判断");
    expect(info).toHaveTextContent("本盘基业");
    expect(screen.queryByRole("combobox", { name: "刻数" })).toBeNull();
  });

  it("手动取干立即请求，切回自动后仍保留手动选择", () => {
    const onRecalculate = vi.fn();
    render(<ShuSuanBoard chart={{ kind: "fendjing", params, result }} onRecalculate={onRecalculate} />);
    chooseSelectOption("两头钳", "手动指定");
    expect(onRecalculate.mock.calls.at(-1)![0].options).toMatchObject({ stemOverride: true, yearStem: "甲", hourStem: "甲" });
    chooseSelectOption("年干", "丙");
    expect(onRecalculate.mock.calls.at(-1)![0].options).toMatchObject({ stemOverride: true, yearStem: "丙", hourStem: "甲" });
    chooseSelectOption("两头钳", "自动换算");
    expect(onRecalculate.mock.calls.at(-1)![0].options).toMatchObject({ stemOverride: false });
    chooseSelectOption("两头钳", "手动指定");
    expect(onRecalculate.mock.calls.at(-1)![0].options).toMatchObject({ stemOverride: true, yearStem: "丙", hourStem: "甲" });
    fireEvent.click(screen.getByRole("radio", { name: "女命" }));
    expect(onRecalculate.mock.calls.at(-1)![0]).toMatchObject({ gender: "female", options: { stemOverride: true, yearStem: "丙", hourStem: "甲" } });
  });

  it("未取得本门结果时明确显示空状态，不复用另一门盘", () => {
    render(<ShuSuanBoard chart={{ kind: "fendjing", params, result: {} }} />);
    expect(screen.getByText(/鬼谷分定经暂无排盘结果/)).toBeVisible();
    expect(screen.queryByText("池长双莲格")).toBeNull();
    expect(within(screen.getByLabelText("数算信息")).getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["概览"]);
  });

  it("只为结果实际存在的段落提供页签", () => {
    render(<ShuSuanBoard chart={{ kind: "fendjing", params, result: { ...result, sections: [{ title: "起盘", rows: [{ label: "性别", value: "男" }] }, { title: "判断", rows: [{ label: "判断", value: "实际判断" }] }] } }} />);
    const info = screen.getByLabelText("数算信息");
    expect(within(info).getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["概览", "断语"]);
    fireEvent.click(within(info).getByRole("tab", { name: "断语" }));
    expect(info).toHaveTextContent("实际判断");
  });
});

describe("南极神数工作台与古法锚定", () => {
  const params = { ...femaleParams, gender: "male" };
  const result = {
    dateStr: "1990-01-01", timeStr: "12:00:00", gender: "男", timezoneText: "UTC+8", snapshot: "南极快照",
    nanji: {
      modeLabel: "公历精算", palaceSection: "巳部", verseCount: 246,
      fourPillars: { year: "己巳", month: "丙子", day: "丙寅", hour: "甲午", yearYinyang: "阴" },
      palaceEntries: [{ section: "巳部", code: "执斗", verse: "本命条文", comment: "本命注释" }],
      daYun: [{ index: 1, ganzhi: "乙亥", startAge: 1, endAge: 10 }],
      query: { section: "午部", code: "执井", count: 1, entries: [{ section: "午部", code: "执井", verse: "查询条文", comment: "查询注释" }] },
      password: { code: "跳重", meaning: "克夫" }, divine: { chart: 6, palace: "亥", degree: 0, text: "星图推演" },
    },
    sections: [
      { title: "起盘", rows: [{ label: "起盘时间", value: "1990-01-01 12:00:00" }] }, { title: "四柱", rows: [{ label: "年柱", value: "己巳" }] },
      { title: "宫部条文", rows: [{ label: "执斗 · 巳部", value: "本命条文" }] }, { title: "条文查询", rows: [{ label: "执井 · 午部", value: "查询条文" }] },
      { title: "大运", rows: [{ label: "第1运", value: "乙亥" }] }, { title: "密码", rows: [{ label: "解义", value: "克夫" }] },
      { title: "星图推演", rows: [{ label: "断语", value: "星图推演" }] },
    ],
  };

  describe("南极神数工作台", () => {
    it("失去当前盘结果时停用旧快照，得到新结果后恢复", () => {
      __resetTechniqueSnapshots();
      const view = render(<NanjiWorkbench chart={{ kind: "nanji", result }} activeTab="overview" setActiveTab={() => {}} />);
      expect(techniqueSnapshotAvailability("nanji")).toBe("ready");
      view.rerender(<NanjiWorkbench chart={{ kind: "nanji", result: {} }} activeTab="overview" setActiveTab={() => {}} />);
      expect(loadTechniqueSnapshot("nanji")?.content).toBe("南极快照");
      expect(techniqueSnapshotAvailability("nanji")).toBe("missing");
      view.rerender(<NanjiWorkbench chart={{ kind: "nanji", result }} activeTab="overview" setActiveTab={() => {}} />);
      expect(techniqueSnapshotAvailability("nanji")).toBe("ready");
    });

    it("仅显示本盘实际返回的栏目", () => {
      const partial = { ...result, sections: result.sections.filter((s) => s.title === "起盘" || s.title === "四柱") };
      render(<NanjiWorkbench chart={{ kind: "nanji", result: partial }} activeTab="overview" setActiveTab={() => {}} />);
      const info = screen.getByLabelText("数算信息");
      expect(within(info).getByRole("tab", { name: "四柱" })).toBeInTheDocument();
      expect(within(info).queryByRole("tab", { name: "宫部" })).not.toBeInTheDocument();
      expect(within(info).queryByRole("tab", { name: "查询" })).not.toBeInTheDocument();
      expect(within(info).queryByRole("tab", { name: "星图" })).not.toBeInTheDocument();
    });

    it("设置随起盘发送且保留零度，手动古法与查询选项可恢复", () => {
      const onRecalculate = vi.fn();
      const { rerender } = render(<ShuSuanBoard chart={{ kind: "nanji", params, result }} onRecalculate={onRecalculate} />);
      chooseSelectOption("起盘方式", "手动古法");
      changeInput("历年", "2000");
      changeInput("节月", "4");
      chooseSelectOption("时支", "卯");
      chooseSelectOption("立春", "立春前");
      chooseSelectOption("日干", "甲");
      chooseSelectOption("日支", "子");
      chooseSelectOption("宫部", "午部");
      chooseSelectOption("建除", "执");
      chooseSelectOption("二十八宿", "井");
      chooseSelectOption("密码", "跳重");
      chooseSelectOption("星图", "第6图");
      chooseSelectOption("推演宫", "亥");
      changeInput("宿度", "0");
      clickStart();
      const patch = onRecalculate.mock.calls.at(-1)![0];
      const options = {
        nanjiMode: "manual", nanjiLunarYear: 2000, nanjiSolarMonth: 4, nanjiHourZhi: "卯",
        nanjiAfterLichun: false, nanjiDayGan: "甲", nanjiDayZhi: "子", nanjiSection: "午部",
        nanjiJianchu: "執", nanjiXiu: "井", nanjiPasswordCode: "跳重", nanjiChart: 6, nanjiPalace: "亥", nanjiDegree: 0,
      };
      expect(patch.options).toMatchObject(options);
      expect((sanitizeCalculateBody({ kind: "nanji", name: "测试", params: { ...params, ...patch } }) as any).params.options).toMatchObject(options);
      rerender(<ShuSuanBoard chart={{ kind: "nanji", params: { ...params, options }, result }} onRecalculate={onRecalculate} />);
      expect(screen.getByRole("combobox", { name: "起盘方式" })).toHaveTextContent("手动古法");
      expect(screen.getByLabelText("宿度")).toHaveValue(0);
      expect(screen.getByRole("combobox", { name: "宫部" })).toHaveTextContent("午部");
      chooseSelectOption("宫部", "按本命（自出）");
      clickStart();
      expect(onRecalculate.mock.calls.at(-1)![0].options).not.toHaveProperty("nanjiSection");
      const count = onRecalculate.mock.calls.length;
      changeInput("历年", "20000");
      clickStart();
      expect(screen.getByRole("alert")).toHaveTextContent("历年须为 1 至 16799 的整数");
      expect(onRecalculate).toHaveBeenCalledTimes(count);
    });

    it("盘面和信息页签只显示本次结果，快捷栏切换同一页签", () => {
      render(<TechniqueQuickFunctionsProvider kind="nanji"><ShuSuanBoard chart={{ kind: "nanji", params, result }} /></TechniqueQuickFunctionsProvider>);
      const board = screen.getByLabelText("南极神数盘面");
      expect(board).toHaveTextContent("执井");
      expect(board).toHaveTextContent("查询条文");
      expect(board).toHaveTextContent("己巳");
      const info = screen.getByLabelText("数算信息");
      expect(info).toHaveTextContent("本命条文");
      expect(info).toHaveTextContent("查询条文");
      fireEvent.click(within(info).getByRole("tab", { name: "查询" }));
      expect(info).toHaveTextContent("查询条文");
      expect(info).not.toHaveTextContent("本命条文");
      clickQuick("南极神数快捷功能", "星图");
      expect(within(info).getByRole("tab", { name: "星图" })).toHaveAttribute("aria-selected", "true");
      expect(info).toHaveTextContent("星图推演");
      expect(info).not.toHaveTextContent("查询条文");
    });
  });

  it("手动古法初值取当前生辰的农历年、节月和时支，同日换时也重锚定", () => {
    const view = render(<ShuSuanBoard chart={{ kind: "nanji", params, result }} />);
    chooseSelectOption("起盘方式", "手动古法");
    expect(screen.getByLabelText("历年")).toHaveValue(1989);
    expect(screen.getByLabelText("节月")).toHaveValue(11);
    expect(screen.getByRole("combobox", { name: "时支" })).toHaveTextContent("午");
    view.rerender(<ShuSuanBoard chart={{ kind: "nanji", params: { ...params, time: "13:00:00" }, result: { ...result, timeStr: "13:00:00" } }} />);
    chooseSelectOption("起盘方式", "手动古法");
    expect(screen.getByRole("combobox", { name: "时支" })).toHaveTextContent("未");
  });
});
