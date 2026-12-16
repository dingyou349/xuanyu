import { afterEach, expect, it, vi } from "vitest";
import { calculateChartNative } from "../src/platform/tauriBridge";

const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", lat: "30n00", lon: "120e00" };
const ids = ["Cupido", "Hades", "Zeus", "Kronos", "Apollon", "Admetos", "Vulcanus", "Poseidon"];
const tnp = ids.map((id, index) => ({ id, lon: index * 10 }));
function response(rows: unknown) {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({
    response: { ResultCode: 0, Result: { midpoints: [], tnp: rows } },
  }) }));
}
afterEach(() => vi.unstubAllGlobals());

it("原生允许部分星历失败，桥接保留部分虚星结果供调用方提示", async () => {
  const partial = tnp.slice(0, 7);
  response(partial);
  const chart = await calculateChartNative<{ result: { tnp: unknown[] } }>({ kind: "germany", name: "量化盘", params: { ...params, school: "classic" }, fullGermany: true });
  expect(chart.result.tnp).toEqual(partial);
});

it("接受完整的八颗虚星以及宇宙生物流派合法的空数组", async () => {
  response(tnp);
  const classic = await calculateChartNative<{ result: { tnp: unknown[] } }>({ kind: "germany", name: "量化盘", params: { ...params, school: "classic" }, fullGermany: true });
  expect(classic.result.tnp).toEqual(tnp);
  response([]);
  const cosmo = await calculateChartNative<{ result: { tnp: unknown[] } }>({ kind: "germany", name: "量化盘", params: { ...params, school: "cosmo" }, fullGermany: true });
  expect(cosmo.result.tnp).toEqual([]);
});

it("只在调用方明确允许时，保留戴维森错误之外的有效结果", async () => {
  const result = { midpoints: [], tnp, davisonError: "伙伴资料无效" };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ response: { ResultCode: 0, Result: result } }) }));
  const request = { kind: "germany", name: "量化盘", params: { ...params, davison: params }, fullGermany: true };
  await expect(calculateChartNative(request)).rejects.toThrow("伙伴资料无效");
  const chart = await calculateChartNative<{ result: unknown }>({ ...request, allowPartialDavison: true });
  expect(chart.result).toEqual(result);
});
