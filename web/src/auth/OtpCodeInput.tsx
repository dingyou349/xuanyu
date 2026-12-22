import { RotateCcw } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { Input } from "../components/ui/input";
import "./auth-surface.css";

export const OTP_SLOTS = [0, 1, 2, 3, 4, 5] as const;

export function maskChinaMobile(phone11: string): string {
  const digits = phone11.replace(/[^0-9]/g, "");
  if (digits.length === 11) {
    return `${digits.slice(0, 3)}****${digits.slice(7)}`;
  }
  return digits;
}

export interface OtpCodeInputProps {
  id: string;
  name: string;
  ariaLabel?: string;
  value: string;
  disabled: boolean;
  verifying?: boolean;
  error?: string;
  errorSeq?: number;
  describedBy?: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  autoFocus?: boolean;
  size?: "md" | "lg";
  animateReveal?: boolean;
  onChange: (digits: string) => void;
  onComplete?: (digits: string) => void;
  onClear?: () => void;
}

export function OtpCodeInput({
  id,
  name,
  ariaLabel,
  value,
  disabled,
  verifying = false,
  error,
  errorSeq = 0,
  describedBy,
  inputRef,
  autoFocus = false,
  size = "md",
  animateReveal = false,
  onChange,
  onComplete,
  onClear,
}: OtpCodeInputProps) {
  const [focused, setFocused] = useState(false);
  const [shaking, setShaking] = useState(false);
  const internalRef = useRef<HTMLInputElement>(null);
  const resolvedRef = inputRef ?? internalRef;
  const lastErrorKey = useRef("");

  useEffect(() => {
    if (!autoFocus || disabled) return;
    resolvedRef.current?.focus();
  }, [autoFocus, disabled, resolvedRef]);

  useLayoutEffect(() => {
    const key = error ? `${errorSeq}:${error}` : "";
    if (key && key !== lastErrorKey.current) {
      lastErrorKey.current = key;
      setShaking(true);
      if (!disabled) {
        const el = resolvedRef.current;
        if (el) {
          el.focus();
          const end = el.value.length;
          try {
            el.setSelectionRange(end, end);
          } catch {
            /* Ignore selection range errors on unsupported inputs */
          }
        }
      }
    } else if (!key) {
      lastErrorKey.current = "";
      setShaking(false);
    }
  }, [error, errorSeq, disabled, resolvedRef]);

  const activeSlot = Math.min(value.length, 5);
  const showClear = Boolean(error && value.length > 0 && !disabled && !verifying);

  return (
    <div className="xy-otp-input-wrap">
      <div
        className={[
          "xy-otp-stage",
          size === "lg" ? "is-lg" : "",
          error ? "is-invalid" : "",
          verifying ? "is-verifying" : "",
          disabled && !verifying ? "is-disabled" : "",
        ].filter(Boolean).join(" ")}
      >
        <Input
          ref={resolvedRef}
          id={id}
          name={name}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          enterKeyHint="done"
          maxLength={6}
          spellCheck={false}
          value={value}
          required
          disabled={disabled}
          aria-label={ariaLabel}
          className="xy-otp-native-input h-full min-h-0 border-0 bg-transparent p-0 text-transparent caret-transparent shadow-none focus-visible:border-0 focus-visible:ring-0 aria-invalid:border-0 aria-invalid:ring-0"
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(event) => {
            const digits = event.target.value.replace(/[^0-9]/g, "").slice(0, 6);
            const changed = digits !== value;
            onChange(digits);
            if (changed && digits.length === 6) {
              onComplete?.(digits);
            }
          }}
        />
        <div
          className={[
            "xy-otp-boxes",
            animateReveal ? "is-entering" : "",
            shaking ? "is-shaking" : "",
          ].filter(Boolean).join(" ")}
          aria-hidden="true"
          onAnimationEnd={(event) => {
            if (event.animationName === "xy-otp-shake") setShaking(false);
          }}
        >
          {OTP_SLOTS.map((slot) => {
            const char = value[slot] ?? "";
            const isActive = focused && !disabled && !verifying && slot === activeSlot;
            return (
              <span
                key={slot}
                style={{ "--xy-otp-idx": slot } as CSSProperties}
                className={`xy-otp-cell ${char ? "is-filled" : ""} ${isActive ? "is-active" : ""}`.trim()}
              >
                {char ? (
                  <span key={`${slot}:${char}`} className="xy-otp-digit">
                    {char}
                  </span>
                ) : isActive ? (
                  <span className="xy-otp-caret" />
                ) : null}
              </span>
            );
          })}
        </div>
      </div>
      {showClear && (
        <div className="xy-otp-utility-row">
          <button
            type="button"
            data-slot="otp-clear"
            className="xy-otp-clear-btn"
            onClick={() => {
              onChange("");
              onClear?.();
              resolvedRef.current?.focus();
            }}
          >
            <RotateCcw className="size-3" aria-hidden="true" />
            <span>清空重输</span>
          </button>
        </div>
      )}
    </div>
  );
}
