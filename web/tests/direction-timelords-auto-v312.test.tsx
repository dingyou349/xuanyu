import { act, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WesternTimeLordsPanel } from "../src/components/result/WesternTimeLordsPanel";
import type { Chart } from "../src/types";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("../src/platform/tauriBridge", () => ({ invokeUniversalBackendRpc: rpc }));
const chart = (jd: number) => ({ kind: "astrology", params: { zone: "+08:00" }, result: { chart: { date: { jd, utcoffset: "+08:00" }, isDiurnal: true } } }) as unknown as Chart;
const result = (date: string) => ({ ResultCode: 0, completeWesternTimingAvailable: false, Result: Array.from({ length: 9 }, () => ({ mainDirect: "Sun", subDirect: [{ subDirect: "Sun", date }] })) });

describe("星运法达星限自动取数", () => {
  it("进入即以真实本命参数计算，换盘时丢弃过期响应", async () => {
    let finishOld!: (v: unknown) => void;
    rpc.mockReset().mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; })).mockResolvedValueOnce(result("2000-01-01"));
    const view = render(<WesternTimeLordsPanel chart={chart(2447892)} initialMethod="firdaria" autoCalculate />);
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("western/timing/compute", expect.objectContaining({ method: "firdaria", jd: 2447892 })));
    view.rerender(<WesternTimeLordsPanel chart={chart(2451545)} initialMethod="firdaria" autoCalculate />);
    expect((await screen.findByLabelText("西占传统时限真实结果")).textContent).toContain("2000-01-01");
    await act(async () => { finishOld(result("1990-01-01")); });
    expect(screen.getByLabelText("西占传统时限真实结果").textContent).not.toContain("1990-01-01");
  });
});
