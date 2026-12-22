import { useCallback, useEffect, useRef, type TouchEvent as ReactTouchEvent } from "react";
import { Check, Copy, ImageDown, RefreshCw, TextSelect } from "lucide-react";
import { Button } from "@/components/ui/button";
import { hasJournalSourceKey, saveJournalEntry } from "../../companion/observationJournalStore";
import { haptic } from "../../mobile/mobileHaptics";
import type { UserProfile } from "../../profile/profileManager";
import type { AgentConversationTurn } from "../agent/types";
import { AiVoiceReadAloudControl } from "../voice/AiVoiceReadAloudControl";
import { MobileMessageActionSheet, type MobileMessageActionTarget } from "./MobileMessageActionSheet";
import { MobileSharePosterSheet } from "./MobileSharePosterSheet";
import { SaveTurnToJournalButton } from "./SaveTurnToJournalButton";
import { TurnOverflowMenu } from "./TurnOverflowMenu";
import styles from "./agent-hub.module.css";

export function useLongPressAssistantTrigger(onTrigger: (turn: AgentConversationTurn) => void) {
  const timerRef = useRef<number | null>(null);
  const originRef = useRef<{ x: number; y: number } | null>(null);

  const cancel = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    originRef.current = null;
  }, []);

  useEffect(() => cancel, [cancel]);

  const bindTouch = useCallback(
    (turn: AgentConversationTurn) => ({
      onTouchStart: (event: ReactTouchEvent<HTMLDivElement>) => {
        if (event.touches.length !== 1 || turn.status === "streaming") return;
        const target = event.target;
        if (target instanceof Element && target.closest("button, a, input, textarea")) return;
        const t = event.touches[0];
        if (!t) return;
        cancel();
        originRef.current = { x: t.clientX, y: t.clientY };
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null;
          haptic("selection");
          onTrigger(turn);
        }, 480);
      },
      onTouchMove: (event: ReactTouchEvent<HTMLDivElement>) => {
        const origin = originRef.current;
        const t = event.touches[0];
        if (!origin || !t) return;
        if (Math.hypot(t.clientX - origin.x, t.clientY - origin.y) > 10) cancel();
      },
      onTouchEnd: cancel,
      onTouchCancel: cancel,
    }),
    [cancel, onTrigger],
  );

  return { bindTouch };
}

export interface TurnAssistantActionBarProps {
  turn: AgentConversationTurn;
  plainReplyText: string;
  isCopied: boolean;
  busy: boolean;
  selfProfile: UserProfile | null;
  msgId?: string;
  onCopy: () => void;
  onRetry: () => void;
  onOpenSnippets: () => void;
  onOpenPoster: () => void;
  onForkFromTurn?: (turnId: string) => void;
  onCompareTurn?: (query: string) => void;
  onReviewMessage?: (msgId: string) => void;
}

export function TurnAssistantActionBar({
  turn,
  plainReplyText,
  isCopied,
  busy,
  selfProfile,
  msgId,
  onCopy,
  onRetry,
  onOpenSnippets,
  onOpenPoster,
  onForkFromTurn,
  onCompareTurn,
  onReviewMessage,
}: TurnAssistantActionBarProps) {
  return (
    <div className={styles.actionRow} data-prevent-edge-drawer="true">
      <Button
        type="button"
        variant="ghost"
        size="xs"
        motionPreset="none"
        className={styles.turnActionBtn}
        aria-label={isCopied ? "已复制回答" : "复制回答"}
        title={isCopied ? "已复制" : "复制"}
        onClick={onCopy}
      >
        {isCopied ? <Check className="size-3.5 text-xy-accent" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
        <span>{isCopied ? "已复制" : "复制"}</span>
      </Button>
      <AiVoiceReadAloudControl text={plainReplyText} disabled={busy} />
      <SaveTurnToJournalButton turnId={turn.id} query={turn.query} replyText={plainReplyText} profileId={selfProfile?.id} />
      <Button
        type="button"
        variant="ghost"
        size="xs"
        motionPreset="none"
        className={styles.turnActionBtn}
        aria-label="选择片段引用追问"
        title="选段复制或引用追问"
        onClick={() => {
          haptic("selection");
          onOpenSnippets();
        }}
      >
        <TextSelect className="size-3.5" aria-hidden="true" />
        <span>选段</span>
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="xs"
        motionPreset="none"
        className={styles.turnActionBtn}
        aria-label="生成分享长图"
        title="生成玄语东方长图卡片"
        onClick={() => {
          haptic("selection");
          onOpenPoster();
        }}
      >
        <ImageDown className="size-3.5" aria-hidden="true" />
        <span>长图</span>
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="xs"
        motionPreset="none"
        className={styles.turnActionBtn}
        aria-label="重新生成回答"
        title="重新生成"
        disabled={busy}
        onClick={onRetry}
      >
        <RefreshCw className="size-3.5" aria-hidden="true" />
        <span>重试</span>
      </Button>
      <TurnOverflowMenu
        turnId={turn.id}
        query={turn.query}
        replyText={plainReplyText}
        selfProfile={selfProfile}
        msgId={msgId}
        busy={busy}
        onForkFromTurn={onForkFromTurn}
        onCompareTurn={onCompareTurn}
        onReviewMessage={onReviewMessage}
      />
    </div>
  );
}

export interface MobileTurnOverlaysProps {
  sheetTarget: MobileMessageActionTarget | null;
  posterTurn: AgentConversationTurn | null;
  selfProfile: UserProfile | null;
  busy: boolean;
  onCloseSheet: () => void;
  onClosePoster: () => void;
  onOpenPoster: (turn: AgentConversationTurn) => void;
  onEditUserTurn: (turnId: string) => void;
  onCopyText: (turnId: string, text: string, notice?: string) => void;
  onRewindTurn?: (turnId: string) => void;
  onForkFromTurn?: (turnId: string) => void;
  onRetryTurn: (turnId: string, query: string) => void;
  onQuoteSnippet?: (snippet: string) => void;
  onActionFeedback?: (message: string) => void;
}

export function MobileTurnOverlays({
  sheetTarget,
  posterTurn,
  selfProfile,
  busy,
  onCloseSheet,
  onClosePoster,
  onOpenPoster,
  onEditUserTurn,
  onCopyText,
  onRewindTurn,
  onForkFromTurn,
  onRetryTurn,
  onQuoteSnippet,
  onActionFeedback,
}: MobileTurnOverlaysProps) {
  const handleSaveJournal = (turn: AgentConversationTurn) => {
    const sourceKey = `ai-turn:${turn.id}`;
    if (hasJournalSourceKey(sourceKey)) {
      onActionFeedback?.("该轮解读已存入观象手账");
      return;
    }
    const cleanReply = (turn.markdown || "")
      .replace(/[#>*`]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    saveJournalEntry({
      sourceKey,
      profileId: selfProfile?.id,
      source: "ai_turn",
      title: turn.query.trim().slice(0, 48) || "问策解盘摘要",
      summary: cleanReply.slice(0, 260),
      prompt: turn.query.trim(),
    });
    onActionFeedback?.("已记入观象手账");
  };

  return (
    <>
      <MobileMessageActionSheet
        target={sheetTarget}
        busy={busy}
        onClose={onCloseSheet}
        onCopyText={(text, notice) => {
          onCopyText(sheetTarget?.turn.id ?? "copy", text, notice);
        }}
        onEditUserTurn={(turn) => onEditUserTurn(turn.id)}
        onRewindTurn={onRewindTurn}
        onForkTurn={onForkFromTurn}
        onRetryTurn={(turn) => onRetryTurn(turn.id, turn.query)}
        onQuoteSnippet={onQuoteSnippet}
        onSharePoster={onOpenPoster}
        onSaveJournal={handleSaveJournal}
      />

      <MobileSharePosterSheet
        turn={posterTurn}
        selfProfile={selfProfile}
        onClose={onClosePoster}
        onShared={(message) => onActionFeedback?.(message)}
      />
    </>
  );
}
