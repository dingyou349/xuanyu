import { TechniqueQuickFunctionsProvider } from "../src/components/result/TechniqueQuickFunctions";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { chooseSelectOption } from "./helpers/select";
import { ShuSuanBoard } from "../src/renderers/ShuSuanBoard";
import { ChunziWorkbench } from "../src/renderers/shusuan/ChunziWorkbench";
import { sanitizeCalculateBody } from "../src/platform/calculateContractParams";

const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "female" };
const result = {
  dateStr: "1990-01-01", timeStr: "12:00:00", snapshot: "蠢子数快照",
  chunzi: {
    genderLabel: "坤造", keModeLabel: "手动指定", keValueLabel: "8刻", lunarModeLabel: "手动月日", lunarText: "5月12日",
    resultLimit: 10, verseCount: 4553, codes: ["毕龙6巳"],
    pillars: [{ key: "year", label: "年柱", ganzhi: "己巳" }],
    analysis: { parents: { father: "龙" }, spouse: { concubine: true }, children: {}, conflicts: ["刑冲"] },
    verses: [{ code: "毕龙6巳", category: "毕", star: "龙", degree: 6, branch: "巳", verse: "本盘条文" }],
  },
  sections: [
    { title: "起盘", rows: [{ label: "刻", value: "8刻" }] },
    { title: "四柱", rows: [{ label: "年柱", value: "己巳" }] },
    { title: "代码来源", rows: [{ label: "起盘代码", value: "毕龙6巳" }] },
    { title: "结构解析", rows: [{ label: "父母", value: "父属：龙" }] },
    { title: "候选条文", rows: [{ label: "毕龙6巳", value: "本盘条文" }] },
    { title: "关键词检索", rows: [{ label: "命中数", value: "10" }, { label: "女土9巳", value: "检索条文" }] },
  ],
};

describe("蠢子数工作台", () => {
  it("首次切换手动刻时使用参考默认的三刻", () => {
    render(<ShuSuanBoard chart={{ kind: "chunzi", params, result: { ...result, chunzi: { ...result.chunzi, autoKe: 6 } } }} />);
    chooseSelectOption("刻法（仅标注）", "手动指定");
    expect(screen.getByRole("combobox", { name: "刻数（仅标注）" })).toHaveTextContent("3刻");
  });

  it("查询页展示代码查询，页签只在对应栏目存在时显示", () => {
    const withLookup = { ...result, sections: [...result.sections,
      { title: "代码查询", rows: [{ label: "毕龙6巳", value: "代码查询正文" }] }] };
    const view = render(<ChunziWorkbench chart={{ kind: "chunzi", result: withLookup }} activeTab="lookup" setActiveTab={() => {}} />);
    const info = screen.getByLabelText("数算信息");
    expect(within(info).getByRole("tab", { name: "查询" })).toHaveAttribute("aria-selected", "true");
    expect(info).toHaveTextContent("代码查询正文");
    expect(info).not.toHaveTextContent("检索条文");
    view.rerender(<ChunziWorkbench chart={{ kind: "chunzi", result: withLookup }} activeTab="search" setActiveTab={() => {}} />);
    expect(info).toHaveTextContent("代码查询正文");
    expect(info).toHaveTextContent("检索条文");
    view.rerender(<ChunziWorkbench chart={{ kind: "chunzi", result: { ...result, sections: result.sections.filter((section) => section.title !== "关键词检索") } }} activeTab="overview" setActiveTab={() => {}} />);
    expect(within(info).queryByRole("tab", { name: "查询" })).not.toBeInTheDocument();
    expect(within(info).queryByRole("tab", { name: "检索" })).not.toBeInTheDocument();
  });

  it("无候选时给出可用的补查方式", () => {
    render(<ChunziWorkbench chart={{ kind: "chunzi", result: { ...result, chunzi: { ...result.chunzi, verses: [] } } }} activeTab="overview" setActiveTab={() => {}} />);
    expect(screen.getByLabelText("候选条文")).toHaveTextContent("手动代码、宿名或关键词检索补查");
  });
  it("发送并恢复刻法、农历月日和检索条件，空选择不保留旧值", () => {
    const onRecalculate = vi.fn();
    const { rerender } = render(<ShuSuanBoard chart={{ kind: "chunzi", params, result }} onRecalculate={onRecalculate} />);
    chooseSelectOption("刻法（仅标注）", "手动指定");
    chooseSelectOption("刻数（仅标注）", "8刻");
    chooseSelectOption("月日匹配", "手动月日");
    fireEvent.change(screen.getByLabelText("农历月"), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText("农历日"), { target: { value: "12" } });
    chooseSelectOption("宿名", "虚");
    chooseSelectOption("时辰", "卯");
    chooseSelectOption("显示数量", "10条");
    fireEvent.change(screen.getByLabelText("条文代码"), { target: { value: "毕龙6巳、室巨9未" } });
    fireEvent.change(screen.getByLabelText("关键词"), { target: { value: "妻宫" } });
    fireEvent.change(screen.getByLabelText("多标签"), { target: { value: "先去父,石皮" } });
    fireEvent.click(within(screen.getByRole("complementary", { name: "数算设置" })).getByRole("button", { name: "起盘" }));
    const patch = onRecalculate.mock.calls.at(-1)![0];
    const options = {
      chunziKeMode: "manual", chunziKe: 8, chunziLunarMode: "manual", chunziLunarMonth: 5,
      chunziLunarDay: 12, chunziMansion: "虛", chunziHourBranch: "卯", chunziResultLimit: 10,
      chunziLookupCode: "毕龙6巳、室巨9未", chunziKeyword: "妻宫", chunziTags: "先去父,石皮",
    };
    expect(patch.options).toMatchObject(options);
    const body: any = sanitizeCalculateBody({ kind: "chunzi", name: "测试", params: { ...params, ...patch } });
    expect(body.params.options).toMatchObject({ ...options, chunziSex: "female" });
    rerender(<ShuSuanBoard chart={{ kind: "chunzi", params: { ...params, options }, result }} onRecalculate={onRecalculate} />);
    expect(screen.getByRole("combobox", { name: "刻法（仅标注）" })).toHaveTextContent("手动指定");
    expect(screen.getByLabelText("农历月")).toHaveValue(5);
    expect(screen.getByLabelText("关键词")).toHaveValue("妻宫");
    chooseSelectOption("月日匹配", "关闭");
    chooseSelectOption("宿名", "缺省（室）");
    fireEvent.click(within(screen.getByRole("complementary", { name: "数算设置" })).getByRole("button", { name: "起盘" }));
    const updated = onRecalculate.mock.calls.at(-1)![0].options;
    expect(updated).toMatchObject({ chunziLunarMonth: 5, chunziLunarDay: 12 });
    expect(updated).not.toHaveProperty("chunziMansion");
    expect(updated.chunziLunarMode).toBe("none");
    chooseSelectOption("月日匹配", "手动月日");
    fireEvent.change(screen.getByLabelText("农历月"), { target: { value: "13" } });
    const count = onRecalculate.mock.calls.length;
    fireEvent.click(within(screen.getByRole("complementary", { name: "数算设置" })).getByRole("button", { name: "起盘" }));
    expect(screen.getByRole("alert")).toHaveTextContent("农历月须为 1 至 12 的整数");
    expect(onRecalculate).toHaveBeenCalledTimes(count);
  });

  it("盘面和信息页签展示当前结果，顶部快捷栏控制同一页签", () => {
    render(<TechniqueQuickFunctionsProvider kind="chunzi"><ShuSuanBoard chart={{ kind: "chunzi", params, result }} /></TechniqueQuickFunctionsProvider>);
    const board = screen.getByLabelText("蠢子数盘面");
    expect(board).toHaveTextContent("坤造");
    expect(board).toHaveTextContent("己巳");
    expect(board).toHaveTextContent("本盘条文");
    const info = screen.getByLabelText("数算信息");
    expect(info).toHaveTextContent("父属：龙");
    fireEvent.click(within(info).getByRole("tab", { name: "候选" }));
    expect(info).toHaveTextContent("本盘条文");
    fireEvent.click(within(screen.getByRole("group", { name: "蠢子数快捷功能" })).getByRole("button", { name: "检索" }));
    expect(within(info).getByRole("tab", { name: "检索" })).toHaveAttribute("aria-selected", "true");
    expect(info).toHaveTextContent("检索条文");
    expect(info).not.toHaveTextContent("本盘条文");
  });
});
