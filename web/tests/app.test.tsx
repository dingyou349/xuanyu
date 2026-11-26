import { describe, it, expect, vi } from "vitest";
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react";
import App from "../src/App";
import { api, setSession, getSession, logout } from "../src/api";
import { trustedPaymentUrl, bridgeCall } from "../src/bridge";
import { APP_THEMES } from "../src/design/tokens";
import { DESKTOP_QUERY } from "../src/shell/useDesktopLayout";
import { getThemeTokens } from "../src/theme";
const user = {
  id: "u",
  email: "a@b.cn",
  displayName: "星辰",
  role: "USER",
  status: "ACTIVE",
};
const session = {
  accessToken: "opaque",
  refreshToken: "refresh",
  expiresIn: 900,
  user,
};
const result = {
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
function server() {
  let saved: any;
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    const path = String(input);
    if (path.endsWith("/calculate")) return Response.json(result);
    if (path.endsWith("/charts") && init?.method === "POST") {
      saved = JSON.parse(init.body as string);
      return Response.json({
        ...saved,
        id: "c",
        revision: 0,
        createdAt: result.calculatedAt,
      });
    }
    if (path.endsWith("/health"))
      return Response.json({ coreConfigured: true, coreVersion: "real-v1" });
    return Response.json([]);
  });
  return () => saved;
}
function renderChart() {
  // Establish the initial URL without queuing a navigation after App mounts.
  window.history.replaceState(null, "", "#chart/input");
  return render(<App />);
}
describe("真实用户行为", () => {
  it("提交出生输入并保存后台实际计算结果", async () => {
    const saved = server();
    setSession(session as any);
    renderChart();
    fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
    // The profile name is visible before the lazy result renderer is ready.
    // Save only when the current result has actually enabled its action.
    await screen.findAllByText(result.name);
    await waitFor(() => expect(screen.getByRole("button", { name: "保存" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    fireEvent.click(screen.getByRole("button", { name: "保存到云端" }));
    await screen.findByText(/云端已保存/);
    expect(saved()).toEqual({
      ...result,
      params: { ...result.params, cityName: "杭州", place: "杭州" },
      recordType: "chart",
      notes: "",
      settings: {},
      clientSaveId: expect.any(String),
    });
  });
  it("计算后退出会话保留匿名结果且仍可计算", async () => {
    server();
    setSession(session as any);
    renderChart();
    fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
    await screen.findAllByText(result.name);
    act(() => setSession(null));
    await screen.findByRole("button", { name: "登录 / 注册" });
    expect(screen.getByRole("button", { name: "保存" })).toBeVisible();
    expect(screen.getAllByText(result.name).length).toBeGreaterThan(0);
    act(() => {
      window.history.pushState({ horosa: { page: "chart", step: "input" } }, "", "#chart/input");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("服务错误保留可重试的输入", async () => {
    const requests: any[] = [];
    vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
      if (String(input).endsWith("/calculate")) {
        requests.push(JSON.parse(init?.body as string));
        return requests.length === 1
          ? Response.json(
              { code: "CORE_NOT_CONFIGURED", message: "核心未配置，请稍后重试" },
              { status: 503 },
            )
          : Response.json(result);
      }
      return Response.json([]);
    });
    setSession(session as any);
    renderChart();
    fireEvent.change(screen.getByLabelText("出生日期"), {
      target: { value: "2001-02-03" },
    });
    fireEvent.change(screen.getByLabelText("出生时间"), {
      target: { value: "04:05" },
    });
    fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("核心未配置，请稍后重试");
    expect(alert).toBeVisible();
    expect(screen.getByLabelText("出生日期")).toHaveValue("2001-02-03");
    expect(screen.getByLabelText("出生时间")).toHaveValue("04:05");
    expect(screen.getByRole("button", { name: "开始排盘" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
    await waitFor(() => expect(location.hash).toContain("#chart/result"));
    expect(requests).toHaveLength(2);
    expect(requests[0].params).toMatchObject({ date: "2001-02-03", time: "04:05:00" });
    expect(requests[1]).toEqual(requests[0]);
  });
  it("选择技法后直接用当前档案自动排盘，无需点击开始排盘", async () => {
    server();
    setSession(session as any);
    window.history.replaceState(null, "", "#home");
    render(<App />);
    fireEvent.click(screen.getAllByRole("button", { name: /占星/ })[0]);
    await screen.findAllByText(result.name);
    expect(location.hash).toContain("#chart/result");
    expect(screen.queryByRole("button", { name: "开始排盘" })).toBeNull();
    expect(screen.queryByRole("radio", { name: "输入" })).toBeNull();
    expect(screen.queryByRole("radio", { name: "结果" })).toBeNull();
  });

  it("退出即使网络失败也清理凭据", async () => {
    setSession(session as any);
    vi.stubGlobal("fetch", async () => {
      throw Error("offline");
    });
    await logout();
    expect(getSession()).toBeNull();
    expect(sessionStorage.getItem("horosa.session")).toBeNull();
  });
  it("401刷新轮换令牌后重试原请求", async () => {
    setSession(session as any);
    vi.stubGlobal("fetch", async (input: string, init?: RequestInit) =>
      String(input).endsWith("/refresh")
        ? Response.json({
            ...session,
            accessToken: "new",
            refreshToken: "rotated",
          })
        : init?.headers && (init.headers as any).Authorization === "Bearer new"
          ? Response.json({ displayName: "真实用户" })
          : Response.json({ message: "过期" }, { status: 401 }),
    );
    expect(await api("/me")).toEqual({ displayName: "真实用户" });
    expect(getSession()?.refreshToken).toBe("rotated");
  });
  it("仅允许精确官方HTTPS支付域名", () => {
    expect(trustedPaymentUrl("https://mclient.alipay.com/pay")).toBe(true);
    for (const url of [
      "javascript:alert(1)",
      "https://alipay.com.evil.test/",
      "http://mclient.alipay.com/",
      "https://mclient.alipay.com@evil.test/",
    ])
      expect(trustedPaymentUrl(url)).toBe(false);
  });
  it("原生成功响应不写入权益或支付状态", async () => {
    const before = sessionStorage.length;
    vi.stubGlobal("HorosaBridge", {
      postMessage: (raw: string) => {
        const m = JSON.parse(raw);
        (window as any).horosaReceive({
          id: m.id,
          ok: true,
          data: { status: "success" },
        });
      },
    });
    expect(await bridgeCall("pay", { orderId: "o" })).toEqual({
      status: "success",
    });
    expect(sessionStorage.length).toBe(before);
  });
  it("桌面侧栏支持收起与展开并持久化到本地存储", async () => {
    server();
    localStorage.clear();
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: true,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }));

    const view = render(<App />);
    const { container } = view;
    const appContainer = container.querySelector(".app");
    const sidebar = container.querySelector(".xy-sidebar");

    expect(sidebar?.classList.contains("is-collapsed")).toBe(false);
    expect(appContainer?.classList.contains("sidebar-collapsed")).toBe(false);

    expect(screen.getByRole("button", { name: "收起侧栏" })).toHaveAttribute("title", "收起侧栏");
    fireEvent.click(screen.getByRole("button", { name: "收起侧栏" }));
    expect(sidebar?.classList.contains("is-collapsed")).toBe(true);
    expect(appContainer?.classList.contains("sidebar-collapsed")).toBe(true);
    expect(localStorage.getItem("horosa.sidebar.collapsed")).toBe("true");

    view.unmount();
    const reopened = render(<App />);
    expect(reopened.container.querySelector(".xy-sidebar")).toHaveClass("is-collapsed");
    expect(screen.getByRole("button", { name: "展开侧栏" })).toHaveAttribute("title", "展开侧栏");
    expect(reopened.container.querySelector(".xy-sidebar-account button")).toHaveAccessibleName();

    fireEvent.click(screen.getByRole("button", { name: "展开侧栏" }));
    expect(reopened.container.querySelector(".xy-sidebar")).not.toHaveClass("is-collapsed");
    expect(reopened.container.querySelector(".app")).not.toHaveClass("sidebar-collapsed");
    expect(localStorage.getItem("horosa.sidebar.collapsed")).toBe("false");
    vi.unstubAllGlobals();
  });

  it.each(["xuan", "snow"] as const)("切回亮色 %s 时，控件和星盘与刷新后的配色一致", (tone) => {
    server();
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query === DESKTOP_QUERY, media: query,
      addEventListener: () => {}, removeEventListener: () => {},
    }));
    localStorage.setItem("horosa-theme", "ink");
    localStorage.setItem("horosa.paper.tone", tone);
    window.history.replaceState(null, "", "#home");
    const root = document.documentElement;
    const read = () => ({
      theme: root.dataset.theme,
      tone: root.dataset.horosaTone,
      scheme: root.style.colorScheme,
      bg: root.style.getPropertyValue("--xy-bg"),
      accent: root.style.getPropertyValue("--xy-accent"),
      primaryFill: root.style.getPropertyValue("--xy-accent-fill"),
      heroSurface: root.style.getPropertyValue("--xy-accent-deep"),
      chartRing: root.style.getPropertyValue("--theme-ring-stroke"),
    });
    let view = render(<App />);
    try {
      expect(read().accent).toBe(APP_THEMES.ink.colors.accent);
      fireEvent.click(screen.getByRole("button", { name: "切换昼夜外观" }));
      const switched = read();
      expect(switched).toEqual({
        theme: "paper", tone, scheme: "light",
        bg: tone === "xuan" ? APP_THEMES.paper.colors.bg : "#FFFFFF",
        accent: APP_THEMES.paper.colors.accent,
        primaryFill: APP_THEMES.paper.colors.accentFill,
        heroSurface: APP_THEMES.paper.colors.accentDeep,
        chartRing: getThemeTokens("paper").chart.ringStroke,
      });

      // Reloading starts with a fresh document and the stored appearance.
      view.unmount();
      root.removeAttribute("style");
      view = render(<App />);
      expect(read()).toEqual(switched);
    } finally {
      view.unmount();
      root.removeAttribute("style");
      localStorage.removeItem("horosa-theme");
      localStorage.removeItem("horosa.paper.tone");
      vi.unstubAllGlobals();
    }
  });
});
