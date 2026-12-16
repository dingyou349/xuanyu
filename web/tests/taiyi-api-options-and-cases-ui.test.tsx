import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import fixture from "./fixtures/taiyi-historical-v312.json";
import { computeTaiyiPan } from "../src/platform/taiyi/compute";

const mocks = vi.hoisted(() => ({
  mockArchive: false,
  mockSnapshots: false,
  mockDerivedPanel: false,
  api: vi.fn(),
  saveLocal: vi.fn(),
  snapshot: vi.fn(),
  invalidate: vi.fn(),
}));

vi.mock("../src/api", () => ({ publicApi: mocks.api }));
vi.mock("../src/archive/repository", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/archive/repository")>();
  return {
    ...actual,
    archiveRepository: {
      ...actual.archiveRepository,
      saveLocal: (...args: Parameters<typeof actual.archiveRepository.saveLocal>) =>
        mocks.mockArchive ? mocks.saveLocal(...args) : actual.archiveRepository.saveLocal(...args),
    },
  };
});
vi.mock("../src/ai/techniqueSnapshots", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/ai/techniqueSnapshots")>();
  return {
    ...actual,
    saveTechniqueSnapshot: (...args: any[]) => (mocks.mockSnapshots ? mocks.snapshot(...args) : actual.saveTechniqueSnapshot(...(args as [any, any, any]))),
    invalidateTechniqueSnapshot: (...args: any[]) => (mocks.mockSnapshots ? mocks.invalidate(...args) : actual.invalidateTechniqueSnapshot(...(args as [any]))),
  };
});
vi.mock("../src/renderers/taiyi/TaiYiSourceDerivedPanel", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/renderers/taiyi/TaiYiSourceDerivedPanel")>();
  return {
    ...actual,
    TaiYiSourceDerivedPanel: (props: any) => (mocks.mockDerivedPanel ? null : <actual.TaiYiSourceDerivedPanel {...props} />),
  };
});

import { TaiYiNativeBoard } from "../src/renderers/taiyi/TaiYiNativeBoard";

async function choose(label: string, option: string) {
  fireEvent.click(screen.getByRole("combobox", { name: label }));
  const item = await screen.findByRole("option", { name: option });
  fireEvent.pointerDown(item, { pointerType: "mouse" });
  fireEvent.click(item);
}

describe("太乙真实选项与事盘", () => {
  const params = { ...fixture.cases[0].params, date: "1990-01-01", time: "12:00:00" };
  const base = { ...fixture.cases[0].result, dateStr: "1990-01-01", timeStr: "12:00:00" };
  const game = { ...base, sections: [...base.sections, { title: "博弈", rows: [{ label: "运筹博弈", value: "参考样本均衡值 -1.0809" }] }] };
  const chart = { kind: "taiyi", params };

  beforeEach(() => {
    mocks.mockArchive = true;
    mocks.mockSnapshots = true;
    mocks.mockDerivedPanel = true;
    localStorage.clear();
    mocks.api.mockReset().mockResolvedValue({ result: base });
    mocks.saveLocal.mockReset().mockResolvedValue({ id: "case-id" });
    mocks.snapshot.mockClear();
    mocks.invalidate.mockClear();
  });

  it("八门分布与旺衰按原序逐项排版，宿曜与断事仍取后端原文", async () => {
    render(<TaiYiNativeBoard chart={chart} />);
    await waitFor(() => expect(within(screen.getByLabelText("太乙概览")).getByTestId("taiyi-backend-conclusion")).toBeTruthy());
    fireEvent.click(screen.getByRole("tab", { name: "八门" }));
    const panel = within(screen.getByLabelText("太乙八门"));
    const doors = within(panel.getByRole("region", { name: "八门与八宫" }));
    const stars = within(panel.getByRole("region", { name: "宿曜与金函玉镜" }));
    const sourceRows = base.sections.find((section) => section.title === "八门与宿曜")!.rows;
    for (const { label, value } of sourceRows) {
      const target = ["八门值事", "八门分布", "八宫旺衰"].includes(label) ? doors : stars;
      const definition = target.getByText(label, { exact: true }).parentElement!.querySelector("dd")!;
      if (label === "八门分布" || label === "八宫旺衰") {
        expect(within(definition).getAllByRole("listitem").map((item) => item.textContent)).toEqual(String(value).split("、"));
      } else {
        expect(definition).toHaveTextContent(String(value));
      }
    }
  });

  it("启用博弈后等待同一请求的结果，断法、快照和存案携带实际报告", async () => {
    let finish: (value: unknown) => void = () => {};
    mocks.api.mockResolvedValueOnce({ result: base }).mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    render(<TaiYiNativeBoard chart={chart} />);
    await screen.findByLabelText("太乙概览");
    await choose("太乙博弈", "开启");
    expect(screen.queryByLabelText("太乙概览")).toBeNull();
    expect(mocks.api).toHaveBeenLastCalledWith("/charts/calculate", "POST", expect.objectContaining({
      params: expect.objectContaining({ options: expect.objectContaining({ gameTheory: true }) }),
    }));
    await act(async () => finish({ result: game }));
    fireEvent.click(await screen.findByRole("tab", { name: "断法" }));
    expect(within(screen.getByLabelText("太乙断法页")).getByText("参考样本均衡值 -1.0809")).toBeTruthy();
    await waitFor(() => expect(mocks.snapshot.mock.calls.at(-1)?.[1]).toContain("博弈分析：开启"));
    fireEvent.click(screen.getByRole("button", { name: "保存事盘" }));
    fireEvent.change(screen.getByLabelText("事盘名称"), { target: { value: "太乙测试事盘" } });
    fireEvent.click(screen.getByRole("button", { name: /^保存$/ }));
    await waitFor(() => expect(mocks.saveLocal).toHaveBeenCalledTimes(1));
    const [saved, metadata] = mocks.saveLocal.mock.calls[0];
    expect(saved.params.options.gameTheory).toBe(1);
    expect(saved.result.sections.some((section: any) => section.title === "博弈")).toBe(true);
    expect(metadata.settings.aiSnapshot).toContain("参考样本均衡值 -1.0809");
  });

  it("切换来源盘时忽略迟到结果，旧盘段落不混入新盘", async () => {
    let first: (value: unknown) => void = () => {};
    let second: (value: unknown) => void = () => {};
    mocks.api.mockImplementationOnce(() => new Promise((resolve) => { first = resolve; }))
      .mockImplementationOnce(() => new Promise((resolve) => { second = resolve; }));
    const view = render(<TaiYiNativeBoard chart={{ kind: "taiyi", params: { ...params, date: "-0044-03-15" } }} />);
    view.rerender(<TaiYiNativeBoard chart={{ kind: "taiyi", params: { ...params, date: "10001-03-15" } }} />);
    const next = { ...fixture.cases[2].result, dateStr: "10001-03-15" };
    await act(async () => second({ result: next }));
    await screen.findByLabelText("太乙概览");
    await act(async () => first({ result: fixture.cases[1].result }));
    expect(document.body.textContent).toContain("10001-03-15");
    expect(document.body.textContent).not.toContain("-0044-03-15");
  });

  it("旧事盘缺省选项不继承当前偏好，打开事盘不会改写偏好", async () => {
    localStorage.setItem("horosa.taiyi.settings.v1", JSON.stringify({ v: 1, values: { style: 0, gameTheory: 1, timeBasis: "trueSolar" } }));
    const oldCase = { kind: "taiyi", recordType: "case", params: { ...params, options: {} }, result: base, settings: { schema: "taiyi-case-v1", source: "backend" } };
    render(<TaiYiNativeBoard chart={oldCase} />);
    await screen.findByLabelText("太乙概览");
    expect(screen.getByRole("combobox", { name: "太乙计类" })).toHaveTextContent("时计太乙");
    expect(screen.getByRole("combobox", { name: "太乙博弈" })).toHaveTextContent("关闭");
    expect(screen.getByRole("combobox", { name: "太乙时间基准" })).toHaveTextContent("直接时间");
    expect(JSON.parse(localStorage.getItem("horosa.taiyi.settings.v1")!).values.gameTheory).toBe(1);
    expect(mocks.api).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "确定" }));
    await waitFor(() => expect(mocks.api).toHaveBeenCalledTimes(1));
  });
});

describe("v3.12 Taiyi historical backend results", () => {
  const chart = (index: number) => ({ kind: "taiyi", params: fixture.cases[index].params, result: fixture.cases[index].result });

  beforeEach(() => {
    mocks.mockArchive = false;
    mocks.mockSnapshots = false;
    mocks.mockDerivedPanel = false;
    mocks.api.mockReset();
  });

  it.each(fixture.cases.map((item, index) => [item.date, index] as const))("renders the real %s result when the local preview cannot compute it", async (_date, index) => {
    mocks.api.mockResolvedValue({ result: fixture.cases[index].result });
    render(<TaiYiNativeBoard chart={chart(index)} />);
    await screen.findByLabelText("太乙概览");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(document.body.textContent).toContain(fixture.cases[index].date);
    fireEvent.click(screen.getByRole("tab", { name: "十六宫" }));
    expect((await screen.findByRole("table", { name: "太乙十六宫" })).querySelectorAll("tbody tr")).toHaveLength(17);
  });

  it("does not display the previous historical chart while the next chart is loading", async () => {
    let finish: ((value: unknown) => void) | undefined;
    mocks.api.mockResolvedValueOnce({ result: fixture.cases[1].result }).mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const view = render(<TaiYiNativeBoard chart={chart(1)} />);
    await screen.findByLabelText("太乙概览");
    view.rerender(<TaiYiNativeBoard chart={chart(2)} />);
    expect(screen.queryByLabelText("太乙概览")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("正在读取太乙结果");
    await act(async () => finish?.({ result: fixture.cases[2].result }));
    await screen.findByLabelText("太乙概览");
    expect(document.body.textContent).toContain("10001-03-15");
    expect(document.body.textContent).not.toContain("-0044-03-15");
  });

  it("reports an unavailable real result instead of displaying an unsupported local preview", async () => {
    mocks.api.mockRejectedValue(Error("核心服务暂时不可用"));
    render(<TaiYiNativeBoard chart={{ kind: "taiyi", params: fixture.cases[1].params }} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("核心服务暂时不可用");
    expect(screen.queryByLabelText("太乙概览")).toBeNull();
  });
});

describe("太乙离线盘跟随面板的当前选择", () => {
  const date = "2026-10-17";
  const time = "12:00:00";
  const chart = { kind: "taiyi", params: { date, time, options: { style: 3, tn: 0, sex: 1 } } };
  const summary = (style: number, tn: number) => {
    const { pan, ok } = computeTaiyiPan({ date, time, style, tn });
    expect(ok).toBe(true);
    return pan!.kook!.text!;
  };

  beforeEach(() => {
    mocks.mockArchive = false;
    mocks.mockSnapshots = false;
    mocks.mockDerivedPanel = false;
    mocks.api.mockReset();
    mocks.api.mockRejectedValue(new Error("离线"));
  });

  it("嵌套存档选项不覆盖切换后的计类、积年法和命法性别", async () => {
    const clock = summary(3, 0);
    const annual = summary(0, 0);
    const annualOtherMethod = summary(0, 2);
    expect(new Set([clock, annual, annualOtherMethod]).size).toBe(3);

    render(<TaiYiNativeBoard chart={chart} />);
    await screen.findByTestId("taiyi-backend-degraded");
    const section = screen.getByTestId("taiyi-stage");
    expect(within(section).getByText(clock)).toBeTruthy();

    await choose("太乙计类", "年计太乙");
    await waitFor(() => expect(within(section).getByText(annual)).toBeTruthy());
    await choose("太乙积年法", "太乙淘金歌");
    await waitFor(() => expect(within(section).getByText(annualOtherMethod)).toBeTruthy());

    await choose("太乙计类", "太乙命法");
    await choose("太乙命法性别", "女");
    fireEvent.click(screen.getByRole("tab", { name: "命法" }));
    const life = screen.getByLabelText("太乙命法命局");
    await waitFor(() => expect(within(life).getByText("女")).toBeTruthy());
    expect(mocks.api).toHaveBeenLastCalledWith("/charts/calculate", "POST", expect.objectContaining({ params: expect.objectContaining({ gender: "female" }) }));
  });
});
