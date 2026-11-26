import { it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { Membership } from "../src/Membership";
import { setSession } from "../src/api";
it("官方后台codeUrl支付payload显示二维码", async () => {
  const session = {
    accessToken: "x",
    refreshToken: "r",
    expiresIn: 900,
    user: {
      id: "u",
      email: "a@b.cn",
      displayName: "甲",
      role: "USER" as const,
      status: "ACTIVE" as const,
    },
  };
  setSession(session);
  vi.stubGlobal("HorosaNative", undefined);
  vi.stubGlobal("HorosaBridge", undefined);
  vi.stubGlobal("fetch", async (input: string) => {
    const p = String(input);
    if (p.endsWith("/pay"))
      return Response.json({
        provider: "wechat",
        scene: "native",
        orderId: "o",
        payload: { codeUrl: "weixin://wxpay/bizpayurl?pr=official" },
      });
    if (p.endsWith("/orders"))
      return Response.json([
        {
          id: "o",
          productName: "服务",
          amountFen: 100,
          status: "PENDING",
          createdAt: "2026-10-01T00:00:00Z",
        },
      ]);
    return Response.json([]);
  });
  render(<Membership session={session} onLogin={() => {}} notice={() => {}} />);
  fireEvent.click(await screen.findByRole("button", { name: "发起支付" }));
  expect(await screen.findByAltText("官方渠道支付二维码")).toBeVisible();
});
