import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: () => true,
  calculateChartNative: vi.fn(),
  pcOperationNative: vi.fn(),
}));
vi.mock("../src/platform/offlineCalculationEngine", () => ({
  calculateChartOffline: vi.fn(),
  pcOperationOffline: vi.fn(),
}));

import { publicApi } from "../src/api";
import { calculateChartNative, pcOperationNative } from "../src/platform/tauriBridge";
import { calculateChartOffline, pcOperationOffline } from "../src/platform/offlineCalculationEngine";

const nativeChart = vi.mocked(calculateChartNative);
const nativeOperation = vi.mocked(pcOperationNative);
const offlineChart = vi.mocked(calculateChartOffline);
const offlineOperation = vi.mocked(pcOperationOffline);

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("network must not be used"))));
});

describe("Tauri India native calculation routing", () => {
  it("sends Indian chart settings and selected varga to Rust unchanged", async () => {
    const request = {
      kind: "india",
      name: "Jyotish D9",
      params: {
        date: "1987-09-04", time: "23:48:51", zone: "+05:30",
        indiaHsys: 3, indiaAyanamsa: "krishnamurti",
        indiaSchool: "jaimini", indiaNodeType: "true", chartnum: 9,
        vargaVariant: { "9": "standard" },
      },
    };
    const expected = { ...request, result: { chart: { houses: [] }, jyotish: {} } };
    nativeChart.mockResolvedValueOnce(expected);

    await expect(publicApi("/charts/calculate", "POST", request)).resolves.toEqual(expected);
    expect(nativeChart).toHaveBeenCalledExactlyOnceWith(request);
    expect(offlineChart).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("propagates Rust computation errors instead of substituting a synthetic chart", async () => {
    nativeChart.mockRejectedValueOnce(new Error("unsupported sidereal mode"));
    await expect(publicApi("/charts/calculate", "POST", {
      kind: "india", name: "Invalid", params: { indiaAyanamsa: "bad" },
    })).rejects.toThrow("unsupported sidereal mode");
    expect(offlineChart).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("propagates native PC operation errors without an offline or network fallback", async () => {
    nativeOperation.mockRejectedValueOnce(new Error("native ephemeris failed"));
    await expect(publicApi("/pc/operations", "POST", {
      operation: "astro.chart", params: { hsys: "P" },
    })).rejects.toThrow("native ephemeris failed");
    expect(offlineOperation).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("routes unported Qimen through Rust without silently returning a TypeScript demo chart", async () => {
    const request = { kind: "qimen", name: "Qimen", params: {} };
    nativeChart.mockRejectedValueOnce(new Error("Native Rust technique 'qimen' is not yet implemented"));
    await expect(publicApi("/charts/calculate", "POST", request))
      .rejects.toThrow("not yet implemented");
    expect(nativeChart).toHaveBeenCalledExactlyOnceWith(request);
    expect(offlineChart).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });
});
