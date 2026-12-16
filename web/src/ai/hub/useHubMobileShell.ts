import { useCallback, useEffect, useState, type RefObject } from "react";
import { getChatSessions, type ChatSession } from "../../aiModelService";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { haptic } from "../../mobile/mobileHaptics";
import { RESTORE_ORACLE_CHAT_EVENT } from "../../mobile/mobileHomeBridge";

export interface UseHubMobileShellOptions {
  streamScrollRef: RefObject<HTMLDivElement | null>;
  localSessions: ChatSession[];
  onRestoreSession: (session: ChatSession) => void;
}

/**
 * Mobile shell glue for AgentHubWorkspace:
 * - Phone breakpoint detection (<768px) for Claude/ChatGPT single-capsule & pinned composer layout.
 * - Floating Scroll-to-Bottom FAB visibility based on streamScrollRef distance from bottom.
 * - Full-screen Voice Orb modal state.
 * - Listening to RESTORE_ORACLE_CHAT_EVENT dispatched by MobileStudyDrawer.
 */
export function useHubMobileShell({
  streamScrollRef,
  localSessions,
  onRestoreSession,
}: UseHubMobileShellOptions) {
  const isPhone = useMediaQuery("(max-width: 767px)");
  const [voiceOrbOpen, setVoiceOrbOpen] = useState(false);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);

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
    const onRestore = (event: Event) => {
      const id = (event as CustomEvent<{ sessionId?: string }>).detail?.sessionId;
      if (id) restoreById(id);
    };
    window.addEventListener(RESTORE_ORACLE_CHAT_EVENT, onRestore);
    return () => window.removeEventListener(RESTORE_ORACLE_CHAT_EVENT, onRestore);
  }, [restoreById]);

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
    showScrollToBottom,
    scrollToBottom,
  };
}
