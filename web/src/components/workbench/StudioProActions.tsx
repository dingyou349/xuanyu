import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, Sparkles } from "lucide-react";
import { ActionFeedbackButton } from "@/components/ui/action-feedback-button";
import { requestQuickAsk } from "../../ai/quickAskBridge";
import { StudioActionButton } from "./StudioCommandBar";
import { useWorkbenchChrome, useIsEmbeddedPreview } from "./WorkbenchChromeContext";

export interface StudioProActionsProps {
  /** Produce a structured plain-text summary for one-click professional clipboard copy. */
  getSummaryText?: () => string | null | undefined;
  copyLabel?: string;
  /** Optional quick-ask prompt handed directly to LingShu AI with current snapshot context. */
  aiPrompt?: string;
  aiLabel?: string;
  onAskAi?: () => void;
  compact?: boolean;
  disabled?: boolean;
}

/**
 * Shared command-bar action pair for professional studios:
 * 1) One-click copy structured chart summary
 * 2) Direct handoff to LingShu AI with current calculation snapshot
 */
export function StudioProActions({
  getSummaryText,
  copyLabel = "复制摘要",
  aiPrompt,
  aiLabel = "问灵枢",
  onAskAi,
  compact = false,
  disabled = false,
}: StudioProActionsProps) {
  const chrome = useWorkbenchChrome();
  const isEmbeddedPreview = useIsEmbeddedPreview();
  const hideDuplicateDesktopAi = Boolean((chrome?.isDesktop && chrome.canAskAi) || isEmbeddedPreview);
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
  }, []);

  const handleCopy = useCallback(async () => {
    if (!getSummaryText) return;
    const text = getSummaryText()?.trim();
    if (!text) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const area = document.createElement("textarea");
        area.value = text;
        area.setAttribute("readonly", "");
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        document.execCommand("copy");
        document.body.removeChild(area);
      }
      setCopied(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard permission denied — fail silently without breaking studio */
    }
  }, [getSummaryText]);

  const handleAsk = useCallback(() => {
    if (onAskAi) {
      onAskAi();
      return;
    }
    requestQuickAsk({ prompt: aiPrompt, origin: "workbench" });
  }, [onAskAi, aiPrompt]);

  return (
    <>
      {getSummaryText ? (
        <ActionFeedbackButton
          type="button"
          size="sm"
          variant="ghost"
          confirmedVariant="secondary"
          confirmed={copied}
          disabled={disabled}
          compact={compact}
          onClick={() => void handleCopy()}
          title="复制当前盘面的专业盘面摘要"
          aria-label={copied ? "已复制专业摘要" : "复制当前盘面专业摘要"}
          className="xy-studio-action-btn"
          icon={<Copy size={14} aria-hidden="true" />}
          label={copyLabel}
          confirmedIcon={<Check size={14} aria-hidden="true" />}
          confirmedLabel="已复制"
        />
      ) : null}
      {!hideDuplicateDesktopAi && (onAskAi || aiPrompt !== undefined) ? (
        <StudioActionButton
          onClick={handleAsk}
          disabled={disabled}
          title="带当前盘面数据向灵枢 AI 深度追问"
          ariaLabel={aiLabel}
        >
          <Sparkles size={14} aria-hidden="true" />
          {!compact ? <span>{aiLabel}</span> : null}
        </StudioActionButton>
      ) : null}
    </>
  );
}
