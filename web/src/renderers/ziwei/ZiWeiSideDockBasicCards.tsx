import { Button as ShadcnButton } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import React from "react";
import type { ZiWeiChartData } from "./ziweiConstants";
import type { ZiWeiLimitItem } from "./ZiWeiSideDock";
import { asRecord, type ZiWeiNongliLike } from "./ziweiTypes";

export interface ZiWeiSideDockBasicCardsProps {
  chartData: ZiWeiChartData;
  name?: string;
  limitsList: ZiWeiLimitItem[];
  selectedLimitIdx: number | null;
  onSelectLimit: (limitIdx: number, ziIdx: number) => void;
  onResetLimit: () => void;
  hideBasicCard: boolean;
}

export const ZiWeiSideDockBasicCards: React.FC<ZiWeiSideDockBasicCardsProps> = ({
  chartData,
  name,
  limitsList,
  selectedLimitIdx,
  onSelectLimit,
  onResetLimit,
  hideBasicCard,
}) => {
  const nl: ZiWeiNongliLike =
    typeof chartData.nongli === "object" && chartData.nongli ? chartData.nongli : {};
  const rawRecord = asRecord(chartData);
  const zoneText = typeof rawRecord?.zone === "string" && rawRecord.zone ? rawRecord.zone : "-";
  const lonVal = rawRecord?.lon;
  const latVal = rawRecord?.lat;

  const genderText = (() => {
    const rawG = String(chartData.gender || "").toLowerCase();
    const isFemale = rawG === "female" || rawG === "女" || rawG === "坤造" || rawG === "阴女";
    const rawPol = String(chartData.yearPolar || "").toLowerCase();
    const isYang = rawPol === "positive" || rawPol === "阳" || rawPol.includes("阳");
    return `${isYang ? "阳" : "阴"}${isFemale ? "女" : "男"}`;
  })();

  const lunarText = (() => {
    if (!nl || (!nl.year && !nl.yearGanZi)) return "-";
    const yearText = nl.yearGanZi || nl.year || "";
    const timeText = String(nl.time || "");
    const hourText = timeText.length >= 2 ? `${timeText.slice(-1)}时` : timeText;
    return `${yearText}年 ${nl.month || ""} ${nl.day || ""} ${hourText}`.replace(/\s+/g, " ").trim();
  })();

  const solarText = nl.birth || chartData.birth || "-";
  const fp = chartData.fourPillars;
  const pillars =
    typeof fp === "string"
      ? fp.trim().split(/\s+/)
      : fp && typeof fp === "object"
        ? [fp.year, fp.month, fp.day, fp.time]
        : [];

  const backendHouseSummary = Number.isInteger(Number(chartData.lifeHouseIndex))
    ? `${(chartData.houses || [])[Number(chartData.lifeHouseIndex)]?.name || "暂无数据"} / ${
        (chartData.houses || [])[Number(chartData.bodyHouseIndex)]?.name || "暂无数据"
      }`
    : null;

  return (
    <>
      {!hideBasicCard && (
        <div className="side-card ziwei-basic-card">
          <div className="side-card-header">
            <h5>基本信息</h5>
          </div>
          <div className="ziwei-basic-grid">
            <div><span>姓名</span><strong>{name || "匿名"}</strong></div>
            <div><span>命主</span><strong>{chartData.lifeMaster || "-"}</strong></div>
            <div><span>身主</span><strong>{chartData.bodyMaster || "-"}</strong></div>
            <div><span>子斗</span><strong>{chartData.zidou || "-"}</strong></div>
            <div><span>斗君</span><strong>{chartData.doujun || "-"}</strong></div>
            <div><span>命局</span><strong>{`${genderText} ${chartData.wuxingJuText || "-"}`}</strong></div>
            {backendHouseSummary && (
              <div data-testid="ziwei-backend-house-index">
                <span>命宫/身宫</span>
                <strong>{backendHouseSummary}</strong>
              </div>
            )}
            <div><span>{chartData.timeAlg === 0 ? "真太阳时" : "直接时间"}</span><strong>{solarText}</strong></div>
            <div><span>农历</span><strong>{lunarText}</strong></div>
            <div><span>时区</span><strong>{zoneText}</strong></div>
            <div><span>经纬度</span><strong>{`${lonVal ?? "-"}，${latVal ?? "-"}`}</strong></div>
          </div>
          <div className="ziwei-basic-pillars" aria-label="四柱">
            {["年", "月", "日", "时"].map((label, idx) => (
              <div key={label} className="ziwei-basic-pillar">
                <span>{label}</span>
                <strong>{pillars[idx] || "-"}</strong>
              </div>
            ))}
          </div>
        </div>
      )}

      {hideBasicCard && backendHouseSummary && (
        <div className="ziwei-pro-house-index-bar" data-testid="ziwei-backend-house-index">
          <span>命宫/身宫</span>
          <strong>{backendHouseSummary}</strong>
          <span className="ziwei-pro-meta-sep">·</span>
          <span>{`${genderText} ${chartData.wuxingJuText || "-"}`}</span>
        </div>
      )}

      {!hideBasicCard && (
        <div className="side-card limits-matrix-card">
          <div className="side-card-header">
            <h5>✦ 行运大限 (十年一限)</h5>
            {selectedLimitIdx !== null && (
              <ShadcnButton
                unstyled
                type="button"
                className="reset-limit-btn"
                onClick={onResetLimit}
              >
                复位原盘
              </ShadcnButton>
            )}
          </div>

          <RadioGroup<number | null>
            className="limits-grid-cells"
            aria-label="行运大限"
            value={selectedLimitIdx}
            onValueChange={(index) => {
              if (index !== null && limitsList[index]) onSelectLimit(index, limitsList[index].ziIndex);
            }}
          >
            {limitsList.map((item, lIdx) => {
              const isActive = selectedLimitIdx === lIdx;
              return (
                <RadioGroupItem
                  variant="segment"
                  nativeButton
                  render={<button type="button" />}
                  key={`limit-${lIdx}`}
                  value={lIdx}
                  className={`limit-cell-btn ${isActive ? "active-limit" : ""}`}
                  onClick={() => {
                    if (isActive) onSelectLimit(lIdx, item.ziIndex);
                  }}
                >
                  <span className="limit-age">
                    {item.direction?.[0]} ~ {item.direction?.[1]}
                  </span>
                  <strong className="limit-name">{item.ganzi}限</strong>
                </RadioGroupItem>
              );
            })}
          </RadioGroup>
        </div>
      )}
    </>
  );
};

export const ZiWeiSideDockPatternsCard: React.FC<{ chartData: ZiWeiChartData }> = ({ chartData }) => {
  if (!Array.isArray(chartData.patterns) || chartData.patterns.length === 0) return null;
  return (
    <div className="side-card patterns-side-card">
      <div className="side-card-header">
        <h5>✦ 命造格局 ({chartData.patterns.length})</h5>
      </div>
      <div className="patterns-scroll-list">
        {chartData.patterns.map((pt, pIdx) => (
          <div
            key={`p-${pIdx}`}
            className={`pattern-bubble ${pt.category === "破格" ? "broken" : "good"}`}
          >
            <div className="pattern-top">
              <strong>{pt.name}</strong>
              <span className="pat-cat">{pt.category || "成格"}</span>
            </div>
            {pt.duanyi && <p className="pat-duan">{pt.duanyi}</p>}
          </div>
        ))}
      </div>
    </div>
  );
};
