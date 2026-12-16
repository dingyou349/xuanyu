import React from "react";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CityPickerModal } from "../src/components/CityPickerModal";
import { chooseSelectValue } from "./helpers/select";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/module-form/completeModuleDirectory";
import { sanitizeCalculateBody } from "../src/platform/calculateContractParams";
import { useTechniqueCalculation } from "../src/hooks/useTechniqueCalculation";

const api = vi.hoisted(() => ({ publicApi: vi.fn() }));
vi.mock("../src/direction/ReturnLocationMap", () => ({ ReturnLocationMap: () => <div>地图占位</div> }));
vi.mock("../src/api", async (original) => ({ ...(await original<typeof import("../src/api")>()), publicApi: api.publicApi }));

describe("地占地点选择", () => {
  it("按所选日期返回地点的夏令时偏移并允许明确手选", () => {
    const confirm = vi.fn();
    render(<CityPickerModal staged isOpen initialCityName="杭州" initialLatitude={30} initialLongitude={120}
      initialZone="+08:00" applySelectedZone timeZoneDate="2026-07-01" onCancel={() => {}} onConfirm={confirm} />);
    fireEvent.click(screen.getByRole("option", { name: /伦敦/ }));
    expect(screen.getByRole("combobox", { name: "地点时区" })).toHaveAttribute("data-value", "+01:00");
    chooseSelectValue("地点时区", "-05:00");
    fireEvent.click(screen.getByRole("button", { name: "确定" }));
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ city: "伦敦", zone: "-05:00" }));
  });

  it("缺少初始坐标时不会虚构地点；手输坐标必须完整且在范围内", () => {
    const confirm = vi.fn();
    render(<CityPickerModal staged isOpen applySelectedZone timeZoneDate="2026-07-01" initialZone="+08:00" onCancel={() => {}} onConfirm={confirm} />);
    const submit = screen.getByRole("button", { name: "确定" });
    expect(screen.getByText("尚未选择地点")).toBeInTheDocument();
    expect(submit).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "应用" }));
    expect(screen.getByRole("alert")).toHaveTextContent("经纬度");
    fireEvent.change(screen.getByLabelText("手输纬度"), { target: { value: "91" } });
    fireEvent.change(screen.getByLabelText("手输经度"), { target: { value: "181" } });
    fireEvent.click(screen.getByRole("button", { name: "应用" }));
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByLabelText("手输纬度"), { target: { value: "0" } });
    fireEvent.change(screen.getByLabelText("手输经度"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "应用" }));
    expect(submit).toBeEnabled();
    fireEvent.click(submit);
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ latitude: 0, longitude: 0 }));
  });

  it("赤道坐标作为有效初始地点，并按选定日期使用自动时区", () => {
    const confirm = vi.fn();
    render(<CityPickerModal staged isOpen initialCityName="赤道" initialLatitude={0} initialLongitude={78}
      initialZone="+08:00" applySelectedZone timeZoneDate="1990-01-01" onCancel={() => {}} onConfirm={confirm} />);
    expect(screen.getByLabelText("手输纬度")).toHaveValue("0");
    fireEvent.click(screen.getByRole("option", { name: /伦敦/ }));
    fireEvent.click(screen.getByRole("button", { name: "确定" }));
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ city: "伦敦", zone: "+00:00" }));
  });
});

describe("地占重算请求链", () => {
  const params = {
    date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male", hsys: 0, zodiacal: 0,
    options: { seed: 19900101, question: "测试", castNumbers: "1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16", direction: "RTL", reconciler: false },
  };
  const chart = { kind: "geomancy", name: "测试", params, result: {} } as any;

  it("合并现有报数并清除覆盖，迟到的旧响应和失败不会替换当前盘", async () => {
    const requests: Array<{ body: any; resolve: (value: any) => void; reject: (error: Error) => void }> = [];
    api.publicApi.mockReset().mockImplementation((_path, _method, body) => new Promise((resolve, reject) => requests.push({ body, resolve, reject })));
    const openResult = vi.fn(), setNotice = vi.fn();
    const hook = renderHook(() => useTechniqueCalculation({
      modules: COMPLETE_MODULE_DIRECTORY, chart, activeProfile: { ...params, name: "测试" } as any,
      setKind: vi.fn(), setMobileView: vi.fn(), setShowTimeEdit: vi.fn(), setCoordinatesCollapsed: vi.fn(),
      setWorkspaceWide: vi.fn(), setNotice, openResult,
    }));
    act(() => hook.result.current.triggerTechnique("geomancy", { options: { seed: 19900101, direction: undefined } } as any, undefined, { force: true }));
    expect(hook.result.current.calculating).toBe(true);
    const first = sanitizeCalculateBody(requests[0].body) as any;
    expect(first.params.options).toEqual({ seed: 19900101, question: "测试", castNumbers: params.options.castNumbers, reconciler: false });
    act(() => hook.result.current.triggerTechnique("geomancy", { options: { seed: 19900101, tradition: "arabic_raml", direction: undefined, reconciler: undefined } } as any, undefined, { force: true }));
    const second = sanitizeCalculateBody(requests[1].body) as any;
    expect(second.params.options).toEqual({ seed: 19900101, question: "测试", castNumbers: params.options.castNumbers, tradition: "arabic_raml" });
    await act(async () => requests[1].resolve({ ...chart, params: second.params, result: { profile: "arabic_raml" } }));
    await waitFor(() => expect(hook.result.current.calculating).toBe(false));
    expect(openResult).toHaveBeenCalledTimes(1); expect(openResult.mock.calls[0][0].result).toEqual({ profile: "arabic_raml" });
    await act(async () => requests[0].resolve({ ...chart, params: first.params, result: { profile: "stale" } }));
    expect(openResult).toHaveBeenCalledTimes(1);
    act(() => hook.result.current.triggerTechnique("geomancy", { options: { seed: 19900101, direction: "LTR" } } as any, undefined, { force: true }));
    await act(async () => requests[2].reject(new Error("测试失败")));
    await waitFor(() => expect(hook.result.current.calculating).toBe(false));
    expect(openResult).toHaveBeenCalledTimes(1);
    expect(setNotice).toHaveBeenLastCalledWith(expect.stringContaining("测试失败"));
  });
});
