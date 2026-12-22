import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDismissOnOutsidePointer } from "@/hooks/useDismissOnOutsidePointer";
import { Button as ShadcnButton } from "@/components/ui/button";
import { HolographicLayers, useHolographicMotion } from "@/components/ui/holographic-surface";
import {
  DI_ZI,
  SI_HUA_MAP,
  SI_HUA_NAMES,
  ZI_GRID_POS,
  type ZiWeiChartData,
  type ZiWeiHouseData,
} from "./ziweiConstants";
import { ZiWeiCenterPalace } from "./ZiWeiCenterPalace";
import { ZiWeiIndicatorLines, type ZiWeiFlightLine } from "./ZiWeiIndicatorLines";
import { ZiWeiPalaceBody } from "./ZiWeiPalaceBody";
import { ZiWeiStarPopover } from "./ZiWeiStarPopover";
import type { SelectedZiWeiStar } from "./ZiWeiStarInspectorCard";
import type { SiHuaTable } from "./ziweiDisplayOverrides";
import type { ZiWeiBorrowedStar, ZiWeiStarHoverProps } from "./ziweiTypes";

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
  chartType?: 0 | 1;
  centerContent?: "clean" | "bazi" | "full";
  getDayHuaBadge?: (starName: string) => string | null;
  overlayMarksByZi?: Map<number, { text: string; color: string; slot: number }[]>;
  borrowedByZi?: Map<number, ZiWeiBorrowedStar[]>;
  houseNameByZi?: Map<number, string>;
  resolveStarLight?: (starName: string, branch: string, current?: string) => string | undefined;
  plainMode?: boolean;
  onSelectStar?: (star: SelectedZiWeiStar) => void;
}

const PALACE_RENDER_ORDER = [5, 6, 7, 8, 4, 9, 3, 10, 2, 1, 0, 11] as const;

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
  centerContent = "full",
  getDayHuaBadge,
  resolveStarLight,
  overlayMarksByZi,
  borrowedByZi,
  houseNameByZi,
  plainMode = false,
  onSelectStar,
}) => {
  const matrixRef = useRef<HTMLDivElement>(null);
  useHolographicMotion(matrixRef, "material");

  const [hoveredZi, setHoveredZi] = useState<number | null>(null);
  const focusZi = hoveredZi ?? selectedZi;
  const focusRelations = useMemo(
    () =>
      hoveredZi !== null
        ? {
            dui: (hoveredZi + 6) % 12,
            san1: (hoveredZi + 4) % 12,
            san2: (hoveredZi + 8) % 12,
          }
        : sangheDuiGong,
    [hoveredZi, sangheDuiGong],
  );

  const sihuaFlight = useMemo(() => {
    const table = sihuaMap || SI_HUA_MAP;
    const sourceHouse = houseByZi.get(focusZi);
    const sourceGan = sourceHouse?.ganzi?.charAt(0) || "";
    const row = sourceGan ? table[sourceGan] : undefined;
    const byZi = new Map<number, { hua: string; star: string; isSelf: boolean }[]>();
    const lines: ZiWeiFlightLine[] = [];
    const starKeys = new Set<string>();
    if (!row || !sourceHouse) {
      return { sourceGan, sourceName: sourceHouse?.name || "", byZi, lines, starKeys };
    }
    row.forEach((starName, huaIdx) => {
      const hua = SI_HUA_NAMES[huaIdx];
      if (!starName || !hua) return;
      for (let z = 0; z < 12; z += 1) {
        const target = houseByZi.get(z);
        if (!target) continue;
        const stars = [...(target.starsMain || []), ...(target.starsAssist || [])];
        if (stars.some((st) => st?.name === starName)) {
          const list = byZi.get(z) || [];
          list.push({ hua, star: starName, isSelf: z === focusZi });
          byZi.set(z, list);
          lines.push({ from: focusZi, to: z, hua, star: starName });
          starKeys.add(`${z}:${starName}`);
        }
      }
    });
    return { sourceGan, sourceName: sourceHouse.name || DI_ZI[focusZi], byZi, lines, starKeys };
  }, [houseByZi, focusZi, sihuaMap]);

  const starLightOf = (star: { name: string; starlight?: string }, ziIdx: number) =>
    resolveStarLight?.(star.name, DI_ZI[ziIdx], star.starlight) ?? star.starlight;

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
    closeTimer.current = setTimeout(() => {
      closeTimer.current = null;
      setHoveredStar(null);
    }, 200);
  };
  useEffect(() => () => { if (closeTimer.current !== null) clearTimeout(closeTimer.current); }, []);
  useEffect(() => {
    if (!showTips) {
      cancelClose();
      setHoveredStar(null);
    }
  }, [showTips]);
  useEffect(() => {
    if (!hoveredStar) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        cancelClose();
        setHoveredStar(null);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [Boolean(hoveredStar)]);

  const dismissHoveredStar = useCallback(() => {
    cancelClose();
    setHoveredStar(null);
  }, []);
  useDismissOnOutsidePointer(Boolean(hoveredStar), dismissHoveredStar, [
    ".ziwei-star-hover-popover",
    "[data-touch-tooltip-trigger]",
  ]);

  const getStarHoverProps = (
    starName: string,
    starlight?: string,
    houseName?: string,
    houseGanzi?: string,
    houseBranch?: string,
    sihuaBadges?: { type: string; isSelf?: boolean }[],
    luckHua?: { hua: string },
    extra?: { ziIdx?: number; systemTag?: string; mergedSystems?: string[] },
  ): ZiWeiStarHoverProps => {
    if (!showTips) return {};
    if (onSelectStar) {
      return {
        "data-star-interactive": "true",
        title: `${starName}${starlight ? `（${starlight}）` : ""}${extra?.systemTag ? ` · ${extra.systemTag}` : ""}（点击查看释义）`,
        onClick: (e: React.MouseEvent) => {
          e.stopPropagation();
          if (typeof extra?.ziIdx === "number") onSelectZi(extra.ziIdx);
          onSelectStar({
            starName,
            starlight,
            houseName: houseName || "",
            houseGanzi: houseGanzi || "",
            houseBranch: houseBranch || "",
            sihuaBadges,
            luckHua,
            systemTag: extra?.systemTag,
            mergedSystems: extra?.mergedSystems,
          });
        },
      };
    }
    const buildPayload = (e: React.MouseEvent) => {
      const bounds = e.currentTarget.getBoundingClientRect();
      const hasPoint = e.clientX !== 0 || e.clientY !== 0;
      return {
        starName,
        starlight,
        houseName: houseName || "",
        houseGanzi: houseGanzi || "",
        houseBranch: houseBranch || "",
        sihuaBadges,
        luckHua,
        pos: {
          x: hasPoint ? e.clientX : bounds.left + bounds.width / 2,
          y: hasPoint ? e.clientY : bounds.top + bounds.height / 2,
        },
      };
    };
    return {
      "data-touch-tooltip-trigger": "true",
      onMouseEnter: (e: React.MouseEvent) => {
        cancelClose();
        setHoveredStar(buildPayload(e));
      },
      onMouseMove: (e: React.MouseEvent) => {
        setHoveredStar((prev) => (prev ? { ...prev, pos: { x: e.clientX, y: e.clientY } } : null));
      },
      onMouseLeave: scheduleClose,
      onClick: (e: React.MouseEvent) => {
        cancelClose();
        const next = buildPayload(e);
        setHoveredStar((prev) =>
          prev && prev.starName === next.starName && prev.houseBranch === next.houseBranch ? null : next,
        );
      },
    };
  };

  const sanheMode = chartType === 0;
  const visibleHuaBadges = (
    starName: string,
    houseGanzi: string,
    isLifeHouse: boolean,
    isSelectedHouse: boolean,
  ) =>
    getStarHuaBadges(starName, houseGanzi).filter((b) => {
      if (sanheMode && b.isSelf) return false;
      if (!showMingSihua && isLifeHouse && !b.isSelf) return false;
      if (!zihuaAlways && b.isSelf && !isSelectedHouse) return false;
      return true;
    });

  const dayHuaOf = (starName: string): string | null =>
    !sanheMode && showDaySihua ? getDayHuaBadge?.(starName) || null : null;

  return (
    <div
      className={`ziwei-grid-matrix-wrapper ${mobileHidden ? "mobile-hidden" : ""}`}
      data-chart-type={chartType}
    >
      <div
        ref={matrixRef}
        className={`ziwei-square-matrix ${hoveredZi !== null ? "is-hover-focusing" : ""}`.trim()}
        onMouseLeave={() => setHoveredZi(null)}
      >
        <ZiWeiIndicatorLines
          houses={houseByZi}
          selectedZi={selectedZi}
          hoveredZi={hoveredZi}
          relations={sangheDuiGong}
          chartType={chartType}
          showOpposite={showSfszLine}
          sihuaMap={sihuaMap}
          houseNameByZi={houseNameByZi}
          flightTargets={sihuaFlight.lines}
          plainMode={plainMode}
        />

        {PALACE_RENDER_ORDER.map((ziIdx) => {
          const h = houseByZi.get(ziIdx);
          if (!h) return null;
          const isSelected = selectedZi === ziIdx;
          const isHovered = hoveredZi === ziIdx;
          const isFocusOrigin = focusZi === ziIdx;
          const isDui = focusRelations.dui === ziIdx;
          const isSanHe = focusRelations.san1 === ziIdx || focusRelations.san2 === ziIdx;
          const isLuckMing = luckMingIndex !== null && luckMingIndex === ziIdx;
          const palaceFlights = sihuaFlight.byZi.get(ziIdx) || [];
          const hasFlight = palaceFlights.length > 0;
          const isCalm = !(isFocusOrigin || isDui || isSanHe) && !hasFlight;
          const pos = ZI_GRID_POS[ziIdx];
          const houseLabel = houseNameByZi?.get(ziIdx) || h.name;

          return (
            <ShadcnButton
              unstyled
              render={<div />}
              nativeButton={false}
              key={`palace-${ziIdx}`}
              className={`ziwei-house-cell xy-holographic-card ${plainMode ? "is-plain-cell" : ""} ${
                isSelected ? "selected-palace" : ""
              } ${isHovered ? "hovered-palace" : ""} ${isDui ? "duigong-palace" : ""} ${
                isSanHe ? "sanhe-palace" : ""
              } ${isLuckMing ? "is-luck-ming" : ""} ${hasFlight && !plainMode ? "has-sihua-flight" : ""} ${
                isCalm ? "is-palace-calm" : ""
              }`.trim()}
              style={{ gridRow: pos.row + 1, gridColumn: pos.col + 1 }}
              onMouseEnter={() => setHoveredZi(ziIdx)}
              onMouseLeave={() => setHoveredZi((prev) => (prev === ziIdx ? null : prev))}
              onClick={() => onSelectZi(ziIdx)}
              aria-pressed={isSelected}
              aria-label={`${houseLabel}，地支${DI_ZI[ziIdx]}`}
            >
              <HolographicLayers />
              <ZiWeiPalaceBody
                house={h}
                ziIdx={ziIdx}
                houseLabel={houseLabel}
                isSelected={isSelected}
                selectedLimitIdx={selectedLimitIdx}
                birthYearGan={birthYearGan}
                plainMode={plainMode}
                showOthers={showOthers}
                showSmall={showSmall}
                showStarLight={showStarLight}
                showLaiyin={showLaiyin}
                showBodyPalace={showBodyPalace}
                sixEvilBlack={sixEvilBlack}
                showYearAges={showYearAges}
                showXiaoxianAges={showXiaoxianAges}
                luckLabelLayers={luckLabelLayers}
                activeLuckSihua={activeLuckSihua}
                overlayMarks={overlayMarksByZi?.get(ziIdx)}
                borrowed={borrowedByZi?.get(ziIdx)}
                palaceFlights={palaceFlights}
                flightSourceGan={sihuaFlight.sourceGan}
                flightSourceName={sihuaFlight.sourceName}
                flightStarKeys={sihuaFlight.starKeys}
                visibleHuaBadges={visibleHuaBadges}
                dayHuaOf={dayHuaOf}
                starLightOf={starLightOf}
                getStarHoverProps={getStarHoverProps}
              />
            </ShadcnButton>
          );
        })}

        <ZiWeiCenterPalace
          chartData={chartData}
          currentHouse={currentHouse}
          houseByZi={houseByZi}
          sangheDuiGong={sangheDuiGong}
          centerContent={centerContent}
          onSelectZi={onSelectZi}
          birthYearGan={birthYearGan}
          sihuaMap={sihuaMap}
          linesFocusing={hoveredZi !== null}
        />
      </div>

      {!onSelectStar && showTips && hoveredStar && (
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
