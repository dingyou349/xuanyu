import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import App from "../src/App";
import { Membership } from "../src/Membership";
import { api, setSession } from "../src/api";
import type { Chart, Order, Session } from "../src/types";

const session = (id: string): Session => ({
  accessToken: `token-${id}`,
  refreshToken: `refresh-${id}`,
  expiresIn: 900,
  user: {
    id,
    email: `${id}@xuanyu.test`,
    displayName: id,
    role: "USER",
    status: "ACTIVE",
  },
});
const a = session("A"),
  b = session("B");
beforeEach(() => vi.stubEnv('VITE_CLOUD_ARCHIVES_ENABLED', 'true'));
const isCloudSummaries = (url: string) => url.split("?", 1)[0].endsWith("/charts/summaries");
const chart: Chart = {
  id: "chart-A",
  kind: "astrology",
  name: "A的私人命盘",
  params: {
    date: "1990-01-01",
    time: "12:00:00",
    zone: "+08:00",
    latitude: 39.9,
    longitude: 116.4,
    gender: "male",
  },
  coreVersion: "fixture",
  result: { chart: { objects: [], houses: [] } },
  calculatedAt: "2026-10-01T00:00:00Z",
};
const order = (id: string): Order => ({
  id,
  productId: "p",
  productName: `${id}的私人订单`,
  amountFen: 100,
  status: "PENDING",
  createdAt: "2026-10-01T00:00:00Z",
});
function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}
afterEach(() => {
  setSession(null);
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("A刷新失败后在原档案页登录B不会显示A缓存", async () => {
  setSession(a);
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (isCloudSummaries(url))
      return Response.json(
        new Headers(init.headers).get("Authorization") === "Bearer token-A"
          ? [chart]
          : [],
      );
    if (url.endsWith("/auth/login")) return Response.json(b);
    if (url.endsWith("/auth/refresh") || url.endsWith("/expired"))
      return Response.json({ message: "会话已过期" }, { status: 401 });
    return Response.json({ coreConfigured: true });
  });
  window.location.hash = "#chart/input";
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "命盘" }));
  fireEvent.click(await screen.findByRole("tab", { name: "云端" }));
  await screen.findByText(chart.name);
  await act(async () => {
    await api("/expired").catch(() => {});
  });
  fireEvent.click(
    screen.getAllByRole("button", {
      name: /登录 \/ 注册/,
    })[0],
  );
  fireEvent.change(await screen.findByLabelText("邮箱"), {
    target: { value: b.user.email },
  });
  fireEvent.change(screen.getByLabelText("密码"), {
    target: { value: "password123" },
  });
  fireEvent.click(screen.getByRole("button", { name: "登录" }));
  await screen.findByText("登录成功");
  expect(screen.queryByText(chart.name)).toBeNull();
  expect(screen.getByRole("heading", { name: "命盘档案" })).toBeVisible();
});

it("自动过期保留匿名计算结果", async () => {
  setSession(a);
  vi.stubGlobal("fetch", async (url: string) =>
    url.endsWith("/calculate")
      ? Response.json(chart)
      : Response.json({ coreConfigured: true }),
  );
  window.location.hash = "#chart/input";
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
  await screen.findByText(chart.name);
  act(() => setSession(null));
  expect(screen.getByText(chart.name)).toBeVisible();
  expect(screen.getByText(/匿名排盘/)).toBeVisible();
});

it("同身份刷新保留档案缓存", async () => {
  setSession(a);
  let refreshed = false;
  vi.stubGlobal("fetch", async (url: string) => {
    if (isCloudSummaries(url)) return Response.json([chart]);
    if (url.endsWith("/auth/refresh")) {
      refreshed = true;
      return Response.json({ ...a, accessToken: "renewed-A" });
    }
    if (url.endsWith("/probe") && !refreshed)
      return Response.json({}, { status: 401 });
    return Response.json({ coreConfigured: true });
  });
  window.location.hash = "#chart/input";
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "命盘" }));
  fireEvent.click(await screen.findByRole("tab", { name: "云端" }));
  await screen.findByText(chart.name);
  await act(async () => {
    await api("/probe");
  });
  expect(screen.getByText(chart.name)).toBeVisible();
});

it("账户更换后迟到档案响应不能恢复旧档案", async () => {
  setSession(a);
  const pending = deferred<Response>(),
    entered = deferred<void>();
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (
      isCloudSummaries(url) &&
      new Headers(init.headers).get("Authorization") === "Bearer token-A"
    ) {
      entered.resolve();
      return pending.promise;
    }
    return Response.json(
      isCloudSummaries(url) ? [] : { coreConfigured: true },
    );
  });
  window.location.hash = "#chart/input";
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "命盘" }));
  fireEvent.click(await screen.findByRole("tab", { name: "云端" }));
  await entered.promise;
  await act(async () => {
    setSession(b);
    pending.resolve(Response.json([chart]));
  });
  expect(screen.queryByText(chart.name)).toBeNull();
});

it("会员账户更换后丢弃旧订单及权益延迟响应", async () => {
  setSession(a);
  const pendingOrders = deferred<Response>(),
    pendingRights = deferred<Response>(),
    entered = deferred<void>();
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const token = new Headers(init.headers).get("Authorization");
    if (token === "Bearer token-A" && url.endsWith("/orders")) {
      entered.resolve();
      return pendingOrders.promise;
    }
    if (token === "Bearer token-A" && url.endsWith("/memberships"))
      return pendingRights.promise;
    if (url.endsWith("/orders")) return Response.json([order("B")]);
    return Response.json([]);
  });
  const view = render(
    <Membership session={a} onLogin={() => {}} notice={() => {}} />,
  );
  await entered.promise;
  act(() => {
    setSession(b);
    view.rerender(
      <Membership session={b} onLogin={() => {}} notice={() => {}} />,
    );
  });
  await screen.findByText("B的私人订单");
  await act(async () => {
    pendingOrders.resolve(Response.json([order("A")]));
    pendingRights.resolve(Response.json([{ name: "A的私人权益" }]));
  });
  expect(screen.queryByText("A的私人订单")).toBeNull();
  expect(screen.queryByText(/A的私人权益/)).toBeNull();
  expect(screen.getByText("B的私人订单")).toBeVisible();
});

it.each(["link", "qr"])("生成%s后退出与新登录清除支付凭据", async (type) => {
  setSession(a);
  vi.stubGlobal("XuanyuNative", undefined);
  vi.stubGlobal("XuanyuBridge", undefined);
  vi.stubGlobal("fetch", async (url: string) => {
    if (url.endsWith("/pay"))
      return Response.json({
        provider: "wechat",
        scene: "native",
        orderId: "A",
        payload:
          type === "qr"
            ? { codeUrl: "weixin://wxpay/bizpayurl?pr=fixture" }
            : { url: "https://wx.tenpay.com/fixture" },
      });
    return Response.json(url.endsWith("/orders") ? [order("A")] : []);
  });
  const view = render(
    <Membership session={a} onLogin={() => {}} notice={() => {}} />,
  );
  fireEvent.click(await screen.findByRole("button", { name: "发起支付" }));
  await screen.findByRole("heading", { name: "前往渠道支付" });
  act(() => {
    setSession(null);
    view.rerender(
      <Membership session={null} onLogin={() => {}} notice={() => {}} />,
    );
  });
  expect(screen.queryByRole("heading", { name: "前往渠道支付" })).toBeNull();
  act(() => {
    setSession(b);
    view.rerender(
      <Membership session={b} onLogin={() => {}} notice={() => {}} />,
    );
  });
  expect(screen.queryByRole("heading", { name: "前往渠道支付" })).toBeNull();
});

it("迟到支付响应不能为下一账号生成支付凭据", async () => {
  setSession(a);
  vi.stubGlobal("XuanyuNative", undefined);
  vi.stubGlobal("XuanyuBridge", undefined);
  const pending = deferred<Response>(),
    entered = deferred<void>();
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url.endsWith("/pay")) {
      entered.resolve();
      return pending.promise;
    }
    return Response.json(
      url.endsWith("/orders") &&
        new Headers(init.headers).get("Authorization") === "Bearer token-A"
        ? [order("A")]
        : [],
    );
  });
  const view = render(
    <Membership session={a} onLogin={() => {}} notice={() => {}} />,
  );
  fireEvent.click(await screen.findByRole("button", { name: "发起支付" }));
  await entered.promise;
  await act(async () => {
    setSession(b);
    view.rerender(
      <Membership session={b} onLogin={() => {}} notice={() => {}} />,
    );
    pending.resolve(
      Response.json({
        provider: "wechat",
        scene: "native",
        orderId: "A",
        payload: { url: "https://wx.tenpay.com/fixture" },
      }),
    );
  });
  await waitFor(() => expect(screen.queryByText("A的私人订单")).toBeNull());
  expect(screen.queryByRole("heading", { name: "前往渠道支付" })).toBeNull();
});
