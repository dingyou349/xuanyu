import { Button as ShadcnButton } from "@/components/ui/button";
import { LiquidTabIndicator } from "@/components/ui/liquid-tab-indicator";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import React, { useState, useMemo, useEffect, useId } from 'react';
import { dispatchOracleAsk } from '../../ai/oracleBridge';
import type { ChartAnchorRef } from '../../ai/provenanceContracts';
import {
  INDIA_SCHOOL_DEFAULTS,
  normalizeIndiaSchool,
} from './vedicConstants';
import { dashaChartBirth, formatDuration, formatDurationFine, formatAge } from './vedicDashaHelper';
import { VedicDashaExtras } from './VedicDashaExtras';
import { VedicDashaHeaderCard } from './VedicDashaHeaderCard';
import {
  DECK_TABS,
  VEDIC_DECK_GROUPS,
  buildD60Data,
  buildDashaDeckResult,
  buildDashaSequence,
  dashaLordToPlanetId,
  expandDashaChildren,
  type VedicDeckGroupDef,
  type VedicDeckGroupId,
  type VedicDeckTabId,
} from './vedicDashaDeckModel';
import { VedicDashaDeckTabs } from './VedicDashaDeckTabs';
import {
  asChartObject,
  asRecord,
  asString,
  type VedicFields,
  type VedicNormalizedDashaPeriod,
  type VedicRecalculateHandler,
} from './vedicTypes';

export type { VedicDeckGroupDef, VedicDeckGroupId, VedicDeckTabId };

export interface VedicDashaDeckProps {
  chartObj: unknown;
  chartParams?: VedicFields;
  currentVarga?: string;
  onVargaChange?: (vargaKey: string) => void;
  onRecalculate?: VedicRecalculateHandler;
  birthDate?: string;
  birthTime?: string;
  activeTab?: VedicDeckTabId;
  onActiveTabChange?: (tab: VedicDeckTabId) => void;
  selectedPlanetId?: string | null;
  onFocusPlanet?: (planetId: string) => void;
}

export const VedicDashaDeck: React.FC<VedicDashaDeckProps> = ({
  chartObj,
  currentVarga = 'Natal',
  chartParams,
  onVargaChange,
  birthDate = '2003-11-28',
  onRecalculate,
  birthTime = '16:30:25',
  activeTab: selectedTab,
  onActiveTabChange,
  selectedPlanetId,
  onFocusPlanet,
}) => {
  // Active Tab
  const school = normalizeIndiaSchool(chartParams?.indiaSchool);
  const schoolDefaults = INDIA_SCHOOL_DEFAULTS[school];
  const [internalTab, setInternalTab] = useState<VedicDeckTabId>(() => schoolDefaults.primary);
  const activeTab = selectedTab ?? internalTab;
  const setActiveTab = (tab: VedicDeckTabId) => {
    setInternalTab(tab);
    onActiveTabChange?.(tab);
  };
  useEffect(() => {
    setInternalTab(INDIA_SCHOOL_DEFAULTS[school].primary);
  }, [school]);

  const visibleTabs = useMemo(
    () =>
      DECK_TABS.filter(
        (tab) => (schoolDefaults.tabs as readonly string[]).includes(tab.id) || (tab.id === 'extra' && school === 'parashari'),
      ),
    [school, schoolDefaults.tabs],
  );
  const visibleTabSet = useMemo(() => new Set<string>(visibleTabs.map((t) => t.id)), [visibleTabs]);
  const visibleGroups = useMemo(
    () =>
      VEDIC_DECK_GROUPS
        .map((group) => ({
          ...group,
          items: group.tabs
            .filter((id) => visibleTabSet.has(id))
            .map((id) => DECK_TABS.find((t) => t.id === id)!)
            .filter(Boolean),
        }))
        .filter((group) => group.items.length > 0),
    [visibleTabSet],
  );
  const activeGroup = useMemo(
    () => visibleGroups.find((group) => group.items.some((item) => item.id === activeTab)) || visibleGroups[0],
    [visibleGroups, activeTab],
  );
  const panelId = useId();

  // Dasha sub-options
  const [dashaSystem, setDashaSystem] = useState(() => asString(chartParams?.dashaSystem) || 'vimshottari');
  const [dashaSeed, setDashaSeed] = useState(() => asString(chartParams?.dashaSeed) || 'moon');
  const [yearLength, setYearLength] = useState(() => Number(chartParams?.dashaYearLength ?? 365.25));

  // Dasha Drill-down state: [] = Maha level; indices for drilled Mahadasha/Antar/etc.
  const [drillPath, setDrillPath] = useState<number[]>([]);
  useEffect(() => {
    setDashaSystem(asString(chartParams?.dashaSystem) || 'vimshottari');
    setDashaSeed(asString(chartParams?.dashaSeed) || 'moon');
    setYearLength(Number(chartParams?.dashaYearLength ?? 365.25));
    setDrillPath([]);
  }, [chartParams?.dashaSystem, chartParams?.dashaSeed, chartParams?.dashaYearLength]);

  // The Rust coordinator is authoritative for all Dasha choices and dates.
  const jyotish = asRecord(asChartObject(chartObj).jyotish) ?? {};
  const extendedDashas = asRecord(jyotish.extendedDashas);
  const conditionalMap = asRecord(extendedDashas?.conditional);
  const dashaMap = asRecord(jyotish.dasha);
  const nativeDasha = dashaSystem === 'chara'
    ? asRecord(extendedDashas?.chara)
    : (asRecord(dashaMap?.[dashaSystem]) ?? asRecord(conditionalMap?.[dashaSystem]));
  const hasSudarshanaRows =
    dashaSystem === 'sudarshanaChakra' &&
    nativeDasha?.available === true &&
    Array.isArray(nativeDasha.rows) &&
    nativeDasha.rows.length > 0;
  const birth = dashaChartBirth(chartObj, birthDate, birthTime, chartParams?.zone);
  const nativeYearDays = Number(nativeDasha?.yearLengthDays);
  const activeYearDays = Number.isFinite(nativeYearDays) && nativeYearDays > 0 ? nativeYearDays : yearLength;
  const isConditional = Boolean(nativeDasha && conditionalMap?.[dashaSystem] === nativeDasha);

  const dashaResult = useMemo(
    () => buildDashaDeckResult(nativeDasha, isConditional, birth, activeYearDays),
    [nativeDasha, isConditional, birth.date, birth.time, birth.zone, activeYearDays],
  );
  useEffect(() => {
    setDrillPath([]);
  }, [nativeDasha]);

  const sequence = useMemo(
    () => buildDashaSequence(dashaResult, dashaSystem, nativeDasha),
    [dashaResult, dashaSystem, nativeDasha],
  );

  const childrenOf = (item: VedicNormalizedDashaPeriod, depth: number) =>
    expandDashaChildren(item, depth, sequence, activeYearDays);

  let drillItems: VedicNormalizedDashaPeriod[] = dashaResult?.items || [];
  const drillCrumbs: VedicNormalizedDashaPeriod[] = [];
  for (const idx of drillPath) {
    const selected = drillItems[idx];
    if (!selected) break;
    const children = childrenOf(selected, drillCrumbs.length);
    if (!children.length) break;
    drillCrumbs.push(selected);
    drillItems = children;
  }

  const d60Data = useMemo(() => buildD60Data(jyotish.shashtiamsa), [jyotish.shashtiamsa]);

  return (
    <Tabs
      unstyled
      value={activeTab}
      onValueChange={(value) => {
        if (visibleTabs.some((tab) => tab.id === value)) setActiveTab(value as VedicDeckTabId);
      }}
      render={<aside className="xuanyu-inspector-pane xuanyu-india-info-panel" data-workbench-inspector="pane" />}
    >
      <div className="vedic-pro-nav">
        <div
          className="vedic-pro-group-bar xy-shared-tab-list xy-has-tab-indicator"
          role="group"
          aria-label="印占分析分组"
          data-variant="segmented"
          data-shape="rounded"
          data-orientation="horizontal"
          data-tab-fill="true"
        >
          {visibleGroups.map((group) => {
            const isGroupActive = activeGroup?.id === group.id;
            return (
              <button
                key={group.id}
                type="button"
                aria-pressed={isGroupActive}
                className={`xy-shared-tab vedic-pro-group-btn${isGroupActive ? ' is-active' : ''}`}
                onClick={() => {
                  if (!isGroupActive && group.items[0]) setActiveTab(group.items[0].id);
                }}
              >
                {group.label}
              </button>
            );
          })}
          <LiquidTabIndicator />
        </div>
        {activeGroup && (
          <TabsList variant="sub-segmented" fill activateOnFocus className="vedic-pro-subtab-bar" aria-label="印占分析页">
            {activeGroup.items.map((item) => (
              <TabsTrigger
                key={item.id}
                id={`${panelId}-${item.id}`}
                value={item.id}
                aria-controls={panelId}
                className={`vedic-pro-subtab-pill${activeTab === item.id ? ' is-active' : ''}`}
              >
                {item.label}
              </TabsTrigger>
            ))}
          </TabsList>
        )}
      </div>

      <div role="tabpanel" id={panelId} aria-labelledby={`${panelId}-${activeTab}`} tabIndex={0} className="xuanyu-deck-content-scroll">
        {activeTab === 'dashas' ? (
          <div className="xuanyu-india-tab-pane xuanyu-india-dasha-panel">
            <VedicDashaHeaderCard
              dashaSystem={dashaSystem}
              dashaSeed={dashaSeed}
              yearLength={yearLength}
              nativeDasha={nativeDasha}
              dashaResult={dashaResult}
              hasSudarshanaRows={hasSudarshanaRows}
              onSystemChange={(next) => {
                setDashaSystem(next);
                setDrillPath([]);
                onRecalculate?.({ dashaSystem: next });
              }}
              onSeedChange={(next) => {
                setDashaSeed(next);
                onRecalculate?.({ dashaSeed: next });
              }}
              onYearLengthChange={(next) => {
                setYearLength(next);
                setDrillPath([]);
                onRecalculate?.({ dashaYearLength: next });
              }}
            />

            {dashaResult && (
              <div className="xuanyu-india-dasha-drill" aria-label="大运运期">
                <div className="xuanyu-india-dasha-crumbs">
                  <ShadcnButton
                    unstyled
                    type="button"
                    className={`xuanyu-india-dasha-crumb ${drillCrumbs.length === 0 ? 'is-current' : ''}`}
                    onClick={() => setDrillPath([])}
                  >
                    大运
                  </ShadcnButton>
                  {drillCrumbs.map((item, index) => (
                    <span className="xuanyu-india-dasha-crumb-seg" key={`${item.lord.key}-${index}`}>
                      <span className="xuanyu-india-dasha-crumb-sep">›</span>
                      <ShadcnButton
                        unstyled
                        type="button"
                        className={`xuanyu-india-dasha-crumb ${index === drillCrumbs.length - 1 ? 'is-current' : ''}`}
                        onClick={() => setDrillPath(drillPath.slice(0, index + 1))}
                      >
                        <strong>{item.lord.label}</strong>
                        <em>{['小运', '子运', '微运', '息运'][index]}</em>
                      </ShadcnButton>
                    </span>
                  ))}
                </div>

                <div className="xuanyu-india-dasha-drill-head">
                  <span>{['大运 · Mahā', '小运 · Antar', '子运 · Pratyantar', '微运 · Sūkṣma', '息运 · Prāṇa'][drillCrumbs.length]}</span>
                  <em>{drillItems.length} 段</em>
                </div>

                <div className="xuanyu-india-dasha-drill-list">
                  {drillItems.map((item, idx) => {
                    const canDrill = drillCrumbs.length < 4 && childrenOf(item, drillCrumbs.length).length > 0;
                    const targetPlanetId = dashaLordToPlanetId(String(item.lord.key || ''));
                    const levelNames = ['玛哈达夏 (Mahādasha)', '安塔尔达夏 (Antardasha)', 'Pratyantardasha', 'Sūkṣmadasha', 'Prāṇadasha'];
                    const levelLabel = levelNames[drillCrumbs.length] || '达夏运限';
                    const parentPath = drillCrumbs.map((c) => c.lord.label).join(' › ');
                    const handleAskDasha = () => {
                      const periodRange = item.startStr && item.endStr ? `（${item.startStr} ~ ${item.endStr}）` : '';
                      const anchorRef: ChartAnchorRef = {
                        kind: 'india',
                        menuId: 'indiachart',
                        techniqueKey: 'dasha',
                        entityType: 'dasha',
                        entityKey: `dasha:${item.lord.en || item.lord.key}`,
                        label: `${levelLabel} · ${item.lord.label}`,
                        highlightText: item.lord.label,
                      };
                      dispatchOracleAsk({
                        label: `印占${drillCrumbs.length === 0 ? '玛哈达夏' : '安塔尔达夏'} · ${item.lord.label}`,
                        prompt: `请结合我的印度吠陀占星命盘，深度解读${levelLabel}「${parentPath ? `${parentPath} › ` : ''}${item.lord.label}（${item.lord.en}）」${periodRange}主星的星格力量、落宫影响与运势重点。`,
                        technique: 'dasha',
                        anchor: item.lord.label,
                        anchorRef,
                      });
                    };
                    const content = (
                      <>
                        <span className="xuanyu-india-dasha-drill-lord">
                          <strong>{item.lord.label}</strong>
                          <em>{item.lord.en}</em>
                          {item.active && <span className="xuanyu-india-dasha-cur-badge">当前</span>}
                        </span>
                        <span className="xuanyu-india-dasha-drill-meta">
                          <span>{item.startStr && item.endStr ? `${item.startStr} ~ ${item.endStr}` : '起止日历日期未提供'}</span>
                          <em>
                            {drillCrumbs.length >= 3 ? formatDurationFine(item.years, activeYearDays) : formatDuration(item.years)}{' '}
                            {typeof item.startAge === 'number' && typeof item.endAge === 'number'
                              ? `${formatAge(item.startAge)}~${formatAge(item.endAge)}`
                              : (!item.startStr || !item.endStr ? '仅源数据年限' : '')}
                          </em>
                        </span>
                        {canDrill && <span className="xuanyu-india-dasha-drill-chev">▸</span>}
                      </>
                    );
                    const rowButton = canDrill ? (
                      <ShadcnButton
                        unstyled
                        type="button"
                        className={`xuanyu-india-dasha-drill-row is-drillable flex-1 min-w-0 ${item.active ? 'is-current' : ''}`}
                        onClick={() => {
                          setDrillPath([...drillPath, idx]);
                          if (onFocusPlanet && targetPlanetId) onFocusPlanet(targetPlanetId);
                        }}
                      >
                        {content}
                      </ShadcnButton>
                    ) : onFocusPlanet && targetPlanetId ? (
                      <button
                        type="button"
                        className={`xuanyu-india-dasha-drill-row is-focusable flex-1 min-w-0 ${item.active ? 'is-current' : ''}`}
                        onClick={() => onFocusPlanet(targetPlanetId)}
                      >
                        {content}
                      </button>
                    ) : (
                      <div className={`xuanyu-india-dasha-drill-row flex-1 min-w-0 ${item.active ? 'is-current' : ''}`}>
                        {content}
                      </div>
                    );
                    if (drillCrumbs.length <= 1) {
                      return (
                        <div key={`${item.lord.key}-${idx}`} className="flex items-center gap-1.5">
                          {rowButton}
                          <ShadcnButton
                            type="button"
                            variant="outline"
                            size="xs"
                            className="shrink-0"
                            onClick={handleAskDasha}
                            title={`追问${levelLabel} ${item.lord.label}`}
                          >
                            ✦ 追问此达夏
                          </ShadcnButton>
                        </div>
                      );
                    }
                    return <React.Fragment key={`${item.lord.key}-${idx}`}>{rowButton}</React.Fragment>;
                  })}
                </div>
              </div>
            )}
            <VedicDashaExtras
              jyotish={jyotish}
              birthDate={birth.date}
              birthTime={birth.time}
              birthZone={birth.zone}
              chartParams={chartParams}
              yearLength={activeYearDays}
              onRecalculate={onRecalculate}
            />
          </div>
        ) : (
          <VedicDashaDeckTabs
            activeTab={activeTab}
            chartObj={chartObj}
            jyotish={jyotish}
            chartParams={chartParams}
            currentVarga={currentVarga}
            onVargaChange={onVargaChange}
            onRecalculate={onRecalculate}
            birthDate={birthDate}
            birthTime={birthTime}
            selectedPlanetId={selectedPlanetId}
            onFocusPlanet={onFocusPlanet}
            d60Data={d60Data}
          />
        )}
      </div>
    </Tabs>
  );
};
