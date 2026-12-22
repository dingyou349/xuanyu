import { useRef, useState } from "react";
import { m, useReducedMotion } from "motion/react";
import { Bookmark, Check, Copy, Sparkles, Trash2 } from "lucide-react";
import {
  StudioPlainInsightDeck,
  type StudioPlainInsightModel,
} from "../../components/workbench/StudioPlainInsightDeck";
import { requestQuickAsk } from "../../ai/quickAskBridge";
import { IOS_SMOOTH_SPRING, toMotionSpring } from "../../design/motion";
import {
  copyPlainText,
  formatShuSuanBookmarksText,
  useShuSuanBookmarks,
} from "./shusuanBookmarks";

export interface ShuSuanPlainDeckProps {
  /** Key synced with the active rendered school so right reading deck glides in harmony with the left stage. */
  stageKey?: string;
  /** Spatial slide direction matching the left stage (+1 forward, -1 backward). */
  direction?: 1 | -1;
  /** Softly dims during uncached school calculation to match left stage. */
  isSwitching?: boolean;
  model: StudioPlainInsightModel;
  schoolLabel: string;
  onSwitchToPro: () => void;
}

const DECK_SPRING = toMotionSpring(IOS_SMOOTH_SPRING);
const DECK_OPACITY_EASE = [0.22, 1, 0.36, 1] as const;

/**
 * Zero-duplication right-hand plain reading cabin for ShuSuan:
 * - Suppresses the 4-box metric grid already displayed inside the left Editorial Masthead.
 * - Glides in rhythmic harmony with the left stage when switching schools.
 * - Surfaces a live iOS Inset Grouped bookmark collection whenever the user stars verses on the left.
 */
export function ShuSuanPlainDeck({
  stageKey = "default",
  direction = 1,
  isSwitching = false,
  model,
  schoolLabel,
  onSwitchToPro,
}: ShuSuanPlainDeckProps) {
  const prefersReduced = useReducedMotion();
  const mountedKeyRef = useRef(stageKey);
  const hasSwitched = mountedKeyRef.current !== stageKey;
  if (hasSwitched) mountedKeyRef.current = stageKey;

  const { items: bookmarks, removeBookmark, clearBookmarks } = useShuSuanBookmarks();
  const [copiedAll, setCopiedAll] = useState(false);

  const dedupedModel: StudioPlainInsightModel = {
    ...model,
    metrics: [],
  };

  const handleCopyAll = async () => {
    const ok = await copyPlainText(formatShuSuanBookmarksText(bookmarks));
    if (ok) {
      setCopiedAll(true);
      window.setTimeout(() => setCopiedAll(false), 1600);
    }
  };

  const handleAskAll = () => {
    if (!bookmarks.length) return;
    requestQuickAsk({
      prompt: [
        `请结合我从「${schoolLabel}」摘录的 ${bookmarks.length} 条重点条文，用清晰自然的现代中文串联合参，梳理其中的共性与生活参考：`,
        formatShuSuanBookmarksText(bookmarks),
      ].join("\n\n"),
    });
  };

  return (
    <div
      className="shusuan-plain-deck-wrap"
      data-shusuan-switching={isSwitching ? "true" : undefined}
    >
      {bookmarks.length > 0 ? (
        <section className="shusuan-plain-bookmarks" aria-label="本盘已摘录条文">
          <div className="shusuan-plain-bookmarks-head">
            <span className="shusuan-plain-bookmarks-title">
              <Bookmark size={13} aria-hidden="true" fill="currentColor" />
              <span>已摘录 · {bookmarks.length} 条</span>
            </span>
            <div className="shusuan-verse-actions">
              <button
                type="button"
                className="shusuan-verse-action-btn"
                onClick={handleCopyAll}
              >
                {copiedAll ? <Check size={11} aria-hidden="true" /> : <Copy size={11} aria-hidden="true" />}
                <span>{copiedAll ? "已复制" : "复制"}</span>
              </button>
              <button
                type="button"
                className="shusuan-verse-action-btn"
                onClick={handleAskAll}
              >
                <Sparkles size={11} aria-hidden="true" />
                <span>合参</span>
              </button>
              <button
                type="button"
                className="shusuan-verse-action-btn"
                aria-label="清空全部摘录"
                onClick={clearBookmarks}
              >
                <Trash2 size={11} aria-hidden="true" />
              </button>
            </div>
          </div>

          <ul className="shusuan-bookmark-list">
            {bookmarks.slice(0, 5).map((item) => (
              <li key={item.id} className="shusuan-bookmark-row">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-xy-text">
                    <span>{item.title}</span>
                    {item.code ? <span className="shusuan-verse-seal">{item.code}</span> : null}
                  </div>
                  <p className="m-0 mt-0.5 line-clamp-2 text-xs leading-relaxed text-xy-text-secondary">
                    {item.verse}
                  </p>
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
        </section>
      ) : null}

      <m.div
        key={stageKey}
        initial={
          !hasSwitched
            ? false
            : prefersReduced
              ? { opacity: 0 }
              : { opacity: 0, x: direction * 12, y: 4 }
        }
        animate={prefersReduced ? { opacity: 1 } : { opacity: 1, x: 0, y: 0 }}
        transition={
          prefersReduced
            ? { duration: 0.12 }
            : { x: DECK_SPRING, y: DECK_SPRING, opacity: { duration: 0.2, ease: DECK_OPACITY_EASE } }
        }
      >
        <StudioPlainInsightDeck
          model={dedupedModel}
          onSwitchToPro={onSwitchToPro}
          testId="shusuan-plain-deck"
        />
      </m.div>
    </div>
  );
}
