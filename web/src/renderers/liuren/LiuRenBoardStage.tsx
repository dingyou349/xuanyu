import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { buildLiurenWorkbenchPan } from "../../platform/liureng/workbench";
import { getXun, ZiList } from "../../platform/liureng/LRConst.js";
import { DA_GE_META } from "../../platform/zeri/liurengMainCore.js";
import {
  branchRelationTag,
  PAN_STYLE_PLAIN,
  shortJiangName,
  wuxingOf,
} from "./liurenPlainCopy";

type Course = ReturnType<typeof buildLiurenWorkbenchPan>;

const GANS = Array.from("甲乙丙丁戊己庚辛壬癸");

const SQUARE_HOUSES = [
  { zhi: "巳", row: 1, col: 1 },
  { zhi: "午", row: 1, col: 2 },
  { zhi: "未", row: 1, col: 3 },
  { zhi: "申", row: 1, col: 4 },
  { zhi: "酉", row: 2, col: 4 },
  { zhi: "戌", row: 3, col: 4 },
  { zhi: "亥", row: 4, col: 4 },
  { zhi: "子", row: 4, col: 3 },
  { zhi: "丑", row: 4, col: 2 },
  { zhi: "寅", row: 4, col: 1 },
  { zhi: "卯", row: 3, col: 1 },
  { zhi: "辰", row: 2, col: 1 },
] as const;

export interface LiuRenBoardStageProps {
  course: Course;
  style: "square" | "circle";
  viewMode: "plain" | "pro";
  selectedBranch: string;
  wuxingTint: boolean;
  showGroundBranch: boolean;
  onSelectBranch: (branch: string) => void;
}

export function LiuRenBoardStage({
  course,
  style,
  viewMode,
  selectedBranch,
  wuxingTint,
  showGroundBranch,
  onSelectBranch,
}: LiuRenBoardStageProps) {
  const { layout, sanChuan, meta, panels } = course;
  const xun: string[] = useMemo(
    () => getXun(meta.dayGanZi[0], meta.dayGanZi[1]) || [],
    [meta.dayGanZi],
  );
  const xunKongBranches: string[] = useMemo(
    () => (ZiList as string[]).filter((z) => !xun.includes(z)),
    [xun],
  );
  const dunOf = (zhi: string) => {
    const index = xun.indexOf(zhi);
    return index >= 0 ? GANS[index] : "◎";
  };

  const sanChuanBranches: string[] = panels?.context?.sanChuanBranches || [];
  const panStyleName: string = panels?.context?.panStyle?.name || "";
  const xunHead: string = panels?.context?.xunHeadGanZi || (xun[0] ? `甲${xun[0]}` : "");
  const yiMa: string = panels?.context?.yiMaBranches?.[0] || "";
  const luBranch: string = useMemo(() => {
    const dayGan = meta.dayGanZi?.[0] || "";
    const map: Record<string, string> = {
      甲: "寅", 乙: "卯", 丙: "巳", 丁: "午", 戊: "巳",
      己: "午", 庚: "申", 辛: "酉", 壬: "亥", 癸: "子",
    };
    return map[dayGan] || "";
  }, [meta.dayGanZi]);

  const dageLead = panels?.dage?.[0];
  const dageMeta = dageLead?.key
    ? (DA_GE_META as Record<string, { highlight?: string; summary?: string }>)[dageLead.key]
    : undefined;
  const plainHeadline =
    dageMeta?.highlight ||
    (panStyleName && PAN_STYLE_PLAIN[panStyleName]) ||
    "点击任一宫位、四课或三传，即时查看神将古义与简明精判。";

  const heavenIndex = useMemo(() => {
    const down = layout.downZi as string[];
    const hIdx = down.indexOf(meta.hourZhi);
    const yIdx = down.indexOf(meta.yue);
    return hIdx >= 0 && yIdx >= 0 ? ((hIdx - yIdx) % 12 + 12) % 12 : 0;
  }, [layout.downZi, meta.hourZhi, meta.yue]);
  const heavenDeg = heavenIndex * 30;
  const prevHeavenRef = useRef(heavenDeg);
  const [spinDelta, setSpinDelta] = useState(0);
  const [spinEpoch, setSpinEpoch] = useState(0);
  useEffect(() => {
    const prev = prevHeavenRef.current;
    if (prev !== heavenDeg) {
      const delta = ((heavenDeg - prev + 540) % 360) - 180;
      prevHeavenRef.current = heavenDeg;
      setSpinDelta(delta);
      setSpinEpoch((n) => n + 1);
    }
  }, [heavenDeg]);

  if (style === "circle") {
    const point = (radius: number, angle: number) => ({
      x: 190 + Math.cos((angle * Math.PI) / 180) * radius,
      y: 190 + Math.sin((angle * Math.PI) / 180) * radius,
    });
    const sector = (inner: number, outer: number, angle: number) => {
      const a = point(inner, angle - 15);
      const b = point(outer, angle - 15);
      const c = point(outer, angle + 15);
      const d = point(inner, angle + 15);
      return `M ${a.x} ${a.y} L ${b.x} ${b.y} A ${outer} ${outer} 0 0 1 ${c.x} ${c.y} L ${d.x} ${d.y} A ${inner} ${inner} 0 0 0 ${a.x} ${a.y} Z`;
    };
    const rings = [
      { name: "地盘", inner: 70, outer: 105, values: layout.downZi as string[] },
      { name: "天盘", inner: 105, outer: 141, values: layout.upZi as string[] },
      { name: "天将", inner: 141, outer: 177, values: layout.houseTianJiang as string[] },
    ];

    const spinStyle = { "--liuren-spin-from": `${-spinDelta}deg` } as CSSProperties;

    return (
      <div className="liuren-board-frame liuren-circle-frame" data-heaven-deg={heavenDeg}>
        <svg
          viewBox="0 0 380 380"
          role="group"
          aria-label="六壬圆形盘"
          className="liuren-astrolabe-svg"
        >
          {/* 外圈栻盘双边细环 */}
          <circle cx="190" cy="190" r="182" className="liuren-svg-bezel-outer" />
          <circle cx="190" cy="190" r="177" className="liuren-svg-bezel-inner" />
          <circle cx="190" cy="190" r="68" className="liuren-svg-center-disc" />

          <g key={spinEpoch} className={spinEpoch > 0 ? "liuren-heaven-rotator is-spinning" : "liuren-heaven-rotator"} style={spinStyle}>
          {(layout.downZi as string[]).map((ground, index) => {
            // 子在下、午在上；三环严格按地盘同位排布
            const angle = -90 + (index - 6) * 30;
            const branch: string = layout.upZi[index];
            const jiang: string = layout.houseTianJiang[index];
            const gan = dunOf(branch);
            const isSelected = Boolean(selectedBranch) && selectedBranch === branch;
            const relTag = selectedBranch ? branchRelationTag(selectedBranch, branch) : "";
            const isKong = xunKongBranches.includes(branch);
            const wx = wuxingOf(branch);

            return (
              <g
                key={ground}
                className={`liuren-circle-wedge${isSelected ? " is-selected" : ""}${relTag ? " is-related" : ""}`}
                role="button"
                aria-pressed={isSelected}
                aria-label={`地盘${ground}，天盘${branch}，天将${jiang}，遁干${gan === "◎" ? "旬空" : gan}`}
                tabIndex={0}
                onClick={() => onSelectBranch(branch)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelectBranch(branch);
                  }
                }}
              >
                {rings.map((ring) => {
                  const value = ring.values[index];
                  const highlighted =
                    ring.name === "地盘"
                      ? value === meta.hourZhi
                      : ring.name === "天盘" && value === meta.yue;
                  const labelPoint = point((ring.inner + ring.outer) / 2, angle);
                  return (
                    <g
                      key={ring.name}
                      data-ring={ring.name}
                      data-branch={value}
                      data-highlight={String(highlighted)}
                      data-kong={ring.name === "天盘" && isKong ? "true" : undefined}
                    >
                      <path d={sector(ring.inner, ring.outer, angle)} className="liuren-circle-segment" />
                      {ring.name === "天将" ? (
                        Array.from(value).map((char, charIndex, chars) => {
                          // 巳午未申酉戌(5..10) 顺时针即「左→右 / 上→下」；亥子丑寅卯辰(11,0..4) 反号同理
                          const dir = index >= 5 && index <= 10 ? 1 : -1;
                          const p = point(
                            (ring.inner + ring.outer) / 2,
                            angle + dir * (charIndex - (chars.length - 1) / 2) * 7.8,
                          );
                          return (
                            <text key={charIndex} x={p.x} y={p.y} className="liuren-circle-jiang">
                              {char}
                            </text>
                          );
                        })
                      ) : (
                        <text
                          x={labelPoint.x}
                          y={labelPoint.y}
                          className={ring.name === "天盘" ? "liuren-circle-tian" : "liuren-circle-di"}
                          data-wx={ring.name === "天盘" && wuxingTint && wx ? wx : undefined}
                        >
                          {value}
                        </text>
                      )}
                    </g>
                  );
                })}
                {isKong && (() => {
                  const kp = point(133, angle + 10);
                  return <text x={kp.x} y={kp.y} className="liuren-circle-kong-mark">◎</text>;
                })()}
              </g>
            );
          })}
          </g>

          {/* 中庭朱印与核心课式 */}
          <text x="190" y="160" textAnchor="middle" className="liuren-svg-center-day">
            {meta.dayGanZi}日 · {meta.yue}将加{meta.hourZhi}
          </text>
          <rect x="148" y="171" width="84" height="26" rx="4" className="liuren-svg-center-seal-box" />
          <text x="190" y="185" textAnchor="middle" className="liuren-svg-center-seal-text">
            {sanChuan.name}
          </text>
          {panStyleName && (
            <text x="190" y="214" textAnchor="middle" className="liuren-svg-center-style">
              {panStyleName}
            </text>
          )}
          <text x="190" y="232" textAnchor="middle" className="liuren-svg-center-sub">
            {meta.isDiurnal ? "昼占" : "夜占"} · 空{xunKongBranches.join("")}
          </text>
        </svg>
      </div>
    );
  }

  return (
    <div className="liuren-board-frame liuren-square-frame" role="region" aria-label="六壬方盘" data-heaven-deg={heavenDeg}>
      <div className="liuren-square-grid" aria-label="天地盘">
        {SQUARE_HOUSES.map((h) => {
          const index = (layout.downZi as string[]).indexOf(h.zhi);
          const up: string = layout.upZi[index] || "";
          const jiang: string = layout.houseTianJiang[index] || "";
          const gan = dunOf(up);
          const isKong = gan === "◎";
          const isTime = h.zhi === meta.hourZhi;
          const isYue = up === meta.yue;
          const chuanIdx = sanChuanBranches.indexOf(up);
          const chuanLabel = chuanIdx === 0 ? "初" : chuanIdx === 1 ? "中" : chuanIdx === 2 ? "末" : "";
          const isBenMing = Boolean(meta.benmingZhi) && meta.benmingZhi === h.zhi;
          const isXingNian = Boolean(meta.xingnianZhi) && meta.xingnianZhi === h.zhi;
          const isMa = Boolean(yiMa) && yiMa === up;
          const isLu = Boolean(luBranch) && luBranch === up;
          const isSelected = Boolean(selectedBranch) && selectedBranch === up;
          const relTag = selectedBranch ? branchRelationTag(selectedBranch, up) : "";
          const wx = wuxingOf(up);

          return (
            <button
              key={h.zhi}
              type="button"
              style={{ gridRow: h.row, gridColumn: h.col }}
              className={[
                "liuren-palace",
                isTime ? "is-time" : "",
                isYue ? "is-yue" : "",
                isKong ? "is-kong" : "",
                chuanIdx >= 0 ? "is-chuan" : "",
                isSelected ? "is-selected" : "",
                relTag ? "is-related" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              aria-pressed={isSelected}
              aria-label={`地盘${h.zhi}，天盘${up}，天将${jiang}，遁干${isKong ? "旬空" : gan}`}
              onClick={() => onSelectBranch(up)}
            >
              {/* 顶行：天将 + 关键锚点 */}
              <div className="liuren-palace-top">
                <span className="liuren-palace-jiang" title={jiang}>
                  <span className="liuren-jiang-full">{jiang}</span>
                  <span className="liuren-jiang-short" aria-hidden="true">{shortJiangName(jiang)}</span>
                </span>
                <span className="liuren-palace-anchors">
                  {chuanLabel && <span className="liuren-anchor is-chuan">{chuanLabel}</span>}
                  {isYue && <span className="liuren-anchor is-yue">将</span>}
                  {isTime && <span className="liuren-anchor is-time">时</span>}
                  {isBenMing && <span className="liuren-anchor is-nian">命</span>}
                  {isXingNian && <span className="liuren-anchor is-nian">年</span>}
                  {relTag && <span className="liuren-anchor is-rel">{relTag}</span>}
                </span>
              </div>

              {/* 中央：天盘大字 */}
              <strong
                className="liuren-palace-up"
                data-wx={wuxingTint && wx ? wx : undefined}
              >
                {up}
              </strong>

              {/* 底行：左遁干/旬空 · 右地盘微标与禄马 */}
              <div className="liuren-palace-bottom">
                <span
                  className={`liuren-palace-dun${isKong ? " is-kong" : ""}`}
                  title={isKong ? "旬空" : `遁干 ${gan}`}
                >
                  {gan}
                </span>
                <span className="liuren-palace-sub-right">
                  {isLu && <span className="liuren-sub-mark">禄</span>}
                  {isMa && <span className="liuren-sub-mark">马</span>}
                  {showGroundBranch && (
                    <span className={`liuren-palace-down${isTime ? " is-time" : ""}`} title={`地盘 ${h.zhi}`}>
                      {h.zhi}
                    </span>
                  )}
                </span>
              </div>
            </button>
          );
        })}

        {/* 中宫 2×2 留韵中庭：朱砂课式印 + 核心纲领（绝不塞蚁字四课三传） */}
        <div className="liuren-atrium" style={{ gridRow: "2 / 4", gridColumn: "2 / 4" }}>
          <div className="liuren-atrium-seal-row">
            <span className="liuren-atrium-seal">{sanChuan.name}</span>
            {panStyleName && <span className="liuren-atrium-panstyle">{panStyleName}</span>}
          </div>

          <div className="liuren-atrium-facts">
            <div className="liuren-atrium-fact">
              <span>月将加时</span>
              <strong>{meta.yue}将加{meta.hourZhi}</strong>
            </div>
            <div className="liuren-atrium-fact">
              <span>{meta.isDiurnal ? "昼占贵人" : "夜占贵人"}</span>
              <strong>{layout.guizi || "—"}</strong>
            </div>
            <div className="liuren-atrium-fact">
              <span>
                <span className="liuren-fact-wide">旬首 · 旬空</span>
                <span className="liuren-fact-narrow">旬空</span>
              </span>
              <strong>
                <span className="liuren-fact-wide">{xunHead || "—"} · 空{xunKongBranches.join("") || "—"}</span>
                <span className="liuren-fact-narrow">{xunKongBranches.join("") || "—"}（{xunHead || "—"}）</span>
              </strong>
            </div>
            {(meta.benmingZhi || meta.xingnianZhi) ? (
              <div className="liuren-atrium-fact">
                <span>本命 · 行年</span>
                <strong>{meta.benmingZhi || "—"} · {meta.xingnianZhi || "—"}</strong>
              </div>
            ) : (
              <div className="liuren-atrium-fact">
                <span>日干支</span>
                <strong>{meta.dayGanZi}日</strong>
              </div>
            )}
          </div>

          {viewMode === "plain" && (
            <p className="liuren-atrium-summary">{plainHeadline}</p>
          )}
        </div>
      </div>
    </div>
  );
}
