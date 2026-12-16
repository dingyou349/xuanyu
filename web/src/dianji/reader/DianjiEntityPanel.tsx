import { useState } from "react";
import { Plus, SlidersHorizontal } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { SegmentedControl } from "../../components/ui/segmented-control";
import {
  DIANJI_ENTITY_KIND_LABELS,
  DIANJI_TERM_NOTE_MAX,
  saveUserTerm,
  type DianjiEntityHit,
  type DianjiEntityKind,
  type DianjiUserTerm,
} from "../dianjiEntities";
import { UserTermList } from "./DianjiEntityCard";

const KINDS: readonly DianjiEntityKind[] = ["person", "book", "term"];

export interface DianjiEntityRow {
  id: string;
  kind: DianjiEntityKind;
  label: string;
  sub: string;
  user: boolean;
  surfaces: string[];
  at: string[];
}

/**
 * Collapses per-paragraph `chapterEntities` hits into one row per unique entity
 * in order of first appearance, recording every `"para:start"` location key.
 */
export function chapterEntityList(entsByPara: ReadonlyArray<readonly DianjiEntityHit[]> | null | undefined): DianjiEntityRow[] {
  const rows: DianjiEntityRow[] = [];
  const byId = new Map<string, DianjiEntityRow>();
  (entsByPara || []).forEach((list, p) => {
    (list || []).forEach((x) => {
      const ent = x?.ent;
      if (!ent) return;
      const id = ent.id || `${ent.kind}:${ent.label}`;
      let row = byId.get(id);
      if (!row) {
        row = {
          id,
          kind: ent.kind,
          label: ent.label || ent.surface || "",
          sub: ent.sub || "",
          user: Boolean(ent.user),
          surfaces: [],
          at: [],
        };
        byId.set(id, row);
        rows.push(row);
      }
      row.at.push(`${p}:${x.start}`);
      const s = ent.surface || ent.label;
      if (s && !row.surfaces.includes(s)) row.surfaces.push(s);
    });
  });
  return rows;
}

export interface DianjiEntityPanelProps {
  rows: readonly DianjiEntityRow[];
  userTerms: readonly DianjiUserTerm[];
  enabled: boolean;
  ready: boolean;
  activeKey: string;
  onOpen: (key: string) => void;
  onEnable: () => void;
  onToast?: (msg: string, undo?: () => void, actionLabel?: string) => void;
}

export function DianjiEntityPanel({
  rows,
  userTerms,
  enabled,
  ready,
  activeKey,
  onOpen,
  onEnable,
  onToast,
}: DianjiEntityPanelProps) {
  const [kindFilter, setKindFilter] = useState<"all" | DianjiEntityKind>("all");
  const [addingOpen, setAddingOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [newWord, setNewWord] = useState("");
  const [newKind, setNewKind] = useState<DianjiEntityKind>("term");
  const [newNote, setNewNote] = useState("");

  const handleAddTerm = () => {
    const clean = newWord.trim();
    if (Array.from(clean).length < 2) {
      onToast?.("词条至少输入两个字");
      return;
    }
    const res = saveUserTerm({ word: clean, kind: newKind, note: newNote.trim() });
    if (res.full) {
      onToast?.("词表已满，请先删掉一些词条");
      return;
    }
    if (!res.ok) {
      onToast?.("没能保存词条，请稍后重试");
      return;
    }
    setNewWord("");
    setNewNote("");
    setAddingOpen(false);
    onToast?.(`已将「${clean}」加入我的词表`);
  };

  if (!enabled) {
    return (
      <div className="xy-dj-side-empty">
        <p className="xy-dj-side-hint">正文里的名物标注（人名、书名、术语）已关闭。</p>
        <Button size="xs" onClick={onEnable}>
          开启名物标注
        </Button>
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="xy-dj-side-empty" role="status">
        <p className="xy-dj-side-hint">正在载入人名、书名与术语名录…</p>
      </div>
    );
  }

  const counts: Record<DianjiEntityKind, number> = { person: 0, book: 0, term: 0 };
  for (const r of rows) counts[r.kind] += 1;
  const activeKind = kindFilter === "all" || counts[kindFilter] > 0 ? kindFilter : "all";
  const shown = activeKind === "all" ? rows : rows.filter((r) => r.kind === activeKind);
  const groups = KINDS.map((k) => ({ kind: k, rows: shown.filter((r) => r.kind === k) })).filter(
    (g) => g.rows.length > 0,
  );

  const filterOptions: Array<{ value: "all" | DianjiEntityKind; label: string }> = [
    { value: "all", label: "全部" },
    ...KINDS.filter((k) => counts[k] > 0).map((k) => ({
      value: k,
      label: `${DIANJI_ENTITY_KIND_LABELS[k]} ${counts[k]}`,
    })),
  ];

  return (
    <div className="xy-dj-ents" data-testid="dianji-entity-panel">
      <div className="xy-dj-ents-toolbar">
        <Button
          size="xs"
          variant={addingOpen ? "secondary" : "outline"}
          aria-expanded={addingOpen}
          onClick={() => setAddingOpen((v) => !v)}
        >
          <Plus className="size-3" /> 添加词条
        </Button>
        <Button
          size="xs"
          variant={manageOpen ? "secondary" : "ghost"}
          aria-expanded={manageOpen}
          onClick={() => setManageOpen((v) => !v)}
        >
          <SlidersHorizontal className="size-3" /> 我的词表 ({userTerms.length})
        </Button>
      </div>

      {addingOpen && (
        <div className="xy-dj-term-form" aria-label="添加自定义词条">
          <Input
            aria-label="词条文字"
            value={newWord}
            onChange={(e) => setNewWord(e.target.value)}
            placeholder="输入 2 字以上的人名、书名或术语…"
            className="h-7 text-xs"
          />
          <SegmentedControl<DianjiEntityKind>
            ariaLabel="自定义词条分类"
            value={newKind}
            onValueChange={setNewKind}
            options={KINDS.map((k) => ({ value: k, label: DIANJI_ENTITY_KIND_LABELS[k] }))}
          />
          <Input
            aria-label="词条备注"
            maxLength={DIANJI_TERM_NOTE_MAX}
            value={newNote}
            onChange={(e) => setNewNote(e.target.value)}
            placeholder="一句说明（选填）"
            className="h-7 text-xs"
          />
          <div className="flex justify-end gap-1.5">
            <Button size="xs" variant="ghost" onClick={() => setAddingOpen(false)}>
              取消
            </Button>
            <Button size="xs" onClick={handleAddTerm}>
              保存词条
            </Button>
          </div>
        </div>
      )}

      {manageOpen && (
        <div className="xy-dj-term-manage">
          <UserTermList terms={userTerms} onToast={onToast} />
        </div>
      )}

      {rows.length === 0 ? (
        <p className="xy-dj-side-hint">
          本卷未认出人名、书名或术语。你可以在上方添加自定义词条，全书库都会自动标出。
        </p>
      ) : (
        <>
          {filterOptions.length > 1 && (
            <SegmentedControl<"all" | DianjiEntityKind>
              ariaLabel="按实体类别筛选"
              value={activeKind}
              onValueChange={setKindFilter}
              options={filterOptions}
            />
          )}
          <p className="xy-dj-side-hint">
            本卷认出 {rows.length} 个词（每节仅标首见）；点击跳到正文并打开说明，再点切到下一处。
          </p>
          {groups.map((g) => (
            <section
              key={g.kind}
              className="xy-dj-ents-group"
              aria-label={`${DIANJI_ENTITY_KIND_LABELS[g.kind]} ${g.rows.length} 个`}
            >
              <h4 className="xy-dj-ents-group-h">
                <span>{DIANJI_ENTITY_KIND_LABELS[g.kind]}</span>
                <span className="xy-telemetry-num">{g.rows.length}</span>
              </h4>
              <ul className="xy-dj-ents-list">
                {g.rows.map((r) => {
                  const at = r.at.indexOf(activeKey);
                  const other = r.surfaces.filter((s) => s !== r.label);
                  const nextKey = r.at[at >= 0 ? (at + 1) % r.at.length : 0];
                  return (
                    <li key={r.id}>
                      <button
                        type="button"
                        className={`xy-dj-ents-row xuanyu-script-keep${at >= 0 ? " is-on" : ""}`}
                        aria-current={at >= 0 ? "true" : undefined}
                        onClick={() => onOpen(nextKey)}
                        title={
                          r.at.length > 1
                            ? at >= 0
                              ? `跳到下一处（本卷共标 ${r.at.length} 处）`
                              : `跳到第一处（本卷共标 ${r.at.length} 处，再点跳下一处）`
                            : "跳到这一处并查看说明"
                        }
                      >
                        <span className={`xy-dj-ent-badge is-${r.kind}`} aria-hidden="true">
                          {DIANJI_ENTITY_KIND_LABELS[r.kind]}
                        </span>
                        <span className="xy-dj-ents-label">{r.label}</span>
                        {r.user && <span className="xy-dj-ents-user">自定</span>}
                        {other.length > 0 && r.kind !== "book" && (
                          <span className="xy-dj-ents-alt">文中作「{other.join("」「")}」</span>
                        )}
                        <span className="xy-dj-ents-n xy-telemetry-num">
                          {at >= 0 && r.at.length > 1 ? `第 ${at + 1}/${r.at.length} 处` : `${r.at.length} 处`}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </>
      )}
    </div>
  );
}
