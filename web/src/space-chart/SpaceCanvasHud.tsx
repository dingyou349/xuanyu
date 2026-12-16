import { Button as ShadcnButton } from "@/components/ui/button";
import { Minus, Moon, Pause, Play, Plus, RotateCcw, Sun, Tag } from "lucide-react";
import { requestQuickAsk } from "../ai/quickAskBridge";
import { PlanetIcon } from "../components/shared/PlanetIcon";
import { updateSpaceAppearance, type SpaceAppearance } from "../renderers/space/spaceAppearance";
import { SpaceBodyHint, type SpaceHoverBody } from "../renderers/space/SpaceBodyHint";
import type { SpaceGeometry } from "../renderers/space/spaceGeometry";
import type { SpaceSkyModel } from "../renderers/space/spaceSkyModel";
import { bodyName, zodiacTextOf } from "./spaceDataModel";
import {
  BADGE_DENSITY_LABEL,
  NEXT_BADGE_DENSITY,
  type ProjectedBodyBadge,
  type SpaceActivePreset,
  type SpaceAspectRow,
  type SpacePresetMode,
} from "./types";

interface SpaceCanvasHudProps {
  skyMode: boolean;
  webglReady: boolean | null;
  activePreset: SpaceActivePreset;
  geometry: SpaceGeometry;
  sky: SpaceSkyModel | null;
  appearance: SpaceAppearance;
  onPreset: (mode: SpacePresetMode) => void;
  onToggleAutoRotate: () => void;
  onZoom: (factor: number) => void;
}

export function SpaceCanvasHud({
  skyMode,
  webglReady,
  activePreset,
  geometry,
  sky,
  appearance,
  onPreset,
  onToggleAutoRotate,
  onZoom,
}: SpaceCanvasHudProps) {
  const { autoRotate, hide28 } = appearance;
  return (
    <div className="space-canvas-hud-wrap">
      <div
        className="space-canvas-hud"
        role="toolbar"
        aria-label={skyMode ? "3D 天球快捷控制" : "3D观测控制"}
        data-canvas-glass={webglReady ? "dense" : "solid"}
      >
        {skyMode && (
          <ShadcnButton
            size="sm"
            variant={activePreset === "vernal" ? "secondary" : "ghost"}
            type="button"
            aria-label="画布视角：春分点"
            aria-pressed={activePreset === "vernal"}
            disabled={!webglReady}
            onClick={() => onPreset("vernal")}
          >
            春分
          </ShadcnButton>
        )}
        <ShadcnButton
          size="sm"
          variant={activePreset === "north" ? "secondary" : "ghost"}
          type="button"
          aria-label="画布视角：北天极"
          aria-pressed={activePreset === "north"}
          disabled={!webglReady || !geometry.equator}
          onClick={() => onPreset("north")}
        >
          北极
        </ShadcnButton>
        <ShadcnButton
          size="sm"
          variant={activePreset === "top" ? "secondary" : "ghost"}
          type="button"
          aria-label="画布视角：黄道极"
          aria-pressed={activePreset === "top"}
          disabled={!webglReady}
          onClick={() => onPreset("top")}
        >
          黄道极
        </ShadcnButton>
        <ShadcnButton
          size="sm"
          variant={activePreset === "asc" ? "secondary" : "ghost"}
          type="button"
          aria-label="画布视角：出生地地平"
          aria-pressed={activePreset === "asc"}
          disabled={!webglReady || !geometry.ascendant}
          onClick={() => onPreset("asc")}
        >
          地平
        </ShadcnButton>
        <ShadcnButton
          size="icon-sm"
          variant={activePreset === "reset" ? "secondary" : "ghost"}
          type="button"
          aria-label="画布视角：复位"
          title="复位视角 (R)"
          disabled={!webglReady}
          onClick={() => onPreset("reset")}
        >
          <RotateCcw aria-hidden="true" />
        </ShadcnButton>
        <ShadcnButton
          size="icon-sm"
          variant={autoRotate ? "secondary" : "ghost"}
          type="button"
          aria-label="画布星空漫游"
          aria-pressed={autoRotate}
          title={autoRotate ? "停止漫游" : "星空漫游"}
          onClick={onToggleAutoRotate}
        >
          {autoRotate ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
        </ShadcnButton>
        <ShadcnButton
          size="icon-sm"
          variant="ghost"
          type="button"
          aria-label="缩小 3D 视角"
          title="拉远"
          disabled={!webglReady}
          onClick={() => onZoom(1.22)}
        >
          <Minus aria-hidden="true" />
        </ShadcnButton>
        <ShadcnButton
          size="icon-sm"
          variant="ghost"
          type="button"
          aria-label="放大 3D 视角"
          title="拉近"
          disabled={!webglReady}
          onClick={() => onZoom(0.82)}
        >
          <Plus aria-hidden="true" />
        </ShadcnButton>
        {skyMode && (
          <>
            <span className="space-hud-divider" aria-hidden="true" />
            {sky?.stars.su28.length || sky?.stars.virtual28.length ? (
              <ShadcnButton
                size="sm"
                variant={!hide28 ? "secondary" : "ghost"}
                type="button"
                aria-label="画布开关：二十八宿距星"
                aria-pressed={!hide28}
                disabled={!webglReady}
                onClick={() => updateSpaceAppearance((previous) => ({ ...previous, hide28: !previous.hide28 }))}
              >
                28宿
              </ShadcnButton>
            ) : null}
            <ShadcnButton
              size="sm"
              variant={appearance.badgeDensity !== "none" ? "secondary" : "ghost"}
              type="button"
              aria-label="切换天体标牌密度"
              title={`标牌：${BADGE_DENSITY_LABEL[appearance.badgeDensity]}（点击切换）`}
              disabled={!webglReady}
              onClick={() =>
                updateSpaceAppearance((previous) => ({
                  ...previous,
                  badgeDensity: NEXT_BADGE_DENSITY[previous.badgeDensity],
                }))
              }
            >
              <Tag size={12} aria-hidden="true" />
              <span>{BADGE_DENSITY_LABEL[appearance.badgeDensity]}</span>
            </ShadcnButton>
            <ShadcnButton
              size="sm"
              variant={appearance.canvasTone === "dark" ? "secondary" : "ghost"}
              type="button"
              aria-label="切换天球深空夜幕背景"
              aria-pressed={appearance.canvasTone === "dark"}
              title={
                appearance.canvasTone === "dark"
                  ? "当前：深空夜幕（点击切回随主题浑天仪）"
                  : "当前：随主题浑天仪（点击切为深空夜幕）"
              }
              disabled={!webglReady}
              onClick={() =>
                updateSpaceAppearance((previous) => ({
                  ...previous,
                  canvasTone: previous.canvasTone === "dark" ? "theme" : "dark",
                }))
              }
            >
              {appearance.canvasTone === "dark" ? <Moon size={12} aria-hidden="true" /> : <Sun size={12} aria-hidden="true" />}
              <span>{appearance.canvasTone === "dark" ? "深空" : "随主题"}</span>
            </ShadcnButton>
          </>
        )}
      </div>
    </div>
  );
}

interface SpaceProjectedLabelsProps {
  projectedBadges: ProjectedBodyBadge[];
  selectedBody: SpaceHoverBody | null;
  onHoverBody: (body: SpaceHoverBody | null | ((prev: SpaceHoverBody | null) => SpaceHoverBody | null)) => void;
  onSelectAndFocus: (body: SpaceHoverBody) => void;
}

export function SpaceProjectedLabels({
  projectedBadges,
  selectedBody,
  onHoverBody,
  onSelectAndFocus,
}: SpaceProjectedLabelsProps) {
  if (!projectedBadges.length) return null;
  return (
    <div className="xy-obs-label-layer" aria-label="天体防重叠标牌">
      <svg className="xy-obs-leader-svg" aria-hidden="true">
        {projectedBadges
          .filter((badge) => badge.displaced)
          .map((badge) => {
            const isSel = selectedBody?.id === badge.body.id;
            return (
              <line
                key={badge.id}
                className="xy-obs-leader-line"
                data-selected={isSel ? "true" : undefined}
                x1={badge.anchorX}
                y1={badge.anchorY}
                x2={badge.labelX}
                y2={badge.labelY}
              />
            );
          })}
      </svg>
      {projectedBadges.map((badge) => {
        const isSel = selectedBody?.id === badge.body.id;
        return (
          <ShadcnButton
            key={badge.id}
            type="button"
            variant="ghost"
            size="sm"
            className="xy-obs-body-label h-auto"
            style={{ left: `${badge.labelX}px`, top: `${badge.labelY}px` }}
            data-selected={isSel ? "true" : undefined}
            data-displaced={badge.displaced ? "true" : undefined}
            aria-label={`选择天体 ${badge.name}`}
            aria-pressed={isSel}
            onPointerEnter={() => onHoverBody(badge.body)}
            onPointerLeave={() => onHoverBody((prev) => (prev?.id === badge.body.id ? null : prev))}
            onClick={() => onSelectAndFocus(badge.body)}
          >
            {badge.symbol && (
              <PlanetIcon planet={badge.body.id} size={13} fallback={<span aria-hidden="true">{badge.symbol}</span>} />
            )}
            <span>{badge.name}</span>
          </ShadcnButton>
        );
      })}
    </div>
  );
}

interface SpaceActiveBodyHintProps {
  hoveredBody: SpaceHoverBody | null;
  selectedBody: SpaceHoverBody | null;
  detailObjects: Record<string, unknown>[];
  skyMode: boolean;
  sky: SpaceSkyModel | null;
  aspects: SpaceAspectRow[];
  webglReady: boolean | null;
  onFocusSelected: () => void;
  onClearSelected: () => void;
}

export function SpaceActiveBodyHint({
  hoveredBody,
  selectedBody,
  detailObjects,
  skyMode,
  sky,
  aspects,
  webglReady,
  onFocusSelected,
  onClearSelected,
}: SpaceActiveBodyHintProps) {
  const shown = hoveredBody ?? selectedBody;
  if (!shown) return null;
  const isLocked = Boolean(selectedBody && (!hoveredBody || hoveredBody.id === selectedBody.id));
  const detailMatch = shown.id ? detailObjects.find((obj) => obj.id === shown.id) : undefined;
  const enrichedBody: SpaceHoverBody =
    detailMatch && typeof detailMatch.house === "string" && !shown.house
      ? { ...shown, house: detailMatch.house }
      : shown;
  const shownAspectCount =
    skyMode && sky
      ? sky.aspects.filter((item) => item.a === shown.id || item.b === shown.id).length
      : aspects.length
        ? aspects.filter((item) => item.aId === shown.id || item.bId === shown.id).length
        : undefined;
  const quickAskPrompt = () => {
    const label = shown.name || (shown.id ? bodyName(shown.id) : "此星体");
    const lonText =
      typeof shown.lon === "number" && Number.isFinite(shown.lon) ? `（${zodiacTextOf(shown.lon)}）` : "";
    const houseText = enrichedBody.house ? `，落${enrichedBody.house}` : "";
    const aspText =
      typeof shownAspectCount === "number" && shownAspectCount > 0 ? `，共有 ${shownAspectCount} 条关联相位` : "";
    requestQuickAsk({
      origin: "workbench",
      prompt: `请结合当前三维天球解读${label}${lonText}${houseText}${aspText}的天象含义与重点提示。`,
    });
  };
  return (
    <SpaceBodyHint
      body={enrichedBody}
      bodyName={bodyName}
      selected={isLocked}
      aspectCount={shownAspectCount}
      onFocus={isLocked && webglReady ? onFocusSelected : undefined}
      onQuickAsk={isLocked ? quickAskPrompt : undefined}
      onClear={isLocked ? onClearSelected : undefined}
    />
  );
}
