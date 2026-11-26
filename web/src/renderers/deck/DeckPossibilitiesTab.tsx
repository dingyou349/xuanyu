import React from "react";
import * as AstroText from "../astroClassical/astroText.js";
import {
  appendPlanetHouseInfoById,
  splitPlanetHouseInfoText,
} from "../../ai/original/astro/planetHouseInfo";

/**
 * 「可能性」页签 —— 原版 `components/astro/AstroPredictPlanetSign.js` 对齐移植。
 *
 * 原版位置：`AstroChartMain.js` 第 5 个 TabPane（`tab="可能性"` key="5"）→ `<AstroPredictPlanetSign/>`。
 * 数据源（唯一）：命盘结果对象的 `predict.PlanetSign`（`{ [planetId]: string[] }`）。
 * 逐行星一张卡：标题＝原版 `AstroMsg[id]`（ywastro 字形槽，如 Mars→'E'）+ 落宫信息（可选）+
 * `(AstroTxtMsg[id] || id)`（如 '(火)'）；正文＝该行星的解读条目，逐条原样列出，不增删改写。
 * 顺序＝`Object.keys(predict.PlanetSign)` 的原生顺序（与后端回包一致）。
 *
 * 契约（严禁造假）：只渲染结果对象提供的字符串；字段真缺失时才显式「未取数」，
 * 不生成任何替代文案，也不展示固定示例位置/臆造解读。
 * 注：古典阿拉伯点（lots）不属于本页签（原版在「行星」页签内以 AstroLots 呈现），
 * 故本页签不再消费 lots 字段。
 */
export interface DeckPossibilitiesTabProps {
  /** 命盘容器（`{result: Result}`）或已解包的 Result 本体。 */
  chartData?: any;
  /**
   * 原版 `props.showPlanetHouseInfo`（app 模型默认 0＝关闭）：
   * 开启时标题按 `appendPlanetHouseInfoById` 拼出落宫/宫主数；缺省读 localStorage.globalSetup 同名键。
   */
  showPlanetHouseInfo?: any;
}

/** 原版 AstroConst.AstroFont（'ywastro'）字形槽；本仓同时提供 ywastrochart 备份字体。 */
const GLYPH_FONT = "ywastro, ywastrochart, sans-serif";
/** 原版 AstroConst.NormalFont（'Helvetica Light'）—— 中文/数字一律走正文体。 */
const NORMAL_FONT = "var(--font-body, 'Helvetica Light', 'PingFang SC', sans-serif)";

/** 读原版全局设置（与原版 app 模型同口径：localStorage.globalSetup）。缺省 false＝原版默认 0。 */
function globalSetupFlag(name: string): boolean {
  try {
    if (typeof window === "undefined" || !window.localStorage) return false;
    const raw = window.localStorage.getItem("globalSetup");
    if (!raw) return false;
    const setup = JSON.parse(raw);
    return !!(setup && (setup[name] === 1 || setup[name] === true));
  } catch {
    return false;
  }
}

/** 原版 renderTitle()：字形槽 + (落宫信息) + (中文简称)。 */
function PlanetSignTitle({
  id,
  chartObj,
  showPlanetHouseInfo,
}: {
  id: string;
  chartObj: any;
  showPlanetHouseInfo: any;
}) {
  const msg = (AstroText as any).AstroMsg || {};
  const txt = (AstroText as any).AstroTxtMsg || {};
  const rawLabel = msg[id] !== undefined ? msg[id] : id;
  const one = splitPlanetHouseInfoText(
    appendPlanetHouseInfoById(rawLabel, chartObj, id, showPlanetHouseInfo),
  );
  return (
    <span className="pos-planet-sign-title">
      <span style={{ fontFamily: GLYPH_FONT }}>{one.label}</span>
      {one.info ? (
        <span className="pos-planet-sign-info" style={{ fontFamily: NORMAL_FONT }}>{`(${one.info})`}</span>
      ) : null}
      <span className="pos-planet-sign-zh" style={{ fontFamily: NORMAL_FONT }}>{`(${txt[id] || id})`}</span>
    </span>
  );
}

export function DeckPossibilitiesTab({
  chartData,
  showPlanetHouseInfo,
}: DeckPossibilitiesTabProps) {
  // 原版 `this.props.value` 即命盘结果对象；本仓 AstroInfoDeck 以 chartData.result 承载同一对象。
  const chartObj = chartData && chartData.result ? chartData.result : chartData || {};
  const predict = chartObj && chartObj.predict ? chartObj.predict : {};
  const raw = predict ? predict.PlanetSign : undefined;
  const present = !!raw && typeof raw === "object" && !Array.isArray(raw);
  const keys = present ? Object.keys(raw) : [];
  const houseInfo =
    showPlanetHouseInfo !== undefined
      ? showPlanetHouseInfo
      : globalSetupFlag("showPlanetHouseInfo");

  return (
    <div className="deck-tab-content deck-possibilities-pane">
      {/* 原版 AstroPredictPlanetSign.js 无分节头，直接列逐星卡；空态文案逐字用「暂无可能性数据」。 */}
      {!present || keys.length === 0 ? (
        <p role="status" className="pos-planet-sign-empty">
          暂无可能性数据
        </p>
      ) : (
        <div className="pos-planet-sign-cards" aria-label="行星落座可能性解读">
          {keys.map((key) => {
            const list = Array.isArray(raw[key]) ? raw[key] : [];
            return (
              <section className="pos-planet-sign-card" key={key} aria-label={`可能性 ${key}`}>
                <h5 className="pos-planet-sign-card-title">
                  <PlanetSignTitle id={key} chartObj={chartObj} showPlanetHouseInfo={houseInfo} />
                </h5>
                <ul className="pos-planet-sign-list">
                  {list.map((item: any, idx: number) => (
                    <li key={`${key}_${idx}`}>{typeof item === "string" ? item : String(item)}</li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}