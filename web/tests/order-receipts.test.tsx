import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Membership } from "../src/Membership";
import { setSession, applicationApiBase } from "../src/api";

const session = { accessToken: "test", refreshToken: "refresh", expiresIn: 900,
  user: { id: "test-user", email: "user@example.test", displayName: "测试", role: "USER" as const, status: "ACTIVE" as const } };
const product = { id: "go", name: "玄语 AI Go · 月卡", amountFen: 1900, durationDays: 30, enabled: true };
const order = { id: "one", productId: product.id, productName: product.name, amountFen: 1900, createdAt: "2026-11-13T00:00:00Z", status: "PENDING" };
function mount(created = "PENDING", listed = order, legacy = false) {
  setSession(session);
  const notice = vi.fn();
  const pay = vi.fn(() => Response.json({ payload: { url: "https://openapi.alipay.com/gateway.do?order=1" } }));
  let synced = false;
  vi.stubGlobal("fetch", vi.fn(async (input: string, init: RequestInit) => {
    const path = String(input);
    if (legacy && /\/api\/v2\/(products|orders)$/.test(path)) return Response.json({ code: "NOT_FOUND" }, { status: 404 });
    if (path.endsWith("/products")) return Response.json([product]);
    if (path.endsWith("/ai/mode")) return Response.json({ mode: legacy ? "legacy" : "commerce", paused: false });
    if (path.endsWith("/orders")) return Response.json(init.method === "POST" ? { ...order, status: created } : [listed]);
    if (path.endsWith("/pay")) return pay();
    if (path.endsWith("/sync")) {
      const status = synced ? "PAID" : "FULFILLMENT_PENDING";
      synced = true;
      return Response.json({ ...order, status });
    }
    if (path.endsWith("/me/ai-usage")) return Response.json({ nextCursor: null, items: [2, 1.5, 0].map((units, id) =>
      ({ id: String(id), state: id ? "SETTLED" : "RELEASED", units, createdAt: order.createdAt, operation: "chat", modelId: "test" })) });
    return Response.json([]);
  }));
  render(<Membership session={session} onLogin={() => {}} notice={notice} />);
  return { notice, pay };
}
afterEach(() => { cleanup(); setSession(null); localStorage.clear(); vi.unstubAllGlobals(); });
it.each([true, false])("uses the sync receipt even when the subsequent list is stale (legacy %s)", async legacy => {
  mount("PENDING", order, legacy);
  fireEvent.click(await screen.findByText(/订单记录.*1/));
  fireEvent.click(await screen.findByText("发起支付"));
  await screen.findByRole("link", { name: /打开官方支付页面/ });
  fireEvent.click(screen.getByText("查询支付结果"));
  await screen.findByText(/已收款，待开通/);
  expect(fetch).toHaveBeenCalledWith(expect.stringContaining(legacy ? "/api/v1/orders/one/sync" : "/api/v2/orders/one/sync"), expect.anything());
  expect(screen.queryByText(/打开官方支付页面|发起支付/)).toBeNull();
});

it("hides an active subscription link after verification from the membership card", async () => {
  mount();
  await screen.findByText(/订单记录.*1/);
  fireEvent.click(screen.getByRole("button", { name: "订阅 ¥19" }));
  await screen.findByRole("link", { name: /打开官方支付页面/ });
  fireEvent.click(screen.getByText("查询支付结果"));
  await waitFor(() => expect(screen.queryByText("发起支付")).toBeNull());
  expect(screen.queryByRole("link", { name: /打开官方支付页面/ })).toBeNull();
});
it("recovers an accepted order without asking for payment", async () => {
  localStorage.setItem("xuanyu.ai.order.v2:" + encodeURIComponent(applicationApiBase) + ":test-user:go", "web-order:key");
  const { notice, pay } = mount("FULFILLMENT_PENDING");
  fireEvent.click(await screen.findByText(/订单记录.*1/));
  fireEvent.click(await screen.findByText(/恢复订单创建/));
  await waitFor(() => expect(notice).toHaveBeenCalledWith(expect.stringContaining("已收款")));
  expect(pay).not.toHaveBeenCalled();
});
it("separates returned credits from settled fractional and zero usage", async () => {
  mount();
  fireEvent.click(screen.getByText("积分与用量"));
  expect(await screen.findByText("已退回 2 积分")).toBeVisible();
  expect(screen.getByText("已结算 · 消耗 1.5 积分")).toBeVisible();
  expect(screen.getByText("已结算 · 消耗 0 积分")).toBeVisible();
});
it("keeps subscription verification available after receipt and removes the payment link", async () => {
  mount();
  await screen.findByText(/订单记录.*1/);
  fireEvent.click(screen.getByRole("button", { name: "订阅 ¥19" }));
  await screen.findByRole("link", { name: /打开官方支付页面/ });
  fireEvent.click(screen.getByText("核对支付结果"));
  await screen.findByText(/已收款，待开通/);
  expect(screen.queryByText(/打开官方支付页面|请完成付款|发起支付/)).toBeNull();
  fireEvent.click(screen.getByText("核对支付结果"));
  await screen.findByText(/已支付/);
  expect(screen.queryByText("发起支付")).toBeNull();
});

it("does not initiate payment for a subscription already received", async () => {
  const { pay } = mount("FULFILLMENT_PENDING");
  await screen.findByText(/订单记录.*1/);
  fireEvent.click(screen.getByRole("button", { name: "订阅 ¥19" }));
  await screen.findByText(/已收款，待开通/);
  expect(pay).not.toHaveBeenCalled();
  expect(screen.queryByText("发起支付")).toBeNull();
});

it.each([
  ["REQUESTED", "已申请退款"], ["PROCESSING", "退款处理中"], ["ABNORMAL", "退款异常"],
  ["CLOSED", "退款已关闭"], ["SUCCESS", "已退款"],
])("shows refund status %s without offering a second payment", async (refundStatus, label) => {
  const listed = { ...order, status: refundStatus === "SUCCESS" ? "REFUNDED" : "PAID", refundStatus };
  mount("PENDING", listed);
  fireEvent.click(await screen.findByText(/订单记录.*1/));
  await screen.findByText(new RegExp(label));
  expect(screen.queryByText("发起支付")).toBeNull();
});
