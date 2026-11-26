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
    localStorage.clear();
  });

  it("移动首页展示常用技法，并可从技法入口进入工作台", async () => {
    stubCatalog();
    render(<App />);

    const quick = screen.getByRole("region", { name: "我的常用" });
    expect(within(quick).getByRole("heading", { name: "我的常用" })).toBeVisible();
    const nav = screen.getByRole("navigation", { name: "主导航" });
    expect(within(nav).getByRole("button", { name: "万象" })).toBeVisible();

    fireEvent.click(within(quick).getByRole("button", { name: "占星" }));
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

    const nav = screen.getByRole("navigation", { name: "主导航" });
    expect(within(nav).getAllByRole("button").map(item => item.textContent)).toEqual(["观象", "万象", "问策", "历典", "我的"]);
    fireEvent.click(within(nav).getByRole("button", { name: "万象" }));
    await waitFor(() => expect(window.location.hash).toBe("#techniques"));

    fireEvent.click(screen.getByRole("button", { name: "打开更多" }));
    expect(screen.getByRole("dialog", { name: "更多" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /名人星盘数据库/ }));
    await waitFor(() => expect(window.location.hash).toBe("#astrodata"));
  });

  it("保存空快捷栏后仍可重开，恢复默认使用完整的初始快捷项", async () => {
    stubCatalog();
    window.location.hash = "#home";
    localStorage.setItem("horosa.custom_shortcuts", JSON.stringify(["astrology"]));

    const first = render(<App />);
    const shortcuts = await screen.findByRole("region", { name: "我的常用" });
    expect(within(shortcuts).getByRole("button", { name: "占星" })).toBeVisible();
    fireEvent.click(within(shortcuts).getByRole("button", { name: "编辑快捷" }));
    const editor = await screen.findByRole("dialog", { name: "编辑常用技法" });
    const astrology = within(editor).getByRole("checkbox", { name: "占星" });
    expect(astrology).toBeChecked();
    fireEvent.click(astrology);
    fireEvent.click(within(editor).getByRole("button", { name: "完成保存" }));
    expect(localStorage.getItem("horosa.custom_shortcuts")).toBe("[]");
    first.unmount();

    render(<App />);
    const restored = await screen.findByRole("region", { name: "我的常用" });
    expect(within(restored).getAllByRole("button").map((button) => button.textContent?.trim())).toEqual(["编辑快捷"]);
    fireEvent.click(within(restored).getByRole("button", { name: "编辑快捷" }));
    const resetEditor = await screen.findByRole("dialog", { name: "编辑常用技法" });
    fireEvent.click(within(resetEditor).getByRole("button", { name: "恢复默认" }));
    expect(JSON.parse(localStorage.getItem("horosa.custom_shortcuts") ?? "null")).toEqual([
      "astrology", "bazi", "ziwei", "shusuan", "qimen", "guazhan", "tarot", "fengshui", "fenzhi", "planetarium",
    ]);
  });

  it("我的设置可切换墨夜/宣纸并持久化", async () => {
    stubCatalog();
    window.location.hash = "#profile";
    render(<App />);

    fireEvent.click(await screen.findByRole("tab", { name: "设置" }));
    fireEvent.click(screen.getByRole("radio", { name: /宣纸/ }));

    await waitFor(() => expect(document.documentElement.getAttribute("data-theme")).toBe("paper"));
    expect(localStorage.getItem("horosa-theme")).toBe("paper");
  });

  it("工作台可打开技法切换抽屉并切换到八字", async () => {
    stubCatalog();
    window.location.hash = "#chart/input";
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "导航：切换技法与页面" }));
    const picker = await screen.findByRole("dialog", { name: "切换技法" });
    fireEvent.click(within(picker).getByRole("button", { name: /八字/ }));

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "四柱八字" })).toBeVisible());
  });
});
