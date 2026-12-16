import { Sparkles } from "lucide-react";
import React from "react";
import { dispatchOracleAsk } from "../../ai/oracleBridge";
import type { ChartAnchorRef } from "../../ai/provenanceContracts";
import { SI_HUA_COLORS } from "./ziweiConstants";
import {
  LUNAR_MONTHS,
  collectSanhePalaces,
  getFlowJiangSui,
  getFlowStars,
  getLayerSihua,
  houseIdxByBranch,
  houseName,
  type LuckItem,
} from "./ziweiLuck";
import type { ZiWeiChartLike } from "./ziweiTypes";

export interface ZiWeiLuckLayerCardProps {
  chart: ZiWeiChartLike | null | undefined;
  layer: LuckItem;
  onHighlightHouse?: (houseIndex: number) => void;
  sihuaMap?: Record<string, readonly string[]>;
}

/**
 * 单一层级的运限详情卡（四化落宫 / 流曜 / 三合照会均可点击直跳盘面）
 */
export const ZiWeiLuckLayerCard: React.FC<ZiWeiLuckLayerCardProps> = ({
  chart,
  layer,
  onHighlightHouse,
  sihuaMap,
}) => {
  const mingIdx = layer.mingIndex;
  const oppIdx = (mingIdx + 6) % 12;
  const sihua = getLayerSihua(chart, layer.gan, sihuaMap) || [];
  const flowStars = getFlowStars(layer.gan, layer.zhi) || [];
  const sanhe = collectSanhePalaces(chart, mingIdx);
  const jiangSui = layer.level === "liunian" ? getFlowJiangSui(layer.zhi) : [];

  let levelName = "大限";
  let subDesc = "";
  if (layer.level === "daxian") {
    levelName = "大限十年";
    subDesc = `${layer.start}~${layer.end}岁`;
  } else if (layer.level === "liunian") {
    levelName = "流年";
    subDesc = `${layer.year}年 · ${layer.age}虚岁`;
  } else if (layer.level === "liuyue") {
    levelName = "流月";
    subDesc = LUNAR_MONTHS[(layer.month || 1) - 1] || "";
  } else if (layer.level === "liuri") {
    levelName = "流日";
    subDesc = `${layer.day}日`;
  } else if (layer.level === "liushi") {
    levelName = "流时";
    subDesc = `${layer.top}`;
  }

  const handleAskLuck = () => {
    const sihuaText = sihua
      .map((h) => `${h.star}${h.hua}→${houseName(chart, h.houseIndex, true)}`)
      .join("、");
    const sanheText = sanhe.map((p) => `${p.runName}(${p.palaceName})`).join("、");
    const anchorRef: ChartAnchorRef = {
      kind: "ziwei",
      menuId: "ziwei",
      techniqueKey: "sihua",
      entityType: layer.level,
      entityKey: `${layer.level}:${layer.ganzi}`,
      label: `紫微${levelName} · ${layer.ganzi}`,
      highlightText: `${levelName} ${layer.ganzi}`,
    };
    const prompt = [
      `请结合我的紫微斗数命盘，深度解读${levelName}「${layer.ganzi}」${subDesc ? `（${subDesc}）` : ""}：`,
      `叠宫命宫在【${houseName(chart, mingIdx, true)}】，对宫【${houseName(chart, oppIdx, true)}】`,
      sihuaText ? `；运限四化：${sihuaText}` : "",
      sanheText ? `；三合照会：${sanheText}` : "",
      "。请分析本段运限的核心吉凶、重点宫位变动与行动建议。",
    ].join("");
    dispatchOracleAsk({
      label: `紫微${levelName} · ${layer.ganzi}`,
      prompt,
      technique: "sihua",
      anchor: `${levelName} ${layer.ganzi}`,
      ...({ anchorRef } as object),
    });
  };

  return (
    <div className={`xuanyu-ziwei-luck-card ziwei-luck-result-card cat-${layer.level}`}>
      <div className="xuanyu-ziwei-luck-card-head">
        <span className="xuanyu-ziwei-luck-badge">{levelName}</span>
        <strong className="xuanyu-ziwei-luck-ganzi">{layer.ganzi}</strong>
        {subDesc && <span className="xuanyu-ziwei-luck-sub-tag xy-telemetry-num">{subDesc}</span>}
        <button
          type="button"
          className="xuanyu-ziwei-luck-pal-inline ziwei-luck-jump-link"
          onClick={() => onHighlightHouse?.(mingIdx)}
          title="点击聚焦盘面此叠宫"
        >
          命【{houseName(chart, mingIdx, true)}】· 对【{houseName(chart, oppIdx, true)}】
        </button>
        {(layer.level === "daxian" || layer.level === "liunian") && (
          <button
            type="button"
            className="ziwei-luck-v2-btn"
            onClick={handleAskLuck}
            title={`追问此${levelName}运限`}
          >
            <Sparkles size={11} aria-hidden="true" />
            <span>✦ 追问此运限</span>
          </button>
        )}
      </div>

      {/* 四化落宫（可点击直跳盘面） */}
      {sihua.length > 0 && (
        <div className="xuanyu-ziwei-luck-sihua">
          {sihua.map((h) => (
            <button
              key={h.star}
              type="button"
              className="hua-chip ziwei-luck-hua-btn"
              style={{
                backgroundColor: SI_HUA_COLORS[h.hua]?.bg,
                color: SI_HUA_COLORS[h.hua]?.text,
              }}
              onClick={() => onHighlightHouse?.(h.houseIndex)}
              title={`点击跳转到${houseName(chart, h.houseIndex, true)}`}
            >
              <b>{h.hua}</b>
              <span className="hua-star">{h.star}</span>
              <i className="hua-palace">{houseName(chart, h.houseIndex, true)}</i>
            </button>
          ))}
        </div>
      )}

      {/* 流曜落宫（可点击跳宫） */}
      {flowStars.length > 0 && (
        <div className="xuanyu-ziwei-luck-flow">
          <span className="flow-label">流曜：</span>
          {flowStars.map((s, idx) => {
            const targetIdx = houseIdxByBranch(chart, s.zhi);
            return (
              <button
                key={idx}
                type="button"
                className="flow-chip ziwei-luck-flow-btn"
                onClick={() => {
                  if (targetIdx >= 0) onHighlightHouse?.(targetIdx);
                }}
              >
                {s.name}
                <i>{houseName(chart, targetIdx, true)}</i>
              </button>
            );
          })}
        </div>
      )}

      {/* 运限三合 (运财帛 + 运官禄) */}
      {sanhe.length === 2 && (
        <div className="xuanyu-ziwei-luck-sanhe">
          <div className="sanhe-title">运限三合照会</div>
          <div className="sanhe-grid">
            {sanhe.map((p, idx) => (
              <button
                key={idx}
                type="button"
                className={`sanhe-box ziwei-luck-sanhe-btn ${idx === 0 ? "caibo" : "guanlu"}`}
                onClick={() => {
                  if (typeof p.houseIndex === "number") onHighlightHouse?.(p.houseIndex);
                }}
              >
                <div className="sanhe-head">
                  <span className="role">{p.runName}</span>
                  <strong className="palace">
                    {p.palaceName}
                    {p.ganZhi ? `(${p.ganZhi})` : ""}
                  </strong>
                </div>
                <div className="sanhe-stars">
                  {p.stars.length > 0 ? (
                    p.stars.slice(0, 6).join("、")
                  ) : (
                    <span className="empty-stars">(无主辅曜)</span>
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 流年神煞 (将前十二神/岁前十二神) */}
      {jiangSui.length > 0 && (
        <details className="ziwei-luck-jiangsui-details">
          <summary>流年将前 / 岁前十二神</summary>
          <div className="xuanyu-ziwei-luck-jiangsui">
            <div className="jiangsui-group">
              <span className="jiangsui-label">将前：</span>
              {jiangSui
                .filter((x) => x.group === "jiang")
                .map((x, idx) => (
                  <span key={idx} className="jiangsui-tag">
                    {x.name.replace(/^流/, "")}({x.zhi})
                  </span>
                ))}
            </div>
            <div className="jiangsui-group">
              <span className="jiangsui-label">岁前：</span>
              {jiangSui
                .filter((x) => x.group === "sui")
                .map((x, idx) => (
                  <span key={idx} className="jiangsui-tag">
                    {x.name.replace(/^流/, "")}({x.zhi})
                  </span>
                ))}
            </div>
          </div>
        </details>
      )}
    </div>
  );
};
