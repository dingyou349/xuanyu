import { Button as ShadcnButton } from "@/components/ui/button";
import React from "react";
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
  onOpenEvent?: (id: string) => void;
  onOpenFigure?: (slug: string) => void;
  onOpenRef?: (kind: SearchRefKind, ref: string) => void;
}

export const XuanShiSearchResults: React.FC<XuanShiSearchResultsProps> = ({
  groups,
  evGroup,
  searchErrors,
  onOpenEvent,
  onOpenFigure,
  onOpenRef,
}) => (
  <div style={{ marginTop: 14 }}>
    <div className="xuanshi-section-sub" style={{ marginTop: 6, marginBottom: 18 }}>
      {searchErrors.includes("玄学事件")
        ? "玄学事件未加载"
        : `共 ${evGroup ? (evGroup.total || evGroup.items.length).toLocaleString() : 0} 条玄学事件`}
      {groups
        .filter((g) => g.key !== "events")
        .map((g) => ` · ${groupHit(g).toLocaleString()} ${g.label}`)
        .join("")}
    </div>
    {groups.map((g) => (
      <div key={g.key} style={{ marginBottom: 28 }}>
        <div className="xuanshi-stat-label" style={{ textAlign: "left", marginBottom: 10, fontSize: 13, fontWeight: 600 }}>
          {g.label}（{groupHit(g).toLocaleString()}
          {groupHit(g) > groupShown(g) ? `,列前 ${groupShown(g)}` : ""}）
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 12 }}>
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
                className={`xuanshi-card${linkable ? " is-link" : ""}`}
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
                style={{ cursor: linkable ? "pointer" : "default" }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 5, flexWrap: "wrap" }}>
                  {linkable ? (
                    <ShadcnButton
                      unstyled
                      type="button"
                      data-xuanshi-action
                      className="xuanshi-display is-h2 xuanshi-event-title-action"
                      style={{ fontSize: 15 }}
                      onClick={(event) => {
                        event.stopPropagation();
                        open();
                      }}
                    >
                      {it.title}
                    </ShadcnButton>
                  ) : (
                    <span className="xuanshi-display is-h2" style={{ fontSize: 15 }}>{it.title}</span>
                  )}
                  {it.sub && <span className="xuanshi-chip is-ink">{it.sub}</span>}
                  {(it.chips || []).map((c) => (
                    <span key={c} className="xuanshi-chip is-jade">{c}</span>
                  ))}
                </div>
                {it.snip && (
                  <div
                    className={`xuanshi-stat-sub${it.snipClassic ? " xuanyu-script-classic" : ""}`}
                    style={{
                      fontSize: 12,
                      lineHeight: 1.6,
                      display: "-webkit-box",
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: "vertical",
                      overflow: "hidden",
                    }}
                  >
                    {it.snip}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {g.key === "events" && (g.total || 0) > 24 && (
          <div className="xuanshi-stat-sub" style={{ marginTop: 8 }}>
            …共 {(g.total || 0).toLocaleString()} 条，显示前 24
          </div>
        )}
      </div>
    ))}
  </div>
);
