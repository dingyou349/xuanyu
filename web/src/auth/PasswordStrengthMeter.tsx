import { Check, Circle } from "lucide-react";
import { evaluatePasswordStrength } from "./useEmailAuth";
import "./auth-surface.css";

const TONE_CLASS: Record<number, string> = {
  0: "",
  1: "is-weak",
  2: "is-fair",
  3: "is-good",
  4: "is-strong",
};

export function PasswordStrengthMeter({ password }: { password: string }) {
  if (!password) return null;
  const result = evaluatePasswordStrength(password);
  const tone = TONE_CLASS[result.score] ?? "";

  return (
    <div className="xy-pw-meter" aria-live="polite">
      <div className="xy-pw-meter-top">
        <div className="xy-pw-bars" aria-hidden="true">
          {[1, 2, 3, 4].map((step) => (
            <span key={step} className={`xy-pw-bar ${result.score >= step ? tone : ""}`.trim()} />
          ))}
        </div>
        <span className={`xy-pw-label ${tone}`.trim()}>密码强度：{result.label}</span>
      </div>
      <div className="xy-pw-checks">
        <span className={`xy-pw-check ${result.checks.minLength ? "is-met" : ""}`.trim()}>
          {result.checks.minLength ? <Check className="size-3" aria-hidden="true" /> : <Circle className="size-2.5 opacity-60" aria-hidden="true" />}
          至少 8 位字符
        </span>
        <span className={`xy-pw-check ${result.checks.hasVariety ? "is-met" : ""}`.trim()}>
          {result.checks.hasVariety ? <Check className="size-3" aria-hidden="true" /> : <Circle className="size-2.5 opacity-60" aria-hidden="true" />}
          字母与数字或符号组合
        </span>
      </div>
    </div>
  );
}
