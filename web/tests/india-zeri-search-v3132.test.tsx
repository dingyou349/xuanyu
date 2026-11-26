import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { IndiaZeriSearch } from "../src/renderers/zeri/IndiaZeriSearch";
import { invokeUniversalBackendRpc } from "../src/platform/tauriBridge";
import { chooseSelectOption } from "./helpers/select";

vi.mock("../src/platform/tauriBridge", async importOriginal => ({ ...await importOriginal<typeof import("../src/platform/tauriBridge")>(), invokeUniversalBackendRpc: vi.fn() }));
const props = { chart: { params: { latitude: -33.9, longitude: 0, cityName: "搜索地点" } }, dateStr: "2026-11-07", timeStr: "10:00:00", zone: "+05:30", initialScanOptions: { ayanamsa: "raman", nodeType: "true" } };
beforeEach(() => { vi.mocked(invokeUniversalBackendRpc).mockReset(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it("搜索使用独立本命和口径，修改输入后选行仍使用冻结的地点和岁差", async () => {
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: { intervals: [{ start: "2026-11-07 12:00", end: "2026-11-07 13:00", pick: "2026-11-07 12:30" }] } } as any);
  const pick = vi.fn();
  render(<IndiaZeriSearch {...props} onPickSearch={pick} />);
  chooseSelectOption("本命月宿", /^2\./);
  chooseSelectOption("本命月座", "白羊");
  fireEvent.click(screen.getByRole("button", { name: "找局" }));
  await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalledOnce());
  expect(vi.mocked(invokeUniversalBackendRpc).mock.calls[0]).toMatchObject(["indiaelectionscan/scan", {
    zone: "+05:30", gpsLat: -33.9, gpsLon: 0, ayanamsa: "raman", nodeType: "true", natal: { moonNak: 2, moonSign: 0 },
    startDate: "2026-11-07", startTime: "00:00", endDate: "2026-11-07", endTime: "23:59",
  }, { signal: expect.any(AbortSignal) }]);
  await screen.findByRole("button", { name: "2026-11-07 12:00" });
  fireEvent.click(screen.getByRole("tab", { name: "扫描设置" }));
  fireEvent.change(screen.getByLabelText("找局经度"), { target: { value: "42" } });
  fireEvent.click(screen.getByRole("tab", { name: "找局结果(1)" }));
  expect(screen.getByText(/上一次找局/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "2026-11-07 12:00" }));
  expect(pick).toHaveBeenCalledWith(expect.objectContaining({ dateStr: "2026-11-07", timeStr: "12:30:00", zone: "+05:30", latitude: -33.9, longitude: 0, pos: "搜索地点" }), { ayanamsa: "raman", nodeType: "true" });
});

it("缺少搜索经纬度时提示错误且不请求", async () => {
  render(<IndiaZeriSearch {...props} chart={{ params: {} }} onPickSearch={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "找局" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("地点");
  expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
});
