import { ArrowRight, RefreshCw, Sparkles, X } from "lucide-react";
import React, { useMemo, useState } from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import type { Chart } from "../../types";
import { AstroReturnComparisonWheel, type ReturnComparisonChart } from "../../direction/AstroReturnComparisonWheel";
import { predictiveComparisonOuter } from "../../direction/astroReturnOriginalData";
import { buildComparisonWheelSettings } from "../../direction/directionPanelHelpers";
import { PredictiveAspectTable } from "../../direction/PredictiveAspectTable";
import { useAstroChartDisplay } from "../../direction/useAstroChartDisplay";
import { natalChatObjFrom } from "../../ai/original/predictive/panelAdapters";
import { asRecord, asUnknownArray } from "../../direction/directionTypes";
import { dispatchOracleAsk } from "../../ai/oracleBridge";
import { TechniqueSkeleton } from "../../components/workbench/TechniqueSkeleton";
import { useAstroLiveTransit } from "./useAstroLiveTransit";

export interface AstroLiveTransitOverlayProps {
  chart: Chart;
  onExit: () => void;
  onOpenDirection?: (technique?: string) => void;
}

export function AstroLiveTransitOverlay({
  chart,
  onExit,
  onOpenDirection,
}: AstroLiveTransitOverlayProps) {
  const transit = useAstroLiveTransit(chart, true);
  const display = useAstroChartDisplay();
  const compareSettings = useMemo(() => buildComparisonWheelSettings(display), [display]);
  const [highlightedPair, setHighlightedPair] = useState<[string, string] | null>(null);

  const chartRec = asRecord(chart);
  const chartResult = asRecord(chartRec.result);
  const natalLabels = useMemo(
    () => ({
      ...natalChatObjFrom(chart),
      lots: asUnknownArray(chartResult.lots ?? chartRec.lots),
    }),
    [chart, chartResult.lots, chartRec.lots],
  );

  const outerWheel = useMemo(
    () => (transit.result ? (predictiveComparisonOuter(transit.result) as ReturnComparisonChart) : undefined),
    [transit.result],
  );

  return (
    <section className="astro-live-transit-stage" aria-label="此刻行运双盘叠加">
      <header className="astro-live-transit-bar">
        <div className="astro-live-transit-title">
          <span className="astro-live-transit-dot" aria-hidden="true" />
          <div className="astro-live-transit-copy">
            <strong>此刻行运 × 本命</strong>
            <small className="xy-telemetry-num">
              {transit.momentLabel ? `${transit.momentLabel} (UTC${transit.zone})` : "正在同步实时星历…"}
            </small>
          </div>
        </div>
        <div className="astro-live-transit-actions">
          <ShadcnButton
            type="button"
            size="icon-sm"
            variant="outline"
            aria-label="刷新此刻行运"
            disabled={transit.loading}
            onClick={transit.refreshNow}
          >
            <RefreshCw size={14} className={transit.loading ? "animate-spin" : undefined} aria-hidden="true" />
          </ShadcnButton>
          <ShadcnButton
            type="button"
            size="xs"
            variant="outline"
            aria-label="返回本命单盘"
            onClick={onExit}
          >
            <X size={13} aria-hidden="true" />
            <span>单盘</span>
          </ShadcnButton>
        </div>
      </header>

      {transit.error && (
        <p role="alert" className="astro-live-transit-error">
          {transit.error}
        </p>
      )}

      {transit.loading && !transit.wheel ? (
        <TechniqueSkeleton label="此刻行运双盘" action="计算" layout="wheel" scope="stage" />
      ) : null}

      {transit.result && transit.wheel && (
        <>
          <div className="astro-live-transit-wheel" aria-label="本命与此刻行运双盘">
            <AstroReturnComparisonWheel
              natal={chart as unknown as ReturnComparisonChart}
              returned={transit.wheel as unknown as ReturnComparisonChart}
              returnedOuter={outerWheel}
              returnInside={false}
              insideLabel="此刻行运"
              outsideLabel="本命"
              title="本命 × 此刻行运双盘"
              chartInfo={{
                params: transit.params,
                date: transit.result.date,
                position: transit.result.pos,
              }}
              highlightedPair={highlightedPair}
              {...compareSettings}
            />
          </div>

          <div className="astro-live-transit-cta-row">
            <ShadcnButton
              type="button"
              size="sm"
              variant="secondary"
              className="astro-live-transit-cta-btn"
              onClick={() =>
                dispatchOracleAsk({
                  label: `此刻行运 · ${transit.momentLabel}`,
                  prompt: `请结合我此刻（${transit.momentLabel}）的实时行运与本命盘叠加双盘，告诉我今天最值得关注的天象相位与生活建议。`,
                  technique: "direction",
                  anchor: "此刻行运",
                })
              }
            >
              <Sparkles size={14} aria-hidden="true" />
              <span>问 AI 此刻行运</span>
            </ShadcnButton>
            {onOpenDirection && (
              <ShadcnButton
                type="button"
                size="sm"
                variant="outline"
                className="astro-live-transit-cta-btn"
                onClick={() => onOpenDirection("givenyear")}
              >
                <span>进入流年深度推演</span>
                <ArrowRight size={14} aria-hidden="true" />
              </ShadcnButton>
            )}
          </div>

          <div className="astro-live-transit-aspects">
            <div className="astro-live-transit-aspects-head">
              <h4>今日精准行运相位</h4>
              <span>按入相紧密排序 · 点选可高亮双盘</span>
            </div>
            <PredictiveAspectTable
              result={transit.result}
              natal={natalLabels}
              label="此刻行运本命相位"
              moverTitle="行运星"
              maxCards={8}
              activePair={highlightedPair}
              onSelectPair={setHighlightedPair}
            />
          </div>
        </>
      )}
    </section>
  );
}
