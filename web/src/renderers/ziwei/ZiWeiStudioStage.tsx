import React from "react";
import { TermTooltip } from "../../components/shared/TermTooltip";
import type { StudioViewMode } from "../../hooks/useStudioPreferences";
import type { ZiWeiChartData, ZiWeiHouseData } from "./ziweiConstants";
import type { SiHuaTable } from "./ziweiDisplayOverrides";
import { ZiWeiGridMatrix } from "./ZiWeiGridMatrix";
import type { LuckSelection } from "./ziweiLuck";
import { ZiWeiLuckStrip } from "./ZiWeiLuckStrip";
import { ZiWeiMobileCards } from "./ZiWeiMobileCards";
import { ZiWeiMobilePalacePeek } from "./ZiWeiMobilePalaceDrawer";
import type { ZiWeiOverlayState } from "./ziweiOverlayState";
import type { ZiWeiDisplayOptions } from "./ziweiSettingsConfig";
import type { SelectedZiWeiStar } from "./ZiWeiStarInspectorCard";

export interface ZiWeiStudioStageProps {
  phone: boolean;
  viewMode: StudioViewMode;
  zeriMode: boolean;
  quanshuHai?: boolean;
  boardFrameRef: React.RefObject<HTMLDivElement | null>;
  mobileBoardView: "grid" | "cards";
  chartWithDisplayHouses: ZiWeiChartData;
  displayHouseByZi: Map<number, ZiWeiHouseData>;
  displayCurrentHouse?: ZiWeiHouseData;
  normalizedHouseCount: number;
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
  luckMingIdx: number | null;
  activeLuckLabels: { key: string; prefix: string; mingIndex: number }[];
  activeLuckSihua: { star: string; hua: string; houseIndex: number }[];
  displayOptions: ZiWeiDisplayOptions;
  activeSiHuaMap: SiHuaTable;
  chartType: 0 | 1;
  getDayHuaBadge: (starName: string) => string | null;
  resolveStarLight: (starName: string, branch: string, current?: string) => string | undefined;
  overlayState: ZiWeiOverlayState;
  onSelectStar: (star: SelectedZiWeiStar) => void;
  onOpenMobilePalaceDetail: () => void;
  luckSel: LuckSelection;
  onLuckChange: (next: LuckSelection) => void;
  onAlignToday: () => void;
  onOpenFullLuck: () => void;
}

export const ZiWeiStudioStage: React.FC<ZiWeiStudioStageProps> = ({
  phone,
  viewMode,
  zeriMode,
  quanshuHai,
  boardFrameRef,
  mobileBoardView,
  chartWithDisplayHouses,
  displayHouseByZi,
  displayCurrentHouse,
  normalizedHouseCount,
  selectedZi,
  onSelectZi,
  selectedLimitIdx,
  sangheDuiGong,
  centerPos,
  duiPos,
  san1Pos,
  san2Pos,
  birthYearGan,
  getStarHuaBadges,
  luckMingIdx,
  activeLuckLabels,
  activeLuckSihua,
  displayOptions,
  activeSiHuaMap,
  chartType,
  getDayHuaBadge,
  resolveStarLight,
  overlayState,
  onSelectStar,
  onOpenMobilePalaceDetail,
  luckSel,
  onLuckChange,
  onAlignToday,
  onOpenFullLuck,
}) => {
  const termStripNode =
    viewMode === "plain" && !zeriMode ? (
      <div className="xy-studio-term-strip ziwei-term-strip-quiet" role="note" aria-label="紫微核心术语微注">
        <span className="xy-studio-term-strip-label">术语微注</span>
        <TermTooltip term="命宫身宫" domain="ziwei" mode={viewMode} />
        <span aria-hidden="true">·</span>
        <TermTooltip term="三方四正" domain="ziwei" mode={viewMode} />
        <span aria-hidden="true">·</span>
        <TermTooltip term="四化禄权科忌" domain="ziwei" mode={viewMode} />
        <span aria-hidden="true">·</span>
        <TermTooltip term="十二长生" domain="ziwei" mode={viewMode} />
        <span aria-hidden="true">·</span>
        <TermTooltip term="大限流年" domain="ziwei" mode={viewMode} />
      </div>
    ) : null;

  return (
    <div className="ziwei-board-stage-inner" tabIndex={phone ? undefined : 0}>
      {!phone && termStripNode}
      {quanshuHai && (
        <div className="ziwei-luck-notice" role="note" data-testid="ziwei-quanshu-hai-note">
          晚子时照《全书》：本盘生于 23 点段，安星按亥时（不换日）；四柱的时柱仍写子时。
        </div>
      )}
      <div ref={boardFrameRef} className="ziwei-board-frame" data-capture-chart-only>
        {phone && mobileBoardView === "cards" ? (
          <ZiWeiMobileCards
            chartData={chartWithDisplayHouses}
            selectedZi={selectedZi}
            onSelectZi={onSelectZi}
            mobileView="cards"
            overlayMarksByZi={overlayState.marksByZi}
            borrowedByZi={overlayState.borrowedByZi}
            houseNameByZi={overlayState.houseNameByZi}
            getStarHuaBadges={getStarHuaBadges}
            luckLabelLayers={activeLuckLabels}
            onSelectStar={onSelectStar}
          />
        ) : (
          <ZiWeiGridMatrix
            chartData={chartWithDisplayHouses}
            houseByZi={displayHouseByZi}
            selectedZi={selectedZi}
            onSelectZi={onSelectZi}
            selectedLimitIdx={selectedLimitIdx}
            sangheDuiGong={sangheDuiGong}
            centerPos={centerPos}
            duiPos={duiPos}
            san1Pos={san1Pos}
            san2Pos={san2Pos}
            birthYearGan={birthYearGan}
            getStarHuaBadges={getStarHuaBadges}
            currentHouse={displayCurrentHouse}
            luckMingIndex={luckMingIdx}
            luckLabelLayers={activeLuckLabels}
            activeLuckSihua={activeLuckSihua}
            showTips={displayOptions.showTips !== false}
            showOthers={displayOptions.showOthers}
            showSmall={displayOptions.showSmall}
            showStarLight={displayOptions.showStarLight}
            showLaiyin={displayOptions.showLaiyin}
            showBodyPalace={displayOptions.showBodyPalace}
            showSfszLine={displayOptions.showSfszLine}
            sihuaMap={activeSiHuaMap}
            sixEvilBlack={displayOptions.sixEvilBlack}
            showMingSihua={displayOptions.showMingSihua}
            showDaySihua={displayOptions.showDaySihua}
            zihuaAlways={displayOptions.zihuaAlways}
            showYearAges={displayOptions.showYearAges}
            showXiaoxianAges={displayOptions.showXiaoxianAges}
            chartType={chartType}
            centerContent={displayOptions.centerContent}
            getDayHuaBadge={getDayHuaBadge}
            resolveStarLight={resolveStarLight}
            overlayMarksByZi={overlayState.marksByZi}
            borrowedByZi={overlayState.borrowedByZi}
            houseNameByZi={overlayState.houseNameByZi}
            plainMode={viewMode === "plain"}
            onSelectStar={onSelectStar}
          />
        )}
      </div>

      {phone && termStripNode}

      {phone && mobileBoardView === "grid" && displayCurrentHouse && (
        <ZiWeiMobilePalacePeek
          currentHouse={displayCurrentHouse}
          onOpen={onOpenMobilePalaceDetail}
        />
      )}

      {!zeriMode && normalizedHouseCount > 0 && (
        <ZiWeiLuckStrip
          chart={chartWithDisplayHouses}
          value={luckSel}
          onChange={onLuckChange}
          onAlignToday={onAlignToday}
          onOpenFullLuck={onOpenFullLuck}
        />
      )}
    </div>
  );
};
