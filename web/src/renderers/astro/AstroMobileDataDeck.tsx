import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../../components/ui/collapsible";
import { AstroMeaningContent, bodyMeaning, houseMeaning, signMeaning } from "./AstroMeaningTooltip";
import { ZodiacGlyph } from "./ZodiacGlyph";
import { PlanetIcon } from "../../components/shared/PlanetIcon";
import { AspectIcon, MotionIcon } from "../../components/shared/AspectIcon";
import { useAstroWheelAppearance } from "./useAstroWheelAppearance";
import type { AstroWheelSettings } from "./astroTypes";
import {
  buildMobileDataDeckModel,
  hasAstroDataPoint,
  planetGlyph,
  resolveMobileAspectPhase,
  type MobilePlanetRow,
} from "./astroMobileDataModel";
import {
  MobileAspectsTabPanel,
  MobileClassicalTabPanel,
  MobileElementsTabPanel,
  MobileHousesTabPanel,
} from "./AstroMobileDataTabs";

export { hasAstroDataPoint };

export interface AstroMobileDataDeckProps {
  chartData: unknown;
  settings?: AstroWheelSettings;
  focusedPlanetId?: string;
  activeAspectPair?: [string, string] | null;
  onSelectAspectPair?: (pair: [string, string] | null) => void;
  controlledTab?: DeckTabId;
  hideInternalTabs?: boolean;
}

export type DeckTabId = "planets" | "aspects" | "houses" | "elements" | "classical";

function PlanetMeaningActions({
  id,
  name,
  signId,
  signName,
  house,
  defaultExpanded,
}: {
  id: string;
  name: string;
  signId: string;
  signName: string;
  house: number | null;
  defaultExpanded: boolean;
}) {
  const panelId = useId();
  const entries = [
    { key: "planet", label: `${name}释义`, tip: bodyMeaning(id) },
    { key: "sign", label: `${signName}释义`, tip: signMeaning(signId) },
    ...(house === null ? [] : [{ key: "house", label: `第${house}宫释义`, tip: houseMeaning(`House${house}`) }]),
  ].filter((entry) => entry.tip !== null);
  const [active, setActive] = useState(defaultExpanded ? entries[0]?.key ?? null : null);
  const selected = entries.find((entry) => entry.key === active);
  const tip = selected?.tip;
  const repeatsHeading =
    defaultExpanded && selected?.key === "planet" && tip?.title?.replace(/[：:]$/, "") === name;
  if (!entries.length) return null;

  return (
    <section className="min-w-0" aria-label={`${name}相关释义`}>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,5rem),1fr))] gap-1.5">
        {entries.map((entry) => (
          <Button
            type="button"
            size="sm"
            variant="outline"
            key={entry.key}
            className="h-auto min-h-9 px-2 py-1.5 leading-tight whitespace-normal aria-expanded:bg-xy-accent-soft aria-expanded:font-semibold"
            aria-expanded={active === entry.key}
            aria-controls={panelId}
            onClick={() => setActive((previous) => (previous === entry.key ? null : entry.key))}
          >
            {entry.label}
          </Button>
        ))}
      </div>
      <div id={panelId} className="planet-meaning-content" role="region" aria-label={selected?.label} hidden={!selected}>
        {tip && <AstroMeaningContent tip={repeatsHeading ? { ...tip, title: undefined } : tip} />}
      </div>
    </section>
  );
}

export function AstroMobileDataDeck({
  chartData,
  settings,
  focusedPlanetId,
  activeAspectPair = null,
  onSelectAspectPair,
  controlledTab,
  hideInternalTabs = false,
}: AstroMobileDataDeckProps) {
  const [internalTab, setActiveTab] = useState<DeckTabId>("planets");
  const activeTab: DeckTabId = controlledTab ?? internalTab;
  const [aspectSubView, setAspectSubView] = useState<"list" | "matrix">("list");
  const { palette: astrolabePalette } = useAstroWheelAppearance();
  const readingTitle = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const title = readingTitle.current;
    title?.focus({ preventScroll: true });
    title?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [focusedPlanetId]);

  const handleTabKey = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    const current = tabs.indexOf(event.target as HTMLButtonElement);
    if (!tabs.length || current < 0) return;
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? tabs.length - 1
          : (current + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    const nextTab = tabs[next];
    event.preventDefault();
    event.stopPropagation();
    nextTab.focus();
    if (nextTab.dataset.deckTab) setActiveTab(nextTab.dataset.deckTab as DeckTabId);
  };

  const { rawAspectMap, planetsList, aspectsList, housesList, elementalBalance, classicalData } = useMemo(
    () => buildMobileDataDeckModel(chartData),
    [chartData],
  );

  function renderPlanetDetails(p: MobilePlanetRow, defaultExpanded = false) {
    const related = aspectsList.filter((asp) => asp.p1Id === p.id || asp.p2Id === p.id);
    return (
      <div className="grid min-w-0 gap-3">
        <PlanetMeaningActions
          key={p.id}
          id={p.id}
          name={p.zh}
          signId={p.signId}
          signName={p.signZh}
          house={p.house}
          defaultExpanded={defaultExpanded}
        />
        <div className="min-w-0">
          <h5 className="planet-aspect-heading">相关相位</h5>
          {related.length ? (
            <ul className="planet-aspect-list" role="list">
              {related.map((asp) => {
                const otherId = asp.p1Id === p.id ? asp.p2Id : asp.p1Id;
                const otherName = asp.p1Id === p.id ? asp.p2Zh : asp.p1Zh;
                const phase = resolveMobileAspectPhase(rawAspectMap, p.id, otherId);
                return (
                  <li className="planet-aspect-item" key={asp.id}>
                    <span className="planet-aspect-target">
                      {planetGlyph(otherId) && (
                        <span className="text-xy-gold mr-1" aria-hidden="true">
                          <PlanetIcon planet={otherId} size={14} fallback={planetGlyph(otherId)} />
                        </span>
                      )}
                      <strong>{otherName}</strong>
                    </span>
                    <span className={`planet-aspect-angle nature-${asp.nature}`}>
                      {asp.deg === null ? (
                        "相位角度未提供"
                      ) : (
                        <>
                          <AspectIcon aspect={asp.deg} size={13} fallback={<span aria-hidden="true">{asp.glyph}</span>} />{" "}
                          <span>{asp.deg}°</span>
                        </>
                      )}
                    </span>
                    <span className="planet-aspect-orb">
                      {asp.orbText === null ? "容许度未提供" : <>容许度 <strong>{asp.orbText}</strong></>}
                    </span>
                    {phase && <span className="planet-aspect-phase">{phase}</span>}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="planet-aspect-empty">
              {rawAspectMap == null ? "当前盘未提供相位数据" : "暂无相位数据"}
            </p>
          )}
        </div>
      </div>
    );
  }

  if (focusedPlanetId) {
    const p = planetsList.find((point) => point.id === focusedPlanetId);
    if (!p) return null;
    return (
      <section className="grid min-w-0 gap-3" aria-label={`${p.zh}详情`}>
        <div className="xy-workbench-section overflow-hidden rounded-lg border border-xy-border">
          <div className="flex flex-wrap items-center gap-2.5 border-b border-xy-border px-3 py-2.5">
            {p.glyph && (
              <span
                aria-hidden="true"
                className="grid size-9 shrink-0 place-items-center rounded-full border border-xy-border bg-xy-surface-raised text-xl text-xy-accent"
              >
                <PlanetIcon planet={p.id} size={20} fallback={p.glyph} />
              </span>
            )}
            <h4
              ref={readingTitle}
              tabIndex={-1}
              className="m-0 min-w-0 break-words rounded-sm font-[family-name:var(--xy-font-display)] text-[20px] font-semibold leading-tight text-xy-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-xy-focus"
            >
              {p.zh}
            </h4>
            {p.isRetrograde && (
              <span className="ml-auto whitespace-nowrap rounded-full border border-xy-border bg-xy-surface px-2 py-0.5 text-xs font-semibold text-xy-danger">
                <MotionIcon motion="retrograde" size={12} /> 逆行
              </span>
            )}
          </div>
          <dl className="m-0 flex flex-wrap gap-x-4 gap-y-2 px-3 py-2.5 text-sm leading-snug text-xy-text">
            <div className="grid min-w-0 grow basis-28 gap-1">
              <dt className="text-xs text-xy-text-secondary">星座度数</dt>
              <dd className="m-0 flex flex-wrap items-baseline gap-x-1.5 font-semibold tabular-nums">
                <span>
                  <ZodiacGlyph sign={p.signId} className="mr-1" style={{ color: p.signColor }} />
                  {p.signZh}
                </span>
                <span>
                  {p.deg}°{String(p.min).padStart(2, "0")}′{String(p.sec).padStart(2, "0")}″
                </span>
              </dd>
            </div>
            <div className="grid min-w-0 grow content-start gap-1">
              <dt className="text-xs text-xy-text-secondary">落宫</dt>
              <dd className="m-0 font-semibold">{p.house === null ? "未知" : `第${p.house}宫`}</dd>
            </div>
            {p.dignity && (
              <div className="grid min-w-0 grow content-start gap-1">
                <dt className="text-xs text-xy-text-secondary">尊贵</dt>
                <dd className="m-0 font-semibold text-xy-accent">{p.dignity}</dd>
              </div>
            )}
          </dl>
        </div>
        {renderPlanetDetails(p, true)}
      </section>
    );
  }

  return (
    <Tabs
      unstyled
      value={activeTab}
      onValueChange={(value) => {
        if (typeof value === "string") setActiveTab(value as DeckTabId);
      }}
      className="astro-mobile-data-deck"
      role="region"
      aria-label="占星数据分栏"
    >
      {!hideInternalTabs && (
      <TabsList
        unstyled
        variant="segmented"
        shape="rounded"
        fill
        activateOnFocus
        onKeyDownCapture={handleTabKey}
        className="mobile-deck-tabs-ribbon"
        aria-label="占星数据分类"
      >
        <TabsTrigger unstyled value="planets" data-deck-tab="planets" className={`deck-tab-btn ${activeTab === "planets" ? "active" : ""}`}>
          <span>行星落点</span>
          <small>{planetsList.length}</small>
        </TabsTrigger>
        <TabsTrigger unstyled value="aspects" data-deck-tab="aspects" className={`deck-tab-btn ${activeTab === "aspects" ? "active" : ""}`}>
          <span>相位网格</span>
          <small>{rawAspectMap == null ? "—" : aspectsList.length}</small>
        </TabsTrigger>
        <TabsTrigger unstyled value="houses" data-deck-tab="houses" className={`deck-tab-btn ${activeTab === "houses" ? "active" : ""}`}>
          <span>十二宫位</span>
          <small>{housesList.length}</small>
        </TabsTrigger>
        <TabsTrigger unstyled value="elements" data-deck-tab="elements" className={`deck-tab-btn ${activeTab === "elements" ? "active" : ""}`}>
          <span>元素形态</span>
        </TabsTrigger>
        <TabsTrigger unstyled value="classical" data-deck-tab="classical" className={`deck-tab-btn ${activeTab === "classical" ? "active" : ""}`}>
          <span>古典格局</span>
        </TabsTrigger>
      </TabsList>
      )}
      <div className="mobile-deck-panel-body">
        <TabsContent unstyled keepMounted value="planets">
          {activeTab === "planets" && (
            <div className="deck-panel-planets">
              <div className="planets-table-header">
                <span>星曜</span>
                <span>星座度数</span>
                <span>落宫</span>
                <span>尊贵</span>
                <span aria-hidden="true" />
              </div>
              <div className="planets-table-rows">
                {planetsList.map((p) => (
                  <Collapsible key={p.id} className="planet-row-collapsible">
                    <CollapsibleTrigger
                      className="planet-table-row"
                      aria-label={`${p.zh}，${p.signZh} ${p.deg}度${p.min}分${p.sec}秒，${p.house === null ? "落宫未知" : `第${p.house}宫`}${p.isRetrograde ? "，逆行" : ""}${p.dignity ? `，${p.dignity}` : ""}，查看相位与释义`}
                    >
                      <span className="planet-col-name">
                        {p.glyph && (
                          <span className="p-glyph" aria-hidden="true">
                            <PlanetIcon planet={p.id} size={15} fallback={p.glyph} />
                          </span>
                        )}
                        <strong className="p-name">{p.zh}</strong>
                        {p.isRetrograde && (
                          <span className="retrograde-badge">
                            <MotionIcon motion="retrograde" size={11} />
                          </span>
                        )}
                      </span>
                      <span className="planet-col-deg">
                        <ZodiacGlyph sign={p.signId} className="sign-glyph" style={{ color: p.signColor }} />
                        <span className="sign-name">{p.signZh}</span>
                        <strong className="deg-num">
                          {p.deg}°{String(p.min).padStart(2, "0")}′{String(p.sec).padStart(2, "0")}″
                        </strong>
                      </span>
                      <span className="planet-col-house">
                        <span className="house-tag">{p.house === null ? "未知" : `第${p.house}宫`}</span>
                      </span>
                      <span className="planet-col-dignity">
                        {p.dignity ? <span className="dignity-badge">{p.dignity}</span> : <span className="dignity-none">-</span>}
                      </span>
                      <ChevronDown className="planet-row-chevron" aria-hidden="true" />
                    </CollapsibleTrigger>
                    <CollapsibleContent className="planet-aspect-content" role="region" aria-label={`${p.zh}详情`}>
                      {renderPlanetDetails(p)}
                    </CollapsibleContent>
                  </Collapsible>
                ))}
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent unstyled keepMounted value="aspects">
          {activeTab === "aspects" && (
            <MobileAspectsTabPanel
              chartData={chartData}
              settings={settings}
              rawAspectMap={rawAspectMap}
              planetsList={planetsList}
              aspectsList={aspectsList}
              aspectSubView={aspectSubView}
              onAspectSubViewChange={setAspectSubView}
              astrolabePalette={astrolabePalette}
              activeAspectPair={activeAspectPair}
              onSelectAspectPair={onSelectAspectPair}
            />
          )}
        </TabsContent>

        <TabsContent unstyled keepMounted value="houses">
          {activeTab === "houses" && <MobileHousesTabPanel housesList={housesList} planetsList={planetsList} />}
        </TabsContent>

        <TabsContent unstyled keepMounted value="elements">
          {activeTab === "elements" && <MobileElementsTabPanel elementalBalance={elementalBalance} />}
        </TabsContent>

        <TabsContent unstyled keepMounted value="classical">
          {activeTab === "classical" && <MobileClassicalTabPanel classicalData={classicalData} />}
        </TabsContent>
      </div>
    </Tabs>
  );
}
