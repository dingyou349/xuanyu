import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useQizhengElectionPan } from "../src/renderers/qizheng/useQizhengElectionPan";
import { invokeRustBackend, invokeUniversalBackendRpc, isTauri } from "../src/platform/tauriBridge";

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: vi.fn(),
  invokeRustBackend: vi.fn(),
  invokeUniversalBackendRpc: vi.fn(),
}));

const input = {
  enabled: true,
  date: "2026-11-20", time: "14:05:00",
  staticDate: "1990-01-01", staticTime: "12:00:00", zone: "+08:00",
  latitude: "39n54", longitude: "116e24",
  eleLifeMode: "sunset", nodeType: "true", lilithType: "mean",
  transitObjects: [
    { id: "Purple Clouds", lon: 0, lat: 3, lonspeed: -1 },
    { id: "Uranus", lon: 62.5, lat: -0.3, lonspeed: -0.04 },
    { id: "Neptune", lon: 1.2, lat: 1.1, lonspeed: 0.02 },
    { id: "Pluto", lon: 300.7, lat: 2, lonspeed: -0.01 },
  ],
};
const pan = {
  jdUt: 2461365.75,
  planets: [{ id: "Sun", label: "日", lonTropical: 238, lat: 0, speedLon: 1,
    retrograde: false, azimuth: 120, altitudeTrue: 21, altitudeAppa: 21.1 }],
  housesBySystem: { P: [0, 30] }, staticHousesBySystem: { P: [1, 31] },
  staticAsc: 1, stellarLon: [{ name: "角", lon: 180 }],
  ascmc: { asc: 0, mc: 270 }, rise: { sunrise: "06:00", sunset: "18:00" },
  lifeDeg: 4, lifeJd: 2461365.5, sunAzimuthSpeedDegPerMin: 0.2,
  trueSolarTime: "14:00:00", equationOfTimeMin: 4,
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(isTauri).mockReturnValue(false);
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: pan });
});

describe("七政天星择日盘请求", () => {
  it("以动静时刻、坐标、选项和真实附加星体请求并返回盘面", async () => {
    const { result } = renderHook(() => useQizhengElectionPan(input));
    await waitFor(() => expect(result.current.data).toEqual(pan));
    expect(result.current.error).toBeNull();
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("qizhengelection/pan", {
      date: "2026-11-20", time: "14:05:00", staticDate: "1990-01-01", staticTime: "12:00:00",
      zone: "+08:00", gpsLat: 39.9, gpsLon: 116.4,
      eleLifeMode: "sunset", nodeType: "true", lilithType: "mean", ayanamsaDeg: 0,
      extraBodies: [
        { id: "PurpleClouds", label: "炁", lon: 0, lat: 0, speed: 0 },
        { id: "Uranus", label: "天", lon: 62.5, lat: -0.3, speed: -0.04 },
        { id: "Neptune", label: "海", lon: 1.2, lat: 1.1, speed: 0.02 },
        { id: "Pluto", label: "冥", lon: 300.7, lat: 2, speed: -0.01 },
      ],
    });
  });

  it("桌面与网页发送相同请求并解包真实结果", async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    vi.mocked(invokeRustBackend).mockResolvedValue({ ResultCode: 0, Result: pan });
    const { result } = renderHook(() => useQizhengElectionPan(input));
    await waitFor(() => expect(result.current.data).toEqual(pan));
    expect(invokeRustBackend).toHaveBeenCalledWith("universal_backend_rpc", {
      endpoint: "qizhengelection/pan", payload: expect.objectContaining({
        date: "2026-11-20", staticDate: "1990-01-01", gpsLat: 39.9, gpsLon: 116.4,
      }),
    });
    expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
  });

  it("兼容契约盘自身的紫炁 ID", async () => {
    renderHook(() => useQizhengElectionPan({ ...input,
      transitObjects: [{ id: "PurpleClouds", lon: 30 }],
    }));
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("qizhengelection/pan",
      expect.objectContaining({ extraBodies: [{ id: "PurpleClouds", label: "炁", lon: 30, lat: 0, speed: 0 }] })));
  });

  it("动盘时间变更时隐藏旧数据并忽略迟到回复", async () => {
    let finishFirst!: (value: unknown) => void;
    let finishSecond!: (value: unknown) => void;
    vi.mocked(invokeUniversalBackendRpc)
      .mockImplementationOnce(() => new Promise(resolve => { finishFirst = resolve; }))
      .mockImplementationOnce(() => new Promise(resolve => { finishSecond = resolve; }));
    const { result, rerender } = renderHook(({ time }) => useQizhengElectionPan({ ...input, time }), {
      initialProps: { time: "14:05:00" },
    });
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalledTimes(1));
    rerender({ time: "15:05:00" });
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalledTimes(2));
    expect(result.current.data).toBeNull();
    expect(result.current.loading).toBe(true);
    await act(async () => finishFirst({ ResultCode: 0, Result: pan }));
    expect(result.current.data).toBeNull();
    const nextPan = { ...pan, jdUt: pan.jdUt + 1 / 24 };
    await act(async () => finishSecond({ ResultCode: 0, Result: nextPan }));
    expect(result.current.data).toEqual(nextPan);
    expect(result.current.loading).toBe(false);
  });

  it("缺坐标不发请求，零坐标有效且关闭后不保留盘面", async () => {
    const { result, rerender } = renderHook(({ latitude, longitude, enabled }) =>
      useQizhengElectionPan({ ...input, latitude, longitude, enabled }), {
      initialProps: { latitude: "", longitude: 0, enabled: true },
    });
    expect(result.current.data).toBeNull();
    expect(result.current.error).toBeTruthy();
    expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
    rerender({ latitude: 0 as any, longitude: 0, enabled: true });
    await waitFor(() => expect(result.current.data).toEqual(pan));
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("qizhengelection/pan",
      expect.objectContaining({ gpsLat: 0, gpsLon: 0 }));
    rerender({ latitude: 0 as any, longitude: 0, enabled: false });
    expect(result.current.data).toBeNull();
    expect(result.current.loading).toBe(false);
  });

  it("后端错误与缺少星体的回包不会显示为有效盘面", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValueOnce({ ResultCode: -1, Result: "qizheng election calculation failed" });
    const { result, rerender } = renderHook(({ date }) => useQizhengElectionPan({ ...input, date }), {
      initialProps: { date: "2026-11-20" },
    });
    await waitFor(() => expect(result.current.error).toContain("qizheng election calculation failed"));
    expect(result.current.data).toBeNull();
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValueOnce({ ResultCode: 0, Result: { jdUt: 1 } });
    rerender({ date: "2026-11-21" });
    await waitFor(() => expect(result.current.error).toContain("星体"));
    expect(result.current.data).toBeNull();
  });
});
