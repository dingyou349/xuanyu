import { readProviderJson } from "../http/providerJson.js";
import { emailField } from "./input.js";

export type EmailCodePurpose = "login" | "register" | "reset" | "verify";
type DeliveryPurpose = EmailCodePurpose | "console-login" | "console-verify" | "console-reset";

export interface EmailCodeMessage {
  readonly to: string;
  readonly purpose: DeliveryPurpose;
  readonly code: string;
}

export type EmailCodeSender = (message: EmailCodeMessage) => Promise<void>;

export type EmailDeliveryConfig = {
  readonly sender: string;
  readonly token: string;
  readonly secret: string;
} & (
  { readonly provider: "cloudflare"; readonly accountId: string } |
  { readonly provider: "resend" }
);

interface DeliveryResult {
  delivered?: unknown;
  queued?: unknown;
  permanent_bounces?: unknown;
  suppressed_recipients?: unknown;
}

const ACCOUNT_ID = /^[0-9a-f]{32}$/i;
const BEARER_TOKEN = /^[A-Za-z0-9._~+\/-]{1,2048}={0,2}$/;
const RESEND_TOKEN = /^re_[A-Za-z0-9_-]{1,2045}$/;
const REQUEST_TIMEOUT_MS = 5_000;
const SUBJECTS: Record<DeliveryPurpose, string> = {
  login: "玄语登录验证码",
  register: "玄语注册验证码",
  reset: "玄语重置密码验证码",
  verify: "玄语邮箱验证码",
  "console-login": "玄语管理台登录验证码",
  "console-verify": "玄语管理台邮箱绑定验证码",
  "console-reset": "玄语管理台密码重置验证码",
};

function isSingleMailbox(address: string): boolean {
  if (address !== address.trim() || /[\p{Cc}<>,;:"()[\]\\]/u.test(address)) return false;
  try {
    emailField({ email: address });
    return true;
  } catch {
    return false;
  }
}

export function loadEmailDeliveryConfig(env: NodeJS.ProcessEnv = process.env): EmailDeliveryConfig | null {
  const enabled = env.HOROSA_EMAIL_OTP_ENABLED;
  if (!enabled || enabled === "0") return null;
  if (enabled !== "1") throw new Error("Invalid HOROSA_EMAIL_OTP_ENABLED");
  const provider = env.HOROSA_EMAIL_PROVIDER ?? "cloudflare";
  if (provider !== "cloudflare" && provider !== "resend") throw new Error("Invalid HOROSA_EMAIL_PROVIDER");

  const sender = env.HOROSA_EMAIL_SENDER;
  const secret = env.HOROSA_EMAIL_OTP_SECRET;
  if (!sender || !isSingleMailbox(sender)) throw new Error("Invalid HOROSA_EMAIL_SENDER");
  if (!secret?.trim() || Buffer.byteLength(secret, "utf8") < 32 || /\p{Cc}/u.test(secret)) {
    throw new Error("Invalid HOROSA_EMAIL_OTP_SECRET");
  }

  if (provider === "resend") {
    const token = env.HOROSA_EMAIL_RESEND_TOKEN;
    if (!token || !RESEND_TOKEN.test(token)) throw new Error("Invalid HOROSA_EMAIL_RESEND_TOKEN");
    return { provider, sender, token, secret };
  }
  const accountId = env.HOROSA_EMAIL_CLOUDFLARE_ACCOUNT_ID;
  const token = env.HOROSA_EMAIL_CLOUDFLARE_TOKEN;
  if (!accountId || !ACCOUNT_ID.test(accountId)) throw new Error("Invalid HOROSA_EMAIL_CLOUDFLARE_ACCOUNT_ID");
  if (!token || !BEARER_TOKEN.test(token)) throw new Error("Invalid HOROSA_EMAIL_CLOUDFLARE_TOKEN");
  return { provider, sender, accountId, token, secret };
}

function includesRecipient(group: unknown, normalizedRecipient: string): boolean {
  return Array.isArray(group) && group.some(value => typeof value === "string" && value.toLowerCase() === normalizedRecipient);
}

function cloudflareAccepted(payload: unknown, to: string): boolean {
  const envelope = payload as { success?: unknown; result?: DeliveryResult | null } | null;
  const recipient = to.toLowerCase();
  const result = envelope?.result;
  return envelope?.success === true &&
    (includesRecipient(result?.delivered, recipient) || includesRecipient(result?.queued, recipient)) &&
    !includesRecipient(result?.permanent_bounces, recipient) && !includesRecipient(result?.suppressed_recipients, recipient);
}

function resendAccepted(payload: unknown): boolean {
  const id = (payload as { id?: unknown } | null)?.id;
  return typeof id === "string" && id.length > 0 && !/[\s\p{Cc}]/u.test(id);
}

export function createEmailCodeSender(config: EmailDeliveryConfig, fetchImpl: typeof fetch = fetch): EmailCodeSender {
  const { sender, token } = config;
  const cloudflare = config.provider === "cloudflare";
  if (cloudflare && !ACCOUNT_ID.test(config.accountId)) throw new Error("Invalid HOROSA_EMAIL_CLOUDFLARE_ACCOUNT_ID");
  const endpoint = cloudflare
    ? `https://api.cloudflare.com/client/v4/accounts/${config.accountId}/email/sending/send`
    : "https://api.resend.com/emails";

  return async ({ to, purpose, code }) => {
    if (!isSingleMailbox(to) || !/^[0-9]{6}$/.test(code) || !Object.hasOwn(SUBJECTS, purpose)) {
      throw new Error("Invalid email code message");
    }
    const consoleCode = purpose.startsWith("console-");
    try {
      const response = await fetchImpl(endpoint, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        body: JSON.stringify({
          from: sender,
          to: cloudflare ? to : [to],
          subject: SUBJECTS[purpose],
          text: `你的${consoleCode ? "玄语管理台" : "玄语"}验证码是 ${code}，10 分钟内有效。\n\n请在${consoleCode ? "玄语管理台" : "玄语页面"}输入验证码，并妥善保管。如果没有发起此操作，可忽略本邮件。`,
        }),
      });
      const payload = await readProviderJson(response);
      const accepted = cloudflare ? cloudflareAccepted(payload, to) : resendAccepted(payload);
      if (accepted) return;
    } catch {
      // Provider and network errors can contain request data.
    }
    throw new Error(cloudflare ? "Cloudflare Email Sending failed" : "Resend email delivery failed");
  };
}
