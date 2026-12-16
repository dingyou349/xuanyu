import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { chooseSelectValue } from "./helpers/select";

vi.mock("../src/renderers/astro/AstroWheel", () => ({ AstroWheel: () => <div role="img" aria-label="量化盘星盘" /> }));
vi.mock("../src/platform/tauriBridge", async (original) => ({
  ...(await original<typeof import("../src/platform/tauriBridge")>()), calculateChartNative: vi.fn(),
}));
import { calculateChartNative } from "../src/platform/tauriBridge";
import { getStoredUranianDisplay, saveUranianDisplay } from "../src/ai/original/astro/UranianDialStyle";
import { AuxiliaryMidpointPanel } from "../src/renderers/auxiliary/AuxiliaryMidpointPanel";
import { resetStudioPreferencesForTest } from "../src/hooks/useStudioPreferences";

const natal = { result: { chart: { objects: [{ id: "Sun", lon: 1 }], houses: [{ id: "House1", lon: 10 }] } } };
const quant = { midpoints: [], aspects: {} };
const params = { date: "1990-01-01", time: "00:02:00", zone: "+08:00", latitude: 30, longitude: 120 };
function mount(overrides: Record<string, unknown> = {}) {
  return render(<AuxiliaryMidpointPanel natal={natal} quant={quant} params={{ ...params, ...overrides }} natalLoading={false} natalError="" />);
}
const requests = () => vi.mocked(calculateChartNative).mock.calls.map(([arg]) => arg as { kind: string; params: Record<string, unknown> });
beforeEach(() => {
  resetStudioPreferencesForTest({ auxiliary: { mode: "pro", pinned: true } });
  saveUranianDisplay({ school: "classic", orb: 1, orbPersonal: 1, showHouseFrames: true, showDeclination: true, strictFactors: false, mpCoord: "lon" });
  vi.mocked(calculateChartNative).mockReset().mockImplementation(async ({ kind, params }) => {
    const p = (params ?? {}) as Record<string, unknown>;
    return kind === "germany"
      ? { result: { ...quant, ...(p.mpCoord ? { coordMidpoints: { coord: p.mpCoord, midpoints: [], contacts: [] } } : {}) } }
      : natal;
  });
});
afterEach(() => { cleanup(); saveUranianDisplay({ mpCoord: "lon" }); });

it("以参考端的五种步长调整民用时刻，并同时重算中点和星盘", async () => {
  mount();
  expect(screen.getByLabelText("中点时间步长")).toHaveAttribute("data-value", "4m");
  fireEvent.click(screen.getByRole("button", { name: "中点时间后退" }));
  await waitFor(() => expect(requests()).toHaveLength(2));
  expect(requests().every(r => r.params.date === "1989-12-31" && r.params.time === "23:58:00" && r.params.ad === 1)).toBe(true);
  expect(screen.getByLabelText("中点年份")).toHaveValue(1989);
  chooseSelectValue("中点时间步长", "1y");
  fireEvent.click(screen.getByRole("button", { name: "中点时间前进" }));
  await waitFor(() => expect(requests()).toHaveLength(4));
  expect(requests().slice(2).every(r => r.params.date === "1990-12-31" && r.params.time === "23:58:00")).toBe(true);
});

it("逐项编辑时间与时区并正确传递公元前后，年份无效时不提交", async () => {
  mount({ date: "0044-03-15", ad: -1, time: "12:00:00" });
  expect(screen.getByLabelText("中点纪元")).toHaveAttribute("data-value", "-1");
  chooseSelectValue("中点纪元", "1");
  await waitFor(() => expect(requests()).toHaveLength(2));
  expect(requests().every(r => r.params.date === "0044-03-15" && r.params.ad === 1)).toBe(true);
  chooseSelectValue("中点时区", "-05:00");
  await waitFor(() => expect(requests()).toHaveLength(4));
  expect(requests().slice(2).every(r => r.params.zone === "-05:00")).toBe(true);
  fireEvent.change(screen.getByLabelText("中点年份"), { target: { value: "0" } });
  fireEvent.blur(screen.getByLabelText("中点年份"));
  expect(screen.getByRole("alert")).toHaveTextContent("年份");
  expect(requests()).toHaveLength(4);
});

it("坐标偏好跨页面恢复并实时同步；黄经不沿用旧的赤经或赤纬参数", async () => {
  act(() => { saveUranianDisplay({ mpCoord: "decl" }); });
  expect(getStoredUranianDisplay().mpCoord).toBe("decl");
  const mounted = mount({ mpCoord: "ra" });
  expect(screen.getByLabelText("中点坐标")).toHaveAttribute("data-value", "decl");
  await waitFor(() => expect(requests().find(r => r.kind === "germany")?.params.mpCoord).toBe("decl"));
  chooseSelectValue("中点坐标", "ra");
  await waitFor(() => expect(requests().filter(r => r.kind === "germany").at(-1)?.params.mpCoord).toBe("ra"));
  expect(getStoredUranianDisplay().mpCoord).toBe("ra");
  chooseSelectValue("中点坐标", "lon");
  await waitFor(() => expect(requests().filter(r => r.kind === "germany").at(-1)?.params.mpCoord).toBeUndefined());
  expect(getStoredUranianDisplay().mpCoord).toBe("lon");
  act(() => { saveUranianDisplay({ mpCoord: "decl" }); });
  await waitFor(() => expect(screen.getByLabelText("中点坐标")).toHaveAttribute("data-value", "decl"));
  mounted.unmount();
  mount();
  expect(screen.getByLabelText("中点坐标")).toHaveAttribute("data-value", "decl");
});


it("快速修改时忽略较早完成的中点与星盘请求", async () => {
  const pending: Array<(value: any) => void> = [];
  vi.mocked(calculateChartNative).mockImplementation(() => new Promise(resolve => { pending.push(resolve); }));
  mount();
  fireEvent.click(screen.getByRole("button", { name: "中点时间前进" }));
  await waitFor(() => expect(pending).toHaveLength(2));
  chooseSelectValue("中点坐标", "ra");
  await waitFor(() => expect(pending).toHaveLength(4));
  await act(async () => {
    pending[2]({ result: { ...quant, coordMidpoints: { coord: "ra", midpoints: [{ idA: "Mars", idB: "Venus", value: 45 }], contacts: [] } } });
    pending[3](natal);
  });
  expect(await screen.findByRole("group", { name: "火星 / 金星" })).toBeInTheDocument();
  await act(async () => {
    pending[0]({ result: { midpoints: [{ idA: "Sun", idB: "Moon", lon: 1, sign: "Aries", signlon: 1 }], aspects: {} } });
    pending[1](natal);
  });
  expect(screen.getByRole("group", { name: "火星 / 金星" })).toBeInTheDocument();
  expect(screen.queryByRole("group", { name: "太阳 / 月亮" })).not.toBeInTheDocument();
});
