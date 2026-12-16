import { useState, type ReactNode } from "react";
import { Bookmark, Check, Copy, Sparkles } from "lucide-react";
import { cn } from "../../design/cn";
import { askShuSuanVerse } from "./shusuanDisplayHelpers";
import {
  copyPlainText,
  makeShuSuanBookmarkId,
  useShuSuanBookmarks,
} from "./shusuanBookmarks";

export interface ShuSuanVerseCardProps {
  /** School display name used when launching LingShu contextual explanation. */
  schoolLabel: string;
  /** Eyebrow label (e.g. "命宫 · 子", "基业", "午部 · 执井"). */
  title: string;
  /** Optional monospace verse/code badge (e.g. "0017", "6428"). */
  code?: string | number | null;
  /** Optional subtitle / palace / star metadata next to code. */
  meta?: ReactNode;
  /** Main classical verse text. */
  verse: string;
  /** Optional secondary commentary or note below the verse. */
  comment?: ReactNode;
  /** Highlight card as active/selected. */
  selected?: boolean;
  onSelect?: () => void;
  /** Hide quick-ask action when verse is missing/placeholder. */
  disableAsk?: boolean;
  className?: string;
}

const EMPTY_VERSE_MARKERS = new Set(["—", "暂无数据"]);

/**
 * Song-Dynasty Codex verse slip (`宋刻诗笺`):
 * embossed tabular seal code, Songti serif verse typography, 1-click copy, bookmark/star, and LingShu explanation.
 */
export function ShuSuanVerseCard({
  schoolLabel,
  title,
  code,
  meta,
  verse,
  comment,
  selected = false,
  onSelect,
  disableAsk = false,
  className,
}: ShuSuanVerseCardProps) {
  const [copied, setCopied] = useState(false);
  const { isBookmarked, toggleBookmark } = useShuSuanBookmarks();
  const cleanVerse = verse.trim();
  const isEmptyVerse = !cleanVerse || EMPTY_VERSE_MARKERS.has(cleanVerse) || /^未取/.test(cleanVerse);
  const canInteract = !disableAsk && !isEmptyVerse;
  const codeText = code !== null && code !== undefined ? String(code).trim() : "";
  const bookmarkId = makeShuSuanBookmarkId({ schoolLabel, title, code: codeText, verse: cleanVerse });
  const starred = canInteract && isBookmarked(bookmarkId);

  const handleCopy = async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const formatted = `${schoolLabel} · ${title}${codeText ? `【${codeText}】` : ""}：${cleanVerse}`;
    const ok = await copyPlainText(formatted);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    }
  };

  const handleBookmark = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    toggleBookmark({
      schoolLabel,
      title,
      code: codeText,
      verse: cleanVerse,
      comment: typeof comment === "string" ? comment : undefined,
    });
  };

  return (
    <article
      className={cn("shusuan-verse-card", selected && "is-selected", onSelect && "is-interactive", className)}
      data-selected={selected ? "true" : undefined}
      data-bookmarked={starred ? "true" : undefined}
      onClick={onSelect}
    >
      <header className="shusuan-verse-card-head">
        <div className="shusuan-verse-card-meta">
          <span className="shusuan-verse-card-title">{title}</span>
          {codeText ? (
            <strong className="shusuan-verse-code shusuan-verse-seal xy-telemetry-num">{codeText}</strong>
          ) : null}
          {meta ? <span className="shusuan-verse-sub">{meta}</span> : null}
        </div>
        {canInteract ? (
          <div className="shusuan-verse-actions">
            <button
              type="button"
              className="shusuan-verse-action-btn"
              data-active={copied ? "true" : undefined}
              title={`复制「${title}」条文`}
              aria-label={`复制 ${title}`}
              onClick={handleCopy}
            >
              {copied ? <Check size={11} aria-hidden="true" /> : <Copy size={11} aria-hidden="true" />}
              <span>{copied ? "已复制" : "复制"}</span>
            </button>
            <button
              type="button"
              className="shusuan-verse-action-btn"
              data-active={starred ? "true" : undefined}
              aria-pressed={starred}
              title={starred ? `取消摘录「${title}」` : `摘录「${title}」重点条文`}
              aria-label={starred ? `取消摘录 ${title}` : `摘录 ${title}`}
              onClick={handleBookmark}
            >
              <Bookmark size={11} aria-hidden="true" />
              <span>{starred ? "已摘录" : "摘录"}</span>
            </button>
            <button
              type="button"
              className="shusuan-verse-ask-btn"
              title={`问灵枢译解「${title}」`}
              aria-label={`灵枢译解 ${title}`}
              onClick={(event) => {
                event.stopPropagation();
                askShuSuanVerse({
                  schoolLabel,
                  heading: title,
                  code,
                  verse: cleanVerse,
                  extra: typeof comment === "string" ? comment : undefined,
                });
              }}
            >
              <Sparkles size={12} aria-hidden="true" />
              <span>译解</span>
            </button>
          </div>
        ) : null}
      </header>
      <p className="shusuan-verse-body">{cleanVerse || "—"}</p>
      {comment ? <p className="shusuan-verse-comment">{comment}</p> : null}
    </article>
  );
}

/** Gentle scholarly footnote framing classical verses without altering original corpus output. */
export function ShuSuanCorpusNote({
  corpusLabel,
  corpusCount,
  extra,
}: {
  corpusLabel?: string;
  corpusCount?: unknown;
  extra?: string;
}) {
  const parts = ["古籍原辞仅供参研，宜结合全局理象与现实际遇品读；你可点击诗笺右上角复制、摘录或由灵枢白话译解。"];
  if (corpusCount !== null && corpusCount !== undefined && String(corpusCount).trim() && String(corpusCount) !== "—") {
    parts.push(`${corpusLabel || "参校条文库"}：${String(corpusCount)} 条`);
  }
  if (extra) parts.push(extra);
  return <p className="shusuan-corpus-note">{parts.join(" · ")}</p>;
}
