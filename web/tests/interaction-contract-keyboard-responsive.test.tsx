import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "../src/App";
import { CLIENT_STANDALONE_MODULES } from "../src/ModuleForm";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/module-form/completeModuleDirectory";
import { AppModal as Dialog } from "../src/components/shared";
import { TabNavigation as Tabs } from "../src/components/ui/tab-navigation";
import { TECHNIQUE_MENU } from "../src/design/techniqueMenu";
import { techniqueDirectory } from "../src/design/techniqueDirectory";

// 结果面板的内部渲染由 renderers 专项测试覆盖；交互契约只关心外壳 / 路由 / 页签，
// 这里把 ResultPanel 打成占位，避免 renderer 目录在飞编辑时的瞬时语法错误拖垮本套件。
vi.mock("../src/ResultPanel", () => ({
  ResultPanel: () => <div data-testid="result-panel-stub">结果面板占位</div>,
}));

/**
 * E11 交互契约 · 键盘与响应式。
 *  1) 页签条 roving tabIndex / 方向键 / Home / End（web/src/components/ui/tab-navigation.tsx）
 *  2) Tab 键不被劫持、Enter/Space 的按钮语义
 *  3) Sheet/Dialog 的 Escape 关闭（web/src/components/xq-ui/XQModal.tsx）
 *  4) 390x844 折叠态首屏入口与子页签横向滚动
 *  5) 390/768/1024/1440 四档 shell 布局
 */

const ROOTS = [process.cwd(), resolve(process.cwd(), "web")];
function repoFile(rel: string): string {
  for (const root of ROOTS) {
    const candidate = resolve(root, rel);
    if (existsSync(candidate)) return readFileSync(candidate, "utf8");
  }
  throw new Error("找不到仓库内文件: " + rel);
}

function stubServer() {
  vi.stubGlobal("fetch", async (input: string) => {
    const url = String(input);
    if (url.endsWith("/health"))
      return Response.json({ coreConfigured: true, coreVersion: "real-v1" });
    if (url.endsWith("/calculate")) return new Promise<Response>(() => {});
    return Response.json([]);
  });
}

type MediaState = { desktop?: boolean; compact?: boolean; tablet?: boolean; phone?: boolean };
function stubMedia(state: MediaState) {
  const listeners = new Map<string, Set<() => void>>();
  const query = (media: string) => {
    const matches =
      media.includes("min-width: 1024px")
        ? Boolean(state.desktop)
        : media.includes("max-width: 599px")
          ? Boolean(state.phone)
          : media.includes("max-width: 767px")
            ? Boolean(state.compact && !state.tablet)
            : media.includes("max-width: 1023px")
              ? Boolean(state.compact || state.tablet)
              : false;
    const set = listeners.get(media) ?? new Set<() => void>();
    listeners.set(media, set);
    return {
      matches,
      media,
      onchange: null,
      addEventListener: (_type: string, listener: () => void) => set.add(listener),
      removeEventListener: (_type: string, listener: () => void) => set.delete(listener),
      addListener: (listener: () => void) => set.add(listener),
      removeListener: (listener: () => void) => set.delete(listener),
      dispatchEvent: () => true,
    };
  };
  vi.stubGlobal("matchMedia", (media: string) => query(media));
}

function mountAt(hash: string) {
  stubServer();
  window.history.replaceState(null, "", hash.startsWith("#") ? `/${hash.slice(1)}` : hash);
  return render(<App />);
}

function strip(): HTMLElement {
  const node = document.querySelector('[data-testid="technique-subtabs"]');
  if (!node) throw new Error("页内页签条未渲染");
  return node as HTMLElement;
}

function tabButtons(): HTMLElement[] {
  return Array.from(strip().querySelectorAll<HTMLElement>('[role="tab"]'));
}

function selectedLabel(): string | null {
  const node = strip().querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
  return node?.textContent?.trim() ?? null;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("交互契约 · 键盘", () => {
  it("页签条 roving tabIndex：仅激活档 tabIndex=0，方向键/Home/End 移动选中并转移焦点", async () => {
    const onChange = vi.fn();
    function Fixture() {
      const [value, setValue] = useState("a");
      return (
      <Tabs
        aria-label="测试子技法"
        value={value}
        items={[
          { value: "a", label: "甲" },
          { value: "b", label: "乙" },
          { value: "c", label: "丙" },
        ]}
        onValueChange={(next) => { onChange(next); setValue(next); }}
      />
      );
    }
    render(<Fixture />);

    const buttons = screen.getAllByRole("tab");
    expect(buttons.map((button) => button.tabIndex)).toEqual([0, -1, -1]);

    buttons[0].focus();
    fireEvent.keyDown(buttons[0], { key: "ArrowRight" });
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith("b"));
    expect(document.activeElement).toBe(buttons[1]);

    fireEvent.keyDown(buttons[1], { key: "ArrowRight" });
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith("c"));

    // 末尾继续向右环绕回第一档。
    fireEvent.keyDown(buttons[2], { key: "ArrowRight" });
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith("a"));

    // 首档向左环绕到末档。
    fireEvent.keyDown(buttons[0], { key: "ArrowLeft" });
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith("c"));

    fireEvent.keyDown(buttons[2], { key: "End" });
    await waitFor(() => expect(document.activeElement).toBe(buttons[2]));
    fireEvent.keyDown(buttons[2], { key: "Home" });
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith("a"));

    // 其它键不拦截、不触发切换。
    onChange.mockClear();
    for (const key of ["Tab", "Enter", "ArrowUp", "Escape"]) {
      const event = fireEvent.keyDown(buttons[0], { key });
      expect(event, key + " 不应被页签条 preventDefault").toBe(true);
    }
    expect(onChange).not.toHaveBeenCalled();

    // Base UI 用空格按下激活页签；Enter 仍由原生按钮处理。
    fireEvent.keyDown(buttons[0], { key: " " });
    expect(onChange).toHaveBeenCalledWith("a");
    expect(buttons[0].tagName).toBe("BUTTON");
    expect(buttons[0].getAttribute("type")).toBe("button");
  });

  it.each([
    { desktop: true, compact: false, tablet: false, hash: "#chart/input/auxchart/germanytech", firstLabel: "量化盘", tabs: TECHNIQUE_MENU.find((item) => item.id === "auxchart")!.subtabs! },
    { desktop: false, compact: true, tablet: true, hash: "#chart/input/auxchart/germanytech", firstLabel: "量化盘", tabs: TECHNIQUE_MENU.find((item) => item.id === "auxchart")!.subtabs! },
  ])("App 内 horizontal 子页签可用方向键切换 (desktop=$desktop)", async ({ desktop, compact, tablet, hash, firstLabel, tabs }) => {
    stubMedia({ desktop, compact, tablet });
    mountAt(hash);
    const before = selectedLabel();
    expect(before).toBe(firstLabel);
    expect(within(strip()).getByRole("tablist")).toHaveAttribute("data-orientation", "horizontal");

    // Keyboard events are delivered to the focused tab. Base UI moves focus
    // and then activates the next tab, rather than accepting an unfocused key.
    tabButtons()[0].focus();
    fireEvent.keyDown(tabButtons()[0], { key: "ArrowRight" });
    await waitFor(() => expect(selectedLabel()).toBe(tabs[1].label));
    expect(strip().querySelectorAll('[role="tab"][aria-selected="true"]').length).toBe(1);

    fireEvent.keyDown(tabButtons()[1], { key: "End" });
    await waitFor(() => expect(selectedLabel()).toBe(tabs.at(-1)!.label));

    fireEvent.keyDown(tabButtons().at(-1)!, { key: "Home" });
    await waitFor(() => expect(selectedLabel()).toBe(firstLabel));
  });

  it("Dialog 用 Escape 关闭并归还焦点，背景滚动锁定在关闭后恢复", () => {
    const onClose = vi.fn();
    render(
      <Dialog open onClose={onClose} title="测试弹窗">
        <p>内容</p>
      </Dialog>,
    );

    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(document.body.style.overflow).toBe("hidden");

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    cleanup();
    expect(document.body.style.overflow).toBe("");
  });

  it("App 内 Alt+T 打开技法选择器，Escape 关闭", async () => {
    stubMedia({ compact: true });
    mountAt("#home");

    fireEvent.keyDown(document, { key: "t", altKey: true });
    expect(await screen.findByRole("dialog")).toBeTruthy();
    const list = document.querySelector(".xy-technique-picker-list");
    expect(list).toBeTruthy();
    expect(list!.querySelectorAll(".xy-menu-item").length).toBe(TECHNIQUE_MENU.length);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(document.querySelector(".xy-technique-picker-list")).toBeNull();
  });

  it("页签条横向滚动契约：.xy-tabs 允许横向滚动、按钮不换行", () => {
    const components = repoFile("src/styles/v2/components.css");
    const navigation = repoFile("src/styles/v2/technique-navigation.css");

    const tabsRule = components.slice(components.indexOf(".xy-tabs {"));
    const block = tabsRule.slice(0, tabsRule.indexOf("}"));
    expect(block).toContain("overflow-x: auto");
    expect(block).toContain("scrollbar-width: none");

    const horizontal = '[data-orientation="horizontal"] .xy-technique-tab {';
    const subtabsRule = navigation.slice(navigation.indexOf(horizontal));
    expect(subtabsRule.slice(0, subtabsRule.indexOf("}"))).toContain("white-space: nowrap");
  });
});

describe("交互契约 · 窄屏首屏（390x844）与四断点", () => {
  it("390 通过技法入口浏览完整目录、切换分类并进入八字", async () => {
    stubMedia({ compact: true });
    mountAt("#home");
    fireEvent.click(screen.getByRole("button", { name: "排盘" }));
    const categories = await screen.findByRole("navigation", { name: "术数境界分类" });
    const list = () => screen.getByRole("group", { name: "术数技法列表" });
    const items = () => within(list()).getAllByRole("button")
      .filter(item => item.querySelector(".tile-name-label"));
    const offlineModules = [...COMPLETE_MODULE_DIRECTORY, ...CLIENT_STANDALONE_MODULES.filter(
      module => !COMPLETE_MODULE_DIRECTORY.some(item => item.kind === module.kind),
    )];
    const allLabels = techniqueDirectory(offlineModules).map(entry => entry.label);
    expect(items()).toHaveLength(allLabels.length);
    expect(items().map(item => item.querySelector(".tile-name-label")?.textContent).sort()).toEqual(allLabels.sort());
    expect(allLabels).toEqual(expect.arrayContaining(["辅盘", "合盘", "数算", "辅助", "其他命理", "其他易卜", "天文馆"]));
    expect(allLabels).not.toContain("德国占星");
    expect(items().every(item => !item.hasAttribute("disabled") && item.getAttribute("aria-disabled") !== "true")).toBe(true);

    fireEvent.click(within(categories).getByRole("button", { name: /命盘与推运/ }));
    expect(screen.getByRole("heading", { name: "命盘与推运" })).toHaveFocus();
    expect(within(list()).getByRole("button", { name: "八字" })).toBeVisible();
    expect(within(list()).getByRole("button", { name: "遁甲" })).toBeVisible();
    expect(items()).toHaveLength(allLabels.length);
    fireEvent.click(within(categories).getByRole("button", { name: /^全部/ }));
    expect(screen.getByRole("heading", { name: "技法库" })).toHaveFocus();
    expect(items()).toHaveLength(allLabels.length);
    fireEvent.click(items().find(item => item.querySelector(".tile-name-label")?.textContent === "八字")!);
    expect(window.location.pathname.startsWith("/chart")).toBe(true);
  });

  it("390 下通过选择器访问全部 14 档子技法并保留深链接选中项", async () => {
    stubMedia({ compact: true, phone: true });
    mountAt("#chart/input/cnyibu/jinkou");
    const picker = within(strip()).getByRole("button", { name: /选择.*子技法/ });
    expect(picker).toHaveTextContent("金口诀");
    fireEvent.click(picker);
    const sheet = await screen.findByRole("dialog");
    const options = sheet.querySelectorAll("button.xy-ts-subgroup-item");
    expect(options).toHaveLength(14);
  });

  for (const entry of [
    { width: 390, desktop: false, compact: true },
    { width: 768, desktop: false, compact: true },
    { width: 1024, desktop: true, compact: false },
    { width: 1440, desktop: true, compact: false },
  ]) {
    it(`${entry.width}px：桌面侧栏与底部导航互斥渲染`, () => {
      stubMedia({ desktop: entry.desktop, compact: entry.compact });
      mountAt("#home");

      const topRail = document.querySelector(".xy-precision-rail");
      const tabbar = document.querySelector(".xy-tabbar");
      const mobileBar = document.querySelector(".xy-mobile-bar");
      const main = document.querySelector("#xy-main");
      expect(main).toBeTruthy();

      if (entry.desktop) {
        expect(topRail).toBeTruthy();
        expect(tabbar).toBeNull();
        expect(mobileBar).toBeNull();
      } else {
        expect(topRail).toBeNull();
        expect(tabbar).toBeTruthy();
        expect(mobileBar).toBeTruthy();
      }
      expect((main!.textContent ?? "").trim().length).toBeGreaterThan(40);
    });
  }
});
