import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { Chart } from "../../types";
import { canonicalSourceValue } from "../../ai/sourceIdentity";
import { calculateChartNative } from "../../platform/tauriBridge";
import { SPACE_CENTERS, isSpaceCenter, type SpaceCenter } from "../../platform/spaceCenters";
import { CheckboxField, TextInput, FieldSelect, SidebarSection } from "../../components/shared";
import { ResultFeedback } from "@/components/ui/feedback";
import { SpaceChart, type SpaceDetailState, type SpaceWorkbenchSlots } from "../../SpaceChart";
import { parseCoordinateDegrees, type TimePlaceValue } from "../../components/time/TimePlaceControls";
import { ASTRO_FULL_HOUSE_SYSTEMS, ASTRO_SIDEREAL_AYANAMSA_OPTIONS } from "../astroSettings/astroOriginalSettingsOptions";
import { ayanamsaParamOf, isSiderealZodiacal, validateSiderealAyanamsa } from "../astroSettings/astroCustomAyanamsa";
import { SpaceTimeControls } from "./SpaceTimeControls";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { DualPersonaStudioFrame } from "../../components/workbench/DualPersonaStudioFrame";
import { StudioPlainInsightDeck } from "../../components/workbench/StudioPlainInsightDeck";
import { StudioProTable, type StudioProColumn } from "../../components/workbench/StudioProTable";
import { InspectorSection } from "../../components/workbench/InspectorSection";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { RESPONSIVE_QUERIES } from "../../design/breakpoints";
import { ZODIAC_SIGNS } from "../astro/astroConstants";
import { formatSignDms } from "../shared/angleFormat";
import { buildSpacePlainModel } from "./spacePlainInsights";

type Draft = {
  place: TimePlaceValue;
  hsys: number;
  zodiacal: number;
  southchart: number;
  siderealAyanamsa: string;
  userAyanT0: string;
  userAyanDeg: string;
  center: SpaceCenter;
  includeMoon: boolean;
};

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

interface NatalChartCalculateResponse {
  result?: {
    chart?: {
      date?: { jd?: number };
    };
    [key: string]: unknown;
  };
}

function draftFrom(chart: Chart): Draft {
  const params = chart.params as unknown as Record<string, unknown>;
  const options = asRecord(params.options);
  return {
    place: {
      date: String(params.date || ""), time: String(params.time || ""), zone: String(params.zone || ""),
      latitude: parseCoordinateDegrees(params.latitude ?? params.lat, "latitude"),
      longitude: parseCoordinateDegrees(params.longitude ?? params.lon, "longitude"),
      cityName: String(params.cityName || params.place || ""),
    },
    hsys: Number(params.hsys ?? 1),
    zodiacal: isSiderealZodiacal(params.zodiacal) ? 1 : 0,
    southchart: params.southchart === true || Number(params.southchart) === 1 ? 1 : 0,
    siderealAyanamsa: String(ayanamsaParamOf(params) || "lahiri"),
    userAyanT0: String(params.userAyanT0 ?? options.userAyanT0 ?? ""),
    userAyanDeg: String(params.userAyanDeg ?? options.userAyanDeg ?? ""),
    center: isSpaceCenter(options.center) ? options.center : "geo",
    includeMoon: typeof options.includeMoon === "boolean" ? options.includeMoon : options.center !== "helio",
  };
}

export function SpaceChartWorkspace({ chart, onRecalculate, calculating = false }: {
  chart: Chart;
  onRecalculate?: (params: Record<string, unknown>) => void;
  calculating?: boolean;
}) {
  const space = (chart.result || {}) as Record<string, unknown>;
  const key = canonicalSourceValue({ params: chart.params, jd: space.jd, name: chart.name });
  const initial = useMemo(() => draftFrom(chart), [key]);
  const [draft, setDraft] = useState<Draft>(initial);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [details, setDetails] = useState<{ key: string; state: SpaceDetailState } | null>(null);

  useEffect(() => { setDraft(initial); setError(""); }, [key]);

  useEffect(() => {
    let current = true;
    setDetails({ key, state: { status: "loading" } });
    const params = chart.params as unknown as Record<string, unknown>;
    const latitude = parseCoordinateDegrees(params.latitude ?? params.lat, "latitude");
    const longitude = parseCoordinateDegrees(params.longitude ?? params.lon, "longitude");
    if (latitude === undefined || longitude === undefined || !Number.isFinite(space.jd)) {
      setDetails({ key, state: { status: "error", error: "三维结果缺少有效的时间或地点。" } });
      return () => { current = false; };
    }
    // The full natal chart is geocentric even if the 3D scene is heliocentric.
    const natalParams = { ...params, latitude, longitude, lat: latitude, lon: longitude };
    calculateChartNative<NatalChartCalculateResponse>({ kind: "astrology", name: chart.name, params: natalParams, fullAstrology: true })
      .then(value => {
        if (!current) return;
        const natal = value?.result;
        const jd = natal?.chart?.date?.jd;
        if (!natal || typeof jd !== "number" || !Number.isFinite(jd) || Math.abs(jd - (space.jd as number)) > 1e-6)
          throw Error("命盘与三维结果的计算时刻不一致，无法合并明细。");
        setDetails({ key, state: { status: "ready", result: natal } });
      })
      .catch(cause => {
        if (current) setDetails({ key, state: { status: "error", error: cause instanceof Error ? cause.message : String(cause) } });
      });
    return () => { current = false; };
  }, [key, retry]);

  const state: SpaceDetailState = details?.key === key ? details.state : { status: "loading" };
  const submit = (next: Draft) => {
    setDraft(next);
    if (!onRecalculate) return;
    const latitude = parseCoordinateDegrees(next.place.latitude, "latitude");
    const longitude = parseCoordinateDegrees(next.place.longitude, "longitude");
    if (!next.place.date || !next.place.time || !next.place.zone || latitude === undefined || longitude === undefined) {
      setError("请先选择完整的时间、时区和地点。"); return;
    }
    try { validateSiderealAyanamsa(next.zodiacal, next.siderealAyanamsa, next.userAyanT0, next.userAyanDeg); }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); return; }
    setError("");
    const original = chart.params as unknown as Record<string, unknown>;
    onRecalculate({
      ...original, ...next.place, technique: "chart3d", latitude, longitude, lat: latitude, lon: longitude,
      hsys: next.hsys, zodiacal: next.zodiacal, southchart: next.southchart, siderealAyanamsa: next.siderealAyanamsa,
      ...(next.siderealAyanamsa === "user" ? { userAyanT0: Number(next.userAyanT0), userAyanDeg: Number(next.userAyanDeg) } : {}),
      options: { ...asRecord(original.options), center: next.center, includeMoon: next.includeMoon },
    });
  };
  const changed = canonicalSourceValue(draft) !== canonicalSourceValue(initial);
  const southern = (parseCoordinateDegrees(draft.place.latitude, "latitude") ?? 0) < 0;
  const controls = onRecalculate ? <div className="space-workspace-controls grid min-w-0 gap-2" aria-label="三维星盘设置">
    <SpaceTimeControls value={draft.place} onChange={place => submit({ ...draft, place })} onApply={place => submit({ ...draft, place })}>
    <SidebarSection title="盘面参数" storageKey="astro3d.params">
    <div className="xy-workbench-settings-grid">
      <FieldSelect label="黄道" ariaLabel="三维星盘黄道" value={draft.zodiacal}
        onChange={zodiacal => submit({ ...draft, zodiacal })}
        options={[{ value: 0, label: "回归黄道" }, { value: 1, label: "恒星黄道" }]} />
      {draft.zodiacal === 1 && <FieldSelect label="岁差制" ariaLabel="三维星盘岁差制" value={draft.siderealAyanamsa}
        onChange={siderealAyanamsa => submit({ ...draft, siderealAyanamsa })}
        options={[...ASTRO_SIDEREAL_AYANAMSA_OPTIONS]} />}
      {draft.zodiacal === 1 && draft.siderealAyanamsa === "user" && <>
        <label className="grid min-w-0 gap-1">参考历元（儒略日）<TextInput aria-label="三维星盘自定义岁差历元" type="number" value={draft.userAyanT0}
          onChange={event => submit({ ...draft, userAyanT0: event.target.value })} /></label>
        <label className="grid min-w-0 gap-1">基准岁差角<TextInput aria-label="三维星盘自定义岁差角" type="number" value={draft.userAyanDeg}
          onChange={event => submit({ ...draft, userAyanDeg: event.target.value })} /></label>
      </>}
      <FieldSelect label="宫制" ariaLabel="三维星盘宫制" value={draft.hsys} onChange={hsys => submit({ ...draft, hsys })}
        options={[...ASTRO_FULL_HOUSE_SYSTEMS]} />
      <FieldSelect label="南天星座" ariaLabel="三维星盘南天星座" value={draft.southchart} disabled={!southern}
        title={!southern ? "仅南纬盘生效" : undefined} onChange={southchart => submit({ ...draft, southchart })}
        options={[{ value: 0, label: "天文星座" }, { value: 1, label: "涵义星座" }]} />
      <FieldSelect label="中心" ariaLabel="三维星盘中心" value={draft.center}
        onChange={center => submit({ ...draft, center, includeMoon: center !== "helio" })}
        options={[...SPACE_CENTERS]} />
      <CheckboxField className="xy-workbench-choice self-end" ariaLabel="三维星盘包含月亮" label="包含月亮" checked={draft.includeMoon}
        disabled={draft.center === "moon"} onChange={includeMoon => submit({ ...draft, includeMoon })} />
    </div>
    </SidebarSection>
    </SpaceTimeControls>
    <ResultFeedback status={(changed || calculating) && (calculating ? "正在计算，当前显示上一盘。" : "设置已更改，当前显示上一盘。")} error={error} />
  </div> : null;

  return (
    <SpaceChart
      result={space}
      params={chart.params as unknown as Record<string, unknown>}
      chartName={chart.name}
      details={state}
      controls={controls}
      onRetryDetails={() => setRetry(value => value + 1)}
      renderWorkbench={(slots) => (
        <SpaceDualPersonaView slots={slots} controls={controls} />
      )}
    />
  );
}

interface SpaceBodyRow {
  id: string;
  label: string;
  zodiacText: string;
  lon: number;
  lat: number;
  dist: number;
}

function formatZodiacText(lon: number): string {
  if (!Number.isFinite(lon)) return "—";
  return formatSignDms(lon, { shortSign: true, separator: "" });
}

const SPACE_BODY_COLUMNS: StudioProColumn<SpaceBodyRow>[] = [
  {
    key: "label",
    header: "星体",
    rowHeader: true,
    nowrap: true,
    sortable: true,
    sortValue: (row) => row.label,
    searchValue: (row) => `${row.label} ${row.id} ${row.zodiacText}`,
    render: (row) => <span className="font-medium whitespace-nowrap text-xy-text">{row.label}</span>,
  },
  {
    key: "zodiacText",
    header: "黄经落座",
    numeric: true,
    nowrap: true,
    sortable: true,
    sortValue: (row) => row.lon,
    render: (row) => row.zodiacText,
  },
  {
    key: "lat",
    header: "黄纬",
    numeric: true,
    nowrap: true,
    sortable: true,
    sortValue: (row) => row.lat,
    render: (row) => `${row.lat >= 0 ? "+" : ""}${row.lat.toFixed(1)}°`,
  },
  {
    key: "dist",
    header: "距离AU",
    numeric: true,
    nowrap: true,
    sortable: true,
    sortValue: (row) => row.dist,
    render: (row) => row.dist.toFixed(2),
  },
];

function SpaceDualPersonaView({
  slots,
  controls,
}: {
  slots: SpaceWorkbenchSlots;
  controls: ReactNode;
}) {
  const phone = useCompactViewport(RESPONSIVE_QUERIES.workbenchPhone);
  const bodyRows = useMemo<SpaceBodyRow[]>(
    () =>
      slots.bodies.map((b) => ({
        id: b.id,
        label: slots.bodyName(b.id),
        zodiacText: formatZodiacText(b.lon),
        lon: b.lon,
        lat: b.lat,
        dist: b.dist,
      })),
    [slots.bodies, slots.bodyName],
  );

  const plainBundle = useMemo(
    () =>
      buildSpacePlainModel(slots, {
        onPreset: (mode) => slots.setCameraPreset(mode),
        onFocusBody: (id) => slots.focusBodyById(id),
      }),
    [slots],
  );

  const settingsPane = controls && !slots.immersive ? (
    <aside className="space-chart-settings" data-workbench-settings="pane">
      {controls}
    </aside>
  ) : null;

  return (
    <DualPersonaStudioFrame
      studio="space"
      title="3D 星盘"
      testId="space-dual-studio"
      guideSummary={plainBundle.model.guideLine}
      commandCenter={
        <span className="text-xs text-xy-text-secondary">{plainBundle.model.headline}</span>
      }
      getSummaryText={() => plainBundle.summaryText}
      aiPrompt={plainBundle.model.aiPrompts[0]?.prompt}
      plainDeck={({ setViewMode }) =>
        !slots.immersive ? (
          <StudioPlainInsightDeck
            model={plainBundle.model}
            tone="western"
            onFocusItem={plainBundle.onFocusItem}
            onSwitchToPro={() => setViewMode("pro")}
            testId="space-plain-deck"
          />
        ) : null
      }
    >
      {({ viewMode }) => (
        <ResponsiveWorkbench
          title="三维星图"
          className={`space-chart${slots.immersive ? " is-immersive" : ""}`}
          overlayClassName="space-mobile-overlay"
          preserveStage
          settings={phone ? controls : settingsPane}
          showSettings={Boolean(controls)}
          showMobileActions={!slots.immersive}
          desktopColumns={slots.immersive ? undefined : controls ? "standard" : "chart-side"}
          desktopFill
          workspaceLayout="space-chart"
          workspaceLabel="3D 星盘工作台"
          stage={slots.stage}
          detailsLabel="资料"
          details={slots.renderInspector(
            viewMode === "pro" && !slots.immersive && bodyRows.length > 0 ? (
              <InspectorSection title="3D 天体坐标速查（点击聚焦）" className="shrink-0">
                <StudioProTable
                  title="3D 天体坐标速查联动表"
                  rows={bodyRows}
                  columns={SPACE_BODY_COLUMNS}
                  getRowKey={(row) => row.id}
                  getHighlightKey={(row) => row.id}
                  selectedKey={slots.selectedBody?.id ?? null}
                  onSelectRow={(row) => slots.focusBodyById(row.id)}
                  searchable
                  searchPlaceholder="检索星体或星座…"
                  densityToggle
                  stickyHeader
                />
              </InspectorSection>
            ) : null,
          )}
        />
      )}
    </DualPersonaStudioFrame>
  );
}
