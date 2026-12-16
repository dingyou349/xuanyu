import type { ReactNode } from "react";
import { cva } from "class-variance-authority";
import { cn } from "../../design/cn";

export type StudioDeltaTone =
  | "accent"
  | "shift"
  | "angular"
  | "sect"
  | "auspicious"
  | "caution"
  | "warn"
  | "neutral";

const deltaBadgeVariants = cva(
  "xy-delta-badge inline-flex items-center gap-[3px] whitespace-nowrap rounded-codex border px-1.5 py-px text-[11px] leading-[1.4] tabular-nums",
  {
    variants: {
      tone: {
        accent:
          "border-[color-mix(in_srgb,var(--xy-accent)_36%,transparent)] bg-xy-accent-soft font-semibold text-xy-accent",
        shift:
          "border-[color-mix(in_srgb,var(--xy-accent)_36%,transparent)] bg-xy-accent-soft font-semibold text-xy-accent",
        angular:
          "border-[color-mix(in_srgb,var(--xy-gold)_44%,transparent)] bg-[color-mix(in_srgb,var(--xy-gold)_12%,transparent)] font-semibold text-xy-gold",
        sect:
          "border-[color-mix(in_srgb,var(--xy-gold)_44%,transparent)] bg-[color-mix(in_srgb,var(--xy-gold)_12%,transparent)] font-semibold text-xy-gold",
        auspicious:
          "border-[color-mix(in_srgb,var(--xy-success)_40%,transparent)] bg-[color-mix(in_srgb,var(--xy-success)_12%,transparent)] font-semibold text-xy-success",
        caution:
          "border-[color-mix(in_srgb,var(--xy-warning)_42%,transparent)] bg-[color-mix(in_srgb,var(--xy-warning)_12%,transparent)] font-semibold text-xy-warning",
        warn:
          "border-[color-mix(in_srgb,var(--xy-seal)_44%,transparent)] bg-[color-mix(in_srgb,var(--xy-seal)_12%,transparent)] font-semibold text-xy-seal",
        neutral: "border-xy-border bg-xy-surface-sunken font-medium text-xy-text-muted",
      },
    },
    defaultVariants: {
      tone: "neutral",
    },
  },
);

export function StudioDeltaBadge({
  children,
  tone = "neutral",
  title,
  className,
}: {
  children: ReactNode;
  tone?: StudioDeltaTone;
  title?: string;
  className?: string;
}) {
  return (
    <span className={cn(deltaBadgeVariants({ tone }), className)} data-tone={tone} title={title}>
      {children}
    </span>
  );
}
