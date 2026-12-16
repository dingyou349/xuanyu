import { chooseSelectOption } from "./helpers/select";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ShuSuanBoard } from "../src/renderers/shusuan/ShuSuanBoard";

const chart = (date = "1990-01-01") => ({
  kind: "tieban", name: "合成案例", params: { date, time: "12:00:00", zone: "+08:00", gender: "female" }, result: {},
});

afterEach(() => localStorage.removeItem("xuanyu.shusuan.settings.v1"));

describe("主铁板参考选项", () => {
  it("主盘提交四项亲属年份直到 16799，并允许清空", () => {
    const calculate = vi.fn();
    render(<ShuSuanBoard chart={chart()} onRecalculate={calculate} />);
    for (const [label, year] of [["父亲生年", "10000"], ["父亲卒年", "16799"], ["母亲生年", "10000"], ["母亲卒年", "16799"]]) {
      const input = screen.getByLabelText(label);
      expect(input).toHaveAttribute("max", "16799");
      fireEvent.change(input, { target: { value: year } });
    }
    const submit = screen.getByRole("button", { name: "起盘" });
    fireEvent.click(submit);
    expect(calculate).toHaveBeenLastCalledWith(expect.objectContaining({ options: expect.objectContaining({
      fatherBirthYear: 10000, fatherDeathYear: 16799, motherBirthYear: 10000, motherDeathYear: 16799,
    }) }));

    fireEvent.change(screen.getByLabelText("父亲生年"), { target: { value: "" } });
    fireEvent.click(submit);
    expect(calculate.mock.lastCall?.[0].options).not.toHaveProperty("fatherBirthYear");
  });

  it("同一盘的回包保留新的佐证草稿，载入另一盘时读取新资料", () => {
    const calculate = vi.fn();
    const first = chart();
    const { rerender } = render(<ShuSuanBoard chart={first} onRecalculate={calculate} resultViewIdentity={1} />);
    fireEvent.change(screen.getByLabelText("父亲生年"), { target: { value: "10000" } });
    fireEvent.change(screen.getByLabelText("母亲生年"), { target: { value: "16799" } });

    const earlier = { ...first, id: "result-1", params: { ...first.params, options: { fatherBirthYear: 10000 } } };
    rerender(<ShuSuanBoard chart={earlier} onRecalculate={calculate} resultViewIdentity={1} />);
    expect(screen.getByLabelText("母亲生年")).toHaveValue(16799);
    fireEvent.click(screen.getByRole("button", { name: "起盘" }));
    expect(calculate).toHaveBeenLastCalledWith(expect.objectContaining({ options: expect.objectContaining({
      fatherBirthYear: 10000, motherBirthYear: 16799,
    }) }));

    const next = { ...first, id: "result-2", params: { ...first.params, options: { motherBirthYear: 1962 } } };
    rerender(<ShuSuanBoard chart={next} onRecalculate={calculate} resultViewIdentity={2} />);
    expect(screen.getByLabelText("父亲生年")).toHaveValue(null);
    expect(screen.getByLabelText("母亲生年")).toHaveValue(1962);
  });

  it("算盘法禁用父母生卒年，切回扣入法时保留先前输入", () => {
    render(<ShuSuanBoard chart={chart()} />);
    fireEvent.change(screen.getByLabelText("父亲生年"), {target:{value:"1960"}});
    chooseSelectOption("核心演算法", /算盘打数/);
    for (const label of ["父亲生年", "父亲卒年", "母亲生年", "母亲卒年"]) {
      expect(screen.getByLabelText(label)).toBeDisabled();
    }
    expect(screen.getByLabelText("兄弟信息")).toBeEnabled();
    chooseSelectOption("核心演算法", /扣入法/);
    expect(screen.getByLabelText("父亲生年")).toBeEnabled();
    expect(screen.getByLabelText("父亲生年")).toHaveValue(1960);
  });
  it("完整佐证、0岁起运与12步大运随主算法提交，中文二刻实际进入框架", async () => {
    const calculate=vi.fn();
    render(<ShuSuanBoard chart={chart()} onRecalculate={calculate} />);
    fireEvent.change(screen.getByLabelText("父亲生年"), {target:{value:"1960"}});
    fireEvent.change(screen.getByLabelText("兄弟信息"), {target:{value:"兄弟二人"}});
    fireEvent.change(screen.getByLabelText("婚姻状况"), {target:{value:"已婚"}});
    fireEvent.change(screen.getByLabelText("子女信息"), {target:{value:"一子一女"}});
    fireEvent.change(screen.getByLabelText("起运年龄"), {target:{value:"0"}});
    fireEvent.change(screen.getByLabelText("大运步数"), {target:{value:"12"}});
    chooseSelectOption("核心演算法",/算盘打数/);
    chooseSelectOption("刻数","二刻");
    expect(screen.getByLabelText("铁板神数框架层")).toHaveTextContent("全日第50刻");
    expect(screen.queryByText(/流年条文（108 年全）/)).toBeNull();
    fireEvent.click(screen.getByRole("button",{name:"起盘"}));
    expect(calculate).toHaveBeenLastCalledWith(expect.objectContaining({options:expect.objectContaining({method:"suanpan",startAge:0,dayunSteps:12,fatherBirthYear:1960,siblingsInfo:"兄弟二人",maritalStatus:"已婚",childrenInfo:"一子一女"})}));
  });
  it("十二刻斗宫开放第十二刻并显示上分和过房标记", async () => {
    render(<ShuSuanBoard chart={chart()} />);
    chooseSelectOption("刻制","十二刻斗宫");
    chooseSelectOption("刻数","十二刻");
    chooseSelectOption("双胞胎分","上分");
    fireEvent.click(screen.getByRole("switch",{name:"过房 / 养子"}));
    expect(screen.getByLabelText("铁板神数框架层")).toHaveTextContent("十二刻");
    expect(screen.getByLabelText("铁板神数框架层")).toHaveTextContent("上分");
    expect(screen.getByLabelText("铁板神数框架层")).toHaveTextContent("过房对条");
  });
});

it("恢复主铁板完整框架设置并随起盘保留逐盘标记", () => {
 const onRecalculate=vi.fn();
 render(<ShuSuanBoard chart={{...chart(),params:{...chart().params,options:{method:"suanpan",tiebanSchool:"north",tiebanKeSystem:"dou12",tiebanKe:12,tiebanTwinFen:"shang",tiebanGuofang:true}}}} onRecalculate={onRecalculate} />);
 expect(screen.getByRole("combobox",{name:"流派说明"})).toHaveTextContent("北派");
 expect(screen.getByRole("combobox",{name:"刻制"})).toHaveTextContent("十二刻斗宫");
 expect(screen.getByRole("combobox",{name:"刻数"})).toHaveTextContent("十二刻");
 expect(screen.getByLabelText("铁板神数框架层")).toHaveTextContent("上分");
 expect(screen.getByLabelText("铁板神数框架层")).toHaveTextContent("过房对条");
 fireEvent.click(screen.getByRole("button",{name:"起盘"}));
 expect(onRecalculate).toHaveBeenLastCalledWith(expect.objectContaining({options:expect.objectContaining({tiebanKe:12,tiebanSchool:"north",tiebanKeSystem:"dou12",tiebanTwinFen:"shang",tiebanGuofang:true})}));
});
