import React from "react";
import { Columns2, Minus, Pause, Play, Plus, ScrollText } from "lucide-react";
import { Button } from "../components/ui/button";
import { NativeSelect } from "../components/ui/native-select";
import { SegmentedControl } from "../components/ui/segmented-control";
import {
  DIANJI_TYPOGRAPHY_PRESETS,
  type DianjiFontWeight,
  type DianjiPagedColumns,
  type DianjiReadingFlow,
  type DianjiScriptDisplay,
  type DianjiTypographyPreset,
  type DianjiUiState,
  type DianjiWritingMode,
} from "./dianjiState";
import { DIANJI_CITE_FORMAT_OPTIONS, type CiteFormatKey } from "./dianjiText";
import {
  DIANJI_FONT_STACK,
  FONT_OPTIONS,
  isPresetActive,
  PAPER_TINT_OPTIONS,
  SLIDER_SPECS,
  sliderPercent,
  TOGGLE_PILLS,
  WEIGHT_OPTIONS,
  type SliderDraft,
} from "./dianjiTypographySpec";

export function DianjiTypographyFontTab({
  state,
  onPatchState,
  onLivePreviewCssVar,
  onApplyPreset,
}: {
  state: DianjiUiState;
  onPatchState: (patch: Partial<DianjiUiState>) => void;
  onLivePreviewCssVar: (prop: string, value: string) => void;
  onApplyPreset: (preset: DianjiTypographyPreset) => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="xy-dianji-aa-group">
        <div className="xy-dianji-aa-label-row">
          <span>快捷书房方案</span>
        </div>
        <div className="xy-dianji-preset-grid" role="group" aria-label="快捷阅读预设">
          {DIANJI_TYPOGRAPHY_PRESETS.map((preset) => {
            const active = isPresetActive(state, preset);
            return (
              <button
                key={preset.id}
                type="button"
                className={`xy-dianji-preset-btn${active ? " is-active" : ""}`}
                onClick={() => onApplyPreset(preset)}
              >
                <span
                  className="xy-dianji-preset-badge"
                  data-paper-tint={preset.paperTint}
                  style={{ fontFamily: DIANJI_FONT_STACK[preset.fontFamily] }}
                  aria-hidden="true"
                >
                  {preset.specimen}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="xy-dianji-preset-name block truncate">{preset.label}</span>
                  <span className="xy-dianji-preset-desc block truncate">{preset.desc}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="xy-dianji-aa-group">
        <div className="xy-dianji-aa-label-row">
          <span>正文字体</span>
          <span className="text-[10.5px] font-normal text-xy-text-muted">离线字库</span>
        </div>
        <div className="xy-dianji-font-grid" role="group" aria-label="阅读字体">
          {FONT_OPTIONS.map((font) => {
            const active = state.fontFamily === font.value;
            return (
              <button
                key={font.value}
                type="button"
                aria-pressed={active}
                className={`xy-dianji-font-card${active ? " is-active" : ""}`}
                onClick={() => {
                  onLivePreviewCssVar("--xy-dj-font", DIANJI_FONT_STACK[font.value]);
                  onPatchState({ fontFamily: font.value });
                }}
              >
                <span
                  className="xy-dianji-font-sample"
                  style={{
                    fontFamily: DIANJI_FONT_STACK[font.value],
                    fontWeight: state.fontWeight,
                  }}
                >
                  {font.sample}
                </span>
                <span className="xy-dianji-font-name">{font.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="xy-dianji-aa-group">
        <div className="xy-dianji-aa-label-row">
          <span>墨色字重</span>
          <span className="xy-telemetry-num text-[10.5px] font-normal text-xy-text-muted">
            Weight {state.fontWeight}
          </span>
        </div>
        <SegmentedControl<string>
          ariaLabel="墨色字重"
          fullWidth
          value={String(state.fontWeight)}
          onValueChange={(v) => {
            onLivePreviewCssVar("--xy-dj-weight", v);
            onPatchState({ fontWeight: Number(v) as DianjiFontWeight });
          }}
          options={WEIGHT_OPTIONS.map((w) => ({ value: w.value, label: w.label }))}
        />
      </div>

      <div className="xy-dianji-aa-group">
        <div className="xy-dianji-aa-label-row">
          <span>书页纸色</span>
          <span className="text-[10.5px] font-normal text-xy-text-muted">仅覆写书页纸面</span>
        </div>
        <div className="xy-dianji-tint-grid" role="group" aria-label="书页纸色">
          {PAPER_TINT_OPTIONS.map((tint) => {
            const active = state.paperTint === tint.value;
            return (
              <button
                key={tint.value}
                type="button"
                aria-pressed={active}
                title={tint.desc}
                className={`xy-dianji-tint-btn${active ? " is-active" : ""}`}
                onClick={() => onPatchState({ paperTint: tint.value })}
              >
                <span className="xy-dianji-tint-swatch" data-paper-tint={tint.value} aria-hidden="true" />
                <span className="xy-dianji-tint-label">{tint.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="xy-dianji-aa-group">
        <div className="xy-dianji-aa-label-row">
          <span>简繁字形</span>
          <span className="text-[10.5px] font-normal text-xy-text-muted">不改动原始底本</span>
        </div>
        <SegmentedControl<DianjiScriptDisplay>
          ariaLabel="简繁显示"
          fullWidth
          value={state.scriptDisplay}
          onValueChange={(scriptDisplay) => onPatchState({ scriptDisplay })}
          options={[
            { value: "hans", label: "简体" },
            { value: "hant", label: "繁体" },
            { value: "original", label: "原字" },
          ]}
        />
      </div>
    </div>
  );
}

export function DianjiTypographyLayoutTab({
  state,
  draft,
  autoScrollActive,
  onPatchState,
  onLiveSlider,
  onFlushCommit,
  onToggleAutoScroll,
}: {
  state: DianjiUiState;
  draft: SliderDraft;
  autoScrollActive: boolean;
  onPatchState: (patch: Partial<DianjiUiState>) => void;
  onLiveSlider: <K extends keyof SliderDraft>(
    key: K,
    value: number,
    cssProp: string,
    formatCss: (n: number) => string,
    immediateCommit?: boolean,
  ) => void;
  onFlushCommit: () => void;
  onToggleAutoScroll?: () => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="xy-dianji-aa-group">
        <div className="xy-dianji-aa-label-row">
          <span>阅读模式与排式</span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SegmentedControl<DianjiReadingFlow>
            ariaLabel="阅读翻页模式"
            value={state.readingFlow}
            onValueChange={(readingFlow) => {
              if (readingFlow === "paged" && state.writingMode === "vertical") {
                onPatchState({ readingFlow, writingMode: "horizontal" });
              } else {
                onPatchState({ readingFlow });
              }
            }}
            options={[
              {
                value: "scroll",
                label: (
                  <span className="inline-flex items-center gap-1">
                    <ScrollText className="size-3" /> 连续滚动
                  </span>
                ),
              },
              {
                value: "paged",
                label: (
                  <span className="inline-flex items-center gap-1">
                    <Columns2 className="size-3" /> 仿真翻页
                  </span>
                ),
              },
            ]}
          />

          {state.readingFlow === "paged" ? (
            <SegmentedControl<string>
              ariaLabel="翻页栏数"
              value={String(state.pagedColumns)}
              onValueChange={(v) =>
                onPatchState({ pagedColumns: (v === "1" ? 1 : 2) as DianjiPagedColumns })
              }
              options={[
                { value: "1", label: "单页" },
                { value: "2", label: "双栏" },
              ]}
            />
          ) : (
            <SegmentedControl<DianjiWritingMode>
              ariaLabel="横竖排切换"
              value={state.writingMode}
              onValueChange={(writingMode) =>
                onPatchState(
                  writingMode === "vertical"
                    ? { writingMode, readingFlow: "scroll" }
                    : { writingMode },
                )
              }
              options={[
                { value: "horizontal", label: "横排" },
                { value: "vertical", label: "竖排" },
              ]}
            />
          )}
        </div>
      </div>

      <div className="xy-dianji-aa-sliders">
        {SLIDER_SPECS.map((spec) => {
          const value = draft[spec.key];
          const stepVal = (delta: number) => {
            const raw = Math.min(spec.max, Math.max(spec.min, value + delta));
            return spec.round ? spec.round(raw) : raw;
          };
          return (
            <div key={spec.key} className="xy-dianji-slider-row">
              <span className="xy-dianji-slider-label">{spec.label}</span>
              <button
                type="button"
                className="xy-dianji-step-btn"
                aria-label={spec.decLabel}
                disabled={value <= spec.min}
                onClick={() => onLiveSlider(spec.key, stepVal(-spec.clickStep), spec.cssProp, spec.formatCss, true)}
              >
                {spec.useTextSteppers ? "A-" : <Minus className="size-3" />}
              </button>
              <input
                type="range"
                className="xy-dianji-range"
                aria-label={spec.rangeLabel}
                aria-valuetext={spec.formatAriaValue(value)}
                min={spec.min}
                max={spec.max}
                step={spec.step}
                value={value}
                style={{ "--slider-progress": sliderPercent(value, spec.min, spec.max) } as React.CSSProperties}
                onChange={(e) => onLiveSlider(spec.key, Number(e.target.value), spec.cssProp, spec.formatCss)}
                onPointerUp={onFlushCommit}
                onKeyUp={onFlushCommit}
                onBlur={onFlushCommit}
              />
              <button
                type="button"
                className="xy-dianji-step-btn"
                aria-label={spec.incLabel}
                disabled={value >= spec.max}
                onClick={() => onLiveSlider(spec.key, stepVal(spec.clickStep), spec.cssProp, spec.formatCss, true)}
              >
                {spec.useTextSteppers ? "A+" : <Plus className="size-3" />}
              </button>
              <span className="xy-telemetry-num xy-dianji-slider-val">{spec.formatValue(value)}</span>
            </div>
          );
        })}
      </div>

      <div className="xy-dianji-aa-group">
        <div className="xy-dianji-aa-label-row">
          <span>排印细节</span>
          <span className="text-[10.5px] font-normal text-xy-text-muted">标点避头尾已默认启用</span>
        </div>
        <div className="xy-dianji-toggle-pills">
          {TOGGLE_PILLS.map((pill) => {
            const active = pill.defaultOn ? state[pill.key] !== false : Boolean(state[pill.key]);
            return (
              <button key={pill.key} type="button" className="xy-dianji-aa-toggle" aria-pressed={active} onClick={() => onPatchState({ [pill.key]: !active })}>
                {pill.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2.5 border-t border-xy-border pt-2.5">
        {onToggleAutoScroll && state.readingFlow === "scroll" && state.writingMode === "horizontal" && (
          <div className="xy-dianji-aa-group">
            <span className="text-[11.5px] font-semibold text-xy-text-muted">长卷伴读 (A)</span>
            <Button
              size="xs"
              variant="outline"
              className={
                autoScrollActive
                  ? "h-8 border-xy-accent/45 bg-xy-accent-soft text-xy-accent"
                  : "h-8"
              }
              onClick={onToggleAutoScroll}
            >
              {autoScrollActive ? <Pause className="size-3" /> : <Play className="size-3" />}
              {autoScrollActive ? "暂停滚读" : "自动滚读"}
            </Button>
          </div>
        )}

        <div className="xy-dianji-aa-group">
          <label htmlFor="xy-dj-cite-format">引文复制格式</label>
          <NativeSelect
            id="xy-dj-cite-format"
            size="sm"
            aria-label="引文格式"
            value={state.citeFormat}
            onChange={(e) => onPatchState({ citeFormat: e.target.value as CiteFormatKey })}
          >
            {DIANJI_CITE_FORMAT_OPTIONS.map((o) => (
              <option key={o.key} value={o.key}>
                {o.label}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>
    </div>
  );
}
