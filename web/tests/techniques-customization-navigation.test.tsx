import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import App from "../src/App";

function stubCatalog() {
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url.endsWith("/modules")) {
      return Response.json([
        { kind: "astrology", label: "占星星盘", group: "基础排盘", optionFields: [] },
        { kind: "bazi", label: "四柱八字", group: "基础排盘", optionFields: [] },
        { kind: "ziwei", label: "紫微斗数", group: "基础排盘", optionFields: [] },
      ]);
    }
    if (url.endsWith("/charts/calculate")) {
      const body = JSON.parse(String(init?.body || "{}"));
      return Response.json({
        kind: body.kind, name: body.name || "测试命盘", params: body.params || {},
        coreVersion: "test-core", result: {}, calculatedAt: new Date().toISOString(),
      });
    }
    return Response.json({ coreConfigured: true });
  });
}

describe("新 IA：首页 / 技法 / 更多 / 我的", () => {
  beforeEach(() => {
    localStorage.clear();
    window.location.hash = "#home";
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("移动首页可切至底栏并经「排盘」进入万象技法库打开工作台", async () => {
    stubCatalog();
    render(<App />);

    fireEvent.click(screen.getByRole("tab", { name: "实盘" }));
    const nav = await screen.findByRole("navigation", { name: "主导航" });
    expect(within(nav).getByRole("button", { name: "排盘" })).toBeVisible();
    fireEvent.click(within(nav).getByRole("button", { name: "排盘" }));
    await waitFor(() => expect(window.location.hash).toBe("#techniques"));

    const library = await screen.findByRole("region", { name: "技法库" });
    fireEvent.click(within(library).getByRole("button", { name: "占星" }));
    await waitFor(() => expect(window.location.hash).toBe("#chart/result"));
    expect(await screen.findByRole("heading", { name: "占星星盘" })).toBeVisible();
  });

  it("接口目录缺失塔罗/风水时，深链仍使用本机技法目录的工作台标题", async () => {
    stubCatalog();
    window.location.hash = "#chart/input/tarot";
    render(<App />);

    expect(
      await screen.findByRole("heading", { name: "塔罗" }),
    ).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "占星星盘" })).toBeNull();

    await act(async () => { window.location.hash = "#chart/input/fengshui"; });
    expect(
      await screen.findByRole("heading", { name: "二十四山风水" }),
    ).toBeTruthy();
  });

  it("底栏五栏可切换，更多入口可打开内容页", async () => {
    stubCatalog();
    render(<App />);

    fireEvent.click(screen.getByRole("tab", { name: "实盘" }));
    const nav = await screen.findByRole("navigation", { name: "主导航" });
    expect(within(nav).getAllByRole("button").map(item => item.getAttribute("aria-label") || item.textContent)).toEqual([
      "问策",
      "排盘",
      "灵枢指令盘与随身问策",
      "历典",
      "档案",
    ]);
    fireEvent.click(within(nav).getByRole("button", { name: "排盘" }));
    await waitFor(() => expect(window.location.hash).toBe("#techniques"));

    fireEvent.click(screen.getByRole("button", { name: "打开更多" }));
    expect(await screen.findByRole("dialog", { name: "更多与偏好" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "关闭" }));

    fireEvent.click(within(nav).getByRole("button", { name: "历典" }));
    await waitFor(() => expect(window.location.hash).toBe("#lidian"));
    fireEvent.click(await screen.findByRole("button", { name: /名人星盘/ }, { timeout: 10000 }));
    await waitFor(() => expect(window.location.hash).toBe("#astrodata"));
  });

  it("技法切换器可移除与重新收藏常用技法并持久化至本机", async () => {
    stubCatalog();
    window.location.hash = "#chart/input";
    localStorage.setItem("xuanyu.custom_shortcuts", JSON.stringify(["astrology"]));

    const first = render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "导航：切换技法与页面" }));
    const picker = await screen.findByRole("dialog", { name: "切换技法" });
    const unpinBtn = within(picker).getByTitle("从我的常用移除「占星」");
    fireEvent.click(unpinBtn);
    expect(localStorage.getItem("xuanyu.custom_shortcuts")).toBe("[]");
    first.unmount();

    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "导航：切换技法与页面" }));
    const reopened = await screen.findByRole("dialog", { name: "切换技法" });
    const pinBtn = within(reopened).getByTitle("收藏到我的常用「占星」");
    fireEvent.click(pinBtn);
    expect(JSON.parse(localStorage.getItem("xuanyu.custom_shortcuts") ?? "null")).toEqual(["astrology"]);
  });

  it("我的设置可切换墨夜/宣纸并持久化", async () => {
    stubCatalog();
    window.location.hash = "#profile";
    render(<App />);

    fireEvent.click(await screen.findByRole("tab", { name: "设置" }));
    fireEvent.click(screen.getByRole("radio", { name: /宣纸/ }));

    await waitFor(() => expect(document.documentElement.getAttribute("data-theme")).toBe("paper"));
    expect(localStorage.getItem("xuanyu-theme")).toBe("paper");
  });

  it("工作台可打开技法切换抽屉并切换到八字", async () => {
    stubCatalog();
    window.location.hash = "#chart/input";
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "导航：切换技法与页面" }));
    const picker = await screen.findByRole("dialog", { name: "切换技法" });
    fireEvent.click(within(picker).getAllByRole("button", { name: /^八字$/ })[0]);

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "四柱八字" })).toBeVisible());
  });
});
