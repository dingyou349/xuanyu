import { useEffect, useRef, useState, type ReactNode } from "react";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "../../design/cn";
import type { StudioViewMode } from "../../hooks/useStudioPreferences";
import { lookupCoreTerm, type CoreTermCategory } from "../../../../shared/glossary/coreTerms";
import "./term-tooltip.css";

export interface TermTooltipProps {
  /** Term name, alias, or id in shared/glossary/coreTerms.ts. */
  term: string;
  /** Optional technique domain to prevent cross-technique glossary bleed (e.g. "bazi", "ziwei", "qizheng", "astro"). */
  domain?: CoreTermCategory;
  /** In "plain" mode, renders interactive dotted-underline trigger; in "pro" mode, completely silent text. */
  mode?: StudioViewMode;
  /** Optional custom visible text (defaults to `term`). */
  children?: ReactNode;
  className?: string;
  align?: "start" | "center" | "end";
  side?: "top" | "bottom" | "left" | "right";
}

type TermOpenSource = "click" | "hover" | "focus" | null;

/**
 * Cross-technique inline plain-language glossary tooltip powered by Base UI Popover.
 * Silent plain text in `pro` mode; restrained 1px dotted underline trigger in `plain` mode
 * with click/tap toggle, desktop hover/focus support, and outside-press / Escape dismissal.
 */
export function TermTooltip({
  term,
  domain,
  mode = "plain",
  children,
  className,
  align = "center",
  side = "bottom",
}: TermTooltipProps) {
  const displayText = children ?? term;
  const entry = lookupCoreTerm(term, domain);
  const [open, setOpen] = useState(false);
  const openSourceRef = useRef<TermOpenSource>(null);
  const pointerDownRef = useRef(false);
  const suppressFocusOpenRef = useRef(false);
  const suppressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (suppressTimerRef.current) clearTimeout(suppressTimerRef.current);
    };
  }, []);

  if (mode === "pro" || !entry) {
    return <span className={className}>{displayText}</span>;
  }

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen, details) => {
        const reason = details?.reason;
        if (reason === "trigger-press") {
          suppressFocusOpenRef.current = false;
          if (open && openSourceRef.current !== "click") {
            openSourceRef.current = "click";
            setOpen(true);
            return;
          }
          openSourceRef.current = nextOpen ? "click" : null;
          setOpen(nextOpen);
          return;
        }
        if (reason === "trigger-hover") {
          if (nextOpen) {
            suppressFocusOpenRef.current = false;
            if (openSourceRef.current !== "click") {
              openSourceRef.current = "hover";
              setOpen(true);
            }
          } else if (openSourceRef.current === "hover") {
            openSourceRef.current = null;
            setOpen(false);
          }
          return;
        }
        if (!nextOpen) {
          if (reason === "escape-key") {
            suppressFocusOpenRef.current = true;
            if (suppressTimerRef.current) clearTimeout(suppressTimerRef.current);
            suppressTimerRef.current = setTimeout(() => {
              suppressFocusOpenRef.current = false;
            }, 0);
          } else {
            suppressFocusOpenRef.current = false;
          }
          openSourceRef.current = null;
          setOpen(false);
          return;
        }
        suppressFocusOpenRef.current = false;
        setOpen(true);
      }}
    >
      <PopoverTrigger
        openOnHover
        delay={140}
        closeDelay={120}
        render={
          <button
            type="button"
            className={cn("xy-term-trigger", className)}
            aria-label={`${entry.term}：查看白话释义`}
            onPointerDown={() => {
              pointerDownRef.current = true;
            }}
            onClick={(event) => {
              pointerDownRef.current = false;
              event.stopPropagation();
            }}
            onFocus={() => {
              if (pointerDownRef.current) {
                pointerDownRef.current = false;
                return;
              }
              if (suppressFocusOpenRef.current) return;
              if (!open) {
                openSourceRef.current = "focus";
                setOpen(true);
              }
            }}
            onBlur={() => {
              pointerDownRef.current = false;
              suppressFocusOpenRef.current = false;
              if (openSourceRef.current === "focus") {
                openSourceRef.current = null;
                setOpen(false);
              }
            }}
          />
        }
      >
        {displayText}
      </PopoverTrigger>
      <PopoverContent
        align={align}
        side={side}
        sideOffset={6}
        initialFocus={false}
        className="xy-term-popover"
        aria-label={`${entry.term} 术语微解释`}
      >
        <div className="xy-term-popover-head">
          <PopoverTitle className="xy-term-popover-title">{entry.term}</PopoverTitle>
          <span className="xy-term-popover-badge">{entry.categoryLabel}</span>
        </div>
        <p className="xy-term-popover-summary">{entry.plainSummary}</p>
        {entry.example ? (
          <p className="xy-term-popover-example">
            <strong>例：</strong>
            {entry.example}
          </p>
        ) : null}
        {entry.aliases.length > 0 ? (
          <div className="xy-term-popover-aliases">
            <span>相关：</span>
            {entry.aliases.slice(0, 4).map((alias) => (
              <span key={alias} className="xy-term-popover-alias-chip">
                {alias}
              </span>
            ))}
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
