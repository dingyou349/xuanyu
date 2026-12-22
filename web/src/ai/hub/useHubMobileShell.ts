import { useCallback, useEffect, useState, type RefObject } from "react";
import { getChatSessions, type ChatSession, type ThinkingLevel } from "../../aiModelService";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { haptic } from "../../mobile/mobileHaptics";
import {
  consumePendingRestoreOracleChat,
  MUTATE_ORACLE_CHAT_EVENT,
  notifySessionsUpdated,
  OPEN_MOBILE_MODEL_SHEET_EVENT,
  RESTORE_ORACLE_CHAT_EVENT,
  setMobileChatHeaderMeta,
  type OracleChatMutation,
} from "../../mobile/mobileHomeBridge";

const THINKING_SHORT_LABELS: Record<ThinkingLevel, string> = {
  default: "",
  off: "",
  low: "思考 · 低",
  medium: "思考 · 中",
  high: "思考 · 高",
  xhigh: "思考 · 极高",
  max: "思考 · 最高",
};

export interface UseHubMobileShellOptions {
  streamScrollRef: RefObject<HTMLDivElement | null>;
  localSessions: ChatSession[];
  activeChatId?: string | null;
  activeModelLabel?: string;
  thinkingLevel?: ThinkingLevel;
  onRestoreSession: (session: ChatSession) => void;
  onSetConversationFlags?: (id: string, flags: { favorite?: boolean; archived?: boolean }) => boolean;
  onSaveConversationSession?: (session: ChatSession) => boolean;
  onNewChat?: () => void;
  onPrepareEditRewind?: (turnId: string) => boolean;
  onResetLiveTurns?: () => void;
  onSubmitPrompt?: (prompt: string) => void;
  onActionFeedback?: (message: string) => void;
}

/**
 * Shell glue for AgentHubWorkspace:
 * - Phone breakpoint detection (<768px) for Claude/ChatGPT single-capsule & pinned composer layout.
 * - Floating Scroll-to-Bottom FAB visibility based on streamScrollRef distance from bottom.
 * - Full-screen Voice Orb modal state.
 * - Listening to RESTORE_ORACLE_CHAT_EVENT and MUTATE_ORACLE_CHAT_EVENT from sidebar & mobile drawer.
 * - Deferred Edit & Resend after session rewind state settles.
 */
export function useHubMobileShell({
  streamScrollRef,
  localSessions,
  activeChatId = null,
  activeModelLabel = "",
  thinkingLevel = "off",
  onRestoreSession,
  onSetConversationFlags,
  onSaveConversationSession,
  onNewChat,
  onPrepareEditRewind,
  onResetLiveTurns,
  onSubmitPrompt,
  onActionFeedback,
}: UseHubMobileShellOptions) {
  const isPhone = useMediaQuery("(max-width: 767px)");
  const [voiceOrbOpen, setVoiceOrbOpen] = useState(false);
  const [modelSheetOpen, setModelSheetOpen] = useState(false);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const [pendingEditPrompt, setPendingEditPrompt] = useState<string | null>(null);

  useEffect(() => {
    setMobileChatHeaderMeta({
      activeModelLabel,
      activeThinkingLabel: THINKING_SHORT_LABELS[thinkingLevel] ?? "",
    });
  }, [activeModelLabel, thinkingLevel]);

  useEffect(() => {
    const onOpenModelSheet = () => setModelSheetOpen(true);
    window.addEventListener(OPEN_MOBILE_MODEL_SHEET_EVENT, onOpenModelSheet);
    return () => window.removeEventListener(OPEN_MOBILE_MODEL_SHEET_EVENT, onOpenModelSheet);
  }, []);

  const restoreById = useCallback(
    (sessionId: string) => {
      const target =
        localSessions.find((item) => item.id === sessionId) ??
        getChatSessions().find((item) => item.id === sessionId);
      if (target) {
        onRestoreSession(target);
      }
    },
    [localSessions, onRestoreSession],
  );

  useEffect(() => {
    const pending = consumePendingRestoreOracleChat();
    if (pending) restoreById(pending);
    const onRestore = (event: Event) => {
      const id = (event as CustomEvent<{ sessionId?: string }>).detail?.sessionId;
      if (id) {
        consumePendingRestoreOracleChat();
        restoreById(id);
      }
    };
    window.addEventListener(RESTORE_ORACLE_CHAT_EVENT, onRestore);
    return () => window.removeEventListener(RESTORE_ORACLE_CHAT_EVENT, onRestore);
  }, [restoreById]);

  useEffect(() => {
    if (!onSetConversationFlags && !onSaveConversationSession) return;
    const onMutate = (event: Event) => {
      const detail = (event as CustomEvent<OracleChatMutation>).detail;
      if (!detail?.sessionId) return;
      if (detail.action === "pin" && onSetConversationFlags) {
        event.preventDefault();
        onSetConversationFlags(detail.sessionId, { favorite: detail.favorite });
        notifySessionsUpdated();
        onActionFeedback?.(detail.favorite ? "已置顶该对话" : "已取消置顶");
      } else if (detail.action === "rename" && onSaveConversationSession) {
        const target =
          localSessions.find((item) => item.id === detail.sessionId) ??
          getChatSessions().find((item) => item.id === detail.sessionId);
        if (!target) return;
        event.preventDefault();
        onSaveConversationSession({ ...target, title: detail.title, updatedAt: Date.now() });
        notifySessionsUpdated();
        onActionFeedback?.(`已重命名为「${detail.title}」`);
      } else if (detail.action === "delete" && onSetConversationFlags) {
        event.preventDefault();
        onSetConversationFlags(detail.sessionId, { archived: true });
        if (activeChatId === detail.sessionId) {
          onNewChat?.();
        }
        notifySessionsUpdated();
        onActionFeedback?.("已移除该对话");
      }
    };
    window.addEventListener(MUTATE_ORACLE_CHAT_EVENT, onMutate);
    return () => window.removeEventListener(MUTATE_ORACLE_CHAT_EVENT, onMutate);
  }, [
    activeChatId,
    localSessions,
    onActionFeedback,
    onNewChat,
    onSaveConversationSession,
    onSetConversationFlags,
  ]);

  const handleEditAndResend = useCallback(
    (turnId: string, nextPrompt: string) => {
      const clean = nextPrompt.trim();
      if (!clean) return;
      onPrepareEditRewind?.(turnId);
      onResetLiveTurns?.();
      setPendingEditPrompt(clean);
    },
    [onPrepareEditRewind, onResetLiveTurns],
  );

  useEffect(() => {
    if (!pendingEditPrompt || !onSubmitPrompt) return;
    const next = pendingEditPrompt;
    setPendingEditPrompt(null);
    onSubmitPrompt(next);
  }, [onSubmitPrompt, pendingEditPrompt]);

  useEffect(() => {
    const el = streamScrollRef.current;
    if (!el) return;
    const onScroll = () => {
      const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
      setShowScrollToBottom(distanceFromBottom > 120);
    };
    onScroll();
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [streamScrollRef]);

  const scrollToBottom = useCallback(() => {
    const el = streamScrollRef.current;
    if (!el) return;
    haptic("light");
    if (typeof el.scrollTo === "function") {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    } else {
      el.scrollTop = el.scrollHeight;
    }
    setShowScrollToBottom(false);
  }, [streamScrollRef]);

  return {
    isPhone,
    voiceOrbOpen,
    setVoiceOrbOpen,
    modelSheetOpen,
    setModelSheetOpen,
    showScrollToBottom,
    scrollToBottom,
    handleEditAndResend,
  };
}
