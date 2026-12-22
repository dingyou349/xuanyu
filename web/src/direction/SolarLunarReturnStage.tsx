import React, { type ReactNode } from "react";
import { AstroWheel } from "../renderers/astro/AstroWheel";
import { AstroReturnComparisonWheel, type ReturnComparisonChart } from "./AstroReturnComparisonWheel";
import { ReturnMobilePositions } from "./ReturnMobilePositions";
import { predictiveComparisonOuter } from "./astroReturnOriginalData";
import { writeWheelArt } from "../renderers/astroSettings/wheelArtStore";
import { DISPLAY_ASPECTS, updateChartDisplay } from "../renderers/astroSettings/chartDisplayStore";
import { DirectionMobileQuickTimeBar, type DirectionMobileQuickTimeBarProps } from "./DirectionMobileQuickTimeBar";
import type {
  buildAstroWheelSettings,
  buildComparisonWheelSettings,
} from "./directionPanelHelpers";
import type { DirectionDisplaySettings, DirectionParamsLike } from "./directionTypes";
import type { ReturnKind, ReturnSide, ReturnView, ReturnWheelEnvelope } from "./solarLunarReturnModel";

export interface SolarLunarReturnStageProps {
  phone: boolean;
  feedback: ReactNode;
  type: ReturnKind;
  view: ReturnView;
  moment: ReturnSide | null;
  wheel: ReturnWheelEnvelope | null;
  secondWheel: ReturnWheelEnvelope | null;
  shownNatal: ReturnComparisonChart;
  returnInside: boolean;
  visibleParams: DirectionParamsLike;
  visibleZone?: string;
  visibleVariant?: string;
  square: boolean;
  display: DirectionDisplaySettings;
  chartSettings: ReturnType<typeof buildAstroWheelSettings>;
  compareSettings: ReturnType<typeof buildComparisonWheelSettings>;
  quickTime?: DirectionMobileQuickTimeBarProps;
}

export function SolarLunarReturnStage({
  phone,
  feedback,
  type,
  view,
  moment,
  wheel,
  secondWheel,
  shownNatal,
  returnInside,
  visibleParams,
  visibleZone,
  visibleVariant,
  square,
  display,
  chartSettings,
  compareSettings,
  quickTime,
}: SolarLunarReturnStageProps) {
  return (
    <div className="direction-return-result">
      {phone && <div className="return-workbench-feedback">{feedback}</div>}
      {moment && wheel && (
        <>
          {view === "singlechart" && (
            <div aria-label="真实返照星盘" className="direction-return-wheel">
              <AstroWheel
                chartData={wheel}
                settings={chartSettings}
                onToggleAspectLines={(enabled) => updateChartDisplay(DISPLAY_ASPECTS, enabled)}
                onCycleWheelStyle={writeWheelArt}
              />
            </div>
          )}
          {view === "nautalchart" && (
            <div aria-label="真实原命星盘" className="direction-return-wheel">
              <AstroWheel
                chartData={shownNatal}
                settings={chartSettings}
                onToggleAspectLines={(enabled) => updateChartDisplay(DISPLAY_ASPECTS, enabled)}
                onCycleWheelStyle={writeWheelArt}
              />
            </div>
          )}
          {view === "doublechart" && (
            <div className="direction-return-wheel direction-return-comparison">
              <AstroReturnComparisonWheel
                natal={shownNatal}
                returned={wheel as unknown as ReturnComparisonChart}
                returnedOuter={predictiveComparisonOuter(moment) as ReturnComparisonChart}
                returnInside={returnInside}
                chartInfo={{ params: visibleParams, date: moment.date, position: moment.pos }}
                fillDesktopCanvas
                {...compareSettings}
              />
            </div>
          )}
          {view === "secsinglechart" && secondWheel && (
            <div aria-label="第二次月返照真实星盘" className="direction-return-wheel">
              <AstroWheel
                chartData={secondWheel}
                settings={chartSettings}
                onToggleAspectLines={(enabled) => updateChartDisplay(DISPLAY_ASPECTS, enabled)}
                onCycleWheelStyle={writeWheelArt}
              />
            </div>
          )}
          {view === "secdoublechart" && secondWheel && moment.secLuneReturn && (
            <div className="direction-return-wheel direction-return-comparison">
              <AstroReturnComparisonWheel
                natal={shownNatal}
                returned={secondWheel as unknown as ReturnComparisonChart}
                returnedOuter={predictiveComparisonOuter(moment.secLuneReturn) as ReturnComparisonChart}
                returnInside={returnInside}
                chartInfo={{
                  params: visibleParams,
                  date: moment.secLuneReturn.date,
                  position: moment.secLuneReturn.pos,
                }}
                fillDesktopCanvas
                {...compareSettings}
              />
            </div>
          )}
          {phone && quickTime && <DirectionMobileQuickTimeBar {...quickTime} />}
          <p className="direction-return-moment xy-telemetry-num">
            <strong>精确返照：</strong>
            {moment.dirParams?.date || String(moment.date).split(/[ T]/)[0]}{" "}
            {moment.dirParams?.time || String(moment.date).split(/[ T]/)[1]}
            （返照地点时区 UTC{moment.dirParams?.zone || visibleZone}）
            {moment.pos && Number.isFinite(moment.pos.lat) && Number.isFinite(moment.pos.lon)
              ? ` · 地点 ${Number(moment.pos.lat).toFixed(4)}°, ${Number(moment.pos.lon).toFixed(4)}°`
              : ""}
            · 返照盘{" "}
            {Array.isArray(moment.dirChart?.chart?.objects) ? moment.dirChart!.chart!.objects!.length : 0}{" "}
            项星体
          </p>
          {visibleVariant === "hellenistic" && type === "solar" && (
            <p className="direction-return-method-note">
              希腊式按取精密太阳返照前后最近的本命月亮返照；该时刻的太阳不一定精确落在本命太阳黄经。
            </p>
          )}
          <ReturnMobilePositions
            view={view}
            natal={shownNatal}
            returned={wheel}
            second={secondWheel}
            returnedOuter={predictiveComparisonOuter(moment)}
            secondOuter={predictiveComparisonOuter(moment.secLuneReturn)}
            returnInside={returnInside}
            referenceSquare={square}
            showPlanets={square || chartSettings.showPlanets}
            showDegrees={square || chartSettings.showDegrees}
            showSu28Text={!square && chartSettings.showSu28Text}
            planets={display.planets}
            lots={display.lots}
          />
        </>
      )}
    </div>
  );
}
