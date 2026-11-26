import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { invokeUniversalBackendRpc, invokeRustBackend } = vi.hoisted(() => ({ invokeUniversalBackendRpc: vi.fn(), invokeRustBackend: vi.fn() }));
vi.mock("../src/platform/tauriBridge", () => ({ invokeUniversalBackendRpc, invokeRustBackend }));
import request from "../src/platform/mundane/nativeRequest";

const params = { date: "1776/07/04", time: "17:09:00", zone: "-05:00", lat: "39n57", lon: "75w09", zodiacal: 1, siderealAyanamsa: "lahiri", startYear: 2020, count: 1 };
const solar = { date: "2020-07-08 05:44:51", dirParams: { date: "2020-07-08", time: "05:44:51" }, dirChart: { chart: { objects: [{ id: "Asc", lon: 94.76263026411428 }] } } };
const lunar = { date: "2020-01-26 19:49:38", dirParams: { date: "2020-01-26", time: "19:49:38" }, dirChart: { chart: { objects: [{ id: "Asc", lon: 134.36 }] } } };

beforeEach(() => { invokeUniversalBackendRpc.mockReset(); invokeRustBackend.mockReset(); });
afterEach(() => { delete (window as any).__TAURI_INTERNALS__; });

describe("世俗端点原生适配", () => {
  it('preserves the selected Barbault harmonic through the actual predictive adapter',async()=>{
    invokeUniversalBackendRpc.mockResolvedValue({ResultCode:0,Result:{harm:4,points:[]}});
    await request('/astroextra/barbault',{body:JSON.stringify({startYear:1999,endYear:2001,stepMonths:3,planets:['Jupiter','Saturn'],harm:4})});
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith('astro_predictive_native',{method:'barbault',params:{startYear:1999,endYear:2001,stepMonths:3,planets:['Jupiter','Saturn'],harm:4}});
  });
  it("网页端解包真实信封，向事件年检验提供返照上升与时刻", async () => {
    invokeUniversalBackendRpc.mockImplementation(async (_endpoint, payload) => ({ ResultCode: 0, Result: payload.params.returnType === "solar" ? solar : lunar }));
    const result = await request("/astroextra/returns", { body: JSON.stringify(params) });
    expect(result.Result.rows[0]).toMatchObject({ solarReturn: { datetime: "2020-07-08 05:44:51" }, lunarReturn: { datetime: "2020-01-26 19:49:38" }, solarAsc: { lon: 94.76263026411428 } });
    expect(invokeUniversalBackendRpc).toHaveBeenCalledTimes(2);
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("astro_predictive_native", expect.objectContaining({ method: "solar_lunar_return", params: expect.objectContaining({ ...params, targetDate: "2020/01/01", returnType: "solar" }) }));
  });

  it("桌面端走专用原生命令而非不支持的 universal 分派", async () => {
    (window as any).__TAURI_INTERNALS__ = {};
    invokeRustBackend.mockImplementation(async (_endpoint, payload) => payload.params.returnType === "solar" ? solar : lunar);
    const result = await request("/astroextra/returns", { body: JSON.stringify(params) });
    expect(result.Result.rows[0].solarAsc.lon).toBe(94.76263026411428);
    expect(invokeRustBackend).toHaveBeenCalledWith("astro_predictive_native", expect.objectContaining({ method: "solar_lunar_return" }));
    expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
  });

  it("重定位结果只包装一次，后端失败清楚返回", async () => {
    invokeUniversalBackendRpc.mockResolvedValueOnce({ ResultCode: 0, Result: { chart: { marker: "relocated" } } });
    expect(await request("/astroextra/relocation", { body: JSON.stringify(params) })).toEqual({ ResultCode: 0, Result: { chart: { marker: "relocated" } } });
    invokeUniversalBackendRpc.mockResolvedValueOnce({ ResultCode: 9, message: "计算失败", Result: null });
    await expect(request("/astroextra/relocation", { body: JSON.stringify(params) })).rejects.toThrow("计算失败");
  });
});
