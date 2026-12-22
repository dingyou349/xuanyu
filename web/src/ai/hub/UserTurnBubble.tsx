import { useEffect, useRef, useState, type TouchEvent as ReactTouchEvent } from "react";
import { Check, Copy, GitBranch, Pencil, RotateCcw, Send, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { ChatMessage } from "../../aiModelService";
import { haptic } from "../../mobile/mobileHaptics";
import type { UserProfile } from "../../profile/profileManager";
import styles from "./agent-hub.module.css";

export interface UserTurnBubbleProps {
  turnId: string;
  query: string;
  partnerProfile: UserProfile | null;
  busy: boolean;
  copied: boolean;
  msg?: ChatMessage;
  userMsg?: ChatMessage;
  editRequested?: boolean;
  onEditRequestHandled?: () => void;
  onLongPress?: () => void;
  onCopy: () => void;
  onEditAndResend?: (turnId: string, nextPrompt: string) => void;
  onRewindTurn?: (turnId: string) => void;
  onForkFromTurn?: (id: string) => void;
}

/**
 * ChatGPT / LibreChat style right-aligned soft pill user message
 * with inline Edit & Resend, copy, rewind, and branch actions.
 */
export function UserTurnBubble({
  turnId,
  query,
  partnerProfile,
  busy,
  copied,
  msg,
  userMsg,
  editRequested = false,
  onEditRequestHandled,
  onLongPress,
  onCopy,
  onEditAndResend,
  onRewindTurn,
  onForkFromTurn,
}: UserTurnBubbleProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(query);
  const pressTimerRef = useRef<number | null>(null);
  const pressOriginRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!editRequested) return;
    setDraft(query);
    setEditing(true);
    onEditRequestHandled?.();
  }, [editRequested, onEditRequestHandled, query]);

  const cancelLongPress = () => {
    if (pressTimerRef.current !== null) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    pressOriginRef.current = null;
  };

  useEffect(() => cancelLongPress, []);

  const handleTouchStart = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (!onLongPress || event.touches.length !== 1) return;
    const t = event.touches[0];
    if (!t) return;
    cancelLongPress();
    pressOriginRef.current = { x: t.clientX, y: t.clientY };
    pressTimerRef.current = window.setTimeout(() => {
      pressTimerRef.current = null;
      haptic("selection");
      onLongPress();
    }, 440);
  };

  const handleTouchMove = (event: ReactTouchEvent<HTMLDivElement>) => {
    const origin = pressOriginRef.current;
    const t = event.touches[0];
    if (!origin || !t) return;
    if (Math.hypot(t.clientX - origin.x, t.clientY - origin.y) > 10) {
      cancelLongPress();
    }
  };

  const handleCommitEdit = () => {
    const clean = draft.trim();
    if (!clean || !onEditAndResend) return;
    setEditing(false);
    onEditAndResend(turnId, clean);
  };

  if (editing) {
    return (
      <div className={styles.userBubbleWrap}>
        <div className="w-full max-w-xl rounded-2xl border border-xy-hairline-strong bg-xy-surface-raised p-3">
          <Textarea
            autoFocus
            rows={3}
            aria-label="编辑提问内容"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setEditing(false);
                setDraft(query);
              } else if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                handleCommitEdit();
              }
            }}
          />
          <div className="mt-2 flex items-center justify-end gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => {
                setEditing(false);
                setDraft(query);
              }}
            >
              <X className="size-3.5" aria-hidden="true" />
              <span>取消</span>
            </Button>
            <Button
              type="button"
              variant="default"
              size="xs"
              disabled={busy || !draft.trim()}
              onClick={handleCommitEdit}
            >
              <Send className="size-3.5" aria-hidden="true" />
              <span>保存并发送</span>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.userBubbleWrap}>
      <div
        className={styles.userBubble}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={cancelLongPress}
        onTouchCancel={cancelLongPress}
        onContextMenu={(event) => {
          if (onLongPress && typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches) {
            event.preventDefault();
            onLongPress();
          }
        }}
      >
        {query}
      </div>
      <div className={styles.userMetaRow}>
        {partnerProfile ? (
          <Badge variant="outline" size="xs">
            合盘：{partnerProfile.name}
          </Badge>
        ) : null}
        {onEditAndResend ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            motionPreset="none"
            aria-label="编辑并重新提问"
            title="编辑并重新提问"
            disabled={busy}
            onClick={() => {
              setDraft(query);
              setEditing(true);
            }}
          >
            <Pencil className="size-3" aria-hidden="true" />
          </Button>
        ) : null}
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          motionPreset="none"
          aria-label="复制提问"
          title="复制提问"
          onClick={onCopy}
        >
          {copied ? (
            <Check className="size-3 text-xy-accent" aria-hidden="true" />
          ) : (
            <Copy className="size-3" aria-hidden="true" />
          )}
        </Button>
        {onRewindTurn ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            motionPreset="none"
            aria-label="回退到此消息"
            title="回退到此消息"
            disabled={busy}
            onClick={() => onRewindTurn(turnId)}
          >
            <RotateCcw className="size-3" aria-hidden="true" />
          </Button>
        ) : null}
        {onForkFromTurn && msg?.rewriteOf ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            motionPreset="none"
            aria-label="从此消息创建分支"
            title="从原稿创建分支"
            disabled={busy}
            onClick={() => onForkFromTurn(msg.rewriteOf!)}
          >
            <GitBranch className="size-3" aria-hidden="true" />
          </Button>
        ) : null}
        {onForkFromTurn && msg && userMsg ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            motionPreset="none"
            aria-label="从此提问创建分支"
            title="从此提问创建分支"
            disabled={busy}
            onClick={() => onForkFromTurn(userMsg.id)}
          >
            <GitBranch className="size-3" aria-hidden="true" />
          </Button>
        ) : null}
      </div>
    </div>
  );
}
