import { TechniqueQuickFunctionsProvider } from "../src/components/result/TechniqueQuickFunctions";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { chooseSelectOption } from "./helpers/select";
import { ShuSuanBoard } from "../src/renderers/ShuSuanBoard";

const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "male" };
const result = {
  dateStr: params.date, timeStr: params.time, gender: "男", timezoneText: "UTC+8", snapshot: "鬼谷快照",
  pillars: [
    { key: "year", label: "年柱", ganzhi: "己巳" }, { key: "month", label: "月柱", ganzhi: "丁丑" },
    { key: "day", label: "日柱", ganzhi: "丙寅" }, { key: "hour", label: "时柱", ganzhi: "甲午" },
  ],
  fendjing: { twoGanKey: "己甲", yearStem: "己", hourStem: "甲", stemOverride: false,
    minggeName: "池长双莲格", minggeText: "本盘格文", judgment: "本盘判断", dataSize: 100,
    sections: { foundation: "本盘基业", siblings: "本盘兄弟", conduct: "本盘行藏", marriage: "本盘婚姻", children: "本盘子息", harvest: "本盘收成" } },
  sections: [
    { title: "起盘", rows: [{ label: "性别", value: "男" }] },
    { title: "四柱", rows: [{ label: "年柱", value: "己巳" }] },
    { title: "两头钳", rows: [{ label: "两头钳", value: "己甲" }] },
    { title: "命格", rows: [{ label: "格文", value: "本盘格文" }] },
    { title: "判断", rows: [{ label: "判断", value: "本盘判断" }] },
    { title: "六段断语", rows: [{ label: "基业", value: "本盘基业" }] },
  ],
};

describe("鬼谷分定经工作台", () => {
  it("以同一张真实盘显示判断、六部和信息页签，顶部快捷栏同步切换", () => {
    render(<TechniqueQuickFunctionsProvider kind="fendjing"><ShuSuanBoard chart={{ kind: "fendjing", params, result }} /></TechniqueQuickFunctionsProvider>);
    const board = screen.getByLabelText("鬼谷分定经盘面");
    expect(board).toHaveTextContent("己甲");
    expect(board).toHaveTextContent("本盘判断");
    expect(board).toHaveTextContent("本盘基业");
    const info = screen.getByLabelText("数算信息");
    fireEvent.click(within(screen.getByRole("group", { name: "鬼谷分定经快捷功能" })).getByRole("button", { name: "断语" }));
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
    expect(screen.getByText(/鬼谷分定经原生结果未取数/)).toBeVisible();
    expect(screen.queryByText("池长双莲格")).toBeNull();
    expect(within(screen.getByLabelText("数算信息")).getAllByRole("tab").map(tab => tab.textContent)).toEqual(["概览"]);
  });

  it("只为结果实际存在的段落提供页签", () => {
    render(<ShuSuanBoard chart={{kind:"fendjing",params,result:{...result,sections:[
      {title:"起盘",rows:[{label:"性别",value:"男"}]},
      {title:"判断",rows:[{label:"判断",value:"实际判断"}]},
    ]}}} />);
    const info=screen.getByLabelText("数算信息");
    expect(within(info).getAllByRole("tab").map(tab=>tab.textContent)).toEqual(["概览","断语"]);
    fireEvent.click(within(info).getByRole("tab",{name:"断语"}));
    expect(info).toHaveTextContent("实际判断");
  });
});
