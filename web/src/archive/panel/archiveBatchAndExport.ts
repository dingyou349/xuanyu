import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import type { ResultProvenance, SavedCalculation } from "../../types";
import { buildBackup, checkExportCount, exportBackup, importBackup, type BackupImportResult } from "../backup";
import { fromCloud } from "../cloudDto";
import { exportArchiveFile, exportTextFile, readArchiveFile } from "../files";
import {
  archivesToCsv,
  archivesToMarkdown,
  archivesToNdjson,
  type InterchangeExportFormat,
} from "../interchangeExport";
import {
  archiveRepository,
  captureArchiveBackup,
  getArchivePendingToken,
  getArchiveStorageMode,
  switchArchiveToSqlite,
} from "../repository";
import { isCurrentCloudScope, localChart, type CloudScope } from "./archivePanelUtils";

export interface ArchiveBatchAndExportDeps {
  tab: "local" | "cloud";
  view: "active" | "trash";
  selectedIds: string[];
  setSelectedIds: Dispatch<SetStateAction<string[]>>;
  batchTagInput: string;
  setBatchTagInput: Dispatch<SetStateAction<string>>;
  batchGroupInput: string;
  setBatchGroupInput: Dispatch<SetStateAction<string>>;
  browserBackupToken: string | null;
  setBrowserBackupToken: Dispatch<SetStateAction<string | null>>;
  setReport: Dispatch<SetStateAction<BackupImportResult | null>>;
  setNotice: Dispatch<SetStateAction<string>>;
  setRefresh: Dispatch<SetStateAction<number>>;
  alive: MutableRefObject<boolean>;
  fileOwner: MutableRefObject<AbortController | null>;
  onSave: (chart: SavedCalculation, provenance: ResultProvenance) => void;
  run: (work: (requestScope: CloudScope | undefined) => Promise<void>) => Promise<void>;
  full: (id: string, requestScope: CloudScope) => Promise<SavedCalculation>;
}

export function createArchiveBatchAndExportActions({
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
}: ArchiveBatchAndExportDeps) {
  function runBatchAddTag() {
    const tag = batchTagInput.trim();
    if (!tag || !selectedIds.length) return;
    run(async () => {
      for (const id of selectedIds) {
        const rec = await archiveRepository.getLocal(id);
        if (!rec) continue;
        const nextTags = [...new Set([...(rec.tags ?? []), tag])];
        await archiveRepository.updateLocal(id, { tags: nextTags });
      }
      if (alive.current) {
        setBatchTagInput("");
        setRefresh((x) => x + 1);
        setNotice(`已为 ${selectedIds.length} 条档案添加标签 #${tag}`);
      }
    });
  }

  function runBatchSetGroup() {
    const group = batchGroupInput.trim();
    if (!selectedIds.length) return;
    run(async () => {
      for (const id of selectedIds) {
        await archiveRepository.updateLocal(id, { group });
      }
      if (alive.current) {
        setBatchGroupInput("");
        setRefresh((x) => x + 1);
        setNotice(group ? `已将 ${selectedIds.length} 条档案归入分组「${group}」` : `已清除 ${selectedIds.length} 条档案的分组`);
      }
    });
  }

  function runBatchDeleteOrRestore() {
    if (!selectedIds.length) return;
    const ids = [...selectedIds];
    run(async () => {
      if (view === "trash") {
        for (const id of ids) await archiveRepository.restoreLocal(id);
        if (alive.current) {
          setSelectedIds([]);
          setRefresh((x) => x + 1);
          setNotice(`已批量恢复 ${ids.length} 条档案`);
        }
      } else {
        for (const id of ids) await archiveRepository.deleteLocal(id);
        if (alive.current) {
          setSelectedIds([]);
          setRefresh((x) => x + 1);
          setNotice(`已将 ${ids.length} 条档案移入回收站`);
        }
      }
    });
  }

  function runBatchPurge() {
    if (!selectedIds.length || view !== "trash") return;
    const ids = [...selectedIds];
    run(async () => {
      for (const id of ids) await archiveRepository.purgeLocal(id);
      if (alive.current) {
        setSelectedIds([]);
        setRefresh((x) => x + 1);
        setNotice(`已彻底删除 ${ids.length} 条档案`);
      }
    });
  }

  function transfer(id: string) {
    run(async (bound) => {
      if (tab === "local") {
        const record = await archiveRepository.getLocal(id);
        if (!alive.current) return;
        if (!record?.chart) {
          throw new Error("该旧版桌面档案暂不支持在此还原盘面，当前不能上传云端，原始记录已完整保留。");
        }
        onSave(localChart(record), { origin: "local", id: record.id });
      } else if (bound) {
        const chart = await full(id, bound);
        const result = await archiveRepository.importLocal([fromCloud(chart, bound.userId)]);
        if (result.conflicts.length || result.imported + result.skipped !== 1) {
          throw new Error("云端档案与本地记录冲突，已保留本地版本。");
        }
        if (alive.current && isCurrentCloudScope(bound)) {
          setNotice(`本地已保存：${chart.name}（来自云端档案）`);
        }
      }
    });
  }

  function download() {
    run(async () => {
      const owner = new AbortController();
      fileOwner.current = owner;
      const page = window.location.href;
      const { value: backup, pendingToken } = await captureArchiveBackup(() => exportBackup());
      if (!alive.current || owner.signal.aborted || window.location.href !== page) return;
      const outcome = await exportArchiveFile(backup, owner.signal);
      if (alive.current && window.location.href === page) {
        setNotice(outcome === "saved" ? "完整备份文件已保存，请妥善保管。" : "完整备份下载已发起，请确认文件已保存。");
        if (pendingToken && getArchiveStorageMode() === "indexeddb" && pendingToken === getArchivePendingToken()) {
          setBrowserBackupToken(pendingToken);
        } else if (pendingToken) {
          setNotice("备份期间浏览器档案发生变化，请重新导出后再切换。");
        }
      }
    });
  }

  function exportRecordsAs(format: InterchangeExportFormat, onlyIds?: string[]) {
    if (format === "json" && !onlyIds?.length) {
      download();
      return;
    }
    run(async () => {
      const owner = new AbortController();
      fileOwner.current = owner;
      const page = window.location.href;
      const selection = onlyIds?.length ? new Set(onlyIds) : undefined;
      if (selection && format === "json") checkExportCount(selection.size);
      const allRecords = await archiveRepository.getAllLocal(selection ? [...selection] : undefined);
      const targetRecords = selection
        ? allRecords.filter((rec) => selection.has(rec.id))
        : allRecords.filter((rec) => (view === "trash" ? Boolean(rec.deletedAt) : !rec.deletedAt));
      if (!targetRecords.length) {
        throw new Error("当前没有可导出的本地档案。");
      }
      if (!alive.current || owner.signal.aborted || window.location.href !== page) return;
      const dateTag = new Date().toISOString().slice(0, 10);
      const exportSpecs: Record<InterchangeExportFormat, { mime: string; label: string; build: (r: typeof targetRecords) => string }> = {
        csv: { mime: "text/csv;charset=utf-8", label: "CSV", build: archivesToCsv },
        ndjson: { mime: "application/x-ndjson;charset=utf-8", label: "进阶迁移格式", build: archivesToNdjson },
        md: { mime: "text/markdown;charset=utf-8", label: "阅读版文稿", build: archivesToMarkdown },
        json: { mime: "application/json;charset=utf-8", label: "完整备份", build: (r) => JSON.stringify(buildBackup(r)) },
      };
      const spec = exportSpecs[format];
      const outcome = await exportTextFile(spec.build(targetRecords), `xuanyu-archives-${dateTag}.${format}`, spec.mime, owner.signal);
      if (alive.current && window.location.href === page) {
        setNotice(
          outcome === "saved"
            ? `已导出 ${targetRecords.length} 条档案为 ${spec.label} 文件`
            : `${spec.label} 档案导出已开始（共 ${targetRecords.length} 条）`,
        );
      }
    });
  }

  function switchToSqlite() {
    run(async () => {
      if (!browserBackupToken) throw new Error("请先导出当前浏览器档案备份");
      await switchArchiveToSqlite(browserBackupToken);
      if (alive.current) {
        setRefresh((x) => x + 1);
        setNotice("已切换到本机档案库。浏览器中原档案仍保留；请按需导入刚才的备份并核对修改与删除，同一档案不会覆盖。");
      }
    });
  }

  function importFile(file?: File) {
    setReport(null);
    run(async () => {
      const owner = new AbortController();
      fileOwner.current = owner;
      const page = window.location.href;
      const text = await readArchiveFile(file, owner.signal);
      if (!alive.current || owner.signal.aborted || window.location.href !== page) return;
      const result = await importBackup(text);
      if (alive.current) {
        setReport(result);
        setRefresh((x) => x + 1);
      }
    });
  }

  return {
    runBatchAddTag,
    runBatchSetGroup,
    runBatchDeleteOrRestore,
    runBatchPurge,
    transfer,
    download,
    exportRecordsAs,
    switchToSqlite,
    importFile,
  };
}
