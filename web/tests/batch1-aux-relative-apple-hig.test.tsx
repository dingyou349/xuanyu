import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { Tabs } from "../src/components/ui/tabs";
import { TechniqueRail, LARGE_FAMILY_RAIL_THRESHOLD } from "../src/components/workbench/TechniqueRail";
import { WorkbenchChromeProvider } from "../src/components/workbench/WorkbenchChromeContext";
import { TECHNIQUE_MENU } from "../src/design/techniqueMenu";
import { TechniqueInput } from "../src/pages/technique/TechniqueInput";
import {
  clearRecentSynastryPair,
  loadRecentSynastryPair,
  saveRecentSynastryPair,
} from "../src/platform/relative/synastryRecentPair";
import { formatRelativeBodyName, pickCoreCrossAspects } from "../src/renderers/relative/relativeCoreAspectLabels";
import { SynastryBoard } from "../src/renderers/relative/SynastryBoard";
import type { ModuleDefinition } from "../src/types";
import type { UserProfile } from "../src/profile/profileManager";

const mockProfiles: UserProfile[] = [
  {
    id: "p-main",
    name: "测试主档",
    date: "1990-05-15",
    time: "14:30",
    zone: "+08:00",
    latitude: 39.9,
    longitude: 116.4,
    cityName: "北京",
    gender: "male",
    createdAt: 1,
    updatedAt: 1,
  },
  {
    id: "p-partner",
    name: "好友-坤造",
    date: "1992-08-22",
    time: "09:15",
    zone: "+08:00",
    latitude: 31.23,
    longitude: 121.47,
    cityName: "上海",
    gender: "female",
    createdAt: 2,
    updatedAt: 2,
  },
];

vi.mock("../src/profile/profileManager", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/profile/profileManager")>();
  return {
    ...actual,
    getStoredProfiles: () => mockProfiles,
  };
});

function stubPhone(isPhone: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query,
    matches: query.includes("767") ? isPhone : false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Batch 1 Apple HIG · TechniqueRail 扁平桌面 + 移动端轻扫胶囊", () => {
  const relItems = (TECHNIQUE_MENU.find((m) => m.id === "relativechart")?.subtabs ?? []).map((tab) => ({
    value: tab.id,
    label: tab.label,
    group: tab.subGroup,
    plainGuide: tab.plainGuide,
  }));
  const auxItems = (TECHNIQUE_MENU.find((m) => m.id === "auxchart")?.subtabs ?? []).map((tab) => ({
    value: tab.id,
    label: tab.label,
    group: tab.subGroup,
    plainGuide: tab.plainGuide,
  }));

  it("桌面端合盘 7 项全部扁平直出，无折叠按钮与分组前缀标签", () => {
    stubPhone(false);
    expect(LARGE_FAMILY_RAIL_THRESHOLD).toBe(8);
    const { container } = render(
      <Tabs value="Comp">
        <TechniqueRail
          layout={{ placement: "top", orientation: "horizontal", picker: false, compact: false }}
          label="合盘子技法"
          value="Comp"
          items={relItems}
          onSelect={vi.fn()}
        />
      </Tabs>,
    );
    const nav = container.querySelector("nav")!;
    expect(nav).not.toHaveAttribute("data-rail-picker");
    expect(within(nav).getAllByRole("tab")).toHaveLength(7);
    expect(nav.querySelector(".xy-technique-rail-group-tag")).toBeNull();
  });

  it("桌面端辅盘 14 项全部扁平可见（零隐藏 tab），浮层扁平无分类小标题", async () => {
    stubPhone(false);
    const onSelect = vi.fn();
    const { container } = render(
      <Tabs value="germanytech" onValueChange={(v) => onSelect(String(v))}>
        <TechniqueRail
          layout={{ placement: "top", orientation: "horizontal", picker: true, compact: false }}
          label="辅盘子技法"
          pickerLabel="选择辅盘子技法"
          value="germanytech"
          items={auxItems}
          onSelect={onSelect}
        />
      </Tabs>,
    );
    const nav = container.querySelector("nav")!;
    const tabs = within(nav).getAllByRole("tab");
    expect(tabs).toHaveLength(14);
    expect(tabs.every((t) => !t.hidden)).toBe(true);
    expect(nav.querySelector(".xy-technique-rail-group-tag")).toBeNull();

    fireEvent.click(within(nav).getByRole("button", { name: "选择辅盘子技法" }));
    const pop = await screen.findByRole("button", { name: /黄道制/ });
    expect(pop).toBeVisible();
    expect(document.querySelectorAll(".xy-ts-subgroup-header")).toHaveLength(0);
  });

  it("移动端合盘/辅盘呈现轻扫单胶囊，左滑切换下一子技法，点按展开扁平底部抽屉", async () => {
    stubPhone(true);
    const onSelect = vi.fn();
    render(
      <Tabs value="Comp">
        <TechniqueRail
          layout={{ placement: "top", orientation: "horizontal", picker: false, compact: true }}
          label="合盘子技法"
          pickerLabel="选择合盘子技法"
          value="Comp"
          items={relItems}
          onSelect={onSelect}
        />
      </Tabs>,
    );
    const pill = screen.getByRole("button", { name: "选择合盘子技法" });
    expect(pill).toHaveTextContent("比较盘");
    expect(pill).toHaveTextContent("全部 7");

    // Touch horizontal swipe left -> switches to next tab (Composite)
    fireEvent.pointerDown(pill, { pointerId: 1, pointerType: "touch", clientX: 220, clientY: 80 });
    fireEvent.pointerMove(pill, { pointerId: 1, pointerType: "touch", clientX: 140, clientY: 82 });
    fireEvent.pointerUp(pill, { pointerId: 1, pointerType: "touch", clientX: 140, clientY: 82 });
    expect(onSelect).toHaveBeenCalledWith("Composite");

    // Immediate synthetic click after swipe is suppressed so swipe doesn't accidentally open sheet
    fireEvent.click(pill);
    expect(screen.queryByRole("dialog", { name: "合盘子技法" })).toBeNull();

    // Subsequent tap opens flat BottomSheet with zero category headings
    fireEvent.click(pill);
    const sheet = await screen.findByRole("dialog", { name: "合盘子技法" });
    expect(sheet.querySelectorAll(".xy-ts-subgroup-header")).toHaveLength(0);
    expect(within(sheet).getByRole("button", { name: /八重合/ })).toBeVisible();
  });
});

describe("Batch 1 Apple HIG · TechniqueInput 文案净化、快捷合盘与智能记忆", () => {
  const germanyMod: ModuleDefinition = {
    kind: "germany",
    label: "德国占星",
    group: "辅助星盘",
    description: "",
    coverage: "complete-core",
    optionFields: [],
  };
  const synastryMod: ModuleDefinition = {
    kind: "synastry",
    label: "双人合盘",
    group: "西洋占星",
    description: "",
    coverage: "complete-core",
    optionFields: [
      { key: "secondDate", label: "第二人出生日期", type: "date", required: true },
      { key: "secondTime", label: "第二人出生时间", type: "time", required: true },
    ],
  };

  it("辅盘量化盘输入页展示「量化盘」而非内部名「德国占星」，且隐藏重复排盘模块下拉", () => {
    stubPhone(false);
    render(
      <TechniqueInput
        activeProfile={mockProfiles[0]}
        menuId="auxchart"
        subtabId="germanytech"
        module={germanyMod}
        modules={[germanyMod, synastryMod]}
        calculating={false}
        onKindChange={vi.fn()}
        onSubmit={vi.fn()}
        onOpenProfile={vi.fn()}
        onOpenDate={vi.fn()}
        onOpenCity={vi.fn()}
      />,
    );
    expect(screen.getByText("量化盘")).toBeVisible();
    expect(screen.queryByText("德国占星")).toBeNull();
    expect(screen.queryByRole("combobox", { name: "排盘模块" })).toBeNull();
  });

  it("合盘输入页展示对方档案一键合盘胶囊，点选直接触发快捷出盘", () => {
    stubPhone(false);
    const onQuickLaunch = vi.fn();
    render(
      <TechniqueInput
        activeProfile={mockProfiles[0]}
        menuId="relativechart"
        subtabId="Comp"
        module={synastryMod}
        modules={[synastryMod]}
        calculating={false}
        onKindChange={vi.fn()}
        onSubmit={vi.fn()}
        onOpenProfile={vi.fn()}
        onOpenDate={vi.fn()}
        onOpenCity={vi.fn()}
        onQuickLaunchPartner={onQuickLaunch}
      />,
    );
    const partnerBtn = screen.getByRole("button", { name: /好友-坤造/ });
    expect(partnerBtn).toBeVisible();
    fireEvent.click(partnerBtn);
    expect(onQuickLaunch).toHaveBeenCalledWith(mockProfiles[1]);
  });

  it("synastryRecentPair 按主档案持久化最近 A×B 组合并支持清理", () => {
    saveRecentSynastryPair("profile-a", "测试主档", {
      date: "1990-05-15",
      time: "14:30:00",
      options: { secondName: "好友-坤造", secondDate: "1992-08-22", secondTime: "09:15:00" },
    });
    const loaded = loadRecentSynastryPair("profile-a");
    expect(loaded).not.toBeNull();
    expect(loaded?.primaryName).toBe("测试主档");
    expect(loaded?.secondName).toBe("好友-坤造");
    expect(loadRecentSynastryPair("profile-other")).toBeNull();

    clearRecentSynastryPair("profile-a");
    expect(loadRecentSynastryPair("profile-a")).toBeNull();
  });
});

describe("Batch 1 Apple HIG · 合盘顶栏去重与核心相位中文净化", () => {
  it("formatRelativeBodyName 翻译全部内部点位且 pickCoreCrossAspects 优先主星", () => {
    expect(formatRelativeBodyName("Dark Moon")).toBe("暗月");
    expect(formatRelativeBodyName("Intp_Apog")).toBe("暗月");
    expect(formatRelativeBodyName("Syzygy")).toBe("朔望点");
    expect(formatRelativeBodyName("Pars Fortuna")).toBe("福点");
    expect(formatRelativeBodyName("Ceres")).toBe("谷神星");

    const picked = pickCoreCrossAspects(
      [
        { pA: "Moon", pB: "Intp_Apog", orb: 0.05 },
        { pA: "Pars Fortuna", pB: "Ceres", orb: 0.1 },
        { pA: "Sun", pB: "Venus", orb: 0.4 },
        { pA: "Moon", pB: "Mars", orb: 0.8 },
        { pA: "Mercury", pB: "Jupiter", orb: 1.1 },
        { pA: "Venus", pB: "Saturn", orb: 1.4 },
      ],
      4,
    );
    expect(picked.map((x) => `${x.pA}-${x.pB}`)).toEqual([
      "Sun-Venus",
      "Moon-Mars",
      "Mercury-Jupiter",
      "Venus-Saturn",
    ]);
  });

  it("SynastryBoard 在桌面 Chrome 下只显示单一 AI 解读按钮（不再与问灵枢重复）且隐藏重复技法下拉", () => {
    stubPhone(false);
    const chart = {
      name: "星澜",
      result: {
        inner: { positions: [{ id: "Sun", lon: 15, sign: "白羊" }] },
        outer: { positions: [{ id: "Moon", lon: 15.2, sign: "白羊" }] },
      },
    };
    render(
      <WorkbenchChromeProvider
        value={{
          isDesktop: true,
          hideTechniqueButton: true,
          kindLabel: "比较盘",
          profileName: "星澜",
          canSwitchProfile: true,
          canAskAi: true,
          canSave: true,
          canExport: true,
          onOpenTechniquePicker: vi.fn(),
          onOpenCommandPalette: vi.fn(),
          onSwitchProfile: vi.fn(),
          onAskAi: vi.fn(),
          onSave: vi.fn(),
          onOpenShareExport: vi.fn(),
        }}
      >
        <SynastryBoard chart={chart} variant="synastry" />
      </WorkbenchChromeProvider>,
    );
    const bar = screen.getByRole("banner", { name: "合盘工作台顶部控制栏" });
    expect(within(bar).getByRole("button", { name: "AI 解读这段关系" })).toBeVisible();
    expect(within(bar).queryByRole("button", { name: "问灵枢" })).toBeNull();
    expect(within(bar).queryByRole("button", { name: /切换技法/ })).toBeNull();
  });
});
