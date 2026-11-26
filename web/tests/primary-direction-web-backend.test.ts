/**
 * 主限法 Web 端：与桌面端统一走 astro_predictive_native
 * （网页由 invokeUniversalBackendRpc 代理 POST /api/v1/predict/native）。
 *
 * 取数失败时 fail-closed：返回空行 + 真实错误，不伪造事件。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const bridge = vi.hoisted(() => ({ invoke: vi.fn() }));

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: () => false,
  invokeUniversalBackendRpc: bridge.invoke,
}));

import { fetchPrimaryDirections } from "../src/direction/primaryDirectionEngine";

const base = {
  date: "1990/01/01",
  time: "12:00:00",
  zone: "+08:00",
  lat: 30,
  lon: 120,
  pdtype: 0,
  pdProjection: "ptolemy",
  pdFramework: "aspect",
};

const nativeResult = {
  pdlist: [
    [0.26844390113177496, "S_Saturn_90", "N_Asc_0", "Z", "1990-04-09 03:34:06"],
    [-0.21853274326184646, "S_Pluto_90", "N_North Node_0", "Z", "1990-03-21 22:20:48"],
  ],
  count: 2,
  projection: "ptolemy",
  limitations: [],
} as any;

describe("主限法 Web 端统一走 astro_predictive_native", () => {
  beforeEach(() => {
    bridge.invoke.mockReset();
  });

  it("非 Tauri 时同样请求原生主限，并把五字段行映射为事件行", async () => {
    bridge.invoke.mockResolvedValue(nativeResult);

    const res = await fetchPrimaryDirections(base as any);

    expect(bridge.invoke).toHaveBeenCalledTimes(1);
    expect(bridge.invoke).toHaveBeenCalledWith("astro_predictive_native", {
      method: "primary_direction",
      params: base,
    });
    expect(res.rows).toHaveLength(2);
    expect(res.rows[0].promittorId || res.rows[0].promittorText).toBeTruthy();
    expect(res.warning).toContain("Ptolemy");
  });

  it("服务失败时 fail-closed：返回空行 + 真实错误，不伪造事件", async () => {
    bridge.invoke.mockRejectedValue(new Error("本地预测服务不可达"));
    const res = await fetchPrimaryDirections(base as any);
    expect(res.rows).toEqual([]);
    expect(res.isOffline).toBe(true);
    expect(res.error).toContain("不可达");
  });

  it("缺少真实经纬度时交由原生服务校验，前端不默认模拟", async () => {
    bridge.invoke.mockRejectedValue(new Error("缺少真实经纬度"));
    const res = await fetchPrimaryDirections({ ...base, lat: undefined, lon: undefined } as any);
    expect(res.rows).toEqual([]);
    expect(res.error).toContain("经纬度");
    expect(bridge.invoke).toHaveBeenCalledWith("astro_predictive_native", {
      method: "primary_direction",
      params: expect.objectContaining({ lat: undefined, lon: undefined }),
    });
  });
});
