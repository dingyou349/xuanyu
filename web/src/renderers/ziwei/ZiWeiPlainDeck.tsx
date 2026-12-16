import React, { useMemo } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DI_ZI,
  type ZiWeiChartData,
  type ZiWeiHouseData,
  type ZiWeiPattern,
} from "./ziweiConstants";
import type { SiHuaTable } from "./ziweiDisplayOverrides";
import type { LuckSelection } from "./ziweiLuck";
import {
  buildLifePortrait,
  buildPlainLuckOverview,
  HIGH_FREQ_PLAIN_PALACES,
  PALACE_PLAIN_GUIDE,
} from "./ziweiPlainGuide";
import { ZiWeiPlainAskTab, ZiWeiPlainFortuneTab } from "./ZiWeiPlainFortuneAskTabs";
import { ZiWeiPlainPortraitTab } from "./ZiWeiPlainPortraitTab";
import { ZiWeiPlainTrineTab } from "./ZiWeiPlainTrineTab";
import {
  ZiWeiStarInspectorCard,
  type SelectedZiWeiStar,
} from "./ZiWeiStarInspectorCard";

export type ZiWeiPlainTab = "portrait" | "trine" | "fortune" | "ask";

export interface ZiWeiPlainDeckProps {
  chartData: ZiWeiChartData;
  houseByZi: Map<number, ZiWeiHouseData>;
  selectedZi: number;
  onSelectZi: (ziIdx: number) => void;
  sangheDuiGong: { dui: number; san1: number; san2: number };
  birthYearGan: string;
  sihuaTable: SiHuaTable;
  patterns: ZiWeiPattern[];
  luckSel: LuckSelection;
  onAlignToday: () => void;
  onOpenProLuck: () => void;
  selectedStar: SelectedZiWeiStar | null;
  onSelectStar: (star: SelectedZiWeiStar | null) => void;
  activeTab: ZiWeiPlainTab;
  onTabChange: (tab: ZiWeiPlainTab) => void;
  onAskAi: (prompt: string) => void;
  houseNameByZi?: Map<number, string>;
  backendHouseSummary?: string | null;
}

export const ZiWeiPlainDeck: React.FC<ZiWeiPlainDeckProps> = ({
  chartData,
  houseByZi,
  selectedZi,
  onSelectZi,
  sangheDuiGong,
  birthYearGan,
  sihuaTable,
  patterns,
  luckSel,
  onAlignToday,
  onOpenProLuck,
  selectedStar,
  onSelectStar,
  activeTab,
  onTabChange,
  onAskAi,
  houseNameByZi,
  backendHouseSummary,
}) => {
  const portrait = useMemo(
    () => buildLifePortrait(chartData, houseByZi, birthYearGan, sihuaTable),
    [chartData, houseByZi, birthYearGan, sihuaTable],
  );

  const luckOverview = useMemo(
    () => buildPlainLuckOverview(chartData, luckSel, sihuaTable),
    [chartData, luckSel, sihuaTable],
  );

  const opportunityHighlights = useMemo(
    () => luckOverview.highlights.filter((item) => item.kind === "opportunity"),
    [luckOverview.highlights],
  );
  const cautionHighlights = useMemo(
    () => luckOverview.highlights.filter((item) => item.kind === "caution"),
    [luckOverview.highlights],
  );

  const quickPalacePills = useMemo(() => {
    return HIGH_FREQ_PLAIN_PALACES.map((item) => {
      let matchedZi = -1;
      let matchedName = item.shortTitle;
      for (const [zi, house] of houseByZi.entries()) {
        const displayName = houseNameByZi?.get(zi) || house.name || "";
        if (item.palaceNames.includes(displayName) || item.palaceNames.includes(house.name)) {
          matchedZi = zi;
          const trimmed = displayName.replace(/[宫宮]$/, "");
          matchedName = trimmed.length >= 2 ? trimmed : displayName || item.shortTitle;
          break;
        }
      }
      return {
        ...item,
        zi: matchedZi,
        displayShort: matchedName,
      };
    }).filter((entry) => entry.zi >= 0);
  }, [houseByZi, houseNameByZi]);

  const currentHouse = houseByZi.get(selectedZi);
  const currentPalaceName =
    houseNameByZi?.get(selectedZi) || currentHouse?.name || `${DI_ZI[selectedZi]}宫`;
  const currentGuide = PALACE_PLAIN_GUIDE[currentPalaceName] || {
    domain: "人生宫位",
    focus: "点击星曜可查看单星性格与吉凶提示。",
    questionHint: "适合结合三方四正综合观察",
  };

  const trinePalaces = [
    { role: "本宫", zi: selectedZi },
    { role: "对宫", zi: sangheDuiGong.dui },
    { role: "三合", zi: sangheDuiGong.san1 },
    { role: "三合", zi: sangheDuiGong.san2 },
  ].map((entry) => {
    const h = houseByZi.get(entry.zi);
    return {
      ...entry,
      name: houseNameByZi?.get(entry.zi) || h?.name || `${DI_ZI[entry.zi]}宫`,
      ganzi: h?.ganzi || DI_ZI[entry.zi],
      starsMain: h?.starsMain || [],
    };
  });

  const luckContextText = luckSel.liunian
    ? `，结合${luckSel.daxian ? `${luckSel.daxian.ganzi}大限` : ""}${luckSel.liunian.year}年${luckSel.liunian.ganzi}流年`
    : luckSel.daxian
      ? `，结合${luckSel.daxian.ganzi}大限（${luckSel.daxian.start}~${luckSel.daxian.end}岁）`
      : "";

  return (
    <div className="ziwei-plain-deck" data-testid="ziwei-plain-deck">
      <Tabs
        value={activeTab}
        onValueChange={(next) => onTabChange(next as ZiWeiPlainTab)}
        className="ziwei-deck-tabs"
      >
        <div className="ziwei-deck-tablist-wrap">
          <TabsList variant="segmented" shape="rounded" fill className="ziwei-deck-tablist" aria-label="简明解读页签">
            <TabsTrigger value="portrait" className="ziwei-deck-tab">命宫画像</TabsTrigger>
            <TabsTrigger value="trine" className="ziwei-deck-tab">三方格局</TabsTrigger>
            <TabsTrigger value="fortune" className="ziwei-deck-tab">今年运势</TabsTrigger>
            <TabsTrigger value="ask" className="ziwei-deck-tab">问策解读</TabsTrigger>
          </TabsList>
        </div>

        <div className="ziwei-deck-body-stack">
          <div className="ziwei-deck-body-base ziwei-deck-scroll">
            <TabsContent value="portrait" className="ziwei-plain-pane">
              <ZiWeiPlainPortraitTab
                portrait={portrait}
                backendHouseSummary={backendHouseSummary}
                onSelectZi={onSelectZi}
                onSelectStar={onSelectStar}
              />
            </TabsContent>

            <TabsContent value="trine" className="ziwei-plain-pane">
              <ZiWeiPlainTrineTab
                quickPalacePills={quickPalacePills}
                selectedZi={selectedZi}
                onSelectZi={onSelectZi}
                currentHouse={currentHouse}
                currentPalaceName={currentPalaceName}
                currentGuide={currentGuide}
                trinePalaces={trinePalaces}
                patterns={patterns}
                luckContextText={luckContextText}
                onSelectStar={onSelectStar}
                onAskAi={onAskAi}
              />
            </TabsContent>

            <TabsContent value="fortune" className="ziwei-plain-pane">
              <ZiWeiPlainFortuneTab
                luckOverview={luckOverview}
                opportunityHighlights={opportunityHighlights}
                cautionHighlights={cautionHighlights}
                onAlignToday={onAlignToday}
                onOpenProLuck={onOpenProLuck}
                onSelectZi={onSelectZi}
              />
            </TabsContent>

            <TabsContent value="ask" className="ziwei-plain-pane">
              <ZiWeiPlainAskTab
                currentPalaceName={currentPalaceName}
                currentHouse={currentHouse}
                selectedZi={selectedZi}
                luckContextText={luckContextText}
                onAskAi={onAskAi}
              />
            </TabsContent>
          </div>

          {selectedStar && (
            <div className="ziwei-deck-inspector-layer">
              <ZiWeiStarInspectorCard
                star={selectedStar}
                mode="plain"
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
