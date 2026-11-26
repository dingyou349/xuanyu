import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { HomePage } from "../src/pages/home/HomePage";
import { HomeHero } from "../src/pages/home/HomeHero";
import { WanxiangPage } from "../src/pages/technique/WanxiangPage";
import { ProfileBirthProfiles } from "../src/pages/profile/ProfileBirthProfiles";
import { ProfilePage } from "../src/pages/profile/ProfilePage";
import { PlanetariumPage } from "../src/pages/planetarium/PlanetariumPage";
import { DEFAULT_PROFILES } from "../src/profile/profileManager";

const PAGES_CSS = readFileSync(
  path.resolve(process.cwd(), "src/styles/v2/pages.css"),
  "utf8",
).replace(/\r\n/g, "\n");

/** Controllable matchMedia stub matching the component hook contract. */
function stubViewport(matches: boolean, media = "(max-width: 767px)") {
  let value = matches;
  const listeners = new Set<() => void>();
  const query = {
    get matches() {
      return value;
    },
    media,
    onchange: null,
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
    addListener: (listener: () => void) => listeners.add(listener),
    removeListener: (listener: () => void) => listeners.delete(listener),
    dispatchEvent: () => true,
  };
  vi.stubGlobal("matchMedia", () => query);
  return {
    set(next: boolean) {
      value = next;
      listeners.forEach((listener) => listener());
    },
  };
}

const homeProps = {
  activeProfile: DEFAULT_PROFILES[0],
  modules: [],
  customShortcuts: [],
  onSaveCustomShortcuts: vi.fn(),
  onSelectTechnique: vi.fn(),
  onOpenProfile: vi.fn(),
  onNavigatePage: vi.fn(),
};

const wanxiangProps = {
  directory: { modules: [], kind: "astrology", onSelectTechnique: vi.fn(), onSelectTarget: vi.fn() },
  onNavigatePage: vi.fn(),
  onQuickCast: vi.fn(),
  onOpenAi: vi.fn(),
  onOpenAbout: vi.fn(),
  onOpenLegal: vi.fn(),
};

const profileProps = {
  session: null,
  generation: 1,
  activeProfile: DEFAULT_PROFILES[0],
  theme: "ink" as const,
  appVersion: "0.3.0-test",
  defaultTab: "profiles" as const,
  onLogin: vi.fn(),
  onLogout: vi.fn().mockResolvedValue(undefined),
  onOpen: vi.fn(),
  onSave: vi.fn(),
  onSwitchProfile: vi.fn(),
  onSelectForChart: vi.fn(),
  onOpenProfileModal: vi.fn(),
  onThemeChange: vi.fn(),
  onOpenAbout: vi.fn(),
  onOpenLegal: vi.fn(),
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("观象与万象的响应式内容", () => {
  it("观象集中最近研习和个人快捷，独立于公共历象", () => {
    stubViewport(false);
    const view = render(<HomePage {...homeProps} />);
    const grid = view.container.querySelector(".xy-observation-panels")!;
    expect(grid.children[0]).toBe(screen.getByRole("region", { name: "个人档案" }));
    expect(grid.children[1]).toBe(screen.getByRole("region", { name: "最近研习" }));
    expect(grid.children[2]).toBe(screen.getByRole("region", { name: "我的常用" }));
    expect(screen.queryByRole("region", { name: "今日历象" })).toBeNull();
    expect(screen.queryByRole("searchbox")).toBeNull();
  });

  it("手机万象展示宜忌与历典入口，并可打开黄历", () => {
    stubViewport(true);
    const onSelectTarget = vi.fn();
    render(<WanxiangPage {...wanxiangProps} mobile directory={{ ...wanxiangProps.directory, onSelectTarget }} />);
    const entries = screen.getByRole("region", { name: "历典博物" });
    expect(screen.getByLabelText("今日宜忌")).toBeVisible();
    expect(within(entries).getByRole("button", { name: "浑天星象" })).toBeVisible();
    fireEvent.click(within(entries).getByRole("button", { name: "节气通书" }));
    expect(onSelectTarget).toHaveBeenCalledExactlyOnceWith("calendar", "tongshu");
    expect(screen.getByRole("searchbox", { name: "搜索排盘技法" })).toBeVisible();
  });

  it("gives the phone step cards a real snap carousel with an active indicator", () => {
    stubViewport(true);
    const scrollIntoView = vi.fn();
    Object.defineProperty(Element.prototype, "scrollIntoView", {
      configurable: true,
      value: scrollIntoView,
    });
    const view = render(<WanxiangPage {...wanxiangProps} mobile={false} />);

    const scroller = view.container.querySelector(".xy-howto") as HTMLElement;
    expect(scroller).toHaveAttribute("data-scrollable", "true");
    expect(scroller).toHaveAttribute("data-active-step", "1");
    const dots = screen.getAllByRole("button", { name: /^第 \d 步/ });
    expect(dots).toHaveLength(3);
    expect(screen.getByText("1 / 3")).toBeInTheDocument();

    fireEvent.click(dots[1]);
    expect(scroller).toHaveAttribute("data-active-step", "2");
    expect(screen.getByText("2 / 3")).toBeInTheDocument();
    expect(dots[1]).toHaveAttribute("aria-current", "true");
    expect(scrollIntoView).toHaveBeenCalledTimes(1);

    delete (Element.prototype as any).scrollIntoView;
  });

  it("folds the secondary about copy on phones without dropping its actions", () => {
    stubViewport(true);
    const view = render(<WanxiangPage {...wanxiangProps} mobile={false} />);
    const toggle = screen.getByRole("button", { name: "展开关于玄语" });
    const bodyId = toggle.getAttribute("aria-controls")!;
    const body = document.getElementById(bodyId) as HTMLElement;

    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(body.hidden).toBe(true);
    expect(within(body).getByRole("button", { name: "法律与隐私", hidden: true })).toBeInTheDocument();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveAccessibleName("收起关于玄语");
    expect(body.hidden).toBe(false);
  });

  it("keeps the mobile hero actions for the catalogue and instant Qimen cast", () => {
    stubViewport(true);
    const view = render(
      <HomeHero
        onQuickCast={vi.fn()}
        onBrowse={vi.fn()}
      />,
    );
    expect(view.container.querySelector(".xy-hero-actions")).toBeTruthy();
    expect(screen.getByRole("button", { name: "遁甲 · 此刻起局" })).toBeVisible();
    expect(screen.getByRole("button", { name: "浏览全部技法" })).toBeVisible();
  });
});

describe("profile responsive structure", () => {
  it("renders the desktop sidebar + content layout and switches tabs accessibly", () => {
    stubViewport(false);
    const onThemeChange = vi.fn();
    const onOpenMore = vi.fn();
    const view = render(<ProfilePage {...profileProps} onThemeChange={onThemeChange} onOpenMore={onOpenMore} />);

    expect(view.container.querySelector(".xy-profile-layout")).toBeTruthy();
    expect(view.container.querySelector(".xy-profile-rail .xy-profile-card")).toBeTruthy();
    expect(view.container.querySelector(".xy-profile-rail .xy-tabs")).toBeTruthy();
    expect(view.container.querySelector(".xy-profile-content")).toBeTruthy();

    const profileTab = screen.getByRole("tab", { name: "用户档案" });
    expect(profileTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel", { name: "用户档案" })).toBeTruthy();

    const tabs = within(screen.getByRole("tablist", { name: "我的板块" })).getAllByRole("tab");
    const sages = screen.getByRole("complementary", { name: "先贤案例探索推荐" });
    const more = screen.getByRole("button", { name: "数据库、玄学史与会员" });
    for (const entry of [...tabs, sages, more]) {
      expect(entry.parentElement).toHaveClass("xy-holographic-slot");
      expect(entry.querySelector(".xy-holographic-effect")).toHaveAttribute("aria-hidden", "true");
    }

    fireEvent.click(more);
    expect(onOpenMore).toHaveBeenCalledOnce();
    profileTab.focus();
    fireEvent.keyDown(profileTab, { key: "ArrowRight" });
    const archiveTab = screen.getByRole("tab", { name: "命盘档案库" });
    expect(archiveTab).toHaveFocus();
    expect(archiveTab).toHaveAttribute("aria-selected", "true");

    fireEvent.click(screen.getByRole("tab", { name: "设置" }));
    expect(screen.getByRole("tab", { name: "设置" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel", { name: "设置" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: /墨夜/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: /宣纸/ }));
    expect(onThemeChange).toHaveBeenCalledWith("paper");
  });

  it("keeps birth profiles and a reachable empty state with a 44px-capable primary action", () => {
    const onAdd = vi.fn();
    const view = render(
      <ProfileBirthProfiles
        profiles={[]}
        activeId=""
        onSelect={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onUseForChart={vi.fn()}
        onAdd={onAdd}
        onOpenSages={vi.fn()}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("还没有生辰档案");
    const add = screen.getByRole("button", { name: "新建第一个档案" });
    expect(add).toBeVisible();
    fireEvent.click(add);
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(view.container.querySelector(".xy-empty-action")).toBeTruthy();
  });

  it("keeps the birth archive filter across tabs and edits the selected record directly", () => {
    stubViewport(false);
    const onOpenProfileModal = vi.fn();
    render(<ProfilePage {...profileProps} onOpenProfileModal={onOpenProfileModal} />);
    const birth = screen.getByRole("region", { name: "生辰档案" });
    fireEvent.change(within(birth).getByRole("searchbox", { name: "搜索档案" }), { target: { value: "上海" } });
    expect(within(birth).getAllByRole("article")).toHaveLength(1);
    fireEvent.click(screen.getByRole("tab", { name: "设置" }));
    fireEvent.click(screen.getByRole("tab", { name: "用户档案" }));
    expect(within(birth).getByRole("searchbox", { name: "搜索档案" })).toHaveValue("上海");
    fireEvent.click(within(birth).getByRole("button", { name: "管理档案" }));
    expect(onOpenProfileModal).toHaveBeenCalledWith(DEFAULT_PROFILES[1]);
  });

  it("keeps the main action visible and expands secondary actions on phones", () => {
    stubViewport(true);
    const view = render(
      <ProfileBirthProfiles
        profiles={DEFAULT_PROFILES}
        activeId={DEFAULT_PROFILES[0].id}
        onSelect={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onUseForChart={vi.fn()}
        onAdd={vi.fn()}
        onOpenSages={vi.fn()}
      />,
    );
    expect(view.container.querySelectorAll(".xy-birth-card")).toHaveLength(DEFAULT_PROFILES.length);
    expect(view.container.querySelector(".xy-profile-nudge")).toBeTruthy();
    expect(screen.getByRole("button", { name: "浏览先贤案例库" })).toBeVisible();
    expect(screen.getAllByRole("button", { name: "用它排盘" })).toHaveLength(DEFAULT_PROFILES.length);
    expect(screen.queryByRole("button", { name: "设为当前" })).toBeNull();
    const more = screen.getAllByRole("button", { name: "更多操作" })[0];
    fireEvent.click(more);
    expect(more).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: "设为当前" })).toBeVisible();
  });

  it("requires confirmation before deleting a birth profile", () => {
    stubViewport(true);
    const onDelete = vi.fn();
    render(<ProfileBirthProfiles profiles={DEFAULT_PROFILES} activeId={DEFAULT_PROFILES[0].id}
      onSelect={vi.fn()} onEdit={vi.fn()} onDelete={onDelete} onUseForChart={vi.fn()} onAdd={vi.fn()} />);

    fireEvent.click(screen.getAllByRole("button", { name: "更多操作" })[0]);
    fireEvent.click(screen.getByRole("button", { name: "删除" }));
    expect(onDelete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    expect(screen.queryByRole("button", { name: "确认删除" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "删除" }));
    fireEvent.click(screen.getByRole("button", { name: "确认删除" }));
    expect(onDelete).toHaveBeenCalledOnce();
    expect(onDelete).toHaveBeenCalledWith(DEFAULT_PROFILES[0]);
  });
});

describe("planetarium responsive host", () => {
  it("hosts the real stage inside a labelled responsive section", () => {
    stubViewport(true);
    const view = render(
      <PlanetariumPage theme="ink" activeProfile={DEFAULT_PROFILES[0]} onBack={vi.fn()} />,
    );
    const stage = screen.getByRole("region", { name: "实时天象舞台" });
    expect(stage).toHaveClass("xy-planetarium-stage");
    expect(stage.querySelector(".horosa-planetarium-page")).toBeTruthy();
    expect(view.container.querySelector(".xy-planetarium-page")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "天文馆" })).toBeVisible();
  });
});

describe("responsive CSS contracts (375 / 768 / 1440)", () => {
  it("declares the home phone carousel and desktop dashboard without hard-coded theme colours", () => {
    expect(PAGES_CSS).toContain("scroll-snap-type: x mandatory");
    expect(PAGES_CSS).toContain("scroll-snap-align: start");
    expect(PAGES_CSS).toContain(".xy-howto-dot.is-active::before");
    expect(PAGES_CSS).toContain("flex: 0 0 min(86%, 320px)");
    expect(PAGES_CSS).toContain("grid-template-areas:");
    expect(PAGES_CSS).toMatch(/"quick"[\s\S]{0,80}"today"[\s\S]{0,80}"library"[\s\S]{0,80}"ai"/);
    expect(PAGES_CSS).toContain('"quick today"');
    expect(PAGES_CSS).toContain('"library library"');
    expect(PAGES_CSS).toContain("@media (min-width: 1200px)");

    const start = PAGES_CSS.indexOf("Responsive refinement — home");
    const end = PAGES_CSS.indexOf("\n/* ===", start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    const scoped = PAGES_CSS.slice(start, end);
    expect(scoped).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it("declares the profile sticky tab strip, desktop sidebar and one-column mobile cards", () => {
    expect(PAGES_CSS).toContain(".xy-profile-layout");
    expect(PAGES_CSS).toContain("@media (max-width: 1023px) {\n  /* Flatten the rail");
    expect(PAGES_CSS).toContain("display: contents");
    expect(PAGES_CSS).toContain("grid-template-columns: minmax(260px, 300px) minmax(0, 1fr)");
    expect(PAGES_CSS).toContain(".xy-profile-tabs .xy-tabs button.is-active");
    expect(PAGES_CSS).toContain("position: sticky");
    expect(PAGES_CSS).toContain("min-height: var(--xy-touch)");
    expect(PAGES_CSS).toContain("grid-template-columns: repeat(2, minmax(0, 1fr))");
    expect(PAGES_CSS).toContain("@media (max-width: 480px)");
    expect(PAGES_CSS).toContain(".xy-profile .xy-theme-grid");
  });

  it("declares planetarium safe-area height, 44px drawer control and wide-screen stage", () => {
    expect(PAGES_CSS).toContain("@media (max-width: 1023px) {\n  .xy-planetarium-page {");
    // 天文馆恒为推栈页，根底栏不渲染：舞台高度只扣应用栏与安全区。
    expect(PAGES_CSS).toContain(".xy-planetarium-stage {\n    height: clamp(430px, calc(100dvh - var(--xy-header-h) - var(--xy-safe-bottom) - 200px), 720px);");
    expect(PAGES_CSS).toContain(".xy-shell.is-push-stack .xy-main:has(.xy-planetarium-page) {\n    padding-bottom: var(--xy-safe-bottom);");
    expect(PAGES_CSS).toContain("width: var(--xy-touch) !important");
    expect(PAGES_CSS).toContain("grid-template-columns: 52px minmax(0, 1fr) !important");
    expect(PAGES_CSS).toContain("@media (min-width: 1440px)");
    expect(PAGES_CSS).toContain("grid-template-columns: 300px minmax(0, 1fr) 320px");
    expect(PAGES_CSS).toContain("overflow-x: clip");
    expect(PAGES_CSS).toContain("min-width: 0");
  });
});
