import React from "react";
import type { ZiWeiChartData, ZiWeiHouseData } from "./ziweiConstants";
import type { SiHuaTable } from "./ziweiDisplayOverrides";
import {
  ZiWeiSideDockBasicCards,
  ZiWeiSideDockPatternsCard,
} from "./ZiWeiSideDockBasicCards";
import { ZiWeiSideDockPalaceCard } from "./ZiWeiSideDockPalaceCard";
import type { SelectedZiWeiStar } from "./ZiWeiStarInspectorCard";

export interface ZiWeiLimitItem {
  originalIndex: number;
  ziIndex: number;
  name: string;
  ganzi: string;
  direction?: [number, number];
}

export interface ZiWeiSideDockProps {
  chartData: ZiWeiChartData;
  /** 盘名（基本信息姓名行）。 */
  name?: string;
  currentHouse?: ZiWeiHouseData;
  houseByZi: Map<number, ZiWeiHouseData>;
  limitsList: ZiWeiLimitItem[];
  selectedLimitIdx: number | null;
  onSelectLimit: (limitIdx: number, ziIdx: number) => void;
  onResetLimit: () => void;
  sangheDuiGong: { dui: number; san1: number; san2: number };
  onSelectZi: (ziIdx: number) => void;
  getStarHuaBadges: (
    starName: string,
    houseGanzi: string,
  ) => { type: string; isSelf?: boolean }[];
  sihuaMap?: SiHuaTable;
  /** 工作台模式隐藏与中宫重复的基本信息大卡与大限矩阵，首屏直呈选中宫位详析。 */
  hideBasicCard?: boolean;
  /** 点击右栏任意星曜联动停靠读星卡。 */
  onSelectStar?: (star: SelectedZiWeiStar) => void;
}

export const ZiWeiSideDock: React.FC<ZiWeiSideDockProps> = ({
  chartData,
  name,
  currentHouse,
  houseByZi,
  limitsList,
  selectedLimitIdx,
  onSelectLimit,
  onResetLimit,
  sangheDuiGong,
  onSelectZi,
  getStarHuaBadges,
  sihuaMap,
  hideBasicCard = false,
  onSelectStar,
}) => {
  return (
    <div className="ziwei-side-dock">
      <ZiWeiSideDockBasicCards
        chartData={chartData}
        name={name}
        limitsList={limitsList}
        selectedLimitIdx={selectedLimitIdx}
        onSelectLimit={onSelectLimit}
        onResetLimit={onResetLimit}
        hideBasicCard={hideBasicCard}
      />

      {currentHouse && (
        <ZiWeiSideDockPalaceCard
          currentHouse={currentHouse}
          houseByZi={houseByZi}
          sangheDuiGong={sangheDuiGong}
          onSelectZi={onSelectZi}
          getStarHuaBadges={getStarHuaBadges}
          sihuaMap={sihuaMap}
          onSelectStar={onSelectStar}
        />
      )}

      <ZiWeiSideDockPatternsCard chartData={chartData} />
    </div>
  );
};
