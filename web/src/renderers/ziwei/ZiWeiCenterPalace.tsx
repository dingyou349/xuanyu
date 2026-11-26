import React, { useMemo } from "react";
import type { ZiWeiChartData, ZiWeiHouseData } from "./ziweiConstants";

export interface ZiWeiCenterPalaceProps {
  chartData: ZiWeiChartData;
  currentHouse?: ZiWeiHouseData;
  houseByZi: Map<number, ZiWeiHouseData>;
  sangheDuiGong: { dui: number; san1: number; san2: number };
  /**
   * 中宫信息展示层级（真实分层渲染）：
   * - clean 简洁模式：核心抬头 + 四柱胶囊 + 命主/身主
   * - bazi  四柱与节气要素：+ 真太阳时/农历基准
   * - full  全量信息：+ 子斗/斗君 + 当前聚焦（三方四正与对冲）
   * 默认 full 以保持不传该参数的既有调用方（ZiWeiSquareBoard）渲染不变。
   */
  centerContent?: "clean" | "bazi" | "full";
}

export const ZiWeiCenterPalace: React.FC<ZiWeiCenterPalaceProps> = ({
  chartData,
  currentHouse,
  houseByZi,
  sangheDuiGong,
  centerContent = "full",
}) => {
  // 性别与阴阳标签 (兼容 Female / female / 坤造 / 阴女 / 阳男 等)
  const genderLabel = useMemo(() => {
    const rawG = String(chartData.gender || "").toLowerCase();
    const isFemale =
      rawG === "female" ||
      rawG === "女" ||
      rawG === "坤造" ||
      rawG === "阴女" ||
      rawG === "female";
    const rawPol = String(chartData.yearPolar || "").toLowerCase();
    const isYang =
      rawPol === "positive" ||
      rawPol === "阳" ||
      rawPol.includes("阳") ||
      rawPol === "阳男" ||
      rawPol === "阳女";
    return `${isYang ? "阳" : "阴"}${isFemale ? "女" : "男"}`;
  }, [chartData.gender, chartData.yearPolar]);

  // 计算时刻展示（本地传本引擎会回显 timeAlgApplied，据此如实标注基准）
  const solarTimeDisplay = useMemo(() => {
    if (typeof chartData.nongli === "object" && chartData.nongli?.birth) {
      return chartData.nongli.birth;
    }
    return chartData.birth || "-";
  }, [chartData.nongli, chartData.birth]);

  const timeBasisLabel = useMemo(() => {
    if (chartData.timeAlg === 0) {
      // 后端盘 timeAlg=0 即已按真太阳时排盘；仅本地引擎缺经度时会显式标记未校正。
      return (chartData as any).timeAlgApplied === false ? "钟表时间" : "真太阳时";
    }
    return "钟表时间";
  }, [chartData.timeAlg, (chartData as any).timeAlgApplied]);

  // 农历基准展示 (兼容字符串与对象)
  const nongliDisplay = useMemo(() => {
    if (!chartData.nongli) return "-";
    if (typeof chartData.nongli === "string") return chartData.nongli;
    const { year, month, day, time } = chartData.nongli;
    const parts: string[] = [];
    if (year) {
      parts.push(
        typeof year === "number"
          ? `${year}年`
          : String(year).endsWith("年")
          ? String(year)
          : `${year}年`
      );
    }
    if (month) {
      parts.push(
        String(month).endsWith("月") ? String(month) : `${month}月`
      );
    }
    if (day) {
      parts.push(
        String(day).endsWith("日") ? String(day) : `${day}日`
      );
    }
    if (time) {
      parts.push(
        String(time).endsWith("时") ? String(time) : `${time}时`
      );
    }
    return parts.length > 0 ? parts.join(" ") : "-";
  }, [chartData.nongli]);

  // 四柱八字展示 (支持四柱对象 { year, month, day, time } 或 空格分隔字符串)
  const pillars = useMemo(() => {
    const fp = chartData.fourPillars;
    if (typeof fp === "string" && fp.trim().length > 0) {
      const parts = fp.trim().split(/\s+/);
      return {
        year: parts[0] || "-",
        month: parts[1] || "-",
        day: parts[2] || "-",
        time: parts[3] || "-",
      };
    }
    if (fp && typeof fp === "object") {
      return {
        year: fp.year || "-",
        month: fp.month || "-",
        day: fp.day || "-",
        time: fp.time || "-",
      };
    }
    const y =
      chartData.yearGan && chartData.yearZi
        ? `${chartData.yearGan}${chartData.yearZi}`
        : "-";
    return {
      year: y,
      month: "-",
      day: "-",
      time: "-",
    };
  }, [chartData.fourPillars, chartData.yearGan, chartData.yearZi]);

  const focusedHouse =
    currentHouse ||
    (houseByZi.size > 0 ? Array.from(houseByZi.values())[0] : undefined);
  const duiName = houseByZi.get(sangheDuiGong.dui)?.name || "-";
  const san1Name = houseByZi.get(sangheDuiGong.san1)?.name || "-";
  const san2Name = houseByZi.get(sangheDuiGong.san2)?.name || "-";

  return (
    <div className="ziwei-center-palace">
      <div className="center-card-content">
        <div className="center-header">
          <h5>命盘核心总览</h5>
          <span className="center-gender-ju">
            {genderLabel} · {chartData.wuxingJuText || "土五局"}
          </span>
        </div>

        {/* 农历与真太阳时（bazi / full 层级显示） */}
        {centerContent !== "clean" && (
          <div className="center-datetime-box">
            <div className="center-data-row">
              <span className="lbl">{timeBasisLabel}：</span>
              <strong className="val">{solarTimeDisplay}</strong>
            </div>
            <div className="center-data-row">
              <span className="lbl">农历基准：</span>
              <span className="val">{nongliDisplay}</span>
            </div>
          </div>
        )}

        {/* 四柱八字胶囊 */}
        <div className="center-bazi-capsule">
          <div className="bazi-cell">
            <small>年柱</small>
            <strong>{pillars.year}</strong>
          </div>
          <div className="bazi-cell">
            <small>月柱</small>
            <strong>{pillars.month}</strong>
          </div>
          <div className="bazi-cell">
            <small>日柱</small>
            <strong>{pillars.day}</strong>
          </div>
          <div className="bazi-cell">
            <small>时柱</small>
            <strong>{pillars.time}</strong>
          </div>
        </div>

        {/* 命身主（全层级显示）与子斗/斗君（full 层级显示） */}
        <div className="center-masters-row">
          <div className="master-item">
            <span>命主</span>
            <strong>{chartData.lifeMaster || "破军"}</strong>
          </div>
          <div className="master-item">
            <span>身主</span>
            <strong>{chartData.bodyMaster || "火星"}</strong>
          </div>
          {centerContent === "full" && (
            <>
              <div className="master-item">
                <span>子斗</span>
                <strong>{chartData.zidou || "寅"}</strong>
              </div>
              <div className="master-item">
                <span>斗君</span>
                <strong>{chartData.doujun || "申"}</strong>
              </div>
            </>
          )}
        </div>

        {/* 当前选中的三方四正提示（full 层级显示） */}
        {centerContent === "full" && (
          <div className="center-current-focus">
            <span>
              当前聚焦：<strong>{focusedHouse?.name || "命宫"}</strong>
              {focusedHouse?.ganzi ? ` (${focusedHouse.ganzi})` : ""}
            </span>
            <small className="focus-aspect-hint">
              对宫 [{duiName}] · 三方 [{san1Name}, {san2Name}]
            </small>
          </div>
        )}
      </div>
    </div>
  );
};
