import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { relocationAsc, relocationBirth, relocationChart, relocationLondon, relocationReference } from "./support/relocationV314";
import { resetStudioPreferencesForTest } from "../src/hooks/useStudioPreferences";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("../src/direction/astroPredictiveNativeRpc", () => ({ invokeAstroPredictiveNative: invoke }));
vi.mock("../src/ai/original/astro/derivedAstroSnapshot", () => ({ saveDerivedAstroSnapshot: vi.fn() }));
vi.mock("../src/renderers/astro/AstroWheel", () => ({ AstroWheel: ({ chartData }: any) => <div>轮盘 {chartData.result.chart.objects.find((point: any) => point.id === "Asc").lon}</div> }));
vi.mock("../src/platform/tauriBridge", () => ({ isTauri: () => false, invokeUniversalBackendRpc: vi.fn(async () => ({ ResultCode: 0, Result: relocationLondon.classical })) }));
vi.mock("../src/components/CityPickerModal", () => ({
  CityPickerModal: ({ isOpen, onConfirm }: any) => isOpen ? <div role="dialog"><button onClick={() => onConfirm({ latitude: 51.5, longitude: -0.12, city: "伦敦" })}>选择伦敦</button></div> : null,
}));

import { AuxiliaryDerivedLabs } from "../src/renderers/auxiliary/AuxiliaryDerivedLabs";

const params = relocationChart.params;
const chart = relocationChart;

beforeEach(() => {
  resetStudioPreferencesForTest({ auxiliary: { mode: "pro", pinned: true } });
});
afterEach(() => { cleanup(); vi.resetAllMocks(); });

describe("重置盘右侧页签", () => {
  it("更换地点重算时隐藏旧盘，完成后保留已选的相位页", async () => {
    let finish!: (value: unknown) => void;
    invoke.mockImplementation((_endpoint, request) => request.method === "relocation" && request.params.relocLon === "0w07"
      ? new Promise(resolve => { finish = resolve; }) : Promise.resolve(relocationReference(request)));
    render(<AuxiliaryDerivedLabs method="relocation" chart={chart} chartParams={params} sourceChart={chart} />);
    await screen.findByText(`轮盘 ${relocationAsc(relocationBirth)}`);
    fireEvent.click(screen.getByRole("tab", { name: "完整古典盘面" }));
    fireEvent.click(await screen.findByRole("tab", { name: "相位" }));
    fireEvent.click(screen.getAllByRole("button", { name: /出生地/ })[0]);
    fireEvent.click(screen.getByRole("button", { name: "选择伦敦" }));
    await waitFor(() => expect(invoke.mock.calls.filter(([, request]) => request.method === "relocation")).toHaveLength(2));
    expect(screen.queryByText(`轮盘 ${relocationAsc(relocationBirth)}`)).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("正在计算重置盘");
    await act(async () => finish(structuredClone(relocationLondon.result)));
    expect(await screen.findByText(`轮盘 ${relocationAsc(relocationLondon)}`)).toBeVisible();
    expect(screen.getByRole("tab", { name: "相位" })).toHaveAttribute("aria-selected", "true");
  });
});
