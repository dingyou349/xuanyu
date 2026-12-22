import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  endpointNeedsV1Hint,
  normalizeProviderFormBase,
  pickRecommendedChatModel,
  stripEndpointActionSuffix,
} from "../../../../shared/ai/provider-setup";
import {
  customProviderConnectionKey,
  fetchCustomProviderQuota,
  listUpstreamModelsWithMeta,
  streamChatCompletion,
  testCustomApiConnection,
  type CustomApiConfig,
  type CustomApiProfile,
} from "../../aiModelService";
import {
  getProviderQuotaSnapshot,
  getProviderUpstreamModelMeta,
  type ProviderQuotaSnapshot,
  type UpstreamModelMetadata,
} from "../providerTelemetry";
import type { Directory, DraftProviderTelemetry, Probe, ProtocolChoice } from "./presets";

export function useProviderEditorActions({
  profile,
  savedConfig,
  draftTelemetry,
  canonical,
  currentProtocol,
  suggestedModels,
  verifyActionRef,
  onVerifyingChange,
  onVerifiedChange,
  onQuickSaveProfile,
  onChange,
}: {
  profile: CustomApiProfile;
  savedConfig?: CustomApiConfig;
  draftTelemetry: Map<string, DraftProviderTelemetry>;
  canonical: string | null;
  currentProtocol: ProtocolChoice;
  suggestedModels: readonly string[];
  verifyActionRef: React.MutableRefObject<(() => Promise<void>) | null>;
  onVerifyingChange: (busy: boolean) => void;
  onVerifiedChange: (ok: boolean) => void;
  onQuickSaveProfile: (updated: CustomApiProfile) => void;
  onChange: (profile: CustomApiProfile) => void;
}) {
  const { config, models } = profile;
  const connectionKey = customProviderConnectionKey(config);
  const savedConnection = savedConfig && customProviderConnectionKey(savedConfig) === connectionKey;
  const cachedDraft = draftTelemetry.get(profile.id);
  const matchingDraft = cachedDraft?.connection === connectionKey ? cachedDraft : undefined;
  const latestProfile = useRef(profile);
  useLayoutEffect(() => {
    latestProfile.current = profile;
  }, [profile]);

  const [connectionProbe, setConnectionProbe] = useState<Probe | null>(null);
  const [quotaState, setQuotaState] = useState<{ loading: true } | ProviderQuotaSnapshot | null>(
    () => matchingDraft?.quota ?? (savedConnection ? getProviderQuotaSnapshot(profile.id) : null),
  );
  const directoryMeta: Record<string, UpstreamModelMetadata> = matchingDraft?.catalog
    ? Object.fromEntries(matchingDraft.catalog.models.map((entry) => [entry.id, entry]))
    : savedConnection
      ? (getProviderUpstreamModelMeta(profile.id)?.models ?? {})
      : {};
  const [directory, setDirectory] = useState<Directory | null>(() =>
    matchingDraft?.catalog ? { models: matchingDraft.catalog.models.map((entry) => entry.id) } : null,
  );
  const [modelQuery, setModelQuery] = useState("");
  const [modelFamily, setModelFamily] = useState<string>("");
  const [modelPage, setModelPage] = useState(0);
  const [probes, setProbes] = useState(() => new Map<string, Probe>());

  const catalogRequest = useRef<AbortController | null>(null);
  const catalogRevision = useRef(0);
  const connProbeRequest = useRef<AbortController | null>(null);
  const quotaRequest = useRef<AbortController | null>(null);
  const probeRequests = useRef(new Map<string, AbortController>());
  const skipResetForEndpoint = useRef<string | null>(null);

  useLayoutEffect(() => {
    setQuotaState(matchingDraft?.quota ?? (savedConnection ? getProviderQuotaSnapshot(profile.id) : null));
    if (skipResetForEndpoint.current && skipResetForEndpoint.current === config.endpoint) {
      skipResetForEndpoint.current = null;
      void checkQuota(true);
      return;
    }
    setDirectory(matchingDraft?.catalog ? { models: matchingDraft.catalog.models.map((entry) => entry.id) } : null);
    setConnectionProbe(null);
    onVerifiedChange(false);
    setModelQuery("");
    setModelFamily("");
    setModelPage(0);
  }, [connectionKey]);

  useLayoutEffect(
    () => () => {
      catalogRequest.current?.abort();
      connProbeRequest.current?.abort();
      quotaRequest.current?.abort();
    },
    [connectionKey],
  );

  useEffect(() => {
    onVerifyingChange(Boolean(connectionProbe && "loading" in connectionProbe));
    if (connectionProbe && "ok" in connectionProbe) {
      onVerifiedChange(connectionProbe.ok);
    }
    return () => {
      onVerifyingChange(false);
    };
  }, [connectionProbe]);

  const { model: _defaultModel, ...connection } = config;
  const probeConnection = JSON.stringify(connection);
  useEffect(() => {
    const requests = probeRequests.current;
    setProbes(new Map());
    return () => {
      requests.forEach((request) => request.abort());
      requests.clear();
    };
  }, [probeConnection]);

  function storeDraftTelemetry(
    targetConfig: CustomApiConfig,
    update: Partial<Omit<DraftProviderTelemetry, "connection">>,
  ) {
    const key = customProviderConnectionKey(targetConfig);
    const previous = draftTelemetry.get(profile.id);
    draftTelemetry.set(profile.id, { ...(previous?.connection === key ? previous : undefined), ...update, connection: key });
  }

  async function checkQuota(silent = false, targetConfig = config) {
    const targetEndpoint = normalizeProviderFormBase(stripEndpointActionSuffix(targetConfig.endpoint));
    if (!targetEndpoint) return;
    quotaRequest.current?.abort();
    const controller = new AbortController();
    quotaRequest.current = controller;
    if (!silent) setQuotaState({ loading: true });
    try {
      const snapshot = await fetchCustomProviderQuota(
        { ...targetConfig, endpoint: targetEndpoint },
        {
          providerId:
            savedConfig && customProviderConnectionKey(savedConfig) === customProviderConnectionKey(targetConfig)
              ? profile.id
              : undefined,
          signal: controller.signal,
        },
      );
      if (controller.signal.aborted) return;
      storeDraftTelemetry(targetConfig, { quota: snapshot });
      setQuotaState(snapshot);
    } catch {
      if (!controller.signal.aborted && !silent) {
        setQuotaState({
          status: "error",
          fetchedAt: Date.now(),
          headline: "配额查询失败",
          detail: "请检查网络或密钥后重试。",
        });
      }
    }
  }

  async function fetchModels() {
    if (!canonical) return;
    catalogRequest.current?.abort();
    const controller = new AbortController();
    catalogRequest.current = controller;
    const revision = ++catalogRevision.current;
    setDirectory({ loading: true });
    setModelFamily("");
    setModelPage(0);
    try {
      const entries = await listUpstreamModelsWithMeta({ ...config, endpoint: canonical }, { signal: controller.signal });
      if (!controller.signal.aborted && revision === catalogRevision.current) {
        storeDraftTelemetry(config, { catalog: { models: entries, fetchedAt: Date.now() } });
        setDirectory({ models: entries.map((entry) => entry.id) });
      }
    } catch (cause) {
      if (!controller.signal.aborted) {
        setDirectory({ error: cause instanceof Error ? cause.message : "无法获取上游模型" });
      }
    }
  }

  async function testConnection(options: { autoSaveOnSuccess?: boolean } = {}) {
    if (!canonical) return;
    connProbeRequest.current?.abort();
    catalogRequest.current?.abort();
    if (directory && "loading" in directory) setDirectory(null);
    const controller = new AbortController();
    connProbeRequest.current = controller;
    const revision = ++catalogRevision.current;
    const start = performance.now();
    setConnectionProbe({ loading: true });

    const finalizeFetched = (entries: UpstreamModelMetadata[], resolvedEndpoint: string, autoAddedV1: boolean) => {
      const ms = Math.round(performance.now() - start);
      const fetchedIds = entries.map((entry) => entry.id);
      if (revision === catalogRevision.current || autoAddedV1) setDirectory({ models: fetchedIds });
      const current = latestProfile.current;
      let picked: string | null = null;
      if (current.models.length === 0 && fetchedIds.length > 0) {
        picked = pickRecommendedChatModel(fetchedIds, suggestedModels);
      }
      const nextProfile: CustomApiProfile =
        autoAddedV1 || picked
          ? {
              ...current,
              models: picked ? [picked] : current.models,
              config: {
                ...current.config,
                endpoint: resolvedEndpoint,
                model: current.config.model || picked || "",
              },
            }
          : current;
      if (revision === catalogRevision.current || autoAddedV1) {
        storeDraftTelemetry(nextProfile.config, { catalog: { models: entries, fetchedAt: Date.now() } });
      }
      if (autoAddedV1 || picked) {
        if (autoAddedV1) skipResetForEndpoint.current = resolvedEndpoint;
        onChange(nextProfile);
      }
      const prefix = autoAddedV1 ? "已自动补全 /v1 并连接成功" : "连接成功";
      const suffix = picked
        ? `发现 ${fetchedIds.length} 个可用模型，已自动选用 ${picked}，可直接「保存并使用」`
        : `发现 ${fetchedIds.length} 个可用模型，可在下方勾选`;
      setConnectionProbe({ ok: true, message: `${prefix} · ${ms} ms（${suffix}）` });
      if (options.autoSaveOnSuccess && nextProfile.config.model) {
        onQuickSaveProfile(nextProfile);
      } else if (!autoAddedV1) {
        void checkQuota(true, nextProfile.config);
      }
    };

    try {
      const entries = await listUpstreamModelsWithMeta({ ...config, endpoint: canonical }, { signal: controller.signal });
      if (controller.signal.aborted) return;
      finalizeFetched(entries, canonical, false);
    } catch (listErr) {
      if (controller.signal.aborted) return;
      const listMsg = listErr instanceof Error ? listErr.message : "";
      if (endpointNeedsV1Hint(canonical, currentProtocol) && /(404|405|不支持模型列表|缺少 \/v1)/.test(listMsg)) {
        const withV1 = `${canonical}/v1`;
        try {
          const entriesV1 = await listUpstreamModelsWithMeta({ ...config, endpoint: withV1 }, { signal: controller.signal });
          if (controller.signal.aborted) return;
          finalizeFetched(entriesV1, withV1, true);
          return;
        } catch {
          if (controller.signal.aborted) return;
        }
      }
      if (config.model && /(404|405|不支持模型列表|未返回有效|格式异常)/.test(listMsg)) {
        const res = await testCustomApiConnection({ ...config, endpoint: canonical });
        if (controller.signal.aborted) return;
        if (latestProfile.current.config.model !== config.model) {
          setConnectionProbe(null);
          return;
        }
        setConnectionProbe({ ok: res.ok, message: res.message });
        if (res.ok) {
          if (options.autoSaveOnSuccess) onQuickSaveProfile(latestProfile.current);
          else void checkQuota(true);
        }
        return;
      }
      setConnectionProbe({
        ok: false,
        message: listMsg || "连接失败，请检查服务地址与密钥，或改用桌面客户端避免浏览器访问限制",
      });
    }
  }

  verifyActionRef.current = () => testConnection({ autoSaveOnSuccess: true });

  function updateProbe(model: string, result: Probe) {
    setProbes((current) => new Map(current).set(model, result));
  }

  async function testStream(model: string) {
    const pending = probeRequests.current.get(model);
    if (pending) {
      pending.abort();
      probeRequests.current.delete(model);
      updateProbe(model, { message: "已停止测试", ok: false });
      return;
    }
    if (!canonical) return;
    const controller = new AbortController();
    probeRequests.current.set(model, controller);
    const start = performance.now();
    updateProbe(model, { loading: true });
    try {
      const response = await streamChatCompletion({
        mode: "custom",
        providerId: null,
        signal: controller.signal,
        customConfig: {
          ...config,
          model,
          endpoint: canonical,
          maxTokens: config.maxTokens > 0 ? Math.min(config.maxTokens, 256) : 256,
          requestTimeoutMs: Math.min(config.requestTimeoutMs ?? 15000, 15000),
          streamStallMs: 15000,
          streamMaxMs: 15000,
        },
        messages: [{ role: "user", content: "Reply with OK." }],
        onChunk: () => {},
      });
      if (controller.signal.aborted) return;
      if (!response.trim()) throw new Error("上游未返回文本");
      updateProbe(model, { ok: true, message: `流式测试通过 · ${Math.round(performance.now() - start)} ms` });
    } catch (cause) {
      if (!controller.signal.aborted) {
        updateProbe(model, { ok: false, message: cause instanceof Error ? cause.message : "流式测试失败" });
      }
    } finally {
      if (probeRequests.current.get(model) === controller) probeRequests.current.delete(model);
    }
  }

  function removeModel(model: string) {
    probeRequests.current.get(model)?.abort();
    probeRequests.current.delete(model);
    setProbes((current) => {
      const remaining = new Map(current);
      remaining.delete(model);
      return remaining;
    });
    const next = models.filter((item) => item !== model);
    onChange({
      ...profile,
      models: next,
      config: { ...config, model: config.model === model ? (next[0] ?? "") : config.model },
    });
  }

  return {
    connectionProbe,
    quotaState,
    directory,
    directoryMeta,
    modelQuery,
    setModelQuery,
    modelFamily,
    setModelFamily,
    modelPage,
    setModelPage,
    probes,
    checkQuota,
    fetchModels,
    testConnection,
    testStream,
    removeModel,
  };
}
