import React, { type RefObject } from "react";
import { BaZiFineBoard } from "../BaZiFineBoard";
import { BaZiAncientBoard } from "../BaZiAncientBoard";
import { baziAgeValue, type FlowSelection } from "../BaZiLuckFlowPanel";
import { BaZiAppInfoPanel } from "../BaZiAppInfoPanel";
import { BaZiLegacyBoard, BaZiLegacyInfoPanel } from "../BaZiLegacyOriginal";
import { BaZiPlainDeck } from "../BaZiPlainDeck";
import { baziGenderLabel } from "../baziOriginalContext";
import { resolveBaziJiedelta } from "../baziJiedelta";
import { computeWuxingStrength } from "../baziWuxing";
import { computeGejuYongShen, type YongShenSchool } from "../baziGejuYongShen";
import { extractElementsFromTokens } from "../baziBeginnerInsights";
import type { BaZiChartStyle } from "../baziSchoolStyleOriginal";
import type { BaZiOpt } from "../settings/baziSettingsConstants";
import {
  getBranchCell,
  getStemCell,
  type BaZiChartParams,
  type BaZiLuckListItem,
  type BaZiParamsInput,
  type BaZiPillarLike,
  type BaZiResultData,
  type BaZiResultInput,
  type BaZiYearFlowItem,
} from "../baziTypes";
import { SCHOOL_TABLE_LABEL } from "./BaZiStudioChrome";

export function deriveBaZiElementHints(
  baziData: BaZiResultData,
  school?: string,
): { xiElements: string[]; jiElements: string[] } {
  const four = baziData.fourColumns;
  if (!four) return { xiElements: [], jiElements: [] };
  const wx = baziData.wuxingStat ?? computeWuxingStrength(four);
  const gy = baziData.gejuYongShen || computeGejuYongShen(four, wx);
  const schools: YongShenSchool[] = Array.isArray(gy?.schools) ? gy.schools : [];
  const targetLabel = SCHOOL_TABLE_LABEL[school || "zonghe"];
  const picked =
    schools.find((s) => targetLabel && s.school === targetLabel) ||
    schools.find((s) => s.school === "扶抑派") ||
    schools[0];
  return {
    xiElements: extractElementsFromTokens(picked?.xi || []),
    jiElements: extractElementsFromTokens(picked?.ji || []),
  };
}

export function deriveBaZiStudioMeta({
  baziData,
  paramsData,
  chartName,
  activeLuck,
  activeYear,
  ageStyle,
}: {
  baziData: BaZiResultData;
  paramsData: BaZiChartParams;
  chartName?: string;
  activeLuck: BaZiLuckListItem | null;
  activeYear: BaZiYearFlowItem | null;
  ageStyle?: "nominal" | "real";
}) {
  const nongli = baziData.nongli || {};
  const genderLabel = baziGenderLabel(baziData.gender ?? paramsData.gender);
  const leap = nongli.leap ? "闰" : "";
  const lunarStr = nongli.year ? `${nongli.year}年${leap}${nongli.month || ""}${nongli.day || ""}` : "";
  const solarTm =
    nongli.solarTime ||
    nongli.birth ||
    (paramsData.date ? `${paramsData.date} ${paramsData.time || ""}`.trim() : "");
  const jiedelta = resolveBaziJiedelta(nongli.jiedelta, paramsData.date, paramsData.time, paramsData.zone);

  let startLuckText = "";
  if (baziData.directInfo) {
    startLuckText = String(baziData.directInfo);
  } else {
    const ageNum = Number(baziData.directAge);
    if (Number.isFinite(ageNum) && ageNum > 0) startLuckText = `出生后 ${ageNum.toFixed(2)} 年起运`;
  }

  const metaPieces = [
    lunarStr ? `农历 ${lunarStr}` : "",
    solarTm ? `真太阳时 ${solarTm}` : "",
    jiedelta || "",
    startLuckText,
    baziData.directTime ? `交运 ${baziData.directTime}` : "",
  ].filter(Boolean);
  const metaLine = `${genderLabel}${metaPieces.length ? ` · ${metaPieces.join(" · ")}` : ""}`;

  const dayMasterStem = getStemCell(baziData.fourColumns?.day);
  const dayMasterBranch = getBranchCell(baziData.fourColumns?.day);
  const activeLuckText = activeLuck?.type === "small" ? "小运" : activeLuck?.ganzi ? `${activeLuck.ganzi}运` : "";
  const activeYearText = activeYear?.year
    ? `${activeYear.year}${activeYear.ganzi || ""}（${baziAgeValue(activeYear.age, ageStyle)}岁）`
    : "";
  const peekSummary = [
    dayMasterStem ? `${dayMasterStem}${dayMasterBranch}日主` : chartName || "四柱八字",
    activeLuckText,
    activeYearText,
  ]
    .filter(Boolean)
    .join(" · ");

  return {
    genderLabel,
    metaPieces,
    metaLine,
    dayMasterStem,
    dayMasterBranch,
    activeLuckText,
    activeYearText,
    peekSummary,
  };
}

export function BaZiStudioBoardSlot({
  boardStageRef,
  isLegacy,
  viewMode,
  effectiveStyle,
  baziResult,
  chartName,
  chartParams,
  baziOpt,
  phone,
  mobileIncludeFlowCols,
  flowSelection,
  resolvedLuckTarget,
  resolvedYearTarget,
}: {
  boardStageRef: RefObject<HTMLDivElement | null>;
  isLegacy: boolean;
  viewMode: "plain" | "pro";
  effectiveStyle: BaZiChartStyle;
  baziResult: BaZiResultInput;
  chartName?: string;
  chartParams?: BaZiParamsInput;
  baziOpt: BaZiOpt;
  phone: boolean;
  mobileIncludeFlowCols: boolean;
  flowSelection: FlowSelection | null;
  resolvedLuckTarget: BaZiPillarLike;
  resolvedYearTarget: BaZiPillarLike;
}) {
  return (
    <div
      ref={boardStageRef}
      key={isLegacy ? "legacy" : `${viewMode}-${effectiveStyle}`}
      className="bazi-board-slot"
      data-capture-chart-only
      role="region"
      aria-label="四柱盘面"
    >
      {isLegacy ? (
        <BaZiLegacyBoard bazi={baziResult} name={chartName} params={chartParams} opt={baziOpt} />
      ) : effectiveStyle === "ancient" ? (
        <BaZiAncientBoard
          baziResult={baziResult}
          showShenSha={baziOpt.showShenSha}
          shenshaGroups={baziOpt.shenshaGroups}
          school={baziOpt.school}
          showSchoolMarks={baziOpt.showSchoolMarks}
        />
      ) : effectiveStyle === "simple" ? (
        <BaZiFineBoard
          baziResult={baziResult}
          mode="simple"
          viewMode={viewMode}
          showRelations={baziOpt.showRelations}
          onlyZiGanShen={baziOpt.onlyZiGanShen}
          showShenSha={baziOpt.showShenSha}
          shenshaGroups={baziOpt.shenshaGroups}
          phaseType={baziOpt.phaseType}
          school={baziOpt.school}
        />
      ) : (
        <BaZiFineBoard
          baziResult={baziResult}
          mode="fine"
          viewMode={viewMode}
          showDaYun={phone ? mobileIncludeFlowCols : true}
          flowSelection={flowSelection}
          activeLuck={resolvedLuckTarget}
          activeYear={resolvedYearTarget}
          showRelations={baziOpt.showRelations}
          showSchoolMarks={baziOpt.showSchoolMarks}
          onlyZiGanShen={baziOpt.onlyZiGanShen}
          showShenSha={baziOpt.showShenSha}
          shenshaGroups={baziOpt.shenshaGroups}
          phaseType={baziOpt.phaseType}
          school={baziOpt.school}
        />
      )}
    </div>
  );
}

export function BaZiStudioInspectorDeck({
  detailsHeader,
  isLegacy,
  isPro,
  phone,
  baziResult,
  chartName,
  chartParams,
  baziOpt,
  activeLuck,
  activeYear,
  flowSelection,
}: {
  detailsHeader?: React.ReactNode;
  isLegacy: boolean;
  isPro: boolean;
  phone: boolean;
  baziResult: BaZiResultInput;
  chartName?: string;
  chartParams?: BaZiParamsInput;
  baziOpt: BaZiOpt;
  activeLuck: BaZiLuckListItem | null;
  activeYear: BaZiYearFlowItem | null;
  flowSelection: FlowSelection | null;
}) {
  return (
    <div className="bazi-inspector-stage-inner" id="bazi-zone-info">
      {detailsHeader}
      {isLegacy ? (
        <BaZiLegacyInfoPanel bazi={baziResult} opt={baziOpt} />
      ) : !isPro ? (
        <BaZiPlainDeck
          baziResult={baziResult}
          chartName={chartName}
          activeLuck={activeLuck}
          activeYear={activeYear}
          school={baziOpt.school}
          compact={phone}
        />
      ) : (
        <BaZiAppInfoPanel
          tabbed
          hideBirthHero
          baziResult={baziResult}
          chartName={chartName}
          chartParams={chartParams}
          school={baziOpt.school}
          flowSelection={flowSelection}
          tianyiSchool={baziOpt.tianyiSchool}
          showShenSha={baziOpt.showShenSha}
          shenshaGroups={baziOpt.shenshaGroups}
          zodiacBoundary={baziOpt.zodiacBoundary}
          ageStyle={baziOpt.ageStyle}
        />
      )}
    </div>
  );
}
