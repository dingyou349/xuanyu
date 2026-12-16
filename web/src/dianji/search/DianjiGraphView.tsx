import React, { useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import { Button } from "../../components/ui/button";
import { rareSafeText } from "../../platform/rareChars";
import { blockLabel } from "../dianjiBlocks";
import type { DianjiEntityInfo } from "../dianjiEntities";
import {
  cooccurringEntities,
  graphHeight,
  radialLayout,
  sourceBooks,
  type DianjiGraphLayoutNode,
  type DianjiGraphLocation,
} from "../dianjiGraph";
import type { DianjiSearchResponse } from "../dianjiTypes";
import type { DianjiEntityIndexState } from "../useEntityIndex";
import { DianjiGraphEntityCard, type GraphEntityAction } from "./DianjiGraphEntityCard";
import { DianjiGraphSvg, GRAPH_FS, nodeLabel } from "./DianjiGraphSvg";
import "./dianji-search-graph.css";

export { GRAPH_FS, nodeLabel };
export const GRAPH_TEXTS = 600;
export const ALSO_MAX = 4;
export const GRAPH_DOCK_MIN = 1180;

const HEAD_MAX = 12;

/** Formats paragraph citation for a graph entity relation using display paragraph numbers. */
export function graphWhere(at: DianjiGraphLocation | null | undefined, title: string): string {
  if (!at) return "";
  const head = Array.from(`${at.head || ""}`);
  const headShort = head.length > HEAD_MAX ? `${head.slice(0, HEAD_MAX - 1).join("")}…` : head.join("");
  const place = [at.chapterTitle, headShort].filter(Boolean).join(" · ");
  const noText = typeof at.no === "number" && Number.isInteger(at.no)
    ? ` ${blockLabel({ k: at.kind }, at.no)}`
    : "";
  return `《${title || at.bookId}》${place ? ` ${place}` : ""}${noText}`;
}

export interface DianjiGraphViewProps {
  q: string;
  res: DianjiSearchResponse | null;
  index: DianjiEntityIndexState;
  also?: readonly string[];
  alsoMax?: number;
  onlyBooks?: readonly string[];
  bookTitle: (bookId: string) => string;
  textsErr?: string;
  onRetryTexts?: () => void;
  onSearch: (word: string) => void;
  onAlso: (word: string) => void;
  onOnlyBook: (bookId: string) => void;
  onOpenBook: (bookId: string) => void;
  onOpenPara: (at: DianjiGraphLocation) => void;
  onClose?: (() => void) | null;
}

export function DianjiGraphView({
  q,
  res,
  index,
  also = [],
  alsoMax = ALSO_MAX,
  onlyBooks = [],
  bookTitle,
  textsErr = "",
  onRetryTexts,
  onSearch,
  onAlso,
  onOnlyBook,
  onOpenBook,
  onOpenPara,
  onClose = null,
}: DianjiGraphViewProps) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const firstClickRef = useRef<string>("");
  const [boxWidth, setBoxWidth] = useState(0);
  const [selectedId, setSelectedId] = useState("");

  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver((entries) => {
      const cw = entries[0]?.contentRect?.width ?? 0;
      if (cw > 0) setBoxWidth(Math.round(cw));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const ready = Boolean(index?.ready);
  const hasTexts = Boolean(res && Array.isArray(res.paraTexts));
  const centerWords = useMemo(() => (res?.queries?.length ? res.queries : [q]), [res, q]);
  const excludeQueries = useMemo(
    () => centerWords.concat(...(res?.also || [])),
    [res, centerWords],
  );

  const entities = useMemo(
    () =>
      ready && hasTexts
        ? cooccurringEntities(res?.paraTexts, {
            matcher: index.matcher,
            books: index.books,
            queries: excludeQueries,
            clauseQueries: centerWords,
          })
        : [],
    [ready, hasTexts, res, index, excludeQueries, centerWords],
  );

  const onlyKey = onlyBooks.join("\u0001");
  const sources = useMemo(() => {
    const want = onlyKey ? onlyKey.split("\u0001") : [];
    const facetBooks = (res?.facets?.book || []).filter(
      (b) => want.length === 0 || want.includes(b.id),
    );
    return sourceBooks(facetBooks);
  }, [res, onlyKey]);

  const w = Math.max(280, boxWidth || 360);
  const h = graphHeight(w);
  const centerSub = res ? `${res.totalParas ?? res.hits.length} 段 · ${res.bookHits} 本` : "";

  const layout = useMemo(
    () => radialLayout(entities, sources, { w, h, fs: GRAPH_FS, centerWord: q, centerSub }),
    [entities, sources, w, h, q, centerSub],
  );

  useEffect(() => {
    if (selectedId && ready && hasTexts && !layout.nodes.some((n) => n.id === selectedId)) {
      setSelectedId("");
    }
  }, [layout, selectedId, ready, hasTexts]);

  const picked = selectedId ? layout.nodes.find((n) => n.id === selectedId) ?? null : null;
  const parasShown = hasTexts ? (res?.paraTexts?.length ?? 0) : 0;
  const alsoFull = also.length >= alsoMax;
  const showSvg = ready && hasTexts && layout.nodes.length > 0;

  const handleNodeClick = (n: DianjiGraphLayoutNode, detail: number) => {
    if (detail > 1) return;
    firstClickRef.current = n.id;
    setSelectedId((prev) => (prev === n.id ? "" : n.id));
  };

  const handleNodeDoubleClick = (n: DianjiGraphLayoutNode) => {
    const target = layout.nodes.find((x) => x.id === firstClickRef.current) || n;
    setSelectedId("");
    if (target.kind === "source" && target.bookId) onOnlyBook(target.bookId);
    else onSearch(target.word);
  };

  const renderPickedCard = () => {
    if (!picked) return null;
    if (picked.kind === "source" && picked.bookId) {
      const bookEnt: DianjiEntityInfo = {
        kind: "book",
        id: picked.id,
        label: picked.word,
        surface: picked.word,
        bookId: picked.bookId,
        sub: "",
        note: "",
      };
      return (
        <DianjiGraphEntityCard
          key={picked.id}
          ent={bookEnt}
          facts={[`「${q}」在这本书里共 ${picked.paras} 段`]}
          actions={[
            {
              label: "只看这本里的",
              primary: true,
              onClick: () => {
                setSelectedId("");
                onOnlyBook(picked.bookId!);
              },
            },
          ]}
          onOpenBook={onOpenBook}
          onClose={() => setSelectedId("")}
        />
      );
    }

    if (!picked.ent) return null;
    const word = picked.word;
    const inAlso = also.includes(word);
    const acts: GraphEntityAction[] = [
      { label: `以「${word}」检索`, primary: true, onClick: () => onSearch(word) },
    ];
    if (!inAlso && !alsoFull) {
      acts.push({
        label: `并进这次：同段还要有「${word}」`,
        onClick: () => {
          setSelectedId("");
          onAlso(word);
        },
      });
    }
    if (!picked.clause && picked.at) {
      const targetAt = picked.at;
      acts.push({ label: "看同段原文", onClick: () => onOpenPara(targetAt) });
    }

    const facts = [
      `命中${res?.textsTruncated ? "里相关度靠前" : ""}的 ${parasShown} 段里，${picked.paras} 段同时写到它（在 ${picked.bookCount ?? 1} 本书里）`,
    ];
    if (inAlso) facts.push("已并进这次检索");
    else if (alsoFull) facts.push(`「同段还要有」至多 ${alsoMax} 个词，先去掉一个再并`);

    const clauseAt = picked.clauseAt;
    return (
      <DianjiGraphEntityCard
        key={picked.id}
        ent={picked.ent}
        relation={
          picked.clause
            ? {
                clause: picked.clause,
                where: clauseAt ? graphWhere(clauseAt, bookTitle(clauseAt.bookId)) : "",
                onOpen: clauseAt ? () => onOpenPara(clauseAt) : undefined,
              }
            : null
        }
        facts={facts}
        actions={acts}
        onOpenBook={onOpenBook}
        onClose={() => setSelectedId("")}
      />
    );
  };

  return (
    <aside
      className="xy-dj-graph"
      aria-label={`关系图谱：${q}`}
      data-testid="dianji-graph-view"
    >
      <div className="xy-dj-graph-head">
        <h2>
          关系图谱 · <span className="xuanyu-script-keep">{rareSafeText(q)}</span>
        </h2>
        {onClose && (
          <Button size="icon-xs" variant="ghost" aria-label="收起关系图谱" onClick={onClose}>
            <X className="size-3.5" />
          </Button>
        )}
      </div>

      <ul className="xy-dj-graph-legend" aria-label="图例">
        <li><span className="is-person" aria-hidden="true" />人名</li>
        <li><span className="is-book" aria-hidden="true" />书名</li>
        <li><span className="is-term" aria-hidden="true" />术语</li>
        <li><span className="is-source" aria-hidden="true" />出自的书</li>
      </ul>

      <p className="xy-dj-graph-hint">
        {picked
          ? `已选中「${rareSafeText(picked.word)}」：相关连线已加粗，再点一下或按 Esc 收起。`
          : "线上的字 = 原文里同句说法；下方书名连线越粗，这本书中命中越多。"}
      </p>

      <div className="xy-dj-graph-box" ref={boxRef}>
        {!ready && (
          <p className="xy-dj-graph-state" role="status">
            正在载入人名 / 书名 / 术语名录…
          </p>
        )}
        {ready && res && !hasTexts && !textsErr && (
          <p className="xy-dj-graph-state" role="status">
            正在整理命中段原文…
          </p>
        )}
        {ready && textsErr && !hasTexts && (
          <p className="xy-dj-graph-state" role="alert">
            暂时无法读取命中段原文（{textsErr}）。
            {onRetryTexts && (
              <button type="button" className="xy-dj-entcard-link ml-1" onClick={onRetryTexts}>
                重试
              </button>
            )}
          </p>
        )}
        {ready && hasTexts && entities.length === 0 && (
          <p className="xy-dj-graph-state">
            这次的命中段里未识别出其他同现人名、书名或术语{sources.length ? "，下方仅列出出自的书" : ""}。
          </p>
        )}

        {showSvg && (
          <DianjiGraphSvg
            q={q}
            layout={layout}
            centerSub={centerSub}
            selectedId={selectedId}
            onSelectId={setSelectedId}
            onNodeClick={handleNodeClick}
            onNodeDoubleClick={handleNodeDoubleClick}
          />
        )}

        {picked && <div className="xy-dj-graph-dock">{renderPickedCard()}</div>}
      </div>

      <p className="xy-dj-graph-foot">
        {hasTexts && res
          ? res.textsTruncated
            ? `命中共 ${res.totalParas ?? res.hits.length} 段，图谱统计相关度靠前的 ${parasShown} 段；`
            : `图谱统计命中的全部 ${parasShown} 段；`
          : ""}
        由正文里识别出的人名、书名、术语按「同段共现」算出。单击看详情与全库分布，双击切换为中心词。
      </p>
    </aside>
  );
}
