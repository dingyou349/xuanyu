import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MobileTechniquesPage } from "../src/MobileTechniquesPage";
import { readEffectiveSolarTerm, readSolarTermPref } from "../src/design/solarTerms";
import { techniqueDirectory } from "../src/design/techniqueDirectory";
import { TECHNIQUE_MENU } from "../src/design/techniqueMenu";
import type { ModuleDefinition } from "../src/types";
import { WanxiangAlmanacBar } from "../src/pages/technique/WanxiangAlmanacBar";
import { WanxiangIntentHub } from "../src/pages/technique/WanxiangIntentHub";
import { WanxiangPage } from "../src/pages/technique/WanxiangPage";
import { SiteFooter } from "../src/shell/SiteFooter";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("WanxiangAlmanacBar", () => {
  it("renders current solar term, 今日宜忌, 实时天象 with moon SVG, and 遁甲 · 此刻起局 actions", () => {
    const onOpenAlmanac = vi.fn();
    const onOpenPlanetarium = vi.fn();
    const onQuickCast = vi.fn();

    const { container } = render(
      <WanxiangAlmanacBar
        onOpenAlmanac={onOpenAlmanac}
        onOpenPlanetarium={onOpenPlanetarium}
        onQuickCast={onQuickCast}
      />,
    );

    const bar = screen.getByRole("region", { name: "今日时令与宜忌" });
    const term = readEffectiveSolarTerm(new Date(), readSolarTermPref());
    expect(bar).toHaveTextContent(term.current.name);
    expect(bar).toHaveTextContent(term.pentad.label);

    const almanacBtn = within(bar).getByRole("button", { name: "今日宜忌" });
    expect(within(almanacBtn).getByText("宜")).toBeVisible();
    expect(within(almanacBtn).getByText("忌")).toBeVisible();
    fireEvent.click(almanacBtn);
    expect(onOpenAlmanac).toHaveBeenCalledOnce();

    const skyBtn = within(bar).getByRole("button", { name: "实时天象" });
    expect(skyBtn.querySelector("svg.xy-wx-moon-svg")).toBeTruthy();
    fireEvent.click(skyBtn);
    expect(onOpenPlanetarium).toHaveBeenCalledOnce();

    fireEvent.click(within(bar).getByRole("button", { name: "遁甲 · 此刻起局" }));
    expect(onQuickCast).toHaveBeenCalledOnce();

    expect(container.querySelectorAll("button").length).toBeGreaterThanOrEqual(3);
  });
});

describe("WanxiangIntentHub", () => {
  it("renders heading, 6 beginner intent cards, and triggers primary/alternative/browse/AI actions", () => {
    const onSelectTarget = vi.fn();
    const onQuickCast = vi.fn();
    const onOpenAi = vi.fn();
    const onBrowseLibrary = vi.fn();

    const { container } = render(
      <WanxiangIntentHub
        onSelectTarget={onSelectTarget}
        onQuickCast={onQuickCast}
        onOpenAi={onOpenAi}
        onBrowseLibrary={onBrowseLibrary}
      />,
    );

    const hub = screen.getByRole("region", { name: "择象启盘" });
    expect(within(hub).getByRole("heading", { name: "择象启盘" })).toBeVisible();
    expect(container.querySelectorAll(".xy-wx-intent-card")).toHaveLength(6);

    fireEvent.click(within(hub).getByRole("button", { name: "浏览全部技法" }));
    expect(onBrowseLibrary).toHaveBeenCalledOnce();

    fireEvent.click(within(hub).getByRole("button", { name: "八字" }));
    fireEvent.click(within(hub).getByRole("button", { name: "比较盘" }));
    fireEvent.click(within(hub).getByRole("button", { name: "塔罗" }));
    fireEvent.click(within(hub).getByRole("button", { name: "老黄历" }));
    fireEvent.click(within(hub).getByRole("button", { name: "天文馆" }));

    expect(onSelectTarget).toHaveBeenCalledWith("bazi", undefined);
    expect(onSelectTarget).toHaveBeenCalledWith("relativechart", "Comp");
    expect(onSelectTarget).toHaveBeenCalledWith("tarot", undefined);
    expect(onSelectTarget).toHaveBeenCalledWith("calendar", "huangli");
    expect(onSelectTarget).toHaveBeenCalledWith("planetarium", undefined);

    fireEvent.click(within(hub).getByRole("button", { name: "进入智能问策" }));
    expect(onOpenAi).toHaveBeenCalledOnce();
  });
});

describe("MobileTechniquesPage beginner redesign", () => {
  function mountLibrary() {
    return render(
      <MobileTechniquesPage
        modules={[]}
        kind="astrology"
        onSelectTechnique={vi.fn()}
        onSelectTarget={vi.fn()}
      />,
    );
  }

  it("uses unified SVG icons, preserves exact tile text, and renders plain summary & family counts outside the main tile button", () => {
    const { container } = mountLibrary();

    expect(container.querySelector(".technique-glyph-frame")).toBeNull();
    expect(container.querySelector(".mobile-vertical-technique-tile .xy-technique-card-icon svg")).toBeTruthy();
    expect(screen.queryByText("新手友好")).toBeNull();

    const baziSlot = container.querySelector('[data-catalog-entry="bazi"]') as HTMLElement;
    const baziTile = baziSlot.querySelector(".mobile-vertical-technique-tile") as HTMLButtonElement;
    expect(baziTile.textContent?.trim()).toBe("八字");
    const baziSummary = within(baziSlot).getByText("看一生格局与流年财运");
    expect(baziSummary).toBeVisible();
    expect(baziTile.contains(baziSummary)).toBe(false);

    const auxSlot = container.querySelector('[data-catalog-entry="auxchart"]') as HTMLElement;
    expect(within(auxSlot).getByText("14 项")).toBeVisible();
    expect(within(auxSlot).getByText("深入看分盘与隐藏细节")).toBeVisible();
  });

  it("filters by everyday scene pills and resets cleanly on toggle or 清除筛选", () => {
    const { container } = mountLibrary();

    const scenes = screen.getByRole("group", { name: "按生活场景快筛" });
    const beginnerBtn = within(scenes).getByRole("button", { name: "常用精选" });
    const loveBtn = within(scenes).getByRole("button", { name: "感情关系" });
    const cosmosBtn = within(scenes).getByRole("button", { name: "观星历典" });

    fireEvent.click(beginnerBtn);
    expect(beginnerBtn).toHaveAttribute("aria-pressed", "true");
    expect(container.querySelectorAll(".catalog-tile-slot")).toHaveLength(9);

    fireEvent.click(loveBtn);
    expect(beginnerBtn).toHaveAttribute("aria-pressed", "false");
    expect(loveBtn).toHaveAttribute("aria-pressed", "true");
    expect(container.querySelectorAll(".catalog-tile-slot")).toHaveLength(5);
    expect(container.querySelector('[data-catalog-entry="relativechart"]')).toBeTruthy();

    fireEvent.click(loveBtn);
    expect(loveBtn).toHaveAttribute("aria-pressed", "false");
    expect(container.querySelectorAll(".catalog-tile-slot")).toHaveLength(TECHNIQUE_MENU.length);

    // Combining incompatible scene + query renders empty state whose 清除筛选 resets both filters
    fireEvent.click(cosmosBtn);
    const search = screen.getByRole("searchbox", { name: "搜索排盘技法" });
    fireEvent.change(search, { target: { value: "搬家" } });
    expect(container.querySelectorAll(".catalog-tile-slot")).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: "清除筛选" }));
    expect(cosmosBtn).toHaveAttribute("aria-pressed", "false");
    expect(search).toHaveValue("");
    expect(search).toHaveFocus();
    expect(container.querySelectorAll(".catalog-tile-slot")).toHaveLength(TECHNIQUE_MENU.length);
  });

  it("matches TechniquePicker canonical entries and subtabs 1:1 even with legacy backend modules", () => {
    const legacyModules: ModuleDefinition[] = [
      "composite",
      "harmonics",
      "draconic",
      "relocation",
      "planetaryarc",
      "profections",
      "solar-return",
      "lunar-return",
      "zodiacal-releasing",
      "solar-arc",
      "secondary-progressions",
      "astrology-analysis",
    ].map(kind => ({
      kind,
      label: kind,
      group: "命",
      description: `legacy ${kind}`,
      coverage: "complete-core",
      optionFields: [],
    }));

    const directory = techniqueDirectory(legacyModules);
    expect(directory.map(entry => entry.id)).toEqual(TECHNIQUE_MENU.map(item => item.id));
    expect(directory).toHaveLength(TECHNIQUE_MENU.length);
    expect(directory.filter(entry => entry.group === "命")).toHaveLength(TECHNIQUE_MENU.filter(item => item.group === "命").length);
    expect(directory.filter(entry => entry.group === "卜")).toHaveLength(TECHNIQUE_MENU.filter(item => item.group === "卜").length);
    expect(directory.filter(entry => entry.group === "工具")).toHaveLength(TECHNIQUE_MENU.filter(item => item.group === "工具").length);
    for (const [index, menu] of TECHNIQUE_MENU.entries()) {
      expect(directory[index]?.menu?.subtabs?.map(tab => tab.id) ?? []).toEqual(
        menu.subtabs?.map(tab => tab.id) ?? [],
      );
    }

    const { container } = render(
      <MobileTechniquesPage
        modules={legacyModules}
        kind="astrology"
        onSelectTechnique={vi.fn()}
        onSelectTarget={vi.fn()}
      />,
    );
    expect(container.querySelectorAll(".catalog-tile-slot")).toHaveLength(TECHNIQUE_MENU.length);
    expect(screen.queryByRole("heading", { name: "专项计算" })).toBeNull();
    expect(screen.queryByRole("button", { name: "组合盘（独立计算）" })).toBeNull();
    expect(screen.queryByRole("button", { name: "小工具" })).toBeNull();
  });

  it("matches everyday keywords such as 搬家 and 桃花 and focuses search on / shortcut", () => {
    const { container } = mountLibrary();
    const search = screen.getByRole("searchbox", { name: "搜索排盘技法" });

    fireEvent.change(search, { target: { value: "搬家" } });
    expect(container.querySelector('[data-catalog-entry="calendar"]')).toBeTruthy();
    expect(container.querySelector('[data-catalog-entry="zeri"]')).toBeTruthy();

    fireEvent.change(search, { target: { value: "桃花" } });
    expect(container.querySelector('[data-catalog-entry="relativechart"]')).toBeTruthy();
    expect(container.querySelector('[data-catalog-entry="astrochart"]')).toBeTruthy();
    expect(container.querySelector('[data-catalog-entry="bazi"]')).toBeTruthy();

    fireEvent.change(search, { target: { value: "" } });
    (document.activeElement as HTMLElement | null)?.blur?.();
    fireEvent.keyDown(window, { key: "/" });
    expect(search).toHaveFocus();

    // Pressing / inside an existing input must not steal focus
    const externalInput = document.createElement("input");
    document.body.appendChild(externalInput);
    externalInput.focus();
    fireEvent.keyDown(externalInput, { key: "/" });
    expect(externalInput).toHaveFocus();
    externalInput.remove();
  });

  it("assembles WanxiangPage with all technique cards immediately visible and delegates footer to global SiteFooter", () => {
    const onOpenAbout = vi.fn();
    const onOpenLegal = vi.fn();
    const { container } = render(
      <WanxiangPage
        mobile={false}
        directory={{
          modules: [],
          kind: "astrology",
          onSelectTechnique: vi.fn(),
          onSelectTarget: vi.fn(),
        }}
        onNavigatePage={vi.fn()}
        onQuickCast={vi.fn()}
        onOpenAi={vi.fn()}
        onOpenAbout={onOpenAbout}
        onOpenLegal={onOpenLegal}
      />,
    );

    expect(screen.queryByRole("region", { name: "今日时令与宜忌" })).toBeNull();
    expect(screen.queryByRole("region", { name: "择象启盘" })).toBeNull();
    expect(screen.getByRole("region", { name: "技法库" })).toBeVisible();
    expect(container.querySelectorAll(".catalog-tile-slot")).toHaveLength(TECHNIQUE_MENU.length);
    // WanxiangPage no longer renders a duplicate internal footer stacked above SiteFooter.
    expect(screen.queryByRole("contentinfo", { name: "关于玄语" })).toBeNull();
  });

  it("renders unified SiteFooter with 4 archive resource cards and legal actions", () => {
    const onNavigate = vi.fn();
    const onOpenAbout = vi.fn();
    const { container } = render(<SiteFooter onNavigate={onNavigate} onOpenAbout={onOpenAbout} />);

    const footer = screen.getByRole("contentinfo");
    expect(within(footer).getByText("玄语 · 以星为镜，知时而行")).toBeVisible();
    const cards = container.querySelectorAll(".xy-footer-resource-card");
    expect(cards).toHaveLength(4);
    fireEvent.click(within(footer).getByRole("link", { name: "名人星盘数据库" }));
    fireEvent.click(within(footer).getByRole("link", { name: "典籍书库" }));
    expect(onNavigate).toHaveBeenNthCalledWith(1, "astrodata");
    expect(onNavigate).toHaveBeenNthCalledWith(2, "dianji");

    fireEvent.click(within(footer).getByRole("button", { name: "关于玄语" }));
    fireEvent.click(within(footer).getByRole("button", { name: "隐私与条款" }));
    expect(onOpenAbout).toHaveBeenNthCalledWith(1, "about");
    expect(onOpenAbout).toHaveBeenNthCalledWith(2, "legal");
  });

  it("renders compact ChartProfileStrip when activeProfile is supplied and wires actions", () => {
    const onSwitchProfile = vi.fn();
    const onOpenCustomInput = vi.fn();
    const onReturnToChart = vi.fn();
    render(
      <WanxiangPage
        mobile={false}
        activeProfile={{
          id: "p1",
          name: "性能样例甲",
          gender: "male",
          date: "1990-05-18",
          time: "10:00:00",
          zone: "+08:00",
          cityName: "杭州",
          longitude: 120.17,
          latitude: 30.25,
          createdAt: 1700000000000,
          updatedAt: 1700000000000,
        }}
        activeChartLabel="八字"
        onReturnToChart={onReturnToChart}
        onSwitchProfile={onSwitchProfile}
        onOpenCustomInput={onOpenCustomInput}
        directory={{
          modules: [],
          kind: "bazi",
          onSelectTechnique: vi.fn(),
          onSelectTarget: vi.fn(),
        }}
        onNavigatePage={vi.fn()}
        onQuickCast={vi.fn()}
        onOpenAi={vi.fn()}
        onOpenAbout={vi.fn()}
        onOpenLegal={vi.fn()}
      />,
    );

    const strip = screen.getByRole("region", { name: "当前排盘基准档案" });
    expect(strip).toHaveTextContent("性能样例甲");
    expect(strip).toHaveTextContent("1990-05-18 10:00");
    expect(strip).toHaveTextContent("杭州");
    fireEvent.click(within(strip).getByRole("button", { name: /切换档案/ }));
    fireEvent.click(within(strip).getByRole("button", { name: /临时排盘/ }));
    fireEvent.click(within(strip).getByRole("button", { name: /返回当前盘面/ }));
    expect(onSwitchProfile).toHaveBeenCalledOnce();
    expect(onOpenCustomInput).toHaveBeenCalledOnce();
    expect(onReturnToChart).toHaveBeenCalledOnce();
  });
});
