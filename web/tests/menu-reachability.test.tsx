import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { render } from "@testing-library/react";
import App from "../src/App";
import { TECHNIQUE_MENU, menuGroups } from "../src/design/techniqueMenu";
import { menuById } from "../src/design/workbench";
import { readRouteFromWindow } from "../src/routes/appRoute";
import { syntheticIndia } from "./fixtures/syntheticNatalResponses";

/** Minimal engine answer so auto-start can settle without touching the network. */
const RESULT = {
  kind: "astrology",
  name: "我的命盘",
  params: {
    date: "1990-01-01",
    time: "12:00:00",
    zone: "+08:00",
    latitude: 39.9,
    longitude: 116.4,
    gender: "male",
  },
  coreVersion: "real-v1",
  result: { planets: [{ name: "Sun", longitude: 280 }] },
  calculatedAt: "2026-10-01T00:00:00Z",
};

function stubServer() {
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    const path = String(input);
    if (path.endsWith("/calculate") || path.endsWith("/charts/calculate/bazi")) {
      const request = init?.body ? JSON.parse(String(init.body)) : {};
      return Response.json({
        ...RESULT,
        kind: request.kind ?? RESULT.kind,
        name: request.name ?? RESULT.name,
        params: { ...RESULT.params, ...request.params },
        ...(request.kind === "india" ? { result: syntheticIndia({ ...RESULT.params, ...request.params }) } : {}),
      });
    }
    if (path.endsWith("/health")) return Response.json({ coreConfigured: true, coreVersion: "real-v1" });
    return Response.json([]);
  });
}

/** Picker renders by group, so the click order is the grouped menu order. */
const PICKER_ORDER = menuGroups().flatMap((group) => TECHNIQUE_MENU.filter((item) => item.group === group));

type Row = {
  id: string;
  page: string;
  step: string;
  /** Menu id the URL must keep (only menus that host sub-tabs keep it - App.tsx openResult). */
  menu?: string;
  /** Exact sub-tab the pick resolves to, when the kind belongs to exactly one tab. */
  subtab?: string;
  /** Workbench routes must still render something from this menu. */
  rendersWorkbench: boolean;
};

/**
 * Hand-written oracle for the 27 first-level menus (audit #134): after a click the
 * user must leave the home page and land on that technique's workbench / page.
 * Expected values come from the menu data plus the documented routing rules:
 *   - single-kind menus canonicalise to #chart/result (no menu in the hash)
 *   - menus whose kind is claimed by one sub-tab keep menu+subtab
 *   - 关系盘 needs a second birth profile, so it stops on the input step
 *   - page-type menus keep their own page id
 */
const EXPECTED: Row[] = [
  { id: "astrochart", page: "chart", step: "result", rendersWorkbench: true },
  { id: "direction", page: "chart", step: "input", menu: "direction", rendersWorkbench: true },
  { id: "bazi", page: "chart", step: "result", rendersWorkbench: true },
  { id: "ziwei", page: "chart", step: "result", rendersWorkbench: true },
  { id: "guolao", page: "chart", step: "result", rendersWorkbench: true },
  { id: "indiachart", page: "chart", step: "result", rendersWorkbench: true },
  { id: "auxchart", page: "chart", step: "result", menu: "auxchart", subtab: "germanytech", rendersWorkbench: true },
  { id: "relativechart", page: "chart", step: "input", menu: "relativechart", subtab: "Comp", rendersWorkbench: true },
  { id: "shusuan", page: "chart", step: "result", menu: "shusuan", rendersWorkbench: true },
  { id: "mingother", page: "chart", step: "result", menu: "mingother", subtab: "cetian", rendersWorkbench: true },
  { id: "sanshiunited", page: "chart", step: "result", rendersWorkbench: true },
  { id: "liureng", page: "chart", step: "result", rendersWorkbench: true },
  { id: "dunjia", page: "chart", step: "result", rendersWorkbench: true },
  { id: "guazhan", page: "chart", step: "result", rendersWorkbench: true },
  { id: "taiyi", page: "chart", step: "result", rendersWorkbench: true },
  { id: "jieqichart", page: "chart", step: "result", rendersWorkbench: true },
  { id: "fengshui", page: "chart", step: "result", rendersWorkbench: true },
  { id: "tarot", page: "chart", step: "result", rendersWorkbench: true },
  { id: "cnyibu", page: "chart", step: "result", menu: "cnyibu", subtab: "jinkou", rendersWorkbench: true },
  { id: "aianalysis", page: "ai", step: "input", rendersWorkbench: false },
  { id: "planetarium", page: "lidian", step: "input", subtab: "planetarium", rendersWorkbench: false },
  { id: "calendar", page: "chart", step: "result", menu: "calendar", subtab: "nongli", rendersWorkbench: true },
  { id: "cntradition", page: "chart", step: "result", menu: "cntradition", subtab: "cuangong12", rendersWorkbench: true },
  { id: "xuanshi", page: "dianshi", step: "input", subtab: "history", rendersWorkbench: false },
  { id: "dianji", page: "dianshi", step: "input", subtab: "dianji", rendersWorkbench: false },
  { id: "verify", page: "lidian", step: "input", subtab: "verify", rendersWorkbench: false },
  { id: "astrochart3D", page: "chart", step: "result", rendersWorkbench: true },
  { id: "astrodata", page: "lidian", step: "input", subtab: "astrodata", rendersWorkbench: false },
  { id: "zeri", page: "chart", step: "result", menu: "zeri", subtab: "tianxing", rendersWorkbench: true },
];

const PICKER_LABEL = "切换技法";

function openPicker() {
  act(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "t", altKey: true }));
  });
  return screen.findByRole("dialog", { name: PICKER_LABEL });
}

function pickerButtons() {
  return Array.from(
    document.querySelectorAll<HTMLButtonElement>(".xy-technique-picker-list .xy-menu-item"),
  );
}

function visibleMainText() {
  const main = document.getElementById("xy-main");
  return Array.from(main?.children ?? [])
    .filter(child => getComputedStyle(child).display !== "none")
    .map(child => child.textContent ?? "")
    .join("").trim();
}

async function goHome() {
  act(() => {
    window.history.replaceState(null, "", "/home");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await waitFor(() => expect(readRouteFromWindow().page).toBe("home"));
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe("29 菜单点击可达性（audit #134）", () => {
  it("选择器按 TECHNIQUE_MENU 的分组顺序列出 29 个一级菜单", async () => {
    stubServer();
    window.history.replaceState(null, "", "/home");
    render(<App />);
    await openPicker();
    const titles = pickerButtons().map((button) => button.querySelector(".xy-menu-item-title")?.textContent ?? "");
    expect(titles).toEqual(PICKER_ORDER.map((item) => item.label));
    expect(titles.length).toBe(29);
  }, 60000);

  it("逐个点击 29 个菜单都落到声明的工作台/页面，且不会串到别的技法的子页", async () => {
    stubServer();
    window.history.replaceState(null, "", "/home");
    render(<App />);

    expect(EXPECTED.map((row) => row.id)).toEqual(PICKER_ORDER.map((item) => item.id));
    const problems: string[] = [];

    for (let index = 0; index < PICKER_ORDER.length; index += 1) {
      const row = EXPECTED[index];
      const menu = menuById(row.id)!;
      await openPicker();
      fireEvent.click(pickerButtons()[index]);
      await waitFor(() => expect(document.querySelector(".xy-technique-picker-list")).toBeNull());
      // Wait for auto-calculation and lazy-loaded workbenches instead of sampling
      // the intermediate route or Suspense placeholder at a fixed time.
      try {
        await waitFor(() => {
          const settled = readRouteFromWindow();
          expect(settled.page).toBe(row.page);
          expect(settled.step).toBe(row.step);
          if (row.menu) expect(settled.menu).toBe(row.menu);
          else expect(settled.menu).toBeUndefined();
          if (row.subtab) expect(settled.subtab).toBe(row.subtab);
          if (row.rendersWorkbench) {
            expect(visibleMainText().length).toBeGreaterThanOrEqual(40);
          }
        }, { timeout: 10000 });
      } catch {
        // Keep collecting failures so the report identifies all affected menus.
      }

      const route = readRouteFromWindow();
      if (route.page !== row.page) problems.push(row.id + " page=" + route.page + " 期望 " + row.page);
      if (route.step !== row.step) problems.push(row.id + " step=" + route.step + " 期望 " + row.step);
      if (row.menu && route.menu !== row.menu) problems.push(row.id + " menu=" + route.menu + " 期望 " + row.menu);
      if (!row.menu && route.menu) problems.push(row.id + " 不该保留 menu=" + route.menu);
      if (row.subtab && route.subtab !== row.subtab) {
        problems.push(row.id + " subtab=" + route.subtab + " 期望 " + row.subtab);
      }
      if (!row.subtab && route.subtab) {
        const owned = (menu.subtabs ?? []).some((tab) => tab.id === route.subtab);
        if (!owned) problems.push(row.id + " 串到别的技法的子页 " + route.subtab);
      }
      if (row.rendersWorkbench) {
        // 路由正确还不够：工作台必须真的渲染出内容，而且不是留在首页。
        const text = visibleMainText();
        if (text.length < 40) problems.push(row.id + " 工作台渲染为空（" + text.length + " 字）");
        if (text.includes("以星为镜")) problems.push(row.id + " 仍停留在首页首屏");
      }
      await goHome();
    }

    expect(problems).toEqual([]);
  }, 240000);

  it("星运作为独立模块：点「星运」直接进推运板，不再走占星的子页", async () => {
    stubServer();
    window.history.replaceState(null, "", "/home");
    render(<App />);

    await openPicker();
    // 星运现在是无子页签的独立菜单项，点它本身就进星运板（不是展开后的二级芯片）。
    const tile = Array.from(document.querySelectorAll<HTMLButtonElement>(".xy-menu-item")).find(
      (button) => button.textContent?.includes("星运"),
    );
    expect(tile).toBeTruthy();
    fireEvent.click(tile as HTMLButtonElement);

    await waitFor(() => expect(readRouteFromWindow().mode).toBe("direction"));
    const route = readRouteFromWindow();
    expect(route.page).toBe("chart");
    expect(route.menu).toBe("direction");
    expect(window.location.pathname).toBe("/chart/direction");
  }, 60000);
});
