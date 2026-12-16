import type { ReactNode } from "react";
import { cva } from "class-variance-authority";
import { Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "../../design/cn";
import { useEscapeKey } from "../../hooks/useEscapeKey";

export type InspectorBadgeTone = "neutral" | "accent" | "cinnabar" | "bronze" | "safe" | "warn";

export interface InspectorBadgeItem {
  key?: string;
  label: ReactNode;
  tone?: InspectorBadgeTone;
}

export interface InspectorMetricItem {
  key?: string;
  label: ReactNode;
  value: ReactNode;
}

const inspectorPillVariants = cva(
  "xy-inspector-pill inline-flex items-center gap-1 rounded-codex border px-[7px] py-[2px] text-[11.5px] leading-[1.35]",
  {
    variants: {
      tone: {
        neutral: "border-xy-hairline bg-transparent font-medium text-xy-text-secondary",
        accent:
          "is-accent border-[color-mix(in_srgb,var(--xy-accent)_40%,transparent)] bg-xy-accent-soft font-semibold text-xy-accent",
        cinnabar:
          "is-cinnabar border-xy-hairline bg-transparent font-medium text-xy-seal",
        warn:
          "is-warn border-xy-hairline bg-transparent font-medium text-xy-seal",
        bronze:
          "is-bronze border-xy-hairline bg-transparent font-medium text-xy-text-secondary",
        safe:
          "is-safe border-xy-hairline bg-transparent font-medium text-xy-text-secondary",
      },
    },
    defaultVariants: {
      tone: "neutral",
    },
  },
);

export function StudioInspectorMetrics({
  metrics,
  telemetry = false,
  className,
}: {
  metrics: readonly InspectorMetricItem[];
  telemetry?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("xy-inspector-metrics grid grid-cols-2 gap-x-4 gap-y-1", className)}>
      {metrics.map((metric, index) => (
        <div
          key={metric.key ?? (typeof metric.label === "string" ? metric.label : index)}
          className="xy-inspector-metric flex min-w-0 flex-col gap-0.5 border-b border-xy-hairline bg-transparent px-0.5 py-1.5"
        >
          <span className="xy-inspector-metric-k whitespace-nowrap text-[11px] text-xy-text-muted">
            {metric.label}
          </span>
          <strong
            className={cn(
              "xy-inspector-metric-v wrap-anywhere text-[12.5px] font-semibold text-xy-text",
              telemetry && "xy-telemetry-num",
            )}
          >
            {metric.value}
          </strong>
        </div>
      ))}
    </div>
  );
}

export interface StudioInspectorCardProps {
  as?: "article" | "section";
  testId?: string;
  ariaLabel?: string;
  eyebrow?: ReactNode;
  leading?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  badges?: readonly InspectorBadgeItem[];
  customBadges?: ReactNode;
  metrics?: readonly InspectorMetricItem[];
  children?: ReactNode;
  actions?: ReactNode;
  askAi?: {
    label: string;
    onClick: () => void;
  };
  onClose?: () => void;
  closeLabel?: string;
  className?: string;
}

/**
 * Unified interactive detail inspector card shared by Astrology, ZiWei, QiZheng,
 * Vedic, and Da Liu Ren studios when a chart star/palace/branch is selected.
 */
export function StudioInspectorCard({
  as = "article",
  testId,
  ariaLabel,
  eyebrow,
  leading,
  title,
  subtitle,
  badges,
  customBadges,
  metrics,
  children,
  actions,
  askAi,
  onClose,
  closeLabel = "关闭精判卡",
  className,
}: StudioInspectorCardProps) {
  const Root = as;
  const hasFooter = Boolean(actions || askAi);

  useEscapeKey(
    Boolean(onClose),
    () => {
      if (document.querySelector('[role="dialog"]:not([hidden]):not([aria-hidden="true"]), [role="alertdialog"]:not([hidden]):not([aria-hidden="true"])')) {
        return;
      }
      onClose?.();
    },
    { ignoreDefaultPrevented: true },
  );

  return (
    <Root
      className={cn(
        "xy-inspector-card flex flex-col gap-2.5 rounded-md border border-xy-hairline bg-xy-surface px-3.5 py-3 text-xy-text",
        className,
      )}
      data-testid={testId}
      aria-label={ariaLabel}
    >
      <header className="xy-inspector-head flex items-start justify-between gap-2.5">
        <div className="xy-inspector-title-wrap flex min-w-0 items-center gap-2">
          {leading}
          <div className="xy-inspector-title-copy flex min-w-0 flex-col gap-0.5">
            {eyebrow ? (
              <span className="xy-inspector-eyebrow text-[11px] font-semibold tracking-[0.04em] text-xy-accent">
                {eyebrow}
              </span>
            ) : null}
            <h3 className="xy-inspector-title m-0 flex flex-wrap items-baseline gap-1.5 font-serif text-[15px] font-semibold leading-[1.3] text-xy-text">
              <span>{title}</span>
              {subtitle ? (
                <small className="xy-inspector-subtitle font-sans text-xs font-normal text-xy-text-muted">
                  {subtitle}
                </small>
              ) : null}
            </h3>
          </div>
        </div>
        {onClose ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={closeLabel}
            onClick={onClose}
          >
            <X size={14} aria-hidden="true" />
          </Button>
        ) : null}
      </header>

      {customBadges ? (
        <div className="xy-inspector-badges flex flex-wrap gap-[5px]">{customBadges}</div>
      ) : badges && badges.length > 0 ? (
        <div className="xy-inspector-badges flex flex-wrap gap-[5px]">
          {badges.map((badge, index) => (
            <span
              key={badge.key ?? index}
              className={inspectorPillVariants({ tone: badge.tone ?? "neutral" })}
            >
              {badge.label}
            </span>
          ))}
        </div>
      ) : null}

      {metrics && metrics.length > 0 ? <StudioInspectorMetrics metrics={metrics} /> : null}

      {children ? (
        <div className="xy-inspector-body flex flex-col gap-2 text-[13px] leading-[1.6] text-xy-text-secondary">
          {children}
        </div>
      ) : null}

      {hasFooter ? (
        <div className="xy-inspector-actions flex flex-wrap items-center justify-end gap-1.5 border-t border-xy-border pt-2">
          {actions}
          {askAi ? (
            <Button type="button" size="xs" variant="secondary" onClick={askAi.onClick}>
              <Sparkles size={13} aria-hidden="true" />
              <span>{askAi.label}</span>
            </Button>
          ) : null}
        </div>
      ) : null}
    </Root>
  );
}
