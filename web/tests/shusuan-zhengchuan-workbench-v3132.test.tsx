import { chooseSelectOption } from "./helpers/select";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ShuSuanBoard } from "../src/renderers/ShuSuanBoard";
import { __resetTechniqueSnapshots, loadTechniqueSnapshot, techniqueSnapshotMatchesChart } from "../src/ai/techniqueSnapshots";

const chart = {
  kind: "zhengchuan",
  params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "male" },
  result: {},
};

afterEach(() => { cleanup(); __resetTechniqueSnapshots(); localStorage.removeItem("horosa.shusuan.settings.v1"); });

describe("神数正传参考工作台", () => {
  it("默认展示铁板正传的真实起数、本命条文与完整流年", async () => {
    render(<ShuSuanBoard chart={chart} />);
    expect(screen.getByRole("combobox", { name: "正传流派" })).toHaveTextContent("铁板神数");
    expect(screen.queryByRole("combobox", { name: "刻数" })).toBeNull();
    const board = screen.getByLabelText("神数正传盘面");
    expect(board).toHaveTextContent("己巳");
    expect(board).toHaveTextContent("本命推算流程");
    expect(board).toHaveTextContent("905");
    expect(await screen.findByText("慷慨熱心腸,為人無鄙吝")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "流年 108" }));
    const years = screen.getByLabelText("铁板流年条文");
    expect(within(years).getAllByRole("listitem")).toHaveLength(108);
  });

  it("求测时辰更新当前结果，缺失生辰时不保留上一张盘", () => {
    const view = render(<ShuSuanBoard chart={chart} />);
    const input = screen.getByLabelText("求测时辰（干支，留空取本人时柱）");
    fireEvent.change(input, { target: { value: "甲子" } });
    expect(screen.getByLabelText("神数正传盘面")).toHaveTextContent("求测时辰 甲子");
    view.rerender(<ShuSuanBoard chart={{ ...chart, params: {} }} />);
    expect(screen.getByLabelText("神数正传盘面")).toHaveTextContent("未取数");
    expect(screen.getByLabelText("神数正传盘面")).not.toHaveTextContent("905");
  });

  it("铁板快照只与实际保存的正传选项相匹配", async () => {
    const saved = { ...chart, params: { ...chart.params, options: {
      zhengchuanSchool: 'tieban', zhengchuanAskGz: '乙丑', zhengchuanFatherAge: '27',
    } } };
    const view = render(<ShuSuanBoard chart={saved} />);
    await waitFor(() => expect(loadTechniqueSnapshot('zhengchuan')?.content).toContain('求测时辰：乙丑'));
    expect(techniqueSnapshotMatchesChart(loadTechniqueSnapshot('zhengchuan')!, saved)).toBe(true);

    fireEvent.change(screen.getByLabelText('求测时辰（干支，留空取本人时柱）'), { target: { value: '甲子' } });
    await waitFor(() => expect(loadTechniqueSnapshot('zhengchuan')?.content).toContain('求测时辰：甲子'));
    expect(techniqueSnapshotMatchesChart(loadTechniqueSnapshot('zhengchuan')!, saved)).toBe(false);
    const updated = { ...saved, params: { ...saved.params, options: { ...saved.params.options, zhengchuanAskGz: '甲子' } } };
    view.rerender(<ShuSuanBoard chart={updated} />);
    await waitFor(() => expect(techniqueSnapshotMatchesChart(loadTechniqueSnapshot('zhengchuan')!, updated)).toBe(true));
  });
});

it("未按起盘也保留当前正传流派，白名单偏好与逐盘查询参数分开", async () => {
 const publish=vi.fn();
 const view=render(<ShuSuanBoard chart={chart} onWorkspaceOptionsChange={publish} />);
 fireEvent.change(screen.getByLabelText("求测时辰（干支，留空取本人时柱）"),{target:{value:"甲子"}});
 chooseSelectOption("正传流派","铁算心易（查询）");
 await waitFor(()=>expect(publish).toHaveBeenLastCalledWith(expect.objectContaining({zhengchuanSchool:"xinyi",zhengchuanAskGz:"甲子"})));
 const pref=JSON.parse(localStorage.getItem("horosa.shusuan.settings.v1") || "{}");
 expect(pref.values.zhengchuanSchool).toBe("xinyi");
 expect(pref.values).not.toHaveProperty("zhengchuanAskGz");
 expect(pref.values).not.toHaveProperty("zhengchuanFatherAge");
 view.unmount();
 const restored=render(<ShuSuanBoard chart={chart} />);
 expect(screen.getByRole("combobox",{name:"正传流派"})).toHaveTextContent("铁算心易");
 restored.unmount();
 render(<ShuSuanBoard chart={{...chart,params:{...chart.params,options:{zhengchuanSchool:"shaozi",zhengchuanFatherAge:"30"}}}} />);
 expect(screen.getByRole("combobox",{name:"正传流派"})).toHaveTextContent("邵子神数");
});
