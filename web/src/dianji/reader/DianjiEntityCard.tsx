import { navigateAppPath } from "../../routes/router";
import React, { useEffect, useRef, useState } from "react";
import { BookOpen, Search, ScrollText, X } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Textarea } from "../../components/ui/textarea";
import { SegmentedControl } from "../../components/ui/segmented-control";
import { dispatchOpenDianshi } from "../../dianshi/data/dianshiBridge";
import { rareSafeText } from "../../platform/rareChars";
import { searchDianji } from "../dianjiClient";
import {
  DIANJI_ENTITY_KIND_LABELS,
  DIANJI_TERM_NOTE_MAX,
  listUserTerms,
  removeUserTerm,
  saveUserTerm,
  type DianjiEntityHit,
  type DianjiEntityKind,
  type DianjiUserTerm,
} from "../dianjiEntities";
import type { DianjiSearchResponse } from "../dianjiTypes";

const KIND_OPTIONS: Array<{ value: DianjiEntityKind; label: string }> = [
  { value: "term", label: DIANJI_ENTITY_KIND_LABELS.term },
  { value: "person", label: DIANJI_ENTITY_KIND_LABELS.person },
  { value: "book", label: DIANJI_ENTITY_KIND_LABELS.book },
];

const DIST_BOOKS = 6;

export interface DianjiEntityCardAction {
  label: string;
  primary?: boolean;
  onClick: () => void;
}

export function CardDist({ facets }: { facets?: DianjiSearchResponse["facets"] | null }) {
  const books = facets?.book || [];
  const eras = facets?.era || [];
  if (!books.length && !eras.length) {
    return <p className="xy-dj-entcard-count">本库未检出出现记录。</p>;
  }
  const max = Math.max(1, ...books.map((b) => b.count));
  return (
    <div className="xy-dj-entcard-dist">
      <div>
        <div className="xy-dj-entcard-dist-h">按书分布（段）</div>
        <ul className="xy-dj-entcard-dist-bars">
          {books.slice(0, DIST_BOOKS).map((b) => (
            <li key={b.id} title={`《${b.title}》${b.count} 段`}>
              <span className="xy-dj-entcard-dist-name xuanyu-script-keep">{rareSafeText(b.title)}</span>
              <span className="xy-dj-entcard-dist-track" aria-hidden="true">
                <span
                  className="xy-dj-entcard-dist-fill"
                  style={{ width: `${Math.max(4, Math.round((b.count / max) * 100))}%` }}
                />
              </span>
              <span className="xy-telemetry-num">{b.count}</span>
            </li>
          ))}
        </ul>
        {books.length > DIST_BOOKS && (
          <div className="xy-dj-entcard-dist-more">其余 {books.length - DIST_BOOKS} 本</div>
        )}
      </div>
      <div>
        <div className="xy-dj-entcard-dist-h">按时代（段）</div>
        <ul className="xy-dj-entcard-dist-eras">
          {eras.map((e) => (
            <li key={e.name}>
              <span>{e.name}</span>
              <span className="xy-telemetry-num">{e.count}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export interface DianjiEntityCardProps {
  hit: DianjiEntityHit & { key?: string };
  onClose: () => void;
  onSearchAll?: (word: string) => void;
  onOpenBook?: (bookId: string) => void;
  actions?: DianjiEntityCardAction[];
  distOpen?: boolean;
  editable?: boolean;
  onToast?: (msg: string, undo?: () => void, actionLabel?: string) => void;
  className?: string;
}

export function DianjiEntityCard({
  hit,
  onClose,
  onSearchAll,
  onOpenBook,
  actions,
  distOpen = false,
  editable = true,
  onToast,
  className = "",
}: DianjiEntityCardProps) {
  const ent = hit.ent;
  const word = ent.surface || ent.label;
  const [count, setCount] = useState<{
    hits?: number;
    books?: number;
    facets?: DianjiSearchResponse["facets"] | null;
    err?: boolean;
  } | null>(null);
  const [editing, setEditing] = useState(false);
  const [kind, setKind] = useState<DianjiEntityKind>(ent.kind);
  const [note, setNote] = useState(ent.note || "");
  const [dist, setDist] = useState(distOpen);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let dead = false;
    setCount(null);
    searchDianji({ q: word, limit: 1, exact: true })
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
        if (!dead) setCount({ err: true });
      });
    return () => {
      dead = true;
    };
  }, [word]);

  useEffect(() => {
    setEditing(false);
    setKind(ent.kind);
    setNote(ent.note || "");
  }, [ent]);

  useEffect(() => {
    const opener = typeof document !== "undefined" ? (document.activeElement as HTMLElement | null) : null;
    const el = rootRef.current;
    el?.focus({ preventScroll: true });
    return () => {
      const now = document.activeElement;
      if (opener && opener.isConnected && (!now || now === document.body || (el && el.contains(now)))) {
        opener.focus({ preventScroll: true });
      }
    };
  }, []);

  const handleMute = () => {
    const prev = listUserTerms().find((x) => x.word === word) || null;
    const res = saveUserTerm({ word, kind: "mute", note: "" });
    if (res.full) {
      onToast?.("词表已满，请先删掉一些词条");
      return;
    }
    if (!res.ok) {
      onToast?.("没能保存：本机存储空间不足，请清理后再试");
      return;
    }
    onClose();
    onToast?.(
      `「${word}」已设为不再标注`,
      () => {
        if (prev) saveUserTerm(prev);
        else if (res.entry) removeUserTerm(res.entry.id);
      },
      "撤销",
    );
  };

  const handleSave = () => {
    const res = saveUserTerm({ id: ent.user || undefined, word, kind, note: note.trim() });
    if (res.full) {
      onToast?.("词表已满，请先删掉一些词条");
      return;
    }
    if (!res.ok) {
      onToast?.("没能保存：本机存储空间不足，请清理后再试");
      return;
    }
    setEditing(false);
    onToast?.(ent.user ? "词条说明已更新" : "已加入我的词表");
  };

  const handleRemove = () => {
    if (!ent.user) return;
    const prev = listUserTerms().find((x) => x.id === ent.user);
    const res = removeUserTerm(ent.user);
    if (!res.ok) {
      onToast?.("没能删除：本机存储暂不可写");
      return;
    }
    onClose();
    onToast?.(
      `已从我的词表移除「${word}」`,
      prev ? () => saveUserTerm(prev) : undefined,
      "撤销",
    );
  };

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      role="dialog"
      aria-label={`${DIANJI_ENTITY_KIND_LABELS[ent.kind] || ""}：${ent.label}`}
      data-testid="dianji-entity-card"
      className={`xy-dj-entcard${className ? ` ${className}` : ""}`}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="xy-dj-entcard-head">
        <strong className="xy-dj-entcard-word xuanyu-script-keep">{rareSafeText(word)}</strong>
        {ent.label && ent.label !== word && ent.kind !== "book" && (
          <span className="xy-dj-entcard-sub">名录作「{ent.label}」</span>
        )}
        <span className={`xy-dj-ent-badge is-${ent.kind}`}>{DIANJI_ENTITY_KIND_LABELS[ent.kind]}</span>
        {ent.sub && <span className="xy-dj-entcard-sub">{ent.sub}</span>}
        <button
          type="button"
          className="xy-dj-icon-close ml-auto"
          aria-label="收起实体卡片"
          onClick={onClose}
        >
          <X className="size-3.5" />
        </button>
      </div>

      {ent.note && <p className="xy-dj-entcard-note">{ent.note}</p>}

      <div className="xy-dj-entcard-countrow">
        <p className="xy-dj-entcard-count" role="status">
          {!count
            ? "正在统计本库出现次数…"
            : count.err
              ? "暂时没查到全库统计"
              : `「${word}」全库出现 ${count.hits} 处 · 见于 ${count.books} 本书`}
        </p>
        {count && !count.err && (count.hits || 0) > 0 && (
          <button
            type="button"
            className="xy-dj-link-btn"
            aria-expanded={dist}
            onClick={() => setDist((v) => !v)}
          >
            {dist ? "收起分布" : "全库分布"}
          </button>
        )}
      </div>

      {dist && count && !count.err && (count.hits || 0) > 0 && <CardDist facets={count.facets} />}

      <div className="xy-dj-entcard-acts">
        {actions && actions.length > 0 ? (
          actions.map((a) => (
            <Button key={a.label} size="xs" variant={a.primary ? "default" : "outline"} onClick={a.onClick}>
              {a.label}
            </Button>
          ))
        ) : (
          onSearchAll && (
            <Button size="xs" onClick={() => onSearchAll(word)}>
              <Search className="size-3" /> 全库检索
            </Button>
          )
        )}
        {ent.bookId && onOpenBook && (
          <Button size="xs" variant="outline" onClick={() => onOpenBook(ent.bookId!)}>
            <BookOpen className="size-3" /> 打开这本书
          </Button>
        )}
        {ent.kind === "person" && ent.id.startsWith("p:") && (
          <Button
            size="xs"
            variant="outline"
            onClick={() => {
              onClose();
              dispatchOpenDianshi({ channel: "people", subtab: "figures", figureSlug: ent.id.slice(2) });
              navigateAppPath("/xuanshi/figures");
            }}
          >
            <ScrollText className="size-3" /> 玄史列传
          </Button>
        )}
        {ent.kind === "term" && ent.id.startsWith("t:") && (
          <Button
            size="xs"
            variant="outline"
            onClick={() => {
              onClose();
              dispatchOpenDianshi({
                channel: "people",
                subtab: "encyclopedia",
                encEntry: { cat: ent.sub === "天象" ? "terms" : "techniques", slug: ent.id.slice(2) },
              });
              navigateAppPath("/xuanshi/encyclopedia");
            }}
          >
            <ScrollText className="size-3" /> 术数百科
          </Button>
        )}
        {editable && (
          <Button size="xs" variant="outline" aria-expanded={editing} onClick={() => setEditing((v) => !v)}>
            {ent.user ? "改说明" : "加进我的词表"}
          </Button>
        )}
        {editable &&
          (ent.user ? (
            <Button size="xs" variant="ghost" className="text-xy-danger" onClick={handleRemove}>
              从词表删除
            </Button>
          ) : (
            <Button size="xs" variant="ghost" onClick={handleMute} title="这个词以后不再标出">
              标错了 · 不要标
            </Button>
          ))}
      </div>

      {editing && editable && (
        <div className="xy-dj-entcard-edit">
          <SegmentedControl<DianjiEntityKind>
            ariaLabel="词条分类"
            value={kind}
            onValueChange={setKind}
            options={KIND_OPTIONS}
          />
          <Textarea
            aria-label="词条说明"
            rows={2}
            maxLength={DIANJI_TERM_NOTE_MAX}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="写一句说明（可留空）"
            className="xy-dj-textarea min-h-0"
          />
          <div className="flex justify-end gap-1.5">
            <Button size="xs" variant="ghost" onClick={() => setEditing(false)}>
              取消
            </Button>
            <Button size="xs" onClick={handleSave}>
              保存
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function UserTermList({
  terms,
  onToast,
}: {
  terms: readonly DianjiUserTerm[];
  onToast?: (msg: string, undo?: () => void, actionLabel?: string) => void;
}) {
  if (!terms.length) {
    return (
      <p className="xy-dj-side-hint">
        还没有自定义词条。点击正文中的实体可加入我的词表，或在上方直接添加。
      </p>
    );
  }
  return (
    <ul className="xy-dj-termlist" aria-label="我的词表与屏蔽词">
      {terms.map((t) => (
        <li key={t.id} className="xy-dj-termlist-row">
          <strong className="xuanyu-script-keep">{t.word}</strong>
          <span className={`xy-dj-ent-badge is-${t.kind}`}>
            {t.kind === "mute" ? "不标" : DIANJI_ENTITY_KIND_LABELS[t.kind]}
          </span>
          {t.note && (
            <span className="xy-dj-termlist-note" title={t.note}>
              {t.note}
            </span>
          )}
          <button
            type="button"
            className="xy-dj-link-btn ml-auto"
            onClick={() => {
              const res = removeUserTerm(t.id);
              if (!res.ok) {
                onToast?.("没能删除：本机存储暂不可写");
                return;
              }
              onToast?.(
                t.kind === "mute" ? `「${t.word}」已恢复标注` : `已删除词条「${t.word}」`,
                () => saveUserTerm(t),
                "撤销",
              );
            }}
          >
            {t.kind === "mute" ? "恢复标注" : "删除"}
          </button>
        </li>
      ))}
    </ul>
  );
}
