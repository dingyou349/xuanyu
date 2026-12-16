import { useEffect, useMemo, useState, type ReactNode } from "react";
import { isTauri, invokeRustBackend, invokeUniversalBackendRpc } from "../../platform/tauriBridge";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { AstroReturnComparisonWheel, type ReturnComparisonChart } from "../../direction/AstroReturnComparisonWheel";
import { useAstroChartDisplay } from "../../direction/useAstroChartDisplay";
import { DISPLAY_ASPECTS, DISPLAY_OUTER_ASPECTS, showChartDegrees } from "../astroSettings/chartDisplayStore";
import type { ThemeId } from "../../theme";
import { asNullableRecord } from "../astro/astroTypes";
import { RelativeCompareInfo } from "./RelativeCompareInfo";
import { RelativeComparePlainDeck } from "./RelativeComparePlainDeck";
import { extractComparePlainHighlights } from "./relativePlainCopy";
import { partnerToOriginalParams, relativeComparisonOptions } from "../../platform/relative/relativeMobile";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import {
  DualTabs,
  InfoGrid,
  NO_PARTNERS_TEXT,
  PanelShell,
  fmtDeg,
  resolveRelativePartners,
  resolveRelativeResult,
  sanitizeText,
  type RelativePanelProps,
  type RelativePartnerBirth,
  type RelativeStudioProps,
} from "./relativePanelCommon";
import {
  AntisciaSection,
  AspectSection,
  MidpointSection,
  buildCompareSnapshotText,
  comparePayloadOf,
  unwrapPredictiveEnvelope,
  type CompareAspectRow,
  type CompareContact,
  type CompareMidpointRow,
  type RelativeCompareExport,
  type RelativeCompareRaw,
  type RelativeCompareResult,
} from "./RelativeCompareSections";

export type {
  CompareAspectRow,
  CompareContact,
  CompareMidpointRow,
  RelativeCompareExport,
  RelativeCompareRaw,
  RelativeCompareResult,
};

export function RelativeComparePanel({
  chart,
  partners,
  result,
  planetDisplay,
  referenceLayout = false,
  displayNames,
  onExportChange,
  mobileSettings,
  renderStudio,
  viewMode = "plain",
  onSwitchPro,
  onAskPrompt,
  onOpenMobileDetails,
}: RelativePanelProps & RelativeStudioProps & {
  planetDisplay?: string[] | null;
  referenceLayout?: boolean;
  theme?: ThemeId;
  displayNames?: [string, string];
  onExportChange?: (value: RelativeCompareExport | null) => void;
  mobileSettings?: ReactNode;
}) {
  const display = useAstroChartDisplay();
  const pair = useMemo(() => resolveRelativePartners({ chart, partners }), [chart, partners]);
  const given = resolveRelativeResult({ chart, result });
  const [fetched, setFetched] = useState<{ key: string; value: RelativeCompareResult } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [side, setSide] = useState<"A" | "B">("A");
  const [infoTabs, setInfoTabs] = useState<Record<"A" | "B", "aspect" | "antiscia" | "midpoint">>({ A: "aspect", B: "aspect" });
  const [selectedPair, setSelectedPair] = useState<[string, string] | null>(null);
  const [hoveredPair, setHoveredPair] = useState<[string, string] | null>(null);
  const activePair = hoveredPair ?? selectedPair;

  const direct = comparePayloadOf(result ?? (!pair ? given : null));
  const fetchKey = JSON.stringify({ pair, advanced: relativeComparisonOptions(chart?.params) });
  const data = direct || (fetched?.key === fetchKey ? fetched.value : null);
  const nameA = sanitizeText(displayNames?.[0] ?? (pair?.a.name || chart?.params?.name || "星盘A"));
  const nameB = sanitizeText(displayNames?.[1] ?? (pair?.b.name || chart?.params?.secondName || "星盘B"));

  useEffect(() => {
    setSelectedPair(null);
    setHoveredPair(null);
  }, [side, fetchKey]);

  useEffect(() => {
    if (direct) return undefined;
    setFetched(null);
    setError("");
    if (!pair) return undefined;
    let gone = false;
    setLoading(true);
    const { pair: requestedPair, advanced } = JSON.parse(fetchKey) as {
      pair: { a: RelativePartnerBirth; b: RelativePartnerBirth };
      advanced: Record<string, unknown>;
    };
    const request = {
      method: "relative_compare",
      params: { ...advanced, inner: partnerToOriginalParams(requestedPair.a), outer: partnerToOriginalParams(requestedPair.b) },
    };
    const call = isTauri()
      ? invokeRustBackend<RelativeCompareResult>("astro_predictive_native", request)
      : invokeUniversalBackendRpc<RelativeCompareResult>("astro_predictive_native", request);
    Promise.resolve(call)
      .then((res) => {
        const payload = comparePayloadOf(unwrapPredictiveEnvelope(res));
        if (!payload) throw new Error("比较盘相位数据暂未返回");
        if (!gone) setFetched({ key: fetchKey, value: payload });
      })
      .catch((e) => { if (!gone) setError(e instanceof Error ? e.message : String(e)); })
      .finally(() => { if (!gone) setLoading(false); });
    return () => { gone = true; };
  }, [direct, fetchKey]);

  const snapshotText = useMemo(
    () => (data && pair ? buildCompareSnapshotText(data, pair, nameA, nameB, referenceLayout) : ""),
    [data, pair, nameA, nameB, referenceLayout],
  );

  useEffect(() => {
    if (!snapshotText) return undefined;
    return registerAiSnapshot("relative.compare", () => ({
      id: "relative.compare", title: referenceLayout ? "比较盘" : "影响盘（比较工具）", text: snapshotText,
    }));
  }, [snapshotText, referenceLayout]);

  useEffect(() => {
    if (!onExportChange) return undefined;
    onExportChange(snapshotText ? { key: fetchKey, nameA, nameB, text: snapshotText } : null);
    return () => onExportChange(null);
  }, [onExportChange, snapshotText, fetchKey, nameA, nameB]);

  if (!pair && !data && !referenceLayout) {
    return <PanelShell title="影响盘（比较工具）"><p role="status">{NO_PARTNERS_TEXT}</p></PanelShell>;
  }

  const raw = data ? (data.raw && data.raw.inToOutAsp ? data.raw : (data as RelativeCompareRaw)) : null;
  const isA = side === "A";
  const labels: [string, string] = isA ? [`A：${nameA}`, `B：${nameB}`] : [`B：${nameB}`, `A：${nameA}`];
  const birthLine = (b: RelativePartnerBirth | undefined) => (b
    ? `${sanitizeText(b.date)} ${sanitizeText(b.time)} ${sanitizeText(b.zone)} ${fmtDeg(b.longitude, 6)}° ${fmtDeg(b.latitude, 6)}°`
    : "暂无数据");

  if (referenceLayout) {
    const chartForWheel = (value: unknown): ReturnComparisonChart => {
      const v = asNullableRecord(value);
      return v && asNullableRecord(v.chart)
        ? (v as unknown as ReturnComparisonChart)
        : ({ chart: v ?? {} } as unknown as ReturnComparisonChart);
    };
    const innerChart = chartForWheel(isA ? raw?.outer : raw?.inner);
    const outerChart = chartForWheel(isA ? raw?.inner : raw?.outer);
    const innerName = isA ? nameB : nameA;
    const outerName = isA ? nameA : nameB;
    const innerBirth = isA ? pair?.b : pair?.a;
    const rows = isA ? raw?.inToOutAsp : raw?.outToInAsp;
    const status = <>
      {loading ? <p role="status" className="relative-studio-status">正在计算比较盘…</p> : null}
      {error ? <p role="alert" className="relative-studio-alert">比较盘计算失败：{error}</p> : null}
      {!raw && !loading && !error ? <p role="status" className="relative-studio-status">{NO_PARTNERS_TEXT}</p> : null}
    </>;
    const wheel = raw ? <div className={renderStudio ? "relative-compare-wheel relative-studio-wheel-frame" : "relative-compare-wheel"}>
      <AstroReturnComparisonWheel
        natal={innerChart}
        returned={outerChart}
        returnInside={false}
        outsideLabel={innerName}
        insideLabel={outerName}
        title="比较盘"
        showDerivedPoints
        includeLots
        referenceGlyphs
        referenceLayout
        fillDesktopCanvas
        highlightedPair={renderStudio ? activePair : null}
        chartFlags={display.flags}
        visibleObjects={[...display.planets, ...display.lots]}
        showPointDegrees={showChartDegrees(display.flags)}
        showNatalAspects
        showAspectLines={display.flags.includes(DISPLAY_ASPECTS)}
        includeOuterAspects={display.flags.includes(DISPLAY_OUTER_ASPECTS)}
        chartInfo={innerBirth ? { params: { ...chart?.params, ...innerBirth, name: `内圈：${innerName}` }, date: "" } : undefined}
      />
    </div> : null;
    const proInfo = raw ? <RelativeCompareInfo
      name={outerName}
      innerName={innerName}
      directChart={isA ? raw.inner : raw.outer}
      natalChart={isA ? raw.outer : raw.inner}
      aspects={rows}
      antiscia={isA ? raw.inToOutAnti : raw.outToInAnti}
      contraAntiscia={isA ? raw.inToOutCAnti : raw.outToInCAnti}
      midpoints={isA ? raw.inToOutMidpoint : raw.outToInMidpoint}
      visibleSubjects={display.planets}
      active={infoTabs[side]}
      onChange={(next) => setInfoTabs((previous) => ({ ...previous, [side]: next }))}
    /> : null;

    if (renderStudio) {
      const plainSummary = extractComparePlainHighlights(rows, outerName, innerName);
      const topContacts = plainSummary.all.slice(0, 2);
      const studioDirection = (
        <div className="relative-direction-bar">
          <DualTabs
            labels={[`${nameA} 影响 ${nameB}（内B外A）`, `${nameB} 影响 ${nameA}（内A外B）`]}
            active={side}
            onChange={setSide}
            reference
          />
        </div>
      );
      const studioDeck = !raw ? null : viewMode === "pro" ? (
        <div className="relative-pro-compare-deck">{proInfo}</div>
      ) : (
        <RelativeComparePlainDeck
          outerName={outerName}
          innerName={innerName}
          side={side}
          rows={rows}
          selectedPair={selectedPair}
          onSelectPair={setSelectedPair}
          onHoverPair={setHoveredPair}
          onToggleSide={() => setSide((prev) => (prev === "A" ? "B" : "A"))}
          onSwitchPro={() => onSwitchPro?.()}
          onAskPrompt={(prompt) => onAskPrompt?.(prompt)}
        />
      );
      const mobileSummary = raw ? (
        <div className="relative-mobile-summary-card" aria-label="比较盘关键速览">
          <div className="relative-mobile-summary-head">
            <span className="relative-mobile-summary-title">{outerName} 影响 {innerName}</span>
            <span className="relative-mobile-summary-stats xy-telemetry-num">
              顺畅 <strong className="relative-tone-good">{plainSummary.harmonic.length}</strong> · 磨合{" "}
              <strong className="relative-tone-tension">{plainSummary.tension.length}</strong>
            </span>
          </div>
          {topContacts.length > 0 ? (
            <div className="relative-mobile-summary-lines">
              {topContacts.map((item) => (
                <div key={item.id} className="relative-mobile-summary-line">
                  <span>{item.outerLabel} {item.aspectText} {item.innerLabel}</span>
                  <span className="xy-telemetry-num">误差 {item.delta.toFixed(2)}°</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="relative-mobile-summary-muted">当前方向无 1° 内严格相位，可切换反向或查看映点与中点。</p>
          )}
          {onOpenMobileDetails && (
            <button type="button" className="relative-mobile-summary-link" onClick={onOpenMobileDetails}>
              展开完整解读与明细 →
            </button>
          )}
        </div>
      ) : null;
      const top3 = plainSummary.all.slice(0, 3).map((i) => `${i.outerLabel}${i.aspectText}${i.innerLabel}`).join("、");
      const aiPrompt = `请解读「${outerName}（外盘）」对「${innerName}（内盘）」的比较盘互动：重点分析核心吸引力、情感默契与磨合点${top3 ? `（最紧密相位：${top3}）` : ""}。`;
      return <>{renderStudio({
        directionBar: studioDirection,
        stage: <section aria-label="比较盘" className="relative-studio-wheel-section">{status}{wheel}</section>,
        deck: studioDeck,
        mobileSummary,
        hasResult: Boolean(raw),
        aiPrompt,
      })}</>;
    }

    const direction = <DualTabs labels={[nameA, nameB]} active={side} onChange={setSide} reference />;
    return <PanelShell title="比较盘" hideHeader>
      <ResponsiveWorkbench
        title="比较盘"
        className="relative-compare-workbench"
        overlayClassName="relative-compare-mobile-overlay"
        mobilePresentation="map-sheet"
        peekSummary={raw ? `${innerName} × ${outerName} · 比较盘` : `${nameA} × ${nameB} · 待选星盘`}
        showSettings={Boolean(mobileSettings)}
        showDetails={Boolean(raw)}
        settings={mobileSettings}
        stage={<>{direction}{status}{wheel}</>}
        details={proInfo}
        desktopContent={<>{direction}{status}{raw && <div className="relative-compare-layout"><div className="relative-compare-grid">{wheel}{proInfo}</div></div>}</>}
      />
    </PanelShell>;
  }

  return (
    <PanelShell
      title="影响盘（比较工具）"
      subtitle="每方向一张双轮盘，展示相位、映点与中点"
    >
      <DualTabs labels={[nameA, nameB]} active={side} onChange={setSide} />
      <InfoGrid
        rows={[
          ["方向", isA ? `${nameA} → ${nameB}（影响源 → 承受盘）` : `${nameB} → ${nameA}（影响源 → 承受盘）`],
          ["星盘A", birthLine(pair?.a)],
          ["星盘B", birthLine(pair?.b)],
          ["关系量化分", data && typeof data.score === "number" ? `${data.score} / 100` : "暂无数据"],
          ["相位对", raw ? `${(raw.inToOutAsp || []).reduce((n, r) => n + r.objects.length, 0)} / ${(raw.outToInAsp || []).reduce((n, r) => n + r.objects.length, 0)}（A→B / B→A）` : "暂无数据"],
        ]}
      />
      {!pair ? <p role="status">当前未关联双方完整档案，以下仅展示已有合盘结果。</p> : null}
      {loading ? <p role="status">正在计算双人合盘…</p> : null}
      {error ? <p role="alert">{error}</p> : null}
      {!data && !loading && !error ? <p role="status">暂无数据：等待排盘计算。</p> : null}
      {raw ? (
        <div>
          <AspectSection title={`相位 · ${labels[0]} 落 ${labels[1]}`} rows={isA ? raw.inToOutAsp : raw.outToInAsp} planetDisplay={planetDisplay} />
          <AntisciaSection title="映点" contacts={isA ? raw.inToOutAnti : raw.outToInAnti} labels={labels} contra={false} />
          <AntisciaSection title="反映点" contacts={isA ? raw.inToOutCAnti : raw.outToInCAnti} labels={labels} contra />
          <MidpointSection title={`中点 · ${labels[1]} 的各中点被 ${labels[0]} 占据（0/90/180，误差 <1°）`} map={isA ? raw.inToOutMidpoint : raw.outToInMidpoint} />
        </div>
      ) : null}
      {data ? (
        <p role="status" style={{ fontSize: 12, color: "var(--xy-text-secondary)" }}>
          星位与相位均基于两张独立本命盘精准计算。
        </p>
      ) : null}
    </PanelShell>
  );
}
