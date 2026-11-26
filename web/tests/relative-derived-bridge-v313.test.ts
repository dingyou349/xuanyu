import { afterEach, expect, it, vi } from "vitest";
import { calculateChartNative } from "../src/platform/tauriBridge";

afterEach(() => vi.unstubAllGlobals());

it("关系派生盘通过关系口径请求完整结果", async () => {
  const fetchMock = vi.fn(async () => Response.json({ response: { ResultCode: 0, Result: {
    params: { zodiacal: "Tropical" }, chart: { objects: [{ id: "Sun", lon: 1 }], houses: [{ id: "House1", lon: 2 }] },
  } } }));
  vi.stubGlobal("fetch", fetchMock);
  const result = await calculateChartNative({ kind: "astrology", name: "本命盘", fullAstrology: true, chartDefaults: "relative", params: {
    date: "1988-08-08", time: "00:00:00", zone: "+08:00", latitude: 26 + 4 / 60, longitude: 119 + 19 / 60, zodiacal: 0,
  } });
  const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toContain("/api/v1/pc/operations");
  expect(JSON.parse(String(init.body))).toMatchObject({ operation: "astro.relative.chart", params: { lat: "26n04", lon: "119e19" } });
  expect(result.result.chart.objects[0].id).toBe("Sun");
});
