import { useCallback, useEffect, useRef, useState } from "react";
import { formatCredits, formatMultiplier } from "../../../../shared/ai/subscription-presets.mjs";
import {
  listUpstreamModelsWithMeta,
  isCurrentCustomProviderConnection,
  testCustomApiConnection,
  type AiMode,
  type CustomApiConfig,
} from "../../aiModelService";
import { enrichModelsFromServerCapabilities, saveProviderUpstreamModelMeta } from "../providerTelemetry";
import type { Session } from "../../types";
import type { AiAdmissionMode } from "../admissionMode";
import type { AiActiveQuotaSummary } from "./useAiServerCatalog";

export type AiConnectivityStatus =
  | "idle"
  | "checking"
  | "connected"
  | "unverified"
  | "disconnected"
  | "unconfigured"
  | "signed-out"
  | "quota-exhausted";

export interface AiConnectivityState {
  status: AiConnectivityStatus;
  headline: string;
  detail: string;
  latencyMs?: number;
  verifiedBy?: "models" | "ping" | "catalog";
  pinging: boolean;
}

interface CustomProbeCacheEntry {
  status: "connected" | "unverified" | "disconnected";
  detail: string;
  latencyMs: number;
  verifiedBy: "models" | "ping";
  expiresAt: number;
}

const CUSTOM_PROBE_CACHE_MS = 60_000;
const customProbeCache = new Map<string, CustomProbeCacheEntry>();

export function __clearAiConnectivityCacheForTests(): void {
  customProbeCache.clear();
}

function customProbeKey(cfg: CustomApiConfig, model: string): string {
  // Never store raw API key in cache key; use simple length + prefix fingerprint.
  const keyTag = cfg.apiKey ? `${cfg.apiKey.length}:${cfg.apiKey.slice(0, 4)}:${cfg.apiKey.slice(-2)}` : "nokey";
  return `${cfg.providerPreset}|${cfg.endpoint.trim().replace(/\/+$/, "")}|${model.trim()}|${keyTag}`;
}

function isModelsUnsupportedError(message: string): boolean {
  return /\b(?:404|405|501)\b|not found|method not allowed|不支持.*模型列表/i.test(message);
}

export interface UseAiConnectivityCheckArgs {
  aiMode: AiMode;
  aiEngaged: boolean;
  session?: Session | null;
  customConfig: CustomApiConfig;
  customModel: string;
  customProviderId?: string;
  customUnavailable: boolean;
  customUnavailableReason: string;
  serverAdmission: { state: "loading" | "ready" | "error"; value?: AiAdmissionMode };
  serverCatalogState: "loading" | "ready" | "error" | "signed-out";
  serverModelUnavailable: boolean;
  serverModelUnavailableReason: string;
  activeServerModel: string;
  quotaSummary: AiActiveQuotaSummary | null;
  quotaExhausted: boolean;
  onRefreshServerCatalog: () => void;
}

/**
 * Unified AI connectivity diagnostics hook:
 * - Zero network requests while anonymous public web has not engaged with the AI panel.
 * - Custom mode: zero-token GET /models probe with 60s cache + explicit 1-click Ping verification.
 * - Server mode: inspects sign-in state, admission/catalog reachability, and remaining daily points.
 */
export function useAiConnectivityCheck(args: UseAiConnectivityCheckArgs): AiConnectivityState & {
  recheck: () => void;
  runDeepPing: () => Promise<void>;
} {
  const {
    aiMode,
    aiEngaged,
    session,
    customConfig,
    customModel,
    customProviderId,
    customUnavailable,
    customUnavailableReason,
    serverAdmission,
    serverCatalogState,
    serverModelUnavailable,
    serverModelUnavailableReason,
    activeServerModel,
    quotaSummary,
    quotaExhausted,
    onRefreshServerCatalog,
  } = args;

  const [probeTick, setProbeTick] = useState(0);
  const [customResult, setCustomResult] = useState<{
    key: string;
    status: "checking" | "connected" | "unverified" | "disconnected";
    detail: string;
    latencyMs?: number;
    verifiedBy?: "models" | "ping";
  } | null>(null);
  const [pinging, setPinging] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const probeKey = customProbeKey(customConfig, customModel);

  useEffect(() => {
    if (aiMode !== "custom" || !aiEngaged || customUnavailable || !customConfig.endpoint.trim()) {
      return;
    }
    const cached = customProbeCache.get(probeKey);
    if (cached && cached.expiresAt > Date.now()) {
      setCustomResult({
        key: probeKey,
        status: cached.status,
        detail: cached.detail,
        latencyMs: cached.latencyMs,
        verifiedBy: cached.verifiedBy,
      });
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    let active = true;
    const startedAt = Date.now();
    setCustomResult({ key: probeKey, status: "checking", detail: "正在检查模型连接…" });

    const timeout = setTimeout(() => controller.abort(), 5_000);
    void listUpstreamModelsWithMeta({ ...customConfig, requestTimeoutMs: 5_000 }, { signal: controller.signal })
      .then((entries) => {
        if (!active || controller.signal.aborted) return;
        if (customProviderId && entries.length > 0 && isCurrentCustomProviderConnection(customProviderId, customConfig)) {
          saveProviderUpstreamModelMeta(customProviderId, entries);
          void enrichModelsFromServerCapabilities(entries, { endpoint: customConfig.endpoint });
        }
        const latencyMs = Math.max(1, Date.now() - startedAt);
        const detail = customModel
          ? `模型服务已连通（${latencyMs} ms），模型 ${customModel} 就绪`
          : `模型服务已连通（${latencyMs} ms），共发现 ${entries.length} 个模型`;
        const entry: CustomProbeCacheEntry = {
          status: "connected",
          detail,
          latencyMs,
          verifiedBy: "models",
          expiresAt: Date.now() + CUSTOM_PROBE_CACHE_MS,
        };
        customProbeCache.set(probeKey, entry);
        setCustomResult({ key: probeKey, ...entry });
      })
      .catch((error: unknown) => {
        if (!active) return;
        const latencyMs = Math.max(1, Date.now() - startedAt);
        const rawMsg = error instanceof Error ? error.message : String(error || "");
        if (error instanceof Error && error.name === "AbortError") {
          const entry: CustomProbeCacheEntry = {
            status: "disconnected",
            detail: "连接超时，请检查网络设置",
            latencyMs,
            verifiedBy: "models",
            expiresAt: Date.now() + 15_000,
          };
          customProbeCache.set(probeKey, entry);
          setCustomResult({ key: probeKey, ...entry });
          return;
        }
        if (isModelsUnsupportedError(rawMsg)) {
          const entry: CustomProbeCacheEntry = {
            status: "unverified",
            detail: "无法读取模型列表，可点「测试连接」验证对话",
            latencyMs,
            verifiedBy: "models",
            expiresAt: Date.now() + CUSTOM_PROBE_CACHE_MS,
          };
          customProbeCache.set(probeKey, entry);
          setCustomResult({ key: probeKey, ...entry });
          return;
        }
        const entry: CustomProbeCacheEntry = {
          status: "disconnected",
          detail: rawMsg || "连接失败，请核对地址与密钥；如使用本地服务，建议改用桌面客户端或在服务中开启网页访问权限",
          latencyMs,
          verifiedBy: "models",
          expiresAt: Date.now() + 15_000,
        };
        customProbeCache.set(probeKey, entry);
        setCustomResult({ key: probeKey, ...entry });
      })
      .finally(() => {
        clearTimeout(timeout);
      });

    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [aiMode, aiEngaged, customUnavailable, customConfig, customModel, customProviderId, probeKey, probeTick]);

  const recheck = useCallback(() => {
    if (aiMode === "custom") {
      customProbeCache.delete(probeKey);
      setProbeTick((tick) => tick + 1);
    } else if (aiMode === "server") {
      onRefreshServerCatalog();
    }
  }, [aiMode, probeKey, onRefreshServerCatalog]);

  const runDeepPing = useCallback(async () => {
    if (aiMode !== "custom" || !customConfig.endpoint.trim()) return;
    setPinging(true);
    try {
      const res = await testCustomApiConnection({ ...customConfig, model: customModel || customConfig.model });
      const entry: CustomProbeCacheEntry = {
        status: res.ok ? "connected" : "disconnected",
        detail: res.message,
        latencyMs: res.latencyMs,
        verifiedBy: "ping",
        expiresAt: Date.now() + (res.ok ? CUSTOM_PROBE_CACHE_MS : 15_000),
      };
      customProbeCache.set(probeKey, entry);
      setCustomResult({ key: probeKey, ...entry });
    } finally {
      setPinging(false);
    }
  }, [aiMode, customConfig, customModel, probeKey]);

  if (aiMode === "custom") {
    if (customUnavailable || !customConfig.endpoint.trim()) {
      return {
        status: "unconfigured",
        headline: "未配置模型",
        detail: customUnavailableReason || "添加个人密钥，或登录使用云端模型。",
        pinging,
        recheck,
        runDeepPing,
      };
    }
    if (!aiEngaged) {
      return {
        status: "idle",
        headline: "待检测",
        detail: "输入问题时自动检测连接。",
        pinging,
        recheck,
        runDeepPing,
      };
    }
    const current = customResult && customResult.key === probeKey ? customResult : null;
    if (!current || current.status === "checking") {
      return {
        status: "checking",
        headline: "连接中…",
        detail: current?.detail || "正在检查连接…",
        pinging,
        recheck,
        runDeepPing,
      };
    }
    if (current.status === "connected") {
      return {
        status: "connected",
        headline: "已连接",
        detail: current.detail,
        latencyMs: current.latencyMs,
        verifiedBy: current.verifiedBy,
        pinging,
        recheck,
        runDeepPing,
      };
    }
    if (current.status === "unverified") {
      return {
        status: "unverified",
        headline: "待测试",
        detail: current.detail,
        latencyMs: current.latencyMs,
        verifiedBy: current.verifiedBy,
        pinging,
        recheck,
        runDeepPing,
      };
    }
    return {
      status: "disconnected",
      headline: "连接失败",
      detail: current.detail,
      latencyMs: current.latencyMs,
      verifiedBy: current.verifiedBy,
      pinging,
      recheck,
      runDeepPing,
    };
  }

  // aiMode === "server" (or legacy "platform" migrated to server)
  if (!session) {
    return {
      status: "signed-out",
      headline: "未登录，玄语云端模型暂不可用",
      detail: "登录后每日免费享 10 点云端模型额度（全模型开放），或添加个人自定义模型直接对话。",
      pinging: false,
      recheck,
      runDeepPing,
    };
  }
  if (!aiEngaged) {
    return {
      status: "idle",
      headline: "等待检查云端模型状态",
      detail: "点击输入框即可检查云端模型连通性与本月剩余积分。",
      pinging: false,
      recheck,
      runDeepPing,
    };
  }
  if (serverAdmission.state === "loading" || serverCatalogState === "loading") {
    return {
      status: "checking",
      headline: "正在检测云端模型连通性…",
      detail: "正在核对玄语云端目录与本月可用积分。",
      pinging: false,
      recheck,
      runDeepPing,
    };
  }
  if (quotaExhausted && quotaSummary) {
    const costLabel =
      quotaSummary.modelUnitsRequired === 0
        ? "限免 (0x)"
        : `${formatMultiplier(quotaSummary.modelUnitsRequired)} 积分/次`;
    return {
      status: "quota-exhausted",
      headline: "本月云端积分不足",
      detail: `当前模型每次需 ${costLabel}；本月免费剩余 ${formatCredits(quotaSummary.freeRemaining)}/${formatCredits(quotaSummary.freeDailyLimit)} 积分，套餐剩余 ${formatCredits(quotaSummary.benefitRemaining)} 积分。`,
      verifiedBy: "catalog",
      pinging: false,
      recheck,
      runDeepPing,
    };
  }
  if (serverModelUnavailable || serverAdmission.state === "error" || serverCatalogState === "error") {
    return {
      status: "disconnected",
      headline: "玄语云端模型暂未连通",
      detail: serverModelUnavailableReason || "无法连接云端模型服务，请重新检测或切换自定义模型。",
      verifiedBy: "catalog",
      pinging: false,
      recheck,
      runDeepPing,
    };
  }
  const costLabel =
    quotaSummary?.modelUnitsRequired === 0
      ? "限免 (0x)"
      : quotaSummary
        ? `${formatMultiplier(quotaSummary.modelUnitsRequired)} 积分/次`
        : "";
  const quotaDetail = quotaSummary?.unlimited
    ? `当前 ${activeServerModel} · 不限次数，已全面开放`
    : quotaSummary
      ? `当前 ${activeServerModel}（${costLabel}）· 本月免费剩余 ${formatCredits(quotaSummary.freeRemaining)}/${formatCredits(quotaSummary.freeDailyLimit)} 积分${quotaSummary.benefitRemaining > 0 ? ` + 套餐剩余 ${formatCredits(quotaSummary.benefitRemaining)} 积分` : ""}`
      : `玄语云端模型 ${activeServerModel} 已连通`;
  return {
    status: "connected",
    headline: "玄语云端模型已连通",
    detail: quotaDetail,
    verifiedBy: "catalog",
    pinging: false,
    recheck,
    runDeepPing,
  };
}
