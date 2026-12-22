import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { getChatSessions, type ChatMessage } from "../../aiModelService";
import { cloudConversationSyncEnabled } from "../../cloudCapabilities";
import type { Session } from "../../types";
import type { AgentContextStore } from "../agent/agentContextStore";
import type { AgentActionChip, AgentConversationTurn } from "../agent/types";
import { loadBundles, type AiWorkspaceBundle } from "../aiWorkspaceStore";
import { consumePendingOracleAsk, dispatchOracleProject, useOracleAskListener } from "../oracleBridge";
import { resolveTechniqueRoute, type ChartAnchorRef } from "../provenanceContracts";
import { SUBJECT_FACTS_EVENT } from "../subjectFacts";
import type { AgentObservatoryCoordinator } from "./coordinatorContext";
import { turnsFromChatSession } from "./hubChartAndGuide";
import { readAutoResumePref } from "./hubSlashCommands";
import type { useHubModelRuntime } from "./useHubModelRuntime";

export function useHubWorkspaceEvents(params: {
  session?: Session | null;
  visible: boolean;
  embedded: boolean;
  quickHandoff?: { id: string; chatId?: string | null; draft?: string } | null;
  sharedCoordinator: AgentObservatoryCoordinator | null;
  fallbackStore: AgentContextStore;
  runtime: ReturnType<typeof useHubModelRuntime>;
  userClearedChat: boolean;
  setUserClearedChat: (next: boolean) => void;
  restoredTurns: AgentConversationTurn[];
  setRestoredTurns: (next: AgentConversationTurn[]) => void;
  turns: AgentConversationTurn[];
  subjectEpoch: number;
  suppressEpochClearRef?: { current: boolean };
  selfProfileId?: string;
  question: string;
  setQuestion: (value: string) => void;
  setActionFeedback: (value: string) => void;
  handleSubmit: (text?: string) => Promise<void>;
  streamScrollRef: RefObject<HTMLDivElement | null>;
  onLaunchTechnique?: (kind: string, menu?: string, subtab?: string) => void;
  onOpenProfileModal?: () => void;
}) {
  const {
    session,
    visible,
    embedded,
    quickHandoff,
    sharedCoordinator,
    fallbackStore,
    runtime,
    userClearedChat,
    setUserClearedChat,
    restoredTurns,
    setRestoredTurns,
    turns,
    subjectEpoch,
    suppressEpochClearRef,
    selfProfileId,
    question,
    setQuestion,
    setActionFeedback,
    handleSubmit,
    streamScrollRef,
    onLaunchTechnique,
    onOpenProfileModal,
  } = params;

  const lastAccountIdRef = useRef(session?.user?.id || "");
  const lastEpochRef = useRef(subjectEpoch);
  const [bundles, setBundles] = useState<AiWorkspaceBundle[]>(loadBundles);
  const [factsTick, setFactsTick] = useState(0);
  const [sessionPromptDraft, setSessionPromptDraft] = useState(
    () => runtime.activeChatSession?.sessionSystemPrompt ?? "",
  );
  const lastChatSessionIdRef = useRef(runtime.activeChatSession?.id ?? null);

  useEffect(() => {
    const syncBundles = () => setBundles(loadBundles());
    const syncFacts = () => setFactsTick((n) => n + 1);
    window.addEventListener("storage", syncBundles);
    window.addEventListener(SUBJECT_FACTS_EVENT, syncFacts);
    return () => {
      window.removeEventListener("storage", syncBundles);
      window.removeEventListener(SUBJECT_FACTS_EVENT, syncFacts);
    };
  }, []);

  useEffect(() => {
    const nextId = runtime.activeChatSession?.id ?? null;
    if (lastChatSessionIdRef.current !== nextId) {
      lastChatSessionIdRef.current = nextId;
      setSessionPromptDraft(runtime.activeChatSession?.sessionSystemPrompt ?? "");
    }
  }, [runtime.activeChatSession?.id, runtime.activeChatSession?.sessionSystemPrompt]);

  const activeMessages: ChatMessage[] = useMemo(
    () =>
      turns.flatMap((t) => [
        { id: `${t.id}-u`, role: "user" as const, content: t.query, createdAt: t.createdAt },
        ...(t.markdown ? [{ id: `${t.id}-a`, role: "assistant" as const, content: t.markdown, createdAt: t.createdAt }] : []),
      ]),
    [turns],
  );

  const { activeChatId, setActiveChatId, localSessions } = runtime;
  const questionRef = useRef(question);
  questionRef.current = question;

  useEffect(() => {
    const nextOwner = session?.user?.id || "";
    if (lastAccountIdRef.current !== nextOwner) {
      lastAccountIdRef.current = nextOwner;
      setUserClearedChat(false);
      if (sharedCoordinator) sharedCoordinator.resetConversation();
      else fallbackStore.resetConversation();
      const resumePref = readAutoResumePref(nextOwner);
      const freshPool = nextOwner ? localSessions : getChatSessions();
      const cloudSync = cloudConversationSyncEnabled();
      const nextTarget =
        nextOwner && cloudSync && !resumePref.enabled
          ? undefined
          : resumePref.enabled && resumePref.lastId
            ? freshPool.find((s) => s.id === resumePref.lastId && !s.archived)
            : nextOwner && cloudSync
              ? undefined
              : freshPool.find((s) => !s.archived);
      setActiveChatId(nextTarget?.id ?? null);
      setRestoredTurns(nextTarget ? turnsFromChatSession(nextTarget, selfProfileId || "restored") : []);
      return;
    }
    if (sharedCoordinator || userClearedChat) return;
    if (turns.length > 0 || restoredTurns.length > 0) return;
    if (questionRef.current.trim()) return;
    const owner = session?.user?.id || "";
    const resumePref = readAutoResumePref(owner);
    if (owner && cloudConversationSyncEnabled()) {
      if (!resumePref.enabled || !resumePref.lastId) return;
      const target = localSessions.find((s) => s.id === resumePref.lastId && !s.archived);
      if (!target) return;
      setActiveChatId(target.id);
      const nextTurns = turnsFromChatSession(target, selfProfileId || "restored");
      if (nextTurns.length > 0) setRestoredTurns(nextTurns);
      return;
    }
    const target = activeChatId
      ? localSessions.find((s) => s.id === activeChatId && !s.archived)
      : resumePref.enabled && resumePref.lastId
        ? localSessions.find((s) => s.id === resumePref.lastId && !s.archived)
        : localSessions.find((s) => !s.archived);
    if (!target) return;
    if (!activeChatId) setActiveChatId(target.id);
    const nextTurns = turnsFromChatSession(target, selfProfileId || "restored");
    if (nextTurns.length > 0) {
      setRestoredTurns(nextTurns);
    }
  }, [
    activeChatId,
    fallbackStore,
    localSessions,
    restoredTurns.length,
    selfProfileId,
    session?.user?.id,
    setActiveChatId,
    setRestoredTurns,
    setUserClearedChat,
    sharedCoordinator,
    turns.length,
    userClearedChat,
  ]);

  useEffect(() => {
    if (lastEpochRef.current === subjectEpoch) return;
    lastEpochRef.current = subjectEpoch;
    if (suppressEpochClearRef?.current) {
      suppressEpochClearRef.current = false;
      return;
    }
    setRestoredTurns([]);
  }, [setRestoredTurns, subjectEpoch, suppressEpochClearRef]);

  useEffect(() => {
    if (quickHandoff?.draft) setQuestion(quickHandoff.draft);
  }, [quickHandoff?.id, quickHandoff?.draft, setQuestion]);

  useOracleAskListener(
    useCallback(
      (payload) => {
        if (!payload.prompt) return;
        if (payload.autoSend) void handleSubmit(payload.prompt);
        else setQuestion(payload.prompt);
      },
      [handleSubmit, setQuestion],
    ),
    { consume: true },
  );

  useEffect(() => {
    if (!visible) return;
    const pending = consumePendingOracleAsk();
    if (pending?.prompt) {
      if (pending.autoSend) void handleSubmit(pending.prompt);
      else setQuestion(pending.prompt);
      return;
    }
    try {
      const legacyPending = localStorage.getItem("xuanyu-pending-ai-prompt")?.trim();
      if (legacyPending) {
        localStorage.removeItem("xuanyu-pending-ai-prompt");
        void handleSubmit(legacyPending);
      }
    } catch {
      // ignore storage failure
    }
  }, [handleSubmit, setQuestion, visible]);

  const followStreamRef = useRef(true);
  const prevTurnCountRef = useRef(turns.length);

  useEffect(() => {
    const el = streamScrollRef.current;
    if (!el) return;
    const onScroll = () => {
      const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
      if (distance > 72) followStreamRef.current = false;
      else if (distance <= 36) followStreamRef.current = true;
    };
    const onTouchStart = () => {
      const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
      if (distance > 36) followStreamRef.current = false;
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("touchstart", onTouchStart, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("touchstart", onTouchStart);
    };
  }, [streamScrollRef]);

  useEffect(() => {
    const el = streamScrollRef.current;
    if (!el || !turns.length) {
      prevTurnCountRef.current = turns.length;
      return;
    }
    const addedTurn = turns.length > prevTurnCountRef.current;
    prevTurnCountRef.current = turns.length;
    if (addedTurn) {
      followStreamRef.current = true;
    }
    if (followStreamRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [streamScrollRef, turns]);

  const handleFocusAnchor = useCallback(
    (anchor?: ChartAnchorRef, kind?: string) => {
      if (sharedCoordinator) {
        sharedCoordinator.focusStageTarget({ kind: anchor?.kind || kind, anchor, switchToChart: true });
        return;
      }
      const route = resolveTechniqueRoute(anchor?.techniqueKey || kind || "");
      const targetKind = anchor?.kind || kind || route?.kind || "bazi";
      dispatchOracleProject({
        kind: targetKind,
        menu: anchor?.menuId || route?.menu,
        subtab: anchor?.subtabId || route?.subtab,
        anchorRef: anchor,
        stayOnHome: embedded,
      });
      onLaunchTechnique?.(targetKind, anchor?.menuId || route?.menu, anchor?.subtabId || route?.subtab);
    },
    [embedded, onLaunchTechnique, sharedCoordinator],
  );

  const handleActionChip = useCallback(
    (chip: AgentActionChip) => {
      if (chip.kind === "focus_chart" || chip.kind === "open_zeri") {
        handleFocusAnchor(chip.anchor, chip.targetKind);
      } else if (chip.kind === "save_archive") {
        if (sharedCoordinator) sharedCoordinator.saveChartToArchive();
        else setActionFeedback("请在主工作台查看盘面后存入档案");
      } else if (chip.kind === "select_self") {
        if (sharedCoordinator) sharedCoordinator.openProfileModal();
        else onOpenProfileModal?.();
      } else if (chip.kind === "select_partner") {
        setActionFeedback("点击顶部「+ 合盘对象」即可选定对方档案");
      } else if (chip.kind === "configure_model") {
        runtime.setIsSettingsOpen(true);
      }
    },
    [handleFocusAnchor, onOpenProfileModal, runtime, setActionFeedback, sharedCoordinator],
  );

  return {
    handleFocusAnchor,
    handleActionChip,
    bundles,
    factsTick,
    sessionPromptDraft,
    setSessionPromptDraft,
    activeMessages,
  };
}
