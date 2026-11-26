import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { ChevronDown } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  api,
  ApiError,
  getSession,
  getSessionGeneration,
  isSessionCurrent,
} from "../api";
import type { CalculationSummary, SavedCalculation, ResultProvenance, Session } from "../types";
import { ARCHIVE_HISTORY_HANDOFF_WARNING, archiveRepository, captureArchiveBackup, getArchivePendingToken, getArchiveStorageMode, getArchiveStorageWarning, switchArchiveToSqlite, type ArchiveUpdate } from "./repository";
import { exportBackup, importBackup, type BackupImportResult } from "./backup";
import { fromCloud, readCloudArchive, readCloudSummaries } from "./cloudDto";
import {
  ARCHIVE_MEMO_KINDS,
  resolvedMetadata,
  sameJson,
  validateCalculation,
  type ArchiveRecord,
  type ArchiveSummary,
} from "./types";
import { archiveError } from "./SavePanel";
import { type LocalStorageMode } from "../storage/serviceStorage";
import { hasNative } from "../bridge";
import { exportArchiveFile, readArchiveFile } from "./files";
import { alignBaziChartIfRaw } from "../platform/bazi/baziAgeAlign";
import { XQSelect, XQToastNotice } from "../components/xq-ui";
import { cloudArchivesEnabled } from "../cloudCapabilities";
import "./archive-redesign.css";

interface CloudScope {
  userId: string;
  generation: number;
}
interface CloudListing {
  scope: CloudScope;
  rows: CalculationSummary[];
  phase: "loading" | "ready" | "error";
  nextOffset?: number;
  error?: string;
}
const CLOUD_PAGE_SIZE = 25;
interface EditDraft {
  id: string;
  name: string;
  notes: string;
  revision: number;
  scope?: CloudScope;
  localBaseline?: Pick<EditDraft, "name" | "notes" | "tags" | "group" | "pinned" | "memos">;
  /** 本地档案的标签（逗号分隔的编辑态）、分组、置顶与八路技法备注。 */
  tags: string;
  group: string;
  pinned: boolean;
  memos: Record<string, string>;
  memoKind: string;
}
const current = (scope: CloudScope) =>
  isSessionCurrent(scope.generation) && getSession()?.user.id === scope.userId;
const sameScope = (a: CloudScope, b: CloudScope) => a.userId === b.userId && a.generation === b.generation;
const localChart = (record: ArchiveRecord): SavedCalculation => {
  // 修复前保存的八字档案仍是 Java 0 基岁数：打开时对齐一次（幂等，不会重复加）。
  const chart = record.chart!;
  const restored = chart.kind === "bazi" ? alignBaziChartIfRaw(chart) : chart;
  return {
    ...restored,
    name: record.name,
    recordType: record.recordType,
    notes: record.notes,
    settings: record.settings,
  };
};
const rowTags = (row: ArchiveSummary | CalculationSummary): string[] =>
  "tags" in row && Array.isArray(row.tags) ? row.tags : [];
const rowPinned = (row: ArchiveSummary | CalculationSummary): boolean =>
  "pinned" in row && row.pinned === true;
const rowGroup = (row: ArchiveSummary | CalculationSummary): string =>
  "group" in row && typeof row.group === "string" ? row.group : "";
const rowDeletedAt = (row: ArchiveSummary | CalculationSummary): string | null =>
  "deletedAt" in row && typeof row.deletedAt === "string" ? row.deletedAt : null;
const parseTags = (text: string): string[] =>
  [...new Set(text.split(/[,，]/).map((tag) => tag.trim()).filter(Boolean))];

function collectLocalChanges(draft: EditDraft, baseline: NonNullable<EditDraft["localBaseline"]>): ArchiveUpdate {
  const changes: ArchiveUpdate = {};
  if (draft.name !== baseline.name) changes.name = draft.name;
  if (draft.notes !== baseline.notes) changes.notes = draft.notes;
  const tags = parseTags(draft.tags);
  if (!sameJson(tags, parseTags(baseline.tags))) changes.tags = tags;
  if (draft.group !== baseline.group) changes.group = draft.group;
  if (draft.pinned !== baseline.pinned) changes.pinned = draft.pinned;
  if (!sameJson(draft.memos, baseline.memos)) changes.memos = draft.memos;
  return changes;
}
export function ArchivePanel({
  session,
  generation,
  onLogin,
  onOpen,
  onSave,
}: {
  session: Session | null;
  generation: number;
  onLogin: () => void;
  onOpen: (chart: SavedCalculation, provenance: ResultProvenance) => void;
  onSave: (chart: SavedCalculation, provenance: ResultProvenance) => void;
}) {
  const [tab, setTab] = useState<"local" | "cloud">("local");
  const [view, setView] = useState<"active" | "trash">("active");
  const showArchiveLocations = cloudArchivesEnabled();
  const compact = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone);
  const [toolsOpen, setToolsOpen] = useState(false);
  const toolsTrigger = useRef<HTMLButtonElement>(null);
  const returnFromTrash = useRef<HTMLButtonElement>(null);
  const focusTrashNavigation = useRef(false);
  const [search, setSearch] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [groupFilter, setGroupFilter] = useState("");
  const [local, setLocal] = useState<ArchiveSummary[]>([]);
  const [cloud, setCloud] = useState<CloudListing | null>(null);
  const [cloudPage, setCloudPage] = useState<{ scope: CloudScope; refresh: number; offset: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState<string | null>(null);
  const [purging, setPurging] = useState<string | null>(null);
  const [emptying, setEmptying] = useState(false);
  const [edit, setEdit] = useState<EditDraft | null>(null);
  const [conflict, setConflict] = useState<SavedCalculation | null>(null);
  const [legacy, setLegacy] = useState<ArchiveRecord | null>(null);
  const [report, setReport] = useState<BackupImportResult | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [cloudRetry, setCloudRetry] = useState(0);
  const [storageMode, setStorageMode] = useState<LocalStorageMode>(getArchiveStorageMode);
  const [storageWarning, setStorageWarning] = useState<string | null>(getArchiveStorageWarning);
  const [browserBackupToken, setBrowserBackupToken] = useState<string | null>(null);
  const alive = useRef(true);
  const previousGeneration = useRef(generation);
  const inFlight = useRef(false);
  const fileOwner = useRef<AbortController | null>(null);
  const editPanel = useRef<HTMLElement>(null);
  const editOpener = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    if (!focusTrashNavigation.current) return;
    focusTrashNavigation.current = false;
    if (view === "trash") returnFromTrash.current?.focus({ preventScroll: true });
    else toolsTrigger.current?.focus({ preventScroll: true });
  }, [view]);
  useEffect(() => {
    if (edit?.id) {
      editPanel.current?.focus();
      editPanel.current?.scrollIntoView?.({ block: "start" });
    } else if (editOpener.current?.isConnected) {
      editOpener.current.focus();
      editOpener.current = null;
    }
  }, [edit?.id]);
  useEffect(() => {
    const mode = () => {
      setStorageMode(getArchiveStorageMode());
      setStorageWarning(getArchiveStorageWarning());
    };
    mode();
    const archiveModeChanged = () => {
      mode();
      setBrowserBackupToken(null);
    };
    const bridge = (event: Event) => {
      const detail = (event as CustomEvent<{ imported?: number; conflicts?: number; error?: string }>).detail;
      if (detail?.imported || detail?.conflicts)
        setNotice(`已将 ${detail.imported ?? 0} 条浏览器档案迁入本机 SQLite${detail.conflicts ? `；${detail.conflicts} 条同 ID 冲突保留原 SQLite 版本` : ""}。`);
      else if (detail?.error) setNotice(`浏览器档案迁入 SQLite 失败：${detail.error}`);
    };
    const otherTab = () => {
      if (getArchiveStorageMode() === "sqlite" && getArchivePendingToken()) {
        setStorageWarning("另一个标签页有待处理的浏览器档案修改；请重新加载后导出并核对。");
        setBrowserBackupToken(null);
      }
    };
    window.addEventListener("storage", otherTab);
    window.addEventListener("horosa:local-storage-mode", mode);
    window.addEventListener("horosa:archive-storage-mode", archiveModeChanged);
    window.addEventListener("horosa:archive-bridge", bridge);
    return () => {
      window.removeEventListener("storage", otherTab);
      window.removeEventListener("horosa:local-storage-mode", mode);
      window.removeEventListener("horosa:archive-storage-mode", archiveModeChanged);
      window.removeEventListener("horosa:archive-bridge", bridge);
    };
  }, []);
  useEffect(() => {
    alive.current = true;
    setBusy(inFlight.current);
    return () => {
      alive.current = false;
      fileOwner.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (previousGeneration.current === generation) return;
    previousGeneration.current = generation;
    if (edit?.scope) {
      setEdit(null);
      setConflict(null);
    }
    if (tab === "cloud") setSearch("");
    setCloud(null);
    setDeleting(null);
    setNotice("");
    setError("");
  }, [generation]);
  useEffect(() => {
    if (tab !== "local") return;
    let cancelled = false;
    setError("");
    // 无筛选时保持既有字符串查询签名；有回收站/标签/分组筛选时使用结构化查询。
    const tag = tagFilter.trim();
    const group = groupFilter.trim();
    const query =
      view === "trash" || tag || group
        ? { search, trash: view === "trash", ...(tag ? { tags: [tag] } : {}), ...(group ? { group } : {}) }
        : search;
    archiveRepository.listLocal(query)
      .then((rows) => { if (alive.current && !cancelled) setLocal(rows); })
      .catch((failure) => { if (alive.current && !cancelled) setError(archiveError(failure)); });
    return () => { cancelled = true; };
  }, [tab, search, refresh, view, tagFilter, groupFilter]);
  useEffect(() => {
    const userId = session?.user.id;
    if (tab !== "cloud" || !userId || !showArchiveLocations) return;
    const scope = { userId, generation };
    const controller = new AbortController();
    const offset = cloudPage && cloudPage.refresh === refresh && sameScope(cloudPage.scope, scope) ? cloudPage.offset : 0;
    const applicable = () => !controller.signal.aborted && current(scope);
    const retained = (previous: CloudListing | null) => previous && sameScope(previous.scope, scope) ? previous.rows : [];
    setCloud((previous) => ({ scope, rows: retained(previous), phase: "loading" }));
    api(`/charts/summaries?limit=${CLOUD_PAGE_SIZE}&offset=${offset}`, "GET", undefined, true, controller.signal)
      .then(readCloudSummaries)
      .then((page) => {
        if (!applicable()) return;
        setCloud((previous) => {
          const rows = new Map((offset ? retained(previous) : []).map((row) => [row.id, row]));
          for (const row of page) rows.set(row.id, row);
          return { scope, rows: [...rows.values()], phase: "ready",
            nextOffset: page.length === CLOUD_PAGE_SIZE ? offset + page.length : undefined };
        });
      })
      .catch((failure) => {
        if (applicable()) setCloud((previous) => ({ scope, rows: retained(previous), phase: "error",
          error: failure instanceof ApiError && failure.status === 404
            ? "云端档案服务暂不可用，请稍后重试。"
            : archiveError(failure) }));
      });
    const reconnect = () => setRefresh((value) => value + 1);
    window.addEventListener("online", reconnect);
    return () => {
      controller.abort();
      window.removeEventListener("online", reconnect);
    };
  }, [tab, session?.user.id, generation, refresh, cloudPage, cloudRetry, showArchiveLocations]);
  function scope(): CloudScope | undefined {
    const value = getSession();
    return value
      ? { userId: value.user.id, generation: getSessionGeneration() }
      : undefined;
  }
  async function run(
    work: (requestScope: CloudScope | undefined) => Promise<void>,
  ) {
    if (inFlight.current) return;
    const bound = tab === "cloud" ? scope() : undefined;
    inFlight.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work(bound);
    } catch (failure) {
      if (alive.current && (!bound || current(bound)))
        setError(archiveError(failure));
    } finally {
      inFlight.current = false;
      if (alive.current) setBusy(false);
    }
  }
  async function full(id: string, requestScope: CloudScope): Promise<SavedCalculation> {
    const value = await api(`/charts/${encodeURIComponent(id)}`);
    if (!alive.current || !current(requestScope))
      throw new Error("账号已变更，请重新操作。");
    return readCloudArchive(value, id);
  }
  function openSupported(value: SavedCalculation, provenance: ResultProvenance) {
    validateCalculation(value);
    // pc-v1 档案交给 App 的 PC 源宿主（restore 模式）渲染。
    onOpen(value, provenance);
  }
  function open(id: string) {
    run(async (bound) => {
      if (tab === "local") {
        const record = await archiveRepository.getLocal(id);
        if (!alive.current) return;
        if (!record) throw new Error("档案已不存在，请刷新列表。");
        if (record.chart) {
          openSupported(localChart(record), { origin: "local", id });
          // 记录“上次打开的命盘”；记录失败不阻断查看。
          try { archiveRepository.setLastOpenedId(id); } catch {}
        } else setLegacy(record);
      } else if (bound)
        openSupported(await full(id, bound), { origin: "cloud", id, ...bound });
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
      try { archiveRepository.setLastOpenedId(record.id); } catch {}
      setNotice(`已恢复上次命盘：${record.name}`);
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
          setEdit({ ...localBaseline, id, revision: 0, localBaseline, memoKind: ARCHIVE_MEMO_KINDS[0].kind });
        }
      } else if (bound) {
        const chart = await full(id, bound);
        setEdit({
          id,
          name: chart.name,
          notes: chart.notes ?? "",
          revision: chart.revision ?? 0,
          scope: bound,
          tags: "",
          group: "",
          pinned: false,
          memos: {},
          memoKind: ARCHIVE_MEMO_KINDS[0].kind,
        });
      }
      if (alive.current) setConflict(null);
    });
  }
  function saveEdit() {
    if (!edit) return;
    const draft = edit;
    run(async () => {
      resolvedMetadata({ name: draft.name, notes: draft.notes } as SavedCalculation);
      if (draft.scope) {
        if (!current(draft.scope)) return;
        try {
          await api(`/charts/${encodeURIComponent(draft.id)}`, "PATCH", {
            name: draft.name,
            notes: draft.notes,
            expectedRevision: draft.revision,
          });
        } catch (failure) {
          if (
            failure instanceof ApiError &&
            failure.code === "CHART_CONFLICT" &&
            current(draft.scope)
          ) {
            const latest = await full(draft.id, draft.scope);
            setConflict(latest);
            return;
          }
          throw failure;
        }
        if (!current(draft.scope)) return;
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
  function remove(id: string) {
    run(async (bound) => {
      if (tab === "local") await archiveRepository.deleteLocal(id);
      else if (bound) {
        await api(`/charts/${encodeURIComponent(id)}`, "DELETE");
        if (!current(bound)) return;
      }
      if (alive.current) {
        setDeleting(null);
        setRefresh((x) => x + 1);
        setNotice(tab === "local" ? "档案已移入回收站" : "档案已删除");
      }
    });
  }
  function restore(id: string) {
    run(async () => {
      const restored = await archiveRepository.restoreLocal(id);
      if (alive.current) {
        setRefresh((x) => x + 1);
        setNotice(restored.id === id ? "档案已恢复" : "存在同编号活动档案，已将回收站记录恢复为独立副本；原档案和其版本历史均已保留");
      }
    });
  }
  function purge(id: string) {
    run(async () => {
      await archiveRepository.purgeLocal(id);
      if (alive.current) {
        setPurging(null);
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
        setRefresh((x) => x + 1);
        setNotice(count ? `回收站已清空（${count} 条）` : "回收站已是空的");
      }
    });
  }
  function transfer(id: string) {
    run(async (bound) => {
      if (tab === "local") {
        const record = await archiveRepository.getLocal(id);
        if (!alive.current) return;
        if (!record?.chart)
          throw new Error(
            "此 PC 档案仍待适配，请先保留原始 JSON。当前不能上传云端。",
          );
        onSave(localChart(record), { origin: "local", id: record.id });
      } else if (bound) {
        const chart = await full(id, bound);
        // Explicit click authorized this local copy; conversion keeps the requesting account's provenance.
        const result = await archiveRepository.importLocal([fromCloud(chart, bound.userId)]);
        if (result.conflicts.length || result.imported + result.skipped !== 1)
          throw new Error("云端档案与本地记录冲突，已保留本地版本。");
        if (alive.current && current(bound)) {
          setNotice(`本地已保存：${chart.name}（来自云端档案）`);
        }
      }
    });
  }
  function download() {
    run(async () => {
      const owner = new AbortController(); fileOwner.current = owner;
      const page = window.location.href;
      const { value: backup, pendingToken } = await captureArchiveBackup(() => exportBackup());
      if (!alive.current || owner.signal.aborted || window.location.href !== page) return;
      const outcome = await exportArchiveFile(backup, owner.signal);
      if (alive.current && window.location.href === page) {
        setNotice(outcome === "saved" ? "JSON 备份文件已保存，请妥善保管。" : "JSON 备份下载已发起，请确认文件已保存。");
        if (pendingToken && getArchiveStorageMode() === "indexeddb" && pendingToken === getArchivePendingToken()) setBrowserBackupToken(pendingToken);
        else if (pendingToken) setNotice("备份期间浏览器档案发生变化，请重新导出后再切换。");
      }
    });
  }
  function switchToSqlite() {
    run(async () => {
      if (!browserBackupToken) throw new Error("请先导出当前浏览器档案备份");
      await switchArchiveToSqlite(browserBackupToken);
      if (alive.current) {
        setRefresh((x) => x + 1);
        setNotice("已切换到本机 SQLite。浏览器原档案仍保留；请按需导入刚才的备份并核对修改与删除，同编号冲突不会覆盖。");
      }
    });
  }
  function importFile(file?: File) {
    setReport(null);
    run(async () => {
      const owner = new AbortController(); fileOwner.current = owner;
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
  const cloudListing = cloud && session && sameScope(cloud.scope, { userId: session.user.id, generation }) ? cloud : null;
  const cloudPhase = cloudListing?.phase ?? "loading";
  const rows = tab === "local" ? local : cloudListing?.rows.filter((row) =>
    [row.name, row.notes ?? "", row.kind].some((value) => value.toLowerCase().includes(search.toLowerCase())),
  ) ?? [];
  const memoKindsFilled = edit
    ? ARCHIVE_MEMO_KINDS.filter((entry) => (edit.memos[entry.kind] ?? "").trim()).map((entry) => entry.label)
    : [];
  const changeLocation = (next: "local" | "cloud") => {
    setTab(next);
    setCloudPage(null);
    setEdit(null);
    setConflict(null);
    setDeleting(null);
    setError("");
  };
  const toggleTrash = () => {
    focusTrashNavigation.current = true;
    setView(view === "trash" ? "active" : "trash");
    setToolsOpen(false);
    setEdit(null);
    setConflict(null);
    setDeleting(null);
    setPurging(null);
    setEmptying(false);
  };
  const localTools = (
    <div className="xy-archive-tool-actions">
      <div className="actions">
        <ShadcnButton unstyled type="button" disabled={busy} onClick={download}>
          下载 JSON 备份
        </ShadcnButton>
        {hasNative() ? <ShadcnButton unstyled type="button" disabled={busy} onClick={() => importFile()}>导入 JSON</ShadcnButton> : <label className="backup-import">
          导入 JSON
          <ShadcnInput unstyled
            type="file"
            accept=".json,application/json"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) importFile(file);
              e.target.value = "";
            }}
          />
        </label>}
      </div>
      <div className="actions">
        {view === "active" && <ShadcnButton unstyled type="button"
          ref={compact ? undefined : toolsTrigger} disabled={busy} onClick={toggleTrash}>
          回收站
        </ShadcnButton>}
        <ShadcnButton unstyled type="button" disabled={busy} onClick={restoreLast}>
          恢复上次命盘
        </ShadcnButton>
      </div>
    </div>
  );
  return (
    <Tabs unstyled className="xy-archive" value={tab} onValueChange={(value) => changeLocation(value as "local" | "cloud")}>
      <section className="intro">
        <h2>命盘档案</h2>
      </section>
      {storageWarning && (
        <div role="status" className="archive-storage-warning">
          <span>{storageWarning}</span>{" "}
          {browserBackupToken && storageWarning !== ARCHIVE_HISTORY_HANDOFF_WARNING && (
            <ShadcnButton unstyled type="button" disabled={busy} onClick={switchToSqlite}>已保存备份，切换本机数据库</ShadcnButton>
          )}
        </div>
      )}
      {(!compact || showArchiveLocations) && <TabsList unstyled activateOnFocus className="actions" aria-label="档案位置">
        <TabsTrigger unstyled value="local"
          onClick={() => {
            if (tab === "local") changeLocation("local");
          }}
        >
          本地
        </TabsTrigger>
        {showArchiveLocations && <TabsTrigger unstyled value="cloud"
          onClick={() => {
            if (tab === "cloud") changeLocation("cloud");
          }}
        >
          云端
        </TabsTrigger>}
      </TabsList>}
      <p className="archive-location-summary" aria-label="当前档案位置">
        {tab === "local"
          ? `当前查看：本地档案（${storageMode === "sqlite" ? "本机 SQLite" : storageMode === "detecting" ? "存储位置检测中" : "此设备的浏览器存储"}）${showArchiveLocations ? "；与云端独立，需手动复制。" : "。"}`
          : session ? "当前查看：云端档案；与本地独立，需手动复制。" : "当前查看：云端档案；登录不会自动上传本地档案。"}
      </p>
      <TabsContent unstyled keepMounted key={tab} value={tab}>
      <div className="xy-archive-workspace">
      <div className="xy-archive-controls">
      {tab === "local" && view === "trash" && <ShadcnButton variant="outline" type="button"
        ref={returnFromTrash} onClick={toggleTrash} disabled={busy} className="xy-archive-return">
        返回档案
      </ShadcnButton>}
      <label>
        搜索档案
        <ShadcnInput unstyled value={search} onChange={(e) => setSearch(e.target.value)} />
      </label>
      {tab === "local" && view === "active" && (
        <div className="xy-archive-filters grid grid-cols-2 gap-2 lg:grid-cols-1">
          <label>
            标签筛选
            <ShadcnInput unstyled value={tagFilter} onChange={(e) => setTagFilter(e.target.value)} disabled={busy} />
          </label>
          <label>
            分组筛选
            <ShadcnInput unstyled value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)} disabled={busy} />
          </label>
        </div>
      )}
      {(search.trim() || (tab === "local" && view === "active" && (tagFilter.trim() || groupFilter.trim()))) &&
        <ShadcnButton unstyled type="button" onClick={() => {
          setSearch("");
          if (tab === "local" && view === "active") { setTagFilter(""); setGroupFilter(""); }
        }}>清除筛选</ShadcnButton>}
      {tab === "local" && (
        <>
          {compact && view === "active" ? (
            <Collapsible open={toolsOpen} onOpenChange={setToolsOpen}>
              <CollapsibleTrigger ref={toolsTrigger} render={<ShadcnButton variant="outline" />} className="xy-archive-tools-trigger">
                档案工具 <ChevronDown size={16} aria-hidden="true" />
              </CollapsibleTrigger>
              <CollapsibleContent>{localTools}</CollapsibleContent>
            </Collapsible>
          ) : !compact && localTools}
          {view === "trash" && rows.length > 0 && !emptying && (
            <ShadcnButton unstyled type="button" disabled={busy} onClick={() => setEmptying(true)}>
              清空回收站
            </ShadcnButton>
          )}
          {view === "trash" && emptying && (
            <div className="delete-confirm">
              <p>确认清空回收站？回收站中的全部档案将被彻底删除，此操作不可恢复。</p>
              <ShadcnButton unstyled type="button" disabled={busy} onClick={emptyTrash}>
                确认清空
              </ShadcnButton>
              <ShadcnButton unstyled type="button" onClick={() => setEmptying(false)}>取消</ShadcnButton>
            </div>
          )}
        </>
      )}
      </div>
      <div className="xy-archive-results">
      {error && (
        <p className="danger" role="alert">
          {error}
        </p>
      )}
      <XQToastNotice message={notice} onConsumed={() => setNotice("")} />
      {report && (
        <section className="card" role="status">
          <h2>导入报告</h2>
          <p>
            共 {report.total} 条：导入 {report.imported}，跳过 {report.skipped}
            ，冲突 {report.conflicts.length}；待适配 PC 档案 {report.legacyOnly}
            {report.trashed > 0 ? `；回收站 ${report.trashed}` : ""}
            。
          </p>
          {report.conflicts.map((row) => (
            <p key={row.id}>冲突记录 {row.id}：保留已有档案。</p>
          ))}
          {report.warnings.map((warning, index) => (
            <p key={index}>
              记录 {warning.recordId}：
              {warning.code === "legacy-only"
                ? "原始字段已保留，完整计算结果仍待适配。"
                : warning.code === "unmapped-fields"
                  ? "部分字段已按原样保留：" + warning.fields?.join("、")
                  : "缺少原始记录 ID，已分配新本地 ID。"}
            </p>
          ))}
        </section>
      )}
      {tab === "cloud" && !session ? (
        <section className="card empty">
          <h2>云端档案需要登录</h2>
          <p>登录不会自动上传或下载档案。</p>
          <ShadcnButton unstyled type="button" onClick={onLogin}>登录 / 注册</ShadcnButton>
        </section>
      ) : (
        <div className="archive-grid">
          {tab === "cloud" && cloudPhase === "loading" && <p role="status">正在读取云端档案…</p>}
          {tab === "cloud" && cloudPhase === "error" && (
            <section className="card empty">
              <p className="danger" role="alert">{cloudListing?.error}</p>
              <ShadcnButton type="button" variant="outline" onClick={() => setCloudRetry((value) => value + 1)}>
                重试读取云端档案
              </ShadcnButton>
            </section>
          )}
          {rows.length === 0 && (tab === "local" || cloudPhase === "ready") && (
            <div className="card empty">
              {tab === "cloud" && cloudListing?.nextOffset !== undefined
                ? "已加载的云端档案中暂无匹配项。"
                : `暂无匹配的${tab === "local" ? (view === "trash" ? "回收站" : "本地") : "云端"}档案。`}
            </div>
          )}
          {rows.map((row) => (
            <article className="card archive-item" key={row.id}>
              <span className="tag">
                {row.recordType === "case" ? "案例" : "命盘"} · {row.kind}
              </span>
              {rowPinned(row) && <span className="tag">置顶</span>}
              {rowTags(row).map((tag) => (
                <span className="tag" key={tag}>
                  {tag}
                </span>
              ))}
              {rowGroup(row) && <span className="tag">分组：{rowGroup(row)}</span>}
              <h2>{row.name}</h2>
              <p>
                {"notesPreview" in row
                  ? row.notesPreview
                  : [...(row.notes ?? "")].slice(0, 200).join("")}
              </p>
              {"restoreLabel" in row && row.restoreLabel && (
                <p>{row.restoreLabel}</p>
              )}
              <small>{row.updatedAt || row.createdAt}</small>
              {rowDeletedAt(row) && <small>已删除：{rowDeletedAt(row)}</small>}
              <div className="actions">
                {tab === "local" && view === "trash" ? (
                  <>
                    <ShadcnButton unstyled type="button" disabled={busy} onClick={() => restore(row.id!)}>
                      恢复
                    </ShadcnButton>
                    <ShadcnButton unstyled type="button"
                      disabled={busy}
                      className="danger quiet"
                      onClick={() => setPurging(row.id!)}
                    >
                      彻底删除
                    </ShadcnButton>
                  </>
                ) : (
                  <>
                    <ShadcnButton unstyled type="button" disabled={busy} onClick={() => open(row.id!)}>
                      {"restoreLabel" in row && row.restoreLabel
                        ? "查看原始档案"
                        : "查看命盘"}
                    </ShadcnButton>
                    <ShadcnButton unstyled type="button" disabled={busy} onClick={(event) => { editOpener.current = event.currentTarget; beginEdit(row.id!); }}>
                      编辑
                    </ShadcnButton>
                    {cloudArchivesEnabled() && <ShadcnButton unstyled type="button" disabled={busy} onClick={() => transfer(row.id!)}>
                      {tab === "local" ? "复制到云端" : "复制到本地"}
                    </ShadcnButton>}
                    <ShadcnButton unstyled type="button"
                      disabled={busy}
                      className="danger quiet"
                      onClick={() => setDeleting(row.id!)}
                    >
                      删除
                    </ShadcnButton>
                  </>
                )}
              </div>
              {deleting === row.id && (
                <div className="delete-confirm">
                  <p>
                    {tab === "local"
                      ? `确认将“${row.name}”的本地档案移入回收站？可在回收站中恢复或彻底删除。`
                      : `确认删除“${row.name}”的云端档案？此操作不可恢复。`}
                  </p>
                  <ShadcnButton unstyled type="button" disabled={busy} onClick={() => remove(row.id!)}>
                    确认删除
                  </ShadcnButton>
                  <ShadcnButton unstyled type="button" onClick={() => setDeleting(null)}>取消</ShadcnButton>
                </div>
              )}
              {purging === row.id && (
                <div className="delete-confirm">
                  <p>彻底删除“{row.name}”？此操作不可恢复。</p>
                  <ShadcnButton unstyled type="button" disabled={busy} onClick={() => purge(row.id!)}>
                    确认彻底删除
                  </ShadcnButton>
                  <ShadcnButton unstyled type="button" onClick={() => setPurging(null)}>取消</ShadcnButton>
                </div>
              )}
            </article>
          ))}
          {tab === "cloud" && cloudListing?.phase === "ready" && cloudListing.nextOffset !== undefined && (
            <ShadcnButton type="button" variant="outline" onClick={() => {
              const offset = cloudListing.nextOffset;
              if (offset !== undefined) setCloudPage({ scope: cloudListing.scope, refresh, offset });
            }}>加载更多云端档案</ShadcnButton>
          )}
        </div>
      )}
      {edit && (!edit.scope || current(edit.scope)) && (
        <section ref={editPanel} className="card archive-edit" tabIndex={-1} aria-label="编辑档案">
          <h2>编辑档案</h2>
          <label>
            档案名称
            <ShadcnInput unstyled
              disabled={busy || !!conflict}
              value={edit.name}
              onChange={(e) => setEdit({ ...edit, name: e.target.value })}
            />
          </label>
          <label>
            档案备注
            <ShadcnTextarea unstyled
              disabled={busy || !!conflict}
              value={edit.notes}
              onChange={(e) => setEdit({ ...edit, notes: e.target.value })}
            />
          </label>
          {!edit.scope && (
            <>
              <label>
                档案标签
                <ShadcnInput unstyled
                  disabled={busy || !!conflict}
                  value={edit.tags}
                  onChange={(e) => setEdit({ ...edit, tags: e.target.value })}
                />
              </label>
              <small>多个标签用逗号分隔；最多 20 个、每个 40 字。</small>
              <label>
                档案分组
                <ShadcnInput unstyled
                  disabled={busy || !!conflict}
                  value={edit.group}
                  onChange={(e) => setEdit({ ...edit, group: e.target.value })}
                />
              </label>
              <label className="checkbox">
                置顶档案
                <Checkbox
                  disabled={busy || !!conflict}
                  checked={edit.pinned}
                  onCheckedChange={(checked) => setEdit({ ...edit, pinned: checked })}
                />
              </label>
              <XQSelect label="备注技法" disabled={busy || !!conflict} value={edit.memoKind}
                onChange={(value) => setEdit({ ...edit, memoKind: value })}
                options={ARCHIVE_MEMO_KINDS.map((entry) => ({ value: entry.kind, label: entry.label }))} />
              <label>
                技法备注
                <ShadcnTextarea unstyled
                  disabled={busy || !!conflict}
                  value={edit.memos[edit.memoKind] ?? ""}
                  onChange={(e) =>
                    setEdit({ ...edit, memos: { ...edit.memos, [edit.memoKind]: e.target.value } })
                  }
                />
              </label>
              <small>已有备注：{memoKindsFilled.length ? memoKindsFilled.join("、") : "无"}（每路最多 20,000 字）</small>
            </>
          )}
          {conflict ? (
            <>
              <p role="alert">
                云端记录已更新。请比较最新内容和草稿，选择保留最新版本或另存副本。
              </p>
              <h3>最新远端</h3>
              <p>{conflict.name}</p>
              <p>{conflict.notes}</p>
              <h3>当前草稿</h3>
              <p>{edit.name}</p>
              <p>{edit.notes}</p>
              <div className="actions">
                <ShadcnButton unstyled type="button"
                  onClick={() => {
                    setEdit(null);
                    setConflict(null);
                    setRefresh((x) => x + 1);
                  }}
                >
                  保留最新版本
                </ShadcnButton>
                <ShadcnButton unstyled type="button"
                  onClick={() => {
                    if (edit.scope && current(edit.scope))
                      onSave(
                        { ...conflict, name: edit.name, notes: edit.notes },
                        { origin: "cloud", id: conflict.id!, ...edit.scope },
                      );
                    setEdit(null);
                    setConflict(null);
                  }}
                >
                  草稿另存新副本
                </ShadcnButton>
              </div>
            </>
          ) : (
            <div className="actions">
              <ShadcnButton unstyled type="button" disabled={busy} onClick={saveEdit}>
                保存修改
              </ShadcnButton>
              <ShadcnButton unstyled type="button" onClick={() => setEdit(null)}>取消编辑</ShadcnButton>
            </div>
          )}
        </section>
      )}
      {legacy && (
        <section className="card">
          <h2>{legacy.name} · 待适配 PC 档案</h2>
          <p>原始字段已保留。当前尚不能恢复为可计算命盘或上传云端。</p>
          <p>待映射字段：{legacy.legacy?.unmappedFields.join("、") || "无"}</p>
          <pre className="raw-result">
            {JSON.stringify(legacy.legacy?.raw, null, 2)}
          </pre>
          <ShadcnButton unstyled type="button" onClick={() => setLegacy(null)}>关闭原始档案</ShadcnButton>
        </section>
      )}
      </div>
      </div>
      </TabsContent>
      {showArchiveLocations && <TabsContent unstyled keepMounted
        key={tab === "local" ? "cloud" : "local"} value={tab === "local" ? "cloud" : "local"} />}
    </Tabs>
  );
}
