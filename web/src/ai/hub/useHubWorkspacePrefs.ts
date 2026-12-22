import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type AiMode, type ChatMessage, type ChatSession, type CustomApiConfig } from "../../aiModelService";
import type { UserProfile } from "../../profile/profileManager";
import { SUPPORTED_TECHNIQUES } from "../../aiTechniqueContext";
import type { InterchangeExportFormat } from "../../archive/interchangeExport";
import {
  AI_MEMORY_EVENT, AI_MEMORY_KEY, addMemoryCandidates, extractMemoryCandidates, loadAiMemory, memorySubject,
  newAiMemory, updateAiMemory, type AiMemoryRead, type AiMemorySubjectType,
} from "../aiMemory";
import { AI_SKILL_PACKS_EVENT, AI_WORKSPACE_STORE_EVENT } from "../../settings/settingsEvents";
import {
  DEFAULT_ADVANCED_SETTINGS, loadActiveTemplateId, loadAdvancedSettings, loadBundlePrompt,
  loadMaterialFolders, loadMaterials, loadTemplates, saveActiveTemplateId, saveAdvancedSettings,
  saveBundlePrompt, saveMaterialFolders, saveMaterials, saveTemplates, type AiAdvancedSettings,
  type AiLocalMaterial, type AiMaterialFolder, type AiPromptTemplate, type AiWorkspaceBundle,
} from "../aiWorkspaceStore";
import { MODEL_ROUTING_EVENT, MODEL_ROUTING_KEY, readModelRouting } from "../modelRouting";
import {
  LEGACY_PERSONAL_STYLE_KEY, loadPersonalStyle, PERSONAL_STYLE_EVENT, PERSONAL_STYLE_KEY, savePersonalStyle,
  type PersonalStyleSettings,
} from "../personalStyle";
import {
  loadPersonalStyleLayers, PERSONAL_STYLE_LAYERS_EVENT, PERSONAL_STYLE_LAYERS_KEY,
  type PersonalStyleLayersRead,
} from "../personalStyleLayers";
import { loadSkillPacks, type SkillPackRead } from "../skillPacks";
import { runMaterialFileBatchImport } from "../aiMaterialFileImport";
import { exportSessionsToFile, runHubMemoryExtraction } from "./hubChartAndGuide";

export function useHubWorkspacePrefs(options: {
  selfProfile: UserProfile | null;
  partnerProfile: UserProfile | null;
  selectedTechniqueKeys: string[];
  onApplyTechniqueKeys?: (keys: string[]) => void;
}) {
  const [advancedSettings, setAdvancedSettings] = useState<AiAdvancedSettings>(loadAdvancedSettings);
  const [materials, setMaterialsState] = useState<AiLocalMaterial[]>(loadMaterials);
  const [folders, setFoldersState] = useState<AiMaterialFolder[]>(loadMaterialFolders);
  const materialsRef = useRef(materials); materialsRef.current = materials;
  const foldersRef = useRef(folders); foldersRef.current = folders;
  const importBusyRef = useRef(false);
  const [materialImportState, setMaterialImportState] = useState({ importing: false, error: "", notice: "" });
  const [templates, setTemplatesState] = useState<AiPromptTemplate[]>(loadTemplates);
  const [activeTemplateId, setActiveTemplateIdState] = useState<string | null>(loadActiveTemplateId);
  const [memoryRead, setMemoryRead] = useState<AiMemoryRead>(loadAiMemory);
  const [skillRead, setSkillRead] = useState<SkillPackRead>(loadSkillPacks);
  const [routingRead, setRoutingRead] = useState(readModelRouting);
  const [personalStyle, setPersonalStyleState] = useState<PersonalStyleSettings>(loadPersonalStyle);
  const [personalStyleDraft, setPersonalStyleDraft] = useState<string>(() => loadPersonalStyle().text);
  const [personalStyleError, setPersonalStyleError] = useState<string>("");
  const [personalStyleLayersRead, setPersonalStyleLayersRead] = useState<PersonalStyleLayersRead>(
    loadPersonalStyleLayers,
  );
  const [memoryError, setMemoryError] = useState<string>("");
  const [memoryExtracting, setMemoryExtracting] = useState<boolean>(false);
  const extractAbortRef = useRef<AbortController | null>(null);
  const [bundlePrompt, setBundlePromptState] = useState<{ name: string; text: string } | null>(loadBundlePrompt);
  const [routingBaselineRaw, setRoutingBaselineRaw] = useState<string>(() => {
    try {
      return localStorage.getItem(MODEL_ROUTING_KEY) ?? "";
    } catch {
      return "";
    }
  });
  const [routingStaleNotice, setRoutingStaleNotice] = useState<string>("");

  useEffect(() => {
    const syncRouting = () => {
      setRoutingRead(readModelRouting());
      try {
        setRoutingBaselineRaw(localStorage.getItem(MODEL_ROUTING_KEY) ?? "");
        setRoutingStaleNotice("");
      } catch {
        // ignore storage failure
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === MODEL_ROUTING_KEY || event.key === null) {
        setRoutingRead(readModelRouting());
        setRoutingStaleNotice("其他标签页已更改模型方案，请核对预览后重试。");
      }
      if (event.key === PERSONAL_STYLE_KEY || event.key === LEGACY_PERSONAL_STYLE_KEY || event.key === null) {
        setPersonalStyleState(loadPersonalStyle());
      }
      if (event.key === PERSONAL_STYLE_LAYERS_KEY || event.key === null) {
        setPersonalStyleLayersRead(loadPersonalStyleLayers());
      }
      if (event.key === AI_MEMORY_KEY || event.key === null) {
        setMemoryRead(loadAiMemory());
      }
    };
    const syncLayers = () => setPersonalStyleLayersRead(loadPersonalStyleLayers());
    const syncPersonalStyle = () => {
      const next = loadPersonalStyle();
      setPersonalStyleState(next);
      setPersonalStyleDraft(next.text);
    };
    const syncWorkspace = () => {
      setAdvancedSettings(loadAdvancedSettings());
      const nextMats = loadMaterials();
      materialsRef.current = nextMats;
      setMaterialsState(nextMats);
      const nextFolders = loadMaterialFolders();
      foldersRef.current = nextFolders;
      setFoldersState(nextFolders);
      setTemplatesState(loadTemplates());
      setActiveTemplateIdState(loadActiveTemplateId());
      setBundlePromptState(loadBundlePrompt());
    };
    const bindings: Array<[string, EventListener]> = [
      [MODEL_ROUTING_EVENT, syncRouting],
      [PERSONAL_STYLE_LAYERS_EVENT, syncLayers],
      [PERSONAL_STYLE_EVENT, syncPersonalStyle],
      [AI_MEMORY_EVENT, () => setMemoryRead(loadAiMemory())],
      [AI_SKILL_PACKS_EVENT, () => setSkillRead(loadSkillPacks())],
      [AI_WORKSPACE_STORE_EVENT, syncWorkspace],
      ["storage", onStorage as EventListener],
    ];
    for (const [ev, fn] of bindings) window.addEventListener(ev, fn);
    return () => {
      for (const [ev, fn] of bindings) window.removeEventListener(ev, fn);
    };
  }, []);

  const updateAdvancedSettings = useCallback((next: AiAdvancedSettings) => {
    setAdvancedSettings(next);
    saveAdvancedSettings(next);
  }, []);

  const updateMaterials = useCallback((next: AiLocalMaterial[]) => {
    materialsRef.current = next;
    setMaterialsState(next);
    saveMaterials(next);
  }, []);

  const importMaterialFiles = useCallback(async (files: File[], targetFolder: string | null) => {
    if (!files.length || importBusyRef.current) return;
    importBusyRef.current = true;
    setMaterialImportState((prev) => ({ ...prev, importing: true, error: "" }));
    try {
      const outcome = await runMaterialFileBatchImport({
        files, targetFolder, getMaterials: () => materialsRef.current, getFolders: () => foldersRef.current, onCommit: updateMaterials,
      });
      setMaterialImportState({ importing: false, error: outcome.error, notice: outcome.notice });
    } finally {
      importBusyRef.current = false;
      setMaterialImportState((prev) => (prev.importing ? { ...prev, importing: false } : prev));
    }
  }, [updateMaterials]);

  const updateFolders = useCallback((next: AiMaterialFolder[]) => {
    setFoldersState(next);
    saveMaterialFolders(next);
  }, []);

  const updateTemplates = useCallback((next: AiPromptTemplate[]) => {
    setTemplatesState(next);
    saveTemplates(next);
  }, []);

  const updateActiveTemplateId = useCallback((id: string | null) => {
    setActiveTemplateIdState(id);
    saveActiveTemplateId(id);
  }, []);

  const updatePersonalStyle = useCallback((next: PersonalStyleSettings): boolean => {
    try {
      savePersonalStyle(next);
      const saved = loadPersonalStyle();
      setPersonalStyleState(saved);
      setPersonalStyleError("");
      return true;
    } catch {
      setPersonalStyleError("个人口径保存失败，请检查本机存储空间。");
      return false;
    }
  }, []);

  const savePersonalStyleDraft = useCallback((): boolean => {
    return updatePersonalStyle({ ...personalStyle, text: personalStyleDraft });
  }, [personalStyle, personalStyleDraft, updatePersonalStyle]);

  const ackRoutingStale = useCallback(() => {
    setRoutingStaleNotice("");
    try {
      setRoutingBaselineRaw(localStorage.getItem(MODEL_ROUTING_KEY) ?? "");
    } catch {
      // ignore
    }
    setRoutingRead(readModelRouting());
  }, []);

  const clearBundlePrompt = useCallback(() => {
    setBundlePromptState(null);
    saveBundlePrompt(null);
  }, []);

  const chartIdentity = useMemo(
    () =>
      options.selfProfile
        ? { id: options.selfProfile.id, name: options.selfProfile.name, type: "chart" as const }
        : null,
    [options.selfProfile],
  );

  const handleSetMemoryInject = useCallback((value: boolean) => {
    try {
      const next = updateAiMemory((cur) => ({ ...cur, inject: value }));
      setMemoryRead({ state: next, valid: true });
      setMemoryError("");
    } catch (err) {
      setMemoryError(err instanceof Error ? `记忆保存失败：${err.message}` : "记忆保存失败，请检查本机存储。");
    }
  }, []);

  const handleSetMemoryCapture = useCallback((value: boolean) => {
    try {
      const next = updateAiMemory((cur) => ({ ...cur, capture: value }));
      setMemoryRead({ state: next, valid: true });
      setMemoryError("");
    } catch (err) {
      setMemoryError(err instanceof Error ? `记忆保存失败：${err.message}` : "记忆保存失败，请检查本机存储。");
    }
  }, []);

  const handleAddMemory = useCallback(
    (text: string): boolean => {
      if (!text.trim()) return false;
      try {
        const subj = chartIdentity
          ? memorySubject("chart", chartIdentity.id, chartIdentity.name)
          : memorySubject("user");
        const next = updateAiMemory((cur) => ({
          ...cur,
          items: [newAiMemory(text, "confirmed", subj), ...cur.items],
        }));
        setMemoryRead({ state: next, valid: true });
        setMemoryError("");
        return true;
      } catch (err) {
        setMemoryError(err instanceof Error ? `记忆保存失败：${err.message}` : "记忆保存失败，请检查本机存储。");
        return false;
      }
    },
    [chartIdentity],
  );

  const captureMemoryFromPrompt = useCallback((text: string) => {
    const current = loadAiMemory();
    if (!current.valid || !current.state.capture) return;
    const candidates = extractMemoryCandidates(text);
    if (!candidates.length) return;
    try {
      const next = updateAiMemory((cur) => addMemoryCandidates(cur, candidates));
      setMemoryRead({ state: next, valid: true });
    } catch {
      // Non-fatal candidate capture error
    }
  }, []);

  const handleExtractMemory = useCallback(
    async (params: {
      messages: ChatMessage[];
      config: CustomApiConfig;
      mode: "custom" | "server";
      serverModel?: string;
    }) => {
      extractAbortRef.current?.abort();
      const controller = new AbortController();
      extractAbortRef.current = controller;
      setMemoryExtracting(true);
      setMemoryError("");
      try {
        const read = await runHubMemoryExtraction({
          ...params,
          chartIdentity,
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setMemoryRead(read);
        }
      } catch (err) {
        if (!(err instanceof DOMException && err.name === "AbortError") && !controller.signal.aborted) {
          setMemoryError(err instanceof Error ? err.message : "记忆提炼失败，请重试");
        }
      } finally {
        if (extractAbortRef.current === controller) {
          extractAbortRef.current = null;
          setMemoryExtracting(false);
        }
      }
    },
    [chartIdentity],
  );

  const handleCancelExtractMemory = useCallback(() => {
    extractAbortRef.current?.abort();
    extractAbortRef.current = null;
    setMemoryExtracting(false);
  }, []);

  const handleConfirmMemory = useCallback(
    (id: string, text: string, type: AiMemorySubjectType): boolean => {
      const next = updateAiMemory((cur) => ({
        ...cur,
        items: cur.items.map((item) => {
          if (item.id !== id) return item;
          const subj =
            type === "chart" || type === "case"
              ? item.subject.type === type && item.subject.cid
                ? item.subject
                : memorySubject(type, chartIdentity?.id || "", chartIdentity?.name || "")
              : memorySubject(type);
          return { ...item, text: text.trim(), status: "confirmed", subject: subj, updatedAt: Date.now() };
        }),
      }));
      setMemoryRead({ state: next, valid: true });
      return true;
    },
    [chartIdentity],
  );

  const handleToggleMemory = useCallback((id: string, enabled: boolean) => {
    const next = updateAiMemory((cur) => ({
      ...cur,
      items: cur.items.map((item) => (item.id === id ? { ...item, enabled, updatedAt: Date.now() } : item)),
    }));
    setMemoryRead({ state: next, valid: true });
  }, []);

  const handleRemoveMemory = useCallback((id: string) => {
    const next = updateAiMemory((cur) => ({
      ...cur,
      items: cur.items.filter((item) => item.id !== id),
    }));
    setMemoryRead({ state: next, valid: true });
  }, []);

  const memoryPromptText = useMemo(() => {
    if (!memoryRead.valid || !memoryRead.state.inject) return "";
    return memoryRead.state.items
      .filter((item) => {
        if (item.status !== "confirmed" || !item.enabled) return false;
        if (item.subject.type === "chart") return Boolean(chartIdentity && item.subject.cid === chartIdentity.id);
        return true;
      })
      .map((item) => `- ${item.text}`)
      .join("\n");
  }, [chartIdentity, memoryRead]);

  const activeTemplate = useMemo(
    () => templates.find((item) => item.id === activeTemplateId) ?? null,
    [activeTemplateId, templates],
  );

  const applyBundle = useCallback(
    (bundle: AiWorkspaceBundle, onSelectMode: (mode: AiMode) => void): string | null => {
      const materialSet = new Set(materials.map((m) => m.id));
      const missingMaterials = bundle.materialIds.filter((id) => !materialSet.has(id));
      if (missingMaterials.length > 0) {
        return `引用的部分本机资料已被删除，未套用组合「${bundle.name}」。`;
      }
      if (bundle.templateId && !templates.some((t) => t.id === bundle.templateId)) {
        return `引用的提示词模版已被删除，未套用组合「${bundle.name}」。`;
      }
      updateAdvancedSettings(bundle.settings || DEFAULT_ADVANCED_SETTINGS);
      const wanted = new Set(bundle.materialIds);
      updateMaterials(materials.map((m) => ({ ...m, enabled: wanted.has(m.id) })));
      updateActiveTemplateId(bundle.templateId);
      const prompt = bundle.systemPrompt ? { name: bundle.name, text: bundle.systemPrompt } : null;
      setBundlePromptState(prompt);
      saveBundlePrompt(prompt);
      if (bundle.mode === "custom") onSelectMode("custom");
      else onSelectMode("server");
      if (bundle.techniqueKeys.length > 0) options.onApplyTechniqueKeys?.(bundle.techniqueKeys);
      return null;
    },
    [materials, options, templates, updateActiveTemplateId, updateAdvancedSettings, updateMaterials],
  );

  const exportSessions = useCallback(
    async (
      sessions: ChatSession[],
      ids: string[],
      format: InterchangeExportFormat = "md",
      getLatestSessions?: () => ChatSession[],
    ) => {
      await exportSessionsToFile(sessions, ids, format, getLatestSessions);
    },
    [],
  );

  const techniquesCatalog = useMemo(
    () => SUPPORTED_TECHNIQUES.map((t) => ({ key: t.key, name: t.name, label: t.name })),
    [],
  );

  return {
    advancedSettings,
    updateAdvancedSettings,
    materials,
    updateMaterials,
    materialImportState,
    importMaterialFiles,
    clearMaterialImportNotice: useCallback(() => setMaterialImportState((prev) => ({ ...prev, notice: "" })), []),
    folders,
    updateFolders,
    templates,
    updateTemplates,
    activeTemplateId,
    activeTemplate,
    updateActiveTemplateId,
    memoryRead,
    memoryError,
    memoryExtracting,
    chartIdentity,
    handleSetMemoryInject,
    handleSetMemoryCapture,
    handleAddMemory,
    captureMemoryFromPrompt,
    handleExtractMemory,
    handleCancelExtractMemory,
    handleConfirmMemory,
    handleToggleMemory,
    handleRemoveMemory,
    memoryPromptText,
    skillRead,
    setSkillRead,
    routingRead,
    routingBaselineRaw,
    routingStaleNotice,
    ackRoutingStale,
    personalStyle,
    personalStyleDraft,
    setPersonalStyleDraft,
    personalStyleError,
    personalStyleLayersRead,
    savePersonalStyleDraft,
    updatePersonalStyle,
    bundlePrompt,
    clearBundlePrompt,
    applyBundle,
    exportSessions,
    techniquesCatalog,
    selectedTechniqueKeys: options.selectedTechniqueKeys,
  };
}

