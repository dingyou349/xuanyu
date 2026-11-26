import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AstroOriginalSynastryNative } from "../src/components/result/AstroOriginalSynastryNative";

vi.mock("../src/renderers/AstroInfoDeck", () => ({ AstroInfoDeck: () => null }));
const a = { id: "a", name: "甲", gender: "male" as const, date: "1991-08-21", time: "14:30:00",
  zone: "+08:00", latitude: 31.23, longitude: 121.48, createdAt: 1, updatedAt: 1 };
const b = { id: "b", name: "乙", gender: "female" as const, date: "1993-12-04", time: "09:03:00",
  zone: "+05:30", latitude: 0, longitude: 0, createdAt: 2, updatedAt: 2 };

afterEach(() => { cleanup(); vi.unstubAllGlobals(); sessionStorage.clear(); });

it("网页实际桥接在双方本命及派生盘请求中保留自定义岁差和真实出生信息", async () => {
  sessionStorage.clear();
  const requests: any[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    const request = JSON.parse(String(init.body));
    if (url.includes("/api/v1/pc/operations")) {
      requests.push(request);
      return Response.json({ response: { ResultCode: 0, Result: {
        params: request.params,
        chart: { objects: [{ id: "Sun", lon: 10 }, { id: "Moon", lon: 80 }],
          houses: [{ id: "House1", lon: 0 }] },
      } } });
    }
    if (url.includes("/api/v1/predict/native")) {
      const chart = { chart: { objects: [{ id: "Sun", lon: 10 }, { id: "Moon", lon: 80 }], houses: [{ id: "House1", lon: 0 }] } };
      return Response.json({ ResultCode: 0, Result: request.method === "relative_compare"
        ? { inner: chart, outer: chart, inToOutAsp: [], outToInAsp: [], inToOutAnti: [], outToInAnti: [],
          inToOutCAnti: [], outToInCAnti: [], inToOutMidpoint: {}, outToInMidpoint: {} }
        : { score: 75, aspects: [], highlights: [], challenges: [] } });
    }
    throw Error(`意外的计算端点 ${url}`);
  }));
  render(<AstroOriginalSynastryNative partnerA={a} partnerB={b} baseParams={{
    hsys: 24, zodiacal: 1, siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 23.4,
  }} />);
  await screen.findByRole("img", { name: /比较盘/ });
  expect(requests).toHaveLength(2);
  for (const request of requests) expect(request).toMatchObject({ operation: "astro.relative.chart",
    params: { hsys: 24, zodiacal: 1, siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 23.4 } });
  expect(requests[0].params).toMatchObject({ date: a.date, time: a.time, zone: a.zone, gender: true });
  expect(requests[1].params).toMatchObject({ date: b.date, time: b.time, zone: b.zone, lat: "0n00", lon: "0e00", gender: false });
  fireEvent.click(screen.getByRole("tab", { name: "时空中点盘" }));
  await waitFor(() => expect(requests).toHaveLength(3));
  expect(requests[2]).toMatchObject({ operation: "astro.relative.chart", params: {
    hsys: 24, zodiacal: 1, siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 23.4, gender: true,
  } });
  fireEvent.click(screen.getByRole("tab", { name: "马克尼斯盘" }));
  await waitFor(() => expect(requests).toHaveLength(5));
  expect(requests[3].params.gender).toBe(true);
  expect(requests[4].params).toMatchObject({ gender: false, userAyanT0: 2451545, userAyanDeg: 23.4 });
});
