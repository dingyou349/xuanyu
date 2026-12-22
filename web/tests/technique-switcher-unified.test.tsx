import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { TechniquePicker } from "../src/pages/technique/TechniquePicker";
import { TechniqueInput } from "../src/pages/technique/TechniqueInput";
import { TechniqueRail } from "../src/components/workbench/TechniqueRail";
import { Tabs } from "../src/components/ui/tabs";
import {
  StudioCommandBar,
  StudioCommandBarLeftExtraProvider,
  StudioModeSwitch,
} from "../src/components/workbench/StudioCommandBar";
import { WorkbenchChromeProvider } from "../src/components/workbench/WorkbenchChromeContext";
import { DirectionContextBar } from "../src/direction/DirectionContextBar";
import { formatGlobalTechniqueSwitcherLabel } from "../src/app/useAppWorkbenchChrome";
import { QuantViewTabs } from "../src/renderers/auxiliary/QuantViewTabs";
import { TopBarActions } from "../src/shell/TopBarActions";
import { TECHNIQUE_MENU } from "../src/design/techniqueMenu";

function stubViewport(compact: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query,
    matches: query.includes("max-width") ? compact : false,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("App Library TechniquePicker 全览画布与分组子技法浮层", () => {
  it("多子项家族统一卡高并保留当前子项标识，点击项数角标或卡片流畅展开分组浮层", () => {
    stubViewport(false);
    const onSelect = vi.fn();
    render(
      <TechniquePicker
        open
        currentMenuId="auxchart"
        currentSubtabId="zodiacsystems"
        onClose={vi.fn()}
        onSelect={onSelect}
      />,
    );

    // 卡片上直接显示当前所在子项标签，同时展开「黄历」子面板可一键直达老黄历
    const calendarExpand = screen.getByRole("button", { name: "展开「黄历」的子技法" });
    expect(calendarExpand).toHaveTextContent("4 项");
    fireEvent.click(calendarExpand);
    const calendarPanel = screen.getByRole("region", { name: "黄历的子技法" });
    fireEvent.click(within(calendarPanel).getByRole("button", { name: /老黄历/ }));
    expect(onSelect).toHaveBeenCalledWith("calendar", "calendar", "huangli");

    // 辅盘 14 项在次行展示当前子项「黄道制」，避免挤压主标题「辅盘」截断
    const auxBtn = screen.getByRole("button", { name: "辅盘" });
    const auxCard = auxBtn.closest(".xy-ts-card") as HTMLElement;
    expect(auxCard.querySelector(".xy-ts-card-title")?.textContent).toBe("辅盘");
    expect(auxCard.querySelector(".xy-ts-card-foot .xy-ts-active-subtab")?.textContent).toBe("黄道制");
    expect(screen.getByText("黄道制")).toBeVisible();
    const expandAll = screen.getByRole("button", { name: "展开「辅盘」的子技法" });
    expect(expandAll).toHaveTextContent("14 项");

    // 底部卡片左键 mousedown 阻止默认焦点滚动，避免靠近视口边缘首击失效
    const taiyiBtn = screen.getByRole("button", { name: "太乙" });
    const downEvent = new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 });
    taiyiBtn.dispatchEvent(downEvent);
    expect(downEvent.defaultPrevented).toBe(true);
    fireEvent.click(taiyiBtn);
    expect(onSelect).toHaveBeenLastCalledWith("taiyi", "taiyi", undefined);

    fireEvent.click(expandAll);
    const panel = screen.getByRole("region", { name: "辅盘的子技法" });
    expect(within(panel).getByText("量化中点")).toBeVisible();
    expect(within(panel).getByText("古法变换")).toBeVisible();
    // Large family (>= 10) provides in-panel mini filter
    const subFilter = within(panel).getByRole("searchbox", { name: "筛选辅盘子技法" });
    fireEvent.change(subFilter, { target: { value: "巴比伦" } });
    fireEvent.click(within(panel).getByRole("button", { name: /巴比伦/ }));
    expect(onSelect).toHaveBeenLastCalledWith("germany", "auxchart", "babylon");
  });

  it("顶部精简去除冗余场景胶囊行，保留 QuantifiedView 子视图搜索与灵枢指令盘桥接", () => {
    stubViewport(false);
    const onSelect = vi.fn();
    const onClose = vi.fn();
    const onOpenCmd = vi.fn();
    render(
      <TechniquePicker
        open
        onClose={onClose}
        onSelect={onSelect}
        onOpenCommandPalette={onOpenCmd}
      />,
    );

    expect(screen.queryByRole("group", { name: "按生活场景快筛" })).toBeNull();

    // Search nested quantified view directly
    const search = screen.getByRole("searchbox", { name: "搜索技法" });
    fireEvent.change(search, { target: { value: "90°中点盘" } });
    fireEvent.keyDown(search, { key: "Enter" });
    expect(onSelect).toHaveBeenCalledWith("germany", "auxchart", "germanytech", "dial90");

    fireEvent.click(screen.getByRole("button", { name: /灵枢全局搜索/ }));
    expect(onOpenCmd).toHaveBeenCalledOnce();
  });
});

describe("TechniqueRail 分层自适应导航（小族直达 / 大族分组浮层）", () => {
  const auxItems = (TECHNIQUE_MENU.find((m) => m.id === "auxchart")?.subtabs ?? []).map((tab) => ({
    value: tab.id,
    label: tab.label,
    group: tab.subGroup,
    plainGuide: tab.plainGuide,
  }));

  it("小族（<= 6 项）保持单行液态分段条，不出现全部展开按钮", () => {
    stubViewport(false);
    const calItems = (TECHNIQUE_MENU.find((m) => m.id === "calendar")?.subtabs ?? []).map((tab) => ({
      value: tab.id,
      label: tab.label,
      group: tab.subGroup,
      plainGuide: tab.plainGuide,
    }));
    const { container } = render(
      <Tabs value="huangli">
        <TechniqueRail
          layout={{ placement: "top", orientation: "horizontal", picker: false, compact: false }}
          label="黄历子技法"
          value="huangli"
          items={calItems}
          onSelect={vi.fn()}
        />
      </Tabs>,
    );
    const nav = container.querySelector("nav")!;
    expect(nav).not.toHaveAttribute("data-rail-picker");
    expect(within(nav).getAllByRole("tab")).toHaveLength(4);
    expect(within(nav).queryByRole("button", { name: /选择黄历子技法/ })).toBeNull();
  });

  it("大族（>= 7 项）在桌面呈现分组语境与 Popover 全量切换，移动端拉起 BottomSheet 替代原生下拉框", async () => {
    stubViewport(false);
    const onSelect = vi.fn();
    render(
      <Tabs value="hellenastro" onValueChange={(v) => onSelect(String(v))}>
        <TechniqueRail
          layout={{ placement: "top", orientation: "horizontal", picker: true, compact: false }}
          label="辅盘子技法"
          pickerLabel="选择辅盘子技法"
          value="hellenastro"
          items={auxItems}
          onSelect={onSelect}
        />
      </Tabs>,
    );

    const nav = screen.getByRole("navigation", { name: "辅盘子技法" });
    expect(nav).toHaveAttribute("data-rail-picker", "true");
    // No legacy FieldSelect combobox trigger
    expect(nav.querySelector('[data-slot="select-trigger"]')).toBeNull();
    // Active tab is directly visible in the quick segmented bar
    expect(within(nav).getByRole("tab", { name: "十三分盘" })).toHaveAttribute("aria-selected", "true");

    const overflowBtn = within(nav).getByRole("button", { name: "选择辅盘子技法" });
    expect(overflowBtn).toHaveTextContent("全部 14 项");
    fireEvent.click(overflowBtn);

    const babylonBtn = await screen.findByRole("button", { name: /巴比伦/ });
    expect(babylonBtn).toBeVisible();
    fireEvent.click(babylonBtn);
    expect(onSelect).toHaveBeenCalledWith("babylon");
  });

  it("大族在移动端 390px 通过 BottomSheet 展开全部分组，不退化为 select 下拉", async () => {
    stubViewport(true);
    const onSelect = vi.fn();
    render(
      <Tabs value="hellenastro" onValueChange={(v) => onSelect(String(v))}>
        <TechniqueRail
          layout={{ placement: "top", orientation: "horizontal", picker: true, compact: true }}
          label="辅盘子技法"
          pickerLabel="选择辅盘子技法"
          value="hellenastro"
          items={auxItems}
          onSelect={onSelect}
        />
      </Tabs>,
    );

    const nav = screen.getByRole("navigation", { name: "辅盘子技法" });
    expect(nav.querySelector('[data-slot="select-trigger"]')).toBeNull();
    const overflowBtn = within(nav).getByRole("button", { name: "选择辅盘子技法" });
    expect(overflowBtn).toHaveTextContent("全部 14");
    fireEvent.click(overflowBtn);

    const dialog = await screen.findByRole("dialog", { name: "辅盘子技法" });
    fireEvent.click(within(dialog).getByRole("button", { name: /占星地图/ }));
    expect(onSelect).toHaveBeenCalledWith("locastro");
  });
});

describe("工作台入口与 Ctrl+K 灵枢指令盘解耦契约", () => {
  it("StudioCommandBar 优先触发 onOpenTechniquePicker 而非 onOpenCommandPalette", () => {
    const onOpenPicker = vi.fn();
    const onOpenCmd = vi.fn();
    render(
      <WorkbenchChromeProvider
        value={{
          isDesktop: true,
          kindLabel: "四柱八字",
          profileName: "测试命盘",
          canSwitchProfile: true,
          canAskAi: true,
          canSave: true,
          canExport: true,
          onOpenTechniquePicker: onOpenPicker,
          onOpenCommandPalette: onOpenCmd,
          onSwitchProfile: vi.fn(),
          onAskAi: vi.fn(),
          onSave: vi.fn(),
          onOpenShareExport: vi.fn(),
        }}
      >
        <StudioCommandBar
          ariaLabel="八字控制栏"
          left={<StudioModeSwitch value="pro" onChange={vi.fn()} ariaLabel="视图模式" />}
        />
      </WorkbenchChromeProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /切换技法：当前四柱八字/ }));
    expect(onOpenPicker).toHaveBeenCalledOnce();
    expect(onOpenCmd).not.toHaveBeenCalled();
  });

  it("TopBarActions 优先触发专用技法切换台回调 onOpenPicker", () => {
    stubViewport(false);
    const onOpenPicker = vi.fn();
    const onOpenCmd = vi.fn();
    render(
      <TopBarActions
        kindLabel="老黄历"
        onOpenPicker={onOpenPicker}
        onOpenCommandPalette={onOpenCmd}
        isDesktop
        isDark
        paperTone="xuan"
        onToggleTheme={vi.fn()}
        onPaperToneChange={vi.fn()}
        onNewChart={vi.fn()}
        onRecalculate={vi.fn()}
        onSaveChart={vi.fn()}
        onOpenChartList={vi.fn()}
        onOpenHelp={vi.fn()}
        onOpenSettings={vi.fn()}
        onOpenMembership={vi.fn()}
        onOpenAbout={vi.fn()}
        onExportCopy={vi.fn()}
        onExportFormat={vi.fn()}
        canSave
        canRecalculate
        shareUrl="https://example.com"
        signedIn={false}
        onOpenProfile={vi.fn()}
        onSignIn={vi.fn()}
        onSignOut={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "导航：切换技法与页面" }));
    expect(onOpenPicker).toHaveBeenCalledOnce();
    expect(onOpenCmd).not.toHaveBeenCalled();
  });

  it("formatGlobalTechniqueSwitcherLabel 统一生成「大类 · 子技法」与单技法/星运标签", () => {
    expect(formatGlobalTechniqueSwitcherLabel("auxchart", "择日盘")).toBe("辅盘 · 择日盘");
    expect(formatGlobalTechniqueSwitcherLabel("auxchart", "量化盘")).toBe("辅盘 · 量化盘");
    expect(formatGlobalTechniqueSwitcherLabel("relativechart", "比较盘")).toBe("合盘 · 比较盘");
    expect(formatGlobalTechniqueSwitcherLabel("shusuan", "铁板神数")).toBe("数算 · 铁板神数");
    expect(formatGlobalTechniqueSwitcherLabel("direction", "星运推运")).toBe("星运");
    expect(formatGlobalTechniqueSwitcherLabel("ziwei", "紫微斗数")).toBe("紫微斗数");
  });

  it("StudioCommandBar 在辅盘量化盘同时呈现「辅盘 · 量化盘」切换按钮与自然流四视图分段轨", () => {
    const onOpenPicker = vi.fn();
    const onSelectQuantView = vi.fn();
    render(
      <WorkbenchChromeProvider
        value={{
          isDesktop: true,
          kindLabel: "量化盘",
          switcherLabel: "辅盘 · 量化盘",
          profileName: "星澜",
          canSwitchProfile: true,
          canAskAi: true,
          canSave: true,
          canExport: true,
          onOpenTechniquePicker: onOpenPicker,
          onOpenCommandPalette: vi.fn(),
          onSwitchProfile: vi.fn(),
          onAskAi: vi.fn(),
          onSave: vi.fn(),
          onOpenShareExport: vi.fn(),
        }}
      >
        <StudioCommandBarLeftExtraProvider value={<QuantViewTabs value="midpoints" onChange={onSelectQuantView} />}>
          <StudioCommandBar
            ariaLabel="行星中点工作台控制栏"
            left={<StudioModeSwitch value="plain" onChange={vi.fn()} ariaLabel="行星中点视图模式" />}
          />
        </StudioCommandBarLeftExtraProvider>
      </WorkbenchChromeProvider>,
    );

    const bar = screen.getByRole("banner", { name: "行星中点工作台控制栏" });
    const switchBtn = within(bar).getByRole("button", { name: "切换技法：当前辅盘 · 量化盘" });
    expect(switchBtn).toHaveTextContent("辅盘 · 量化盘");
    fireEvent.click(switchBtn);
    expect(onOpenPicker).toHaveBeenCalledOnce();

    const quantTabs = within(bar).getByRole("tablist", { name: "量化盘视图" });
    fireEvent.click(within(quantTabs).getByRole("tab", { name: "90°中点盘" }));
    expect(onSelectQuantView).toHaveBeenCalledWith("dial90");
  });

  it("DirectionContextBar 在桌面工作台最左侧提供「星运」全技法切换入口", () => {
    const onOpenPicker = vi.fn();
    render(
      <WorkbenchChromeProvider
        value={{
          isDesktop: true,
          kindLabel: "星运推运",
          switcherLabel: "星运",
          profileName: "星澜",
          canSwitchProfile: true,
          canAskAi: true,
          canSave: false,
          canExport: true,
          onOpenTechniquePicker: onOpenPicker,
          onOpenCommandPalette: vi.fn(),
          onSwitchProfile: vi.fn(),
          onAskAi: vi.fn(),
          onSave: vi.fn(),
          onOpenShareExport: vi.fn(),
        }}
      >
        <DirectionContextBar
          currentTab="primarydirect"
          chartName="星澜"
          source={{ date: "1990-01-01", time: "12:00:00", cityName: "杭州", hsys: 1 }}
          hasChart
          autoLoading={false}
          railCollapsed={false}
          onToggleRail={vi.fn()}
          onOpenRadixEditor={vi.fn()}
          onOpenDisplay={vi.fn()}
          onOpenTools={vi.fn()}
          onAskAi={vi.fn()}
        />
      </WorkbenchChromeProvider>,
    );

    const ctxBar = screen.getByRole("region", { name: "星运上下文栏" });
    const btn = within(ctxBar).getByRole("button", { name: "切换技法：当前星运" });
    expect(btn).toHaveTextContent("星运");
    fireEvent.click(btn);
    expect(onOpenPicker).toHaveBeenCalledOnce();
  });

  it("TechniqueInput 在辅盘等多子技法起盘输入页提供全技法切换按钮且不渲染重复排盘模块下拉", () => {
    stubViewport(false);
    const onOpenPicker = vi.fn();
    render(
      <WorkbenchChromeProvider
        value={{
          isDesktop: true,
          kindLabel: "量化盘",
          switcherLabel: "辅盘 · 量化盘",
          profileName: "星澜",
          canSwitchProfile: true,
          canAskAi: false,
          canSave: false,
          canExport: false,
          onOpenTechniquePicker: onOpenPicker,
          onOpenCommandPalette: vi.fn(),
          onSwitchProfile: vi.fn(),
          onAskAi: vi.fn(),
          onSave: vi.fn(),
          onOpenShareExport: vi.fn(),
        }}
      >
        <TechniqueInput
          activeProfile={{
            id: "p1",
            name: "星澜",
            date: "1990-01-01",
            time: "12:00:00",
            zone: "+08:00",
            latitude: 30,
            longitude: 120,
            cityName: "杭州",
            gender: "male",
            createdAt: 1,
            updatedAt: 1,
          }}
          menuId="auxchart"
          subtabId="germanytech"
          module={{ kind: "germany", label: "德国占星", group: "西占", optionFields: [] } as any}
          modules={[{ kind: "germany", label: "德国占星", group: "西占", optionFields: [] } as any]}
          calculating={false}
          onKindChange={vi.fn()}
          onSubmit={vi.fn()}
          onOpenProfile={vi.fn()}
          onOpenDate={vi.fn()}
          onOpenCity={vi.fn()}
        />
      </WorkbenchChromeProvider>,
    );

    expect(screen.queryByRole("combobox", { name: "排盘模块" })).toBeNull();
    const btn = screen.getByRole("button", { name: "切换技法：当前辅盘 · 量化盘" });
    expect(btn).toHaveTextContent("辅盘 · 量化盘");
    fireEvent.click(btn);
    expect(onOpenPicker).toHaveBeenCalledOnce();
  });
});
