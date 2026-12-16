import React, { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { DirectionMobileBar } from "../src/direction/DirectionMobileBar";
import { ORDERED_DIRECTION_TECHNIQUES } from "../src/direction/directionConstants";
import { DirectionRadixModal } from "../src/direction/DirectionRadixModal";
import { MobileSheetScopeProvider } from "../src/components/shared/MobileSheetScope";
import { FieldSelect } from "../src/components/shared/FieldSelect";
import { ResponsiveWorkbench } from "../src/components/workbench/ResponsiveWorkbench";
import { WorkbenchVisibility } from "../src/components/shared/WorkbenchVisibility";
import { AstroEphemerisOriginalPanel } from "../src/direction/AstroEphemerisOriginalPanel";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: () => false,
  invokeUniversalBackendRpc: rpc,
  calculateChartNative: vi.fn(),
}));

function stubPhoneViewport() {
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query,
    matches: query.includes("767") || query.includes("1023") || query.includes("900") || query.includes("899"),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

beforeEach(() => {
  localStorage.clear();
  stubPhoneViewport();
  rpc.mockReset();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("星运移动端 Apple HIG 专属交互与严格作用域隔离", () => {
  it("精简移动端顶栏：去重 AI/工具入口，保留样式与本命基准图标，支持水平轻扫切技法", () => {
    const onSelectTechnique = vi.fn();
    const onOpenDisplay = vi.fn();
    const onOpenRadixEditor = vi.fn();
    const onOpenTechniqueDrawer = vi.fn();
    const ref = React.createRef<HTMLButtonElement>();

    render(
      <DirectionMobileBar
        currentTab={ORDERED_DIRECTION_TECHNIQUES[0].key}
        currentTechniqueName={ORDERED_DIRECTION_TECHNIQUES[0].name}
        compactTechniqueRail
        techniquePickerOnly
        techniqueDrawerOpen={false}
        techniqueDrawerTrigger={ref}
        onSelectTechnique={onSelectTechnique}
        onPrepare={vi.fn()}
        onOpenTechniqueDrawer={onOpenTechniqueDrawer}
        onOpenDisplay={onOpenDisplay}
        onOpenRadixEditor={onOpenRadixEditor}
        onOpenToolsDrawer={vi.fn()}
      />,
    );

    expect(screen.queryByRole("button", { name: "星运工具（移动）" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "打开盘面显示与样式" }));
    expect(onOpenDisplay).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "查看或编辑本命基准" }));
    expect(onOpenRadixEditor).toHaveBeenCalledTimes(1);

    const pill = screen.getByRole("button", { name: new RegExp(`推运技法.*${ORDERED_DIRECTION_TECHNIQUES[0].name}`) });
    fireEvent.pointerDown(pill, { pointerId: 1, pointerType: "touch", clientX: 220, clientY: 80 });
    fireEvent.pointerMove(pill, { pointerId: 1, pointerType: "touch", clientX: 150, clientY: 82 });
    fireEvent.pointerUp(pill, { pointerId: 1, pointerType: "touch", clientX: 150, clientY: 82 });

    expect(onSelectTechnique).toHaveBeenCalledWith(ORDERED_DIRECTION_TECHNIQUES[1].key);
  });

  it("星运作用域内 FieldSelect 在手机端自动切换为 iOS 底部 Action Sheet（>8 项含内置搜索），作用域外保持不变", () => {
    const manyOptions = Array.from({ length: 12 }, (_, idx) => ({
      value: `opt-${idx}`,
      label: idx === 7 ? "普拉西度分宫制" : `分宫方案 ${idx + 1}`,
    }));

    function ScopedFixture() {
      const [val, setVal] = useState("opt-0");
      return (
        <>
          <MobileSheetScopeProvider nativeMobileSelect>
            <FieldSelect ariaLabel="星运分宫制" label="分宫制" value={val} onChange={setVal} options={manyOptions} />
          </MobileSheetScopeProvider>
          <FieldSelect ariaLabel="其他板块分宫制" value="opt-0" onChange={vi.fn()} options={manyOptions.slice(0, 3)} />
        </>
      );
    }

    render(<ScopedFixture />);
    const scopedTrigger = screen.getByRole("combobox", { name: "星运分宫制" });
    const outsideTrigger = screen.getByRole("combobox", { name: "其他板块分宫制" });
    expect(scopedTrigger).toHaveAttribute("data-mobile-sheet-select", "true");
    expect(outsideTrigger).not.toHaveAttribute("data-mobile-sheet-select");

    fireEvent.click(scopedTrigger);
    const dialog = screen.getByRole("dialog", { name: "分宫制" });
    const search = within(dialog).getByRole("searchbox");
    fireEvent.change(search, { target: { value: "普拉西度" } });
    const option = within(dialog).getByRole("option", { name: "普拉西度分宫制" });
    fireEvent.click(option);

    expect(scopedTrigger).toHaveAttribute("data-value", "opt-7");
    expect(scopedTrigger).toHaveTextContent("普拉西度分宫制");
  });

  it("Apple Maps 极简手势抽屉仅在 minimalWorkbenchSheet 作用域内省略 detent 顶条", () => {
    render(
      <WorkbenchVisibility.Provider value>
        <MobileSheetScopeProvider minimalWorkbenchSheet>
          <ResponsiveWorkbench
            title="流年法"
            className="test-direction-wb"
            stage={<div>盘面</div>}
            settings={<div>流年设置内容</div>}
            details={<div>流年相位内容</div>}
            settingsOpen
            onSettingsOpenChange={vi.fn()}
          />
        </MobileSheetScopeProvider>
      </WorkbenchVisibility.Provider>,
    );

    expect(document.querySelector(".direction-mobile-minimal-sheet")).not.toBeNull();
    expect(document.querySelector(".xy-sheet-detent-bar")).toBeNull();
  });

  it("DirectionRadixModal 在手机端渲染为带拖拽把手的原生底部抽屉", () => {
    const dialogRef = React.createRef<HTMLDivElement>();
    render(
      <MobileSheetScopeProvider nativeMobileSelect>
        <DirectionRadixModal
          open
          compactViewport
          rebuildingRadix={false}
          radixDialogRef={dialogRef}
          radixDate="1990-01-01"
          setRadixDate={vi.fn()}
          manualRadixDate={false}
          setManualRadixDate={vi.fn()}
          radixNativeDateSupported={() => true}
          radixTime="12:00:00"
          setRadixTime={vi.fn()}
          radixZone="+08:00"
          setRadixZone={vi.fn()}
          radixLat="39.9"
          setRadixLat={vi.fn()}
          radixLon="116.4"
          setRadixLon={vi.fn()}
          radixCityName="北京"
          setRadixCityName={vi.fn()}
          radixHsys="1"
          setRadixHsys={vi.fn()}
          radixZodiacal="0"
          setRadixZodiacal={vi.fn()}
          radixAyanamsa="0"
          setRadixAyanamsa={vi.fn()}
          radixAyanT0=""
          setRadixAyanT0={vi.fn()}
          radixAyanDeg=""
          setRadixAyanDeg={vi.fn()}
          errorText=""
          onClose={vi.fn()}
          onSave={vi.fn()}
        />
      </MobileSheetScopeProvider>,
    );

    const dialog = screen.getByRole("dialog", { name: "设定星运本命基准盘" });
    expect(dialog).toHaveClass("direction-mobile-sheet-dialog");
    expect(dialog.querySelector('[data-slot="drawer-swipe-handle"]')).not.toBeNull();
    expect(screen.getByRole("button", { name: "关闭本命基准编辑器" })).toBeInTheDocument();
  });

  it("星历移动端默认使用 iOS 分组事件卡片流并支持卡片/表格切换", async () => {
    rpc.mockResolvedValue({
      ResultCode: 0,
      Result: {
        params: { limits: {} },
        ingresses: [{ datetime: "2026-03-20 12:00:00", body: "Sun", toSign: "Aries", lon: 0 }],
        stations: [],
        lunarPhases: [],
        eclipses: [],
        transitAspects: [],
        dailyPositions: [],
        riseSet: [],
        phenomena: [],
        heliacal: [],
      },
    });
    const chart: any = {
      params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", lat: "30n00", lon: "120e00" },
      result: { chart: { objects: [{ id: "Sun", lon: 280 }] } },
    };

    render(
      <WorkbenchVisibility.Provider value>
        <MobileSheetScopeProvider minimalWorkbenchSheet nativeMobileSelect>
          <AstroEphemerisOriginalPanel chart={chart} savedView={{ start: "2026-03-01", end: "2026-03-31", tab: "事件" }} />
        </MobileSheetScopeProvider>
      </WorkbenchVisibility.Provider>,
    );

    expect(await screen.findByText("2026-03-20 12:00:00")).toBeVisible();
    expect(document.querySelector(".ephemeris-mobile-card-row")).not.toBeNull();
    expect(screen.getByRole("button", { name: "查看 2026-03-20 12:00:00 的天象盘" })).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "表格" }));
    expect(document.querySelector(".ephemeris-mobile-card-row")).toBeNull();
    expect(screen.getByRole("table", { name: "入座" })).toBeVisible();
  });
});
