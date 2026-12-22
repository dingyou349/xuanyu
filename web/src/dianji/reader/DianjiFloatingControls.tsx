import type { RefObject } from "react";
import {
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FlaskConical,
  MessageSquarePlus,
  PanelLeft,
  Pause,
  Play,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { DIANJI_NOTE_COLOR_LABELS, DIANJI_NOTE_COLORS, type DianjiNoteColor } from "../dianjiState";
import { AUTO_SCROLL_SPEEDS, type SelectionBarState } from "./dianjiReaderUtils";

export interface DianjiSelectionBarProps {
  selectionBar: SelectionBarState;
  hasAskAi: boolean;
  onQuickHighlight: (sel: SelectionBarState, color: DianjiNoteColor) => void;
  onOpenNoteEditor: (sel: SelectionBarState) => void;
  onCopyCitation: (sel: SelectionBarState) => void;
  onAskAi: (sel: SelectionBarState) => void;
  onVerifyQuote: (sel: SelectionBarState) => void;
}

export function DianjiSelectionBar({
  selectionBar,
  hasAskAi,
  onQuickHighlight,
  onOpenNoteEditor,
  onCopyCitation,
  onAskAi,
  onVerifyQuote,
}: DianjiSelectionBarProps) {
  return (
    <div
      className="xy-dianji-sel-bar absolute z-[var(--xy-z-modal-menu)]"
      style={{ left: `${selectionBar.x}px`, top: `${selectionBar.y}px` }}
      role="toolbar"
      aria-label="划词操作栏"
      data-testid="dianji-selection-bar"
    >
      <div className="xy-dianji-sel-dots" role="group" aria-label="一键划线颜色">
        {DIANJI_NOTE_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`用${DIANJI_NOTE_COLOR_LABELS[c]}划线`}
            title={`${DIANJI_NOTE_COLOR_LABELS[c]}划线`}
            className={`xy-dianji-sel-dot xy-dianji-sel-dot--${c}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onQuickHighlight(selectionBar, c)}
          />
        ))}
      </div>
      <span className="xy-dianji-sel-sep" aria-hidden="true" />
      <button
        type="button"
        className="xy-dianji-sel-btn"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onOpenNoteEditor(selectionBar)}
      >
        <MessageSquarePlus className="size-3.5" /> 批注
      </button>
      <button
        type="button"
        className="xy-dianji-sel-btn"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onCopyCitation(selectionBar)}
      >
        <Copy className="size-3.5" /> 引用
      </button>
      {hasAskAi && (
        <button
          type="button"
          className="xy-dianji-sel-btn xy-dianji-sel-btn--accent"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onAskAi(selectionBar)}
        >
          <Sparkles className="size-3.5" /> 白话释读
        </button>
      )}
      <button
        type="button"
        className="xy-dianji-sel-btn"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onVerifyQuote(selectionBar)}
      >
        <FlaskConical className="size-3.5" /> 验证
      </button>
    </div>
  );
}

export interface DianjiFloatingScrollControlsProps {
  autoScrollOn: boolean;
  autoScrollSpeedIdx: number;
  showBackTop: boolean;
  backTopPctRef: RefObject<HTMLSpanElement | null>;
  initialPct: number;
  onStopAutoScroll: () => void;
  onCycleAutoScrollSpeed: () => void;
  onToggleAutoScroll: () => void;
  onScrollToTop: () => void;
}

export function DianjiFloatingScrollControls({
  autoScrollOn,
  autoScrollSpeedIdx,
  showBackTop,
  backTopPctRef,
  initialPct,
  onStopAutoScroll,
  onCycleAutoScrollSpeed,
  onToggleAutoScroll,
  onScrollToTop,
}: DianjiFloatingScrollControlsProps) {
  return (
    <div className="fixed right-5 bottom-6 z-[var(--xy-z-sticky)] flex flex-col items-end gap-2 max-md:right-3.5 max-md:bottom-[76px]">
      {autoScrollOn && (
        <div
          className="xy-dianji-autoscroll-pill"
          role="region"
          aria-label="自动滚读控制"
          data-testid="dianji-autoscroll-pill"
        >
          <button
            type="button"
            className="xy-dianji-auto-btn is-active"
            aria-label="暂停自动滚读"
            title="暂停自动滚读 (快捷键 A)"
            onClick={onStopAutoScroll}
          >
            <Pause className="size-3.5 shrink-0" />
          </button>
          <button
            type="button"
            className="xy-dianji-auto-speed xy-telemetry-num"
            aria-label="切换滚读速度"
            title="点击切换匀速滚读档位"
            onClick={onCycleAutoScrollSpeed}
          >
            {AUTO_SCROLL_SPEEDS[autoScrollSpeedIdx]?.label}
          </button>
          <button
            type="button"
            className="xy-dianji-auto-btn"
            aria-label="关闭自动滚读"
            onClick={onStopAutoScroll}
          >
            <X className="size-3.5 shrink-0" />
          </button>
        </div>
      )}

      {showBackTop && (
        <div className="flex items-center gap-1.5">
          {!autoScrollOn && (
            <button
              type="button"
              className="xy-dianji-back-top"
              aria-label="开启自动滚读"
              title="长卷匀速自动滚读 (快捷键 A)"
              onClick={onToggleAutoScroll}
            >
              <Play className="size-3" />
              <span>伴读</span>
            </button>
          )}
          <button
            type="button"
            className="xy-dianji-back-top"
            aria-label="回到卷首"
            onClick={onScrollToTop}
          >
            <span ref={backTopPctRef} className="xy-telemetry-num">
              {initialPct}%
            </span>
            <ArrowUp className="size-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export interface DianjiMobileReadingDockProps {
  isPagedMode: boolean;
  hidden?: boolean;
  hasAskAi?: boolean;
  prevDisabled: boolean;
  nextDisabled: boolean;
  onToggleToc: () => void;
  onPrev: () => void;
  onOpenTypography: () => void;
  onOpenExport: () => void;
  onAskChapter?: () => void;
  onNext: () => void;
}

export function DianjiMobileReadingDock({
  isPagedMode,
  hidden = false,
  hasAskAi = false,
  prevDisabled,
  nextDisabled,
  onToggleToc,
  onPrev,
  onOpenTypography,
  onOpenExport,
  onAskChapter,
  onNext,
}: DianjiMobileReadingDockProps) {
  return (
    <nav
      className={`xy-dianji-mobile-dock xy-ios-glass-pill fixed bottom-[calc(12px+var(--xy-safe-bottom,0px))] z-[var(--xy-z-navigation,30)]${hidden ? " is-hidden" : ""}`}
      aria-label="移动端阅读快捷栏"
      data-testid="dianji-mobile-reading-dock"
    >
      <button type="button" onClick={onToggleToc}>
        <PanelLeft className="size-4" />
        <span>目录</span>
      </button>
      <button type="button" disabled={prevDisabled} onClick={onPrev}>
        <ChevronLeft className="size-4" />
        <span>{isPagedMode ? "上页" : "上卷"}</span>
      </button>
      {hasAskAi && onAskChapter ? (
        <button type="button" className="whitespace-nowrap text-xy-accent" onClick={onAskChapter}>
          <Sparkles className="size-4" />
          <span>问本章</span>
        </button>
      ) : (
        <button type="button" onClick={onOpenExport}>
          <Download className="size-4" />
          <span>导出</span>
        </button>
      )}
      <button type="button" onClick={onOpenTypography}>
        <SlidersHorizontal className="size-4" />
        <span>排版</span>
      </button>
      <button type="button" disabled={nextDisabled} onClick={onNext}>
        <ChevronRight className="size-4" />
        <span>{isPagedMode ? "下页" : "下卷"}</span>
      </button>
    </nav>
  );
}
