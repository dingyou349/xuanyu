import React, { useEffect, useState } from "react";
import { ArrowUpRight, Search } from "lucide-react";
import { Button } from "../../components/ui/button";
import { rareSafeText } from "../../platform/rareChars";
import { searchDianji } from "../dianjiClient";
import { setPendingSearchCarry } from "../search/searchCarry";

export const FULLTEXT_HINT_DELAY_MS = 350;

export interface DianjiFullTextHintProps {
  query: string;
  titleHits: boolean;
  category: string;
  delayMs?: number;
  displayText?: (s: string) => string;
  onSearchAll: (query: string, bookId?: string) => void;
}

interface HintResult {
  paras: number;
  books: number;
  list: Array<{ id: string; title: string; count: number }>;
  err?: boolean;
}

const identityText = (s: string) => s;

/** Inline shelf banner showing full-text hit counts for the active filter query with 1-click jump to Search. */
export function DianjiFullTextHint({
  query,
  titleHits,
  category,
  delayMs = FULLTEXT_HINT_DELAY_MS,
  displayText = identityText,
  onSearchAll,
}: DianjiFullTextHintProps) {
  const q = query.trim();
  const [res, setRes] = useState<HintResult | null>(null);

  useEffect(() => {
    if (!q) {
      setRes(null);
      return undefined;
    }
    let dead = false;
    const ctrl = new AbortController();
    setRes(null);
    const timer = window.setTimeout(() => {
      searchDianji({ q, limit: 1, perBook: 1 }, ctrl.signal)
        .then((r) => {
          if (dead) return;
          setRes({
            paras: r.totalParas ?? r.hits.length ?? 0,
            books: r.bookHits || 0,
            list: (r.facets?.book || []).slice(0, 8),
          });
        })
        .catch(() => {
          if (!dead && !ctrl.signal.aborted) {
            setRes({ paras: 0, books: 0, list: [], err: true });
          }
        });
    }, delayMs);

    return () => {
      dead = true;
      ctrl.abort();
      window.clearTimeout(timer);
    };
  }, [q, delayMs]);

  if (!q) return null;

  const safeQ = rareSafeText(q);
  let line: React.ReactNode;
  if (!res) {
    line = (
      <span>
        正在统计正文里的「<b className="xuanyu-script-keep">{safeQ}</b>」…
      </span>
    );
  } else if (res.err) {
    line = (
      <span>
        正文命中暂时没统计出来，你可以去全文检索直接查找「<b className="xuanyu-script-keep">{safeQ}</b>」
      </span>
    );
  } else if (!res.paras) {
    line = (
      <span>
        {category ? "全部典籍的" : ""}正文里也没有「<b className="xuanyu-script-keep">{safeQ}</b>」
      </span>
    );
  } else {
    line = (
      <span>
        {category ? "全部典籍的" : ""}正文里{titleHits ? "也" : ""}有{" "}
        <b className="xy-telemetry-num">{res.books}</b> 本书 ·{" "}
        <b className="xy-telemetry-num">{res.paras}</b> 段包含「
        <b className="xuanyu-script-keep">{safeQ}</b>」
      </span>
    );
  }

  const jumpToSearch = (bookId?: string) => {
    if (bookId) {
      setPendingSearchCarry({ query: q, books: [bookId] });
    } else {
      setPendingSearchCarry(null);
    }
    onSearchAll(q, bookId);
  };

  return (
    <div className="xy-dj-fulltext" role="status" data-testid="dianji-fulltext-hint">
      <div className="xy-dj-fulltext-head">
        <Search className="size-4 shrink-0 text-xy-accent" aria-hidden="true" />
        <div className="min-w-0 flex-1">{line}</div>
        <Button size="xs" variant="outline" onClick={() => jumpToSearch()}>
          去全文检索 <ArrowUpRight className="size-3.5" />
        </Button>
      </div>
      {res && res.list.length > 0 && (
        <div className="xy-dj-fulltext-books">
          {res.list.map((b) => (
            <button
              key={b.id}
              type="button"
              className="xy-dj-fulltext-book"
              aria-label={`去全文检索，只看《${displayText(b.title)}》里的 ${b.count} 段`}
              onClick={() => jumpToSearch(b.id)}
            >
              <span className="xuanyu-script-keep">{rareSafeText(displayText(b.title))}</span>
              <i className="xy-telemetry-num">{b.count} 段</i>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
