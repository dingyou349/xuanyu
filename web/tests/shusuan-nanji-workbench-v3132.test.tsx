import { TechniqueQuickFunctionsProvider } from "../src/components/result/TechniqueQuickFunctions";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { chooseSelectOption } from "./helpers/select";
import { ShuSuanBoard } from "../src/renderers/ShuSuanBoard";
import { NanjiWorkbench } from "../src/renderers/shusuan/NanjiWorkbench";
import { sanitizeCalculateBody } from "../src/platform/calculateContractParams";
import { __resetTechniqueSnapshots, loadTechniqueSnapshot, techniqueSnapshotAvailability } from "../src/ai/techniqueSnapshots";

const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male" };
const result = {
  dateStr: "1990-01-01", timeStr: "12:00:00", gender: "男", timezoneText: "UTC+8", snapshot: "南极快照",
  nanji: {
    modeLabel: "公历精算", palaceSection: "巳部", verseCount: 246,
    fourPillars: { year: "己巳", month: "丙子", day: "丙寅", hour: "甲午", yearYinyang: "阴" },
    palaceEntries: [{ section: "巳部", code: "执斗", verse: "本命条文", comment: "本命注释" }],
    daYun: [{ index: 1, ganzhi: "乙亥", startAge: 1, endAge: 10 }],
    query: { section: "午部", code: "执井", count: 1, entries: [{ section: "午部", code: "执井", verse: "查询条文", comment: "查询注释" }] },
    password: { code: "跳重", meaning: "克夫" },
    divine: { chart: 6, palace: "亥", degree: 0, text: "星图推演" },
  },
  sections: [
    { title: "起盘", rows: [{ label: "起盘时间", value: "1990-01-01 12:00:00" }] },
    { title: "四柱", rows: [{ label: "年柱", value: "己巳" }] },
    { title: "宫部条文", rows: [{ label: "执斗 · 巳部", value: "本命条文" }] },
    { title: "条文查询", rows: [{ label: "执井 · 午部", value: "查询条文" }] },
    { title: "大运", rows: [{ label: "第1运", value: "乙亥" }] },
    { title: "密码", rows: [{ label: "解义", value: "克夫" }] },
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
    const partial = { ...result, sections: result.sections.filter((section) => section.title === "起盘" || section.title === "四柱") };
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
    fireEvent.change(screen.getByLabelText("历年"), { target: { value: "2000" } });
    fireEvent.change(screen.getByLabelText("节月"), { target: { value: "4" } });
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
    fireEvent.change(screen.getByLabelText("宿度"), { target: { value: "0" } });
    fireEvent.click(within(screen.getByRole("complementary", { name: "数算设置" })).getByRole("button", { name: "起盘" }));
    const patch = onRecalculate.mock.calls.at(-1)![0];
    const options = {
      nanjiMode: "manual", nanjiLunarYear: 2000, nanjiSolarMonth: 4, nanjiHourZhi: "卯",
      nanjiAfterLichun: false, nanjiDayGan: "甲", nanjiDayZhi: "子", nanjiSection: "午部",
      nanjiJianchu: "執", nanjiXiu: "井", nanjiPasswordCode: "跳重", nanjiChart: 6,
      nanjiPalace: "亥", nanjiDegree: 0,
    };
    expect(patch.options).toMatchObject(options);
    const body: any = sanitizeCalculateBody({ kind: "nanji", name: "测试", params: { ...params, ...patch } });
    expect(body.params.options).toMatchObject(options);
    rerender(<ShuSuanBoard chart={{ kind: "nanji", params: { ...params, options }, result }} onRecalculate={onRecalculate} />);
    expect(screen.getByRole("combobox", { name: "起盘方式" })).toHaveTextContent("手动古法");
    expect(screen.getByLabelText("宿度")).toHaveValue(0);
    expect(screen.getByRole("combobox", { name: "宫部" })).toHaveTextContent("午部");
    chooseSelectOption("宫部", "按本命（自出）");
    fireEvent.click(within(screen.getByRole("complementary", { name: "数算设置" })).getByRole("button", { name: "起盘" }));
    expect(onRecalculate.mock.calls.at(-1)![0].options).not.toHaveProperty("nanjiSection");
    const count = onRecalculate.mock.calls.length;
    fireEvent.change(screen.getByLabelText("历年"), { target: { value: "20000" } });
    fireEvent.click(within(screen.getByRole("complementary", { name: "数算设置" })).getByRole("button", { name: "起盘" }));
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
    fireEvent.click(within(screen.getByRole("group", { name: "南极神数快捷功能" })).getByRole("button", { name: "星图" }));
    expect(within(info).getByRole("tab", { name: "星图" })).toHaveAttribute("aria-selected", "true");
    expect(info).toHaveTextContent("星图推演");
    expect(info).not.toHaveTextContent("查询条文");
  });
});

it("手动古法初值取当前生辰的农历年、节月和时支，同日换时也重锚定", () => {
 const view=render(<ShuSuanBoard chart={{kind:"nanji",params,result}} />);
 chooseSelectOption("起盘方式","手动古法");
 expect(screen.getByLabelText("历年")).toHaveValue(1989);
 expect(screen.getByLabelText("节月")).toHaveValue(11);
 expect(screen.getByRole("combobox",{name:"时支"})).toHaveTextContent("午");
 view.rerender(<ShuSuanBoard chart={{kind:"nanji",params:{...params,time:"13:00:00"},result:{...result,timeStr:"13:00:00"}}} />);
 chooseSelectOption("起盘方式","手动古法");
 expect(screen.getByRole("combobox",{name:"时支"})).toHaveTextContent("未");
});
