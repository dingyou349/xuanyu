import { it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import App from "../src/App";
import { Membership } from "../src/Membership";
import { setSession } from "../src/api";
const session = {
  accessToken: "opaque",
  refreshToken: "refresh",
  expiresIn: 900,
  user: {
    id: "u",
    email: "a@b.cn",
    displayName: "甲",
    role: "USER" as const,
    status: "ACTIVE" as const,
  },
};
it("出生输入按数值坐标与秒级时间序列化", async () => {
  setSession(session);
  let request: any;
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    if (String(input).endsWith("/calculate")) {
      request = JSON.parse(init!.body as string);
      return Response.json(
        { code: "CORE_UNAVAILABLE", message: "稍后重试" },
        { status: 503 },
      );
    }
    return Response.json({ coreConfigured: true });
  });
  window.history.replaceState(null, "", "/#chart/input");
  render(<App />);
  fireEvent.change(screen.getByLabelText("出生时间"), {
    target: { value: "06:15" },
  });
  fireEvent.change(screen.getByLabelText("纬度"), {
    target: { value: "-33.86" },
  });
  fireEvent.change(screen.getByLabelText("经度"), {
    target: { value: "151.21" },
  });
  fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
  await screen.findByText("稍后重试");
  expect(request).toEqual({
    kind: "astrology",
    name: "我的命盘",
    params: {
      date: "1990-01-01",
      time: "06:15:00",
      zone: "+08:00",
      latitude: -33.86,
      longitude: 151.21,
      gender: "male",
      hsys: 1,
      zodiacal: 0,
    },
  });
});
it("退出登录清理实际会话与用户屏幕", async () => {
  setSession(session);
  vi.stubGlobal("fetch", async () => Response.json(session.user));
  // 排盘工作台是二级沉浸推栈，不渲染一级根底栏；从观象首页经「我的」进入。
  window.history.replaceState(null, "", "/#home");
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "档案" }));
  fireEvent.click(await screen.findByRole("tab", { name: "设置" }));
  await screen.findByRole("button", { name: "退出登录" });
  fireEvent.click(screen.getByRole("button", { name: "退出登录" }));
  fireEvent.click(await screen.findByRole("button", { name: "确认退出" }));
  await screen.findByText("已退出登录");
  expect(sessionStorage.getItem("xuanyu.session")).toBeNull();
  expect(screen.queryByText("a@b.cn")).toBeNull();
});
it("原生支付成功但后台待支付时不激活会员", async () => {
  const order = {
    id: "o",
    productId: "p",
    productName: "服务",
    amountFen: 100,
    status: "PENDING",
    createdAt: "2026-10-01T00:00:00Z",
  };
  setSession(session);
  vi.stubGlobal("XuanyuNative", {
    postMessage: (raw: string) => {
      const m = JSON.parse(raw);
      (window as any).XuanyuNative.onmessage({
        data: JSON.stringify({
          id: m.id,
          ok: true,
          data: { status: "success" },
        }),
      });
    },
  });
  let sync = false;
  vi.stubGlobal("fetch", async (input: string) => {
    const p = String(input);
    if (p.endsWith("/sync")) {
      sync = true;
      return Response.json(order);
    }
    if (p.endsWith("/pay"))
      return Response.json({
        provider: "wechat",
        scene: "app",
        orderId: "o",
        payload: { sdk: "official" },
      });
    if (p.endsWith("/orders")) return Response.json([order]);
    return Response.json([]);
  });
  render(<Membership session={session} onLogin={() => {}} notice={() => {}} />);
  fireEvent.click(await screen.findByRole("button", { name: "发起支付" }));
  await waitFor(() => expect(sync).toBe(true));
  expect(screen.getByText("待支付")).toBeVisible();
  expect(screen.getByText(/暂无会员权益/)).toBeVisible();
});
