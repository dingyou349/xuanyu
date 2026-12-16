import React, { useEffect, useState } from "react";
import { Button } from "../../components/ui/button";
import { rareSafeText } from "../../platform/rareChars";
import { searchDianji } from "../dianjiClient";
import { DIANJI_ENTITY_KIND_LABELS, type DianjiEntityInfo } from "../dianjiEntities";
import type { DianjiSearchResponse } from "../dianjiTypes";

const MINI_DIST_BOOKS = 6;

export interface GraphEntityAction {
  label: string;
  primary?: boolean;
  onClick: () => void;
}

export interface GraphEntityRelation {
  clause: string;
  where?: string;
  onOpen?: () => void;
}

export interface DianjiGraphEntityCardProps {
  ent: DianjiEntityInfo;
  relation?: GraphEntityRelation | null;
  facts?: readonly string[];
  actions?: readonly GraphEntityAction[];
  distDefaultOpen?: boolean;
  onOpenBook?: (bookId: string) => void;
  onClose: () => void;
}

interface CorpusCountState {
  hits: number;
  books: number;
  facets: DianjiSearchResponse["facets"] | null;
  err?: boolean;
}

/** Compact book + era distribution mini-card shown inside the radial graph entity card. */
export function EntityDistMiniCard({
  facets,
}: {
  facets: DianjiSearchResponse["facets"] | null;
}) {
  const books = facets?.book || [];
  const eras = facets?.era || [];
  if (!books.length && !eras.length) {
    return <p className="xy-dj-entcard-count">本库未见其他出处。</p>;
  }
  const max = Math.max(1, ...books.map((b) => b.count));

  return (
    <div className="xy-dj-entcard-dist" data-testid="dianji-entity-dist-mini">
      <div>
        <div className="xy-dj-entcard-dist-h">按书（段）</div>
        <ul className="xy-dj-entcard-dist-bars">
          {books.slice(0, MINI_DIST_BOOKS).map((b) => {
            const pct = Math.max(4, Math.round((b.count / max) * 100));
            return (
              <li key={b.id} title={`《${b.title}》${b.count} 段`}>
                <span className="xuanyu-script-keep">{rareSafeText(b.title)}</span>
                <span className="xy-dj-entcard-track" aria-hidden="true">
                  <span style={{ width: `${pct}%` }} />
                </span>
                <i className="xy-telemetry-num">{b.count}</i>
              </li>
            );
          })}
        </ul>
        {books.length > MINI_DIST_BOOKS && (
          <div className="xy-dj-entcard-dist-more">其余 {books.length - MINI_DIST_BOOKS} 本</div>
        )}
      </div>
      <div>
        <div className="xy-dj-entcard-dist-h">按时代（段）</div>
        <ul className="xy-dj-entcard-dist-eras">
          {eras.map((e) => (
            <li key={e.name}>
              <span>{e.name}</span>
              <i className="xy-telemetry-num">{e.count}</i>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function DianjiGraphEntityCard({
  ent,
  relation = null,
  facts = [],
  actions = [],
  distDefaultOpen = false,
  onOpenBook,
  onClose,
}: DianjiGraphEntityCardProps) {
  const word = ent.surface || ent.label;
  const [count, setCount] = useState<CorpusCountState | null>(null);
  const [distOpen, setDistOpen] = useState(distDefaultOpen);

  useEffect(() => {
    setDistOpen(distDefaultOpen);
  }, [ent.id, distDefaultOpen]);

  useEffect(() => {
    let dead = false;
    const ctrl = new AbortController();
    setCount(null);
    searchDianji({ q: word, limit: 1, exact: true }, ctrl.signal)
      .then((r) => {
        if (!dead) {
          setCount({
            hits: Number(r.totalHits) || 0,
            books: Number(r.bookHits) || 0,
            facets: r.facets || null,
          });
        }
      })
      .catch(() => {
        if (!dead && !ctrl.signal.aborted) {
          setCount({ hits: 0, books: 0, facets: null, err: true });
        }
      });
    return () => {
      dead = true;
      ctrl.abort();
    };
  }, [word]);

  const safeWord = rareSafeText(word);
  const kindLabel = DIANJI_ENTITY_KIND_LABELS[ent.kind] || "";

  return (
    <div
      className="xy-dj-entcard"
      role="region"
      aria-label={`${kindLabel}：${ent.label}`}
      data-testid="dianji-graph-entity-card"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="xy-dj-entcard-head">
        <b className="xuanyu-script-keep">{safeWord}</b>
        {ent.label && ent.label !== word && ent.kind !== "book" && (
          <span className="xy-dj-entcard-sub">名录作「{rareSafeText(ent.label)}」</span>
        )}
        {kindLabel && <span className={`xy-dj-entcard-kind is-${ent.kind}`}>{kindLabel}</span>}
        {ent.sub && <span className="xy-dj-entcard-sub">{ent.sub}</span>}
      </div>

      {ent.note && <p className="xy-dj-entcard-note">{rareSafeText(ent.note)}</p>}

      {relation?.clause && (
        <p className="xy-dj-entcard-rel">
          原文：「<span className="xuanyu-script-keep">{rareSafeText(relation.clause)}</span>」
          {relation.where &&
            (relation.onOpen ? (
              <button
                type="button"
                className="xy-dj-entcard-link xuanyu-script-keep"
                onClick={relation.onOpen}
                title="打开这一段"
              >
                {rareSafeText(relation.where)}
              </button>
            ) : (
              <span className="xuanyu-script-keep">{rareSafeText(relation.where)}</span>
            ))}
        </p>
      )}

      {facts.map((line) => (
        <p key={line} className="xy-dj-entcard-fact">
          {line}
        </p>
      ))}

      <div className="xy-dj-entcard-countrow">
        <p className="xy-dj-entcard-count" role="status">
          {!count
            ? "正在统计本库出处…"
            : count.err
              ? "暂时无法统计全库出处"
              : `「${safeWord}」本库出现 ${count.hits} 处 · 在 ${count.books} 本书里`}
        </p>
        {count && !count.err && count.hits > 0 && (
          <button
            type="button"
            className="xy-dj-entcard-link"
            aria-expanded={distOpen}
            onClick={() => setDistOpen((v) => !v)}
          >
            {distOpen ? "收起分布" : "全库分布"}
          </button>
        )}
      </div>

      {distOpen && count && !count.err && count.hits > 0 && (
        <EntityDistMiniCard facets={count.facets} />
      )}

      <div className="xy-dj-entcard-actions">
        {actions.map((act) => (
          <Button
            key={act.label}
            size="xs"
            variant={act.primary ? "default" : "outline"}
            onClick={act.onClick}
          >
            {act.label}
          </Button>
        ))}
        {ent.bookId && onOpenBook && (
          <Button size="xs" variant="outline" onClick={() => onOpenBook(ent.bookId!)}>
            打开这本书
          </Button>
        )}
        <Button size="xs" variant="ghost" onClick={onClose} aria-label="收起实体卡">
          收起
        </Button>
      </div>
    </div>
  );
}
