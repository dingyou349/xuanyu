import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent } from "react";
import {
  ANTHROPIC_COMPATIBLE_TEMPLATES,
  normalizeProviderFormBase,
  parseSmartProviderSnippet,
  pickRecommendedChatModel,
  providerSearchMatches,
  stripEndpointActionSuffix,
  type GenericProtocolTemplate,
} from "../../../../shared/ai/provider-setup";
import {
  API_PRESETS,
  customProviderConnectionKey,
  detectLocalAiProviders,
  getDefaultCustomConfig,
  isCurrentCustomProviderConnection,
  type CustomApiProfile,
  type CustomApiProfiles,
  type CustomModelSelection,
} from "../../aiModelService";
import { createAiWorkspaceId } from "../aiWorkspaceStore";
import {
  countStoredCustomProviderSecrets,
  exportCustomProvidersBackup,
  isDurableProviderStoreAvailable,
  mergeImportedCustomProviders,
  parseCustomProvidersBackup,
  stripCustomProviderSecrets,
} from "../customProviderPersistence";
import { clearAiExternalToolSecrets } from "../aiExternalTools";
import {
  enrichModelsFromServerCapabilities,
  getProviderQuotaSnapshot,
  getProviderUpstreamModelMeta,
  saveProviderQuotaSnapshot,
  saveProviderUpstreamModelMeta,
} from "../providerTelemetry";
import { presets, type DraftProviderTelemetry, type ProviderPreset } from "./presets";

export function useCustomConfigModalState({
  initial,
  currentSelection,
  compact,
  onSave,
  onRecoverCorrupted,
}: {
  initial: CustomApiProfiles;
  currentSelection?: CustomModelSelection | null;
  compact: boolean;
  onSave: (profiles: CustomApiProfile[], selection?: CustomModelSelection) => void;
  onRecoverCorrupted?: () => Promise<boolean>;
}) {
  const [profiles, setProfiles] = useState(initial.profiles);
  const [pendingConfirm, setPendingConfirm] = useState<null | "remove" | "reset" | "wipeSecrets">(null);
  const draftTelemetry = useRef(new Map<string, DraftProviderTelemetry>()).current;
  const [editingId, setEditingId] = useState<string | undefined>(
    initial.selection?.providerId ?? initial.profiles[0]?.id,
  );
  const [showDetail, setShowDetail] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [localNotice, setLocalNotice] = useState("");
  const [invalid, setInvalid] = useState<{ providerId: string; field: "name" | "endpoint" } | null>(null);
  const [profileQuery, setProfileQuery] = useState("");
  const [manualModels, setManualModels] = useState(() => new Map<string, string>());
  const [backupOpen, setBackupOpen] = useState(false);
  const [backupImportText, setBackupImportText] = useState("");
  const [backupError, setBackupError] = useState("");
  const [quickPasteText, setQuickPasteText] = useState("");
  const [quickPasteError, setQuickPasteError] = useState("");
  const [scanningLocal, setScanningLocal] = useState(false);
  const [localScanHint, setLocalScanHint] = useState("");
  const [verifyingActive, setVerifyingActive] = useState(false);
  const [verifiedProfileId, setVerifiedProfileId] = useState<string | null>(null);
  const [recovering, setRecovering] = useState(false);
  const [overlay, setOverlay] = useState<HTMLDivElement | null>(null);

  const list = useRef<HTMLDivElement>(null);
  const listScroll = useRef(0);
  const detailBack = useRef<HTMLButtonElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const providerName = useRef<HTMLInputElement>(null);
  const endpointInput = useRef<HTMLInputElement>(null);
  const apiKeyInput = useRef<HTMLInputElement>(null);
  const selectedRow = useRef<HTMLButtonElement>(null);
  const verifyActionRef = useRef<(() => Promise<void>) | null>(null);
  const moveFocus = useRef<"detail" | "list" | "name" | "endpoint" | "apiKey" | null>(null);

  const active = profiles.find((profile) => profile.id === editingId);
  const showQuickStart = !active && profiles.length === 0;
  const showList = (!compact || !showDetail || !active) && !(compact && showQuickStart);
  const editor = !!active && (!compact || showDetail);
  const activeCanonical = active ? normalizeProviderFormBase(stripEndpointActionSuffix(active.config.endpoint)) : null;
  const canUse = !!(active && activeCanonical && active.config.model);
  const canVerifyAndUse = !!(
    active &&
    activeCanonical &&
    (active.config.model ||
      active.config.apiKey.trim() ||
      /^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?(?:\/|$)/.test(activeCanonical))
  );
  const isDirty = JSON.stringify(profiles) !== JSON.stringify(initial.profiles);
  const durableAvailable = isDurableProviderStoreAvailable();
  const storedSecretsCount = countStoredCustomProviderSecrets(profiles);

  useLayoutEffect(() => {
    const focus = moveFocus.current;
    if (!focus) return;
    moveFocus.current = null;
    if (focus === "list") {
      if (list.current?.parentElement) list.current.parentElement.scrollTop = listScroll.current;
      (selectedRow.current ?? addButton.current)?.focus({ preventScroll: true });
    } else if (focus === "name") providerName.current?.focus();
    else if (focus === "endpoint") endpointInput.current?.focus();
    else if (focus === "apiKey") apiKeyInput.current?.focus();
    else detailBack.current?.focus();
  });

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!compact || !overlay || !viewport) return;
    const position = () => {
      const resized = viewport.scale === 1 && viewport.height < window.innerHeight;
      overlay.style.setProperty("--ai-provider-viewport-height", resized ? `${viewport.height}px` : "100dvh");
      overlay.style.setProperty("--ai-provider-viewport-top", resized ? `${viewport.offsetTop}px` : "0px");
    };
    position();
    viewport.addEventListener("resize", position);
    viewport.addEventListener("scroll", position);
    return () => {
      viewport.removeEventListener("resize", position);
      viewport.removeEventListener("scroll", position);
      overlay.style.removeProperty("--ai-provider-viewport-height");
      overlay.style.removeProperty("--ai-provider-viewport-top");
    };
  }, [compact, overlay]);

  function editProvider(providerId: string) {
    if (compact && !showDetail) {
      listScroll.current = list.current?.parentElement?.scrollTop ?? 0;
      moveFocus.current = "detail";
    }
    setEditingId(providerId);
    setShowDetail(true);
  }

  function addProvider(preset?: ProviderPreset) {
    const suggested = preset?.suggestedModels ?? (preset ? (API_PRESETS[preset.protocol]?.suggestedModels ?? []) : []);
    const defaultModel = suggested[0] ?? "";
    const next: CustomApiProfile = {
      id: createAiWorkspaceId("api-profile"),
      name: preset ? preset.label : "新供应商",
      models: defaultModel ? [defaultModel] : [],
      config: {
        ...getDefaultCustomConfig(),
        providerPreset: preset ? preset.protocol : "custom",
        endpoint: preset ? preset.endpoint : "",
        model: defaultModel,
      },
    };
    setProfiles((current) => [...current, next]);
    setProfileQuery("");
    editProvider(next.id);
    moveFocus.current = preset ? (preset.requiresApiKey === false ? "detail" : "apiKey") : "name";
  }

  function addProtocolProvider(template: GenericProtocolTemplate) {
    const next: CustomApiProfile = {
      id: createAiWorkspaceId("api-profile"),
      name: template.label,
      models: [],
      config: {
        ...getDefaultCustomConfig(),
        providerPreset: template.protocol,
        endpoint: "",
        model: "",
        ...(template.protocol === "anthropic" ? { authStyle: "x-api-key" as const } : {}),
      },
    };
    setProfiles((current) => [...current, next]);
    setProfileQuery("");
    editProvider(next.id);
    moveFocus.current = "endpoint";
  }

  function addProviderFromQuickPaste() {
    setQuickPasteError("");
    const parsed = parseSmartProviderSnippet(quickPasteText);
    if (!parsed) {
      setQuickPasteError("未识别出服务地址或有效密钥，请粘贴包含 https:// 服务地址的 cURL / .env / 中转配置文本。");
      return;
    }
    const matched = presets.find((item) => item.endpoint === parsed.baseUrl);
    const anthropicMatched =
      parsed.protocol === "anthropic"
        ? ANTHROPIC_COMPATIBLE_TEMPLATES.find((item) => item.endpoint === parsed.baseUrl)
        : undefined;
    const defaultModel = parsed.model || matched?.suggestedModels?.[0] || anthropicMatched?.suggestedModels?.[0] || "";
    const next: CustomApiProfile = {
      id: createAiWorkspaceId("api-profile"),
      name: parsed.name,
      models: defaultModel ? [defaultModel] : [],
      config: {
        ...getDefaultCustomConfig(),
        providerPreset: parsed.protocol ?? "custom",
        endpoint: parsed.baseUrl,
        apiKey: parsed.apiKey,
        model: defaultModel,
        ...(parsed.protocol === "anthropic" ? { authStyle: "x-api-key" as const } : {}),
      },
    };
    setProfiles((current) => [...current, next]);
    setQuickPasteText("");
    editProvider(next.id);
    setLocalNotice(
      parsed.apiKey
        ? `已自动识别「${parsed.name}」服务地址与密钥，点击「测试连接」验证后即可保存使用。`
        : `已自动识别「${parsed.name}」服务地址，补填 API Key 后即可使用。`,
    );
    moveFocus.current = parsed.apiKey ? "detail" : "apiKey";
  }

  async function scanLocalEngines() {
    setScanningLocal(true);
    setLocalScanHint("");
    try {
      const detected = await detectLocalAiProviders();
      if (!detected.length) {
        setLocalScanHint("未在本机检测到 Ollama（11434）或 LM Studio（1234）服务，请确认已在本地启动并允许网页访问，或改用桌面客户端。");
        return;
      }
      const created: CustomApiProfile[] = detected.map((item) => {
        const models = item.models.slice(0, 6);
        return {
          id: createAiWorkspaceId("api-profile"),
          name: item.name,
          models,
          config: {
            ...getDefaultCustomConfig(),
            providerPreset: item.protocol,
            endpoint: item.endpoint,
            apiKey: "",
            model: pickRecommendedChatModel(models) ?? "",
          },
        };
      });
      setProfiles((current) => [...current, ...created]);
      editProvider(created[0]!.id);
      setLocalNotice(
        `已自动发现本机 ${detected.map((d) => `${d.name}（${d.models.length} 个模型）`).join("、")}，可直接点击「保存并使用」。`,
      );
    } finally {
      setScanningLocal(false);
    }
  }

  function backToList() {
    moveFocus.current = "list";
    setShowDetail(false);
  }

  function confirmRemoveProvider() {
    if (!active) return;
    setProfiles((current) => current.filter((profile) => profile.id !== active.id));
    setEditingId(profiles.find((profile) => profile.id !== active.id)?.id);
    backToList();
  }

  function confirmWipeSecrets() {
    const { profiles: cleaned, clearedCount } = stripCustomProviderSecrets(profiles);
    setProfiles(cleaned);
    setBackupOpen(false);
    setSaveError("");
    const persistable = cleaned
      .map((profile) => {
        const endpoint = normalizeProviderFormBase(stripEndpointActionSuffix(profile.config.endpoint));
        if (!profile.name.trim() || !endpoint) return null;
        return { ...profile, config: { ...profile.config, endpoint } };
      })
      .filter((item): item is CustomApiProfile => item !== null);
    const toSave =
      persistable.length > 0 || initial.profiles.length === 0
        ? persistable
        : stripCustomProviderSecrets(initial.profiles).profiles;
    try {
      onSave(toSave);
      clearAiExternalToolSecrets();
      setLocalNotice(
        clearedCount > 0
          ? `已立即清空 ${clearedCount} 个供应商与外部工具在本机保存的个人密钥，名称与模型列表已保留。`
          : "已清空本机保存的外部工具与供应商密钥。",
      );
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : "清空本机密钥失败，请重试。");
    }
  }

  function save(use: boolean, overrideProfile?: CustomApiProfile) {
    setInvalid(null);
    try {
      const sourceProfiles = overrideProfile
        ? profiles.map((profile) => (profile.id === overrideProfile.id ? overrideProfile : profile))
        : profiles;
      const targetActive = overrideProfile ?? active;
      const next = sourceProfiles.map((profile) => {
        if (initial.profiles.includes(profile)) return profile;
        const endpoint = normalizeProviderFormBase(stripEndpointActionSuffix(profile.config.endpoint));
        if (!profile.name.trim() || !endpoint) {
          const field = profile.name.trim() ? "endpoint" : "name";
          editProvider(profile.id);
          moveFocus.current = field;
          setInvalid({ providerId: profile.id, field });
          throw Error(field === "name" ? "请填写供应商名称。" : "请填写有效的服务地址。");
        }
        return { ...profile, config: { ...profile.config, endpoint } };
      });
      onSave(
        next,
        use && targetActive && targetActive.config.model
          ? { providerId: targetActive.id, modelId: targetActive.config.model }
          : undefined,
      );
      for (const profile of next) {
        const telemetry = draftTelemetry.get(profile.id);
        if (telemetry?.connection !== customProviderConnectionKey(profile.config)) continue;
        if (!isCurrentCustomProviderConnection(profile.id, profile.config)) continue;
        if (telemetry.quota && (getProviderQuotaSnapshot(profile.id)?.fetchedAt ?? 0) <= telemetry.quota.fetchedAt) {
          saveProviderQuotaSnapshot(profile.id, telemetry.quota);
        }
        if (
          telemetry.catalog &&
          (getProviderUpstreamModelMeta(profile.id)?.fetchedAt ?? 0) <= telemetry.catalog.fetchedAt
        ) {
          saveProviderUpstreamModelMeta(profile.id, telemetry.catalog.models, telemetry.catalog.fetchedAt);
          void enrichModelsFromServerCapabilities(telemetry.catalog.models, { endpoint: profile.config.endpoint });
        }
      }
      for (const p of next) {
        void enrichModelsFromServerCapabilities(
          p.models?.length ? p.models : [p.config.model],
          { endpoint: p.config.endpoint },
        );
      }
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : "供应商配置保存失败。");
    }
  }

  function handlePrimaryUseClick() {
    if (!active) return;
    if (verifiedProfileId === active.id && canUse) {
      save(true);
      return;
    }
    if (verifyActionRef.current) void verifyActionRef.current();
    else if (canUse) save(true);
  }

  function updateProvider(next: CustomApiProfile) {
    if (
      invalid?.providerId === next.id &&
      (invalid.field === "name" ? next.name.trim() : normalizeProviderFormBase(next.config.endpoint))
    ) {
      setInvalid(null);
      setSaveError("");
    }
    setProfiles((current) => current.map((profile) => (profile.id === next.id ? next : profile)));
  }

  function downloadBackup(includeSecrets: boolean) {
    const json = exportCustomProvidersBackup(
      { version: 2, selection: currentSelection ?? null, profiles },
      { includeSecrets },
    );
    const url = URL.createObjectURL(new Blob([json], { type: "application/json;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = includeSecrets ? "xuanyu-ai-providers-full.json" : "xuanyu-ai-providers-sanitized.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setLocalNotice(
      includeSecrets
        ? "已导出完整备份文件（包含 API 密钥，请妥善保管）。"
        : "已导出脱敏配置文件（不含 API 密钥，可安全迁移分享）。",
    );
  }

  function applyBackupImport(raw: string) {
    setBackupError("");
    try {
      const merged = mergeImportedCustomProviders(profiles, parseCustomProvidersBackup(raw).profiles);
      setProfiles(merged.profiles);
      if (!editingId && merged.profiles[0]) {
        setEditingId(merged.profiles[0].id);
        setShowDetail(true);
      }
      setBackupImportText("");
      setBackupOpen(false);
      setLocalNotice(`已导入到草稿：新增 ${merged.added} 个、更新 ${merged.updated} 个供应商，点击「保存」生效。`);
    } catch (cause) {
      setBackupError(cause instanceof Error ? cause.message : "导入备份失败，请检查 JSON 格式。");
    }
  }

  async function handleFileImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      applyBackupImport(await file.text());
    } catch {
      setBackupError("读取备份文件失败，请重试。");
    } finally {
      event.target.value = "";
    }
  }

  async function handleRecover() {
    if (!onRecoverCorrupted) return;
    setRecovering(true);
    try {
      const ok = await onRecoverCorrupted();
      if (!ok) setSaveError("未在本机持久备份中找到可用配置，可点击「重置损坏配置」重新开始。");
    } finally {
      setRecovering(false);
    }
  }

  const foundProfiles = profiles.filter((profile) =>
    providerSearchMatches(profileQuery, profile.name, profile.config.endpoint, ...profile.models),
  );
  const activeProfile = initial.profiles.find((profile) => profile.id === currentSelection?.providerId);

  return {
    profiles, pendingConfirm, setPendingConfirm, draftTelemetry, editingId, saveError, setSaveError,
    localNotice, invalid, profileQuery, setProfileQuery, manualModels, setManualModels,
    backupOpen, setBackupOpen, backupImportText, setBackupImportText, backupError, setBackupError,
    quickPasteText, setQuickPasteText, quickPasteError, setQuickPasteError,
    scanningLocal, localScanHint, verifyingActive, setVerifyingActive, verifiedProfileId, setVerifiedProfileId,
    recovering, setOverlay, list, detailBack, addButton, providerName, endpointInput, apiKeyInput,
    selectedRow, verifyActionRef, active, showQuickStart, showList, editor, canUse, canVerifyAndUse,
    isDirty, durableAvailable, storedSecretsCount, foundProfiles, activeProfile,
    editProvider, addProvider, addProtocolProvider, addProviderFromQuickPaste, scanLocalEngines,
    backToList, confirmRemoveProvider, confirmWipeSecrets, save, handlePrimaryUseClick, updateProvider,
    downloadBackup, applyBackupImport, handleFileImport, handleRecover,
  };
}
