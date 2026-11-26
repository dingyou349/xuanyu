import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ShuSuanBoard } from "../src/renderers/ShuSuanBoard";
import { chooseSelectOption } from "./helpers/select";

const chart = { kind: "zhengchuan", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "male" }, result: {} };
afterEach(() => { cleanup(); localStorage.removeItem("horosa.shusuan.settings.v1"); });

describe("神数正传 · 铁算心易", () => {
  it("按参考查询表展示八刻、项目和性情，选择项与所得同步", () => {
    render(<ShuSuanBoard chart={chart} />);
    chooseSelectOption("正传流派", "铁算心易（查询）");
    const board = screen.getByLabelText("神数正传盘面");
    expect(board).toHaveTextContent("本支条文库古籍未载");
    expect(board).toHaveTextContent("2733");
    expect(board).toHaveTextContent("3138、3020");
    expect(screen.getByLabelText("数算信息")).toHaveTextContent("一刻 × 乾");
    chooseSelectOption("查询项目", "官祿");
    fireEvent.click(screen.getByRole("tab", { name: "官祿项" }));
    expect(screen.getByLabelText("数算信息")).toHaveTextContent("2423");
    expect(screen.getByLabelText("数算信息")).toHaveTextContent("× 2404、●○ 2423");
    fireEvent.click(screen.getByRole("radio", { name: "女命" }));
    expect(screen.getByLabelText("数算信息")).toHaveTextContent("2404");
  });

  it("查询层不依赖生辰，可切换刻宫和性情余数", () => {
    render(<ShuSuanBoard chart={{ ...chart, params: {} }} />);
    chooseSelectOption("正传流派", "铁算心易（查询）");
    chooseSelectOption("刻数", "二刻");
    chooseSelectOption("八宫", "兌");
    expect(screen.getByLabelText("数算信息")).toHaveTextContent("二刻 × 兌");
    expect(screen.getByLabelText("数算信息")).toHaveTextContent("困");
    chooseSelectOption("性情项 · 余数", "2");
    fireEvent.click(screen.getByRole("tab", { name: "性情项" }));
    expect(screen.getByLabelText("数算信息")).toHaveTextContent("3004、3443");
  });
});
