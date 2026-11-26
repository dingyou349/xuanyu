import React, { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { chooseOpenOption, chooseSelectOption, openSelect } from "./helpers/select";

const api = vi.hoisted(() => ({ publicApi: vi.fn(), native: vi.fn() }));
vi.mock("../src/api", () => ({ publicApi: api.publicApi }));
vi.mock("../src/platform/tauriBridge", async original => ({
  ...(await original<typeof import("../src/platform/tauriBridge")>()),
  calculateChartNative: api.native,
}));

import { COMPLETE_MODULE_DIRECTORY } from "../src/components/moduleForm/completeModuleDirectory";
import { useTechniqueCalculation } from "../src/hooks/useTechniqueCalculation";
import { AstroSettingsSidebar, DEFAULT_ASTRO_SETTINGS, type AstroSettings } from "../src/renderers/AstroSettingsSidebar";

const base = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120,
  gender: "male", hsys: 1, zodiacal: 0, termsVariant: 2, triplicity: "Ptolemaic",
  options: { termsVariant: 2, triplicity: "Ptolemaic", pdTimeKey: "Naibod" } };
const initialChart = { kind: "astrology", name: "测试", params: base,
  result: { chart: { objects: [{ id: "Sun", lon: 1 }] } } } as any;

function Workspace({ realtime = true }: { realtime?: boolean }) {
  const [chart, setChart] = useState(initialChart);
  const [settings, setSettings] = useState<AstroSettings>({ ...DEFAULT_ASTRO_SETTINGS, realtime,
    termsVariant: 2, triplicity: "Ptolemaic" });
  const calculation = useTechniqueCalculation({
    modules: COMPLETE_MODULE_DIRECTORY, chart, activeProfile: { ...base, name: "测试" } as any,
    setKind: vi.fn(), setMobileView: vi.fn(), setShowTimeEdit: vi.fn(),
    setCoordinatesCollapsed: vi.fn(), setWorkspaceWide: vi.fn(), setNotice: vi.fn(),
    openResult: next => setChart(next),
  });
  return <AstroSettingsSidebar chartData={chart} settings={settings} onUpdateSettings={setSettings}
    onRecalculate={params => calculation.triggerTechnique("astrology", params, undefined, { force: true })} />;
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  api.native.mockImplementation(async ({ params }: any) => ({ ...initialChart, params }));
});

describe("西占界系工作台", () => {
  it("实时切换经过完整排盘，回到默认值不会复活旧的顶层或嵌套界系", async () => {
    render(<Workspace />);
    const terms = openSelect("界道取值");
    expect(terms).toHaveTextContent("经典传本");
    expect(screen.getByRole("option", { name: "托勒密界·经典传本", selected: true })).toBeInTheDocument();
    chooseOpenOption("迦勒底界");
    await waitFor(() => expect(api.native).toHaveBeenCalledTimes(1));
    expect(api.native.mock.calls[0][0]).toMatchObject({ fullAstrology: true,
      params: { termsVariant: 3, options: { termsVariant: 3, pdTimeKey: "Naibod" } } });
    chooseSelectOption("界道取值", "埃及界");
    await waitFor(() => expect(api.native).toHaveBeenCalledTimes(2));
    expect(api.native.mock.calls[1][0]).toMatchObject({ fullAstrology: true,
      params: { termsVariant: 0, options: { termsVariant: 0, pdTimeKey: "Naibod" } } });
    expect(api.publicApi).not.toHaveBeenCalled();
  });

  it("关闭实时重算后，选择默认界系只在手动重算时生效", async () => {
    render(<Workspace realtime={false} />);
    chooseSelectOption("界道取值", "埃及界");
    expect(api.native).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /重算盘面/ }));
    await waitFor(() => expect(api.native).toHaveBeenCalledTimes(1));
    expect(api.native.mock.calls[0][0].params).toMatchObject({ termsVariant: 0, options: { termsVariant: 0 } });
  });

  it("自定义表保存后连同界系一起进入重算请求", async () => {
    render(<Workspace />);
    chooseSelectOption("界道取值", "自定义界表");
    expect(screen.getByRole("dialog", { name: "自定义界表" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "保存并生效" }));
    await waitFor(() => expect(api.native).toHaveBeenCalledTimes(1));
    const sent = api.native.mock.calls[0][0].params;
    expect(sent.termsVariant).toBe(4);
    expect(sent.customTermsDay).toHaveLength(12);
    expect(sent.customTermsNight).toBeNull();
    expect(sent.options).toMatchObject({ termsVariant: 4, customTermsDay: sent.customTermsDay, customTermsNight: null });
  });

  it("切换流派时应用相位容许度，切回默认时清除旧覆盖", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<Workspace />);
    chooseSelectOption("流派预设", "Ptolemy");
    await waitFor(() => expect(api.native).toHaveBeenCalledTimes(1));
    expect(api.native.mock.calls[0][0].params).toMatchObject({ termsVariant: 1,
      orbs: { Venus: 7 }, options: { termsVariant: 1, orbs: { Venus: 7 } } });
    chooseSelectOption("流派预设", "Brennan");
    await waitFor(() => expect(api.native).toHaveBeenCalledTimes(2));
    expect(api.native.mock.calls[1][0].params).toMatchObject({ termsVariant: 0,
      orbs: null, options: { termsVariant: 0, orbs: null } });
  });
});
