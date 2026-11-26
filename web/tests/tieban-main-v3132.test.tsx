import { chooseSelectOption } from "./helpers/select";
import { TiebanNativePanel } from "../src/renderers/shusuan/TiebanNativePanel";
import { TiebanFrameworkPanel } from "../src/renderers/shusuan/TiebanFrameworkPanel";
import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ShuSuanBoard } from "../src/renderers/ShuSuanBoard";
import { collectMountedAiSnapshots } from "../src/ai/snapshotRegistry";

const native = vi.hoisted(() => vi.fn());
vi.mock("../src/platform/tauriBridge", async (importOriginal) => ({
  ...await importOriginal<any>(), invokeUniversalBackendRpc: native,
}));
const chart = (date = "1990-01-01") => ({
  kind: "tieban", name: "合成案例", params: { date, time: "12:00:00", zone: "+08:00", gender: "female" }, result: {},
});
const result = (marker: string) => ({ ResultCode: 0, Result: { snapshot: `铁板 ${marker}`, sections: [
  { title: "命身刻分", rows: [{ label: "刻", value: `刻 ${marker}` }] },
  { title: "六亲佐证", rows: [{ label: "父亲生年", value: "1960" }] },
  { title: "紫微安星", rows: [{ label: "紫微", value: `星 ${marker}` }] },
] } });
function deferred() {
  let resolve!: (value: any) => void;
  const promise = new Promise((yes) => { resolve = yes; });
  return { promise, resolve };
}

beforeEach(() => native.mockReset());
afterEach(() => localStorage.removeItem("horosa.shusuan.settings.v1"));

describe("铁板专用RPC兼容 · 六亲佐证与紫微安星", () => {
  it("以真实输入计算，核心和宫位展示同一结果", async () => {
    native.mockResolvedValue(result("本盘"));
    render(<LegacyTiebanRpc chart={chart()} />);
    expect(screen.getByLabelText("铁板神数框架层")).toBeTruthy();
    const panel = screen.getByLabelText("铁板主盘");
    expect(native).not.toHaveBeenCalled();
    fireEvent.change(within(panel).getByLabelText("父亲生年"), { target: { value: "1960" } });
    fireEvent.click(within(panel).getByRole("button", { name: "计算铁板主盘" }));
    expect(await within(panel).findByText("刻 本盘")).toBeTruthy();
    await waitFor(() => expect(collectMountedAiSnapshots().find((item) => item.id === "tieban.main")?.text).toBe("铁板 本盘"));
    expect(within(panel).getByText("1960")).toBeTruthy();
    expect(native).toHaveBeenCalledWith("mingother/tieban/main", {
      date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "female", fatherBirthYear: 1960,
    });
    fireEvent.click(within(panel).getByRole("tab", { name: "宫位" }));
    expect(within(panel).getByText("星 本盘")).toBeTruthy();
  });

  it("更改输入使旧盘失效，迟到结果不会覆盖新输入", async () => {
    const pending = deferred();
    native.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(result("新盘"));
    render(<LegacyTiebanRpc chart={chart()} />);
    const panel = screen.getByLabelText("铁板主盘");
    fireEvent.click(within(panel).getByRole("button", { name: "计算铁板主盘" }));
    fireEvent.change(within(panel).getByLabelText("母亲生年"), { target: { value: "1962" } });
    await act(async () => { pending.resolve(result("旧盘")); });
    expect(within(panel).queryByText("刻 旧盘")).toBeNull();
    fireEvent.click(within(panel).getByRole("button", { name: "计算铁板主盘" }));
    expect(await within(panel).findByText("刻 新盘")).toBeTruthy();
    fireEvent.change(within(panel).getByLabelText("母亲生年"), { target: { value: "1963" } });
    expect(within(panel).queryByText("刻 新盘")).toBeNull();
    await waitFor(() => expect(collectMountedAiSnapshots().find((item) => item.id === "tieban.main")).toBeUndefined());
  });

  it("宿主重绘不丢失佐证草稿，换人时清空", async () => {
    native.mockResolvedValue(result("甲"));
    const first = chart();
    const view = render(<LegacyTiebanRpc chart={first} />);
    const panel = screen.getByLabelText("铁板主盘");
    fireEvent.change(within(panel).getByLabelText("父亲生年"), { target: { value: "1960" } });
    view.rerender(<LegacyTiebanRpc chart={{ ...first, result: { refreshed: true } }} />);
    expect((within(panel).getByLabelText("父亲生年") as HTMLInputElement).value).toBe("1960");
    fireEvent.click(within(panel).getByRole("button", { name: "计算铁板主盘" }));
    expect(await within(panel).findByText("刻 甲")).toBeTruthy();
    view.rerender(<LegacyTiebanRpc chart={{ ...chart("1992-03-04"), name: "另一位" }} />);
    await waitFor(() => expect((within(panel).getByLabelText("父亲生年") as HTMLInputElement).value).toBe(""));
    expect(within(panel).queryByText("刻 甲")).toBeNull();
  });

  it("缺出生信息及无效年份不请求，失败时保留输入可重试", async () => {
    const view = render(<LegacyTiebanRpc chart={{ ...chart(), params: { ...chart().params, zone: "" } }} />);
    const panel = screen.getByLabelText("铁板主盘");
    fireEvent.click(within(panel).getByRole("button", { name: "计算铁板主盘" }));
    expect(within(panel).getByText(/需要有效的出生日期、时间、时区和性别/)).toBeTruthy();
    expect(native).not.toHaveBeenCalled();
    view.rerender(<LegacyTiebanRpc chart={chart()} />);
    const deathYear = within(panel).getByLabelText("父亲卒年");
    fireEvent.change(deathYear, { target: { value: "16800" } });
    fireEvent.click(within(panel).getByRole("button", { name: "计算铁板主盘" }));
    expect(within(panel).getByText(/年份须在 1 至 16799/)).toBeTruthy();
    expect(native).not.toHaveBeenCalled();
    fireEvent.change(deathYear, { target: { value: "16799" } });
    native.mockRejectedValueOnce(new Error("服务不可达")).mockResolvedValueOnce(result("重试"));
    fireEvent.click(within(panel).getByRole("button", { name: "计算铁板主盘" }));
    expect(await within(panel).findByText(/服务不可达/)).toBeTruthy();
    expect(deathYear).toHaveValue(16799);
    expect(native).toHaveBeenLastCalledWith("mingother/tieban/main", expect.objectContaining({ fatherDeathYear: 16799 }));
    fireEvent.click(within(panel).getByRole("button", { name: "计算铁板主盘" }));
    await waitFor(() => expect(within(panel).getByText("刻 重试")).toBeTruthy());
  });

  it("兼容旧档案中的数字和布尔性别，不把女命当成男命", async () => {
    native.mockResolvedValue(result("档案"));
    const legacy = (gender: unknown) => ({ ...chart(), params: { ...chart().params, gender } });
    const view = render(<LegacyTiebanRpc chart={legacy(0) as any} />);
    const panel = screen.getByLabelText("铁板主盘");
    fireEvent.click(within(panel).getByRole("button", { name: "计算铁板主盘" }));
    await waitFor(() => expect(native).toHaveBeenLastCalledWith("mingother/tieban/main", expect.objectContaining({ gender: "female" })));

    view.rerender(<LegacyTiebanRpc chart={legacy(true) as any} />);
    await waitFor(() => expect(within(panel).queryByText("刻 档案")).toBeNull());
    fireEvent.click(within(panel).getByRole("button", { name: "计算铁板主盘" }));
    await waitFor(() => expect(native).toHaveBeenLastCalledWith("mingother/tieban/main", expect.objectContaining({ gender: "male" })));

    view.rerender(<LegacyTiebanRpc chart={legacy(false) as any} />);
    await waitFor(() => expect(within(panel).queryByText("刻 档案")).toBeNull());
    fireEvent.click(within(panel).getByRole("button", { name: "计算铁板主盘" }));
    await waitFor(() => expect(native).toHaveBeenLastCalledWith("mingother/tieban/main", expect.objectContaining({ gender: "female" })));
  });
});



function LegacyTiebanRpc({chart}: {chart:any}) {
 const p=chart.params || {}; const gender=p.gender === 0 || p.gender === false || p.gender === "female" ? "female" : "male";
 return <><TiebanFrameworkPanel /><TiebanNativePanel chart={chart} date={p.date || ""} time={p.time || ""} zone={p.zone || ""} gender={gender} method="扣入法" keSystem="清八刻" overrides={{}} /></>;
}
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
