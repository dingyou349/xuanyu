import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import React from "react";
import type { ZiWeiChartData, ZiWeiHouseData } from "./ziweiConstants";
import type { SiHuaTable } from "./ziweiDisplayOverrides";
import type { LuckSelection } from "./ziweiLuck";
import { ZiWeiLuckPanel } from "./ZiWeiLuckPanel";
import { ZiWeiPatternPanel } from "./ZiWeiPatternPanel";
import type { ZiWeiPatternResult } from "./ziweiPatterns";
import { ZiWeiRulePanel } from "./ZiWeiRulePanel";
import { ZiWeiSideDock, type ZiWeiLimitItem } from "./ZiWeiSideDock";
import {
  ZiWeiStarInspectorCard,
  type SelectedZiWeiStar,
} from "./ZiWeiStarInspectorCard";
import { SIHUA_SCHOOL_LABELS } from "./ziweiStudioHelpers";

export type ZiWeiProTab = "info" | "luck" | "patterns" | "rules";

export interface ZiWeiStudioProDeckProps {
  rightTab: ZiWeiProTab;
  onRightTabChange: (tab: ZiWeiProTab) => void;
  chartName?: string;
  chartWithDisplayHouses: ZiWeiChartData;
  displayCurrentHouse?: ZiWeiHouseData;
  displayHouseByZi: Map<number, ZiWeiHouseData>;
  limitsList: ZiWeiLimitItem[];
  selectedLimitIdx: number | null;
  onSelectLimit: (limitIdx: number, ziIdx: number) => void;
  onResetLimit: () => void;
  sangheDuiGong: { dui: number; san1: number; san2: number };
  onSelectZiDirect: (ziIdx: number) => void;
  onSelectZi: (ziIdx: number) => void;
  getStarHuaBadges: (
    starName: string,
    houseGanzi: string,
  ) => { type: string; isSelf?: boolean }[];
  activeSiHuaMap: SiHuaTable;
  sihuaSchool: string;
  birthYearGan: string;
  luckSel: LuckSelection;
  onLuckChange: (next: LuckSelection) => void;
  onHighlightHouse: (houseIdx: number) => void;
  selectedHouseIndex: number;
  overlayExtras: Record<string, unknown>;
  onAlignToday: () => void;
  detectedPatternsList: ZiWeiPatternResult[];
  selectedStar: SelectedZiWeiStar | null;
  onSelectStar: (star: SelectedZiWeiStar | null) => void;
  onAskAi: (prompt: string) => void;
}

export const ZiWeiStudioProDeck: React.FC<ZiWeiStudioProDeckProps> = ({
  rightTab,
  onRightTabChange,
  chartName,
  chartWithDisplayHouses,
  displayCurrentHouse,
  displayHouseByZi,
  limitsList,
  selectedLimitIdx,
  onSelectLimit,
  onResetLimit,
  sangheDuiGong,
  onSelectZiDirect,
  onSelectZi,
  getStarHuaBadges,
  activeSiHuaMap,
  sihuaSchool,
  birthYearGan,
  luckSel,
  onLuckChange,
  onHighlightHouse,
  selectedHouseIndex,
  overlayExtras,
  onAlignToday,
  detectedPatternsList,
  selectedStar,
  onSelectStar,
  onAskAi,
}) => {
  return (
    <div className="ziwei-pro-deck" data-testid="ziwei-pro-deck">
      <Tabs
        className="xuanyu-ziwei-tabs-container ziwei-pro-tabs"
        value={rightTab}
        onValueChange={(value) => {
          if (typeof value === "string") onRightTabChange(value as ZiWeiProTab);
        }}
      >
        <div className="ziwei-deck-tablist-wrap">
          <TabsList
            variant="segmented"
            shape="rounded"
            fill
            activateOnFocus
            className="xuanyu-ziwei-nav-tabs ziwei-deck-tablist"
            aria-label="紫微判读分类"
          >
            {(
              [
                ["info", "宫位详表"],
                ["luck", "运限"],
                ["patterns", "格局"],
                ["rules", "资料参考"],
              ] as const
            ).map(([key, label]) => (
              <TabsTrigger
                key={key}
                value={key}
                className={`ziwei-nav-tab-btn ziwei-deck-tab ${rightTab === key ? "is-active" : ""}`}
              >
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        {/* 右舱内容叠层区：4 页签始终锚定顶端，读星卡叠在内容区上层且绝不遮挡左侧盘面 */}
        <div className="ziwei-deck-body-stack">
          <div className="ziwei-deck-body-base">
            {(["info", "luck", "patterns", "rules"] as const).map((key) => (
              <TabsContent
                key={key}
                value={key}
                keepMounted
                className="xuanyu-ziwei-tab-content ziwei-deck-scroll"
              >
                {rightTab === key && (
                  <>
                    {rightTab === "info" && (
                      <ZiWeiSideDock
                        name={chartName}
                        chartData={chartWithDisplayHouses}
                        currentHouse={displayCurrentHouse}
                        houseByZi={displayHouseByZi}
                        limitsList={limitsList}
                        selectedLimitIdx={selectedLimitIdx}
                        onSelectLimit={onSelectLimit}
                        onResetLimit={onResetLimit}
                        sangheDuiGong={sangheDuiGong}
                        onSelectZi={onSelectZiDirect}
                        getStarHuaBadges={getStarHuaBadges}
                        sihuaMap={activeSiHuaMap}
                        hideBasicCard={true}
                        onSelectStar={onSelectStar}
                      />
                    )}

                    {rightTab === "luck" && (
                      <ZiWeiLuckPanel
                        chart={chartWithDisplayHouses}
                        value={luckSel}
                        onChange={onLuckChange}
                        onHighlightHouse={onHighlightHouse}
                        highlightedHouse={selectedHouseIndex}
                        overlayExtras={overlayExtras}
                        onAlignToday={onAlignToday}
                        sihuaMap={activeSiHuaMap}
                      />
                    )}

                    {rightTab === "patterns" && (
                      <ZiWeiPatternPanel
                        patterns={detectedPatternsList}
                        chart={chartWithDisplayHouses}
                        onAskAi={onAskAi}
                      />
                    )}

                    {rightTab === "rules" && (
                      <ZiWeiRulePanel
                        sihuaMap={activeSiHuaMap}
                        sihuaSchoolLabel={SIHUA_SCHOOL_LABELS[sihuaSchool] || "通用飞星派"}
                        birthYearGan={birthYearGan}
                        houseByZi={displayHouseByZi}
                        onSelectZi={onSelectZi}
                      />
                    )}
                  </>
                )}
              </TabsContent>
            ))}
          </div>

          {selectedStar && (
            <div className="ziwei-deck-inspector-layer">
              <ZiWeiStarInspectorCard
                star={selectedStar}
                mode="pro"
                onClose={() => onSelectStar(null)}
                onAskAi={onAskAi}
              />
            </div>
          )}
        </div>
      </Tabs>
    </div>
  );
};
