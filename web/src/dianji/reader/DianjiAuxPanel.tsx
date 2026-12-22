import { ExternalLink, Search, X } from "lucide-react";
import { MotionContentSwap, MotionDockedRail, MotionSideDrawer } from "../../components/motion/MotionPrimitives";
import { Button } from "../../components/ui/button";
import { copyToClipboard } from "../../platform/tauriBridge";
import type { VerifyClaimEntry } from "../../verify/verifyStore";
import type { DianjiEntityHit, DianjiUserTerm } from "../dianjiEntities";
import type {
  DianjiMarkEntry,
  DianjiNoteEntry,
  DianjiViewMode,
  ResolvedAnchor,
} from "../dianjiState";
import { charCountText, dianjiReadingStatusText, readableUrl, type CiteFormatKey } from "../dianjiText";
import type { DianjiBookDetail, DianjiInspectorTab, DianjiSearchHit } from "../dianjiTypes";
import { DianjiBookFind } from "./DianjiBookFind";
import { DianjiCitePanel, type DianjiChapterCitationRow } from "./DianjiCitePanel";
import { DianjiConnectionsPanel } from "./DianjiConnectionsPanel";
import { DianjiEntityPanel, type DianjiEntityRow } from "./DianjiEntityPanel";
import { DianjiNotesPanel } from "./DianjiNotesPanel";
import { readingLayoutOf } from "./DianjiStatusBar";
import { DianjiTabBar, type DianjiTabItem } from "./DianjiTabBar";
import type { NoteStudyController } from "./useNoteStudy";

export interface ChapterNoteItem {
  note: DianjiNoteEntry;
  resolved: ResolvedAnchor;
}

const ALL_INSPECTOR_TABS: ReadonlyArray<{ key: DianjiInspectorTab; label: string }> = [
  { key: "entities", label: "实体" },
  { key: "connections", label: "互证" },
  { key: "notes", label: "笔记" },
  { key: "cite", label: "引用" },
  { key: "find", label: "书内检索" },
  { key: "book", label: "本书" },
];

export function inspectorTabsFor(book: DianjiBookDetail | null): ReadonlyArray<{ key: DianjiInspectorTab; label: string }> {
  if (book?.layout === "scan") return ALL_INSPECTOR_TABS.filter((t) => t.key === "book");
  if (book?.id?.startsWith("cloud:")) return ALL_INSPECTOR_TABS.filter((t) => t.key !== "find");
  return ALL_INSPECTOR_TABS;
}

export interface DianjiAuxPanelProps {
  open?: boolean;
  book: DianjiBookDetail | null;
  chapter: number;
  toolsTab: DianjiInspectorTab;
  onChangeToolsTab: (tab: DianjiInspectorTab) => void;
  entityRows: readonly DianjiEntityRow[];
  userTerms: readonly DianjiUserTerm[];
  entitiesEnabled: boolean;
  entitiesReady: boolean;
  activeEntityKey: string;
  onOpenEntity: (key: string) => void;
  onEnableEntities: () => void;
  bookNotes: readonly DianjiNoteEntry[];
  bookMarks: readonly DianjiMarkEntry[];
  bookClaims: readonly VerifyClaimEntry[];
  lostNoteIds: ReadonlySet<string>;
  movedNoteIds: ReadonlySet<string>;
  activeNoteId?: string;
  noteCount: number;
  study: NoteStudyController;
  focusClaimsSeq?: number;
  onClaimsFocused?: () => void;
  paraNoOf: (n: DianjiNoteEntry) => number;
  onOpenNote: (n: DianjiNoteEntry) => void;
  onSaveNoteInline: (n: DianjiNoteEntry, noteText: string, tags: string[]) => boolean;
  onRemoveNote: (n: DianjiNoteEntry) => void;
  onOpenPara: (paraIdx: number) => void;
  onOpenMark: (m: DianjiMarkEntry) => void;
  onDropMark: (m: DianjiMarkEntry) => void;
  onSendNotesToAi: (notes: readonly DianjiNoteEntry[], marks: readonly DianjiMarkEntry[], scope: "chapter" | "book" | "filtered") => void;
  onExportNotes: (notes: readonly DianjiNoteEntry[], marks: readonly DianjiMarkEntry[], scope: "chapter" | "book" | "filtered") => void;
  wholeCited: boolean;
  citeBusy?: boolean;
  chapterCitations: readonly DianjiChapterCitationRow[];
  citeFormat: CiteFormatKey;
  citePreview?: string;
  onCiteWhole: () => void;
  onUncite: (citeKey: string) => void;
  onChangeCiteFormat: (fmt: CiteFormatKey) => void;
  onOpenBookHit: (hit: DianjiSearchHit, queries: string[]) => void;
  focusedPara?: number | null;
  focusedParaText?: string;
  focusedParaEntities?: readonly DianjiEntityHit[];
  onOpenExternalHit?: (bookId: string, chapter: number, paragraph: number, query?: string) => void;
  onCloseTools: () => void;
  isCompactViewport?: boolean;
  displayText?: (s: string) => string;
  onSwitchView?: (view: DianjiViewMode) => void;
  onToast: (msg: string, undo?: () => void, actionLabel?: string) => void;
}

const identityText = (s: string) => s;

/**
 * 6-tab Workbench Inspector (`实体 / 互证 / 笔记 / 引用 / 书内检索 / 本书`),
 * using WAI-ARIA `DianjiTabBar` with `99+` count badges.
 */
export function DianjiAuxPanel({
  open = true,
  book, chapter, toolsTab, onChangeToolsTab, entityRows, userTerms, entitiesEnabled, entitiesReady,
  activeEntityKey, onOpenEntity, onEnableEntities, bookNotes, bookMarks, bookClaims, lostNoteIds,
  movedNoteIds, activeNoteId, noteCount, study, focusClaimsSeq, onClaimsFocused, paraNoOf,
  onOpenNote, onSaveNoteInline, onRemoveNote, onOpenPara, onOpenMark, onDropMark,
  onSendNotesToAi, onExportNotes, wholeCited, citeBusy, chapterCitations, citeFormat, citePreview,
  onCiteWhole, onUncite, onChangeCiteFormat, onOpenBookHit,
  focusedPara = null, focusedParaText = "", focusedParaEntities, onOpenExternalHit,
  onCloseTools,
  isCompactViewport = false,
  displayText = identityText, onSwitchView, onToast,
}: DianjiAuxPanelProps) {
  const availableTabs = inspectorTabsFor(book);
  const activeTab: DianjiInspectorTab = availableTabs.some((t) => t.key === toolsTab)
    ? toolsTab
    : availableTabs[0].key;

  const counts: Partial<Record<DianjiInspectorTab, number>> = {
    entities: entityRows.length,
    notes: bookNotes.length + bookMarks.length,
    cite: chapterCitations.length,
  };

  const tabItems: DianjiTabItem<DianjiInspectorTab>[] = availableTabs.map((t) => ({
    key: t.key,
    label: t.label,
    count: counts[t.key] || 0,
  }));

  const layoutInfo = readingLayoutOf(book, book?.id?.startsWith("cloud:"));
  const idBase = "xy-dj-inspector";

  const handleOpenEntity = (key: string) => {
    if (isCompactViewport) onCloseTools();
    onOpenEntity(key);
  };
  const handleOpenNote = (n: DianjiNoteEntry) => {
    if (isCompactViewport) onCloseTools();
    onOpenNote(n);
  };
  const handleOpenPara = (paraIdx: number) => {
    if (isCompactViewport) onCloseTools();
    onOpenPara(paraIdx);
  };
  const handleOpenMark = (m: DianjiMarkEntry) => {
    if (isCompactViewport) onCloseTools();
    onOpenMark(m);
  };
  const handleOpenBookHit = (hit: DianjiSearchHit, queries: string[]) => {
    if (isCompactViewport) onCloseTools();
    onOpenBookHit(hit, queries);
  };
  const handleOpenExternalHit = onOpenExternalHit
    ? (bid: string, ch: number, para: number, q?: string) => {
        if (isCompactViewport) onCloseTools();
        onOpenExternalHit(bid, ch, para, q);
      }
    : undefined;

  const tabContent = (
    <MotionContentSwap contentKey={activeTab} offsetY={5}>
      <div
        role="tabpanel"
        id={`${idBase}-page-${activeTab}`}
        aria-labelledby={`${idBase}-tab-${activeTab}`}
      >
      {activeTab === "entities" && (
        <DianjiEntityPanel
          rows={entityRows}
          userTerms={userTerms}
          enabled={entitiesEnabled}
          ready={entitiesReady}
          activeKey={activeEntityKey}
          onOpen={handleOpenEntity}
          onEnable={onEnableEntities}
          onToast={onToast}
        />
      )}

        {activeTab === "connections" && (
          <DianjiConnectionsPanel
            book={book}
            chapter={chapter}
            focusedPara={focusedPara}
            focusedParaText={focusedParaText}
            focusedParaEntities={focusedParaEntities}
            displayText={displayText}
            onOpenExternalHit={handleOpenExternalHit}
            onToast={(msg) => onToast(msg)}
          />
        )}

        {activeTab === "notes" && (
          <DianjiNotesPanel
            book={book}
            chapter={chapter}
            notes={bookNotes}
            marks={bookMarks}
            claims={bookClaims}
            lostIds={lostNoteIds}
            movedIds={movedNoteIds}
            activeNoteId={activeNoteId}
            study={study}
            focusClaimsSeq={focusClaimsSeq}
            onClaimsFocused={onClaimsFocused}
            paraNoOf={paraNoOf}
            onOpenNote={handleOpenNote}
            onSaveNote={onSaveNoteInline}
            onRemoveNote={onRemoveNote}
            onOpenPara={handleOpenPara}
            onOpenMark={handleOpenMark}
            onDropMark={onDropMark}
            onSendToAi={onSendNotesToAi}
            onExport={onExportNotes}
            onToast={onToast}
          />
        )}

        {activeTab === "cite" && (
          <DianjiCitePanel
            whole={Boolean(book && book.layout !== "scan")}
            wholeCited={wholeCited}
            citeDisabled={citeBusy}
            onCiteWhole={onCiteWhole}
            citations={chapterCitations}
            onOpenPara={handleOpenPara}
            onUncite={onUncite}
            citeFormat={citeFormat}
            onCiteFormat={onChangeCiteFormat}
            preview={citePreview}
            onCopyPreview={
              citePreview
                ? () => {
                    void copyToClipboard(citePreview);
                    onToast("已复制引文示例");
                  }
                : undefined
            }
          />
        )}

        {activeTab === "find" && book && (
          <DianjiBookFind book={book} displayText={displayText} onOpenHit={handleOpenBookHit} />
        )}

        {activeTab === "book" && book && (
          <div className="flex flex-col gap-3 text-xs leading-relaxed text-xy-text-secondary">
            <div>
              <div className="font-serif text-sm font-semibold text-xy-text xuanyu-script-keep">《{displayText(book.title)}》</div>
              <div className="xuanyu-script-keep">
                {[book.dynasty || book.era, book.author ? displayText(book.author) : "佚名", book.category].filter(Boolean).join(" · ")}
              </div>
              <div className="mt-1 text-[11px] text-xy-text-muted">
                {book.completenessLabel} · {book.chapters.length} 卷 · {charCountText(book.charCount)}
              </div>
            </div>
            {book.edition && (
              <div className="rounded-xl border border-xy-hairline bg-xy-surface-raised p-3">
                <div className="font-semibold text-xy-text">底本与版本</div>
                <div className="mt-1 xuanyu-script-keep">{displayText(book.edition)}</div>
                {book.editionNote && <div className="mt-1 text-xy-text-muted xuanyu-script-keep">{displayText(book.editionNote)}</div>}
              </div>
            )}
            <div className="rounded-xl border border-xy-hairline bg-xy-surface-raised p-3">
              <div className="font-semibold text-xy-text">阅读层与句读</div>
              <div className="mt-1">{layoutInfo?.long || dianjiReadingStatusText(book.readingStatus, false)}</div>
            </div>
            {(book.caveats ?? []).length > 0 && (
              <div className="rounded-xl border border-xy-warning/40 bg-xy-surface-raised p-3">
                <div className="font-semibold text-xy-warning">校读提示</div>
                <ul className="mt-1 list-disc pl-4 xuanyu-script-keep">
                  {(book.caveats ?? []).map((c, i) => <li key={i}>{displayText(c)}</li>)}
                </ul>
              </div>
            )}
            <div className="rounded-xl border border-xy-hairline bg-xy-surface-raised p-3">
              <div className="font-semibold text-xy-text">开放来源与许可</div>
              <div className="mt-1">
                {book.source?.name || "玄语典籍库"} · {book.source?.license || "CC BY-SA 4.0"}
              </div>
              {book.source?.url && (
                <a
                  href={book.source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-flex items-center gap-1 break-all text-xy-accent underline"
                >
                  {readableUrl(book.source.url)} <ExternalLink className="size-3 shrink-0" />
                </a>
              )}
            </div>
            <div className="rounded-xl border border-xy-hairline bg-xy-surface-raised p-3 text-[11px] text-xy-text-muted">
              <div className="font-semibold text-xy-text">快捷键与常用入口</div>
              <div className="mt-1 flex flex-col gap-0.5">
                <span>Space / J / K 滚屏 · A 自动伴读</span>
                <span>← / → 翻页或换卷 · [ / ] 切换左右栏 · F 专注阅读</span>
              </div>
              {onSwitchView && (
                <div className="mt-2 flex flex-wrap gap-1.5 border-t border-xy-border pt-2">
                  <Button size="xs" variant="outline" onClick={() => onSwitchView("search")}>
                    <Search className="size-3" /> 全文检索
                  </Button>
                  <Button size="xs" variant="outline" onClick={() => onSwitchView("notebook")}>
                    全部笔记{noteCount > 0 ? ` (${noteCount})` : ""}
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </MotionContentSwap>
  );

  if (isCompactViewport) {
    return (
      <MotionSideDrawer
        open={open}
        side="right"
        width="min(88vw, 380px)"
        ariaLabel="典籍工作台辅助栏：实体、互证、笔记、引用、书内检索与本书"
        testId="dianji-aux-drawer"
        className="xy-dj-side-drawer xy-dj-side-drawer--right"
        onClose={onCloseTools}
      >
        <div className="xy-dj-side-drawer-head">
          <div className="min-w-0 flex-1">
            <h2 className="m-0 truncate font-serif text-base font-semibold text-xy-text">
              典籍研读辅助
            </h2>
            {book && (
              <div className="mt-0.5 truncate text-xs text-xy-text-muted xuanyu-script-keep">
                《{displayText(book.title)}》
              </div>
            )}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="收起侧栏"
            className="shrink-0 rounded-full text-xy-text-muted"
            onClick={onCloseTools}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="xy-dj-side-drawer-tabs">
          <DianjiTabBar
            tabs={tabItems}
            value={activeTab}
            onChange={onChangeToolsTab}
            idBase={idBase}
            ariaLabel="右侧研读栏页签"
          />
        </div>

        <div className="xy-dj-side-drawer-body" data-testid="dianji-inspector">
          {tabContent}
        </div>
      </MotionSideDrawer>
    );
  }

  return (
    <MotionDockedRail open={open} width={328} side="right">
      <aside
        className="xy-dianji-tools-rail"
        aria-label="典籍工作台右侧栏：实体、笔记、引用、书内检索与本书"
        data-testid="dianji-inspector"
      >
        <div className="mb-3 flex items-center justify-between gap-1.5">
          <DianjiTabBar
            tabs={tabItems}
            value={activeTab}
            onChange={onChangeToolsTab}
            idBase={idBase}
            ariaLabel="右侧研读栏页签"
            className="min-w-0 flex-1"
          />
          <button
            type="button"
            aria-label="收起侧栏"
            onClick={onCloseTools}
            className="xy-dj-icon-close shrink-0"
          >
            <X className="size-3.5" />
          </button>
        </div>

        {tabContent}
      </aside>
    </MotionDockedRail>
  );
}
