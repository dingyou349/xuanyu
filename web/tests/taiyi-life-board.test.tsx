import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TaiyiLifeBoard } from "../src/renderers/taiyi/TaiyiLifeBoard";
import { TaiYiNativeBoard } from "../src/renderers/taiyi/TaiYiNativeBoard";
import { computeTaiyiPan } from "../src/platform/taiyi/compute";
import { chooseSelectOption } from "./helpers/select";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.removeItem("horosa.taiyi.settings.v1"); });

const lifePan = {
  options: { sexLabel: "男" }, zhao: "乾造", kook: { text: "陽遁十八局" },
  sections: [
    { title: "命法", rows: [
      { label: "命宫", sourceKey: "安命宮", value: "戌" },
      { label: "身宫", sourceKey: "安身宮", value: "寅" },
      { label: "飞禄", sourceKey: "飛祿", value: "午" },
      { label: "飞马", sourceKey: "飛馬", value: "亥" },
      { label: "黑符", sourceKey: "黑符", value: "寅" },
      { label: "年卦", sourceKey: "年卦", value: "臨䷒" },
      { label: "月卦", sourceKey: "月卦", value: "遯䷠" },
    ] },
    { title: "命宫行限", rows: [
      { label: "十二命宫", sourceKey: "十二命宮排列", value: "戌命宮、亥兄弟、子妻妾、丑子孫、寅財帛、卯田宅、辰官祿、巳奴僕、午疾厄、未福德、申相貌、酉父母" },
    ] },
  ],
  branch12: [
    { branch: "子", items: ["始击", "客参"] },
    { branch: "寅", items: ["太乙"] },
    { branch: "戌", items: ["文昌"] },
  ],
};

describe("太乙十二宫命法盘", () => {
  it("按后端返回的十二命宫、命身、落神和飞禄飞马黑符绘制", () => {
    const { container } = render(<TaiyiLifeBoard pan={lifePan} />);
    expect(screen.getByRole("img", { name: "太乙十二宫命法盘" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "太乙十二宫命法盘" })).toHaveAccessibleDescription(/戌、命宮、文昌/);
    expect(container.querySelectorAll("[data-life-branch]")).toHaveLength(12);
    const cell = (zhi: string) => container.querySelector(`[data-life-branch="${zhi}"]`) as SVGElement;
    expect(cell("戌")).toHaveTextContent("命宮");
    expect(cell("戌")).toHaveTextContent("戌·命");
    expect(cell("戌")).toHaveTextContent("文昌");
    expect(cell("寅")).toHaveTextContent("寅·身");
    expect(cell("寅")).toHaveTextContent("符");
    expect(cell("午")).toHaveTextContent("禄");
    expect(cell("亥")).toHaveTextContent("马");
    expect(screen.getByText("乾造 · 男")).toBeInTheDocument();
    expect(screen.getByText(/命宫 戌\s+身宫 寅/, { selector: "tspan" })).toBeInTheDocument();
    expect(screen.getByText(/年卦 臨䷒\s+月卦 遯䷠/, { selector: "tspan" })).toBeInTheDocument();
    expect(cell("巳").querySelector("rect")).toHaveAttribute("x", "0");
    expect(cell("巳").querySelector("rect")).toHaveAttribute("y", "0");
    expect(cell("亥").querySelector("rect")).toHaveAttribute("x", "540");
    expect(cell("亥").querySelector("rect")).toHaveAttribute("y", "540");
  });

  it("缺少命宫排列时说明未取数，不把基础圆盘冒充命法盘", () => {
    render(<TaiyiLifeBoard pan={{ kook: { text: "时计基盘" } }} />);
    expect(screen.getByRole("status")).toHaveTextContent("命法盘数据未取到");
    expect(screen.queryByRole("img", { name: "太乙十二宫命法盘" })).toBeNull();
  });

  it("工作台从命法后端结果切换为时计圆盘", async () => {
    const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, style: 5, tn: 0 };
    const base = computeTaiyiPan(params).pan;
    vi.stubGlobal("fetch", async (_input: string, init?: RequestInit) => {
      const request = init?.body ? JSON.parse(String(init.body)) : {};
      const result = request.params?.options?.style === 5 ? { ...base, ...lifePan } : base;
      return Response.json({ kind: "taiyi", result });
    });
    render(<TaiYiNativeBoard chart={{ kind: "taiyi", params }} />);
    const life = await screen.findByRole("img", { name: "太乙十二宫命法盘" });
    expect(life).toHaveAccessibleDescription(/戌、命宮、文昌/);
    expect(screen.getByRole("tab", { name: "命法" })).toBeVisible();
    expect(screen.queryByRole("tab", { name: "八门" })).toBeNull();
    const quick = within(screen.getByRole("region", { name: "命身速览" }));
    expect(quick.getAllByRole("definition").map(value => value.textContent)).toEqual(["戌", "寅"]);
    fireEvent.click(screen.getByRole("tab", { name: "命法" }));
    const hexagrams = within(screen.getByRole("region", { name: "命卦" }));
    expect(hexagrams.getAllByRole("definition").map(value => value.textContent)).toEqual(["臨䷒", "遯䷠"]);
    const limits = within(screen.getByRole("region", { name: "命宫行限" }));
    expect(limits.getAllByRole("listitem").map(item => item.textContent)).toEqual(lifePan.sections[1].rows[0].value.split("、"));
    chooseSelectOption("太乙计类", "时计太乙");
    expect(screen.queryByRole("img", { name: "太乙十二宫命法盘" })).toBeNull();
    expect(screen.getByRole("img", { name: "太乙十六宫式盘" })).toBeVisible();
    expect(screen.queryByRole("tab", { name: "命法" })).toBeNull();
  });
});
