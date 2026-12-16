import React, { useMemo } from "react";
import { QiZhengInspectorCard, type QiZhengInspectorCardProps } from "./QiZhengInspectorCard";
import {
  apparentSolarText,
  computationMethodCaption,
  geoCaption,
  lunarText,
  riseSetLines,
  su28ModeCaption,
} from "./qizhengWheelCaptions";
import type { QizhengMetaRow } from "./QiZhengStageMetaChip";
import type { QizhengChartData, QizhengParams, QizhengRecord, QizhengRootResult } from "./qizhengTypes";
import type { QizhengElectionPanData } from "./useQizhengElectionPan";

/**
 * 单列布局（首页右侧分屏 / 窄屏 / 移动端）下停靠于星盘舞台底部的即时释义浮层，
 * 让点击星曜、宫位、二十八宿或二十四山时无需向下滚屏即可当场查看详解并一键问灵枢。
 */
export const QiZhengStageFloatInspector: React.FC<QiZhengInspectorCardProps> = (props) => {
  return (
    <div
      className="qizheng-stage-float-inspector"
      role="region"
      aria-label="星盘即时释义"
    >
      <QiZhengInspectorCard {...props} />
    </div>
  );
};

export interface QizhengStageMetaInput {
  style: string;
  rootValue: QizhengRootResult | QizhengRecord | null | undefined;
  qzChart: QizhengChartData | QizhengRecord | null | undefined;
  fields: QizhengParams | QizhengRecord;
  transitParams: { date: string; time: string; zone: string };
  transitYear: number;
  transitYearText?: string;
  mansionSystem?: string | null;
  electionData?: QizhengElectionPanData | QizhengRecord | null;
  declination?: number;
}

export function useQizhengStageMetaRows(input: QizhengStageMetaInput): {
  summary: string;
  rows: QizhengMetaRow[];
} {
  const {
    style,
    rootValue,
    qzChart,
    fields,
    transitParams,
    transitYear,
    transitYearText,
    mansionSystem,
    electionData,
    declination,
  } = input;

  return useMemo(() => {
    const solar = apparentSolarText(rootValue || {}, qzChart);
    const lunar = lunarText(rootValue || {}, qzChart);
    const geo = geoCaption(fields);
    const suCaption = su28ModeCaption(fields, qzChart) || mansionSystem || "";
    const riseSet = riseSetLines(style === "pick" ? electionData : rootValue);
    const rows: QizhengMetaRow[] = [];

    if (style === "pick") {
      if (transitParams?.date) {
        rows.push({ label: "择日时刻", value: `${transitParams.date} ${transitParams.time || ""}`.trim() });
      }
      if (electionData?.trueSolarTime) {
        rows.push({ label: "真太阳时", value: String(electionData.trueSolarTime) });
      }
      if (declination !== undefined && Number.isFinite(declination)) {
        rows.push({
          label: "磁偏校正",
          value: `${declination.toFixed(2)}°（${fields.adjNorth === false ? "手动" : "地磁模型"}）`,
        });
      }
      rows.push({
        label: "动盘模式",
        value: fields.dynMode === "quick" ? "黄道动盘" : "地平动盘",
      });
    } else {
      if (fields?.date) {
        rows.push({ label: "生辰时刻", value: `${fields.date} ${fields.time || ""}`.trim() });
      }
      if (solar) rows.push({ label: "真太阳时", value: solar });
      if (lunar) rows.push({ label: "农历干支", value: lunar });
      if (geo) rows.push({ label: "出生地经纬", value: geo });
      if (suCaption) rows.push({ label: "宿度制式", value: suCaption });
      rows.push({
        label: "当前流年",
        value: transitYearText ? `${transitYear}年 · ${transitYearText}` : `${transitYear}年`,
      });
    }

    rows.push({ label: "推演基准", value: computationMethodCaption() });
    if (riseSet.length) {
      rows.push({ label: "日月升降", value: riseSet.join(" / ") });
    }

    const summary = [
      solar ? `真太阳时 ${solar.match(/\d{2}:\d{2}(?::\d{2})?/)?.[0] || solar}` : "",
      suCaption,
    ]
      .filter(Boolean)
      .join(" · ");

    return { summary, rows };
  }, [style, rootValue, qzChart, fields, transitParams, transitYear, transitYearText, mansionSystem, electionData, declination]);
}
