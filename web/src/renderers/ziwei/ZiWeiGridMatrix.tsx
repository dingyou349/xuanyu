import React, { useEffect, useRef, useState } from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { HolographicLayers, useHolographicMotion } from "@/components/ui/holographic-surface";
import {
  DI_ZI,
  NA_YIN_MAP,
  SI_HUA_COLORS,
  ZI_GRID_POS,
  type ZiWeiChartData,
  type ZiWeiHouseData,
} from "./ziweiConstants";
import { ZiWeiCenterPalace } from "./ZiWeiCenterPalace";
import { ZiWeiIndicatorLines } from "./ZiWeiIndicatorLines";
import { ZiWeiStarPopover } from "./ZiWeiStarPopover";
import type { SiHuaTable } from "./ziweiDisplayOverrides";

const PALACE_SHORT_NAMES = [
  "命", "兄", "夫", "子", "财", "疾",
  "迁", "友", "官", "田", "福", "父"
];

export interface ZiWeiGridMatrixProps {
  chartData: ZiWeiChartData;
  houseByZi: Map<number, ZiWeiHouseData>;
  selectedZi: number;
  onSelectZi: (ziIdx: number) => void;
  selectedLimitIdx: number | null;
  sangheDuiGong: { dui: number; san1: number; san2: number };
  centerPos: { x: number; y: number };
  duiPos: { x: number; y: number };
  san1Pos: { x: number; y: number };
  san2Pos: { x: number; y: number };
  birthYearGan: string;
  getStarHuaBadges: (
    starName: string,
    houseGanzi: string,
  ) => { type: string; isSelf?: boolean }[];
  currentHouse?: ZiWeiHouseData;
  mobileHidden?: boolean;
  luckMingIndex?: number | null;
  luckLabelLayers?: { key: string; prefix: string; mingIndex: number }[];
  activeLuckSihua?: { star: string; hua: string; houseIndex: number }[];
  showTips?: boolean;
  showOthers?: boolean;
  showSmall?: boolean;
  showStarLight?: boolean;
  showLaiyin?: boolean;
  showBodyPalace?: boolean;
  showSfszLine?: boolean;
  sihuaMap?: SiHuaTable;
  sixEvilBlack?: boolean;
  showMingSihua?: boolean;
  showDaySihua?: boolean;
  zihuaAlways?: boolean;
  showYearAges?: boolean;
  showXiaoxianAges?: boolean;
  /**
   * 盘式显示分支（纯显示，不改安星）：
   * - 1 = 四化盘：显示宫干自化 / 日干四化徽标（受各开关控制）；
   * - 0 = 三合盘：可显示三方四正指示线，隐藏宫干自化与日干四化徽标。
   */
  chartType?: 0 | 1;
  centerContent?: "clean" | "bazi" | "full";
  /** 日干四化：按四柱日干返回该星曜的四化名（禄/权/科/忌），无则 null */
  getDayHuaBadge?: (starName: string) => string | null;
  /**
   * 流派叠层（显示层后处理，见 `ziweiOverlayState.ts`）：
   * - `overlayMarksByZi`：气数位/太岁入卦/活盘太极点角标；
   * - `borrowedByZi`：中州借宫——空宫借对宫正曜（半透明）；
   * - `houseNameByZi`：活盘重排后的人事宫名。
   */
  overlayMarksByZi?: Map<number, { text: string; color: string; slot: number }[]>;
  borrowedByZi?: Map<number, any[]>;
  houseNameByZi?: Map<number, string>;
  /** 庙旺亮度源覆盖：只改显示，缺项回落到本盘原值。 */
  resolveStarLight?: (starName: string, branch: string, current?: string) => string | undefined;
}

export const ZiWeiGridMatrix: React.FC<ZiWeiGridMatrixProps> = ({
  chartData,
  houseByZi,
  selectedZi,
  onSelectZi,
  selectedLimitIdx,
  sangheDuiGong,
  birthYearGan,
  getStarHuaBadges,
  currentHouse,
  mobileHidden = false,
  luckMingIndex = null,
  luckLabelLayers = [],
  activeLuckSihua = [],
  showTips = true,
  showOthers = true,
  showSmall = true,
  showStarLight = true,
  showLaiyin = true,
  showBodyPalace = true,
  showSfszLine = true,
  sihuaMap,
  sixEvilBlack = false,
  showMingSihua = true,
  showDaySihua = false,
  zihuaAlways = true,
  showYearAges = true,
  showXiaoxianAges = true,
  chartType = 1,
  // 默认 full 保持既有调用方（ZiWeiSquareBoard 等不传该参）的中宫全量渲染不变
  centerContent = "full",
  getDayHuaBadge,
  resolveStarLight,
  overlayMarksByZi,
  borrowedByZi,
  houseNameByZi,
}) => {
  const matrixRef = useRef<HTMLDivElement>(null);
  useHolographicMotion(matrixRef, "material");

  const starLightOf = (star: { name: string; starlight?: string }, ziIdx: number) =>
    resolveStarLight?.(star.name, DI_ZI[ziIdx], star.starlight) ?? star.starlight;
  // 鼠标悬浮星曜提示框状态
  const [hoveredStar, setHoveredStar] = useState<{
    starName: string;
    starlight?: string;
    houseName: string;
    houseGanzi: string;
    houseBranch: string;
    sihuaBadges?: { type: string; isSelf?: boolean }[];
    luckHua?: { hua: string };
    pos: { x: number; y: number };
  } | null>(null);

  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelClose = () => {
    if (closeTimer.current !== null) clearTimeout(closeTimer.current);
    closeTimer.current = null;
  };
  const scheduleClose = () => {
    cancelClose();
    closeTimer.current = setTimeout(() => { closeTimer.current = null; setHoveredStar(null); }, 200);
  };
  useEffect(() => () => { if (closeTimer.current !== null) clearTimeout(closeTimer.current); }, []);
  useEffect(() => {
    if (!showTips) { cancelClose(); setHoveredStar(null); }
  }, [showTips]);
  useEffect(() => {
    if (!hoveredStar) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { cancelClose(); setHoveredStar(null); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [!!hoveredStar]);

  const getStarHoverProps = (
    starName: string,
    starlight?: string,
    houseName?: string,
    houseGanzi?: string,
    houseBranch?: string,
    sihuaBadges?: { type: string; isSelf?: boolean }[],
    luckHua?: { hua: string }
  ) => {
    if (!showTips) return {};
    return {
      onMouseEnter: (e: React.MouseEvent) => {
        cancelClose();
        setHoveredStar({
          starName,
          starlight,
          houseName: houseName || "",
          houseGanzi: houseGanzi || "",
          houseBranch: houseBranch || "",
          sihuaBadges,
          luckHua,
          pos: { x: e.clientX, y: e.clientY },
        });
      },
      onMouseMove: (e: React.MouseEvent) => {
        setHoveredStar((prev) =>
          prev ? { ...prev, pos: { x: e.clientX, y: e.clientY } } : null
        );
      },
      onMouseLeave: scheduleClose,
    };
  };
  // 四化徽标过滤：
  // - showMingSihua 关闭时命宫不再显示"生年四化"徽标（宫干自化不受影响）；
  // - zihuaAlways 关闭时宫干自化徽标仅在选中宫位显示。
  const sanheMode = chartType === 0;
  const visibleHuaBadges = (
    starName: string,
    houseGanzi: string,
    isLifeHouse: boolean,
    isSelectedHouse: boolean,
  ) =>
    getStarHuaBadges(starName, houseGanzi).filter((b) => {
      // 三合盘不叠宫干自化徽标（自化属四化/飞星盘显示层）。
      if (sanheMode && b.isSelf) return false;
      if (!showMingSihua && isLifeHouse && !b.isSelf) return false;
      if (!zihuaAlways && b.isSelf && !isSelectedHouse) return false;
      return true;
    });

  // 日干四化徽标（按真实四柱日干推算；三合盘隐藏，开关关闭时也不参与渲染）
  const dayHuaOf = (starName: string): string | null =>
    !sanheMode && showDaySihua ? getDayHuaBadge?.(starName) || null : null;

  return (
    <div
      className={`ziwei-grid-matrix-wrapper ${mobileHidden ? "mobile-hidden" : ""}`}
      data-chart-type={chartType}
    >
      <div ref={matrixRef} className="ziwei-square-matrix">
        <ZiWeiIndicatorLines houses={houseByZi} selectedZi={selectedZi} relations={sangheDuiGong}
          chartType={chartType} showOpposite={showSfszLine} sihuaMap={sihuaMap} houseNameByZi={houseNameByZi} />

        {/* 12 个地支固定宫位渲染 */}
        {[5, 6, 7, 8, 4, 9, 3, 10, 2, 1, 0, 11].map((ziIdx) => {
          const h = houseByZi.get(ziIdx);
          if (!h) return null;
          const isSelected = selectedZi === ziIdx;
          const isDui = sangheDuiGong.dui === ziIdx;
          const isSanHe =
            sangheDuiGong.san1 === ziIdx || sangheDuiGong.san2 === ziIdx;
          const isLuckMing = luckMingIndex !== null && luckMingIndex === ziIdx;
          const pos = ZI_GRID_POS[ziIdx];

          const gridStyle: React.CSSProperties = {
            gridRow: pos.row + 1,
            gridColumn: pos.col + 1,
          };

          const nayin = NA_YIN_MAP[h.ganzi] || "";
          const isLaiYing =
            h.ganzi?.charAt(0) === birthYearGan && ziIdx !== 0 && ziIdx !== 1;
          const overlayMarks = overlayMarksByZi?.get(ziIdx);
          const borrowed = borrowedByZi?.get(ziIdx);
          // 活盘开启且已设太极点时按重排后的人事宫名显示（星曜与地支不动）。
          const houseLabel = houseNameByZi?.get(ziIdx) || h.name;

          // 计算当前宫位在各激活运限层下的动态角色 (如: 运命, 运财, 年命, 月财)
          const dynamicRoles: { tag: string; key: string }[] = [];
          if (luckLabelLayers.length > 0) {
            luckLabelLayers.forEach((layer) => {
              const diff = (ziIdx - layer.mingIndex + 12) % 12;
              const shortRole = PALACE_SHORT_NAMES[diff];
              if (shortRole) {
                dynamicRoles.push({
                  tag: `${layer.prefix}${shortRole}`,
                  key: layer.key,
                });
              }
            });
          }

          return (
            <ShadcnButton unstyled render={<div />} nativeButton={false}
              key={`palace-${ziIdx}`}
              className={`ziwei-house-cell xy-holographic-card ${isSelected ? "selected-palace" : ""} ${
                isDui ? "duigong-palace" : ""
              } ${isSanHe ? "sanhe-palace" : ""} ${isLuckMing ? "is-luck-ming" : ""}`}
              style={gridStyle}
              onClick={() => onSelectZi(ziIdx)}
              aria-pressed={isSelected}
              aria-label={`${houseNameByZi?.get(ziIdx) || h.name}，地支${DI_ZI[ziIdx]}`}
            >
              <HolographicLayers />
              {/* 角标状态徽章 (身宫 / 来因 / 命宫) */}
              <div className="cell-top-badges">
                {showBodyPalace && h.isBody && (
                  <span className="badge-chip body-badge">身宫</span>
                )}
                {showLaiyin && isLaiYing && (
                  <span className="badge-chip laiying-badge">来因</span>
                )}
                {h.isLife && <span className="badge-chip life-badge">命宫</span>}
                {isLuckMing && (
                  <span className="badge-chip luck-badge">运命</span>
                )}
              </div>

              {/* 流派叠层角标（气数位 / 太岁入卦 / 活盘太极点） */}
              {overlayMarks && overlayMarks.length > 0 && (
                <div className="cell-overlay-tags">
                  {overlayMarks
                    .slice()
                    .sort((a, b) => a.slot - b.slot)
                    .map((mark, mIdx) => (
                      <span
                        key={`ov-${mIdx}`}
                        className="overlay-corner-tag"
                        style={{ color: mark.color, borderColor: mark.color }}
                        title={mark.text}
                      >
                        {mark.text}
                      </span>
                    ))}
                </div>
              )}

              {/* 宫内星曜区 (主星加粗高亮 + 四化徽章 + 自化箭头) */}
              <div className="cell-stars-area">
                {/* 14 主星 */}
                {Array.isArray(h.starsMain) &&
                  h.starsMain.map((star, sIdx) => {
                    const badges = visibleHuaBadges(star.name, h.ganzi, Boolean(h.isLife), isSelected);
                    const dayHua = dayHuaOf(star.name);
                    // 检查是否有当前激活层级的运限四化落在本星曜上
                    const luckHua = activeLuckSihua.find(
                      (lh) => lh.star === star.name && lh.houseIndex === ziIdx
                    );
                    return (
                      <div
                        key={`m-${sIdx}`}
                        className="star-col main-star"
                        {...getStarHoverProps(
                          star.name,
                          starLightOf(star, ziIdx),
                          h.name,
                          h.ganzi,
                          DI_ZI[ziIdx],
                          badges,
                          luckHua ? { hua: luckHua.hua } : undefined
                        )}
                      >
                        <span className="star-name">{star.name}</span>
                        {showStarLight && starLightOf(star, ziIdx) && (
                          <span className="star-light">{starLightOf(star, ziIdx)}</span>
                        )}
                        {badges.map((b, bIdx) => (
                          <span
                            key={`b-${bIdx}`}
                            className={`sihua-badge ${b.isSelf ? "self-sihua" : ""}`}
                            data-hua-kind={b.isSelf ? "self" : "born"}
                            data-hua-type={b.type}
                            style={{
                              backgroundColor: SI_HUA_COLORS[b.type]?.bg,
                              color: SI_HUA_COLORS[b.type]?.text,
                            }}
                          >
                            {b.type}
                            {b.isSelf && <small className="self-arrow">↷</small>}
                          </span>
                        ))}
                        {dayHua && (
                          <span
                            className="sihua-badge day-sihua"
                            data-hua-kind="day"
                            data-hua-type={dayHua}
                            title={`日干化${dayHua}`}
                            style={{
                              backgroundColor: SI_HUA_COLORS[dayHua]?.bg,
                              color: SI_HUA_COLORS[dayHua]?.text,
                            }}
                          >
                            {dayHua}
                          </span>
                        )}
                        {luckHua && (
                          <span
                            className="sihua-badge luck-sihua"
                            style={{
                              backgroundColor: SI_HUA_COLORS[luckHua.hua]?.bg,
                              color: SI_HUA_COLORS[luckHua.hua]?.text,
                            }}
                            title={`运限化${luckHua.hua}`}
                          >
                            运{luckHua.hua}
                          </span>
                        )}
                      </div>
                    );
                  })}

                {/* 辅星与六煞 */}
                {Array.isArray(h.starsAssist) &&
                  h.starsAssist.map((star, sIdx) => {
                    const badges = visibleHuaBadges(star.name, h.ganzi, Boolean(h.isLife), isSelected);
                    const dayHua = dayHuaOf(star.name);
                    const luckHua = activeLuckSihua.find(
                      (lh) => lh.star === star.name && lh.houseIndex === ziIdx
                    );
                    return (
                      <div
                        key={`a-${sIdx}`}
                        className="star-col assist-star"
                        {...getStarHoverProps(
                          star.name,
                          starLightOf(star, ziIdx),
                          h.name,
                          h.ganzi,
                          DI_ZI[ziIdx],
                          badges,
                          luckHua ? { hua: luckHua.hua } : undefined
                        )}
                      >
                        <span className="star-name">{star.name}</span>
                        {badges.map((b, bIdx) => (
                          <span
                            key={`b-${bIdx}`}
                            className={`sihua-badge ${b.isSelf ? "self-sihua" : ""}`}
                            data-hua-kind={b.isSelf ? "self" : "born"}
                            data-hua-type={b.type}
                            style={{
                              backgroundColor: SI_HUA_COLORS[b.type]?.bg,
                              color: SI_HUA_COLORS[b.type]?.text,
                            }}
                          >
                            {b.type}
                          </span>
                        ))}
                        {dayHua && (
                          <span
                            className="sihua-badge day-sihua"
                            data-hua-kind="day"
                            data-hua-type={dayHua}
                            title={`日干化${dayHua}`}
                            style={{
                              backgroundColor: SI_HUA_COLORS[dayHua]?.bg,
                              color: SI_HUA_COLORS[dayHua]?.text,
                            }}
                          >
                            {dayHua}
                          </span>
                        )}
                        {luckHua && (
                          <span
                            className="sihua-badge luck-sihua"
                            style={{
                              backgroundColor: SI_HUA_COLORS[luckHua.hua]?.bg,
                              color: SI_HUA_COLORS[luckHua.hua]?.text,
                            }}
                            title={`运限化${luckHua.hua}`}
                          >
                            运{luckHua.hua}
                          </span>
                        )}
                      </div>
                    );
                  })}

                {Array.isArray(h.starsEvil) &&
                  h.starsEvil.map((star, sIdx) => (
                    <div
                      key={`e-${sIdx}`}
                      className={`star-col evil-star ${sixEvilBlack ? "six-evil-black" : ""}`}
                      {...getStarHoverProps(
                        star.name,
                        starLightOf(star, ziIdx),
                        h.name,
                        h.ganzi,
                        DI_ZI[ziIdx]
                      )}
                    >
                      <span className="star-name">{star.name}</span>
                    </div>
                  ))}

                {/* 中州借宫：空宫借对宫十四正曜（半透明，与参考端 drawBorrowedStars 同款） */}
                {borrowed && borrowed.length > 0 && (
                  <div className="cell-borrowed-stars">
                    借：{borrowed.map((s: any) => String(s.name || "").replace(/^副/, "")).join(" ")}
                  </div>
                )}

                {/* 杂曜与神煞 */}
                {showOthers &&
                  Array.isArray(h.starsOthersGood) &&
                  h.starsOthersGood.slice(0, 3).map((star, sIdx) => (
                    <div
                      key={`og-${sIdx}`}
                      className="star-col small-star"
                      {...getStarHoverProps(
                        star.name,
                        starLightOf(star, ziIdx),
                        h.name,
                        h.ganzi,
                        DI_ZI[ziIdx]
                      )}
                    >
                      <span className="star-name">{star.name}</span>
                    </div>
                  ))}

                {showOthers &&
                  Array.isArray(h.starsOthersBad) &&
                  h.starsOthersBad.slice(0, 3).map((star, sIdx) => (
                    <div
                      key={`ob-${sIdx}`}
                      className="star-col evil-star"
                      {...getStarHoverProps(
                        star.name,
                        starLightOf(star, ziIdx),
                        h.name,
                        h.ganzi,
                        DI_ZI[ziIdx]
                      )}
                    >
                      <span className="star-name">{star.name}</span>
                    </div>
                  ))}

                {showSmall &&
                  Array.isArray(h.starsSmall) &&
                  h.starsSmall.slice(0, 4).map((star, sIdx) => (
                    <div
                      key={`sm-${sIdx}`}
                      className="star-col small-star"
                      {...getStarHoverProps(
                        star.name,
                        starLightOf(star, ziIdx),
                        h.name,
                        h.ganzi,
                        DI_ZI[ziIdx]
                      )}
                    >
                      <span className="star-name">{star.name}</span>
                    </div>
                  ))}
              </div>

              {/* 动态运限重叠角色标记 (如: 运命、年命、运财) */}
              {dynamicRoles.length > 0 && (
                <div className="cell-luck-roles-strip">
                  {dynamicRoles.map((dr, rIdx) => (
                    <span key={rIdx} className={`luck-role-chip ${dr.key}`}>
                      {dr.tag}
                    </span>
                  ))}
                </div>
              )}

              {/* 宫位底栏 Title 区域 (对齐 PC ZWHouse 底部 1/4) */}
              <div className="cell-bottom-bar">
                <div
                  className="bottom-col ganzi-col"
                  title={`纳音五行：${nayin}`}
                >
                  <span className="ganzi-text">{h.ganzi}</span>
                  <small className="nayin-text">{nayin}</small>
                </div>

                <div className="bottom-col limit-col">
                  {showYearAges && Array.isArray(h.direction) && (
                    <span className="limit-range">
                      {h.direction[0]}~{h.direction[1]}
                    </span>
                  )}
                  {showYearAges && Array.isArray(h.direction) && h.ganzi && (
                    <small className="limit-gz-tag">{h.ganzi}限</small>
                  )}
                  {showXiaoxianAges && Array.isArray(h.smallDirection) && h.smallDirection.length > 0 && (
                    <small
                      className="xiaoxian-age-tag"
                      title={`小限岁数：${h.smallDirection.join("、")}岁`}
                    >
                      {`${h.smallDirection.slice(0, 3).join("·")}岁`}
                    </small>
                  )}
                  {selectedLimitIdx !== null && (
                    <small className="limit-year-tag">运限</small>
                  )}
                </div>

                <div className="bottom-col name-col">
                  <strong className="house-name">{houseLabel}</strong>
                  {/* 长生十二神（引擎 house.phase 真实值，随「显示十二神」开关） */}
                  {showSmall && h.phase && (
                    <small className="changsheng-tag" title="长生十二神">
                      {h.phase}
                    </small>
                  )}
                </div>
              </div>
            </ShadcnButton>
          );
        })}

        {/* ================= 中宫区域 (占据网格 Row 2..3, Col 2..3) ================= */}
        <ZiWeiCenterPalace
          chartData={chartData}
          currentHouse={currentHouse}
          houseByZi={houseByZi}
          sangheDuiGong={sangheDuiGong}
          centerContent={centerContent}
        />
      </div>

      {/* 鼠标悬浮星曜提示视窗 */}
      {showTips && hoveredStar && (
        <ZiWeiStarPopover
          starName={hoveredStar.starName}
          starlight={hoveredStar.starlight}
          houseName={hoveredStar.houseName}
          houseGanzi={hoveredStar.houseGanzi}
          houseBranch={hoveredStar.houseBranch}
          sihuaBadges={hoveredStar.sihuaBadges}
          luckHua={hoveredStar.luckHua}
          pos={hoveredStar.pos}
          onMouseEnter={cancelClose}
          onMouseLeave={scheduleClose}
        />
      )}
    </div>
  );
};
