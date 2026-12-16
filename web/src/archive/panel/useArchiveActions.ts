import { useRef, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { api, ApiError, getSession, getSessionGeneration } from "../../api";
import type { CalculationSummary, ResultProvenance, SavedCalculation } from "../../types";
import type { BackupImportResult } from "../backup";
import { readCloudArchive } from "../cloudDto";
import { archiveRepository } from "../repository";
import { archiveError } from "../SavePanel";
import {
  ARCHIVE_MEMO_KINDS,
  resolvedMetadata,
  validateCalculation,
  type ArchiveRecord,
  type ArchiveSummary,
} from "../types";
import { createArchiveBatchAndExportActions } from "./archiveBatchAndExport";
import {
  collectLocalChanges,
  isCurrentCloudScope,
  localChart,
  rowPinned,
  type CloudScope,
  type EditDraft,
} from "./archivePanelUtils";

export interface UseArchiveActionsArgs {
  tab: "local" | "cloud";
  view: "active" | "trash";
  edit: EditDraft | null;
  setEdit: Dispatch<SetStateAction<EditDraft | null>>;
  setConflict: Dispatch<SetStateAction<SavedCalculation | null>>;
  setLegacy: Dispatch<SetStateAction<ArchiveRecord | null>>;
  setReport: Dispatch<SetStateAction<BackupImportResult | null>>;
  setBusy: Dispatch<SetStateAction<boolean>>;
  setNotice: Dispatch<SetStateAction<string>>;
  setError: Dispatch<SetStateAction<string>>;
  setDeleting: Dispatch<SetStateAction<string | null>>;
  setPurging: Dispatch<SetStateAction<string | null>>;
  setEmptying: Dispatch<SetStateAction<boolean>>;
  setUndoTrash: Dispatch<SetStateAction<{ id: string; name: string } | null>>;
  selectedIds: string[];
  setSelectedIds: Dispatch<SetStateAction<string[]>>;
  batchTagInput: string;
  setBatchTagInput: Dispatch<SetStateAction<string>>;
  batchGroupInput: string;
  setBatchGroupInput: Dispatch<SetStateAction<string>>;
  browserBackupToken: string | null;
  setBrowserBackupToken: Dispatch<SetStateAction<string | null>>;
  setRefresh: Dispatch<SetStateAction<number>>;
  alive: MutableRefObject<boolean>;
  inFlight: MutableRefObject<boolean>;
  fileOwner: MutableRefObject<AbortController | null>;
  onOpen: (chart: SavedCalculation, provenance: ResultProvenance) => void;
  onAskCase?: (chart: SavedCalculation, provenance: ResultProvenance) => void;
  onSave: (chart: SavedCalculation, provenance: ResultProvenance) => void;
}

/**
 * Owns all single-flight mutations, cloud transfers, batch operations,
 * multi-format exports, JSON backup/import, and SQLite migration triggers.
 */
export function useArchiveActions({
  tab,
  view,
  edit,
  setEdit,
  setConflict,
  setLegacy,
  setReport,
  setBusy,
  setNotice,
  setError,
  setDeleting,
  setPurging,
  setEmptying,
  setUndoTrash,
  selectedIds,
  setSelectedIds,
  batchTagInput,
  setBatchTagInput,
  batchGroupInput,
  setBatchGroupInput,
  browserBackupToken,
  setBrowserBackupToken,
  setRefresh,
  alive,
  inFlight,
  fileOwner,
  onOpen,
  onAskCase,
  onSave,
}: UseArchiveActionsArgs) {
  const editRef = useRef(edit);
  editRef.current = edit;

  function scope(): CloudScope | undefined {
    const value = getSession();
    return value ? { userId: value.user.id, generation: getSessionGeneration() } : undefined;
  }

  async function run(work: (requestScope: CloudScope | undefined) => Promise<void>) {
    if (inFlight.current) return;
    const bound = tab === "cloud" ? scope() : undefined;
    inFlight.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work(bound);
    } catch (failure) {
      if (alive.current && (!bound || isCurrentCloudScope(bound))) setError(archiveError(failure));
    } finally {
      inFlight.current = false;
      if (alive.current) setBusy(false);
    }
  }

  async function full(id: string, requestScope: CloudScope): Promise<SavedCalculation> {
    const value = await api(`/charts/${encodeURIComponent(id)}`);
    if (!alive.current || !isCurrentCloudScope(requestScope)) throw new Error("账号已变更，请重新操作。");
    return readCloudArchive(value, id);
  }

  function openSupported(value: SavedCalculation, provenance: ResultProvenance) {
    validateCalculation(value);
    onOpen(value, provenance);
  }

  function open(id: string, askCase = false) {
    const visit = (value: SavedCalculation, provenance: ResultProvenance) => {
      if (askCase && onAskCase) {
        validateCalculation(value);
        onAskCase(value, provenance);
      } else {
        openSupported(value, provenance);
      }
    };
    run(async (bound) => {
      if (tab === "local") {
        const record = await archiveRepository.getLocal(id);
        if (!alive.current) return;
        if (!record) throw new Error("档案已不存在，请刷新列表。");
        if (record.chart) {
          visit(localChart(record), { origin: "local", id });
          try {
            archiveRepository.setLastOpenedId(id);
          } catch {}
        } else if (askCase) throw Error("该档案暂无可打开的盘面。");
        else setLegacy(record);
      } else if (bound) {
        visit(await full(id, bound), { origin: "cloud", id, ...bound });
      }
    });
  }

  function restoreLast() {
    run(async () => {
      const id = archiveRepository.getLastOpenedId();
      if (!id) {
        if (alive.current) setNotice("暂未记录上次打开的命盘。");
        return;
      }
      const record = await archiveRepository.getLocal(id);
      if (!alive.current) return;
      if (!record?.chart) {
        setNotice("上次打开的命盘已不存在或仍待适配，请从列表中查看。");
        return;
      }
      openSupported(localChart(record), { origin: "local", id: record.id });
      try {
        archiveRepository.setLastOpenedId(record.id);
      } catch {}
      setNotice(`已恢复上次命盘：${record.name}`);
    });
  }

  function quickTogglePin(row: ArchiveSummary | CalculationSummary) {
    if (tab !== "local" || !row.id) return;
    const nextPinned = !rowPinned(row);
    run(async () => {
      await archiveRepository.updateLocal(row.id!, { pinned: nextPinned });
      if (alive.current) {
        setRefresh((x) => x + 1);
        setNotice(nextPinned ? `已置顶档案：${row.name}` : `已取消置顶：${row.name}`);
      }
    });
  }

  function beginEdit(id: string) {
    run(async (bound) => {
      if (tab === "local") {
        const record = await archiveRepository.getLocal(id);
        if (alive.current && record) {
          const localBaseline = {
            name: record.name,
            notes: record.notes,
            tags: (record.tags ?? []).join("，"),
            group: record.group ?? "",
            pinned: record.pinned === true,
            memos: { ...(record.memos ?? {}) },
          };
          setEdit({
            ...localBaseline,
            id,
            kind: record.kind,
            updatedAt: record.updatedAt || record.createdAt,
            revision: 0,
            localBaseline,
            memoKind: ARCHIVE_MEMO_KINDS[0]?.kind ?? "astrology",
          });
        }
      } else if (bound) {
        const chart = await full(id, bound);
        setEdit({
          id,
          kind: chart.kind,
          updatedAt: chart.updatedAt || chart.createdAt,
          name: chart.name,
          notes: chart.notes ?? "",
          revision: chart.revision ?? 0,
          scope: bound,
          tags: "",
          group: "",
          pinned: false,
          memos: {},
          memoKind: ARCHIVE_MEMO_KINDS[0]?.kind ?? "astrology",
        });
      }
      if (alive.current) setConflict(null);
    });
  }

  function saveEdit() {
    const draft = editRef.current;
    if (!draft) return;
    run(async () => {
      resolvedMetadata({ name: draft.name, notes: draft.notes } as SavedCalculation);
      if (draft.scope) {
        if (!isCurrentCloudScope(draft.scope)) return;
        try {
          await api(`/charts/${encodeURIComponent(draft.id)}`, "PATCH", {
            name: draft.name,
            notes: draft.notes,
            expectedRevision: draft.revision,
          });
        } catch (failure) {
          if (failure instanceof ApiError && failure.code === "CHART_CONFLICT" && isCurrentCloudScope(draft.scope)) {
            const latest = await full(draft.id, draft.scope);
            setConflict(latest);
            return;
          }
          throw failure;
        }
        if (!isCurrentCloudScope(draft.scope)) return;
      } else if (draft.localBaseline) {
        const changes = collectLocalChanges(draft, draft.localBaseline);
        if (!Object.keys(changes).length) {
          if (alive.current) setEdit(null);
          return;
        }
        await archiveRepository.updateLocal(draft.id, changes);
      }
      if (alive.current) {
        setEdit(null);
        setRefresh((x) => x + 1);
        setNotice("档案修改已保存");
      }
    });
  }

  function remove(id: string, name?: string) {
    run(async (bound) => {
      if (tab === "local") await archiveRepository.deleteLocal(id);
      else if (bound) {
        await api(`/charts/${encodeURIComponent(id)}`, "DELETE");
        if (!isCurrentCloudScope(bound)) return;
      }
      if (alive.current) {
        setDeleting(null);
        setSelectedIds((prev) => prev.filter((item) => item !== id));
        setRefresh((x) => x + 1);
        if (tab === "local") {
          setUndoTrash({ id, name: name || "该档案" });
          setNotice("档案已移入回收站");
        } else {
          setNotice("档案已删除");
        }
      }
    });
  }

  function restore(id: string) {
    run(async () => {
      const restored = await archiveRepository.restoreLocal(id);
      if (alive.current) {
        setUndoTrash((prev) => (prev?.id === id ? null : prev));
        setSelectedIds((prev) => prev.filter((item) => item !== id));
        setRefresh((x) => x + 1);
        setNotice(
          restored.id === id && !restored.recoveredFromId
            ? "档案已恢复"
            : "已恢复为独立副本，原档案和版本历史均已保留。",
        );
      }
    });
  }

  function purge(id: string) {
    run(async () => {
      await archiveRepository.purgeLocal(id);
      if (alive.current) {
        setPurging(null);
        setSelectedIds((prev) => prev.filter((item) => item !== id));
        setRefresh((x) => x + 1);
        setNotice("档案已彻底删除");
      }
    });
  }

  function emptyTrash() {
    run(async () => {
      const count = await archiveRepository.emptyTrashLocal();
      if (alive.current) {
        setEmptying(false);
        setSelectedIds([]);
        setRefresh((x) => x + 1);
        setNotice(count ? `回收站已清空（${count} 条）` : "回收站已是空的");
      }
    });
  }

  async function saveVerdict(recordId: string, nextMemos: Record<string, string>) {
    await archiveRepository.updateLocal(recordId, { memos: nextMemos });
    if (alive.current) {
      setRefresh((x) => x + 1);
      setNotice("已保存断语与结果");
    }
  }

  const batchAndExport = createArchiveBatchAndExportActions({
    tab,
    view,
    selectedIds,
    setSelectedIds,
    batchTagInput,
    setBatchTagInput,
    batchGroupInput,
    setBatchGroupInput,
    browserBackupToken,
    setBrowserBackupToken,
    setReport,
    setNotice,
    setRefresh,
    alive,
    fileOwner,
    onSave,
    run,
    full,
  });

  return {
    open, restoreLast, quickTogglePin, beginEdit, saveEdit, remove, restore, purge, emptyTrash,
    saveVerdict,
    ...batchAndExport,
  };
}
