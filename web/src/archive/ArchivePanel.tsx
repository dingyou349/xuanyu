import "./archive-modals.css";
import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { cloudArchivesEnabled } from "../cloudCapabilities";
import type { ResultProvenance, SavedCalculation, Session } from "../types";
import {
  readArchiveWorkspacePrefs,
  writeArchiveWorkspacePrefs,
  type ArchiveSortKey,
  type WorkspaceViewMode,
} from "./archiveWorkspacePrefs";
import type { BackupImportResult } from "./backup";
import { CaseVerdictModal } from "./CaseVerdictModal";
import type { OutcomeStatus } from "./caseOutcome";
import type { ArchiveRecord, ArchiveSummary } from "./types";
import { ArchiveEditDrawer } from "./panel/ArchiveEditDrawer";
import { ArchiveFacetRail } from "./panel/ArchiveFacetRail";
import { ArchiveListView } from "./panel/ArchiveListView";
import { ArchiveHeaderBar, ArchiveStatusBanners } from "./panel/ArchivePanelChrome";
import { ArchiveToolbar } from "./panel/ArchiveToolbar";
import type { EditDraft } from "./panel/archivePanelUtils";
import { useArchiveActions } from "./panel/useArchiveActions";
import { useArchiveDataSource } from "./panel/useArchiveDataSource";
import "./archive-redesign.css";

export function ArchivePanel({
  session,
  generation,
  onLogin,
  onOpen,
  onAskCase,
  onSave,
}: {
  session: Session | null;
  generation: number;
  onLogin: () => void;
  onOpen: (chart: SavedCalculation, provenance: ResultProvenance) => void;
  onAskCase?: (chart: SavedCalculation, provenance: ResultProvenance) => void;
  onSave: (chart: SavedCalculation, provenance: ResultProvenance) => void;
}) {
  const initialPrefs = useMemo(readArchiveWorkspacePrefs, []);
  const [tab, setTab] = useState<"local" | "cloud">("local");
  const [view, setView] = useState<"active" | "trash">("active");
  const showArchiveLocations = cloudArchivesEnabled();
  const compact = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [railCollapsed, setRailCollapsed] = useState<boolean>(initialPrefs.railCollapsed);
  const [viewMode, setViewMode] = useState<WorkspaceViewMode>(initialPrefs.archiveView);
  const [sortBy, setSortBy] = useState<ArchiveSortKey>(initialPrefs.archiveSort);
  const [kindFilter, setKindFilter] = useState<string>("");
  const [outcomeFilter, setOutcomeFilter] = useState<OutcomeStatus | "">("");
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [verdictRecord, setVerdictRecord] = useState<ArchiveSummary | null>(null);
  const [batchMode, setBatchMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchTagInput, setBatchTagInput] = useState("");
  const [batchGroupInput, setBatchGroupInput] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [undoTrash, setUndoTrash] = useState<{ id: string; name: string } | null>(null);
  const [search, setSearch] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [groupFilter, setGroupFilter] = useState("");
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

  const toolsTrigger = useRef<HTMLButtonElement>(null);
  const returnFromTrash = useRef<HTMLButtonElement>(null);
  const focusTrashNavigation = useRef(false);
  const alive = useRef(true);
  const inFlight = useRef(false);
  const fileOwner = useRef<AbortController | null>(null);
  const editOpener = useRef<HTMLButtonElement | null>(null);

  useLayoutEffect(() => {
    if (!focusTrashNavigation.current) return;
    focusTrashNavigation.current = false;
    if (view === "trash") returnFromTrash.current?.focus({ preventScroll: true });
    else toolsTrigger.current?.focus({ preventScroll: true });
  }, [view]);

  useEffect(() => {
    alive.current = true;
    setBusy(inFlight.current);
    return () => {
      alive.current = false;
      fileOwner.current?.abort();
    };
  }, []);

  const {
    cloudListing,
    cloudPhase,
    setCloudPage,
    loadMoreCloud,
    setCloudRetry,
    baseRows,
    facetCounts,
    rows,
    renderedRows,
    setVisibleLimit,
    storageMode,
    storageWarning,
    browserBackupToken,
    setBrowserBackupToken,
  } = useArchiveDataSource({
    session,
    generation,
    showArchiveLocations,
    tab,
    view,
    search: useDeferredValue(search),
    setSearch,
    tagFilter,
    groupFilter,
    kindFilter,
    outcomeFilter,
    pinnedOnly,
    sortBy,
    refresh,
    setRefresh,
    edit,
    setEdit,
    setConflict,
    setDeleting,
    setNotice,
    setError,
    alive,
  });

  const {
    open,
    restoreLast,
    quickTogglePin,
    beginEdit,
    saveEdit,
    remove,
    restore,
    purge,
    emptyTrash,
    runBatchAddTag,
    runBatchSetGroup,
    runBatchDeleteOrRestore,
    runBatchPurge,
    transfer,
    saveVerdict,
    exportRecordsAs,
    download,
    switchToSqlite,
    importFile,
  } = useArchiveActions({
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
  });

  const changeLocation = (next: "local" | "cloud") => {
    setTab(next);
    setCloudPage(null);
    setEdit(null);
    setConflict(null);
    setDeleting(null);
    setKindFilter("");
    setOutcomeFilter("");
    setPinnedOnly(false);
    setVerdictRecord(null);
    setSelectedIds([]);
    setUndoTrash(null);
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
    setKindFilter("");
    setOutcomeFilter("");
    setPinnedOnly(false);
    setVerdictRecord(null);
    setSelectedIds([]);
  };

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleViewModeChange = (next: WorkspaceViewMode) => {
    setViewMode(next);
    writeArchiveWorkspacePrefs({ archiveView: next });
  };

  const handleSortChange = (next: ArchiveSortKey) => {
    setSortBy(next);
    writeArchiveWorkspacePrefs({ archiveSort: next });
  };

  const handleToggleRail = () => {
    const next = !railCollapsed;
    setRailCollapsed(next);
    writeArchiveWorkspacePrefs({ railCollapsed: next });
  };

  const hasAnyFilter = Boolean(
    search.trim() ||
      kindFilter ||
      outcomeFilter ||
      pinnedOnly ||
      (tab === "local" && view === "active" && (tagFilter.trim() || groupFilter.trim())),
  );

  const clearAllFilters = () => {
    setSearch("");
    setKindFilter("");
    setOutcomeFilter("");
    setPinnedOnly(false);
    setVerdictRecord(null);
    if (tab === "local" && view === "active") {
      setTagFilter("");
      setGroupFilter("");
    }
  };

  return (
    <Tabs className="xy-archive" value={tab} onValueChange={(value) => changeLocation(value as "local" | "cloud")}>
      <ArchiveHeaderBar
        tab={tab}
        compact={compact}
        showArchiveLocations={showArchiveLocations}
        storageMode={storageMode}
        storageWarning={storageWarning}
        browserBackupToken={browserBackupToken}
        busy={busy}
        session={session}
        onChangeLocation={changeLocation}
        onSwitchToSqlite={switchToSqlite}
      />

      <TabsContent keepMounted key={tab} value={tab}>
        <div className={`xy-archive-workspace ${railCollapsed ? "is-rail-collapsed" : ""}`}>
          <ArchiveFacetRail
            tab={tab}
            view={view}
            compact={compact}
            busy={busy}
            railCollapsed={railCollapsed}
            toolsOpen={toolsOpen}
            setToolsOpen={setToolsOpen}
            toolsTrigger={toolsTrigger}
            returnFromTrash={returnFromTrash}
            baseRowsCount={baseRows.length}
            rowsCount={rows.length}
            facetCounts={facetCounts}
            kindFilter={kindFilter}
            setKindFilter={setKindFilter}
            outcomeFilter={outcomeFilter}
            setOutcomeFilter={setOutcomeFilter}
            pinnedOnly={pinnedOnly}
            setPinnedOnly={setPinnedOnly}
            tagFilter={tagFilter}
            setTagFilter={setTagFilter}
            groupFilter={groupFilter}
            setGroupFilter={setGroupFilter}
            hasAnyFilter={hasAnyFilter}
            emptying={emptying}
            setEmptying={setEmptying}
            onToggleRail={handleToggleRail}
            onToggleTrash={toggleTrash}
            onClearAllFilters={clearAllFilters}
            onRestoreLast={restoreLast}
            onDownload={download}
            onExportRecordsAs={(format) => exportRecordsAs(format)}
            onImportFile={importFile}
            onEmptyTrash={emptyTrash}
          />

          <div
            className={`xy-archive-results ${dragOver ? "is-drag-over" : ""}`}
            onDragOver={(e) => {
              if (tab !== "local") return;
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragOver(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (tab !== "local" || busy) return;
              const file = Array.from(e.dataTransfer.files).find(
                (f) => f.name.toLowerCase().endsWith(".json") || f.type === "application/json",
              );
              if (file) importFile(file);
            }}
          >
            <ArchiveToolbar
              tab={tab}
              railCollapsed={railCollapsed}
              search={search}
              onChangeSearch={setSearch}
              sortBy={sortBy}
              onChangeSort={handleSortChange}
              viewMode={viewMode}
              onChangeViewMode={handleViewModeChange}
              rowsCount={rows.length}
              batchMode={batchMode}
              onToggleBatchMode={() => {
                setBatchMode((v) => !v);
                if (batchMode) setSelectedIds([]);
              }}
              onToggleRail={handleToggleRail}
            />

            <ArchiveStatusBanners
              tab={tab}
              view={view}
              dragOver={dragOver}
              error={error}
              undoTrash={undoTrash}
              busy={busy}
              notice={notice}
              report={report}
              onRestoreUndo={restore}
              onDismissUndo={() => setUndoTrash(null)}
              onConsumedNotice={() => setNotice("")}
              onCloseReport={() => setReport(null)}
            />

            <ArchiveListView
              tab={tab}
              view={view}
              session={session}
              cloudListing={cloudListing}
              cloudPhase={cloudPhase}
              viewMode={viewMode}
              busy={busy}
              batchMode={batchMode}
              rows={rows}
              renderedRows={renderedRows}
              selectedIds={selectedIds}
              deleting={deleting}
              purging={purging}
              batchTagInput={batchTagInput}
              batchGroupInput={batchGroupInput}
              legacy={legacy}
              hasAskCase={Boolean(onAskCase)}
              editOpener={editOpener}
              onLogin={onLogin}
              onRetryCloud={() => setCloudRetry((value) => value + 1)}
              onLoadMoreLocal={(delta) => setVisibleLimit((prev) => prev + delta)}
              onLoadMoreCloud={loadMoreCloud}
              onToggleSelected={toggleSelected}
              onClearSelected={() => setSelectedIds([])}
              onQuickTogglePin={quickTogglePin}
              onOpen={open}
              onOpenVerdict={setVerdictRecord}
              onBeginEdit={beginEdit}
              onTransfer={transfer}
              onSetDeleting={setDeleting}
              onRemove={remove}
              onSetPurging={setPurging}
              onRestore={restore}
              onPurge={purge}
              onChangeBatchTagInput={setBatchTagInput}
              onChangeBatchGroupInput={setBatchGroupInput}
              onBatchAddTag={runBatchAddTag}
              onBatchSetGroup={runBatchSetGroup}
              onExportRecordsAs={exportRecordsAs}
              onBatchDeleteOrRestore={runBatchDeleteOrRestore}
              onBatchPurge={runBatchPurge}
              onCloseLegacy={() => setLegacy(null)}
            />
          </div>
        </div>
      </TabsContent>

      {showArchiveLocations && (
        <TabsContent keepMounted key={tab === "local" ? "cloud" : "local"} value={tab === "local" ? "cloud" : "local"} />
      )}

      <ArchiveEditDrawer
        edit={edit}
        setEdit={setEdit}
        conflict={conflict}
        setConflict={setConflict}
        busy={busy}
        facetCounts={facetCounts}
        editOpener={editOpener}
        onSaveEdit={saveEdit}
        onRefresh={() => setRefresh((x) => x + 1)}
        onSaveCopy={onSave}
      />

      <CaseVerdictModal
        record={verdictRecord}
        open={Boolean(verdictRecord)}
        busy={busy}
        onClose={() => setVerdictRecord(null)}
        onSave={saveVerdict}
      />
    </Tabs>
  );
}
