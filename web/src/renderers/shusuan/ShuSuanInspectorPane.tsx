import { KeyValueRow as SharedKeyValueRow } from "@/components/shared/KeyValueRow";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { INFO_CARD } from "@/components/shared/surfaces";
import { Card as SharedCard } from "@/components/ui/card";
import { useId, useState, type ReactNode } from "react";
import { Bookmark, Check, Copy, Sparkles, Trash2 } from "lucide-react";
import { requestQuickAsk } from "../../ai/quickAskBridge";
import { shusuanShowValue } from "../../ai/original/shusuan/index";
import { InspectorTabStrip } from "../../components/workbench/InspectorTabStrip";
import { ShuSuanInspector } from "./ShuSuanInspector";
import { asObjectList, formatShuSuanValue } from "./shusuanDisplayHelpers";
import { copyPlainText, formatShuSuanBookmarksText, useShuSuanBookmarks } from "./shusuanBookmarks";

export interface ShuSuanInspectorTabItem {
  key: string;
  label: string;
  children: ReactNode;
}

export interface ShuSuanInspectorPaneProps {
  /** Subtitle beneath "数算信息" header (e.g. "铁板神数 · 扣入法与算盘打数"). */
  subtitle?: string;
  /** Accessible label for the tab strip (e.g. "铁板神数信息页签"). */
  tabsAriaLabel: string;
  activeKey: string;
  onChange: (key: string) => void;
  items: ShuSuanInspectorTabItem[];
  /**
   * When true and items.length === 1 (e.g. 河洛理数 / 邵子参评数), omit the redundant
   * single-button tab bar and render the content directly.
   */
  hideSingleTab?: boolean;
  /** Optional fallback when no items exist. */
  emptyMessage?: string;
}

/**
 * Unified Pro-mode right inspector pane for all 9 ShuSuan schools:
 * - Uses shared `InspectorTabStrip` so 7-tab schools auto-collapse overflow into `…` menu instead of clipping.
 * - Preserves semantic `role="tabpanel"` + `aria-labelledby` linkage for tests & keyboard users.
 * - Eliminates oversized lone tab pills on single-pane schools (`hideSingleTab`).
 */
export function ShuSuanInspectorPane({
  subtitle,
  tabsAriaLabel,
  activeKey,
  onChange,
  items,
  hideSingleTab = false,
  emptyMessage = "当前盘尚无补充明细。",
}: ShuSuanInspectorPaneProps) {
  const baseId = useId();
  const { items: bookmarks, removeBookmark, clearBookmarks } = useShuSuanBookmarks();
  const [copiedAll, setCopiedAll] = useState(false);

  const mergedItems: ShuSuanInspectorTabItem[] =
    bookmarks.length > 0
      ? [
          ...items,
          {
            key: "__bookmarks",
            label: `摘录 ${bookmarks.length}`,
            children: (
              <div className="nanji-overview">
                <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}>
                  <SharedSectionHeader
                    title={
                      <span className="inline-flex items-center gap-1.5">
                        <Bookmark size={13} aria-hidden="true" />
                        <span>本盘重点摘录（{bookmarks.length} 条）</span>
                      </span>
                    }
                    titleAs="h3"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      className="shusuan-verse-action-btn"
                      onClick={async () => {
                        const ok = await copyPlainText(formatShuSuanBookmarksText(bookmarks));
                        if (ok) {
                          setCopiedAll(true);
                          window.setTimeout(() => setCopiedAll(false), 1600);
                        }
                      }}
                    >
                      {copiedAll ? <Check size={11} aria-hidden="true" /> : <Copy size={11} aria-hidden="true" />}
                      <span>{copiedAll ? "已复制" : "复制全部"}</span>
                    </button>
                    <button
                      type="button"
                      className="shusuan-verse-action-btn"
                      onClick={() =>
                        requestQuickAsk({
                          prompt: `请结合我摘录的以下 ${bookmarks.length} 条数算诗笺做白话合参：\n\n${formatShuSuanBookmarksText(bookmarks)}`,
                        })
                      }
                    >
                      <Sparkles size={11} aria-hidden="true" />
                      <span>灵枢合参</span>
                    </button>
                    <button type="button" className="shusuan-verse-action-btn" onClick={clearBookmarks}>
                      <Trash2 size={11} aria-hidden="true" />
                      <span>清空</span>
                    </button>
                  </div>
                  <ul className="m-0 mt-2.5 grid list-none gap-2 p-0">
                    {bookmarks.map((entry) => (
                      <li
                        key={entry.id}
                        className="rounded-md border border-xy-border bg-xy-surface p-2 text-xs leading-relaxed"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-xy-text">
                            {entry.title}
                            {entry.code ? ` · ${entry.code}` : ""}
                          </span>
                          <button
                            type="button"
                            className="shusuan-verse-action-btn"
                            aria-label={`移除摘录 ${entry.title}`}
                            onClick={() => removeBookmark(entry.id)}
                          >
                            移除
                          </button>
                        </div>
                        <p className="m-0 mt-1 text-xy-text-secondary">{entry.verse}</p>
                      </li>
                    ))}
                  </ul>
                </SharedCard>
              </div>
            ),
          },
        ]
      : items;

  const effectiveKey = mergedItems.some((item) => item.key === activeKey) ? activeKey : mergedItems[0]?.key ?? "";
  const activeItem = mergedItems.find((item) => item.key === effectiveKey) ?? mergedItems[0];
  const showTabBar = mergedItems.length > 0 && !(hideSingleTab && mergedItems.length === 1);

  return (
    <ShuSuanInspector className="shusuan-inspector-container nanji-inspector" aria-label="数算信息">
      <header className="shusuan-inspector-head">
        <h2>数算信息</h2>
        {subtitle ? <p>{subtitle}</p> : null}
      </header>

      {!mergedItems.length ? (
        <p className="nanji-empty">{emptyMessage}</p>
      ) : (
        <>
          {showTabBar ? (
            <InspectorTabStrip
              className="shusuan-inspector-tabs z-10"
              aria-label={tabsAriaLabel}
              value={effectiveKey}
              onValueChange={onChange}
              items={mergedItems.map((item) => ({
                value: item.key,
                label: item.label,
                id: `${baseId}-tab-${item.key}`,
                controlsId: `${baseId}-panel-${item.key}`,
              }))}
            />
          ) : null}

          {activeItem ? (
            <section
              role={showTabBar ? "tabpanel" : "region"}
              id={`${baseId}-panel-${activeItem.key}`}
              aria-labelledby={showTabBar ? `${baseId}-tab-${activeItem.key}` : undefined}
              aria-label={showTabBar ? undefined : activeItem.label}
              className="shusuan-inspector-body"
            >
              {activeItem.children}
            </section>
          ) : null}
        </>
      )}
    </ShuSuanInspector>
  );
}

const showSectionValue = (value: unknown): string =>
  typeof value === "boolean" ? (value ? "是" : "否") : shusuanShowValue(value);

export function ShuSuanSectionCard({ section }: { section: Record<string, unknown> }) {
  return (
    <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}>
      <SharedSectionHeader title={<>{showSectionValue(section.title)}</>} titleAs="h3" />
      <dl>
        {asObjectList(section.rows).map((row, i) => (
          <SharedKeyValueRow
            as="div"
            key={`${showSectionValue(row.label)}-${i}`}
            label={<>{showSectionValue(row.label)}</>}
            value={<>{formatShuSuanValue(row.value, String(row.label || ""))}</>}
          />
        ))}
      </dl>
    </SharedCard>
  );
}

export function ShuSuanSectionCards({ sections }: { sections: Record<string, unknown>[] }) {
  if (!sections.length) return <p className="nanji-empty">当前盘没有这一部分的数据。</p>;
  return (
    <div className="nanji-overview">
      {sections.map((section, index) => (
        <ShuSuanSectionCard key={`${showSectionValue(section.title)}-${index}`} section={section} />
      ))}
    </div>
  );
}

export function buildShusuanInspectorItems(
  tabs: readonly { key: string; label: string }[],
  sectionsForTab: (key: string) => Record<string, unknown>[],
): ShuSuanInspectorTabItem[] {
  return tabs.map((tab) => ({
    key: tab.key,
    label: tab.label,
    children: <ShuSuanSectionCards sections={sectionsForTab(tab.key)} />,
  }));
}

export function buildShusuanGapsTabItem(
  gaps?: Array<{ item?: unknown; reason?: unknown }>,
): ShuSuanInspectorTabItem {
  return {
    key: "gaps",
    label: "所缺",
    children: (
      <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}>
        <SharedSectionHeader title={<>本支所缺（古籍未载，不臆补）</>} titleAs="h3" />
        <dl>
          {(gaps || []).map((gap, index) => (
            <SharedKeyValueRow as="div" key={index} label={<>{gap.item}</>} value={<>{gap.reason}</>} />
          ))}
        </dl>
      </SharedCard>
    ),
  };
}
