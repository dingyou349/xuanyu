import React from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Slider } from "@/components/ui/slider";
import { FieldSelect } from "../components/shared/FieldSelect";
import type { OriginalPrimaryLayerKey } from "./astroPrimaryLayerVisibilityOriginal";
import type { OriginalPrimaryViewMode } from "./astroPrimarySphereGeometry";
import type { SphereVirtualToggles } from "./primarySpherePointLayer";

export interface PrimarySphereControlTogglesProps {
  viewMode: OriginalPrimaryViewMode;
  onViewModeChange: (mode: OriginalPrimaryViewMode) => void;
  focusMode: boolean;
  onFocusModeChange: (focus: boolean) => void;
  virtualToggles: SphereVirtualToggles;
  onAspectToggleChange: (enabled: boolean) => void;
  pickedBodies: Array<{ id: string; kind: string }>;
  onActivatePick: (id: string) => void;
  showStarfield: boolean;
  onShowStarfieldChange: (enabled: boolean) => void;
  frameLayers: Record<OriginalPrimaryLayerKey, boolean>;
  onChangeLayer: (key: OriginalPrimaryLayerKey, on: boolean) => void;
  showHouses: boolean;
  onShowHousesChange: (enabled: boolean) => void;
  showPosition: boolean;
  onShowPositionChange: (enabled: boolean) => void;
  showTrueMotion: boolean;
  onShowTrueMotionChange: (enabled: boolean) => void;
  autoReset: boolean;
  onAutoResetChange: (enabled: boolean) => void;
  scrubPercent: number;
  scrubDisabled: boolean;
  onScrubPercentChange: (percent: number) => void;
}

const PRIMARY_LAYER_TOGGLES = [
  ["ecliptic", "主限三维显示真实黄道及12星座刻度", "黄道"],
  ["grid", "主限三维显示赤道网格", "网格"],
  ["labels", "主限三维显示星座及宫位标签", "标注"],
] as const;

const CIRCLE_LAYER_TOGGLES = [
  ["equator", "主限三维显示赤道大圆", "赤道圈"],
  ["horizon", "主限三维显示地平圈", "地平圈"],
  ["meridian", "主限三维显示子午圈", "子午圈"],
  ["primeVertical", "主限三维显示卯酉圈", "卯酉圈"],
] as const;

export function PrimarySphereControlToggles({
  viewMode,
  onViewModeChange,
  focusMode,
  onFocusModeChange,
  virtualToggles,
  onAspectToggleChange,
  pickedBodies,
  onActivatePick,
  showStarfield,
  onShowStarfieldChange,
  frameLayers,
  onChangeLayer,
  showHouses,
  onShowHousesChange,
  showPosition,
  onShowPositionChange,
  showTrueMotion,
  onShowTrueMotionChange,
  autoReset,
  onAutoResetChange,
  scrubPercent,
  scrubDisabled,
  onScrubPercentChange,
}: PrimarySphereControlTogglesProps) {
  return (
    <>
      <div className="primary-sky-select primary-sky-view-select">
        <span>观察视角</span>
        <FieldSelect<OriginalPrimaryViewMode>
          ariaLabel="主限三维观察视角"
          value={viewMode}
          onChange={onViewModeChange}
          options={[
            { value: "globe", label: "天球仪外视" },
            { value: "observer", label: "观测者面南" },
            { value: "center", label: "球心环视" },
          ]}
        />
      </div>
      <label>
        <Checkbox
          aria-label="主限三维聚焦模式"
          checked={focusMode}
          onCheckedChange={onFocusModeChange}
        />
        {focusMode ? "聚焦" : "全显"}
      </label>
      <label>
        <Checkbox
          aria-label="主限三维相位点显隐"
          checked={virtualToggles.aspect}
          onCheckedChange={onAspectToggleChange}
        />
        相位点
      </label>
      <div className="primary-sky-select primary-sky-point-select">
        <span>星点</span>
        <FieldSelect
          ariaLabel="主限三维从真实星点选应期"
          value=""
          onChange={(value) => {
            if (value) onActivatePick(value);
          }}
          options={[
            { value: "", label: "选择已有真实星点…" },
            ...pickedBodies
              .filter((p) => !["aspect", "antiscia", "term"].includes(p.kind))
              .map((p) => ({ value: p.id, label: p.id })),
          ]}
        />
      </div>
      <label>
        <Checkbox
          aria-label="主限三维程序化星空"
          checked={showStarfield}
          onCheckedChange={onShowStarfieldChange}
        />
        星空
      </label>
      {PRIMARY_LAYER_TOGGLES.map(([k, aria, lbl]) => (
        <label key={k}>
          <Checkbox
            aria-label={aria}
            checked={frameLayers[k]}
            onCheckedChange={(checked) => onChangeLayer(k, checked)}
          />
          {lbl}
        </label>
      ))}
      <label>
        <Checkbox
          aria-label="主限三维显示本命定局宫首"
          checked={showHouses}
          onCheckedChange={onShowHousesChange}
        />
        宫位
      </label>
      {CIRCLE_LAYER_TOGGLES.map(([k, aria, lbl]) => (
        <label key={k}>
          <Checkbox
            aria-label={aria}
            checked={frameLayers[k]}
            onCheckedChange={(checked) => onChangeLayer(k, checked)}
          />
          {lbl}
        </label>
      ))}
      <label>
        <Checkbox checked={showPosition} onCheckedChange={onShowPositionChange} />
        位置圈
      </label>
      <label>
        <Checkbox
          aria-label="星体复合运动真位（本命冻结／自行漂移）"
          checked={showTrueMotion}
          onCheckedChange={onShowTrueMotionChange}
        />
        复合运动
      </label>
      <label>
        <Checkbox
          aria-label="播放后自动复位"
          checked={autoReset}
          onCheckedChange={onAutoResetChange}
        />
        播完回位
      </label>
      <div style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
        弧定位
        <Slider
          thumbLabel="所选真实主限事件弧进度"
          min={0}
          max={100}
          step={1}
          value={scrubPercent}
          disabled={scrubDisabled}
          style={{ width: "min(150px, 40vw)", minWidth: 60 }}
          onValueChange={onScrubPercentChange}
        />
        <output aria-label="主限弧定位百分比">{scrubPercent}%</output>
      </div>
    </>
  );
}
