import { useEffect, useRef, useState } from "react";
import { archiveRepository, type ArchiveRepository } from "../../archive/repository";
import type { ArchiveMetadata, ArchiveRecord, ArchiveSummary } from "../../archive/types";
import { archiveError } from "../../archive/SavePanel";
import type { Chart } from "../../types";

export interface LocalCaseSavePayload {
  chart: Chart;
  metadata: ArchiveMetadata;
}

export type LocalCaseNotice = { tone: "ok" | "error"; text: string } | null;

export interface LocalCaseArchiveHookArgs<TSnapshot> {
  kind: string;
  repository?: ArchiveRepository;
  buildSave: () => LocalCaseSavePayload;
  parseRecord: (record: ArchiveRecord) => TSnapshot;
  saveBlockedReason: string;
  loadedId: string | null;
  onLoad: (snapshot: TSnapshot) => void;
  onClearLoaded: () => void;
  initialRecords: ArchiveSummary[] | null;
}

export function useLocalCaseArchive<TSnapshot>({
  kind,
  repository,
  buildSave,
  parseRecord,
  saveBlockedReason,
  loadedId,
  onLoad,
  onClearLoaded,
  initialRecords,
}: LocalCaseArchiveHookArgs<TSnapshot>) {
  const repo = repository ?? archiveRepository;
  const [records, setRecords] = useState<ArchiveSummary[] | null>(initialRecords);
  const [selectedId, setSelectedId] = useState("");
  const [busy, setBusy] = useState<"save" | "load" | null>(null);
  const [notice, setNotice] = useState<LocalCaseNotice>(null);
  const [listError, setListError] = useState("");
  const [refreshToken, setRefreshToken] = useState(0);
  const alive = useRef(true);
  const inFlight = useRef(false);
  const epoch = useRef(0);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; epoch.current += 1; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const token = ++epoch.current;
    setListError("");
    repo.listLocal({ kind, recordType: "case" })
      .then((rows) => {
        if (cancelled || token !== epoch.current) return;
        setRecords(rows);
        setSelectedId((prev) => (prev && rows.some((r) => r.id === prev) ? prev : loadedId && rows.some((r) => r.id === loadedId) ? loadedId : rows[0]?.id ?? ""));
      })
      .catch((error) => {
        if (cancelled || token !== epoch.current) return;
        setRecords([]);
        setListError(`读取事盘列表失败：${archiveError(error)}`);
      });
    return () => { cancelled = true; };
  }, [repo, kind, loadedId, refreshToken]);

  async function save() {
    if (inFlight.current) return;
    if (saveBlockedReason) { setNotice({ tone: "error", text: saveBlockedReason }); return; }
    inFlight.current = true; setBusy("save"); setNotice(null);
    try {
      const payload = buildSave();
      const saved = await repo.saveLocal(payload.chart, payload.metadata);
      if (!alive.current) return;
      setSelectedId(saved.id);
      setRefreshToken((v) => v + 1);
      setNotice({ tone: "ok", text: `已保存事盘「${saved.name}」（本地档案，仅此设备）。` });
    } catch (error) {
      if (alive.current) setNotice({ tone: "error", text: `保存失败：${archiveError(error)}` });
    } finally { inFlight.current = false; if (alive.current) setBusy(null); }
  }

  async function load() {
    if (inFlight.current) return;
    if (!selectedId) { setNotice({ tone: "error", text: "请先选择一则已存事盘。" }); return; }
    inFlight.current = true; setBusy("load"); setNotice(null);
    try {
      const record = await repo.getLocal(selectedId);
      if (!record) throw new Error("未找到该事盘档案（可能已被删除或清理）。");
      const snapshot = parseRecord(record);
      if (!alive.current) return;
      onLoad(snapshot);
      setNotice({ tone: "ok", text: `已载入事盘「${record.name}」：按档案保存的结果显示，未重算。` });
    } catch (error) {
      if (alive.current) setNotice({ tone: "error", text: `载入失败：${archiveError(error)}` });
    } finally { inFlight.current = false; if (alive.current) setBusy(null); }
  }

  function clearLoaded() {
    onClearLoaded();
    setNotice({ tone: "ok", text: "已返回当前盘，不再显示档案结果。" });
  }

  return { records, selectedId, setSelectedId, busy, notice, setNotice, listError, save, load, clearLoaded };
}
