import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { IndiaZeriWorkspace } from "../src/renderers/zeri/IndiaZeriWorkspace";
import { publicApi } from "../src/api";
import { archiveRepository } from "../src/archive/repository";
import { validateCalculation } from "../src/archive/types";
import { zeriCaseSubtab } from "../src/platform/zeri/zeriCase";

vi.mock("../src/api", async importOriginal => ({ ...await importOriginal<typeof import("../src/api")>(), publicApi: vi.fn() }));
vi.mock("../src/renderers/vedic/VedicStudio", () => ({
  VedicStudio: ({ chart, result, sidebarExtra, loading, error, onRecalculate }: any) => <div>
    {sidebarExtra}<output data-testid="india-params">{JSON.stringify(chart.params)}</output>
    <output data-testid="india-result">{result?.marker || "none"}</output>
    {loading && <span>计算中</span>}{error && <p role="alert">{error}</p>}
    <button onClick={() => onRecalculate({ time: "11:00:00" })}>调整时间</button>
  </div>,
}));
vi.mock("../src/renderers/zeri/IndiaZeriSearch", () => ({
  IndiaZeriSearch: ({ onPickSearch, initialScanOptions }: any) => <div>
    <output data-testid="india-options">{JSON.stringify(initialScanOptions)}</output>
    <button onClick={() => onPickSearch({ moment: "2026-11-07 23:30:00", dateStr: "2026-11-07", timeStr: "23:30:00", zone: "+00:00", latitude: -33.9, longitude: 0, pos: "搜索地点" }, { ayanamsa: "raman", nodeType: "true" })}>选择冻结结果</button>
  </div>,
}));

const host = { kind: "zeri", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, cityName: "测试地点" } };
const result = (marker: string) => ({ marker, chart: { objects: [{ id: "Sun", lon: 2 }, { id: "Moon", lon: 3 }, { id: "Asc", lon: 4 }] }, jyotish: { panchanga: {} } });
const readParams = () => JSON.parse(screen.getByTestId("india-params").textContent!);
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-11-07T02:00:00Z")); vi.mocked(publicApi).mockReset(); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe("印度择日工作台", () => {
  it("用当前时刻独立起盘，找局结果回传冻结时地与口径", async () => {
    vi.mocked(publicApi).mockImplementation(async (_url, _method, body: any) => ({ result: result(body.params.time) } as any));
    render(<IndiaZeriWorkspace chart={host} />);
    await waitFor(() => expect(screen.getByTestId("india-result")).toHaveTextContent("10:00:00"));
    expect(readParams()).toMatchObject({ date: "2026-11-07", time: "10:00:00", latitude: 30, longitude: 120, indiaAyanamsa: "lahiri", indiaNodeType: "mean" });
    const sent = vi.mocked(publicApi).mock.calls[0][2] as any;
    expect(sent).toMatchObject({ kind: "india", params: { date: "2026-11-07", latitude: 30, longitude: 120, indiaAyanamsa: "lahiri" } });
    fireEvent.click(screen.getByRole("button", { name: "印度择日…" }));
    const dialog = await screen.findByRole("dialog", { name: "印度择日·择时工作台" });
    expect(JSON.parse(within(dialog).getByTestId("india-options").textContent!)).toEqual({ ayanamsa: "lahiri", nodeType: "mean" });
    fireEvent.click(within(dialog).getByRole("button", { name: "选择冻结结果" }));
    await waitFor(() => expect(screen.getByTestId("india-result")).toHaveTextContent("23:30:00"));
    expect(readParams()).toMatchObject({ time: "23:30:00", zone: "+00:00", latitude: -33.9, longitude: 0, cityName: "搜索地点", indiaAyanamsa: "raman", indiaNodeType: "true" });
  });

  it("新的计算优先，迟到的旧结果不能覆盖当前盘", async () => {
    let first!: (v: any) => void, second!: (v: any) => void;
    vi.mocked(publicApi).mockImplementationOnce(() => new Promise(resolve => { first = resolve; })).mockImplementationOnce(() => new Promise(resolve => { second = resolve; }));
    render(<IndiaZeriWorkspace chart={host} />);
    await waitFor(() => expect(publicApi).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: "调整时间" }));
    await waitFor(() => expect(publicApi).toHaveBeenCalledTimes(2));
    await act(async () => second({ result: result("新盘") }));
    expect(screen.getByTestId("india-result")).toHaveTextContent("新盘");
    await act(async () => first({ result: result("旧盘") }));
    expect(screen.getByTestId("india-result")).toHaveTextContent("新盘");
  });

  it("缺地点时不请求；有效盘可保存并按专用子页重开", async () => {
    const view = render(<IndiaZeriWorkspace chart={{ params: { zone: "+08:00" } }} />);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("地点"));
    expect(publicApi).not.toHaveBeenCalled();
    view.unmount();
    vi.mocked(publicApi).mockResolvedValue({ result: result("实际盘") } as any);
    const save = vi.spyOn(archiveRepository, "saveLocal").mockResolvedValue({} as any);
    const valid = render(<IndiaZeriWorkspace chart={host} />);
    await waitFor(() => expect(screen.getByTestId("india-result")).toHaveTextContent("实际盘"));
    fireEvent.click(screen.getByRole("button", { name: "存为事盘" }));
    fireEvent.click(within(await screen.findByRole("dialog", { name: "存为事盘" })).getByRole("button", { name: "保存事盘" }));
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    const [saved, metadata] = save.mock.calls[0];
    expect(() => validateCalculation(saved)).not.toThrow();
    expect(metadata?.settings).toEqual({ schema: "zeri-india-v1", module: "indiazeri" });
    const restored = { ...saved, recordType: "case", settings: metadata?.settings };
    expect(zeriCaseSubtab(restored)).toBe("indiazeri");
    valid.unmount();
    vi.mocked(publicApi).mockClear();
    render(<IndiaZeriWorkspace chart={restored} />);
    expect(screen.getByTestId("india-result")).toHaveTextContent("实际盘");
    expect(publicApi).not.toHaveBeenCalled();
  });
});
