import { useCallback, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { rareSafeText, snippetHead, snippetTail } from "../../platform/rareChars";
import { dianjiErrorText, searchDianji } from "../dianjiClient";
import type { DianjiBookDetail, DianjiSearchHit, DianjiSearchResponse } from "../dianjiTypes";

const FIND_PAGE = 100;

export interface DianjiBookFindProps {
  book: DianjiBookDetail;
  displayText?: (s: string) => string;
  onOpenHit: (hit: DianjiSearchHit, queries: string[]) => void;
}

const identityText = (s: string) => s;

/**
 * Book-wide full-text finder (`书内检索`): queries across all chapters of the current book
 * via `searchDianji({ q, books: [book.id], sort: "book" })`, grouped by chapter with pagination.
 */
export function DianjiBookFind({ book, displayText = identityText, onOpenHit }: DianjiBookFindProps) {
  const [text, setText] = useState("");
  const [res, setRes] = useState<(DianjiSearchResponse & { q: string }) | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const seqRef = useRef(0);

  const runSearch = useCallback(() => {
    const q = text.trim();
    const mySeq = (seqRef.current += 1);
    if (!q) {
      setRes(null);
      setErr("");
      return;
    }
    setBusy(true);
    setErr("");
    searchDianji({ q, books: [book.id], sort: "book", limit: FIND_PAGE })
      .then((r) => {
        if (mySeq !== seqRef.current) return;
        setRes({ ...r, q });
        setBusy(false);
      })
      .catch((e) => {
        if (mySeq !== seqRef.current) return;
        setErr(dianjiErrorText(e));
        setBusy(false);
      });
  }, [book.id, text]);

  const loadMore = useCallback(() => {
    if (!res || res.q !== text.trim()) return;
    const q = res.q;
    const mySeq = (seqRef.current += 1);
    setBusy(true);
    setErr("");
    searchDianji({ q, books: [book.id], sort: "book", offset: res.hits.length, limit: FIND_PAGE })
      .then((r) => {
        if (mySeq !== seqRef.current) return;
        setRes({ ...r, q, hits: res.hits.concat(r.hits || []) });
        setBusy(false);
      })
      .catch((e) => {
        if (mySeq !== seqRef.current) return;
        setErr(dianjiErrorText(e));
        setBusy(false);
      });
  }, [book.id, res, text]);

  const listed = res?.hits?.length || 0;
  const paras = res ? res.totalParas || listed : 0;

  const groups = useMemo(() => {
    const out: Array<{ chapter: number; title: string; items: DianjiSearchHit[] }> = [];
    for (const h of res?.hits || []) {
      const prev = out[out.length - 1];
      if (prev && prev.chapter === h.chapter) prev.items.push(h);
      else out.push({ chapter: h.chapter, title: h.chapterTitle, items: [h] });
    }
    return out;
  }, [res]);

  return (
    <section className="xy-dj-bookfind" role="search" aria-label="书内检索" data-testid="dianji-book-find">
      <div className="xy-dj-bookfind-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-xy-text-muted" />
          <Input
            aria-label="书内检索关键词"
            value={text}
            placeholder="在这本书各卷里找…"
            className="h-8 pl-8 text-xs"
            onChange={(e) => {
              const v = e.target.value;
              setText(v);
              if (!v.trim()) {
                seqRef.current += 1;
                setRes(null);
                setErr("");
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                runSearch();
              }
            }}
          />
        </div>
        <Button size="xs" disabled={!text.trim() || busy} onClick={runSearch}>
          查找
        </Button>
      </div>

      {busy && <p className="xy-dj-side-hint" role="status">正在全书检索…</p>}
      {err && (
        <div className="xy-dj-warn" role="alert">
          <span>{err}</span>
          <button type="button" className="xy-dj-link-btn ml-2" onClick={runSearch}>重试</button>
        </div>
      )}
      {res && !busy && (
        <p className="xy-dj-side-hint" role="status">
          {res.totalHits
            ? `全书共命中 ${res.totalHits} 处，分布在 ${paras} 段${listed < paras ? `（已列前 ${listed} 段）` : ""}`
            : `这本书里没有找到「${text.trim()}」`}
        </p>
      )}

      {groups.map((g) => (
        <div key={g.chapter} className="xy-dj-bookfind-group">
          <h4 className="xy-dj-bookfind-h xuanyu-script-keep">
            <span>{displayText(g.title || `第 ${g.chapter + 1} 卷`)}</span>
            <span className="xy-telemetry-num">{g.items.length} 段</span>
          </h4>
          {g.items.map((h, i) => (
            <button
              key={`${h.chapter}-${h.paragraph}-${i}`}
              type="button"
              className="xy-dj-bookfind-hit xuanyu-script-keep"
              onClick={() => onOpenHit(h, res?.queries || [text.trim()])}
            >
              <div>
                …{displayText(snippetTail(h.before, 14))}
                <mark className="xy-dianji-mark">{rareSafeText(displayText(h.match))}</mark>
                {displayText(snippetHead(h.after, 18))}…
              </div>
              {(h.head || h.page || h.inNote) && (
                <div className="mt-1 font-sans text-[10.5px] text-xy-text-muted">
                  {[h.head ? displayText(h.head) : "", h.page ? `原书 ${h.page}` : "", h.inNote ? "注文" : ""].filter(Boolean).join(" · ")}
                </div>
              )}
            </button>
          ))}
        </div>
      ))}

      {res && !busy && listed < paras && res.q === text.trim() && (
        <Button size="xs" variant="outline" className="w-full" onClick={loadMore}>
          再列 {Math.min(FIND_PAGE, paras - listed)} 段
        </Button>
      )}
    </section>
  );
}
