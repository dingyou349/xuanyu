import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import natal from "../../rust/horosa-shusuan/test-data/shusuan-shaozi-natal-original-oracle.json";
import source from "../../rust/horosa-shusuan/test-data/shusuan-shaozi-natal-static-source.json";
import { chooseSelectOption } from "./helpers/select";

const bridge = vi.hoisted(() => ({ invokeChartRpc: vi.fn() }));
vi.mock("../src/platform/tauriBridge", () => ({ invokeChartRpc: bridge.invokeChartRpc }));
import { ShuSuanBoard } from "../src/renderers/ShuSuanBoard";
import { ShaoziZhengchuanWorkbench } from "../src/renderers/shusuan/ShaoziZhengchuanWorkbench";

const sample = natal.cases[0]!;
const texts = source.verses as Record<string, string>;
const envelope = (reading: any, input = sample.request) => ({ ResultCode: 0, Result: { reading: { ...reading, input }, completeShusuanReportAvailable: false,
  verses: Object.fromEntries(["性情", "祖业", "财运", "职业"].map(key => {
    const num = reading.benming?.[key]?.num ?? null;
    return [key, { num, text: num === null ? null : texts[String(num)] ?? null }];
  })) } });
const chart = { kind: "zhengchuan", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "male" }, result: {} };

beforeEach(() => bridge.invokeChartRpc.mockImplementation((_action, { params }) => Promise.resolve(envelope(sample.expected, params))));
afterEach(() => { cleanup(); vi.resetAllMocks(); });

describe("神数正传 · 邵子", () => {
  it("切换流派后自动使用当前历法与参考默认父母年龄，并显示实际条文和装卦", async () => {
    render(<ShuSuanBoard chart={chart} />);
    chooseSelectOption("正传流派", "邵子神数");
    await waitFor(() => expect(bridge.invokeChartRpc).toHaveBeenCalledWith("shusuan/shaozi-natal", { params: expect.objectContaining({
      pillars: ["己巳", "丙子", "丙寅", "甲午"], gender: "男", fatherAge: 27, motherAge: 26, yuan: "zhong",
    }) }));
    expect(await screen.findByText(texts[String((sample.expected as any).benming.性情.num)]!)).toBeInTheDocument();
    expect(screen.getByLabelText("神数正传盘面")).toHaveTextContent("上卦31 ÷ 9 余 4 → 離");
    fireEvent.click(screen.getByRole("tab", { name: "装卦" }));
    expect(screen.getByLabelText("邵子正传装卦")).toHaveTextContent("庚子");
  });

  it("快速改变父龄时丢弃旧请求，空值时不展示上一盘", async () => {
    const resolveOld: Array<(value: unknown) => void> = [];
    bridge.invokeChartRpc.mockImplementation((_action, { params }) => params.fatherAge === 27
      ? new Promise(resolve => { resolveOld.push(resolve); }) : Promise.resolve(envelope(sample.expected, params)));
    render(<ShuSuanBoard chart={chart} />);
    chooseSelectOption("正传流派", "邵子神数");
    await waitFor(() => expect(resolveOld.length).toBeGreaterThan(0));
    fireEvent.change(screen.getByLabelText("父生我时年龄"), { target: { value: "28" } });
    await waitFor(() => expect(bridge.invokeChartRpc).toHaveBeenLastCalledWith("shusuan/shaozi-natal", { params: expect.objectContaining({ fatherAge: 28 }) }));
    await screen.findByText(texts[String((sample.expected as any).benming.性情.num)]!);
    resolveOld.forEach(resolve => resolve(envelope({ ...sample.expected, xianTian: { ...sample.expected.xianTian, gua: { ...(sample.expected as any).xianTian.gua, name: "旧盘" } } }, sample.request)));
    await waitFor(() => expect(screen.getByLabelText("神数正传盘面")).not.toHaveTextContent("旧盘"));
    fireEvent.change(screen.getByLabelText("父生我时年龄"), { target: { value: "" } });
    expect(screen.getByLabelText("神数正传盘面")).toHaveTextContent("父母年龄");
    expect(screen.queryByText(texts[String((sample.expected as any).benming.性情.num)]!)).toBeNull();
  });

  it("拒绝与当前输入不一致的后端结果", async () => {
    bridge.invokeChartRpc.mockResolvedValueOnce(envelope(sample.expected));
    render(<ShuSuanBoard chart={chart} />);
    chooseSelectOption("正传流派", "邵子神数");
    expect(await screen.findByRole("alert")).toHaveTextContent("输入不一致");
    expect(screen.queryByText(texts[String((sample.expected as any).benming.性情.num)]!)).toBeNull();
  });

  it("父母年龄超出 12 至 99 时不发送计算，改正后使用边界值计算", async () => {
    const calendar = { complete: true, error: "", zoneDefaulted: false,
      pillars: { year: "己巳", month: "丙子", day: "丙寅", hour: "甲午" },
      lunar: { month: 12, day: 5, leap: false } };
    const props = { calendar, gender: "male" as const, yuan: "zhong", activeTab: "benming", setActiveTab: () => {}, chart };
    const view = render(<ShaoziZhengchuanWorkbench {...props} fatherAge="11" motherAge="100" />);
    expect(screen.getByLabelText("神数正传盘面")).toHaveTextContent("父母年龄须为 12 至 99 的整数");
    expect(bridge.invokeChartRpc).not.toHaveBeenCalled();
    view.rerender(<ShaoziZhengchuanWorkbench {...props} fatherAge="12" motherAge="99" />);
    await waitFor(() => expect(bridge.invokeChartRpc).toHaveBeenCalledWith("shusuan/shaozi-natal", {
      params: expect.objectContaining({ fatherAge: 12, motherAge: 99 }),
    }));
    bridge.invokeChartRpc.mockClear();
    view.rerender(<ShaoziZhengchuanWorkbench {...props} fatherAge="12" motherAge="99" yuan="invalid" />);
    expect(screen.getByLabelText("神数正传盘面")).toHaveTextContent("请选择有效的元运");
    expect(bridge.invokeChartRpc).not.toHaveBeenCalled();
  });
});
