import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Compass, SlidersHorizontal, X } from "lucide-react";
import { dispatchOracleAsk } from "../../ai/oracleBridge";
import { readDefaultStudioViewMode, writeDefaultStudioViewMode, type StudioViewMode } from "../../hooks/useStudioPreferences";
import { OnboardingBirthProfileStep } from "./OnboardingBirthProfileStep";
import {
  clampOnboardingStep,
  clearPendingReopenStep,
  hasPendingReopenOnboarding,
  ONBOARDING_WELCOME_STORAGE_KEY,
  peekPendingReopenStep,
  REOPEN_ONBOARDING_EVENT,
  requestReopenOnboarding,
  shouldAutoShowOnboarding,
  type OnboardingStep,
} from "./onboardingSignal";
import { useOnboardingBirthForm } from "./useOnboardingBirthForm";
import "./onboarding-welcome.css";

export {
  ONBOARDING_WELCOME_STORAGE_KEY,
  REOPEN_ONBOARDING_EVENT,
  requestReopenOnboarding,
  shouldAutoShowOnboarding,
  type OnboardingStep,
};

function markOnboardingStatus(status: "completed" | "skipped"): void {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(ONBOARDING_WELCOME_STORAGE_KEY, status); } catch { /* ignore */ }
}

export interface OnboardingWelcomeFlowProps {
  onSelectTechnique: (kind: string, menu?: string, subtab?: string) => void;
  onSwitchToOracle?: () => void;
  onFocusDial?: () => void;
  onVisibilityChange?: (open: boolean) => void;
}

/**
 * Non-blocking 3-step onboarding card inside `#home` DualCoreObservatory:
 * Step 1: Identity & plain/pro preference
 * Step 2: 30s quick birth profile / smart one-line parse
 * Step 3: Plain-language intent launch
 */
export function OnboardingWelcomeFlow({
  onSelectTechnique, onSwitchToOracle, onFocusDial, onVisibilityChange,
}: OnboardingWelcomeFlowProps) {
  const [open, setOpen] = useState<boolean>(() => hasPendingReopenOnboarding() || shouldAutoShowOnboarding());
  const [step, setStep] = useState<OnboardingStep>(() => {
    const next = peekPendingReopenStep();
    clearPendingReopenStep();
    return next ?? 1;
  });
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cardRef = useRef<HTMLElement>(null);
  const dismissedRef = useRef(false);
  const pressedOutsideRef = useRef(false);
  const [viewModeChoice, setViewModeChoice] = useState<StudioViewMode>(() => readDefaultStudioViewMode());

  const handleProfileSaved = useCallback(() => setStep(3), []);
  const birthForm = useOnboardingBirthForm(handleProfileSaved);
  const { clearFormError } = birthForm;

  useEffect(() => { onVisibilityChange?.(open); }, [open, onVisibilityChange]);
  useEffect(() => { if (open && cardRef.current) cardRef.current.scrollTop = 0; }, [open, step]);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const handleReopen = (event: Event) => {
      const detail = (event as CustomEvent<{ step?: unknown }>).detail;
      clearPendingReopenStep();
      setStep(clampOnboardingStep(detail?.step));
      clearFormError();
      setOpen(true);
    };
    window.addEventListener(REOPEN_ONBOARDING_EVENT, handleReopen);
    return () => window.removeEventListener(REOPEN_ONBOARDING_EVENT, handleReopen);
  }, [clearFormError]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    dismissedRef.current = false;
    if (typeof dialog.showModal === "function") { if (!dialog.open) dialog.showModal(); }
    else dialog.setAttribute("open", "");
    return () => { if (typeof dialog.close === "function" && dialog.open) dialog.close(); };
  }, [open]);

  const dismissSkipped = useCallback(() => { dismissedRef.current = true; markOnboardingStatus("skipped"); setOpen(false); }, []);
  const dismissCompleted = useCallback(() => { dismissedRef.current = true; markOnboardingStatus("completed"); setOpen(false); }, []);

  useEffect(() => {
    if (!open || typeof window === "undefined") return undefined;
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === "Escape" && typeof dialogRef.current?.showModal !== "function") { e.preventDefault(); dismissSkipped(); } };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, dismissSkipped]);

  const handleSelectIdentity = (mode: StudioViewMode) => {
    setViewModeChoice(mode);
    writeDefaultStudioViewMode(mode);
    setStep(2);
  };

  const handleIntentAction = (intent: "personality" | "annual" | "dial") => {
    dismissCompleted();
    if (intent === "personality") { onSelectTechnique("bazi", "bazi"); return; }
    if (intent === "annual") {
      dispatchOracleAsk({
        label: "今年流年运势",
        prompt: "请结合我的当前命盘与当下节气，用通俗白话为我解读今年的整体流年运势、事业财运重点与近期行动节奏。",
        technique: "bazi",
      });
      onSwitchToOracle?.();
      return;
    }
    onFocusDial?.();
  };

  const isOutsideDialog = (x: number, y: number, el: HTMLDialogElement) => {
    const r = el.getBoundingClientRect();
    return x < r.left || x > r.right || y < r.top || y > r.bottom;
  };
  const hasClosedBy = typeof HTMLDialogElement !== "undefined" && "closedBy" in HTMLDialogElement.prototype;
  if (!open) return null;

  return (
    <dialog
      ref={dialogRef} className="xy-onb-dialog" aria-label="新手 3 步引导"
      {...({ closedby: "any" } as Record<string, string>)}
      onCancel={(e) => { e.preventDefault(); dismissSkipped(); }}
      onClose={() => { if (!dismissedRef.current) dismissSkipped(); }}
      onPointerDown={(e) => { if (!hasClosedBy) pressedOutsideRef.current = isOutsideDialog(e.clientX, e.clientY, e.currentTarget); }}
      onPointerUp={(e) => { if (!hasClosedBy && pressedOutsideRef.current) { pressedOutsideRef.current = false; if (isOutsideDialog(e.clientX, e.clientY, e.currentTarget)) dismissSkipped(); } }}
    >
      <section ref={cardRef} className="xy-onb-card" role="region" aria-label="新手 3 步引导">
        <header className="xy-onb-head">
          <div className="xy-onb-step-meta">
            <span className="xy-onb-kicker xy-telemetry-num">初启引导 · 第 {step} / 3 步</span>
            <span className="xy-onb-dots" aria-hidden="true">
              {[1, 2, 3].map((idx) => (
                <span key={idx} className={`xy-onb-dot${step === idx ? " is-active" : step > idx ? " is-done" : ""}`} />
              ))}
            </span>
          </div>
          <button type="button" className="xy-onb-skip-btn" onClick={dismissSkipped} aria-label="跳过新手引导">
            <span>跳过</span>
            <X size={14} aria-hidden="true" />
          </button>
        </header>

        {step === 1 && (
          <div className="xy-onb-body">
            <h3 className="xy-onb-title">选择你的观象与解读风格</h3>
            <p className="xy-onb-desc">玄语 29 门术数排盘与历典可离线直接使用。先选一种适合你的表达口吻，之后随时可改：</p>
            <div className="xy-onb-choice-grid">
              {([
                ["plain", "初探入门 · 白话解读", "简明易懂", "全站默认简明盘面与白话要点，复杂术语附轻量释义，快速看懂核心结论。"],
                ["pro", "专业研盘 · 原始术语", "完整历算", "直入完整干支、星曜、四化与飞星原始工作台，保留专业天文历算读数。"],
              ] as const).map(([mode, title, caption, desc]) => (
                <button key={mode} type="button" className={`xy-onb-choice-card${viewModeChoice === mode ? " is-selected" : ""}`} onClick={() => handleSelectIdentity(mode)}>
                  <span className="xy-onb-choice-head">
                    <span className="xy-onb-choice-icon" aria-hidden="true">
                      {mode === "plain" ? <Compass size={16} /> : <SlidersHorizontal size={16} />}
                    </span>
                    <span className="xy-onb-choice-titles">
                      <strong className="xy-onb-choice-title">{title}</strong>
                      <span className="xy-onb-choice-caption">{caption}</span>
                    </span>
                  </span>
                  <span className="xy-onb-choice-sub">{desc}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 2 && (
          <OnboardingBirthProfileStep
            form={birthForm}
            onBack={() => setStep(1)}
            onSkipToStep3={() => setStep(3)}
          />
        )}

        {step === 3 && (
          <div className="xy-onb-body">
            <h3 className="xy-onb-title">一切就绪，选一个方向直接开始</h3>
            <p className="xy-onb-desc">点任意卡片直达排盘或向灵枢发起首次问策，完成后此引导自动收起：</p>
            <div className="xy-onb-intent-list">
              {([
                ["personality", "看看我的性格与天赋", "直接用当前档案排八字命盘，先看简明人格与五行喜忌"],
                ["annual", "今年流年运势怎样", "把当前命盘与时令交给灵枢问策，获取重点流年解析"],
                ["dial", "先玩转 24 节气星台", "留在浑天仪，点按节气扇区与二分二至感受实时天象"],
              ] as const).map(([intent, title, sub]) => (
                <button key={intent} type="button" className="xy-onb-intent-btn" onClick={() => handleIntentAction(intent)}>
                  <span className="xy-onb-intent-copy">
                    <strong className="xy-onb-intent-title">{title}</strong>
                    <span className="xy-onb-intent-sub">{sub}</span>
                  </span>
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              ))}
            </div>

            <div className="xy-onb-actions">
              <button type="button" className="xy-onb-btn-secondary" onClick={() => setStep(2)}>上一步</button>
              <button type="button" className="xy-onb-btn-primary" onClick={dismissCompleted}>完成引导</button>
            </div>
          </div>
        )}
      </section>
    </dialog>
  );
}
