import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AstroInfoDeckProps,
  formatHouseSystemName,
  type AstroInfoDeckTab,
} from "../deck/astroDeckConstants";
import { DeckInfoTab } from "../deck/DeckInfoTab";
import { useOnlyRulerExaltReception } from "../astroSettings/astroInfoDisplayStore";
import { DeckAspectsTab } from "../deck/DeckAspectsTab";
import { DeckPlanetsTab } from "../deck/DeckPlanetsTab";
import { DeckClassicalTab } from "../deck/DeckClassicalTab";
import { DeckPossibilitiesTab } from "../deck/DeckPossibilitiesTab";
import { DeckPatternsTab } from "../deck/DeckPatternsTab";
import { DeckTabBar } from "../deck/DeckTabBar";
import { AstroEgyptDecanPanel } from "../astroEgypt/AstroEgyptDecanPanel";
import { ChartNotePanel } from "../../components/workbench/ChartNotePanel";
import { AstroChartDetails } from "../deck/AstroChartDetails";
import { saveAstroSnapshotForChart } from "../../ai/original/astro/astroSnapshotPersist";
import type { Chart } from "../../types";
import { DeckInterpretTab } from "./AstroDeckInterpretTab";
import { buildAstroInfoDeckData } from "./astroInfoDeckModel";
import { extractAstroEnvelope } from "./astroTypes";
import "../deck/astro-natal-deck.css";

export type { AstroInfoDeckProps };
export { formatHouseSystemName, DeckInterpretTab };

function InfoDeckPanel({
  value,
  active,
  withTabs,
  preserve = false,
  scrollEgypt = true,
  children,
}: {
  value: AstroInfoDeckTab;
  active: boolean;
  withTabs: boolean;
  preserve?: boolean;
  scrollEgypt?: boolean;
  children: ReactNode;
}) {
  if (!withTabs && !preserve) return active ? <>{children}</> : null;
  return (
    <TabsContent
      unstyled
      keepMounted
      value={value}
      className="info-deck-panel"
      {...(!withTabs ? { role: "presentation" as const, tabIndex: -1 } : {})}
      style={
        !withTabs
          ? { display: active ? "contents" : "none" }
          : value === "egypt" && scrollEgypt
            ? { overflowY: "auto" }
            : undefined
      }
    >
      {active || preserve ? children : null}
    </TabsContent>
  );
}

const PRIMARY_KEYS: readonly AstroInfoDeckTab[] = ["info", "aspects", "planets", "classical", "details"];

export function AstroInfoDeck({
  chartData,
  settings,
  natalLayout = false,
  footer,
  persistNatalSnapshot = true,
  referenceTabsOnly = false,
  hideEgyptTab = false,
  hideTabBar = false,
  showPlanetLots = true,
  initialTab = "info",
  onTabChange,
  initialEgyptState,
  onEgyptStateChange,
  singleRowTabs = false,
  activePlanetId = null,
  onSelectPlanet,
  onHoverPlanet,
  activeAspectPair = null,
  onSelectAspectPair,
  onHoverAspectPair,
}: AstroInfoDeckProps) {
  const [tab, setTab] = useState(initialTab);
  const [egyptVisited, setEgyptVisited] = useState(initialTab === "egypt");
  const scrollBody = useRef<HTMLDivElement>(null);
  const selectTab = (next: typeof tab) => {
    if (next === "egypt") setEgyptVisited(true);
    if (next !== tab && scrollBody.current) scrollBody.current.scrollTop = 0;
    setTab(next);
    onTabChange?.(next);
  };
  const [monomoiriaSystem, setMonomoiriaSystem] = useState<"chaldean" | "triplicity">("chaldean");
  const onlyRulerExalt = useOnlyRulerExaltReception();

  useEffect(() => {
    const { chart } = extractAstroEnvelope(chartData);
    if (!persistNatalSnapshot || !Array.isArray(chart.objects) || !chart.objects.length) return;
    saveAstroSnapshotForChart(chartData as Parameters<typeof saveAstroSnapshotForChart>[0], { tab: "info" });
  }, [chartData, persistNatalSnapshot]);

  const deckData = buildAstroInfoDeckData(chartData, onlyRulerExalt);

  const panels = (
    <>
      <InfoDeckPanel value="info" active={tab === "info"} withTabs={!hideTabBar}>
        <DeckInfoTab
          chartData={chartData}
          referenceLayout={referenceTabsOnly}
          natalLayout={natalLayout}
          params={deckData.params}
          zodiacal={deckData.zodiacal}
          hsys={deckData.hsys}
          dayerStar={deckData.dayerStar}
          timerStar={deckData.timerStar}
          ascLord={deckData.ascLord}
          houses={deckData.houses}
          planets={deckData.planets}
          mutualList={deckData.mutualList}
          receptionList={deckData.receptionList}
          surroundItems={deckData.surroundItems}
        />
      </InfoDeckPanel>

      <InfoDeckPanel value="aspects" active={tab === "aspects"} withTabs={!hideTabBar}>
        <DeckAspectsTab
          chartData={chartData}
          sectionIndex={natalLayout}
          visibleStars={settings?.visibleStars}
          visibleLots={settings?.visibleLots}
          allExact={deckData.allExact}
          allApp={deckData.allApp}
          allSep={deckData.allSep}
          activeAspectPair={activeAspectPair}
          onSelectAspectPair={onSelectAspectPair}
          onHoverAspectPair={onHoverAspectPair}
        />
      </InfoDeckPanel>

      <InfoDeckPanel value="planets" active={tab === "planets"} withTabs={!hideTabBar}>
        <DeckPlanetsTab
          planets={deckData.planets}
          chartData={chartData}
          showLots={showPlanetLots}
          compactEntries={natalLayout}
          activePlanetId={activePlanetId}
          onSelectPlanet={onSelectPlanet}
          onHoverPlanet={onHoverPlanet}
        />
      </InfoDeckPanel>

      <InfoDeckPanel value="classical" active={tab === "classical"} withTabs={!hideTabBar}>
        <DeckClassicalTab
          mutualList={deckData.mutualList}
          receptionList={deckData.receptionList}
          surroundItems={deckData.surroundItems}
          parallelItems={deckData.parallelItems}
          antisciaItems={deckData.antisciaItems}
          visibleStars={settings?.visibleStars}
          monomoiriaSystem={monomoiriaSystem}
          setMonomoiriaSystem={setMonomoiriaSystem}
          chartData={chartData}
          referenceLayout={referenceTabsOnly}
          sectionIndex={natalLayout}
        />
      </InfoDeckPanel>

      <InfoDeckPanel value="possibilities" active={tab === "possibilities"} withTabs={!hideTabBar}>
        <DeckPossibilitiesTab chartData={chartData} />
      </InfoDeckPanel>

      <InfoDeckPanel value="patterns" active={tab === "patterns"} withTabs={!hideTabBar}>
        <DeckPatternsTab
          elements={deckData.elements}
          modalities={deckData.modalities}
          chartData={chartData}
          referenceLayout={referenceTabsOnly}
        />
      </InfoDeckPanel>

      <InfoDeckPanel
        value="egypt"
        active={tab === "egypt"}
        withTabs={!hideTabBar && !hideEgyptTab}
        preserve={egyptVisited}
        scrollEgypt={!natalLayout}
      >
        {egyptVisited && (
          <AstroEgyptDecanPanel
            chartData={chartData}
            referenceLayout={referenceTabsOnly}
            active={tab === "egypt"}
            initialState={initialEgyptState}
            onStateChange={onEgyptStateChange}
          />
        )}
      </InfoDeckPanel>

      {persistNatalSnapshot && (
        <InfoDeckPanel value="details" active={tab === "details"} withTabs={!hideTabBar}>
          <AstroChartDetails chartData={chartData} />
        </InfoDeckPanel>
      )}

      <InfoDeckPanel value="interpret" active={tab === "interpret"} withTabs={!hideTabBar && !referenceTabsOnly}>
        <DeckInterpretTab chartData={chartData} />
      </InfoDeckPanel>

      <InfoDeckPanel value="note" active={tab === "note"} withTabs={!hideTabBar && !referenceTabsOnly}>
        <ChartNotePanel
          chart={chartData as Chart}
          mode="notes"
          hash={typeof window !== "undefined" ? window.location.pathname : ""}
        />
      </InfoDeckPanel>

      <InfoDeckPanel value="memo" active={tab === "memo"} withTabs={!hideTabBar && !referenceTabsOnly}>
        <ChartNotePanel chart={chartData as Chart} mode="memo" />
      </InfoDeckPanel>
    </>
  );

  const items: { key: AstroInfoDeckTab; label: string }[] = [
    { key: "info", label: "信息" },
    { key: "aspects", label: "相位" },
    { key: "planets", label: "行星" },
    { key: "classical", label: "古典" },
    { key: "possibilities", label: "可能性" },
    { key: "patterns", label: "格局" },
  ];
  if (!hideEgyptTab) items.push({ key: "egypt", label: "埃及" });
  if (persistNatalSnapshot) items.push({ key: "details", label: "细节" });
  if (!referenceTabsOnly) {
    items.push({ key: "interpret", label: "解读" }, { key: "note", label: "笔记" }, { key: "memo", label: "批注" });
  }

  const primaryItems = singleRowTabs ? items.filter((item) => PRIMARY_KEYS.includes(item.key)) : items;
  const overflowItems = singleRowTabs ? items.filter((item) => !PRIMARY_KEYS.includes(item.key)) : [];
  const activeOverflow = overflowItems.find((item) => item.key === tab);

  return (
    <Tabs
      unstyled
      value={tab}
      onValueChange={(next) => {
        if (typeof next === "string") selectTab(next as AstroInfoDeckTab);
      }}
      className={`pc-astro-info-deck${referenceTabsOnly ? " pc-astro-info-deck--reference" : ""}${natalLayout ? " astro-natal-deck" : ""}${singleRowTabs ? " astro-natal-deck--single-row" : ""}`}
      data-workbench-inspector="pane"
      role="region"
      aria-label={natalLayout ? "命盘资料" : "星盘完整资料"}
    >
      {!hideTabBar &&
        (natalLayout ? (
          <div className="astro-natal-deck-header">
            {!singleRowTabs && (
              <h3 className="astro-natal-deck-title" data-inspector-title>
                命盘资料
              </h3>
            )}
            <div className="astro-natal-deck-tabs-row">
              <TabsList
                activateOnFocus
                variant="segmented"
                shape="rounded"
                fill
                className="astro-natal-deck-tabs"
                aria-label="命盘资料分类"
              >
                {primaryItems.map(({ key, label }) => (
                  <TabsTrigger key={key} value={key}>
                    {label}
                  </TabsTrigger>
                ))}
              </TabsList>
              {overflowItems.length > 0 && (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    className={`astro-deck-overflow-trigger${activeOverflow ? " is-active" : ""}`}
                    aria-label="更多资料分类"
                  >
                    <span>{activeOverflow ? activeOverflow.label : "更多"}</span>
                    <ChevronDown size={13} aria-hidden="true" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent aria-label="更多命盘资料页签">
                    {overflowItems.map((item) => (
                      <DropdownMenuItem
                        nativeButton
                        key={item.key}
                        render={<button type="button" />}
                        onClick={() => selectTab(item.key)}
                      >
                        {item.label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          </div>
        ) : (
          <DeckTabBar inTabs value={tab} onSelect={selectTab} items={items} />
        ))}
      {natalLayout ? (
        <div ref={scrollBody} className="astro-natal-deck-scroll">
          {panels}
        </div>
      ) : (
        panels
      )}
      {footer}
    </Tabs>
  );
}
