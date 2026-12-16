import React, { useEffect, useRef, useState } from "react";
import { haptic } from "../../mobile/mobileHaptics";
import type { PalaceEvaluation } from "./qimenEvaluator";
import type { QimenGlobalAlert, QimenTopicFocus } from "./qimenGuide";
import { DOOR_META, SHORT_DOOR, SHORT_GOD, SHORT_STAR } from "./qimenConstants";

/**
 * 后天八卦标准罗盘方位角（SVG 坐标系：0°=正东/右侧，顺时针递增；
 * 严格遵循上南离9(-90°)、下北坎1(90°)、左东震3(180°)、右西兑7(0°)）：
 */
const SECTOR_SPEC: ReadonlyArray<{ key: string; angleDeg: number; dirLabel: string; numLabel: string }> = [
  { key: "離", angleDeg: -90, dirLabel: "南", numLabel: "离九" },
  { key: "坤", angleDeg: -45, dirLabel: "西南", numLabel: "坤二" },
  { key: "兌", angleDeg: 0, dirLabel: "西", numLabel: "兑七" },
  { key: "乾", angleDeg: 45, dirLabel: "西北", numLabel: "乾六" },
  { key: "坎", angleDeg: 90, dirLabel: "北", numLabel: "坎一" },
  { key: "艮", angleDeg: 135, dirLabel: "东北", numLabel: "艮八" },
  { key: "震", angleDeg: 180, dirLabel: "东", numLabel: "震三" },
  { key: "巽", angleDeg: -135, dirLabel: "东南", numLabel: "巽四" },
];

const CX = 280;
const CY = 280;
const R_OUTER = 258;
const R_DIR = 232;
const R_MID = 166;
const R_INNER = 96;

function polar(r: number, deg: number): [number, number] {
  const rad = (deg * Math.PI) / 180;
  return [CX + r * Math.cos(rad), CY + r * Math.sin(rad)];
}

function sectorPath(rIn: number, rOut: number, startDeg: number, endDeg: number): string {
  const [x1, y1] = polar(rOut, startDeg);
  const [x2, y2] = polar(rOut, endDeg);
  const [x3, y3] = polar(rIn, endDeg);
  const [x4, y4] = polar(rIn, startDeg);
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${rOut} ${rOut} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} L ${x3.toFixed(2)} ${y3.toFixed(2)} A ${rIn} ${rIn} 0 0 0 ${x4.toFixed(2)} ${y4.toFixed(2)} Z`;
}

export interface QiMenCompassWheelProps {
  palaceEvaluations: PalaceEvaluation[];
  selectedPalace: string;
  onSelectPalace: (pKey: string) => void;
  viewMode: "plain" | "pro";
  glyphMode: "full" | "short";
  topicFocus: QimenTopicFocus;
  globalAlerts: QimenGlobalAlert[];
  juText: string;
  zhiFuText: string;
  zhiShiText: string;
}

export const QiMenCompassWheel: React.FC<QiMenCompassWheelProps> = ({
  palaceEvaluations,
  selectedPalace,
  onSelectPalace,
  viewMode,
  glyphMode,
  topicFocus,
  globalAlerts,
  juText,
  zhiFuText,
  zhiShiText,
}) => {
  const useShort = viewMode === "pro" && glyphMode === "short";
  const byKey = new Map(palaceEvaluations.map((item) => [item.pKey, item]));
  const prevJuRef = useRef(juText);
  const [juSpinEpoch, setJuSpinEpoch] = useState(0);
  useEffect(() => {
    if (prevJuRef.current !== juText) {
      prevJuRef.current = juText;
      setJuSpinEpoch((n) => n + 1);
    }
  }, [juText]);

  const selfSpec = topicFocus.active && topicFocus.selfPalaceKey
    ? SECTOR_SPEC.find((s) => s.key === topicFocus.selfPalaceKey)
    : null;
  const targetSpec = topicFocus.active && topicFocus.targetPalaceKey
    ? SECTOR_SPEC.find((s) => s.key === topicFocus.targetPalaceKey)
    : null;

  const [selfX, selfY] = selfSpec ? polar(R_INNER + 16, selfSpec.angleDeg) : [CX, CY];
  const [targetX, targetY] = targetSpec ? polar(R_INNER + 16, targetSpec.angleDeg) : [CX, CY];

  return (
    <div className="qimen-compass-stage" role="region" aria-label="奇门后天八卦方位圆盘" data-ju-key={juText}>
      <svg
        viewBox="0 0 560 560"
        className="qimen-compass-svg"
        role="img"
        aria-label={`奇门后天八卦圆盘：${juText}`}
      >
        {/* 外圈精密刻度装饰 */}
        <circle cx={CX} cy={CY} r={R_OUTER} className="qimen-compass-ring-outer" />
        <circle cx={CX} cy={CY} r={R_DIR} className="qimen-compass-ring-hairline" />
        <circle cx={CX} cy={CY} r={R_MID} className="qimen-compass-ring-hairline" />
        <circle cx={CX} cy={CY} r={R_INNER} className="qimen-compass-ring-inner" />

        {/* 8 方位扇区（局数变化时以弹性旋盘过渡） */}
        <g key={juSpinEpoch} className={juSpinEpoch > 0 ? "qimen-compass-rotator is-spinning" : "qimen-compass-rotator"}>
        {SECTOR_SPEC.map((spec) => {
          const item = byKey.get(spec.key);
          if (!item) return null;

          const startDeg = spec.angleDeg - 22.5;
          const endDeg = spec.angleDeg + 22.5;
          const isSelected = selectedPalace === spec.key;
          const isSelf = topicFocus.active && topicFocus.selfPalaceKey === spec.key;
          const isTarget = topicFocus.active && topicFocus.targetPalaceKey === spec.key;
          const isAux = topicFocus.active && topicFocus.auxPalaceKeys.includes(spec.key);
          const isDimmed = topicFocus.active && !isSelf && !isTarget && !isAux && !isSelected;

          const doorTone = DOOR_META[item.men]?.type || "neutral";
          const godTxt = useShort ? SHORT_GOD[item.shen] || item.shen : item.shen;
          const starTxt = useShort ? SHORT_STAR[item.xing] || item.xing : item.xing;
          const doorTxt = useShort ? SHORT_DOOR[item.men] || item.men : item.men;
          const roles = topicFocus.rolesByPalace[spec.key] || [];

          const [dirX, dirY] = polar((R_OUTER + R_DIR) / 2, spec.angleDeg);
          const [outerX, outerY] = polar(206, spec.angleDeg);
          const [midX, midY] = polar(158, spec.angleDeg);
          const [stemX, stemY] = polar(124, spec.angleDeg);
          const [roleX, roleY] = polar(105, spec.angleDeg);
          const structuralMarks = [
            item.isZF ? "符" : "",
            item.isZS ? "使" : "",
            item.isMa ? "马" : "",
            item.isKong ? "○空" : "",
          ]
            .filter(Boolean)
            .join(" ");
          const primaryRole = roles[0];

          const groupCls = [
            "qimen-compass-sector",
            isSelected ? "is-selected" : "",
            isSelf ? "is-focus-self" : "",
            isTarget ? "is-focus-target" : "",
            isDimmed ? "is-dimmed" : "",
            item.isKong ? "is-kong" : "",
          ]
            .filter(Boolean)
            .join(" ");

          return (
            <g
              key={spec.key}
              className={groupCls}
              role="button"
              tabIndex={0}
              aria-label={`${item.pm.name}（${spec.dirLabel}）：${item.shen} ${item.xing} ${item.men} 天${item.tian} 地${item.di}`}
              aria-pressed={isSelected}
              onClick={() => {
                haptic("selection");
                onSelectPalace(spec.key);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  haptic("selection");
                  onSelectPalace(spec.key);
                }
              }}
            >
              <path d={sectorPath(R_INNER, R_OUTER, startDeg, endDeg)} className="qimen-compass-wedge" />
              <path
                d={sectorPath(R_DIR, R_OUTER, startDeg, endDeg)}
                className={`qimen-compass-dir-arc is-door-${doorTone}`}
              />

              {/* 方位 + 宫名 */}
              <text x={dirX} y={dirY} className="qimen-compass-dir-lbl" textAnchor="middle" dominantBaseline="central">
                {spec.dirLabel}·{spec.numLabel}
              </text>

              {/* 外环：八神 + 符/使/空/马（与用神徽章严格分层，零碰撞） */}
              <text
                x={outerX}
                y={structuralMarks ? outerY - 7 : outerY}
                className="qimen-compass-god"
                textAnchor="middle"
                dominantBaseline="central"
              >
                {godTxt || "—"}
              </text>
              {structuralMarks ? (
                <text x={outerX} y={outerY + 8} className="qimen-compass-badges" textAnchor="middle" dominantBaseline="central">
                  {structuralMarks}
                </text>
              ) : null}

              {/* 中环：九星 + 八门 */}
              <text x={midX} y={midY - 8} className="qimen-compass-star" textAnchor="middle" dominantBaseline="central">
                {starTxt || "—"}
              </text>
              <text
                x={midX}
                y={midY + 9}
                className={`qimen-compass-door is-${doorTone}${item.menPo ? " is-menpo" : ""}`}
                textAnchor="middle"
                dominantBaseline="central"
              >
                {doorTxt || "—"}
              </text>

              {/* 内环：天盘 / 地盘奇仪 + 独立用神焦点徽章 */}
              <text x={stemX} y={stemY} className="qimen-compass-stems" textAnchor="middle" dominantBaseline="central">
                <tspan className={item.jiXing ? "is-jixing" : item.ruMu ? "is-rumu" : ""}>{item.tian || "—"}</tspan>
                <tspan className="qimen-compass-stem-slash">/</tspan>
                <tspan className="qimen-compass-di">{item.di || "—"}</tspan>
              </text>
              {primaryRole ? (
                <g className={`qimen-compass-role is-${primaryRole.tone}`}>
                  <rect
                    x={roleX - 24}
                    y={roleY - 7}
                    width={48}
                    height={14}
                    rx={4}
                    className="qimen-compass-role-bg"
                  />
                  <text x={roleX} y={roleY} className="qimen-compass-role-txt" textAnchor="middle" dominantBaseline="central">
                    {primaryRole.label}
                  </text>
                </g>
              ) : null}
            </g>
          );
        })}
        </g>

        {/* 用神主客生克连线（当两个不同外宫被聚焦时） */}
        {selfSpec && targetSpec && selfSpec.key !== targetSpec.key && (
          <g className="qimen-compass-link-layer" pointerEvents="none">
            <line
              x1={selfX}
              y1={selfY}
              x2={targetX}
              y2={targetY}
              className={`qimen-compass-relation-line is-${topicFocus.relation?.tone || "neutral"}`}
            />
            <circle cx={selfX} cy={selfY} r={4.5} className="qimen-compass-node-self" />
            <circle cx={targetX} cy={targetY} r={4.5} className="qimen-compass-node-target" />
          </g>
        )}

        {/* 中央太极定盘眼（可点击查看中五宫） */}
        <g
          className={`qimen-compass-hub${selectedPalace === "中" ? " is-selected" : ""}`}
          role="button"
          tabIndex={0}
          aria-label={`中五宫定盘局眼：${juText}`}
          onClick={() => {
            haptic("selection");
            onSelectPalace("中");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              haptic("selection");
              onSelectPalace("中");
            }
          }}
        >
          <circle cx={CX} cy={CY} r={R_INNER - 4} className="qimen-compass-hub-bg" />
          <text x={CX} y={CY - 22} className="qimen-compass-hub-ju" textAnchor="middle" dominantBaseline="central">
            {juText}
          </text>
          <text x={CX} y={CY + 4} className="qimen-compass-hub-meta" textAnchor="middle" dominantBaseline="central">
            符:{zhiFuText} · 使:{zhiShiText}
          </text>
          <text x={CX} y={CY + 24} className="qimen-compass-hub-sub" textAnchor="middle" dominantBaseline="central">
            {globalAlerts.length > 0
              ? globalAlerts.map((a) => a.label).join(" · ")
              : topicFocus.relation
                ? topicFocus.relation.relationTag
                : "上南下北 · 左东右西"}
          </text>
        </g>
      </svg>
    </div>
  );
};
