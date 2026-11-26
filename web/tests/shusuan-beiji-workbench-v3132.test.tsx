import { TechniqueQuickFunctionsProvider } from "../src/components/result/TechniqueQuickFunctions";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { chooseSelectOption } from "./helpers/select";
import { ShuSuanBoard } from "../src/renderers/ShuSuanBoard";
import { BeijiWorkbench } from "../src/renderers/shusuan/BeijiWorkbench";
import { sanitizeCalculateBody } from "../src/platform/calculateContractParams";

const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "female" };
const result = {
  dateStr: "1990-01-01", timeStr: "12:00:00", snapshot: "北极神数快照",
  beiji: { yearStem: "己", yearBranch: "巳", yearShengxiao: "蛇", hourBranch: "午", keValue: 1,
    keLabel: "初一刻", keModeLabel: "手动指定", autoKeValue: 5, autoKeLabel: "正一刻", verseCount: 2281,
    queries: [{ type: "parents", label: "父母属相寿亡", code: "1111", palaceName: "干", verse: "本盘条文" }],
    dayun: [{ index: 1, stemBranch: "庚午", direction: "顺", startAge: 1, endAge: 10, code: "1212" }],
    search: { lookup: { code: "1111", verse: "检索条文" } },
  },
  sections: [
    { title: "起盘", rows: [{ label: "刻", value: "1（初一刻）" }] },
    { title: "年时", rows: [{ label: "年干", value: "己" }] },
    { title: "条文索引", rows: [{ label: "查询数", value: "1" }] },
    { title: "家亲", rows: [{ label: "父母属相寿亡断语", value: "本盘条文" }] },
    { title: "条文检索", rows: [{ label: "代码 1111", value: "检索条文" }] },
    { title: "完整条文", rows: [{ label: "父母属相寿亡断语", value: "本盘条文" }] },
  ],
};

describe("北极神数工作台", () => {
  it("条文码只保留四位数字，并提示单字关键词不能检索", () => {
    render(<ShuSuanBoard chart={{ kind: "beiji", params, result }} />);
    const code = screen.getByLabelText("条文码");
    fireEvent.change(code, { target: { value: "1a2345" } });
    expect(code).toHaveValue("1234");
    expect(code).toHaveAttribute("maxLength", "4");
    fireEvent.change(screen.getByLabelText("关键词"), { target: { value: "鼠" } });
    expect(screen.getByText(/须 ≥2 字/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/关键词/), { target: { value: "属鼠" } });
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
    const { rerender } = render(<ShuSuanBoard chart={{ kind: "beiji", params, result }} onRecalculate={onRecalculate} />);
    chooseSelectOption("刻法", "手动指定");
    chooseSelectOption("刻", "初一刻");
    fireEvent.change(screen.getByLabelText("条文码"), { target: { value: "1111" } });
    fireEvent.change(screen.getByLabelText("关键词"), { target: { value: "姻緣" } });
    const patch = onRecalculate.mock.calls.at(-1)![0];
    const options = { beijiKeMode: "manual", beijiKe: 1, beijiLookupCode: "1111", beijiKeyword: "姻緣" };
    expect(patch.options).toMatchObject(options);
    const body: any = sanitizeCalculateBody({ kind: "beiji", params: { ...params, ...patch } });
    expect(body.params.options).toMatchObject({ ...options, beijiSex: "female" });
    rerender(<ShuSuanBoard chart={{ kind: "beiji", params: { ...params, options }, result }} onRecalculate={onRecalculate} />);
    expect(screen.getByRole("combobox", { name: "刻法" })).toHaveTextContent("手动指定");
    expect(screen.getByLabelText("关键词")).toHaveValue("姻緣");
    chooseSelectOption("刻法", "自动换算");
    fireEvent.click(within(screen.getByRole("complementary", { name: "数算设置" })).getByRole("button", { name: "起盘" }));
    expect(onRecalculate.mock.calls.at(-1)![0].options).toMatchObject({ beijiKeMode: "auto", beijiKe: 1 });
    fireEvent.change(screen.getByLabelText("关键词"), { target: { value: "" } });
    expect(onRecalculate.mock.calls.at(-1)![0].options).not.toHaveProperty("beijiKeyword");
  });

  it("盘面和信息页签使用同一结果，顶部快捷栏同步切换", () => {
    render(<TechniqueQuickFunctionsProvider kind="beiji"><ShuSuanBoard chart={{ kind: "beiji", params, result }} /></TechniqueQuickFunctionsProvider>);
    const board = screen.getByLabelText("北极神数盘面");
    expect(board).toHaveTextContent("己巳");
    expect(board).toHaveTextContent("本盘条文");
    const info = screen.getByLabelText("数算信息");
    fireEvent.click(within(screen.getByRole("group", { name: "北极神数快捷功能" })).getByRole("button", { name: "检索" }));
    expect(within(info).getByRole("tab", { name: "检索" })).toHaveAttribute("aria-selected", "true");
    expect(info).toHaveTextContent("检索条文");
  });
});
