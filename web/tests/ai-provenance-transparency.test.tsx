import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AiChatStreamView, type AiCitationSelectionPayload } from "../src/ai/AiChatStreamView";
import { AiContextInspectorDrawer, deriveContextInspection } from "../src/ai/AiContextInspectorDrawer";
import { buildAiSendContext } from "../src/ai/aiSendContext";
import { DEFAULT_ADVANCED_SETTINGS } from "../src/ai/aiWorkspaceStore";
import { enhanceCelestialCitationsHtml, resolveCelestialChipClick } from "../src/ai/celestialCitations";
import { adviseIntentTechniques } from "../src/ai/intentTechniqueAdvisor";
import { OracleCommandBar } from "../src/ai/oracle/OracleCommandBar";
import { buildTurnProvenanceRecord } from "../src/ai/oracle/aiPanelHelpers";
import { dispatchOracleProject } from "../src/ai/oracleBridge";
import {
  clearProvenanceMemoryCache,
  readProvenanceBundle,
  saveProvenanceBundle,
} from "../src/ai/provenanceStore";
import QuickAskSheet from "../src/ai/QuickAskSheet";
import { __resetAiSnapshots, registerAiSnapshot } from "../src/ai/snapshotRegistry";
import { sourceSignature } from "../src/ai/sourceIdentity";
import { executeRegenerateTurn } from "../src/ai/turn/turnRegenerate";
import type { UseAiStreamTurnDeps } from "../src/ai/turn/turnTypes";
import {
  createTurnEvidence,
  readTurnEvidence,
  saveTurnEvidence,
  saveTurnEvidenceBundle,
} from "../src/ai/turnEvidence";
import {
  getDefaultCustomConfig,
  setStoredAiMode,
  streamChatCompletion,
  type ChatMessage,
} from "../src/aiModelService";
import {
  clearPendingChartFocusAnchor,
  dispatchChartFocusAnchor,
  pulseAnchorElement,
  useChartAnchorFocus,
} from "../src/components/workbench/useChartAnchorFocus";
import { DualCoreObservatory } from "../src/pages/observatory/DualCoreObservatory";
import {
  OBSERVATION_FOCUS_TOPICS,
  OBSERVATION_READING_TONES,
  type ObservationPreferences,
} from "../src/pages/home/observation/observationPrefs";
import type { Chart } from "../src/types";

const streamMock = vi.hoisted(() => vi.fn());
vi.mock("../src/aiModelService", async (importOriginal) => {
  const mod = await importOriginal<typeof import("../src/aiModelService")>();
  return {
    ...mod,
    streamChatCompletion: (...args: unknown[]) => streamMock(...args),
  };
});

const DEFAULT_PREFS: ObservationPreferences = {
  version: 1,
  focusTopics: [OBSERVATION_FOCUS_TOPICS[0]!.id],
  readingTone: OBSERVATION_READING_TONES[0]!.id,
  preferredMenus: ["bazi", "ziwei"],
  updatedAt: 0,
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  streamMock.mockReset();
  __resetAiSnapshots();
  clearProvenanceMemoryCache();
  clearPendingChartFocusAnchor();
  window.location.hash = "#home";
});

afterEach(() => {
  __resetAiSnapshots();
  clearProvenanceMemoryCache();
  clearPendingChartFocusAnchor();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Wave 2 AI 溯源与全透明上下文综合验收", () => {
  it("QuickAskSheet 挂载非四维盘面（奇门 / 六爻 / 择日）时注入对应实算快照与技法上下文而不退回四维默认盘", async () => {
    setStoredAiMode("platform");
    const session = { user: { id: "u-non4d", displayName: "测试" }, accessToken: "tok" } as any;

    // 1) 奇门事盘
    const qimenChart: Chart = {
      name: "奇门测试局",
      kind: "qimen",
      recordType: "case",
      params: { date: "2026-12-06", time: "10:00", zone: "+08:00" },
      result: {
        qiju: "阳遁三局",
        palaces: [{ name: "坎一宫", door: "休门", star: "天蓬" }],
      },
    } as any;

    streamMock.mockResolvedValueOnce("奇门已断");
    const { unmount: unmountQimen } = render(
      <QuickAskSheet
        open
        onClose={vi.fn()}
        onExpandFullScreen={vi.fn()}
        contextKind="chart"
        contextLabel="奇门 · 奇门测试局"
        currentChart={qimenChart}
        session={session}
      />,
    );

    fireEvent.change(screen.getByRole("textbox"), { target: { value: "此事成败如何？" } });
    fireEvent.click(screen.getByRole("button", { name: "发送消息" }));

    await waitFor(() => expect(streamMock).toHaveBeenCalledTimes(1));
    const qimenReq = streamMock.mock.calls[0]![0];
    const qimenSystem = qimenReq.messages[0].content as string;
    expect(qimenSystem).toContain("阳遁三局");
    expect(qimenSystem).toContain("坎一宫");
    expect(qimenSystem).not.toContain("未取得可确认的四柱八字");
    expect(qimenSystem).not.toContain("未取得可确认的紫微十二宫");
    unmountQimen();

    // 2) 六爻事盘
    const liuyaoChart: Chart = {
      name: "六爻测试卦",
      kind: "guazhan",
      recordType: "case",
      params: { date: "2026-12-06", time: "10:15", zone: "+08:00" },
      result: {
        guaName: "乾为天",
        yaos: [{ pos: 1, name: "初九", sixKin: "子孙", sixGod: "青龙", branch: "子水", shiYing: "应" }],
      },
    } as any;

    streamMock.mockResolvedValueOnce("六爻已断");
    const { unmount: unmountLiuyao } = render(
      <QuickAskSheet
        open
        onClose={vi.fn()}
        onExpandFullScreen={vi.fn()}
        contextKind="chart"
        contextLabel="六爻 · 乾为天"
        currentChart={liuyaoChart}
        session={session}
      />,
    );

    fireEvent.change(screen.getByRole("textbox"), { target: { value: "此卦应期如何？" } });
    fireEvent.click(screen.getByRole("button", { name: "发送消息" }));

    await waitFor(() => expect(streamMock).toHaveBeenCalledTimes(2));
    const liuyaoSystem = streamMock.mock.calls[1]![0].messages[0].content as string;
    expect(liuyaoSystem).toContain("乾为天");
    expect(liuyaoSystem).toContain("初九");
    expect(liuyaoSystem).not.toContain("本命星盘");
    unmountLiuyao();

    // 3) 择日盘（携带实算模块快照）
    const electionChart: Chart = {
      name: "搬家择日盘",
      kind: "germany",
      recordType: "case",
      settings: { module: "election" },
      params: { date: "2026-12-10", time: "09:00", zone: "+08:00" },
      result: {},
    } as any;
    const electionSig = sourceSignature(electionChart);
    const unregister = registerAiSnapshot("election", () => ({
      id: "election",
      title: "择日盘",
      text: "宜乔迁入宅，月亮入庙合木星，吉神天德合。",
      sourceSignature: electionSig,
    }));

    streamMock.mockResolvedValueOnce("择日已断");
    render(
      <QuickAskSheet
        open
        onClose={vi.fn()}
        onExpandFullScreen={vi.fn()}
        contextKind="chart"
        contextLabel="择日 · 搬家择日盘"
        currentChart={electionChart}
        technique="election"
        session={session}
      />,
    );

    fireEvent.change(screen.getByRole("textbox"), { target: { value: "当天搬家合适吗？" } });
    fireEvent.click(screen.getByRole("button", { name: "发送消息" }));

    await waitFor(() => expect(streamMock).toHaveBeenCalledTimes(3));
    const electionSystem = streamMock.mock.calls[2]![0].messages[0].content as string;
    expect(electionSystem).toContain("宜乔迁入宅，月亮入庙合木星");
    expect(electionSystem).not.toContain("未取得可确认的紫微十二宫");
    unregister();
  });

  it("[E1] 短码与历史【依据:<hex12>-<n>】在 AiChatStreamView 均正确解析点击，且仅对当轮挂载技法生成实体微章", () => {
    const owner = "verify-owner";
    const bundleId = "msg-cite-1";
    const ev = createTurnEvidence();
    const added = ev.addTool("calculate_technique", "四柱八字 · 命盘", "【八字】日柱辛酉，月柱甲申，财官通气。");
    const entry = added[0]!;
    expect(entry.id).toMatch(/^[0-9a-f]{12}-1$/);
    expect(entry.shortCode).toBe("E1");
    saveTurnEvidence(owner, bundleId, [entry]);

    const provenance = buildTurnProvenanceRecord({
      evidenceBundleId: bundleId,
      createdAt: 1700000000000,
      mountedTechniques: ["bazi"],
      evidenceEntries: [entry],
    });

    const messages: ChatMessage[] = [
      { id: "u1", role: "user", content: "看下日柱和跨盘对比", createdAt: 1700000000000 },
      {
        id: bundleId,
        role: "assistant",
        content: `核心格局看日柱辛酉[E1]，历史兼容核验【依据:${entry.id}】，未挂盘提及命宫武曲与木星合中天不应生成微章。`,
        createdAt: 1700000001000,
        provenance,
      },
    ];

    const onSelectCitation = vi.fn<(payload: AiCitationSelectionPayload) => void>();
    const { container } = render(
      <AiChatStreamView
        chatMessages={messages}
        isStreaming={false}
        streamingText=""
        streamingReasoning=""
        evidenceOwner={owner}
        onSelectCitation={onSelectCitation}
      />,
    );

    // 1) 仅当轮挂载的八字实体 "日柱辛酉" 生成微章；未挂载的紫微 "命宫武曲" 与占星 "木星合中天" 不生成微章
    const chips = Array.from(container.querySelectorAll<HTMLButtonElement>("button.xy-celestial-chip"));
    expect(chips.map((el) => el.textContent?.trim())).toEqual(["日柱辛酉"]);

    // 点击实体微章触发统一回调并附带 evidenceId 与 anchorRef
    fireEvent.click(chips[0]!);
    expect(onSelectCitation).toHaveBeenCalledTimes(1);
    expect(onSelectCitation.mock.calls[0]![0]).toMatchObject({
      kind: "bazi",
      menu: "bazi",
      evidenceId: entry.id,
      anchorRef: expect.objectContaining({
        kind: "bazi",
        menuId: "bazi",
        entityType: "pillar",
        entityKey: "day_pillar:辛酉",
      }),
    });

    // 2) [E1] 短码与历史 【依据:<hex12>-<n>】 均解析为可点击依据链接
    const evidenceLinks = Array.from(
      container.querySelectorAll<HTMLAnchorElement>('a[href^="#wence-evidence-"]'),
    );
    expect(evidenceLinks).toHaveLength(2);
    expect(evidenceLinks[0]!.getAttribute("href")).toBe(`#wence-evidence-${entry.id}`);
    expect(evidenceLinks[1]!.getAttribute("href")).toBe(`#wence-evidence-${entry.id}`);

    fireEvent.click(evidenceLinks[0]!);
    fireEvent.click(evidenceLinks[1]!);
    expect(onSelectCitation).toHaveBeenCalledTimes(3);
    expect(onSelectCitation.mock.calls[1]![0].entry?.id).toBe(entry.id);
    expect(onSelectCitation.mock.calls[2]![0].entry?.id).toBe(entry.id);
  });

  it("celestialCitations.ts 4 处修正后路由映射准确无误（合盘/六壬/六爻/印占）", () => {
    const html = enhanceCelestialCitationsHtml(
      "<p>参考合盘、大六壬、六爻初九与印占星盘。</p>",
    );
    const host = document.createElement("div");
    host.innerHTML = html;
    document.body.appendChild(host);

    const resolveByLabel = (label: string) => {
      const btn = Array.from(host.querySelectorAll<HTMLButtonElement>("button.xy-celestial-chip")).find(
        (el) => el.textContent?.trim() === label,
      );
      expect(btn, `missing chip for ${label}`).toBeTruthy();
      let payload: ReturnType<typeof resolveCelestialChipClick> = null;
      btn!.addEventListener("click", (ev) => {
        payload = resolveCelestialChipClick(ev as unknown as React.MouseEvent);
      });
      btn!.click();
      return payload;
    };

    expect(resolveByLabel("合盘")).toMatchObject({
      kind: "synastry",
      menu: "relativechart",
      anchorRef: expect.objectContaining({ kind: "synastry", menuId: "relativechart" }),
    });
    expect(resolveByLabel("大六壬")).toMatchObject({
      kind: "liureng-gods",
      menu: "liureng",
      anchorRef: expect.objectContaining({ kind: "liureng-gods", menuId: "liureng" }),
    });
    expect(resolveByLabel("六爻")).toMatchObject({
      kind: "guazhan",
      menu: "guazhan",
      anchorRef: expect.objectContaining({ kind: "guazhan", menuId: "guazhan" }),
    });
    expect(resolveByLabel("印占")).toMatchObject({
      kind: "india",
      menu: "indiachart",
      anchorRef: expect.objectContaining({ kind: "india", menuId: "indiachart" }),
    });

    host.remove();
  });

  it("turnRegenerate.ts 生成 < 1/2 > 多变体时，第 1 版 variants[0] 与 provenanceStore 依据完整保留不被覆盖", async () => {
    const scope = "guest";
    const origBundleId = "a1-orig";
    const origEntry = {
      id: "abcdef123456-1",
      shortCode: "E1",
      kind: "chart" as const,
      label: "第一版八字盘",
      text: "第一版原盘依据摘要：甲木生于寅月。",
      fullText: "第一版原盘完整原文：甲木生于寅月，透丙火调候。",
      selectedExcerpt: false,
      techniqueKey: "bazi",
    };
    saveTurnEvidence(scope, origBundleId, [origEntry]);
    await saveProvenanceBundle(scope, origBundleId, {
      entries: [origEntry],
      fullSystemPrompt: "SYSTEM_PROMPT_V1",
    });

    const origProvenance = buildTurnProvenanceRecord({
      evidenceBundleId: origBundleId,
      createdAt: 1700000001000,
      mountedTechniques: ["bazi"],
      evidenceEntries: [origEntry],
    });

    const userMsg: ChatMessage = { id: "u1", role: "user", content: "看命盘走势", createdAt: 1700000000000 };
    const assistantMsg: ChatMessage = {
      id: "a1",
      role: "assistant",
      content: `第一版结论【本机依据:${origEntry.id}】`,
      createdAt: 1700000001000,
      provenance: origProvenance,
    };

    let currentMessages: ChatMessage[] = [userMsg, assistantMsg];
    const setChatMessages = vi.fn((updater: React.SetStateAction<ChatMessage[]>) => {
      currentMessages = typeof updater === "function" ? updater(currentMessages) : updater;
    });
    const persistConversation = vi.fn();

    streamMock.mockImplementationOnce(async ({ beforeDispatch, onChunk }: any) => {
      beforeDispatch?.();
      onChunk?.("第二版重答[E1]");
      return "第二版重答[E1]";
    });

    const piTurn = {
      status: "idle",
      live: null,
      activity: null,
      clearActivity: vi.fn(),
      send: vi.fn(async (_msg: any, signal: AbortSignal, runner: any) => {
        const text = await runner(signal, vi.fn());
        return { status: "complete", text, reasoning: "" };
      }),
    };

    const deps: UseAiStreamTurnDeps = {
      session: null,
      origin: 0,
      activeChart: {
        name: "命主甲",
        kind: "bazi",
        params: { date: "1995-03-01", time: "08:00", zone: "+08:00" },
        result: {},
      } as any,
      partnerChart: null,
      setActiveChart: vi.fn(),
      setPartnerChart: vi.fn(),
      calculationSelf: null,
      calculationPartner: null,
      localConversationScope: scope,
      aiMode: "custom",
      activeAskMode: "chat",
      setAskMode: vi.fn(),
      activeServerModel: "",
      serverModelUnavailable: false,
      serverModelUnavailableReason: "",
      trialActive: false,
      trialTokenRef: { current: null },
      updateTrialToken: vi.fn(),
      setTrialChallengeVersion: vi.fn(),
      providerRead: {
        state: {
          profiles: [
            {
              id: "prov-1",
              name: "本地测试",
              models: ["test-model"],
              config: { ...getDefaultCustomConfig(), endpoint: "https://example.test/v1", model: "test-model" },
            },
          ],
          activeProfileId: "prov-1",
        },
      } as any,
      setProviderRead: vi.fn(),
      customConfig: { ...getDefaultCustomConfig(), endpoint: "https://example.test/v1", model: "test-model" },
      customSelection: { providerId: "prov-1", modelId: "test-model" },
      customUnavailable: false,
      customUnavailableReason: "",
      modelRouting: { valid: false, state: { routes: {} } } as any,
      setModelRouting: vi.fn(),
      modelLabel: () => "test-model",
      contextModel: "test-model",
      chatSampling: { temperature: 0.7, topP: 0.9, thinkingLevel: "medium" },
      advancedSettings: DEFAULT_ADVANCED_SETTINGS,
      safePlanSettings: DEFAULT_ADVANCED_SETTINGS,
      comparisonSettings: {} as any,
      comparisonSignature: "",
      selectedTechniques: ["bazi"],
      setSelectedTechniques: vi.fn(),
      techniqueSelection: "",
      techniqueContext: {
        fullText: "【八字】日柱甲寅，食神生财，喜火土调候。",
        missingTechniques: [],
      } as any,
      previewLayers: [],
      factsText: "",
      styleContext: "" as any,
      effectiveStyleContext: "" as any,
      personalizationDirective: "",
      memoryRead: {} as any,
      memoryChartId: "",
      memoryChart: null,
      legacyLocalMemoryId: "",
      mutateMemory: vi.fn(() => false),
      mountedReferences: { materials: [], templates: [], prompts: [] } as any,
      mountReferenceIds: null,
      activeTemplate: null,
      bundlePrompt: null,
      sessionSystemPrompt: "",
      planDataSource: {} as any,
      planMaterial: {} as any,
      planSignature: "",
      planAuthority: "",
      toolsSignature: "",
      piAuthority: "",
      piAuthorityRef: { current: "" },
      piCurrentContextRef: { current: "" },
      piScope: { current: null },
      piTurn: piTurn as any,
      commandContext: {} as any,
      pairChoices: [],
      pairCandidates: [],
      relocationSelections: {},
      relocationDraftDirty: false,
      pairContextBlocked: false,
      contextBlocked: false,
      mountLoading: false,
      busy: false,
      pairCommandLoading: false,
      setPairCommandLoading: vi.fn(),
      setPendingPairCommand: vi.fn(),
      pairCommandEpoch: { current: 0 },
      pairLookup: { current: null },
      pairLatest: { current: { question: "", source: "", techniques: "", chatId: null } },
      annualLoading: false,
      setAnnualLoading: vi.fn(),
      activeAnnual: null,
      setAnnualTurn: vi.fn(),
      annualEpoch: { current: 0 },
      annualLookup: { current: null },
      skillSource: "",
      skillSourceFor: () => "",
      pendingSkill: null,
      setPendingSkill: vi.fn(),
      pendingComparison: null,
      setPendingComparison: vi.fn(),
      pendingOrchestration: null,
      setPendingOrchestration: vi.fn(),
      pendingPlan: null,
      setPendingPlan: vi.fn(),
      setPendingTools: vi.fn(),
      getOrchestrationSelection: () => ({ candidates: [], unavailable: [] }),
      orchestrationSignature: () => "",
      planScopeCurrent: () => true,
      openingVisible: false,
      openingContextOff: false,
      openingChart: null,
      canFindOpeningCase: false,
      setOpeningHelpDraft: vi.fn(),
      openingClickScope: "",
      openingClickScopeRef: { current: "" },
      suggestOpeningSource: vi.fn(),
      composerInput: { current: null },
      question: "",
      setQuestion: vi.fn(),
      outgoingQuestion: "",
      retryHistory: null,
      setRetryAnswerId: vi.fn(),
      chatMessages: currentMessages,
      setChatMessages,
      conversationMessages: currentMessages,
      validCompact: null,
      setCompact: vi.fn(),
      activeChatId: "conv-regen",
      activeChatIdRef: { current: "conv-regen" },
      selectChatId: vi.fn(),
      persistConversation,
      conversationForks: { current: new Map() },
      conversationSync: null,
      setLocalSessions: vi.fn(),
      isStreaming: false,
      setIsStreaming: vi.fn(),
      setStreamingText: vi.fn(),
      setStreamingReasoning: vi.fn(),
      streamAbortRef: { current: null },
      stopChatTurn: { current: null },
      setUnsentSteering: vi.fn(),
      setError: vi.fn(),
      setTurnError: vi.fn(),
      setServerUncertainty: vi.fn(),
      setLayerNotice: vi.fn(),
      setModelRouteNotice: vi.fn(),
      setCommandHelp: vi.fn(),
      setShowConversationStatus: vi.fn(),
      setIsDoctorOpen: vi.fn(),
      setIsTaskCenterOpen: vi.fn(),
      setGoalCommand: vi.fn(),
      setIsResumeOpen: vi.fn(),
      setSideQuestion: vi.fn(),
      setInitDraft: vi.fn(),
      setWorkspaceTab: vi.fn(),
      startComparison: vi.fn(),
      startOrchestration: vi.fn(),
      reviewAnswer: vi.fn(() => true),
      branchConversation: vi.fn(() => true),
      isCurrent: () => true,
    };

    await act(async () => {
      await executeRegenerateTurn(deps, "a1", { kind: "current" });
    });

    const updatedAnswer = currentMessages[1]!;
    expect(updatedAnswer.variants).toHaveLength(2);
    const v0 = updatedAnswer.variants![0]!;
    const v1 = updatedAnswer.variants![1]!;
    expect(v0.provenance?.evidenceBundleId).toBe(origBundleId);
    expect(v1.provenance?.evidenceBundleId).toBe(v1.id);
    expect(v1.id).not.toBe(origBundleId);

    // 第 1 版依据在 turnEvidence 与 provenanceStore 均完整保留未被覆盖
    expect(readTurnEvidence(scope, origBundleId)[0]?.text).toContain("第一版原盘依据摘要");
    const origStored = await readProvenanceBundle(scope, origBundleId);
    expect(origStored?.fullSystemPrompt).toBe("SYSTEM_PROMPT_V1");
    expect(origStored?.entries[0]?.fullText).toContain("第一版原盘完整原文");

    // 第 2 版依据独立存储
    expect(readTurnEvidence(scope, v1.id)[0]?.text).toContain("食神生财");
    const v1Stored = await readProvenanceBundle(scope, v1.id);
    expect(v1Stored?.entries[0]?.text).toContain("食神生财");
  });

  it("intentTechniqueAdvisor 对四大典型提问精确返回建议并可在 OracleCommandBar 一键补挂", () => {
    const annual = adviseIntentTechniques({
      question: "今年流年运势怎么样？",
      mountedTechniques: ["bazi", "natal"],
      hasChart: true,
    });
    expect(annual).not.toBeNull();
    expect(annual!.intent).toBe("annual-luck");
    expect(annual!.recommendedKeys).toEqual(["dayun", "sihua", "profection", "solarreturn"]);

    const loveNoPartner = adviseIntentTechniques({
      question: "两人感情合盘看正缘和互动",
      mountedTechniques: ["natal"],
      hasPartnerChart: false,
      hasChart: true,
    });
    expect(loveNoPartner).not.toBeNull();
    expect(loveNoPartner!.intent).toBe("relationship");
    expect(loveNoPartner!.suggestPartnerChart).toBe(true);
    expect(loveNoPartner!.recommendedKeys).toEqual(["sihua", "aspects"]);

    const loveWithPartner = adviseIntentTechniques({
      question: "两人感情合盘看正缘和互动",
      mountedTechniques: ["natal"],
      hasPartnerChart: true,
      hasChart: true,
    });
    expect(loveWithPartner!.recommendedKeys).toEqual(["relative", "sihua", "aspects"]);

    const election = adviseIntentTechniques({
      question: "下周哪天搬家择日比较好？",
      mountedTechniques: ["bazi"],
      hasChart: true,
    });
    expect(election).not.toBeNull();
    expect(election!.intent).toBe("election");
    expect(election!.recommendedKeys).toEqual(["huangli", "tongshu", "election"]);

    const liuyao = adviseIntentTechniques({
      question: "六爻占一卦这件事能成吗",
      mountedTechniques: ["bazi"],
      hasChart: true,
    });
    expect(liuyao).not.toBeNull();
    expect(liuyao!.intent).toBe("divination");
    expect(liuyao!.preferredCaseTechnique).toBe("liuyao");
    expect(liuyao!.suggestCaseMode).toBe(true);
    expect(liuyao!.recommendedKeys).toEqual(["liuyao", "qimen"]);

    // OracleCommandBar 内一键补挂回调
    const onAccept = vi.fn();
    render(
      <OracleCommandBar
        placement="docked"
        question="今年流年运势怎么样？"
        onSetQuestion={vi.fn()}
        isStreaming={false}
        onSend={vi.fn()}
        activeChart={{ name: "命主甲", kind: "bazi", params: {} } as any}
        onQuickMountProfile={vi.fn()}
        onOpenFullMountSheet={vi.fn()}
        selectedTechniques={["bazi"]}
        techniqueChips={[{ key: "bazi", label: "四柱八字", category: "eastern", categoryLabel: "东亚", status: "ready", chars: 320, snippet: "" }]}
        onApplyPreset={vi.fn()}
        onToggleTechnique={vi.fn()}
        prefs={DEFAULT_PREFS}
        onUpdatePrefs={vi.fn()}
        thinkingLevel="medium"
        thinkingAvailable
        onThinkingChange={vi.fn()}
        aiMode="custom"
        engineLabel="test-model"
        askMode="chat"
        piToolsAvailable={false}
        onAskModeChange={vi.fn()}
        onModeChange={vi.fn()}
        onOpenCustomConfig={vi.fn()}
        intentSuggestion={annual}
        onAcceptIntentSuggestion={onAccept}
        onDismissIntentSuggestion={vi.fn()}
      />,
    );

    const region = screen.getByRole("region", { name: "智能选技建议" });
    expect(within(region).getByText(/大运流年/)).toBeVisible();
    fireEvent.click(within(region).getByRole("button", { name: "一键添选" }));
    expect(onAccept).toHaveBeenCalledWith(annual);
  });

  it("OracleCommandBar 常驻上下文胶囊、AiContextInspectorDrawer 11 层账目、AiTurnProvenanceCard 展开与 AiEvidenceDialog 定位高亮", async () => {
    const sendContext = buildAiSendContext({
      userPrompt: "请查看本轮透明发送账目",
      techniqueText: "【命盘】命主乙\n【已开启实况】事业转型期\n【八字】日柱辛酉，食神制杀。",
      materials: [{ id: "mat-1", name: "滴天髓摘录", folderId: null, content: "甲木参天，脱胎要火。", enabled: true, createdAt: 1, updatedAt: 1 }],
      template: { id: "tpl-1", name: "流年精批模版", content: "按格局与岁运逐层剖析：{{user_prompt}}", createdAt: 1, updatedAt: 1 },
      personalStyle: "清晰直读、重实证",
      personalizationDirective: "重点关注事业与财运",
      memoryText: "命主确认从事软件工程工作",
      bundlePrompt: { name: "合参指令", text: "交叉比对八字与紫微" },
      conversationSummary: "此前已确认出生时辰无误",
      conversationMessages: [{ id: "h1", role: "user", content: "早先提问", createdAt: 1 }],
      settings: { ...DEFAULT_ADVANCED_SETTINGS, sourceContextInjectionEnabled: true },
    });

    const inspection = deriveContextInspection(sendContext, { evidenceGuideCount: 2, evidenceGuideChars: 120 });
    expect(inspection.rows.map((r) => r.title)).toEqual([
      "基础设定与推演规则",
      "命盘前提",
      "命盘与技法分段明细",
      "命主实况",
      "本机资料",
      "已确认记忆",
      "个人口径",
      "观象关注",
      "组合 / 单轮提示",
      "提示词模版",
      "历史对话与压缩摘要",
      "软件帮助",
      "依据索引",
    ]);

    const onOpenInspector = vi.fn();
    const { unmount: unmountCmd } = render(
      <OracleCommandBar
        placement="docked"
        question="分析流年"
        onSetQuestion={vi.fn()}
        isStreaming={false}
        onSend={vi.fn()}
        activeChart={{ name: "命主乙", kind: "bazi", params: {} } as any}
        onQuickMountProfile={vi.fn()}
        onOpenFullMountSheet={vi.fn()}
        selectedTechniques={["bazi"]}
        techniqueChips={[{ key: "bazi", label: "四柱八字", category: "eastern", categoryLabel: "东亚", status: "ready", chars: 120, snippet: "" }]}
        onApplyPreset={vi.fn()}
        onToggleTechnique={vi.fn()}
        prefs={DEFAULT_PREFS}
        onUpdatePrefs={vi.fn()}
        thinkingLevel="medium"
        thinkingAvailable
        onThinkingChange={vi.fn()}
        aiMode="custom"
        engineLabel="test-model"
        askMode="chat"
        piToolsAvailable={false}
        onAskModeChange={vi.fn()}
        onModeChange={vi.fn()}
        onOpenCustomConfig={vi.fn()}
        sendContext={sendContext}
        onOpenContextInspector={onOpenInspector}
      />,
    );

    const ctxGroup = screen.getByRole("group", { name: "当前已关联资料" });
    expect(within(ctxGroup).getByText("资料 1")).toBeVisible();
    expect(within(ctxGroup).getByText("记忆")).toBeVisible();
    expect(within(ctxGroup).getByText("口径")).toBeVisible();
    expect(within(ctxGroup).getByText("摘要")).toBeVisible();
    expect(within(ctxGroup).getByText("模版")).toBeVisible();

    fireEvent.click(within(ctxGroup).getByText("资料 1"));
    expect(onOpenInspector).toHaveBeenCalledTimes(1);
    unmountCmd();

    // 渲染 AiContextInspectorDrawer 验证全部 11 层账目及原文折叠区
    const { unmount: unmountDrawer } = render(
      <AiContextInspectorDrawer
        open
        onClose={vi.fn()}
        context={sendContext}
        modelLabel="test-model"
        aiMode="custom"
        askMode="chat"
        temperature={0.7}
        topP={0.9}
        thinkingLevel="medium"
        techniqueChips={[
          { key: "ziwei", label: "紫微斗数", category: "eastern", categoryLabel: "东亚", status: "loading", chars: 0, snippet: "" },
        ]}
        evidenceGuideCount={2}
        evidenceGuideChars={120}
      />,
    );

    expect(screen.getByRole("dialog", { name: "本轮发送给 AI 的内容" })).toBeVisible();
    const ledger = screen.getByRole("region", { name: "本轮发送清单" });
    for (const expectedTitle of [
      "基础设定与推演规则",
      "命盘前提",
      "命盘与技法分段明细",
      "命主实况",
      "本机资料",
      "已确认记忆",
      "个人口径",
      "观象关注",
      "组合 / 单轮提示",
      "提示词模版",
      "历史对话与压缩摘要",
      "软件帮助",
      "依据索引",
    ]) {
      expect(within(ledger).getByText(expectedTitle)).toBeVisible();
    }
    expect(within(ledger).getByText("滴天髓摘录")).toBeVisible();
    expect(screen.queryByText(/温度与采样本/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /紫微斗数/ }));
    expect(screen.getByText("正在后台推算该技法数据…")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: /查看最终完整发送原文/ }));
    expect(screen.getByText(/1\. 系统设定/)).toBeVisible();
    unmountDrawer();

    // 渲染 AiChatStreamView 展开历史 AiTurnProvenanceCard -> 点击 [E1] -> AiEvidenceDialog 「在盘面定位高亮 ↗」
    const owner = "inspector-owner";
    const bundleId = "msg-prov-ui";
    const ev = createTurnEvidence();
    const added = ev.addTool("calculate_technique", "四柱八字与十神", "【八字】日柱辛酉，正官格。");
    const entry = added[0]!;
    saveTurnEvidence(owner, bundleId, [entry]);

    const provenance = buildTurnProvenanceRecord({
      evidenceBundleId: bundleId,
      createdAt: 1700000000000,
      activeChart: {
        name: "命主乙",
        kind: "bazi",
        params: { date: "1992-08-15", time: "14:30", zone: "+08:00", cityName: "北京" },
      } as any,
      mountedTechniques: ["bazi"],
      sendContext,
      askMode: "analysis",
      temperature: 0.7,
      topP: 0.9,
      thinkingLevel: "medium",
      evidenceEntries: [entry],
    });

    const onSelectCitation = vi.fn();
    render(
      <AiChatStreamView
        chatMessages={[
          { id: "u1", role: "user", content: "看事业格局", createdAt: 1700000000000 },
          {
            id: bundleId,
            role: "assistant",
            content: `日柱辛酉见官星[E1]。`,
            createdAt: 1700000002000,
            provenance,
            modelInfo: { provider: "custom", model: "test-model", durationMs: 800 },
          },
        ]}
        isStreaming={false}
        streamingText=""
        streamingReasoning=""
        evidenceOwner={owner}
        onSelectCitation={onSelectCitation}
      />,
    );

    const toggleBtn = screen.getByRole("button", { name: /查看本轮解读依据/ });
    fireEvent.click(toggleBtn);
    const provCard = screen.getByRole("region", { name: "本轮解读依据" });
    expect(provCard).toBeVisible();
    expect(within(provCard).getByText("命主乙")).toBeVisible();
    expect(within(provCard).getByText("模式 命盘与资料")).toBeVisible();
    expect(within(provCard).getByText("补充资料")).toBeVisible();
    expect(within(provCard).getByText("使用模型与设置")).toBeVisible();
    expect(within(provCard).getByText(/温度 0\.7/)).toBeVisible();
    expect(within(provCard).queryByText(/核采样/)).toBeNull();

    // 点击推演账单中的 [E1] 速览按钮，由于传入了 onSelectCitation 并且 payload 提供 openEvidenceDialog，调用后打开弹窗
    const e1Btn = within(provCard).getByRole("button", { name: /\[E1\]/ });
    onSelectCitation.mockImplementationOnce((payload: AiCitationSelectionPayload) => {
      payload.openEvidenceDialog?.();
    });
    fireEvent.click(e1Btn);

    const locateBtn = await screen.findByRole("button", { name: "在盘面定位高亮 ↗" });
    expect(locateBtn).toBeVisible();
    fireEvent.click(locateBtn);
    expect(onSelectCitation).toHaveBeenCalledTimes(2);
    expect(onSelectCitation.mock.calls[1]![0].anchorRef).toMatchObject({
      kind: "bazi",
      menuId: "bazi",
    });
  });

  it("useChartAnchorFocus / dispatchChartFocusAnchor 在跨页晚挂载与原地 stayOnHome 场景准确命中并保持 #home 不跳转", () => {
    // 1) 跨页晚挂载 pending replay：先派发锚点，晚挂载组件仍能消费且只消费一次
    dispatchChartFocusAnchor({
      kind: "bazi",
      menuId: "bazi",
      entityType: "pillar",
      entityKey: "day_pillar:辛酉",
      highlightText: "日柱辛酉",
    });

    const onFocusLate = vi.fn();
    function LateBaziBoard() {
      useChartAnchorFocus(["bazi"], (anchor) => {
        onFocusLate(anchor);
        pulseAnchorElement("#late-day-pillar");
      });
      return <div id="late-day-pillar">日柱辛酉</div>;
    }

    const { unmount: unmountLate } = render(<LateBaziBoard />);
    expect(onFocusLate).toHaveBeenCalledTimes(1);
    expect(onFocusLate.mock.calls[0]![0]).toMatchObject({
      kind: "bazi",
      highlightText: "日柱辛酉",
    });
    expect(document.getElementById("late-day-pillar")?.getAttribute("data-xy-anchor-pulse")).toBe("true");
    unmountLate();

    // 二次挂载不应重复消费已清空的 pending 锚点
    const onFocusSecond = vi.fn();
    function SecondBoard() {
      useChartAnchorFocus(["bazi"], onFocusSecond);
      return <div />;
    }
    const { unmount: unmountSecond } = render(<SecondBoard />);
    expect(onFocusSecond).not.toHaveBeenCalled();
    unmountSecond();

    // 2) 原地 stayOnHome：在 #home 派发 xuanyu:oracle-project({ stayOnHome: true }) 时切换右侧活体盘面且保持 #home 不跳转
    window.location.hash = "#home";
    vi.stubGlobal("matchMedia", (q: string) => ({
      matches: q.includes("min-width: 1024px"),
      media: q,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: () => true,
    }));

    const { container } = render(
      <DualCoreObservatory
        activeProfile={{ id: "p1", name: "命主丙" } as any}
        theme="linen"
        oracleSlot={<div>左核问策</div>}
        activeChartSlot={<div data-testid="live-bazi-stage">活体八字盘</div>}
        activeChartLabel="八字 · 命主丙"
        onContinueRecent={vi.fn()}
        onOpenCommandPalette={vi.fn()}
        onSelectTechnique={vi.fn()}
        onOpenFullStudio={vi.fn()}
        onOpenProfile={vi.fn()}
        onNavigatePage={vi.fn()}
      />,
    );

    // 切回浑天观象以便验证投影自动切至活体盘面
    fireEvent.click(screen.getByRole("tab", { name: /浑天观象|浑天仪/ }));
    expect(container.querySelector(".xy-obs-shell")).toHaveAttribute("data-stage-mode", "dial");

    act(() => {
      dispatchOracleProject({
        kind: "bazi",
        menu: "bazi",
        anchor: "日柱辛酉",
        anchorRef: {
          kind: "bazi",
          menuId: "bazi",
          entityType: "pillar",
          entityKey: "day_pillar:辛酉",
          highlightText: "日柱辛酉",
        },
        stayOnHome: true,
        subjectSnapshot: {
          subjectName: "命主丁",
          kind: "bazi",
          date: "1993-04-12",
          time: "09:15",
        },
      });
    });

    expect(window.location.hash).toBe("#home");
    expect(container.querySelector(".xy-obs-shell")).toHaveAttribute("data-stage-mode", "chart");
    expect(screen.getByTestId("live-bazi-stage")).toBeVisible();
    expect(screen.getByText(/实时盘面 · 八字 · 命主丙（命主丁）/)).toBeVisible();
  });
});
