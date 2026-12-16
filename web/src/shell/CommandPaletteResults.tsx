import type { ReactNode, RefObject } from "react";
import { Icon } from "../design/icons";
import type { CoreTermEntry } from "../../../shared/glossary/coreTerms";
import type { PaletteItem } from "./commandPaletteCatalog";

function highlightMatch(text: string, query: string): ReactNode {
  const needle = query.trim();
  if (!needle) return text;
  const lower = text.toLowerCase();
  const idx = lower.indexOf(needle.toLowerCase());
  if (idx < 0) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="xy-cmd-hit-mark">{text.slice(idx, idx + needle.length)}</mark>
      {text.slice(idx + needle.length)}
    </>
  );
}

interface CommandPaletteResultsProps {
  listRef: RefObject<HTMLDivElement | null>;
  listboxId: string;
  grouped: { section: string; items: { item: PaletteItem; index: number }[] }[];
  activeIndex: number;
  query: string;
  isGlossaryPrefix: boolean;
  displayedGlossary: CoreTermEntry | null;
  onHoverIndex: (index: number) => void;
  onToggleShortcut?: (shortcutKey: string, menuId: string) => void;
}

export function CommandPaletteResults({
  listRef,
  listboxId,
  grouped,
  activeIndex,
  query,
  isGlossaryPrefix,
  displayedGlossary,
  onHoverIndex,
  onToggleShortcut,
}: CommandPaletteResultsProps) {
  const highlightQuery = isGlossaryPrefix ? query.replace(/^\s*[?？]+/, "") : query;

  return (
    <>
      <div ref={listRef} id={listboxId} role="listbox" aria-label="灵枢指令列表" className="xy-cmd-body">
        {grouped.length > 0 ? (
          grouped.map((group) => (
            <section key={group.section} className="xy-cmd-group" aria-label={group.section}>
              <div className="xy-cmd-group-header">
                <span className="xy-cmd-group-title">
                  <span className="xy-cmd-group-dash" aria-hidden="true" />
                  <span>{group.section}</span>
                </span>
                <span className="xy-telemetry-num">{group.items.length}</span>
              </div>
              {group.items.map(({ item, index }) => {
                const selected = index === activeIndex;
                return (
                  <button
                    key={item.id}
                    id={`${listboxId}-opt-${index}`}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    data-cmd-index={index}
                    className={`xy-cmd-item ${selected ? "is-selected" : ""}`.trim()}
                    onMouseEnter={() => onHoverIndex(index)}
                    onClick={() => item.run()}
                  >
                    <span className="xy-cmd-item-icon" aria-hidden="true">
                      <Icon name={item.icon} size={16} />
                    </span>
                    <span className="xy-cmd-item-copy">
                      <span className="xy-cmd-item-title-row">
                        <span className="xy-cmd-item-title">{highlightMatch(item.title, highlightQuery)}</span>
                      </span>
                      <span className="xy-cmd-item-subtitle">{highlightMatch(item.subtitle, highlightQuery)}</span>
                    </span>
                    <span className="xy-cmd-item-meta">
                      {item.telemetry ? (
                        <span className="xy-cmd-item-subtitle xy-telemetry-num">{item.telemetry}</span>
                      ) : null}
                      {item.badge ? (
                        <span className={`xy-cmd-badge ${item.badgeActive ? "xy-cmd-badge--active" : ""}`.trim()}>
                          {item.badge}
                        </span>
                      ) : null}
                      {item.pinMeta && onToggleShortcut ? (
                        <span
                          role="button"
                          tabIndex={-1}
                          aria-label={item.pinMeta.pinned ? `取消常用：${item.title}` : `钉选常用：${item.title}`}
                          title={item.pinMeta.pinned ? "取消常用" : "钉选到常用技法"}
                          className={`inline-flex size-6 items-center justify-center rounded-md text-xs transition-colors ${item.pinMeta.pinned ? "text-xy-accent" : "text-xy-text-muted hover:text-xy-text"}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleShortcut(item.pinMeta!.key, item.pinMeta!.menuId);
                          }}
                        >
                          {item.pinMeta.pinned ? "★" : "☆"}
                        </span>
                      ) : null}
                      <kbd className="xy-kbd xy-cmd-enter-hint" aria-hidden="true">↵</kbd>
                    </span>
                  </button>
                );
              })}
            </section>
          ))
        ) : (
          <div className="xy-cmd-empty" role="status">
            <Icon name="search" size={24} />
            <div className="xy-cmd-empty-title">未找到匹配的技法、术语、档案或指令</div>
            <div className="xy-cmd-empty-hint">试试输入「八字」「紫微」「奇门」「?用神」「?三方四正」「?上升」</div>
          </div>
        )}
      </div>

      {displayedGlossary ? (
        <section
          className="mx-3 mb-2.5 rounded-2xl border border-xy-border bg-xy-surface/85 px-4 py-3 text-xy-text"
          aria-label={`${displayedGlossary.term} 白话释义详情`}
          data-testid="cmd-glossary-preview"
        >
          <div className="mb-1 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <strong className="font-sans text-sm font-semibold tracking-[-0.015em] text-xy-text">
                {displayedGlossary.term}
              </strong>
              <span className="xy-cmd-badge">{displayedGlossary.categoryLabel}</span>
            </div>
            {displayedGlossary.aliases.length > 0 ? (
              <span className="truncate text-[11px] text-xy-text-muted">
                相关：{displayedGlossary.aliases.slice(0, 4).join(" · ")}
              </span>
            ) : null}
          </div>
          <p className="m-0 text-xs leading-relaxed text-xy-text-secondary">{displayedGlossary.plainSummary}</p>
          {displayedGlossary.example ? (
            <p className="mt-2 mb-0 rounded-xl border border-xy-hairline bg-xy-surface-sunken/80 px-3 py-2 text-[11.5px] leading-relaxed text-xy-text-muted">
              例：{displayedGlossary.example}
            </p>
          ) : null}
        </section>
      ) : null}
    </>
  );
}
