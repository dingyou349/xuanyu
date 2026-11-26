import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { ShuSuanBoard } from "../src/renderers/ShuSuanBoard";
import { chooseSelectOption } from "./helpers/select";

const chart = { kind: "zhengchuan", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "male" }, result: {} };
afterEach(() => { cleanup(); localStorage.removeItem("horosa.shusuan.settings.v1"); });

describe("神数正传 · 六亲", () => {
  it("按同一生辰显示参考端的属相、妻姓推算和玄机卦", () => {
    render(<ShuSuanBoard chart={chart} />);
    chooseSelectOption("正传流派", "六亲属相姓氏断");
    const board = screen.getByLabelText("神数正传盘面");
    expect(board).toHaveTextContent("己巳");
    expect(board).toHaveTextContent("丁卯");
    expect(board).toHaveTextContent("辛未");
    expect(board).toHaveTextContent("2239");
    expect(board).toHaveTextContent("3 爻动");
    expect(screen.getByLabelText("数算信息")).toHaveTextContent("属 兔");
    fireEvent.click(screen.getByRole("tab", { name: "妻室姓氏" }));
    expect(screen.getByLabelText("数算信息")).toHaveTextContent("本格不推");
    fireEvent.click(screen.getByRole("tab", { name: "玄机卦" }));
    expect(screen.getByLabelText("数算信息")).toHaveTextContent("申");
  });

  it("演算时辰与天象联动，不影响出生时支；日期变为空后停用旧盘", () => {
    const view = render(<ShuSuanBoard chart={chart} />);
    chooseSelectOption("正传流派", "六亲属相姓氏断");
    chooseSelectOption("演算时辰（留空取本人时支）", "子 时（昼夜·地四象）");
    const board = screen.getByLabelText("神数正传盘面");
    expect(board).toHaveTextContent("子 时逢「明」");
    expect(board).toHaveTextContent("4 爻动");
    chooseSelectOption("演算时天象", "晦（无月光）");
    expect(board).toHaveTextContent("子 时逢「晦」");
    expect(within(board).getByLabelText("四柱")).toHaveTextContent("甲午");
    view.rerender(<ShuSuanBoard chart={{ ...chart, params: { ...chart.params, date: "" } }} />);
    expect(board).toHaveTextContent("未取数");
    expect(board).not.toHaveTextContent("2239");
  });
});
