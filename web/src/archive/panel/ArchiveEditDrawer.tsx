import { useEffect, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { X } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { useEscapeKey } from "@/hooks/useEscapeKey";
import { FieldSelect } from "../../components/shared";
import type { ResultProvenance, SavedCalculation } from "../../types";
import { archiveKindLabel, formatArchiveTime } from "../archiveWorkspacePrefs";
import { ARCHIVE_MEMO_KINDS } from "../types";
import {
  isCurrentCloudScope,
  parseTags,
  type ArchiveFacetCounts,
  type EditDraft,
} from "./archivePanelUtils";

export interface ArchiveEditDrawerProps {
  edit: EditDraft | null;
  setEdit: Dispatch<SetStateAction<EditDraft | null>>;
  conflict: SavedCalculation | null;
  setConflict: Dispatch<SetStateAction<SavedCalculation | null>>;
  busy: boolean;
  facetCounts: ArchiveFacetCounts;
  editOpener: MutableRefObject<HTMLButtonElement | null>;
  onSaveEdit: () => void;
  onRefresh: () => void;
  onSaveCopy: (chart: SavedCalculation, provenance: ResultProvenance) => void;
}

export function ArchiveEditDrawer({
  edit,
  setEdit,
  conflict,
  setConflict,
  busy,
  facetCounts,
  editOpener,
  onSaveEdit,
  onRefresh,
  onSaveCopy,
}: ArchiveEditDrawerProps) {
  const editPanel = useRef<HTMLElement>(null);

  useEffect(() => {
    if (edit?.id) {
      editPanel.current?.focus();
      editPanel.current?.scrollIntoView?.({ block: "start" });
    } else if (editOpener.current?.isConnected) {
      editOpener.current.focus();
      editOpener.current = null;
    }
  }, [edit?.id, editOpener]);

  useEscapeKey(
    Boolean(edit) && !busy,
    () => {
      setEdit(null);
      setConflict(null);
    },
    { preventDefault: true },
  );

  if (!edit || (edit.scope && !isCurrentCloudScope(edit.scope))) return null;

  const memoKindsFilled = ARCHIVE_MEMO_KINDS.filter((entry) => (edit.memos[entry.kind] ?? "").trim()).map(
    (entry) => entry.label,
  );

  return (
    <div
      className="xy-archive-drawer-backdrop fixed inset-0 z-(--xy-z-modal) flex justify-end bg-black/45 max-md:items-end"
      onClick={() => {
        if (!busy) {
          setEdit(null);
          setConflict(null);
        }
      }}
    >
      <section
        ref={editPanel}
        className="xy-archive-edit-drawer archive-edit"
        tabIndex={-1}
        aria-label="编辑档案"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="xy-archive-drawer-header">
          <div className="min-w-0">
            <h2>编辑档案</h2>
            <div className="xy-archive-drawer-sub">
              {edit.kind && <span className="tag xy-archive-kind-tag">{archiveKindLabel(edit.kind)}</span>}
              {edit.updatedAt && (
                <span className="xy-telemetry-num text-xs text-xy-text-muted">
                  {formatArchiveTime(edit.updatedAt).exact}
                </span>
              )}
            </div>
          </div>
          <ShadcnButton
            variant="ghost"
            size="icon-sm"
            type="button"
            aria-label="关闭编辑抽屉"
            onClick={() => {
              setEdit(null);
              setConflict(null);
            }}
          >
            <X size={16} aria-hidden="true" />
          </ShadcnButton>
        </header>

        <div className="xy-archive-drawer-body">
          <label>
            档案名称
            <ShadcnInput
              disabled={busy || !!conflict}
              value={edit.name}
              onChange={(e) => setEdit({ ...edit, name: e.target.value })}
            />
          </label>

          <label>
            档案备注
            <ShadcnTextarea
              disabled={busy || !!conflict}
              value={edit.notes}
              onChange={(e) => setEdit({ ...edit, notes: e.target.value })}
            />
          </label>

          {!edit.scope && (
            <>
              <label>
                档案标签
                <ShadcnInput
                  disabled={busy || !!conflict}
                  value={edit.tags}
                  placeholder="例如：重要，事业"
                  onChange={(e) => setEdit({ ...edit, tags: e.target.value })}
                />
              </label>
              <small className="text-xy-text-muted">多个标签用逗号分隔；最多 20 个、每个 40 字。</small>

              {facetCounts.tags.length > 0 && (
                <div className="xy-archive-facet-chips" aria-label="快捷添加已有标签">
                  {facetCounts.tags.slice(0, 12).map(([t]) => {
                    const currentTags = parseTags(edit.tags);
                    const exists = currentTags.includes(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        disabled={busy || !!conflict}
                        className={`xy-archive-facet-chip ${exists ? "is-active" : ""}`}
                        onClick={() => {
                          const next = exists ? currentTags.filter((x) => x !== t) : [...currentTags, t];
                          setEdit({ ...edit, tags: next.join("，") });
                        }}
                      >
                        #{t}
                      </button>
                    );
                  })}
                </div>
              )}

              <label>
                档案分组
                <ShadcnInput
                  disabled={busy || !!conflict}
                  value={edit.group}
                  placeholder="例如：甲组、家人、案例研究"
                  onChange={(e) => setEdit({ ...edit, group: e.target.value })}
                />
              </label>

              {facetCounts.groups.length > 0 && (
                <div className="xy-archive-facet-chips" aria-label="快捷选择已有分组">
                  {facetCounts.groups.slice(0, 10).map(([g]) => (
                    <button
                      key={g}
                      type="button"
                      disabled={busy || !!conflict}
                      className={`xy-archive-facet-chip ${edit.group.trim() === g ? "is-active" : ""}`}
                      onClick={() => setEdit({ ...edit, group: edit.group.trim() === g ? "" : g })}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              )}

              <label className="checkbox xy-archive-pin-checkbox">
                <span>置顶档案</span>
                <Checkbox
                  disabled={busy || !!conflict}
                  checked={edit.pinned}
                  onCheckedChange={(checked) => setEdit({ ...edit, pinned: checked })}
                />
              </label>

              <FieldSelect
                label="备注技法"
                disabled={busy || !!conflict}
                value={edit.memoKind}
                onChange={(value) => setEdit({ ...edit, memoKind: value })}
                options={ARCHIVE_MEMO_KINDS.map((entry) => ({ value: entry.kind, label: entry.label }))}
              />

              <label>
                技法备注
                <ShadcnTextarea
                  disabled={busy || !!conflict}
                  value={edit.memos[edit.memoKind] ?? ""}
                  onChange={(e) => setEdit({ ...edit, memos: { ...edit.memos, [edit.memoKind]: e.target.value } })}
                />
              </label>
              <small className="text-xy-text-muted">
                已有备注：{memoKindsFilled.length ? memoKindsFilled.join("、") : "无"}（每路最多 20,000 字）
              </small>
            </>
          )}

          {conflict && (
            <div className="xy-archive-conflict-box">
              <p role="alert" className="danger">
                云端记录已更新。请比较最新内容和草稿，选择保留最新版本或另存副本。
              </p>
              <div className="xy-archive-conflict-grid">
                <div className="xy-archive-conflict-col">
                  <h3>云端最新版本</h3>
                  <p>{conflict.name}</p>
                  <p>{conflict.notes}</p>
                </div>
                <div className="xy-archive-conflict-col">
                  <h3>当前草稿</h3>
                  <p>{edit.name}</p>
                  <p>{edit.notes}</p>
                </div>
              </div>
            </div>
          )}
        </div>

        <footer className="xy-archive-drawer-footer">
          {conflict ? (
            <div className="actions w-full justify-end">
              <ShadcnButton
                variant="outline"
                size="sm"
                type="button"
                onClick={() => {
                  setEdit(null);
                  setConflict(null);
                  onRefresh();
                }}
              >
                保留最新版本
              </ShadcnButton>
              <ShadcnButton
                variant="default"
                size="sm"
                type="button"
                onClick={() => {
                  if (edit.scope && isCurrentCloudScope(edit.scope)) {
                    onSaveCopy(
                      { ...conflict, name: edit.name, notes: edit.notes },
                      { origin: "cloud", id: conflict.id!, ...edit.scope },
                    );
                  }
                  setEdit(null);
                  setConflict(null);
                }}
              >
                草稿另存新副本
              </ShadcnButton>
            </div>
          ) : (
            <div className="actions w-full justify-end">
              <ShadcnButton variant="ghost" size="sm" type="button" onClick={() => setEdit(null)}>
                取消编辑
              </ShadcnButton>
              <ShadcnButton variant="default" size="sm" type="button" disabled={busy} onClick={onSaveEdit}>
                保存修改
              </ShadcnButton>
            </div>
          )}
        </footer>
      </section>
    </div>
  );
}
