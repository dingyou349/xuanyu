import * as React from "react";
import { Check } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { cn } from "@/design/cn";
import { PRESS_SPRING, toMotionSpring } from "@/design/motion";
import { Button, type buttonVariants } from "./button";
import type { VariantProps } from "class-variance-authority";

export interface ActionFeedbackButtonProps
  extends Omit<React.ComponentProps<typeof Button>, "children" | "variant"> {
  /** Whether the button is currently displaying the confirmed "done" state. */
  confirmed: boolean;
  /** Default idle icon & label. */
  icon?: React.ReactNode;
  label?: React.ReactNode;
  /** Confirmed state icon & label (defaults to Check icon + "已完成"). */
  confirmedIcon?: React.ReactNode;
  confirmedLabel?: React.ReactNode;
  /** Compact icon-only display (keeps aria-label accessible). */
  compact?: boolean;
  variant?: VariantProps<typeof buttonVariants>["variant"];
  confirmedVariant?: VariantProps<typeof buttonVariants>["variant"];
}

/**
 * Apple Liquid Confirmation Button ("融回去"):
 * Smoothly morphs between idle action and confirmed check state via `PRESS_SPRING`
 * (ω=16, ζ=0.60) without jarring layout width jumps.
 */
export function ActionFeedbackButton({
  confirmed,
  icon,
  label,
  confirmedIcon,
  confirmedLabel = "已完成",
  compact = false,
  variant = "outline",
  confirmedVariant = "secondary",
  className,
  ...buttonProps
}: ActionFeedbackButtonProps) {
  const spring = toMotionSpring(PRESS_SPRING);
  const autoAriaLabel =
    buttonProps["aria-label"] ??
    (confirmed
      ? typeof confirmedLabel === "string"
        ? confirmedLabel
        : undefined
      : typeof label === "string"
        ? label
        : undefined);

  return (
    <Button
      {...buttonProps}
      aria-label={autoAriaLabel}
      variant={confirmed ? confirmedVariant : variant}
      data-slot="action-feedback-button"
      data-confirmed={confirmed ? "true" : "false"}
      data-motion-spring="confirm-merge"
      className={cn("overflow-hidden", confirmed && "text-xy-accent border-xy-accent/55", className)}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {confirmed ? (
          <m.span
            key="confirmed"
            className="inline-flex items-center gap-1.5"
            initial={{ opacity: 0, scale: 0.84, y: 4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.86, y: -4 }}
            transition={spring}
          >
            {confirmedIcon ?? <Check size={14} aria-hidden="true" />}
            {!compact && confirmedLabel ? <span>{confirmedLabel}</span> : null}
          </m.span>
        ) : (
          <m.span
            key="idle"
            className="inline-flex items-center gap-1.5"
            initial={{ opacity: 0, scale: 0.86, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.84, y: 4 }}
            transition={spring}
          >
            {icon}
            {!compact && label ? <span>{label}</span> : null}
          </m.span>
        )}
      </AnimatePresence>
    </Button>
  );
}
