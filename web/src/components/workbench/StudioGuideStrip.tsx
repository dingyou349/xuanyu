import type { ReactNode } from "react";
import { cva } from "class-variance-authority";
import { cn } from "../../design/cn";

export interface StudioGuideStripProps {
  /** Technique or group name shown as the leading anchor. */
  eyebrow: string;
  /** Concise 1-line explanation of what this technique is for or what action to take next. */
  summary: ReactNode;
  /** Optional direct CTA button (e.g. "选择目标城市" / "一键起卦"). */
  action?: ReactNode;
  tone?: "neutral" | "prompt" | "caution";
  className?: string;
}

const guideStripVariants = cva(
  "xy-studio-guide-strip flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-md border px-3 py-[7px] text-xs leading-normal text-xy-text-secondary",
  {
    variants: {
      tone: {
        neutral: "border-xy-hairline bg-xy-surface",
        prompt:
          "border-[color-mix(in_srgb,var(--xy-accent)_34%,var(--xy-hairline))] bg-[color-mix(in_srgb,var(--xy-accent-soft)_55%,var(--xy-surface))]",
        caution:
          "border-[color-mix(in_srgb,var(--xy-seal)_38%,var(--xy-hairline))] bg-[color-mix(in_srgb,var(--xy-seal)_9%,var(--xy-surface))]",
      },
    },
    defaultVariants: {
      tone: "neutral",
    },
  },
);

const guideDotVariants = cva("size-[5px] shrink-0 rounded-full", {
  variants: {
    tone: {
      neutral: "bg-xy-accent",
      prompt: "bg-xy-accent",
      caution: "bg-xy-seal",
    },
  },
  defaultVariants: {
    tone: "neutral",
  },
});

/**
 * Compact 1-line purpose guide & default-state prompt mounted in StudioWorkspaceShell.masthead.
 */
export function StudioGuideStrip({
  eyebrow,
  summary,
  action,
  tone = "neutral",
  className,
}: StudioGuideStripProps) {
  return (
    <div
      className={cn(guideStripVariants({ tone }), className)}
      data-tone={tone}
      role={tone === "caution" ? "status" : undefined}
    >
      <div className="flex min-w-0 flex-[1_1_240px] flex-wrap items-baseline gap-x-2 gap-y-1.5">
        <span className="inline-flex items-center gap-[5px] whitespace-nowrap font-semibold text-xy-text">
          <span className={guideDotVariants({ tone })} aria-hidden="true" />
          <span>{eyebrow}</span>
        </span>
        <span>{summary}</span>
      </div>
      {action ? <div className="flex shrink-0 items-center gap-1.5">{action}</div> : null}
    </div>
  );
}
