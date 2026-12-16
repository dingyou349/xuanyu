import { useEffect, useState } from "react";
import { TurnstileWidget } from "../components/TurnstileWidget";

const OVERLAY_OBSCURE_SELECTOR = [
  ".xy-responsive-dialog-overlay",
  ".xy-overlay-backdrop",
  ".modal-backdrop",
  ".ai-history-overlay",
  ".xy-oracle-popover-context",
  '[data-slot="dialog-overlay"]',
  '[data-slot="dialog-popup"]',
  '[data-slot="dialog-content"]',
  '[data-slot="drawer-popup"]',
].join(", ");

function hasBlockingOverlay(): boolean {
  if (typeof document === "undefined") return false;
  return Boolean(document.querySelector(OVERLAY_OBSCURE_SELECTOR));
}

export function TrialChallenge({
  siteKey,
  dailyLimit = 50,
  theme,
  obscured = false,
  onToken,
}: {
  siteKey: string;
  dailyLimit?: number;
  theme?: "light" | "dark";
  obscured?: boolean;
  onToken: (token: string | null) => void;
}) {
  const [domObscured, setDomObscured] = useState<boolean>(() => hasBlockingOverlay());

  useEffect(() => {
    setDomObscured(hasBlockingOverlay());
    if (typeof document === "undefined" || typeof MutationObserver === "undefined" || !document.body) {
      return undefined;
    }
    const syncOverlay = () => setDomObscured(hasBlockingOverlay());
    const observer = new MutationObserver(syncOverlay);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  const isObscured = obscured || domObscured;

  return (
    <div className="ai-trial-challenge" hidden={isObscured} aria-hidden={isObscured || undefined}>
      <p>
        免登录每日免费调用最多 {dailyLimit} 次（北京时间零点重置）；同一网络可能共用次数。每次发送都需要验证，单次内容最多 64000 个字符，回复长度也受限制。
      </p>
      <TurnstileWidget
        siteKey={siteKey}
        action="ai_trial"
        theme={theme}
        ariaLabel="试用人机验证"
        readyText="验证完成，可以发送。"
        onToken={onToken}
      />
    </div>
  );
}
