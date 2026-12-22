import type { RefObject } from "react";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Download,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  PanelLeft,
  PanelRight,
  Sparkles,
  Star,
} from "lucide-react";
import { Button } from "../../components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/popover";
import { SegmentedControl } from "../../components/ui/segmented-control";
import type { DianjiExportFormat, DianjiExportScope } from "../dianjiExport";
import type { DianjiOfflineStatus } from "../dianjiOffline";
import { resolveDianjiCategoryPlate } from "../dianjiPlate";
import type { DianjiScriptDisplay, DianjiUiState } from "../dianjiState";
import { DianjiTypographyPopover } from "../DianjiTypographyPopover";
import { useDianjiFigurePack } from "../DianjiFigures";
import type { DianjiBookDetail, DianjiChapterResponse, DianjiLayer } from "../dianjiTypes";
import { SCRIPT_SHORT_LABEL } from "./dianjiReaderUtils";
import { DIANJI_SCRIPT_OPTIONS } from "./useDianjiScriptDisplay";

export interface DianjiReaderHeaderProps {
  book: DianjiBookDetail | null;
  chapter: number;
  chapterData: DianjiChapterResponse | null;
  state: DianjiUiState;
  onPatchState: (patch: Partial<DianjiUiState>) => void;
  tocVisible: boolean;
  toolsVisible: boolean;
  focusMode: boolean;
  aaOpen: boolean;
  exportOpen: boolean;
  exportBusy: string;
  autoScrollOn: boolean;
  canAutoScroll: boolean;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  onAskChapter?: () => void;
  chapterNoteCount: number;
  noteCount: number;
  entityCount?: number;
  offlineStatus: DianjiOfflineStatus | null;
  progressFillRef: RefObject<HTMLDivElement | null>;
  displayText: (s: string) => string;
  onBackToShelf: () => void;
  onToggleToc: () => void;
  onToggleTools: () => void;
  onNavigateChapter: (chapter: number, paragraph?: number | null) => void;
  onCycleScriptDisplay: () => void;
  onChangeAaOpen: (open: boolean) => void;
  onChangeExportOpen: (open: boolean) => void;
  onLivePreviewCssVar: (prop: string, value: string) => void;
  onToast: (msg: string, undo?: () => void, actionLabel?: string) => void;
  onToggleAutoScroll: () => void;
  onExportOffline: (scope: DianjiExportScope, format: DianjiExportFormat) => void;
  onOpenOfflineManager?: () => void;
  onToggleFocusMode: () => void;
}

export function DianjiReaderHeader({
  book,
  chapter,
  chapterData,
  state,
  onPatchState,
  tocVisible,
  toolsVisible,
  focusMode,
  aaOpen,
  exportOpen,
  exportBusy,
  autoScrollOn,
  canAutoScroll,
  isFavorite = false,
  onToggleFavorite,
  onAskChapter,
  chapterNoteCount,
  noteCount,
  entityCount = 0,
  offlineStatus,
  progressFillRef,
  displayText,
  onBackToShelf,
  onToggleToc,
  onToggleTools,
  onNavigateChapter,
  onCycleScriptDisplay,
  onChangeAaOpen,
  onChangeExportOpen,
  onLivePreviewCssVar,
  onToast,
  onToggleAutoScroll,
  onExportOffline,
  onOpenOfflineManager,
  onToggleFocusMode,
}: DianjiReaderHeaderProps) {
  const figurePack = useDianjiFigurePack();
  const plate = resolveDianjiCategoryPlate(book?.category);
  const auxBadgeCount = chapterNoteCount || noteCount || entityCount;

  return (
    <div className="xy-dianji-reader-bar xy-dj-reader-bar-glass" data-plate={plate.key}>
      <div className="xy-dianji-reader-bar-row">
        <div className="xy-dianji-reader-bar-left">
          <Button variant="ghost" size="xs" motionPreset="press" className="xy-dj-bar-back rounded-full" onClick={onBackToShelf}>
            <ArrowLeft className="size-3.5" aria-hidden="true" /> 书架
          </Button>
          <Button
            variant="ghost"
            size="icon-xs"
            motionPreset="press"
            className={`max-md:hidden rounded-full${tocVisible ? " border-xy-accent/35 bg-xy-accent-soft text-xy-accent hover:bg-xy-accent-soft" : ""}`}
            aria-label="切换目录栏"
            aria-pressed={tocVisible}
            title="卷目目录 (快捷键 [)"
            onClick={onToggleToc}
          >
            <PanelLeft className="size-3.5" aria-hidden="true" />
          </Button>
          <div className="xy-dianji-reader-crumb">
            {book && <span className="xy-dj-bar-plate-dot" data-plate={plate.key} aria-hidden="true" />}
            <span className="xy-dianji-reader-book xuanyu-script-keep">
              {book ? `《${displayText(book.title)}》` : "加载中…"}
            </span>
            {chapterData && chapterData.title !== book?.title && (
              <span className="xy-dianji-reader-chap xuanyu-script-keep">
                · {displayText(chapterData.title || `第 ${chapter + 1} 卷`)}
              </span>
            )}
            {book && book.chapters.length > 1 && (
              <span className="xy-dj-reader-vol-badge xy-telemetry-num max-lg:hidden">
                {chapter + 1}/{book.chapters.length}
              </span>
            )}
          </div>
        </div>

        <div className="xy-dianji-reader-bar-right" role="toolbar" aria-label="阅读器工具栏">
          {book && onToggleFavorite && (
            <Button
              variant="ghost"
              size="icon-xs"
              motionPreset="press"
              className={`xy-dj-bar-fav rounded-full${isFavorite ? " is-fav" : ""}`}
              aria-label={isFavorite ? "取消收藏本书" : "收藏本书到我的藏书"}
              aria-pressed={isFavorite}
              title={isFavorite ? "已收入「我的藏书」（点此取消）" : "收入「我的藏书」"}
              onClick={onToggleFavorite}
            >
              <Star className="size-3.5" fill={isFavorite ? "currentColor" : "none"} aria-hidden="true" />
            </Button>
          )}

          {onAskChapter && (
            <Button
              variant="outline"
              size="xs"
              motionPreset="press"
              className="xy-dj-bar-ask max-md:hidden rounded-full"
              aria-label="灵枢伴读问本章"
              title="结合本卷原文向灵枢提问或白话释读"
              onClick={onAskChapter}
            >
              <Sparkles className="size-3.5 text-xy-accent" aria-hidden="true" />
              <span className="hidden lg:inline">问本章</span>
            </Button>
          )}
          {book && book.layout !== "scan" && (
            <>
              <div className="max-md:hidden">
                <SegmentedControl<DianjiLayer>
                  ariaLabel="正文层切换"
                  size="xs"
                  value={state.layer}
                  onValueChange={(layer) => onPatchState({ layer })}
                  options={[
                    { value: "reading", label: "阅读" },
                    { value: "base", label: "底本" },
                    { value: "both", label: "对照" },
                  ]}
                />
              </div>

              <div className="max-lg:hidden xuanyu-script-keep" data-testid="dianji-reader-script-toggle">
                <SegmentedControl<DianjiScriptDisplay>
                  ariaLabel="正文简繁字形切换"
                  size="xs"
                  value={state.scriptDisplay}
                  onValueChange={(scriptDisplay) => onPatchState({ scriptDisplay })}
                  options={DIANJI_SCRIPT_OPTIONS}
                />
              </div>

              <Button
                variant="outline"
                size="xs"
                className={`lg:hidden xuanyu-script-keep${
                  state.scriptDisplay !== "original"
                    ? " border-xy-accent/35 bg-xy-accent-soft text-xy-accent font-medium shadow-none hover:border-xy-accent/55 hover:bg-xy-accent-soft"
                    : ""
                }`}
                aria-label="一键切换原字简体繁体"
                title="点击切换：简体 / 繁体 / 原字（仅显示层）"
                onClick={onCycleScriptDisplay}
              >
                {SCRIPT_SHORT_LABEL[state.scriptDisplay]}
              </Button>

              {/* Studio Typography Popover (Two-Section Live Specimen + 120Hz Direct CSS Var Sliders) */}
              <DianjiTypographyPopover
                open={aaOpen}
                onOpenChange={onChangeAaOpen}
                state={state}
                onPatchState={onPatchState}
                onLivePreviewCssVar={onLivePreviewCssVar}
                onToast={onToast}
                autoScrollActive={autoScrollOn}
                onToggleAutoScroll={canAutoScroll ? onToggleAutoScroll : undefined}
                triggerClassName="max-md:pointer-events-none max-md:size-0 max-md:min-w-0 max-md:overflow-hidden max-md:border-0 max-md:p-0 max-md:opacity-0"
              />

              {/* Offline Export & Local Library Popover */}
              <Popover open={exportOpen} onOpenChange={onChangeExportOpen}>
                <PopoverTrigger
                  render={
                    <Button
                      variant={exportOpen ? "secondary" : "ghost"}
                      size="icon-xs"
                      className="max-md:pointer-events-none max-md:size-0 max-md:min-w-0 max-md:overflow-hidden max-md:border-0 max-md:p-0 max-md:opacity-0"
                      aria-label="离线导出与保存"
                      title="离线导出本卷或全书"
                    />
                  }
                >
                  <Download className="size-3.5" />
                </PopoverTrigger>
                <PopoverContent
                  align="end"
                  sideOffset={8}
                  className="xy-dianji-aa-popover w-[300px] max-w-[90vw] p-3.5"
                  data-testid="dianji-export-panel"
                >
                  <div className="flex items-center justify-between border-b border-xy-border pb-2">
                    <span className="font-serif text-sm font-semibold text-xy-text">离线保存与导出</span>
                    <span className="text-[11px] text-xy-text-muted">均附完整来源牌记</span>
                  </div>

                  <div className="flex flex-col gap-2 text-xs">
                    <div className="font-semibold text-xy-text-muted xuanyu-script-keep">
                      导出本卷（{displayText(chapterData?.title || `第 ${chapter + 1} 卷`)}）
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <Button size="xs" variant="outline" disabled={Boolean(exportBusy)} onClick={() => onExportOffline("chapter", "html")}>
                        HTML
                      </Button>
                      <Button size="xs" variant="outline" disabled={Boolean(exportBusy)} onClick={() => onExportOffline("chapter", "md")}>
                        MD
                      </Button>
                      <Button size="xs" variant="outline" disabled={Boolean(exportBusy)} onClick={() => onExportOffline("chapter", "txt")}>
                        TXT
                      </Button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 border-t border-xy-border pt-2.5 text-xs">
                    <div className="font-semibold text-xy-text-muted">导出全书（共 {book.chapters.length} 卷）</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <Button size="xs" disabled={Boolean(exportBusy)} onClick={() => onExportOffline("book", "html")}>
                        HTML 书
                      </Button>
                      <Button size="xs" variant="outline" disabled={Boolean(exportBusy)} onClick={() => onExportOffline("book", "md")}>
                        Markdown
                      </Button>
                      <Button size="xs" variant="outline" disabled={Boolean(exportBusy)} onClick={() => onExportOffline("book", "txt")}>
                        TXT
                      </Button>
                    </div>
                  </div>

                  {exportBusy && (
                    <div className="text-[11px] text-xy-accent" role="status">
                      {exportBusy}
                    </div>
                  )}

                  {figurePack.available && (
                    <div className="border-t border-xy-border pt-2">
                      <Button
                        size="xs"
                        variant="ghost"
                        className="w-full justify-between"
                        onClick={() => {
                          onChangeExportOpen(false);
                          figurePack.open();
                        }}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <ImageIcon className="size-3.5 text-xy-accent" />
                          原书图版扩展包
                        </span>
                        <ChevronRight className="size-3.5" />
                      </Button>
                    </div>
                  )}

                  {onOpenOfflineManager && (
                    <div className="border-t border-xy-border pt-2">
                      <Button
                        size="xs"
                        variant="ghost"
                        className="w-full justify-between"
                        onClick={() => {
                          onChangeExportOpen(false);
                          onOpenOfflineManager();
                        }}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          {offlineStatus?.fullLibraryReady ? (
                            <CheckCircle2 className="size-3.5 text-xy-success" />
                          ) : (
                            <BookOpen className="size-3.5 text-xy-accent" />
                          )}
                          {offlineStatus?.fullLibraryReady ? "全库 186 种已离线就绪" : "管理全库离线缓存…"}
                        </span>
                        <ChevronRight className="size-3.5" />
                      </Button>
                    </div>
                  )}
                </PopoverContent>
              </Popover>

              <Button
                variant="ghost"
                size="icon-xs"
                className={`max-md:hidden${focusMode ? " border-xy-accent/35 bg-xy-accent-soft text-xy-accent hover:bg-xy-accent-soft" : ""}`}
                aria-label={focusMode ? "退出专注模式" : "专注阅读模式"}
                aria-pressed={focusMode}
                title="专注模式 (快捷键 F)"
                onClick={onToggleFocusMode}
              >
                {focusMode ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
              </Button>
            </>
          )}

          <Button
            variant="outline"
            size="xs"
            motionPreset="press"
            className={`rounded-full${toolsVisible ? " border-xy-accent/35 bg-xy-accent-soft text-xy-accent shadow-none hover:bg-xy-accent-soft" : ""}`}
            aria-label="切换书目与笔记栏"
            aria-pressed={toolsVisible}
            title="研读辅助栏 (快捷键 ])"
            onClick={onToggleTools}
          >
            <PanelRight className="size-3.5" aria-hidden="true" />
            <span className="hidden md:inline">辅助</span>
            {auxBadgeCount > 0 && (
              <span className="xy-telemetry-num text-[10.5px] opacity-80">
                {auxBadgeCount > 99 ? "99+" : auxBadgeCount}
              </span>
            )}
          </Button>
        </div>
      </div>

      {/* 2px GPU-Composited Reading-Progress Hairline */}
      <div className="xy-dianji-read-progress-track" aria-hidden="true">
        <div ref={progressFillRef} className="xy-dianji-read-progress-fill" />
      </div>
    </div>
  );
}
