import React, { useMemo, useState } from "react";
import {
  SI_HUA_COLORS,
  SI_HUA_MAP,
  SI_HUA_NAMES,
  type ZiWeiChartData,
  type ZiWeiHouseData,
} from "./ziweiConstants";
import type { SiHuaTable } from "./ziweiDisplayOverrides";
import { zwLunarHourZhi } from "../../ai/original/eastern/ziweiVerbatim/ZiWeiHelper";

const WUXING_CHAR_TONE: Record<string, "wood" | "fire" | "earth" | "metal" | "water"> = {
  甲: "wood", 乙: "wood", 寅: "wood", 卯: "wood",
  丙: "fire", 丁: "fire", 巳: "fire", 午: "fire",
  戊: "earth", 己: "earth", 辰: "earth", 戌: "earth", 丑: "earth", 未: "earth",
  庚: "metal", 辛: "metal", 申: "metal", 酉: "metal",
  壬: "water", 癸: "water", 亥: "water", 子: "water",
};

function renderColoredGanZhi(gz: string) {
  if (!gz || gz === "-") return <strong>-</strong>;
  const chars = Array.from(gz);
  return (
    <strong className="ziwei-pillar-gz">
      {chars.map((ch, idx) => {
        const wx = WUXING_CHAR_TONE[ch];
        return (
          <span key={idx} className={wx ? `ziwei-wx-${wx}` : undefined}>
            {ch}
          </span>
        );
      })}
    </strong>
  );
}

export interface ZiWeiCenterPalaceProps {
  chartData: ZiWeiChartData;
  currentHouse?: ZiWeiHouseData;
  houseByZi: Map<number, ZiWeiHouseData>;
  sangheDuiGong: { dui: number; san1: number; san2: number };
  /**
   * 中宫信息展示层级（真实分层渲染）：
   * - clean 简洁模式：核心抬头 + 五行四柱胶囊 + 命主/身主
   * - bazi  四柱与节气要素：+ 真太阳时/农历基准 + 生年四化 4 印条 + 三方四正快跳
   * - full  全量信息：+ 子斗/斗君 + 当前聚焦（三方四正与对冲）
   * 默认 full 以保持不传该参数的既有调用方（ZiWeiSquareBoard）渲染不变。
   */
  centerContent?: "clean" | "bazi" | "full";
  onSelectZi?: (ziIdx: number) => void;
  birthYearGan?: string;
  sihuaMap?: SiHuaTable;
  linesFocusing?: boolean;
}

export const ZiWeiCenterPalace: React.FC<ZiWeiCenterPalaceProps> = ({
  chartData,
  currentHouse,
  houseByZi,
  sangheDuiGong,
  centerContent = "full",
  onSelectZi,
  birthYearGan,
  sihuaMap,
  linesFocusing = false,
}) => {
  const [centerHidden, setCenterHidden] = useState(false);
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
      return chartData.timeAlgApplied === false ? "钟表时间" : "真太阳时";
    }
    return "钟表时间";
  }, [chartData.timeAlg, chartData.timeAlgApplied]);

  // 农历基准展示 (兼容字符串与对象；本地历算盘缺 nongli.time 时经 zwLunarHourZhi 回落四柱时支)
  const nongliDisplay = useMemo(() => {
    if (!chartData.nongli) return "-";
    if (typeof chartData.nongli === "string") return chartData.nongli;
    const { year, month, day } = chartData.nongli;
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
    const hourZhi = zwLunarHourZhi(chartData);
    if (hourZhi) {
      parts.push(`${hourZhi}时`);
    }
    return parts.length > 0 ? parts.join(" ") : "-";
  }, [chartData]);

  // 四柱八字展示 (支持四柱对象 { year, month, day, time }、fourColumns 或 空格分隔字符串)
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
    const fc = chartData.fourColumns;
    if (fc && typeof fc === "object") {
      const col = (k: string) => fc[k]?.ganzi || fc[k]?.ganZhi || "-";
      return { year: col("year"), month: col("month"), day: col("day"), time: col("time") };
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
  }, [chartData.fourPillars, chartData.fourColumns, chartData.yearGan, chartData.yearZi]);

  const focusedHouse =
    currentHouse ||
    (houseByZi.size > 0 ? Array.from(houseByZi.values())[0] : undefined);
  const duiName = houseByZi.get(sangheDuiGong.dui)?.name || "-";
  const san1Name = houseByZi.get(sangheDuiGong.san1)?.name || "-";
  const san2Name = houseByZi.get(sangheDuiGong.san2)?.name || "-";

  // 生年四化 4 印速览（点击直达落宫）
  const natalSihuaQuick = useMemo(() => {
    const gan = birthYearGan || chartData.yearGan || pillars.year?.charAt(0) || "";
    const table = sihuaMap || SI_HUA_MAP;
    const row = gan ? table[gan] : undefined;
    if (!row) return [];
    return SI_HUA_NAMES.map((hua, idx) => {
      const star = row[idx];
      let ziIndex: number | null = null;
      let palaceName = "";
      for (const [z, h] of houseByZi.entries()) {
        const list = [...(h.starsMain || []), ...(h.starsAssist || [])];
        if (list.some((s) => s?.name === star)) {
          ziIndex = z;
          palaceName = h.name;
          break;
        }
      }
      return { hua, star, ziIndex, palaceName };
    });
  }, [birthYearGan, chartData.yearGan, pillars.year, sihuaMap, houseByZi]);

  return (
    <div className="ziwei-center-palace">
      <button
        type="button"
        className="ziwei-center-visibility-btn"
        aria-pressed={centerHidden}
        aria-label={centerHidden ? "显示中宫信息" : "隐藏中宫信息"}
        title={centerHidden ? "显示中宫信息" : "隐藏中宫信息，专注查看三方四正与飞星连线"}
        onClick={() => setCenterHidden((prev) => !prev)}
      >
        {centerHidden ? "显示中宫" : "隐藏中宫"}
      </button>
      <div
        className="center-card-content ziwei-center-shield"
        data-center-transparent="true"
        data-lines-focusing={linesFocusing ? "true" : undefined}
        data-center-hidden={centerHidden ? "true" : undefined}
        aria-hidden={centerHidden || undefined}
      >
        <h5 className="sr-only">命盘核心总览</h5>
        <div className="center-header">
          <span className="center-gender-ju">
            {genderLabel} · {chartData.wuxingJuText || "土五局"}
          </span>
          {centerContent !== "clean" && (
            <span className="center-time-badge xy-telemetry-num" title={timeBasisLabel}>
              {solarTimeDisplay}
            </span>
          )}
        </div>

        {/* 农历基准（bazi / full 层级精炼单行展示） */}
        {centerContent !== "clean" && (
          <div className="center-datetime-box">
            <div className="center-data-row">
              <span className="lbl">农历基准</span>
              <span className="val xy-telemetry-num">{nongliDisplay}</span>
            </div>
          </div>
        )}

        {/* 五行矿石着色四柱胶囊 */}
        <div className="center-bazi-capsule">
          <div className="bazi-cell">
            <small>年柱</small>
            {renderColoredGanZhi(pillars.year)}
          </div>
          <div className="bazi-cell">
            <small>月柱</small>
            {renderColoredGanZhi(pillars.month)}
          </div>
          <div className="bazi-cell">
            <small>日柱</small>
            {renderColoredGanZhi(pillars.day)}
          </div>
          <div className="bazi-cell">
            <small>时柱</small>
            {renderColoredGanZhi(pillars.time)}
          </div>
        </div>

        {/* 生年四化 4 印条（bazi / full 显示，点击可跳落宫） */}
        {centerContent !== "clean" && natalSihuaQuick.length > 0 && (
          <div className="ziwei-center-sihua-bar" aria-label="生年四化速览">
            {natalSihuaQuick.map((item) => (
              <button
                key={item.hua}
                type="button"
                className="ziwei-center-sihua-pill"
                disabled={!onSelectZi || item.ziIndex === null}
                title={item.palaceName ? `${item.star}化${item.hua} · 落${item.palaceName}（点击跳转）` : `${item.star}化${item.hua}`}
                onClick={() => {
                  if (onSelectZi && item.ziIndex !== null) onSelectZi(item.ziIndex);
                }}
              >
                <span
                  className="ziwei-center-hua-dot"
                  style={{
                    backgroundColor: SI_HUA_COLORS[item.hua]?.bg,
                    color: SI_HUA_COLORS[item.hua]?.text,
                  }}
                >
                  {item.hua}
                </span>
                <span className="ziwei-center-hua-star">{item.star}</span>
              </button>
            ))}
          </div>
        )}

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

        {/* 三方四正可点跳快览（bazi 简洁行；full 完整聚焦行） */}
        {centerContent === "bazi" && onSelectZi && (
          <div className="ziwei-center-trine-strip">
            <span className="ziwei-center-trine-cur">{focusedHouse?.name || "命宫"}</span>
            <button
              type="button"
              className="ziwei-center-jump"
              onClick={() => onSelectZi(sangheDuiGong.dui)}
            >
              对·{duiName}
            </button>
            <button
              type="button"
              className="ziwei-center-jump"
              onClick={() => onSelectZi(sangheDuiGong.san1)}
            >
              合·{san1Name}
            </button>
            <button
              type="button"
              className="ziwei-center-jump"
              onClick={() => onSelectZi(sangheDuiGong.san2)}
            >
              合·{san2Name}
            </button>
          </div>
        )}

        {centerContent === "full" && (
          <div className="center-current-focus">
            <span>
              当前聚焦：<strong>{focusedHouse?.name || "命宫"}</strong>
              {focusedHouse?.ganzi ? ` (${focusedHouse.ganzi})` : ""}
            </span>
            <small className="focus-aspect-hint">
              {onSelectZi ? (
                <>
                  <button
                    type="button"
                    className="ziwei-center-jump"
                    onClick={() => onSelectZi(sangheDuiGong.dui)}
                  >
                    对宫 [{duiName}]
                  </button>
                  {" · 三方 "}
                  <button
                    type="button"
                    className="ziwei-center-jump"
                    onClick={() => onSelectZi(sangheDuiGong.san1)}
                  >
                    [{san1Name}]
                  </button>{" "}
                  <button
                    type="button"
                    className="ziwei-center-jump"
                    onClick={() => onSelectZi(sangheDuiGong.san2)}
                  >
                    [{san2Name}]
                  </button>
                </>
              ) : (
                <>
                  对宫 [{duiName}] · 三方 [{san1Name}, {san2Name}]
                </>
              )}
            </small>
          </div>
        )}
      </div>
    </div>
  );
};
