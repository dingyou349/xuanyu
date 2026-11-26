import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { ElectionPanel } from "../src/renderers/election/ElectionPanel";
import { __resetAiSnapshots } from "../src/ai/snapshotRegistry";
import { calculateChartNative, invokeRustBackend, invokeUniversalBackendRpc } from "../src/platform/tauriBridge";
import { fetchElectionPdHits } from "../src/platform/election/electionNative";

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: vi.fn(() => false),
  calculateChartNative: vi.fn(),
  invokeUniversalBackendRpc: vi.fn(),
  invokeRustBackend: vi.fn(),
}));

const source = JSON.parse(readFileSync(path.resolve(process.cwd(), "tests/fixtures/election-original-source-oracle.json"), "utf8")).charts.c1;
const natal = { date: "1990/01/01", time: "12:00:00", zone: "+08:00", lat: "30n00", lon: "120e00", hsys: 1, zodiacal: 1, siderealAyanamsa: "lahiri" };
// Local service response for the synthetic birth above: actual five-field primary-direction rows.
const rows = [
  [0.57321655790048, "N_Jupiter_180", "N_Uranus_0", "Z", "1990-07-29 09:22:37"],
  [37.168573470390044, "S_Moon_90", "N_Jupiter_0", "Z", "2027-03-03 16:42:12"],
  [37.26973256013832, "D_Venus_60", "N_Neptune_0", "Z", "2027-04-09 14:51:25"],
];

beforeEach(() => {
  __resetAiSnapshots();
  vi.clearAllMocks();
  vi.mocked(invokeRustBackend).mockReset();
  vi.mocked(invokeUniversalBackendRpc).mockReset();
  vi.mocked(calculateChartNative).mockImplementation(async (payload: any) => ({
    kind: "astrology", params: payload.params, result: { ...structuredClone(source), params: payload.params },
  }) as any);
});
afterEach(() => { cleanup(); __resetAiSnapshots(); });

function renderPanel() {
  render(<ElectionPanel chart={{ kind: "astrology", result: source }} dateStr="2026-01-01" timeStr="12:00:00" zone="+08:00" lon={116.4} lat={39.9} />);
  fireEvent.click(screen.getByRole("tab", { name: "合参" }));
}

describe("择日主限 · 真实端点返回格式", () => {
  it("网页端处理 Result.pd 的真实行并按择日距离筛选", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: { pd: rows } } as any);
    await expect(fetchElectionPdHits(natal, "2026-11-04")).resolves.toEqual([
      { promissor: "S_Moon_90", significator: "N_Jupiter_0", method: "Z", date: "2027-03-03", deltaDays: 119 },
      { promissor: "D_Venus_60", significator: "N_Neptune_0", method: "Z", date: "2027-04-09", deltaDays: 156 },
    ]);
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("astro_predictive_native", expect.objectContaining({
      method: "primary_direction", params: expect.objectContaining(natal),
    }));
  });

  it("空数组是有效空结果；错误码和缺失或损坏的数组不能冒充空结果", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValueOnce({ ResultCode: 0, Result: { pd: [] } } as any)
      .mockResolvedValueOnce({ ResultCode: 9, message: "主限服务错误", Result: { pd: [] } } as any)
      .mockResolvedValueOnce({ ResultCode: 0, Result: {} } as any)
      .mockResolvedValueOnce({ ResultCode: 0, Result: { pd: null } } as any);
    await expect(fetchElectionPdHits(natal, "2026-11-04")).resolves.toEqual([]);
    await expect(fetchElectionPdHits(natal, "2026-11-04")).rejects.toThrow("主限服务错误");
    await expect(fetchElectionPdHits(natal, "2026-11-04")).rejects.toThrow(/主限端点未返回/);
    await expect(fetchElectionPdHits(natal, "2026-11-04")).rejects.toThrow(/主限端点未返回/);
  });

  it("桌面端使用专用主限命令并读取 pdlist，命令失败时明确报错", async () => {
    const originalRuntime = Object.getOwnPropertyDescriptor(window, "__TAURI_INTERNALS__");
    Object.defineProperty(window, "__TAURI_INTERNALS__", { configurable: true, value: {} });
    try {
      vi.mocked(invokeRustBackend).mockResolvedValueOnce({ pdlist: [rows[1]] } as any)
        .mockRejectedValueOnce(new Error("本地主限命令失败"));
      await expect(fetchElectionPdHits(natal, "2026-11-04")).resolves.toEqual([
        { promissor: "S_Moon_90", significator: "N_Jupiter_0", method: "Z", date: "2027-03-03", deltaDays: 119 },
      ]);
      expect(invokeRustBackend).toHaveBeenCalledWith("astro_predictive_native", expect.objectContaining({
        method: "primary_direction", params: expect.objectContaining(natal),
      }));
      expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
      await expect(fetchElectionPdHits(natal, "2026-11-04")).rejects.toThrow("本地主限命令失败");
    } finally {
      if (originalRuntime) Object.defineProperty(window, "__TAURI_INTERNALS__", originalRuntime);
      else Reflect.deleteProperty(window, "__TAURI_INTERNALS__");
    }
  });

  it("界面使用网页端 pd 实际显示命中行", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: { pd: [
      [12.5, "Mars", "Sun", "P", "2026-01-05"],
      [80.2, "Jupiter", "Asc", "P", "2027-06-01"],
    ] } } as any);
    renderPanel();
    fireEvent.click(screen.getByRole("button", { name: "拉主限命中" }));
    expect(await screen.findByText(/2026-01-05.*Sun ← Mars/)).toBeVisible();
    expect(screen.queryByText(/2027-06-01/)).toBeNull();
  });

  it("界面区分真实空结果与后续端点错误", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValueOnce({ ResultCode: 0, Result: { pd: [] } } as any)
      .mockResolvedValueOnce({ ResultCode: 9, message: "主限服务错误", Result: { pd: [] } } as any);
    renderPanel();
    fireEvent.click(screen.getByRole("button", { name: "拉主限命中" }));
    expect(await screen.findByText("择日前后 240 日内无主限命中。")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "重拉主限命中" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("主限服务错误");
    expect(screen.queryByText("择日前后 240 日内无主限命中。")).toBeNull();
  });
});
