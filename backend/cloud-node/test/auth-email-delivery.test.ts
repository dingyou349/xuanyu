import { describe, expect, it, vi } from "vitest";
import { createEmailCodeSender, loadEmailDeliveryConfig } from "../src/auth/emailDelivery.js";

const environment = {
  HOROSA_EMAIL_OTP_ENABLED: "1",
  HOROSA_EMAIL_SENDER: "verification@auth.example.test",
  HOROSA_EMAIL_CLOUDFLARE_ACCOUNT_ID: "0123456789abcdef0123456789abcdef",
  HOROSA_EMAIL_CLOUDFLARE_TOKEN: "synthetic-cloudflare-token",
  HOROSA_EMAIL_OTP_SECRET: "synthetic-hmac-secret-with-more-than-32-bytes",
};
const resendEnvironment = {
  HOROSA_EMAIL_OTP_ENABLED: "1",
  HOROSA_EMAIL_PROVIDER: "resend",
  HOROSA_EMAIL_SENDER: environment.HOROSA_EMAIL_SENDER,
  HOROSA_EMAIL_RESEND_TOKEN: "re_synthetic-token",
  HOROSA_EMAIL_OTP_SECRET: environment.HOROSA_EMAIL_OTP_SECRET,
};
const config = () => loadEmailDeliveryConfig(environment)!;
const resendConfig = () => loadEmailDeliveryConfig(resendEnvironment)!;
const message = { to: "test+signup@example.test", code: "042183", purpose: "register" } as const;
const providerError = "Cloudflare Email Sending failed";
const resendError = "Resend email delivery failed";
const resendMessageId = "c4a8c0d0-dc2c-4c28-9446-e49510b0efb2";

describe("email verification delivery configuration", () => {
  it("enables only with an explicit flag and a complete configuration", () => {
    expect(loadEmailDeliveryConfig({})).toBeNull();
    expect(loadEmailDeliveryConfig({ ...environment, HOROSA_EMAIL_OTP_ENABLED: "0" })).toBeNull();
    expect(config()).toEqual({
      provider: "cloudflare",
      sender: environment.HOROSA_EMAIL_SENDER,
      accountId: environment.HOROSA_EMAIL_CLOUDFLARE_ACCOUNT_ID,
      token: environment.HOROSA_EMAIL_CLOUDFLARE_TOKEN,
      secret: environment.HOROSA_EMAIL_OTP_SECRET,
    });
    expect(loadEmailDeliveryConfig({ ...environment, HOROSA_EMAIL_PROVIDER: "cloudflare" })).toEqual(config());
  });

  it.each([
    ["HOROSA_EMAIL_OTP_ENABLED", "yes"],
    ["HOROSA_EMAIL_PROVIDER", "provider.example.test"],
    ["HOROSA_EMAIL_SENDER", "verification@example.test, another@example.test"],
    ["HOROSA_EMAIL_CLOUDFLARE_ACCOUNT_ID", "../../other-account"],
    ["HOROSA_EMAIL_CLOUDFLARE_TOKEN", "secret\r\nsecond-header"],
    ["HOROSA_EMAIL_OTP_SECRET", "a".repeat(31)],
    ["HOROSA_EMAIL_OTP_SECRET", "a".repeat(32) + "\0"],
  ])("rejects invalid %s without showing its value", (key, value) => {
    expect(() => loadEmailDeliveryConfig({ ...environment, [key]: value })).toThrow(`Invalid ${key}`);
  });

  it.each(Object.keys(environment).filter(key => key !== "HOROSA_EMAIL_OTP_ENABLED"))(
    "rejects a missing %s when delivery is enabled",
    key => {
      const incomplete: NodeJS.ProcessEnv = { ...environment };
      delete incomplete[key];
      expect(() => loadEmailDeliveryConfig(incomplete)).toThrow(`Invalid ${key}`);
    },
  );

  it("requires only the selected provider's credentials and keeps delivery off by default", () => {
    expect(loadEmailDeliveryConfig({ HOROSA_EMAIL_PROVIDER: "resend", HOROSA_EMAIL_RESEND_TOKEN: "re_example" })).toBeNull();
    expect(resendConfig()).toEqual({
      provider: "resend",
      sender: resendEnvironment.HOROSA_EMAIL_SENDER,
      token: resendEnvironment.HOROSA_EMAIL_RESEND_TOKEN,
      secret: resendEnvironment.HOROSA_EMAIL_OTP_SECRET,
    });
    expect(() => loadEmailDeliveryConfig({ ...environment, HOROSA_EMAIL_PROVIDER: "resend" }))
      .toThrow("Invalid HOROSA_EMAIL_RESEND_TOKEN");
    expect(() => loadEmailDeliveryConfig({ ...resendEnvironment, HOROSA_EMAIL_RESEND_TOKEN: "re_invalid\r\nkey" }))
      .toThrow("Invalid HOROSA_EMAIL_RESEND_TOKEN");
  });
});

describe("Cloudflare email verification delivery", () => {
  it.each(["delivered", "queued"])("sends a plain-text code and accepts the recipient when %s", async status => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
      success: true, result: { message_id: "<synthetic>", [status]: [message.to] },
    }));
    await expect(createEmailCodeSender(config(), fetchImpl)(message)).resolves.toBeUndefined();

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe(`https://api.cloudflare.com/client/v4/accounts/${environment.HOROSA_EMAIL_CLOUDFLARE_ACCOUNT_ID}/email/sending/send`);
    expect(init).toMatchObject({
      method: "POST", redirect: "error", signal: expect.any(AbortSignal),
      headers: { authorization: `Bearer ${config().token}`, "content-type": "application/json" },
    });
    expect(JSON.parse(init!.body as string)).toEqual({
      from: config().sender, to: message.to, subject: "玄语注册验证码",
      text: expect.stringContaining(message.code),
    });
  });

  it.each([
    { success: false, result: { delivered: [message.to] } },
    { success: true, result: { delivered: ["other@example.test"] } },
    { success: true, result: { permanent_bounces: [message.to] } },
    { success: true, result: { suppressed_recipients: [message.to] } },
    { success: true, result: { queued: [message.to], permanent_bounces: [message.to] } },
    { success: true, result: { delivered: [], queued: "not-an-array" } },
    { success: true, result: null },
    null,
  ])("rejects a response without an accepted delivery to the requested recipient", async response => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json(response));
    await expect(createEmailCodeSender(config(), fetchImpl)(message)).rejects.toThrow(providerError);
  });

  it.each([
    "Test <test@example.test>",
    "test,bcc@example.test",
    "test\x00@example.test",
    "test@example.test\r\nBcc: other@example.test",
  ])("rejects an ambiguous recipient before contacting the provider", async to => {
    const fetchImpl = vi.fn<typeof fetch>();
    await expect(createEmailCodeSender(config(), fetchImpl)({ ...message, to })).rejects.toThrow("Invalid email code message");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("rejects a code outside the six-digit format before contacting the provider", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    await expect(createEmailCodeSender(config(), fetchImpl)({ ...message, code: "123456\n" }))
      .rejects.toThrow("Invalid email code message");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("sanitizes the upstream response and bounds the request deadline", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    const diagnostic = `${message.to} ${message.code} ${config().token}`;
    try {
      for (const fetchImpl of [
        vi.fn<typeof fetch>().mockResolvedValue(new Response(diagnostic, { status: 403 })),
        vi.fn<typeof fetch>().mockResolvedValue(new Response(diagnostic)),
        vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
          success: true, result: { delivered: [message.to] }, padding: "x".repeat(64 * 1024),
        }))),
        vi.fn<typeof fetch>().mockRejectedValue(new Error(diagnostic)),
      ]) {
        const result = createEmailCodeSender(config(), fetchImpl)(message);
        await expect(result).rejects.toHaveProperty("message", providerError);
        await expect(result).rejects.not.toHaveProperty("cause");
      }
      expect(timeout).toHaveBeenCalledTimes(4);
      expect(timeout).toHaveBeenCalledWith(5_000);
    } finally {
      timeout.mockRestore();
    }
  });
});

describe("Resend email verification delivery", () => {
  it("sends a single plain-text message and accepts the provider message ID", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ id: resendMessageId }));
    await expect(createEmailCodeSender(resendConfig(), fetchImpl)(message)).resolves.toBeUndefined();

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe("https://api.resend.com/emails");
    expect(init).toMatchObject({
      method: "POST", redirect: "error", signal: expect.any(AbortSignal),
      headers: { authorization: `Bearer ${resendConfig().token}`, "content-type": "application/json" },
    });
    expect(JSON.parse(init!.body as string)).toEqual({
      from: resendConfig().sender, to: [message.to], subject: "玄语注册验证码",
      text: expect.stringContaining(message.code),
    });
  });

  it.each([undefined, null, "", "   ", 123, `bad\n${resendMessageId}`])(
    "rejects a successful HTTP response with an invalid message ID",
    async id => {
      const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ id }));
      await expect(createEmailCodeSender(resendConfig(), fetchImpl)(message)).rejects.toThrow(resendError);
    },
  );

  it("uses the common response bounds and removes details from upstream errors", async () => {
    const diagnostic = `${message.to} ${message.code} ${resendConfig().token}`;
    for (const response of [
      Response.json({ id: resendMessageId, message: diagnostic }, { status: 429 }),
      Response.json({ id: resendMessageId, message: diagnostic }, { status: 403 }),
      Response.json({ id: resendMessageId, padding: "x".repeat(64 * 1024) }),
    ]) {
      const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response);
      const result = createEmailCodeSender(resendConfig(), fetchImpl)(message);
      await expect(result).rejects.toHaveProperty("message", resendError);
      await expect(result).rejects.not.toHaveProperty("cause");
    }
  });
});
