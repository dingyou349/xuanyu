import { TechniqueQuickFunctionsProvider } from "../src/components/workbench/TechniqueQuickFunctions";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { ShuSuanBoard } from "../src/renderers/shusuan/ShuSuanBoard";
import { DadingOptions } from "../src/renderers/shusuan/DadingOptions";
import { chooseSelectOption } from "./helpers/select";

const chart = { kind: "zhengchuan", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "male" }, result: {} };
afterEach(() => { cleanup(); localStorage.removeItem("xuanyu.shusuan.settings.v1"); });

describe("神数正传 · 大定", () => {
  it("按参考默认回落本命四柱和 40 岁，并展示七位及死月扫描", () => {
    render(<ShuSuanBoard chart={chart} />);
    chooseSelectOption("正传流派", "大定神数");
    const board = screen.getByLabelText("神数正传盘面");
    expect(board).toHaveTextContent("虚岁暂按 40 岁");
    expect(board).toHaveTextContent("七位策积126");
    expect(board).toHaveTextContent("8月 癸酉");
    expect(within(screen.getByLabelText("大定七位策数")).getAllByRole("listitem")).toHaveLength(7);
    fireEvent.click(screen.getByRole("tab", { name: "死月扫描" }));
    expect(screen.getByLabelText("大定死月扫描")).toHaveTextContent("32×7=224");
  });

  it("所推之年自动派生三运，手订值参与计算，缺少生辰不保留旧盘", () => {
    const view = render(<ShuSuanBoard chart={chart} />);
    chooseSelectOption("正传流派", "大定神数");
    fireEvent.change(screen.getByLabelText("所推流年（余者自出）"), { target: { value: "2026" } });
    const board = screen.getByLabelText("神数正传盘面");
    expect(board).toHaveTextContent("37");
    expect(board).toHaveTextContent("癸酉");
    expect(board).toHaveTextContent("丁巳");
    expect(board).toHaveTextContent("丙午");
    expect(board).toHaveTextContent("七位策积118");
    fireEvent.click(screen.getByRole("button", { name: "手订七位" }));
    fireEvent.change(screen.getByLabelText("虚岁（留空自出）"), { target: { value: "38" } });
    expect(board).toHaveTextContent("118+38×17");
    fireEvent.change(screen.getByLabelText("大运（干支）"), { target: { value: "甲丑" } });
    expect(board).toHaveTextContent("干支");
    expect(board).not.toHaveTextContent("118+38×17");
    view.rerender(<ShuSuanBoard chart={{ ...chart, params: {} }} />);
    expect(screen.getByLabelText("神数正传盘面")).toHaveTextContent("暂无数据");
  });

  it("没有命中死月时不提供无内容的扫描页签", () => {
    render(<TechniqueQuickFunctionsProvider kind="zhengchuan"><ShuSuanBoard chart={{ ...chart, params: { ...chart.params, date: "2019-01-15" } }} /></TechniqueQuickFunctionsProvider>);
    chooseSelectOption("正传流派", "大定神数");
    expect(screen.getByLabelText("神数正传盘面")).toHaveTextContent("未至尽数");
    expect(screen.queryByRole("tab", { name: "死月扫描" })).toBeNull();
    expect(within(screen.getByRole("group", { name: "神数正传快捷功能" })).queryByText("死月扫描")).toBeNull();
  });

  it("当前出生日期变为空时停用旧盘", () => {
    const view = render(<ShuSuanBoard chart={chart} />);
    chooseSelectOption("正传流派", "大定神数");
    view.rerender(<ShuSuanBoard chart={{ ...chart, params: { ...chart.params, date: "" } }} />);
    expect(screen.getByLabelText("神数正传盘面")).toHaveTextContent("暂无数据");
    expect(screen.queryByLabelText("大定七位策数")).toBeNull();
  });

  it("按出生年限制所推流年与虚岁，保留旧盘越界值并提示修正", () => {
    const saved = { ...chart, params: { ...chart.params, options: {
      zhengchuanSchool: "dading", zhengchuanDadingYear: "1989", zhengchuanDadingAge: "121",
    } } };
    render(<ShuSuanBoard chart={saved} />);
    const year = screen.getByLabelText("所推流年（余者自出）") as HTMLInputElement;
    expect(year).toHaveAttribute("min", "1990");
    expect(year).toHaveAttribute("max", "2110");
    expect(year).toHaveValue(1989);
    const board = screen.getByLabelText("神数正传盘面");
    expect(board).toHaveTextContent("所推流年应为 1990 至 2110 的整数");
    expect(screen.queryByLabelText("大定七位策数")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "手订七位" }));
    const age = screen.getByLabelText("虚岁（留空自出）") as HTMLInputElement;
    expect(age).toHaveAttribute("min", "1");
    expect(age).toHaveAttribute("max", "120");
    expect(age).toHaveValue(121);
    fireEvent.change(year, { target: { value: "2026" } });
    expect(board).toHaveTextContent("虚岁应为 1 至 120 的整数");
    fireEvent.change(age, { target: { value: "120" } });
    expect(board).toHaveTextContent("所推之年 · 2026");
    fireEvent.change(year, { target: { value: "2111" } });
    expect(board).toHaveTextContent("所推流年应为 1990 至 2110 的整数");
    expect(screen.queryByLabelText("大定七位策数")).toBeNull();
  });

  it("所推年上界按民用出生年加 120，不把跨过 9999 的年份截断", () => {
    render(<DadingOptions birthDate="9999-01-01" settings={{ year: "", age: "", dayun: "", xiaoyun: "", suijun: "" }} setSettings={() => {}} />);
    expect(screen.getByLabelText("所推流年（余者自出）")).toHaveAttribute("min", "9999");
    expect(screen.getByLabelText("所推流年（余者自出）")).toHaveAttribute("max", "10119");
  });
});
