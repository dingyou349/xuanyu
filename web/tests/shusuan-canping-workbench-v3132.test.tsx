import { sourceSignature } from "../src/ai/sourceIdentity";
import { __resetTechniqueSnapshots, invalidateTechniqueSnapshot, loadTechniqueSnapshot, resolveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import source from "../../rust/horosa-shusuan/test-data/shusuan-canping-source-oracle.json";
import annual from "../../rust/horosa-shusuan/test-data/shusuan-canping-annual-source-oracle.json";
import { CanpingWorkbench } from "../src/renderers/shusuan/CanpingWorkbench";
import { buildAiExportDocument } from "../src/platform/aiExport";
import { invokeChartRpc } from "../src/platform/tauriBridge";
import type { Chart } from "../src/types";

vi.mock("../src/platform/tauriBridge", () => ({ invokeChartRpc: vi.fn() }));
afterEach(()=>{cleanup();__resetTechniqueSnapshots();});
beforeEach(() => vi.resetAllMocks());

const base = source.cases[0]!.expected;
const request = { date: "1980-01-01", time: "12:00:00", zone: "+08:00", longitude: 120, latitude: 30,
  gender: "male", options: { canpingMethod: "gu", dayunRule: "mingGongQiyun" } };
function sequence(text: string, numShun?: number) {
  const row = annual.cases[0]!.expected.rows[0]!;
  return { ...annual.cases[0]!.expected, dayun: base.dayun, rows: Array.from({ length: 120 }, (_, i) => ({
    ...row, age: i + 1, year: 1980 + i, verses: { ...row.verses, numShun: numShun ?? row.verses.numShun, textShun: `${text}${i + 1}` },
  })) };
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

describe("参评工作台", () => {
  it("以当前盘参数自动载入流年，并展示本命、大运、完整流年和命盘信息", async () => {
    vi.mocked(invokeChartRpc).mockResolvedValue({ ResultCode: 0, Result: sequence("流年") });
    render(<CanpingWorkbench result={base} params={request} />);
    expect(within(screen.getByRole("table", { name: "参评大运表" })).getAllByRole("row")).toHaveLength(10);
    const table = await screen.findByRole("table", { name: "参评流年表" });
    expect(within(table).getAllByRole("row")).toHaveLength(121);
    expect(within(table).getByText("流年120")).toBeInTheDocument();
    const section = table.closest("section")!;
    section.scrollIntoView = vi.fn();
    const jump = within(screen.getByRole("navigation", { name: "参评盘面章节" })).getByRole("button", { name: "流年" });
    fireEvent.click(jump);
    expect(section).toHaveFocus();
    expect(section.scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: "start" }));
    expect(screen.getByRole("tab", { name: "命盘信息" })).toBeInTheDocument();
    expect(screen.getByText("子上轮")).toBeInTheDocument();
    expect(invokeChartRpc).toHaveBeenCalledWith("shusuan/canping-liunian-series", {
      params: expect.objectContaining({ date: request.date, longitude: 120, method: base.method,
        dayunRule: base.dayunRule, birthYear: 1980, startAge: 1, endAge: 120 }),
    });
  });

  it("用已起盘的年柱确定流年起点，立春前后不会错一年", async () => {
    vi.mocked(invokeChartRpc).mockResolvedValue({ ResultCode: 0, Result: sequence("流年") });
    const before = { ...base, fourPillars: { ...base.fourPillars, yearGz: "己巳" } };
    const after = { ...base, fourPillars: { ...base.fourPillars, yearGz: "庚午" } };
    const view = render(<CanpingWorkbench result={before} params={{ ...request, date: "1990-01-01" }} />);
    await waitFor(() => expect(invokeChartRpc).toHaveBeenLastCalledWith(
      "shusuan/canping-liunian-series", { params: expect.objectContaining({ birthYear: 1989 }) },
    ));
    view.rerender(<CanpingWorkbench result={after} params={{ ...request, date: "1990-04-01" }} />);
    await waitFor(() => expect(invokeChartRpc).toHaveBeenLastCalledWith(
      "shusuan/canping-liunian-series", { params: expect.objectContaining({ birthYear: 1990 }) },
    ));
  });

  it("换盘时丢弃旧请求，不能将迟到的流年放进新盘", async () => {
    const old = deferred<any>();
    const next = deferred<any>();
    vi.mocked(invokeChartRpc).mockReturnValueOnce(old.promise).mockReturnValueOnce(next.promise);
    const view = render(<CanpingWorkbench result={base} params={request} />);
    await waitFor(() => expect(invokeChartRpc).toHaveBeenCalledTimes(1));
    view.rerender(<CanpingWorkbench result={base} params={{ ...request, longitude: 121 }} />);
    await waitFor(() => expect(invokeChartRpc).toHaveBeenCalledTimes(2));
    await act(async () => next.resolve({ ResultCode: 0, Result: sequence("新盘") }));
    expect(await screen.findByText("新盘1")).toBeInTheDocument();
    await act(async () => old.resolve({ ResultCode: 0, Result: sequence("旧盘") }));
    expect(screen.queryByText("旧盘1")).not.toBeInTheDocument();
    expect(screen.getByText("新盘1")).toBeInTheDocument();
  });

  it("相同计算参数换来源时也丢弃迟到的旧流年，并给新快照标注来源", async () => {
    const old = deferred<any>();
    const next = deferred<any>();
    vi.mocked(invokeChartRpc).mockReturnValueOnce(old.promise).mockReturnValueOnce(next.promise);
    const view = render(<CanpingWorkbench result={base} params={request} sourceSignature="case-A" />);
    await waitFor(() => expect(invokeChartRpc).toHaveBeenCalledTimes(1));
    view.rerender(<CanpingWorkbench result={base} params={request} sourceSignature="case-B" />);
    await waitFor(() => expect(invokeChartRpc).toHaveBeenCalledTimes(2));
    await act(async () => next.resolve({ ResultCode: 0, Result: sequence("新来源", 9001) }));
    expect(await screen.findByText("新来源1")).toBeInTheDocument();
    await waitFor(() => expect(loadTechniqueSnapshot("canping")?.meta?.sourceSignature).toBe("case-B"));
    await act(async () => old.resolve({ ResultCode: 0, Result: sequence("旧来源", 9000) }));
    expect(screen.queryByText("旧来源1")).not.toBeInTheDocument();
    expect(loadTechniqueSnapshot("canping")?.content).toContain("顺9001");
    view.unmount();
    expect(loadTechniqueSnapshot("canping")?.invalidated).not.toBe(true);
  });

  it("旧组件卸载时不会使另一来源已经保存的快照失效", async () => {
    vi.mocked(invokeChartRpc)
      .mockResolvedValueOnce({ ResultCode: 0, Result: sequence("甲盘", 9101) })
      .mockResolvedValueOnce({ ResultCode: 0, Result: sequence("乙盘", 9102) });
    const old = render(<CanpingWorkbench result={base} params={request} sourceSignature="case-A" />);
    await waitFor(() => expect(loadTechniqueSnapshot("canping")?.meta?.sourceSignature).toBe("case-A"));
    render(<CanpingWorkbench result={base} params={request} sourceSignature="case-B" />);
    await waitFor(() => expect(loadTechniqueSnapshot("canping")?.meta?.sourceSignature).toBe("case-B"));
    old.unmount();
    expect(loadTechniqueSnapshot("canping")?.invalidated).not.toBe(true);
    expect(loadTechniqueSnapshot("canping")?.content).toContain("顺9102");
  });

  it("同参重算后恢复完整的参评导出", async () => {
    vi.mocked(invokeChartRpc)
      .mockResolvedValueOnce({ ResultCode: 0, Result: sequence("初次流年", 9101) })
      .mockResolvedValueOnce({ ResultCode: 0, Result: sequence("重算流年", 9102) });
    const chart: Chart = {
      kind: "canping", name: "参评测试", params: request, result: base,
      coreVersion: "horosa-rust-core-0.3", calculatedAt: "2026-01-15T12:00:00.000Z",
    };
    const props = { result: base, params: request, sourceSignature: sourceSignature(chart), calculatedAt: chart.calculatedAt };
    const view = render(<CanpingWorkbench {...props} />);
    await waitFor(() => expect(buildAiExportDocument({ kind: "canping", chart }).text).toContain("顺9101"));

    invalidateTechniqueSnapshot("canping");
    const recalculated = { ...chart, calculatedAt: "2026-01-15T12:00:01.000Z" };
    view.rerender(<CanpingWorkbench {...props} calculatedAt={recalculated.calculatedAt} />);
    expect(await screen.findByText("重算流年120")).toBeInTheDocument();
    const exported = buildAiExportDocument({ kind: "canping", chart: recalculated });
    expect(exported.hasSnapshot).toBe(true);
    expect(exported.text).toContain("顺9102");
    expect(exported.text).toContain("| 120岁 |");
  });

  it("拒绝与当前大运不一致的流年结果", async () => {
    vi.mocked(invokeChartRpc).mockResolvedValue({ ResultCode: 0, Result: { ...sequence("错盘"), qiyunAge: 99 } });
    render(<CanpingWorkbench result={base} params={request} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("流年结果与当前盘不一致");
    expect(screen.queryByRole("table", { name: "参评流年表" })).not.toBeInTheDocument();
  });
});

it("页面导出快照包含全部120年，换盘未完成时旧正文不可用",async()=>{
 vi.mocked(invokeChartRpc).mockResolvedValue({ResultCode:0,Result:sequence("导出流年")});
 const view=render(<CanpingWorkbench result={base} params={request} />);
 await screen.findByRole("table",{name:"参评流年表"});
 await waitFor(()=>expect(loadTechniqueSnapshot("canping")?.content).toContain("[流年·歲運]"));
 const text=loadTechniqueSnapshot("canping")!.content;
 expect(text).toContain("| 120岁 |");expect(text).toContain("| 1岁 |");
 const part=text.split("[流年·歲運]")[1]!;
 expect(part.split("\n").filter(line=>/^\| \d+岁 \|/.test(line))).toHaveLength(120);
 vi.mocked(invokeChartRpc).mockReturnValueOnce(new Promise(()=>{}));
 view.rerender(<CanpingWorkbench result={base} params={{...request,longitude:121}} />);
 expect(resolveTechniqueSnapshot("canping")).toBeNull();
});
