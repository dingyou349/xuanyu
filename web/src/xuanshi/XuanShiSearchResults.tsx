import { Button as ShadcnButton } from "@/components/ui/button";
import React, { useEffect, useMemo, useState } from "react";
import {
  GROUP_SHOW_MAX,
  groupHit,
  groupShown,
  type SearchRefKind,
  type SearchResultGroup,
} from "./xuanshiSearchBuilders";

export interface XuanShiSearchResultsProps {
  groups: SearchResultGroup[];
  evGroup?: SearchResultGroup;
  searchErrors: string[];
  query?: string;
  onOpenEvent?: (id: string) => void;
  onOpenFigure?: (slug: string) => void;
  onOpenRef?: (kind: SearchRefKind, ref: string) => void;
}

const CHIP_PICKED =
  "is-picked border-transparent bg-transparent text-xy-accent-contrast shadow-none aria-pressed:border-transparent aria-pressed:bg-transparent aria-pressed:font-medium aria-pressed:text-xy-accent-contrast hover:border-transparent hover:bg-transparent hover:text-xy-accent-contrast";

function renderHighlightedText(text: string, query?: string): React.ReactNode {
  const needle = (query || "").trim();
  if (!needle || needle.length > 32) return text;
  const lower = text.toLowerCase();
  const qLow = needle.toLowerCase();
  const idx = lower.indexOf(qLow);
  if (idx < 0) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="rounded bg-xy-accent-soft px-0.5 text-xy-accent">{text.slice(idx, idx + needle.length)}</mark>
      {text.slice(idx + needle.length)}
    </>
  );
}

export const XuanShiSearchResults: React.FC<XuanShiSearchResultsProps> = ({
  groups,
  evGroup,
  searchErrors,
  query,
  onOpenEvent,
  onOpenFigure,
  onOpenRef,
}) => {
  const [activeGroup, setActiveGroup] = useState<string>("all");

  useEffect(() => {
    if (activeGroup !== "all" && !groups.some((g) => g.key === activeGroup)) {
      setActiveGroup("all");
    }
  }, [activeGroup, groups]);

  const visibleGroups = useMemo(
    () => (activeGroup === "all" ? groups : groups.filter((g) => g.key === activeGroup)),
    [activeGroup, groups],
  );

  return (
    <div className="mt-3.5">
      <div className="xuanshi-section-sub mt-1.5 mb-3">
        {searchErrors.includes("玄学事件")
          ? "玄学事件未加载"
          : `共 ${evGroup ? (evGroup.total || evGroup.items.length).toLocaleString() : 0} 条玄学事件`}
        {groups
          .filter((g) => g.key !== "events")
          .map((g) => ` · ${groupHit(g).toLocaleString()} ${g.label}`)
          .join("")}
      </div>

      {groups.length > 1 && (
        <div className="mb-4 flex flex-wrap items-center gap-1.5" role="group" aria-label="按来源分组筛选">
          <ShadcnButton
            variant="pill"
            size="xs"
            motionPreset="press"
            type="button"
            aria-pressed={activeGroup === "all"}
            className={`xuanshi-ios-chip relative isolate rounded-full${activeGroup === "all" ? ` ${CHIP_PICKED}` : ""}`}
            onClick={() => setActiveGroup("all")}
          >
            全部来源（{groups.length}）
          </ShadcnButton>
          {groups.map((g) => {
            const active = activeGroup === g.key;
            return (
              <ShadcnButton
                key={g.key}
                variant="pill"
                size="xs"
                motionPreset="press"
                type="button"
                aria-pressed={active}
                className={`xuanshi-ios-chip relative isolate rounded-full${active ? ` ${CHIP_PICKED}` : ""}`}
                onClick={() => setActiveGroup(active ? "all" : g.key)}
              >
                {g.label} · {groupHit(g).toLocaleString()}
              </ShadcnButton>
            );
          })}
        </div>
      )}

      {visibleGroups.map((g) => (
        <div key={g.key} className="mb-7">
          <div className="xuanshi-stat-label mb-2.5 text-left text-[13px] font-semibold">
            {g.label}（{groupHit(g).toLocaleString()}
            {groupHit(g) > groupShown(g) ? `,列前 ${groupShown(g)}` : ""}）
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-3">
            {g.items.slice(0, GROUP_SHOW_MAX(g.key)).map((it, i) => {
              const linkable = !!(it.id || it.slug || (it.refKind && it.ref));
              const open = () => {
                if (it.refKind === "event" && it.ref && onOpenEvent) {
                  onOpenEvent(it.ref);
                } else if (it.refKind === "figure" && it.ref && onOpenFigure) {
                  onOpenFigure(it.ref);
                } else if (it.refKind && it.refKind !== "event" && it.refKind !== "figure" && it.ref && onOpenRef) {
                  onOpenRef(it.refKind, it.ref);
                } else if (it.id && onOpenEvent) {
                  onOpenEvent(it.id);
                } else if (it.slug && onOpenFigure) {
                  onOpenFigure(it.slug);
                }
              };
              return (
                <div
                  className={`xy-ios-glass-card xuanshi-card xuanshi-search-hit-card${linkable ? " is-link cursor-pointer" : " cursor-default"}`}
                  data-slot="glass-card"
                  key={it.id || it.slug || it.ref || i}
                  tabIndex={linkable ? 0 : undefined}
                  onClick={open}
                  onKeyDown={
                    linkable
                      ? (e) => {
                          if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                            e.preventDefault();
                            open();
                          }
                        }
                      : undefined
                  }
                >
                  <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                    {linkable ? (
                      <ShadcnButton
                        variant="ghost"
                        size="compact"
                        motionPreset="press"
                        type="button"
                        data-xuanshi-action
                        className="xuanshi-display is-h2 xuanshi-event-title-action h-auto px-0 py-0 text-left text-[15px] hover:border-transparent hover:bg-transparent"
                        onClick={(event) => {
                          event.stopPropagation();
                          open();
                        }}
                      >
                        {it.title}
                      </ShadcnButton>
                    ) : (
                      <span className="xuanshi-display is-h2 text-[15px]">{it.title}</span>
                    )}
                    {it.sub && <span className="xuanshi-chip is-ink">{it.sub}</span>}
                    {(it.chips || []).map((c) => (
                      <span key={c} className="xuanshi-chip is-jade">{c}</span>
                    ))}
                  </div>
                  {it.snip && (
                    <div
                      className={`xuanshi-stat-sub line-clamp-2 text-xs leading-relaxed${it.snipClassic ? " xuanyu-script-classic" : ""}`}
                    >
                      {renderHighlightedText(it.snip, query)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {g.key === "events" && (g.total || 0) > 24 && (
            <div className="xuanshi-stat-sub mt-2">
              …共 {(g.total || 0).toLocaleString()} 条，显示前 24
            </div>
          )}
        </div>
      ))}
    </div>
  );
};
