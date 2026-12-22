import { ApiError, apiV2 } from '../api';
import type { ThinkingLevel } from '../aiModelService';
import { parseReasoningEfforts } from './telemetry/upstreamModelMeta';

export type PaymentProviderId = 'alipay' | 'wechat' | 'opcpay';

export interface GuestTrialMode {
  enabled: boolean;
  dailyLimit: number;
  requireTurnstile: boolean;
}

export interface PublicCloudModelSummary {
  id: string;
  displayName: string;
  isDefault: boolean;
  available: boolean;
  supportsChat: boolean;
  supportsReasoning?: boolean;
  supportsOff?: boolean;
  reasoningEfforts?: ThinkingLevel[];
  contextLength?: number;
  capabilitySource?: string;
}

export interface AiAdmissionMode {
  mode: 'legacy' | 'commerce';
  paused: boolean;
  unlimited?: boolean;
  paymentProvider?: PaymentProviderId;
  devSandboxPay?: boolean;
  guestTrial?: GuestTrialMode;
  defaultModel?: string;
  publicModels?: PublicCloudModelSummary[];
}

function parsePublicModels(raw: unknown): PublicCloudModelSummary[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: PublicCloudModelSummary[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const item = entry as Record<string, unknown>;
    const id = typeof item.id === 'string' ? item.id.trim() : '';
    if (!id || id.length > 160 || seen.has(id)) continue;
    seen.add(id);
    const displayName =
      typeof item.displayName === 'string' && item.displayName.trim()
        ? item.displayName.trim()
        : id;
    const reasoningEfforts = parseReasoningEfforts(item.reasoningEfforts);
    const contextLength =
      typeof item.contextLength === 'number' && Number.isFinite(item.contextLength) && item.contextLength > 0
        ? Math.round(item.contextLength)
        : undefined;
    out.push({
      id,
      displayName,
      isDefault: item.isDefault === true,
      available: item.available !== false,
      supportsChat: item.supportsChat !== false,
      ...(typeof item.supportsReasoning === 'boolean' ? { supportsReasoning: item.supportsReasoning } : {}),
      ...(typeof item.supportsOff === 'boolean' ? { supportsOff: item.supportsOff } : {}),
      ...(reasoningEfforts ? { reasoningEfforts } : {}),
      ...(contextLength ? { contextLength } : {}),
      ...(typeof item.capabilitySource === 'string' && item.capabilitySource.trim()
        ? { capabilitySource: item.capabilitySource.trim() }
        : {}),
    });
  }
  return out.length ? out : undefined;
}

const ADMISSION_MEM_TTL_MS = 30_000;
let memAdmissionCache: { value: AiAdmissionMode; expiresAt: number } | null = null;
let inflightAdmission: Promise<AiAdmissionMode> | null = null;

function isTestMode(): boolean {
  try {
    return (import.meta as { env?: { MODE?: string } }).env?.MODE === 'test';
  } catch {
    return false;
  }
}

export function clearAdmissionMemoryCache(): void {
  memAdmissionCache = null;
  inflightAdmission = null;
}

function isTransientAdmissionError(error: unknown): boolean {
  if (error instanceof DOMException && error.name === 'AbortError') return false;
  if (error instanceof ApiError) {
    return error.status === 408 || error.status === 429 || error.status === 502 || error.status === 503 || error.status === 504;
  }
  return error instanceof TypeError || (error instanceof Error && /network|fetch|timeout|连接|超时/i.test(error.message));
}

function sleepWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(new DOMException('请求已取消', 'AbortError'));
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('请求已取消', 'AbortError'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function fetchAdmissionPayload(signal?: AbortSignal): Promise<unknown> {
  try {
    return await apiV2<unknown>('/ai/mode', 'GET', undefined, signal);
  } catch (error) {
    if (isTestMode() || !isTransientAdmissionError(error)) throw error;
    await sleepWithSignal(300, signal);
    return await apiV2<unknown>('/ai/mode', 'GET', undefined, signal);
  }
}

/** Only an explicit, well-formed server response can enable an AI admission path. */
export async function readAiAdmissionMode(signal?: AbortSignal): Promise<AiAdmissionMode> {
  const canCoalesce = !signal && !isTestMode();
  if (canCoalesce && inflightAdmission) {
    return inflightAdmission;
  }
  const run = (async () => {
    const value = await fetchAdmissionPayload(signal);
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
    const defaultModel =
      typeof candidate.defaultModel === 'string' && candidate.defaultModel.trim()
        ? candidate.defaultModel.trim()
        : undefined;
    const publicModels = parsePublicModels(candidate.publicModels);
    const parsed: AiAdmissionMode = {
      mode: candidate.mode,
      paused: candidate.paused,
      ...(candidate.unlimited === true ? { unlimited: true } : {}),
      ...(paymentProvider ? { paymentProvider } : {}),
      ...(candidate.devSandboxPay === true ? { devSandboxPay: true } : {}),
      ...(guestTrial ? { guestTrial } : {}),
      ...(defaultModel ? { defaultModel } : {}),
      ...(publicModels ? { publicModels } : {}),
    };
    if (!isTestMode()) {
      memAdmissionCache = { value: parsed, expiresAt: Date.now() + ADMISSION_MEM_TTL_MS };
    }
    return parsed;
  })();

  if (canCoalesce) {
    inflightAdmission = run.finally(() => {
      if (inflightAdmission === run) inflightAdmission = null;
    });
    return inflightAdmission;
  }
  return run;
}

export async function requireServerAiAdmission(
  signal?: AbortSignal,
  options: { allowCommerce?: boolean; allowGuestTrial?: boolean } = {},
): Promise<AiAdmissionMode> {
  const value =
    !isTestMode() && memAdmissionCache && Date.now() < memAdmissionCache.expiresAt
      ? memAdmissionCache.value
      : await readAiAdmissionMode(signal);
  if (signal?.aborted) throw new DOMException('请求已取消', 'AbortError');
  if (value.paused) throw new Error('平台 AI 当前暂停，请稍后重试');
  if (
    value.mode === 'commerce' &&
    !value.unlimited &&
    !options.allowCommerce &&
    !(options.allowGuestTrial && value.guestTrial?.enabled)
  ) {
    throw new Error('请先登录后使用平台订阅模型服务');
  }
  return value;
}

export async function requireLegacyAiAdmission(signal?: AbortSignal): Promise<void> {
  await requireServerAiAdmission(signal, { allowCommerce: false });
}
