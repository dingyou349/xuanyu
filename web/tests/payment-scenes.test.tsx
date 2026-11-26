import { it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { Membership } from "../src/Membership";
import { setSession } from "../src/api";
const session = {
  accessToken: "x",
  refreshToken: "r",
  expiresIn: 900,
  user: {
    id: "u",
    email: "u@horosa.test",
    displayName: "测试",
    role: "USER" as const,
    status: "ACTIVE" as const,
  },
};
it.each([
  ["Mozilla/5.0 (Linux; Android 14) Mobile", "wechat", "h5"],
  ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", "alipay", "h5"],
  ["Mozilla/5.0 (Windows NT 10.0; Win64; x64)", "wechat", "native"],
  ["Mozilla/5.0 (Windows NT 10.0; Win64; x64)", "alipay", "page"],
])("设备%s的%s支付选择%s场景", async (ua, provider, scene) => {
  setSession(session);
  vi.stubGlobal("HorosaNative", undefined);
  vi.stubGlobal("HorosaBridge", undefined);
  vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue(ua);
  let body: any;
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    const p = String(input);
    if (p.endsWith("/pay")) {
      body = JSON.parse(init!.body as string);
      return Response.json({ message: "商户未配置" }, { status: 503 });
    }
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
  fireEvent.change(screen.getByLabelText("支付渠道"), {
    target: { value: provider },
  });
  fireEvent.click(await screen.findByRole("button", { name: "发起支付" }));
  await waitFor(() => expect(body).toEqual({ provider, scene }));
  vi.restoreAllMocks();
});
