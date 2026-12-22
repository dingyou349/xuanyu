import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, waitFor } from "@testing-library/react";
import App from "../src/App";
import { TECHNIQUE_MENU } from "../src/design/techniqueMenu";
import { DIRECTION_TECHNIQUES } from "../src/direction/directionConstants";
import { SCHOOL_NAV } from "../src/renderers/shusuan/shusuanConstants";

// Most results can stay lightweight. Number-art results own their navigation,
// so use the real result component there to exercise the handoff from the outer tabs.
vi.mock("../src/ResultPanel", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/ResultPanel")>();
  return { ...actual, ResultPanel: (props: Parameters<typeof actual.ResultPanel>[0]) =>
    SCHOOL_NAV.some(school => school.kindKey === props.chart.kind)
      ? <actual.ResultPanel {...props} />
      : <div data-testid="result-panel-stub">结果面板占位</div> };
});

/**
 * E11 交互契约 · 子页签逐档点击。
 *
 * 逐档点击共用页签条的菜单，核对激活态和主区内容。星运独立校验 33 个推运法。
 * 黄历使用结果页的视图选择器，由 calendar-four-tabs-and-tongshu-schools 覆盖。
 */

const TAB_MENUS = TECHNIQUE_MENU.filter((item) => item.id !== "calendar" && item.subtabs?.length);

function stubPendingServer() {
  vi.stubGlobal("fetch", async (input: string) => {
    const url = String(input);
    if (url.endsWith("/health"))
      return Response.json({ coreConfigured: true, coreVersion: "real-v1" });
    if (url.endsWith("/calculate")) return new Promise<Response>(() => {});
    return Response.json([]);
  });
}

function mountAt(hash: string) {
  stubPendingServer();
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

function selectedTabs(): HTMLElement[] {
  return Array.from(
    strip().querySelectorAll<HTMLElement>('[role="tab"][aria-selected="true"]'),
  );
}

function mainText(): string {
  return document.querySelector("#xy-main")?.textContent?.trim() ?? "";
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("交互契约 · 工作台子页签逐档点击", () => {
  for (const menu of TAB_MENUS) {
    it(`${menu.label}（${menu.id}）的 ${menu.subtabs?.length} 个页签逐档可点、激活态唯一`, async () => {
      const tabs = menu.subtabs ?? [];
      mountAt(`#chart/input/${menu.id}/${tabs[0].id}`);

      const keyOf = (node: HTMLElement) => {
        const label = node.getAttribute("aria-label") ?? node.textContent?.replace(/\s+/g, " ").trim();
        return tabs.find(tab => tab.label === label)?.id
          ?? (menu.id === "shusuan" ? SCHOOL_NAV.find(school => school.label === label)?.id : undefined);
      };
      // 挂载后页签条完整，且初始激活首档。
      await waitFor(() => expect(tabButtons()).toHaveLength(tabs.length));
      expect(tabButtons().map(keyOf)).toEqual(tabs.map((tab) => tab.id));
      expect(selectedTabs().map(keyOf)).toEqual([tabs[0].id]);

      const seen = new Set<string>();
      for (const tab of tabs) {
        const button = tabButtons().find((node) => keyOf(node) === tab.id);
        expect(button, `找不到页签「${tab.label}」`).toBeTruthy();

        fireEvent.click(button!);

        // 点完之后页签条仍然完整（没有因异常整条消失）。
        await waitFor(() => expect(tabButtons().map(keyOf)).toEqual(tabs.map((item) => item.id)));
        // 激活态唯一且就是被点那一档。
        expect(selectedTabs().map(keyOf)).toEqual([tab.id]);
        // 主区不白屏。
        expect(mainText().length).toBeGreaterThan(30);
        seen.add(keyOf(selectedTabs()[0]) ?? "");
      }
      expect(seen.size).toBe(tabs.length);

      // 再点一次当前档：幂等，不抛错。
      const current = tabButtons().find((node) => keyOf(node) === tabs[tabs.length - 1].id);
      fireEvent.click(current!);
      expect(selectedTabs().map(keyOf)).toEqual([tabs[tabs.length - 1].id]);
    }, 60000);
  }

  it("星运 33 个推运法逐个切换：激活项唯一、标题跟随、不崩", async () => {
    mountAt("#chart/direction");

    const buttons = () => Array.from(document.querySelectorAll<HTMLElement>(".sidebar-tab-item"));
    await waitFor(() => expect(buttons()).toHaveLength(DIRECTION_TECHNIQUES.length));
    expect(DIRECTION_TECHNIQUES.length).toBe(33);

    const activeLabels: string[] = [];
    for (const technique of DIRECTION_TECHNIQUES) {
      const button = buttons().find((node) => node.textContent?.includes(technique.name));
      expect(button, `找不到推运法「${technique.name}」`).toBeTruthy();
      fireEvent.click(button!);

      const active = buttons().filter((node) => node.classList.contains("active"));
      expect(active.length, `${technique.name} 激活项不唯一`).toBe(1);
      expect(active[0].textContent).toContain(technique.name);
      activeLabels.push(active[0].textContent?.trim() ?? "");
      // 星运板自己的容器仍在（没有整页崩溃回落）。
      expect(document.querySelector(".mobile-direction-ribbon-bar")).toBeTruthy();
    }
    expect(activeLabels).toHaveLength(DIRECTION_TECHNIQUES.length);
  }, 120000);
});
