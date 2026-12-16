import type { ReactNode } from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { ResultFeedback } from "@/components/ui/feedback";
import { InspectorSection } from "@/components/workbench/InspectorSection";
import { InspectorTabStrip } from "@/components/workbench/InspectorTabStrip";
import { AstroInfoDeck } from "../renderers/astro/AstroInfoDeck";
import { resetSpaceAppearanceColors, updateSpaceAppearance, type SpaceAppearance } from "../renderers/space/spaceAppearance";
import { SpaceDisplayControls } from "../renderers/space/SpaceDisplayControls";
import type { SpaceHoverBody } from "../renderers/space/SpaceBodyHint";
import type { SpaceGeometry } from "../renderers/space/spaceGeometry";
import type { SpaceCoordinate } from "../renderers/space/spaceProjectionModel";
import type { SpaceSkyModel } from "../renderers/space/spaceSkyModel";
import {
  SpaceAspectsTable,
  SpaceCoordsTable,
  SpaceLotsTable,
  SpacePlanetsGrid,
} from "./SpaceDetailTables";
import {
  SPACE_PANES,
  type SpaceActivePreset,
  type SpaceAspectRow,
  type SpaceDetailState,
  type SpaceLayerKey,
  type SpaceLayersState,
  type SpaceLotRow,
  type SpaceOrbitEntry,
  type SpacePane,
  type SpacePlanetRecord,
} from "./types";

interface SpaceDetailPaneProps {
  tabsId: string;
  activePane: SpacePane;
  onActivePaneChange: (pane: SpacePane) => void;
  result: Record<string, unknown>;
  params?: Record<string, unknown>;
  details?: SpaceDetailState;
  onRetryDetails?: () => void;
  heading: string;
  chartName?: string;
  center: string;
  sourceLabel: string;
  jdValue: number | null;
  nodesMeta: Record<string, unknown> | null;
  bodies: SpaceCoordinate[];
  orbits: SpaceOrbitEntry[];
  aspects: SpaceAspectRow[];
  planets: SpacePlanetRecord[];
  lots: SpaceLotRow[];
  skyCoordinates: Map<string, SpaceCoordinate> | null;
  displayPlanets: string[];
  displayLots: string[];
  phone: boolean;
  skyMode: boolean;
  sky: SpaceSkyModel | null;
  geometry: SpaceGeometry;
  webglReady: boolean | null;
  appearance: SpaceAppearance;
  setActivePreset: (preset: SpaceActivePreset) => void;
  layers: SpaceLayersState;
  toggleLayer: (key: SpaceLayerKey) => void;
  selectedBody: SpaceHoverBody | null;
  focusBodyById: (id: string) => void;
  immersive: boolean;
  extra?: ReactNode;
}

export function SpaceDetailPane({
  tabsId,
  activePane,
  onActivePaneChange,
  result,
  params,
  details,
  onRetryDetails,
  heading,
  chartName,
  center,
  sourceLabel,
  jdValue,
  nodesMeta,
  bodies,
  orbits,
  aspects,
  planets,
  lots,
  skyCoordinates,
  displayPlanets,
  displayLots,
  phone,
  skyMode,
  sky,
  geometry,
  webglReady,
  appearance,
  setActivePreset,
  layers,
  toggleLayer,
  selectedBody,
  focusBodyById,
  immersive,
  extra,
}: SpaceDetailPaneProps) {
  return (
    <div className="space-detail-tabs" data-workbench-inspector={phone ? undefined : "pane"} hidden={immersive}>
      {details && result.center !== "geo" && (
        <p role="note">球体与轨道使用所选中心；下方信息、相位、行星和希腊点来自同一时地的地心命盘。</p>
      )}
      <InspectorTabStrip
        className="space-inspector-tabs"
        aria-label="3D 星盘页签"
        value={activePane}
        onValueChange={onActivePaneChange}
        items={SPACE_PANES.map(({ key, label }) => ({
          value: key,
          label,
          id: `${tabsId}-pane-${key}-tab`,
          controlsId: `${tabsId}-pane-${key}-panel`,
        }))}
      />

      <section
        role="tabpanel"
        id={`${tabsId}-pane-${activePane}-panel`}
        aria-labelledby={`${tabsId}-pane-${activePane}-tab`}
        tabIndex={0}
        aria-label={`3D 星盘 · ${SPACE_PANES.find((pane) => pane.key === activePane)?.label ?? ""}页签`}
        data-space-pane={activePane}
        className="space-detail-pane"
      >
        {details && details.status !== "ready" && activePane !== "display" && (
          <ResultFeedback
            loading={details.status === "loading"}
            loadingText="正在读取同一时地的命盘明细…"
            error={details.status === "error" && `命盘明细未取到：${details.error}`}
            action={
              onRetryDetails && (
                <ShadcnButton type="button" variant="outline" size="sm" onClick={onRetryDetails}>
                  重试明细
                </ShadcnButton>
              )
            }
          />
        )}

        {activePane === "info" && details?.status === "ready" && (
          <div className="space-natal-info">
            <AstroInfoDeck
              chartData={{ result: details.result, params, name: chartName ?? heading }}
              settings={{ visibleStars: displayPlanets, visibleLots: displayLots }}
              persistNatalSnapshot={false}
              natalLayout
              hideTabBar
            />
          </div>
        )}

        {activePane === "info" && (!details || details.status === "ready") && (
          <InspectorSection title="空间数据">
            <dl className="m-0">
              <KeyValueRow as="div" label="坐标中心" value={center} />
              <KeyValueRow as="div" label="星历来源" value={sourceLabel || "暂未提供"} />
              <KeyValueRow as="div" label="计算历元" value={jdValue !== null ? `历元 ${jdValue.toFixed(6)}` : "暂未提供"} />
              {!details && (
                <>
                  <KeyValueRow
                    as="div"
                    label="时间与时区"
                    value={
                      params?.date && params.time && params.zone
                        ? `${String(params.date)} ${String(params.time)} ${String(params.zone)}`
                        : "未提供"
                    }
                  />
                  {params && (
                    <KeyValueRow
                      as="div"
                      label="地点"
                      value={String(
                        params.cityName ||
                          params.place ||
                          (params.latitude != null && params.longitude != null
                            ? `${params.latitude}, ${params.longitude}`
                            : "未提供"),
                      )}
                    />
                  )}
                </>
              )}
              <KeyValueRow as="div" label="天体数" value={`${bodies.length} 项`} />
              <KeyValueRow
                as="div"
                label="轨道"
                value={orbits.length ? `${orbits.length} 条星历采样轨道` : "暂无轨道数据"}
              />
              <KeyValueRow
                as="div"
                label="南北交点"
                value={
                  nodesMeta
                    ? nodesMeta.included
                      ? `${nodesMeta.nodeType === "true" ? "真交点" : nodesMeta.nodeType === "mean" ? "平交点" : String(nodesMeta.nodeType ?? "交点")}${nodesMeta.source ? ` · ${String(nodesMeta.source)}` : ""}${nodesMeta.distDefined === false ? " · 无地心距" : ""}`
                      : `未纳入（${String(nodesMeta.reason ?? "当前排盘未启用")}）`
                    : "暂未提供"
                }
              />
            </dl>
          </InspectorSection>
        )}

        {activePane === "aspects" && (!details || details.status === "ready") && (
          <SpaceAspectsTable aspects={aspects} details={details} phone={phone} />
        )}

        {activePane === "planets" && (!details || details.status === "ready") && (
          <SpacePlanetsGrid planets={planets} skyCoordinates={skyCoordinates} />
        )}

        {activePane === "greek" && (!details || details.status === "ready") && (
          <SpaceLotsTable lots={lots} details={details} phone={phone} />
        )}

        {activePane === "display" && (
          <div className="space-display-stack">
            {skyMode && (
              <SpaceDisplayControls
                value={appearance}
                onChange={(patch) => {
                  if ("longitude" in patch || "latitude" in patch) setActivePreset(null);
                  updateSpaceAppearance((previous) => ({ ...previous, ...patch }));
                }}
                showPresets={false}
                hideHudDuplicates
                onResetColors={resetSpaceAppearanceColors}
                available={{
                  webgl: Boolean(webglReady),
                  equator: Boolean(geometry.equator),
                  ascendant: Boolean(geometry.ascendant),
                  virtual28: Boolean(sky?.stars.virtual28.length),
                  su28: Boolean(sky?.stars.su28.length || sky?.stars.virtual28.length),
                  polar: Boolean(sky?.stars.polar.length || sky?.stars.dipper.length),
                  fixed: Boolean(sky?.stars.fixed.length),
                  dipperLine: Boolean(
                    sky?.stars.dipper.some((star) => star.id === "Mizar") &&
                      sky?.stars.dipper.some((star) => star.id === "Alkaid"),
                  ),
                }}
              />
            )}
            {!skyMode && (
              <>
                <InspectorSection title="天球圈层">
                  <div className="three-toolbar-row three-toolbar-wrap">
                    {(
                      [
                        { key: "ecliptic", label: "黄道圈" },
                        { key: "equator", label: "天赤道圈" },
                        { key: "horizon", label: "真地平圈" },
                        { key: "meridian", label: "子午圈" },
                        { key: "primeVertical", label: "卯酉圈" },
                      ] as ReadonlyArray<{ key: SpaceLayerKey; label: string }>
                    ).map((item) => (
                      <ShadcnButton
                        size="sm"
                        variant={layers[item.key] ? "default" : "outline"}
                        key={item.key}
                        type="button"
                        aria-label={`显示${item.label}`}
                        aria-pressed={layers[item.key]}
                        onClick={() => toggleLayer(item.key)}
                      >
                        {layers[item.key] ? "◉" : "○"} {item.label}
                      </ShadcnButton>
                    ))}
                  </div>
                </InspectorSection>
                <p role="note" className="space-control-note">
                  {webglReady
                    ? "圈层开关作用于上方三维天球；视角预设与自动漫游可在画布快捷控制栏一键切换。"
                    : "当前设备暂不支持三维视图，圈层状态仍会保留；你可切换至正交投影并通过下方滑块调节视角。"}
                </p>
                {!geometry.horizon && <p>缺少同一时地的地心盘或黄赤交角时，地平圈、子午圈和卯酉圈不会绘出。</p>}
              </>
            )}
          </div>
        )}
      </section>

      {SPACE_PANES.filter((pane) => pane.key !== activePane).map((pane) => (
        <section
          key={pane.key}
          id={`${tabsId}-pane-${pane.key}-panel`}
          role="tabpanel"
          aria-labelledby={`${tabsId}-pane-${pane.key}-tab`}
          hidden
          tabIndex={-1}
        />
      ))}

      {extra}

      <InspectorSection title="天体空间坐标" className="space-legacy-coords-section shrink-0">
        {phone && <p className="space-scroll-hint">左右滑动查看完整表格</p>}
        <SpaceCoordsTable bodies={bodies} selectedBody={selectedBody} focusBodyById={focusBodyById} />
      </InspectorSection>
    </div>
  );
}
