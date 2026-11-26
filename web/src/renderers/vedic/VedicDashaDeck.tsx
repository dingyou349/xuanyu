import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { Table as SharedTable } from "@/components/ui/table";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { Button as ShadcnButton } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Tabs } from "@/components/ui/tabs";
import React, { useState, useMemo, useEffect, useId } from 'react';
import { XQSelect } from '../../components/xq-ui';
import { DeckTabBar } from '../deck/DeckTabBar';
import {
  VARGA_LIST,
  INDIA_PLANET_CN_NAMES,
  INDIA_DASHA_SYSTEM_OPTIONS,
  INDIA_DASHA_SEED_OPTIONS,
  INDIA_DASHA_YEAR_OPTIONS,
  INDIA_SCHOOL_DEFAULTS,
  normalizeIndiaSchool,
} from './vedicConstants';
import { dashaBirthClock, dashaChartBirth, dashaMoment, formatDuration, formatDurationFine, formatAge } from './vedicDashaHelper';
import { parseDateTimeMs } from '../../platform/calendar/dateTimeParse';
import { VedicPanchangaPanel } from './VedicPanchangaPanel';
import { VedicChartSummary } from './VedicChartSummary';
import { VedicPlanetDetailPanel } from './VedicPlanetDetailPanel';
import { VedicAshtakavargaPanel } from './VedicAshtakavargaPanel';
import { VedicKpTimingPanel } from './VedicKpTimingPanel';
import { VedicMuhurtaPanel } from './VedicMuhurtaPanel';
import { VedicVargaVariantsPanel } from './VedicVargaVariantsPanel';
import { VedicUnifiedPrashnaPanel } from './VedicUnifiedPrashnaPanel';
import { VedicKpHoraryPanel } from './VedicKpHoraryPanel';
import { VedicTajikaHoraryPanel } from './VedicTajikaHoraryPanel';
import { VedicParashariHoraryPanel } from './VedicParashariHoraryPanel';
import { VedicRectificationScanPanel } from './VedicRectificationScanPanel';
import { VedicRectificationRulesPanel } from './VedicRectificationRulesPanel';
import { VedicDashaExtras } from './VedicDashaExtras';
import { VedicExtraTables } from './VedicExtraTables';
import { VedicYogaRuleTable } from './VedicYogaRuleTable';
import { VedicTransitEvents } from './VedicTransitEvents';
import {
  VedicAnnualPanel,
  VedicArudhaPanel,
  VedicFriendshipPanel,
  VedicNadiPanel,
  VedicRemediesPanel,
  VedicTransitPanel,
  VedicUpagrahaPanel,
  VedicYogaPanel,
} from './VedicExtraPanels';

/** 3.14 Parashari 增加补充表，其余流派沿用原页签。 */
const DECK_TABS = [
  { id: 'vargas', label: '分盘' },
  { id: 'panchanga', label: '五支' },
  { id: 'dashas', label: '大运' },
  { id: 'planets', label: '星曜' },
  { id: 'ashtaka', label: '八分' },
  { id: 'kp', label: 'KP/详时' },
  { id: 'yoga', label: 'Yoga' },
  { id: 'upagraha', label: '副星' },
  { id: 'arudha', label: '映象' },
  { id: 'transit', label: '行运' },
  { id: 'annual', label: '年度' },
  { id: 'remedies', label: '化解' },
  { id: 'friendship', label: '敌友' },
  { id: 'prashna', label: '问事' },
  { id: 'rectify', label: '校时' },
  { id: 'nadi', label: '纳迪' },
  { id: 'extra', label: '补充表' },
] as const;

export type VedicDeckTabId = (typeof DECK_TABS)[number]['id'];

// Conditional systems provide lengths but no calendar boundaries. The reference
// starts the first full period before birth and expands its subdivisions in order.
function conditionalPeriods(data: any, birthDate: string, birthTime: string, zone: unknown, yearDays: number): any[] | null {
  const birth = dashaBirthClock(birthDate, birthTime, zone);
  const elapsed = Number(data?.firstElapsedYears);
  const rows = data?.mahadashas;
  if (!birth || !Array.isArray(rows) || !rows.length || !Number.isFinite(elapsed) || elapsed < 0 ||
      !Number.isFinite(yearDays) || yearDays <= 0 ||
      rows.some((p: any) => !Number.isFinite(Number(p.fullYears ?? p.years)) || Number(p.fullYears ?? p.years) <= 0) ||
      elapsed > Number(rows[0].fullYears ?? rows[0].years)) return null;
  const msPerYear = yearDays * 86400000;
  let start = birth.timestamp - elapsed * msPerYear;
  const period = (raw: any, from: number, to: number, years: number) => {
    const a = dashaMoment(from, birth.offset), b = dashaMoment(to, birth.offset);
    if (!a || !b) return null;
    return { ...raw, years, start: a.label.split(' ')[0], end: b.label.split(' ')[0], startIso: a.iso, endIso: b.iso,
      startAge: (from - birth.timestamp) / msPerYear, endAge: (to - birth.timestamp) / msPerYear,
      active: Date.now() >= from && Date.now() < to };
  };
  const result = rows.map((row: any) => {
    const years = Number(row.fullYears ?? row.years), end = start + years * msPerYear;
    const item = period(row, start, end, years);
    if (!item) return null;
    const subs = Array.isArray(row.antardashas) ? row.antardashas : [];
    const total = subs.reduce((sum: number, sub: any) => sum + Number(sub.years || 0), 0);
    if (total > 0 && subs.every((sub: any) => Number.isFinite(Number(sub.years)) && Number(sub.years) >= 0)) {
      let cursor = start;
      item.antardashas = subs.map((sub: any, index: number) => {
        const duration = years * Number(sub.years) / total;
        const next = index === subs.length - 1 ? end : cursor + duration * msPerYear;
        const child = period(sub, cursor, next, duration); cursor = next; return child;
      }).filter(Boolean);
    }
    item.birthBalance = !!row.balance;
    start = end;
    return item;
  });
  return result.every(Boolean) ? result : null;
}

export interface VedicDashaDeckProps {
  chartObj: any;
  chartParams?: Record<string, any>;
  currentVarga?: string;
  onVargaChange?: (vargaKey: string) => void;
  onRecalculate?: (patch: Record<string, any>) => void;
  birthDate?: string;
  birthTime?: string;
  activeTab?: VedicDeckTabId;
  onActiveTabChange?: (tab: VedicDeckTabId) => void;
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
}) => {
  // Active Tab
  const school = normalizeIndiaSchool(chartParams?.indiaSchool);
  const schoolDefaults = INDIA_SCHOOL_DEFAULTS[school];
  const [internalTab, setInternalTab] = useState<VedicDeckTabId>(() => schoolDefaults.primary);
  const activeTab = selectedTab ?? internalTab;
  const setActiveTab = (tab: VedicDeckTabId) => { setInternalTab(tab); onActiveTabChange?.(tab); };
  useEffect(() => { setInternalTab(INDIA_SCHOOL_DEFAULTS[school].primary); }, [school]);
  const visibleTabs = DECK_TABS.filter(tab => (schoolDefaults.tabs as readonly string[]).includes(tab.id) || tab.id === 'extra' && school === 'parashari');
  const panelId = useId();

  // Dasha sub-options
  const [dashaSystem, setDashaSystem] = useState(() => chartParams?.dashaSystem || 'vimshottari');
  const [dashaSeed, setDashaSeed] = useState(() => chartParams?.dashaSeed || 'moon');
  const [yearLength, setYearLength] = useState(() => Number(chartParams?.dashaYearLength ?? 365.25));

  // Dasha Drill-down state: null = Maha level; number = index of drilled Mahadasha
  const [drillPath, setDrillPath] = useState<number[]>([]);
  useEffect(() => {
    setDashaSystem(chartParams?.dashaSystem || 'vimshottari');
    setDashaSeed(chartParams?.dashaSeed || 'moon');
    setYearLength(Number(chartParams?.dashaYearLength ?? 365.25));
    setDrillPath([]);
  }, [chartParams?.dashaSystem, chartParams?.dashaSeed, chartParams?.dashaYearLength]);

  // The Rust coordinator is authoritative for all Dasha choices and dates.
  // A frontend recomputation from D1 could disagree with source seed rules,
  // ayanamsa, year length and the selected Dasha system.
  const jyotish = chartObj?.jyotish || {};
  const nativeDasha = dashaSystem === 'chara'
    ? jyotish?.extendedDashas?.chara
    : (jyotish?.dasha?.[dashaSystem] ??
      jyotish?.extendedDashas?.conditional?.[dashaSystem]);
  const hasSudarshanaRows = dashaSystem === 'sudarshanaChakra' && nativeDasha?.available === true &&
    Array.isArray(nativeDasha.rows) && nativeDasha.rows.length > 0;
  const birth = dashaChartBirth(chartObj, birthDate, birthTime, chartParams?.zone);
  const nativeYearDays = Number(nativeDasha?.yearLengthDays);
  const activeYearDays = Number.isFinite(nativeYearDays) && nativeYearDays > 0 ? nativeYearDays : yearLength;
  const dashaResult = useMemo(() => {
    if (!nativeDasha || nativeDasha.available === false) return null;
    const conditional = jyotish?.extendedDashas?.conditional?.[dashaSystem] === nativeDasha;
    const nativeRows = (conditional && conditionalPeriods(nativeDasha, birth.date, birth.time, birth.zone, activeYearDays)) ||
      nativeDasha.mahadashas || nativeDasha.periods;
    if (!Array.isArray(nativeRows)) return null;
    const toPeriod = (p: any): any => {
      const key = typeof p.lord === 'string' ? p.lord : (p.lord?.key || p.planet || p.rasi || '');
      const label = p.rasiLabel || p.planetCN ||
        (typeof p.lord === 'object' && p.lord?.label) || key;
      return {
        lord: { key, label, en: p.rasi || p.planet || key },
        lordYears: typeof p.lord === 'object' ? p.lord?.years : undefined,
        years: p.years ?? p.periodYears ?? 0,
        startStr: p.start || '', endStr: p.end || '',
        startIso: p.startIso || '', endIso: p.endIso || '',
        startAge: p.startAge ?? null, endAge: p.endAge ?? null,
        active: !!p.active, isBirthBalance: !!p.birthBalance,
        antardashas: p.antardashas?.map(toPeriod), pratyantardashas: p.pratyantardashas?.map(toPeriod),
      };
    };
    const nak = nativeDasha.moonNakshatra || {};
    const items = nativeRows.map(toPeriod);
    const current = items.find((item: any) => item.active)?.lord;
    return {
      nakshatra: {
        index: nak.index ?? '—', name: nak.name ?? '—',
        lord: { label: nativeDasha.firstLord?.label || nak.lord || '—', en: nativeDasha.firstLord?.key || nak.lord || '' },
      },
      firstBalanceYears: nativeDasha.firstBalanceYears ?? 0,
      currentLord: nativeDasha.current?.lord
        ? { label: nativeDasha.current.lord.label, en: nativeDasha.current.lord.key }
        : (current ? { label: current.label, en: current.en } : null),
      items,
    };
  }, [nativeDasha, jyotish?.extendedDashas?.conditional, dashaSystem, birth.date, birth.time, birth.zone, activeYearDays]);
  useEffect(() => { setDrillPath([]); }, [nativeDasha]);
  // Source supplies the first two subdivisions. For the two finer levels,
  // reproduce its proportional subdivision only when exact endpoints and a
  // complete, weighted planetary cycle are present.
  const sequence = useMemo(() => {
    const seen = new Set<string>();
    const rows: any[] = (dashaResult?.items || []).filter((item: any) => {
      if (!item.lord.key || seen.has(item.lord.key) || !(item.lordYears > 0)) return false;
      seen.add(item.lord.key); return true;
    });
    const total = dashaSystem === 'vimshottari' ? 120 : Number(nativeDasha?.totalYears);
    const sum = rows.reduce((acc: number, item: any) => acc + item.lordYears, 0);
    return rows.length >= 2 && Number.isFinite(total) && Math.abs(sum - total) < 1e-6 ? rows : [];
  }, [dashaResult, dashaSystem, nativeDasha]);
  const childrenOf = (item: any, depth: number): any[] => {
    const native = item.antardashas ?? item.pratyantardashas;
    if (Array.isArray(native) && native.length) return native;
    if (depth < 1 || depth >= 4 || sequence.length < 2 || !item.startIso || !item.endIso || !(item.years > 0)) return [];
    const startText = String(item.startIso), endText = String(item.endIso);
    const zone = /([+-]\d{2}:\d{2}|Z)$/.exec(startText)?.[1] || 'Z';
    const parse = (s: string) => parseDateTimeMs(/[+-]\d{2}:\d{2}$|Z$/.test(s) ? s : `${s}Z`);
    const start = parse(startText), end = parse(endText);
    const total = sequence.reduce((sum: number, p: any) => sum + p.lordYears, 0);
    const first = sequence.findIndex((p: any) => p.lord.key === item.lord.key);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || first < 0 || !(total > 0)) return [];
    const offset = zone === 'Z' ? 0 : (zone[0] === '-' ? -1 : 1) * (Number(zone.slice(1, 3)) * 60 + Number(zone.slice(4, 6)));
    let at = start;
    return sequence.map((_: any, i: number) => {
      const lord = sequence[(first + i) % sequence.length];
      const next = i === sequence.length - 1 ? end : at + item.years * lord.lordYears / total * activeYearDays * 86400000;
      const a = dashaMoment(at, offset), b = dashaMoment(next, offset); at = next;
      if (!a || !b) return null;
      const startIso = a.iso, endIso = b.iso;
      return { lord: lord.lord, lordYears: lord.lordYears, years: item.years * lord.lordYears / total,
        startIso, endIso, startStr: a.label.slice(0, -3), endStr: b.label.slice(0, -3),
        active: Date.now() >= parse(startIso) && Date.now() < parse(endIso) };
    }).filter(Boolean);
  };
  let drillItems: any[] = dashaResult?.items || [];
  const drillCrumbs: any[] = [];
  for (const idx of drillPath) {
    const selected = drillItems[idx];
    if (!selected) break;
    const children = childrenOf(selected, drillCrumbs.length);
    if (!children.length) break;
    drillCrumbs.push(selected); drillItems = children;
  }

  // The D60 deity depends on the original D1 segment, including reversed
  // indices for even signs. Never infer it from the currently displayed varga.
  const d60Data = useMemo(() => {
    const native = jyotish?.shashtiamsa;
    if (!native?.available || !Array.isArray(native.planets)) {
      return { available: false, rows: [], shubhaCount: 0, kruraCount: 0 };
    }
    const labels: Record<string, string> = {
      Sun: '太阳', Moon: '月亮', Mars: '火星', Mercury: '水星',
      Jupiter: '木星', Venus: '金星', Saturn: '土星',
      'North Node': '罗睺', 'South Node': '计都',
    };
    return {
      available: true,
      rows: native.planets.map((p: any) => ({
        id: p.planet,
        name: labels[p.planet] || p.planet,
        d60Index: p.segment,
        deityName: p.deity,
        isKrura: p.nature === 'malefic',
        d60Sign: p.signLabel || p.sign,
      })),
      shubhaCount: native.beneficCount,
      kruraCount: native.maleficCount,
    };
  }, [jyotish?.shashtiamsa]);

  return (
    <Tabs unstyled value={activeTab} onValueChange={value => {
      if (visibleTabs.some(tab => tab.id === value)) setActiveTab(value as VedicDeckTabId);
    }} render={<aside className="horosa-inspector-pane horosa-india-info-panel" data-workbench-inspector="pane" />}>
      {/* 横向空间不足时，可从菜单访问未完整显示的分析页。 */}
      <DeckTabBar inTabs items={visibleTabs.map(tab => ({ key: tab.id, label: tab.label }))}
        value={activeTab} onSelect={setActiveTab} ariaLabel="印占分析页" moreLabel="更多印占分析页" panelId={panelId} />

      <div role="tabpanel" id={panelId} aria-labelledby={`${panelId}-${activeTab}`} tabIndex={0} className="horosa-deck-content-scroll">
        {/* TAB 1: 分盘 (Vargas) */}
        {activeTab === 'vargas' && (
          <div className="horosa-india-tab-pane horosa-india-split-page">
            <RadioGroup<string> className="horosa-india-varga-grid" aria-label="印占分盘"
              value={currentVarga === 'D1' ? 'Natal' : currentVarga} onValueChange={value => onVargaChange?.(value)}>
              {VARGA_LIST.map((v) => {
                const isActive = currentVarga === v.key || (currentVarga === 'D1' && v.key === 'Natal');
                return (
                  <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
                    key={v.key}
                    value={v.key}
                    className={`horosa-india-varga-grid-item ${isActive ? 'is-active' : ''}`}
                  >
                    <span className="horosa-varga-item-d">D{v.fractal}</span>
                    <span className="horosa-varga-item-name">{v.name}</span>
                  </RadioGroupItem>
                );
              })}
            </RadioGroup>

            {/* D60 Ṣaṣṭyaṁśa 六十分盘吉凶卡片 */}
            <div className="horosa-india-d60-card">
              <div className="horosa-india-d60-head">
                <div className="horosa-india-d60-title">
                  D60 Ṣaṣṭyaṁśa 六十分盘吉凶
                  <span className="horosa-india-d60-sub"> (按根本命录梵语几段 · Krūra 表示凶)</span>
                </div>
                <div className="horosa-india-d60-stat">
                  <span>统计</span>
                  <span className="horosa-india-stat-pill">吉 {d60Data.shubhaCount} · 凶 {d60Data.kruraCount}</span>
                </div>
              </div>
              {!d60Data.available && (
                <ResultFeedback  status={<>本次排盘未返回 Rust 六十分盘吉凶数据，未展示推算示例。</>} />
              )}
              <div className="horosa-india-d60-rows">
                {d60Data.rows.map((row: any) => (
                  <div key={row.id} className="horosa-india-d60-row">
                    <div className="horosa-india-d60-planet">
                      <span className={`horosa-india-d60-dot ${row.isKrura ? 'is-krura' : 'is-shubha'}`} />
                      <span>{row.name}</span>
                    </div>
                    <div className="horosa-india-d60-desc">
                      第 {row.d60Index} / 60 · {row.deityName} · {row.d60Sign}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <VedicVargaVariantsPanel jyotish={jyotish} chartParams={chartParams} onRecalculate={onRecalculate} />
            {Array.isArray(jyotish?.nadi?.d150) && jyotish.nadi.d150.length > 0 && <SharedCard as="div" size="sm" className={`${INFO_CARD} horosa-info-card`}>
              <SharedSectionHeader title={<>Nāḍī · D150 纳地盘</>} titleAs="h3" titleClassName="horosa-info-card-title" />
              <div className="horosa-india-data-list">{jyotish.nadi.d150.map((row: any, index: number) => <div className="horosa-india-data-row" key={`${row.planet}-${index}`}>
                <strong>{INDIA_PLANET_CN_NAMES[row.planet] || row.planet}</strong><span>第 {row.nadiamsa ?? '—'} / 150 · {row.signLabel ?? row.sign ?? '—'}</span>
              </div>)}</div>
            </SharedCard>}
          </div>
        )}

        {/* 星曜：原生 Shadbala + 宿位/pada/karaka/Vimśopaka 明细。 */}
        {activeTab === 'planets' && (
          <div className="horosa-india-tab-pane">
            <VedicPlanetDetailPanel jyotish={jyotish} />
            <SharedCard as="div" size="sm" className={`${INFO_CARD} horosa-info-card`}>
              <SharedSectionHeader title={<>Shadbala 六力总评 (Rust / BPHS)</>} titleAs="h3" titleClassName="horosa-info-card-title" />
              {jyotish?.shadbalaBphs ? (
                <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="horosa-india-shad-table">
                  <thead><tr>
                    <th>星曜</th><th>位置力</th><th>方向力</th><th>时间力</th>
                    <th>运动力</th><th>自然力</th><th>相映力</th><th>总分</th>
                  </tr></thead>
                  <tbody>
                    {(['Sun','Moon','Mars','Mercury','Jupiter','Venus','Saturn'] as const).map(id => {
                      const row = jyotish.shadbalaBphs[id];
                      if (!row) return null;
                      const display = (v: any) => typeof v === 'number' && Number.isFinite(v) ? v.toFixed(2) : '—';
                      const name = ({Sun:'太阳',Moon:'月亮',Mars:'火星',Mercury:'水星',Jupiter:'木星',Venus:'金星',Saturn:'土星'} as Record<string,string>)[id];
                      return <tr key={id}>
                        <td><strong>{name}</strong></td>
                        <td>{display(row.sthana?.virupa)}</td><td>{display(row.dig)}</td>
                        <td>{display(row.kala?.virupa)}</td><td>{display(row.cheshta?.virupa)}</td>
                        <td>{display(row.naisargika)}</td><td>{display(row.drik?.virupa)}</td>
                        <td><strong className="horosa-india-emph">{display(row.totalVirupa)}</strong></td>
                      </tr>;
                    })}
                  </tbody>
                </SharedTable>
              ) : <ResultFeedback  status={<>本次排盘未返回 Rust Shadbala 六力数据。</>} />}
              {jyotish?.shadbalaBphs?.anyPending && (
                <div className="horosa-india-card-note">部分六力项目仍标记为待完成，显示数值不代表全部项目已经验证。</div>
              )}
            </SharedCard>
          </div>
        )}

        {/* TAB 3: 大运 (Dashas) - 1:1 Matching the screenshot! */}
        {activeTab === 'dashas' && (
          <div className="horosa-india-tab-pane horosa-india-dasha-panel">
            {/* Top 3 Apple HIG Dropdown Selectors */}
            <div className="horosa-india-dasha-syssel">
              <div className="horosa-india-dasha-syssel-row">
                <XQSelect
                  label="大运体系"
                  value={dashaSystem}
                  onChange={(val) => { const next = String(val); setDashaSystem(next); setDrillPath([]); onRecalculate?.({ dashaSystem: next }); }}
                  options={INDIA_DASHA_SYSTEM_OPTIONS}
                />

                <XQSelect
                  label="起点"
                  value={dashaSeed}
                  onChange={(val) => { const next = String(val); setDashaSeed(next); onRecalculate?.({ dashaSeed: next }); }}
                  options={INDIA_DASHA_SEED_OPTIONS}
                />

                <XQSelect
                  label="年长"
                  value={yearLength}
                  onChange={(val) => { const next = Number(val); setYearLength(next); setDrillPath([]); onRecalculate?.({ dashaYearLength: next }); }}
                  options={INDIA_DASHA_YEAR_OPTIONS}
                />
              </div>
              <div className="horosa-india-card-note">
                当前选择 {yearLength} 日/年；运期依据原生结果及各体系周期比例展开。
              </div>
            </div>

            {!dashaResult && !hasSudarshanaRows && (
              <ResultFeedback className="horosa-india-card-note" status={<>
                {nativeDasha?.reason === 'condition_not_met'
                  ? '此盘不满足该条件大运的适用条件。'
                  : '当前大运体系无已验证的 Rust 原生运期数据。'}
              </>} />
            )}
            {/* Overview Summary Card */}
            {dashaResult && (
              <SharedCard as="div" size="sm" className={`${INFO_CARD} horosa-info-card horosa-india-dasha-overview`}>
                <SharedSectionHeader title={<>{nativeDasha?.system || dashaSystem} 原生大运</>} titleAs="h3" titleClassName="horosa-info-card-title" />
                {nativeDasha?.moonNakshatra && (
                  <>
                    <div className="horosa-info-row">
                      <span>{dashaSeed === 'moon' ? '月宿' : '起点宿'}</span>
                      <strong>{dashaResult.nakshatra.index}. {dashaResult.nakshatra.name}</strong>
                    </div>
                    <div className="horosa-info-row">
                      <span>运元</span>
                      <strong>{dashaResult.nakshatra.lord.label} · {dashaResult.nakshatra.lord.en}</strong>
                    </div>
                  </>
                )}
                {typeof nativeDasha?.firstBalanceYears === 'number' && (
                  <div className="horosa-info-row">
                    <span>出生余运</span>
                    <strong>{formatDuration(dashaResult.firstBalanceYears)}</strong>
                  </div>
                )}
                <div className="horosa-info-row">
                  <span>当前</span>
                  <strong>
                    {dashaResult.currentLord
                      ? `${dashaResult.currentLord.label} · ${dashaResult.currentLord.en}`
                      : '—'}
                  </strong>
                </div>
              </SharedCard>
            )}

            {/* Dasha Drill Section */}
            {dashaResult && <div className="horosa-india-dasha-drill" aria-label="大运运期">
              {/* Breadcrumbs */}
              <div className="horosa-india-dasha-crumbs">
                <ShadcnButton unstyled
                  type="button"
                  className={`horosa-india-dasha-crumb ${drillCrumbs.length === 0 ? 'is-current' : ''}`}
                  onClick={() => setDrillPath([])}
                >
                  大运
                </ShadcnButton>
                {drillCrumbs.map((item, index) => (
                  <span className="horosa-india-dasha-crumb-seg" key={`${item.lord.key}-${index}`}>
                    <span className="horosa-india-dasha-crumb-sep">›</span>
                    <ShadcnButton unstyled type="button" className={`horosa-india-dasha-crumb ${index === drillCrumbs.length - 1 ? 'is-current' : ''}`} onClick={() => setDrillPath(drillPath.slice(0, index + 1))}>
                      <strong>{item.lord.label}</strong>
                      <em>{['小运', '子运', '微运', '息运'][index]}</em>
                    </ShadcnButton>
                  </span>
                ))}
              </div>

              {/* Head */}
              <div className="horosa-india-dasha-drill-head">
                <span>{['大运 · Mahā', '小运 · Antar', '子运 · Pratyantar', '微运 · Sūkṣma', '息运 · Prāṇa'][drillCrumbs.length]}</span>
                <em>{drillItems.length} 段</em>
              </div>

              {/* Dasha List Rows */}
              <div className="horosa-india-dasha-drill-list">
                {drillItems.map((item: any, idx: number) => {
                  const canDrill = drillCrumbs.length < 4 && childrenOf(item, drillCrumbs.length).length > 0;
                  const content = <>
                    <span className="horosa-india-dasha-drill-lord"><strong>{item.lord.label}</strong><em>{item.lord.en}</em>{item.active && <span className="horosa-india-dasha-cur-badge">当前</span>}</span>
                    <span className="horosa-india-dasha-drill-meta"><span>{item.startStr && item.endStr ? `${item.startStr} ~ ${item.endStr}` : '起止日历日期未提供'}</span>
                      <em>{drillCrumbs.length >= 3 ? formatDurationFine(item.years, activeYearDays) : formatDuration(item.years)} {typeof item.startAge === 'number' && typeof item.endAge === 'number' ? `${formatAge(item.startAge)}~${formatAge(item.endAge)}` : (!item.startStr || !item.endStr ? '仅源数据年限' : '')}</em></span>
                    {canDrill && <span className="horosa-india-dasha-drill-chev">▸</span>}
                  </>;
                  return canDrill ? <ShadcnButton unstyled type="button" key={`${item.lord.key}-${idx}`} className={`horosa-india-dasha-drill-row is-drillable ${item.active ? 'is-current' : ''}`} onClick={() => setDrillPath([...drillPath, idx])}>{content}</ShadcnButton>
                    : <div key={`${item.lord.key}-${idx}`} className={`horosa-india-dasha-drill-row ${item.active ? 'is-current' : ''}`}>{content}</div>;
                })}
              </div>
            </div>}
            <VedicDashaExtras jyotish={jyotish} birthDate={birth.date} birthTime={birth.time} birthZone={birth.zone} chartParams={chartParams} yearLength={activeYearDays} onRecalculate={onRecalculate} />
          </div>
        )}

        {/* 五支 Panchanga：原生 tithi/vara/nakshatra/yoga/karana。 */}
        {activeTab === 'panchanga' && (
          <div className="horosa-india-tab-pane">
            <VedicChartSummary chartObj={chartObj} />
            <VedicPanchangaPanel jyotish={jyotish} nakshatraCount={Number(chartParams?.indiaNakScheme || 27)} />
          </div>
        )}

        {/* 八分 Ashtakavarga：原生 BAV/SAV/Pinda。 */}
        {activeTab === 'ashtaka' && (
          <div className="horosa-india-tab-pane">
            <VedicAshtakavargaPanel jyotish={jyotish} />
            <SharedCard as="div" size="sm" className={`${INFO_CARD} horosa-info-card`} style={{ marginTop: 10 }}>
              <SharedSectionHeader title={<>Bhava Chalit · 实际分宫宫头 / 宫力</>} titleAs="h3" titleClassName="horosa-info-card-title" />
              {Array.isArray(chartObj?.chart?.houses) && chartObj.chart.houses.length === 12 ? (
                <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="horosa-india-shad-table">
                  <thead><tr><th>宫位</th><th>宫头星座</th><th>宫头黄经</th><th>Bhava Bala 宫力 (Virupa)</th></tr></thead>
                  <tbody>
                    {chartObj.chart.houses.map((h: any, index: number) => {
                      const strength = jyotish?.bhavaBala?.houses?.find((s: any) => s.house === index + 1);
                      return <tr key={h.id || index}>
                        <td>第 {index + 1} 宫</td>
                        <td>{h.sign || '—'}</td>
                        <td>{typeof h.lon === 'number' ? h.lon.toFixed(6) + '°' : '—'}</td>
                        <td>{typeof strength?.totalVirupa === 'number' ? strength.totalVirupa.toFixed(2) : '—'}</td>
                      </tr>;
                    })}
                  </tbody>
                </SharedTable>
              ) : <ResultFeedback  status={<>本次排盘未返回十二宫真实宫头坐标。</>} />}
              {jyotish?.bhavaBala?.anyPending && <div className="horosa-india-card-note">宫力计算存在原生待完成项。</div>}
            </SharedCard>
          </div>
        )}

        {/* KP 择时/副星：原生层级、当令星、指示星、日出日落与三类忌时窗口；下接 Muhurta 全量。 */}
        {activeTab === 'kp' && (
          <div className="horosa-india-tab-pane">
            <VedicKpTimingPanel jyotish={jyotish} />
            <VedicMuhurtaPanel jyotish={jyotish} />
          </div>
        )}

        {/* Yoga 瑜伽格局：原生规则引擎 items。 */}
        {activeTab === 'yoga' && (
          <div className="horosa-india-tab-pane">
            <VedicYogaPanel jyotish={jyotish} ruleTable={<VedicYogaRuleTable data={jyotish.yogaTable} />} />
          </div>
        )}

        {/* 副星 Upagraha / 特殊上升。 */}
        {activeTab === 'upagraha' && (
          <div className="horosa-india-tab-pane">
            <VedicUpagrahaPanel jyotish={jyotish} />
          </div>
        )}

        {/* 映象 Arudha / Jaimini。 */}
        {activeTab === 'arudha' && (
          <div className="horosa-india-tab-pane">
            <VedicArudhaPanel jyotish={jyotish} />
          </div>
        )}

        {/* 行运 Gochara / Sade Sati。 */}
        {activeTab === 'transit' && (
          <div className="horosa-india-tab-pane">
            <VedicTransitPanel jyotish={jyotish} chartParams={chartParams} onRecalculate={onRecalculate} />
            <VedicTransitEvents params={chartParams || chartObj?.params || {}} start={chartParams?.transitDate || jyotish?.gochara?.transitDate} />
          </div>
        )}

        {/* 年度 Tajaka / Varshaphala：原生 chart 结果已含 tajaka 段。 */}
        {activeTab === 'annual' && (
          <div className="horosa-india-tab-pane">
            <VedicAnnualPanel jyotish={jyotish} chartParams={chartParams} onRecalculate={onRecalculate} />
          </div>
        )}

        {/* 化解 Remedies。 */}
        {activeTab === 'remedies' && (
          <div className="horosa-india-tab-pane">
            <VedicRemediesPanel jyotish={jyotish} />
          </div>
        )}

        {/* 敌友 Graha Maitri / 合婚。 */}
        {activeTab === 'friendship' && (
          <div className="horosa-india-tab-pane">
            <VedicFriendshipPanel jyotish={jyotish} />
          </div>
        )}

        {/* 问事：三流派统一问事 + KP / Tajika / Parashari 分盘。 */}
        {activeTab === 'prashna' && (
          <div className="horosa-india-tab-pane horosa-india-form-pane">
            <VedicUnifiedPrashnaPanel
              fields={{ ...(chartParams || {}), date: birthDate, time: birthTime }}
              chartParams={chartParams}
            />
            <details>
              <summary>KP 问事</summary>
              <VedicKpHoraryPanel
                fields={{ ...(chartParams || {}), date: birthDate, time: birthTime }}
                chartParams={chartParams}
              />
            </details>
            <details>
              <summary>Tājika 问事</summary>
              <VedicTajikaHoraryPanel
                fields={{ ...(chartParams || {}), date: birthDate, time: birthTime }}
                chartParams={chartParams}
              />
            </details>
            <details>
              <summary>Parāśarī 问事</summary>
              <VedicParashariHoraryPanel
                fields={{ ...(chartParams || {}), date: birthDate, time: birthTime }}
                chartParams={chartParams}
              />
            </details>
          </div>
        )}

        {/* 校时：原生扫描 + 规则。 */}
        {activeTab === 'rectify' && (
          <div className="horosa-india-tab-pane horosa-india-form-pane">
            <SharedCard as="section" size="sm" className={`${INFO_CARD} horosa-info-card`}>
              <SharedSectionHeader title={<>出生时间校正 · 半自动</>} titleAs="h3" titleClassName="horosa-info-card-title" />
              <div className="horosa-info-row"><span>当前采用时间</span><strong>{chartObj?.params?.birth?.split(' ')[1] || chartParams?.time || '未取数'}</strong></div>
              <div className="horosa-info-row"><span>岁差制</span><strong>{chartObj?.params?.ayanamsaLabel || '未取数'}</strong></div>
            </SharedCard>
            <SharedCard as="section" size="sm" className={`${INFO_CARD} horosa-info-card`}>
              <SharedSectionHeader title={<>边界提示</>} titleAs="h3" titleClassName="horosa-info-card-title" />
              {Array.isArray(jyotish?.sensitivePoints?.gandanta?.hits) ? (
                jyotish.sensitivePoints.gandanta.hits.length ? <div className="horosa-india-data-list">{jyotish.sensitivePoints.gandanta.hits.map((hit: any, index: number) => <div className="horosa-india-reference-row" key={`${hit.body || index}-${index}`}>
                  <strong>{hit.bodyLabel || hit.body || '未取数'}</strong><span className="horosa-india-reference-value">
                    {hit.gandanta && <small>Gandanta {hit.gandanta.junctionLabel || '未取数'} · 距界 {hit.gandanta.arcminToBoundary ?? '未取数'}′</small>}
                    {hit.rasiSandhi && <small>Sandhi {hit.rasiSandhi.position === 'sign_end' ? '座末' : hit.rasiSandhi.position === 'sign_start' ? '座初' : '未取数'} · 距界 {hit.rasiSandhi.arcminToBoundary ?? '未取数'}′</small>}
                  </span></div>)}</div> : <p className="horosa-india-card-note">本次排盘没有返回边界命中。</p>
              ) : <ResultFeedback className="horosa-india-card-note" status={<>本次排盘未返回边界数据，未取数。</>} />}
            </SharedCard>
            <details className="horosa-info-card horosa-india-tool-details"><summary>打开校时器</summary>
            <VedicRectificationScanPanel
              fields={{ ...(chartParams || {}), date: birthDate, time: birthTime }}
              chartParams={chartParams}
            />
            <VedicRectificationRulesPanel />
            </details>
          </div>
        )}

        {/* 纳迪：Bhrigu Bindu / D150 / 组合 / 互换。 */}
        {activeTab === 'nadi' && (
          <div className="horosa-india-tab-pane">
            <VedicNadiPanel jyotish={jyotish} />
          </div>
        )}

        {activeTab === 'extra' && <div className="horosa-india-tab-pane"><VedicExtraTables data={jyotish.extraTables} /></div>}

      </div>
    </Tabs>
  );
};
