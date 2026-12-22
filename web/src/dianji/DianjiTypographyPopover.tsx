import React, { useCallback, useEffect, useRef, useState } from "react";
import { RotateCcw, SlidersHorizontal } from "lucide-react";
import { BottomSheet } from "../components/ui/adaptive-dialog";
import { Button } from "../components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "../components/ui/popover";
import { SegmentedControl } from "../components/ui/segmented-control";
import { RESPONSIVE_QUERIES } from "../design/breakpoints";
import { useMediaQuery } from "../hooks/useMediaQuery";
import {
  DEFAULT_DIANJI_TYPOGRAPHY,
  type DianjiTypographyPreset,
  type DianjiUiState,
} from "./dianjiState";
import {
  applyPreviewPatch,
  DIANJI_FONT_STACK,
  FONT_OPTIONS,
  isDefaultTypography,
  type SliderDraft,
} from "./dianjiTypographySpec";
import { DianjiTypographyFontTab, DianjiTypographyLayoutTab } from "./DianjiTypographyPanels";

export { DIANJI_FONT_STACK };

type StudioTab = "font" | "layout";

export interface DianjiTypographyPopoverProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  state: DianjiUiState;
  onPatchState: (patch: Partial<DianjiUiState>) => void;
  onLivePreviewCssVar: (prop: string, value: string) => void;
  onToast: (msg: string) => void;
  autoScrollActive?: boolean;
  onToggleAutoScroll?: () => void;
  triggerClassName?: string;
}

export const DianjiTypographyPopover = React.memo(function DianjiTypographyPopover({
  open,
  onOpenChange,
  state,
  onPatchState,
  onLivePreviewCssVar,
  onToast,
  autoScrollActive = false,
  onToggleAutoScroll,
  triggerClassName,
}: DianjiTypographyPopoverProps) {
  const isPhone = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone, false, { widthFallback: true });
  const [studioTab, setStudioTab] = useState<StudioTab>("font");
  const [draft, setDraft] = useState<SliderDraft>({
    fontSize: state.fontSize,
    lineHeight: state.lineHeight,
    letterSpacing: state.letterSpacing,
    paragraphGap: state.paragraphGap,
    columnWidth: state.columnWidth,
  });

  const pendingPatchRef = useRef<Partial<DianjiUiState>>({});
  const commitTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setDraft({
      fontSize: state.fontSize,
      lineHeight: state.lineHeight,
      letterSpacing: state.letterSpacing,
      paragraphGap: state.paragraphGap,
      columnWidth: state.columnWidth,
    });
  }, [state.columnWidth, state.fontSize, state.letterSpacing, state.lineHeight, state.paragraphGap]);

  const flushCommit = useCallback(() => {
    if (commitTimerRef.current !== null) {
      window.clearTimeout(commitTimerRef.current);
      commitTimerRef.current = null;
    }
    const patch = pendingPatchRef.current;
    if (Object.keys(patch).length > 0) {
      pendingPatchRef.current = {};
      onPatchState(patch);
    }
  }, [onPatchState]);

  useEffect(() => {
    return () => {
      if (commitTimerRef.current !== null) {
        window.clearTimeout(commitTimerRef.current);
      }
    };
  }, []);

  const handleLiveSlider = useCallback(
    <K extends keyof SliderDraft>(
      key: K,
      value: number,
      cssProp: string,
      formatCss: (n: number) => string,
      immediateCommit = false,
    ) => {
      setDraft((prev) => (prev[key] === value ? prev : { ...prev, [key]: value }));
      onLivePreviewCssVar(cssProp, formatCss(value));
      pendingPatchRef.current = { ...pendingPatchRef.current, [key]: value };
      if (immediateCommit) {
        flushCommit();
        return;
      }
      if (commitTimerRef.current !== null) {
        window.clearTimeout(commitTimerRef.current);
      }
      commitTimerRef.current = window.setTimeout(flushCommit, 180);
    },
    [flushCommit, onLivePreviewCssVar],
  );

  const handleApplyPreset = useCallback(
    (preset: DianjiTypographyPreset) => {
      if (commitTimerRef.current !== null) {
        window.clearTimeout(commitTimerRef.current);
        commitTimerRef.current = null;
      }
      pendingPatchRef.current = {};
      applyPreviewPatch(preset.patch, onLivePreviewCssVar);
      onPatchState(preset.patch);
      onToast(`已切换至「${preset.label}」排版`);
    },
    [onLivePreviewCssVar, onPatchState, onToast],
  );

  const handleResetDefaults = useCallback(() => {
    if (commitTimerRef.current !== null) {
      window.clearTimeout(commitTimerRef.current);
      commitTimerRef.current = null;
    }
    pendingPatchRef.current = {};
    applyPreviewPatch(DEFAULT_DIANJI_TYPOGRAPHY, onLivePreviewCssVar);
    onPatchState({ ...DEFAULT_DIANJI_TYPOGRAPHY, showParaNo: true, showPages: true, zhupi: false, meipi: true, entities: true });
    onToast("已恢复默认书房排版与纸色");
  }, [onLivePreviewCssVar, onPatchState, onToast]);

  const atDefault = isDefaultTypography(state);
  const specimenSize = Math.min(20, Math.max(13, draft.fontSize - 1));

  const panelBody = (
    <>
      <div className="flex shrink-0 items-center justify-between gap-2 pb-1">
        <div className="flex items-baseline gap-2">
          {!isPhone && (
            <span className="font-serif text-[14px] font-semibold tracking-[0.04em] text-xy-text">
              书房排版工坊
            </span>
          )}
          <span className="text-[11px] text-xy-text-muted">实时生效</span>
        </div>
        <Button
          size="xs"
          variant="ghost"
          disabled={atDefault}
          aria-label="恢复默认排版"
          onClick={handleResetDefaults}
          className="h-6 px-2 text-[11px] text-xy-text-muted hover:text-xy-accent disabled:opacity-40"
        >
          <RotateCcw className="size-3" /> 恢复默认
        </Button>
      </div>

      <div
        className={`xy-dianji-specimen-card shrink-0${state.firstLineIndent ? " is-indent" : ""}`}
        data-paper-tint={state.paperTint}
        aria-label="当前排版样文预览"
        data-testid="dianji-specimen-preview"
        style={{
          fontFamily: DIANJI_FONT_STACK[state.fontFamily],
          fontWeight: state.fontWeight,
          fontSize: `${specimenSize}px`,
          lineHeight: Math.min(2.15, Math.max(1.45, draft.lineHeight * 0.92)),
          letterSpacing: `${draft.letterSpacing}em`,
        }}
      >
        <div className="xy-dianji-specimen-meta">
          <span>{FONT_OPTIONS.find((f) => f.value === state.fontFamily)?.label}</span>
          <span className="xy-telemetry-num">
            {draft.fontSize}px · W{state.fontWeight} · 行{draft.lineHeight.toFixed(1)}
          </span>
        </div>
        <p className="xy-dianji-specimen-text">
          天地之初，有太易、太初、太始、太素。气与形质合而未离，故曰浑沦。
        </p>
      </div>

      <div className="shrink-0">
        <SegmentedControl<StudioTab>
          ariaLabel="排版工坊分区"
          fullWidth
          value={studioTab}
          onValueChange={setStudioTab}
          options={[
            { value: "font", label: "字体 · 纸色" },
            { value: "layout", label: "版面 · 细节" },
          ]}
        />
      </div>

      {studioTab === "font" ? (
        <DianjiTypographyFontTab
          state={state}
          onPatchState={onPatchState}
          onLivePreviewCssVar={onLivePreviewCssVar}
          onApplyPreset={handleApplyPreset}
        />
      ) : (
        <DianjiTypographyLayoutTab
          state={state}
          draft={draft}
          autoScrollActive={autoScrollActive}
          onPatchState={onPatchState}
          onLiveSlider={handleLiveSlider}
          onFlushCommit={flushCommit}
          onToggleAutoScroll={onToggleAutoScroll}
        />
      )}
    </>
  );

  if (isPhone) {
    return (
      <BottomSheet open={open} title="书房排版工坊" onClose={() => onOpenChange(false)}>
        <div
          className="xy-dianji-aa-popover xy-dianji-studio-popover flex max-h-[70dvh] flex-col gap-3 overflow-y-auto px-4 pb-5"
          data-testid="dianji-aa-panel"
        >
          {panelBody}
        </div>
      </BottomSheet>
    );
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger
        render={
          <Button variant="outline" size="xs" className={[open ? "border-xy-accent/35 bg-xy-accent-soft text-xy-accent" : "", triggerClassName].filter(Boolean).join(" ") || undefined} aria-label="书房排版工坊" />
        }
      >
        <SlidersHorizontal className="size-3.5" /> Aa
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={8}
        className="xy-dianji-aa-popover xy-dianji-studio-popover w-[396px] max-w-[94vw] p-3.5"
        data-testid="dianji-aa-panel" aria-label="书房排版工坊"
      >
        {panelBody}
      </PopoverContent>
    </Popover>
  );
});
