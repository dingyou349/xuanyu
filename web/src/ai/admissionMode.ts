import { apiV2 } from '../api';

export type PaymentProviderId = 'alipay' | 'wechat' | 'opcpay';

export interface GuestTrialMode {
  enabled: boolean;
  dailyLimit: number;
  requireTurnstile: boolean;
}

export interface AiAdmissionMode {
  mode: 'legacy' | 'commerce';
  paused: boolean;
  paymentProvider?: PaymentProviderId;
  devSandboxPay?: boolean;
  guestTrial?: GuestTrialMode;
}

/** Only an explicit, well-formed server response can enable an AI admission path. */
export async function readAiAdmissionMode(signal?: AbortSignal): Promise<AiAdmissionMode> {
  const value = await apiV2<unknown>('/ai/mode', 'GET', undefined, signal);
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('AI 服务状态无效，请稍后重试');
  const candidate = value as Record<string, unknown>;
  if ((candidate.mode !== 'legacy' && candidate.mode !== 'commerce') || typeof candidate.paused !== 'boolean') {
    throw new Error('AI 服务状态无效，请稍后重试');
  }
  let guestTrial: GuestTrialMode | undefined;
  const rawTrial = candidate.guestTrial;
  if (rawTrial && typeof rawTrial === 'object' && !Array.isArray(rawTrial)) {
    const t = rawTrial as Record<string, unknown>;
    if (
      typeof t.enabled === 'boolean' &&
      typeof t.dailyLimit === 'number' &&
      Number.isSafeInteger(t.dailyLimit) &&
      t.dailyLimit >= 1 &&
      typeof t.requireTurnstile === 'boolean'
    ) {
      guestTrial = {
        enabled: t.enabled,
        dailyLimit: t.dailyLimit,
        requireTurnstile: t.requireTurnstile,
      };
    }
  }
  const paymentProvider =
    candidate.paymentProvider === 'opcpay' || candidate.paymentProvider === 'alipay'
      ? candidate.paymentProvider
      : undefined;
  return {
    mode: candidate.mode,
    paused: candidate.paused,
    ...(paymentProvider ? { paymentProvider } : {}),
    ...(candidate.devSandboxPay === true ? { devSandboxPay: true } : {}),
    ...(guestTrial ? { guestTrial } : {}),
  };
}

export async function requireServerAiAdmission(
  signal?: AbortSignal,
  options: { allowCommerce?: boolean; allowGuestTrial?: boolean } = {},
): Promise<AiAdmissionMode> {
  const value = await readAiAdmissionMode(signal);
  if (signal?.aborted) throw new DOMException('请求已取消', 'AbortError');
  if (value.paused) throw new Error('平台 AI 当前暂停，请稍后重试');
  if (value.mode === 'commerce' && !options.allowCommerce && !(options.allowGuestTrial && value.guestTrial?.enabled)) {
    throw new Error('请先登录后使用平台订阅模型服务');
  }
  return value;
}

export async function requireLegacyAiAdmission(signal?: AbortSignal): Promise<void> {
  await requireServerAiAdmission(signal, { allowCommerce: false });
}
