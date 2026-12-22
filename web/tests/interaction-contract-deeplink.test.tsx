import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import App from "../src/App";
import { TECHNIQUE_MENU } from "../src/design/techniqueMenu";
import type { ResultPanelProps } from "../src/ResultPanel";
import { CalendarAlmanacBoard } from "../src/renderers/calendar/CalendarAlmanacBoard";
import { readRouteFromWindow, routeToRouterPath } from "../src/routes/appRoute";
import { saveWorkbenchView } from "../src/routes/workbenchSession";

// 黄历的选择器由结果页负责，其余面板保留轻量占位。
vi.mock("../src/ResultPanel", () => ({
  ResultPanel: ({ chart, variant, onSelectCalendarView, onRecalculate }: ResultPanelProps) => chart.kind === "calendar" || chart.kind === "nongli"
    ? <CalendarAlmanacBoard chart={chart} initialView={variant} onSelectView={onSelectCalendarView} />
    : <div data-testid="result-panel-stub" data-kind={chart.kind}>结果面板占位
      {chart.kind === "nanji" && <button type="button" onClick={() => onRecalculate?.({ technique: "beiji" })}>切换北极盘</button>}
    </div>,
}));

/**
 * E11 交互契约 · 深链 / 刷新恢复。
 *
 * 覆盖 8 个菜单的 66 个子页签。检查页内页签条和黄历自带选择器的激活态、路由与主区内容，
 * 以及非法地址回落和显式深链优先于会话记忆的行为。
 */

const TAB_MENUS = TECHNIQUE_MENU.filter((item) => (item.subtabs?.length ?? 0) > 0);
const TOTAL_TABS = TAB_MENUS.reduce((sum, item) => sum + (item.subtabs?.length ?? 0), 0);

function stubServer() {
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith("/health"))
      return Response.json({ coreConfigured: true, coreVersion: "real-v1" });
    if (url.endsWith("/charts/calculate") && init?.body) {
      const { kind, name, params } = JSON.parse(String(init.body));
      if (kind === "beiji") return Response.json({
        kind, name, params, coreVersion: "test", calculatedAt: "2026-10-17T00:00:00Z", result: {},
      });
    }
    return Response.json([]);
  });
}

function mountAt(hash: string) {
  stubServer();
  window.history.replaceState(null, "", hash.startsWith("/") ? hash : `/${hash.replace(/^#/, "")}`);
  return render(<App />);
}

function strip(): HTMLElement | null {
  return document.querySelector('[data-testid="technique-subtabs"]');
}

function selectedTabText(): string | null {
  const node = document.querySelector(
    '[data-testid="technique-subtabs"] [role="tab"][aria-selected="true"]',
  );
  return node?.textContent?.replace(/\s+/g, " ").trim() ?? null;
}

function selectedTabCount(): number {
  return document.querySelectorAll(
    '[data-testid="technique-subtabs"] [role="tab"][aria-selected="true"]',
  ).length;
}

function mainText(): string {
  return document.querySelector("#xy-main")?.textContent?.trim() ?? "";
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("交互契约 · 子页签深链矩阵", () => {
  it("矩阵覆盖 8 个含子页签菜单共 66 档", () => {
    expect(TAB_MENUS.map((item) => item.id)).toEqual([
      "auxchart",
      "relativechart",
      "shusuan",
      "mingother",
      "cnyibu",
      "calendar",
      "cntradition",
      "zeri",
    ]);
    expect(TAB_MENUS.map((item) => item.subtabs?.length)).toEqual([14, 7, 9, 5, 14, 4, 3, 10]);
    expect(TOTAL_TABS).toBe(66);
  });

  for (const menu of TAB_MENUS.filter(item => item.id !== "calendar")) {
    it(`深链直达 ${menu.id}（${menu.label}）的 ${menu.subtabs?.length} 个子页签`, () => {
      for (const tab of menu.subtabs ?? []) {
        const hash = `#chart/result/${menu.id}/${tab.id}`;
        mountAt(hash);

        const bar = strip();
        expect(bar, `${hash} 未渲染页内页签条`).toBeTruthy();
        expect(selectedTabCount(), `${hash} 激活态不唯一`).toBe(1);
        expect(selectedTabText(), `${hash} 选中页签不是「${tab.label}」`).toBe(tab.label);

        // 页签条档数 = 该菜单全部子页签。
        expect(bar!.querySelectorAll('[role="tab"]').length).toBe(menu.subtabs?.length);

        const route = readRouteFromWindow();
        expect(route.page).toBe("chart");
        expect(route.menu).toBe(menu.id);
        expect(route.subtab).toBe(tab.id);

        // 内容非空（修复前的白屏/错板都会让主区退化）。
        expect(mainText().length, `${hash} 主区内容为空`).toBeGreaterThan(60);

        cleanup();
      }
    }, 120000);
  }

  it.each([
    ["nongli", "农历"],
    ["huangli", "老黄历"],
    ["tongshu", "通书择日"],
    ["rizi", "日子馆"],
  ])("刷新黄历 %s 深链时选中正确的视图", async (subtab, label) => {
    const viewId = "calendar-result";
    saveWorkbenchView(viewId, {
      provenance: { origin: "anonymous" },
      chart: {
        kind: "calendar", name: "黄历", coreVersion: "test", calculatedAt: "2026-10-17T00:00:00Z",
        params: { date: "2026-10-17", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "female" },
        result: {},
      },
    });
    const route = { page: "chart", step: "result", menu: "calendar", subtab, viewId } as const;
    const hash = routeToRouterPath(route);
    history.replaceState({ xuanyu: route }, "", hash);
    mountAt(hash);
    expect(await screen.findByRole("tab", { name: label, selected: true })).toBeVisible();
    expect(strip()).toHaveAttribute("data-workbench-rail", "top");
    expect(within(strip()!).getAllByRole("tab")).toHaveLength(4);
    expect(readRouteFromWindow().subtab).toBe(subtab);
  });

  it("黄历切换同步地址及顶栏，保留已选日期和同一盘面来源", async () => {
    const viewId = "calendar-shared-navigation";
    saveWorkbenchView(viewId, {
      provenance: { origin: "anonymous" },
      chart: { kind: "calendar", name: "黄历样例", coreVersion: "test", calculatedAt: "2026-10-17T00:00:00Z",
        params: { date: "2026-10-17", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "female" }, result: {} },
    });
    const route = { page: "chart", step: "result", menu: "calendar", subtab: "nongli", viewId } as const;
    history.replaceState({ xuanyu: route }, "", routeToRouterPath(route));
    mountAt(routeToRouterPath(route));
    fireEvent.click(await screen.findByRole("gridcell", { name: "2026-10-19" }));
    fireEvent.click(within(strip()!).getByRole("tab", { name: "通书择日" }));
    expect(readRouteFromWindow().subtab).toBe("tongshu");
    expect(history.state.xuanyu.viewId).toBe(viewId);
    expect(screen.getByRole("heading", { name: "通书择日", level: 1 })).toBeVisible();
    expect(screen.getByRole("combobox", { name: "黄历日" })).toHaveAttribute("data-value", "19");
    fireEvent.click(within(strip()!).getByRole("tab", { name: "农历" }));
    expect(await screen.findByRole("gridcell", { name: "2026-10-19", selected: true })).toBeVisible();
  });

  it("数算盘面换派并取得结果后，顶栏和地址使用新技法", async () => {
    const viewId = "numerology-result";
    saveWorkbenchView(viewId, {
      provenance: { origin: "anonymous" },
      chart: { kind: "nanji", name: "数算样例", coreVersion: "test", calculatedAt: "2026-10-17T00:00:00Z",
        params: { date: "2026-10-17", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "female" }, result: {} },
    });
    const route = { page: "chart", step: "result", menu: "shusuan", subtab: "nanji", viewId } as const;
    history.replaceState({ xuanyu: route }, "", routeToRouterPath(route));
    mountAt(routeToRouterPath(route));
    fireEvent.click(await screen.findByRole("button", { name: "切换北极盘" }));
    expect(await screen.findByRole("heading", { name: "北极神数", level: 1 })).toBeVisible();
    expect(screen.getByTestId("result-panel-stub")).toHaveAttribute("data-kind", "beiji");
    expect(readRouteFromWindow().subtab).toBe("beiji");
  });

  it("非法 subtab 回落到该菜单首档，不抛错也不白屏", () => {
    mountAt("/chart/result/auxchart/not-a-tab");
    expect(strip()).toBeTruthy();
    expect(selectedTabCount()).toBe(1);
    expect(selectedTabText()).toBe(TECHNIQUE_MENU.find((item) => item.id === "auxchart")!.subtabs![0].label);
    expect(mainText().length).toBeGreaterThan(60);
    // 非法档不写进路由状态（地址栏保留用户原值，App 只做视图层回落）。
    expect(readRouteFromWindow().menu).toBe("auxchart");
  });

  it("非法菜单不白屏：地址归一化为 #chart/result，回落输入表单", () => {
    mountAt("/chart/result/nosuchmenu");
    expect(strip()).toBeNull();
    expect(mainText().length).toBeGreaterThan(60);
    expect(readRouteFromWindow().menu).toBeUndefined();
    expect(window.location.pathname).toBe("/chart/result");
  });

  it("深链优先于 sessionStorage 记忆；无 subtab 时记忆才生效", () => {
    const auxchart = TECHNIQUE_MENU.find((item) => item.id === "auxchart")!;
    const remembered = auxchart.subtabs![1];
    sessionStorage.setItem("xuanyu.subtab.auxchart", remembered.id);

    // 深链带 subtab：用深链，忽略记忆。
    mountAt("/chart/result/auxchart/harmonic");
    expect(selectedTabText()).toBe(auxchart.subtabs!.find((tab) => tab.id === "harmonic")!.label);
    cleanup();

    // 深链不带 subtab：回到记忆中的子页签。
    mountAt("/chart/result/auxchart");
    expect(selectedTabText()).toBe(remembered.label);
    cleanup();

    // 记忆值非法时回落首档。
    sessionStorage.setItem("xuanyu.subtab.auxchart", "gone-tab");
    mountAt("/chart/result/auxchart");
    expect(selectedTabText()).toBe(auxchart.subtabs![0].label);
  });

  it("深链可往返：读出的路由重新序列化后地址稳定", () => {
    mountAt("/chart/result/cnyibu/jinkou");
    expect(readRouteFromWindow().subtab).toBe("jinkou");
    expect(routeToRouterPath(readRouteFromWindow())).toBe("/chart/result/cnyibu/jinkou");
    expect(window.location.pathname).toBe("/chart/result/cnyibu/jinkou");
  });
});
