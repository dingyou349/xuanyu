import { useState } from "react";
import { Bookmark, Check, Copy, Search, Sparkles, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { requestQuickAsk } from "../../ai/quickAskBridge";
import {
  copyPlainText,
  formatShuSuanBookmarksText,
  useShuSuanBookmarks,
} from "./shusuanBookmarks";

export interface ShuSuanVerseToolbarProps {
  /** School display name for LingShu synthesis prompt. */
  schoolLabel: string;
  query: string;
  onQueryChange: (next: string) => void;
  /** Optional category chips (e.g. palace names or groups). */
  categories?: readonly string[];
  activeCategory?: string;
  onCategoryChange?: (next: string) => void;
  /** Filter toggle to show only starred verses in the current list. */
  onlyBookmarked?: boolean;
  onOnlyBookmarkedChange?: (next: boolean) => void;
  /** Total unfiltered count vs current visible count. */
  totalCount: number;
  visibleCount: number;
  /** Optional collapse/expand-all control when a section has many verses. */
  collapsedLimit?: number;
  expanded?: boolean;
  onToggleExpanded?: () => void;
  placeholder?: string;
}

/**
 * Inline stage toolbar for ShuSuan verse collections:
 * instant code/keyword filtering, category chips, full expand toggle, and bookmarked-verses tray.
 */
export function ShuSuanVerseToolbar({
  schoolLabel,
  query,
  onQueryChange,
  categories,
  activeCategory = "全部",
  onCategoryChange,
  onlyBookmarked = false,
  onOnlyBookmarkedChange,
  totalCount,
  visibleCount,
  collapsedLimit,
  expanded = true,
  onToggleExpanded,
  placeholder = "按条文号或关键词筛选…",
}: ShuSuanVerseToolbarProps) {
  const { items: bookmarks, removeBookmark, clearBookmarks } = useShuSuanBookmarks();
  const [trayOpen, setTrayOpen] = useState(false);
  const [copiedAll, setCopiedAll] = useState(false);

  const canExpand =
    typeof collapsedLimit === "number" &&
    totalCount > collapsedLimit &&
    Boolean(onToggleExpanded) &&
    !query.trim() &&
    !onlyBookmarked;

  const handleCopyAll = async () => {
    const ok = await copyPlainText(formatShuSuanBookmarksText(bookmarks));
    if (ok) {
      setCopiedAll(true);
      window.setTimeout(() => setCopiedAll(false), 1800);
    }
  };

  const handleAskBookmarks = () => {
    if (!bookmarks.length) return;
    requestQuickAsk({
      prompt: [
        `请结合我从「${schoolLabel}」摘录的 ${bookmarks.length} 条重点条文，用现代通俗的语言做一次串联合参，指出其中的核心共性与现实提醒：`,
        formatShuSuanBookmarksText(bookmarks),
      ].join("\n\n"),
    });
  };

  return (
    <div className="shusuan-verse-toolbar" role="region" aria-label={`${schoolLabel}条文筛选工具`}>
      <div className="shusuan-verse-toolbar-row">
        <div className="shusuan-search-wrap">
          <Search size={13} className="shusuan-search-icon" aria-hidden="true" />
          <Input
            unstyled
            type="search"
            className="shusuan-search-input"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder={placeholder}
            aria-label="筛选条文"
          />
        </div>

        {onOnlyBookmarkedChange ? (
          <button
            type="button"
            className="shusuan-filter-chip"
            aria-pressed={onlyBookmarked}
            onClick={() => onOnlyBookmarkedChange(!onlyBookmarked)}
          >
            <Bookmark size={12} aria-hidden="true" />
            <span>仅看摘录{bookmarks.length > 0 ? ` (${bookmarks.length})` : ""}</span>
          </button>
        ) : null}

        {bookmarks.length > 0 ? (
          <button
            type="button"
            className="shusuan-filter-chip"
            aria-pressed={trayOpen}
            onClick={() => setTrayOpen((prev) => !prev)}
          >
            <Bookmark size={12} aria-hidden="true" />
            <span>本盘摘录 {bookmarks.length}</span>
          </button>
        ) : null}

        {canExpand ? (
          <button
            type="button"
            className="shusuan-filter-chip"
            aria-pressed={expanded}
            onClick={onToggleExpanded}
          >
            {expanded ? "收起精简" : `展开全部 ${totalCount} 条`}
          </button>
        ) : null}

        <span className="shusuan-toolbar-count">
          显示 {visibleCount} / {totalCount} 条
        </span>
      </div>

      {categories && categories.length > 1 && onCategoryChange ? (
        <div className="shusuan-filter-chips" role="group" aria-label="条文分类筛选">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              className="shusuan-filter-chip"
              aria-pressed={activeCategory === cat}
              onClick={() => onCategoryChange(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      ) : null}

      {trayOpen && bookmarks.length > 0 ? (
        <div className="shusuan-bookmark-drawer" role="region" aria-label="本盘重点摘录集">
          <div className="shusuan-bookmark-drawer-head">
            <strong className="text-xs text-xy-text">
              已摘录 {bookmarks.length} 条重点诗笺
            </strong>
            <div className="shusuan-verse-actions">
              <button
                type="button"
                className="shusuan-verse-action-btn"
                onClick={handleCopyAll}
              >
                {copiedAll ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
                <span>{copiedAll ? "已复制" : "复制全部"}</span>
              </button>
              <button
                type="button"
                className="shusuan-verse-action-btn"
                onClick={handleAskBookmarks}
              >
                <Sparkles size={12} aria-hidden="true" />
                <span>灵枢合参</span>
              </button>
              <button
                type="button"
                className="shusuan-verse-action-btn"
                onClick={clearBookmarks}
              >
                <Trash2 size={12} aria-hidden="true" />
                <span>清空</span>
              </button>
            </div>
          </div>

          <ul className="m-0 grid list-none gap-1.5 p-0">
            {bookmarks.map((item) => (
              <li
                key={item.id}
                className="flex items-start justify-between gap-2 rounded border border-xy-border bg-xy-surface-raised px-2.5 py-1.5 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 font-semibold text-xy-text">
                    <span>{item.title}</span>
                    {item.code ? <span className="shusuan-verse-seal">{item.code}</span> : null}
                  </div>
                  <p className="m-0 mt-0.5 leading-relaxed text-xy-text-secondary">{item.verse}</p>
                </div>
                <button
                  type="button"
                  className="shusuan-verse-action-btn"
                  aria-label={`移除摘录 ${item.title}`}
                  onClick={() => removeBookmark(item.id)}
                >
                  移除
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
