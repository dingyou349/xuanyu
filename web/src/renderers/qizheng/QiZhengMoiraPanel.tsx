import { Table as SharedTable } from "@/components/ui/table";
import React, { useState, useMemo, useEffect, useId } from 'react';
import { InspectorTabStrip } from "@/components/workbench/InspectorTabStrip";
import { registerAiSnapshot } from '../../ai/snapshotRegistry';
import { saveTechniqueSnapshot } from '../../ai/techniqueSnapshots';
import { buildKinAstroSnapshotText, buildQizhengkinSections } from '../../ai/original/eastern';
import { invokeUniversalBackendRpc } from '../../platform/tauriBridge';
import {
  evaluateQizhengMoiraPatterns,
  type QizhengPatternResult,
} from '../../platform/qizheng/qizhengMoiraRules';
import {
  contractQizhengNatalView,
  isQizhengkinContract,
  normalizeQizhengNatal,
  normalizeQizhengkinContract,
} from './qizhengNatalNormalize';
import { QiZhengGuolaoAncientPanel } from './QiZhengGuolaoAncientPanel';
import { QiZhengElectionSnapshotPanel } from './QiZhengElectionSnapshotPanel';
import { QiZhengElectionDynamicPanel } from './QiZhengElectionDynamicPanel';
import { computeMoiraAspectPairs, findMoiraObject, moiraDisplayPosition, moiraDisplayCoordinate, moiraAspectRows, moiraCoordinateNotice, withMoiraAspectSnapshot } from './qizhengAspects';
import { guolaoAscModeLines, guolaoLifeCoordinates } from './qizhengFullChart';
import { moiraTenGodName, type MoiraYearContext } from './qizhengMoiraStudy';
import { coordinateMinutes } from '../../ai/mountSourceValidation';
import {
  HOUSE_BRANCH,
  SIGN_NAMES,
  TWELVE_SIGNS,
  MOIRA_PLANET_DEFS,
  HUAYAO_A,
  starCombust,
  starMotionState,
} from './qizhengConstants';
import {
  buildGuolaoMoiraInfoFacts,
  guolaoShenShaTip,
  mansionAtLongitude,
  normalizeHuayaoStar,
  palaceLimitYears,
  palaceLordName,
  reportStarText,
  resolveShenshaNames,
  resolveBranchShensha,
  stellarTableOf,
  sunriseText,
  sunsetText,
} from './qizhengMoiraTables';
import { apparentSolarText, lunarText, pickDeepValue } from './qizhengWheelCaptions';
import { qizhengLifeFields, qizhengLunarMonth, qizhengLunarText, qizhengReportStar, qizhengSelfFields, qizhengSunTimes, qizhengTrueSolarText } from './qizhengLocalDerived';

/** 非契约路径沿用原版快照构建器；缺少真实星曜时不生成内容。 */
function qizhengkinNatalSnapshot(result: any): string {
  try {
    const pan = buildQizhengkinSections(result);
    const text = pan ? buildKinAstroSnapshotText(pan) : '';
    return text && !/^暂无 kinastro 数据$/.test(text.trim()) ? text : '';
  } catch {
    return '';
  }
}

export interface QiZhengMoiraPanelProps {
  rootValue?: any;
  value?: any;
  params?: any;
  transitParams?: any;
  display?: Record<string, any>;
  fields?: Record<string, any>;
  /** 同参本命西方盘（原版 Moira /chart）：政余格局与宿界规则与其同源。 */
  moiraChart?: any;
  transitValue?: any;
  transitEnabled?: boolean;
  transitLoading?: boolean;
  transitIssue?: string;
  birthYearStars?: MoiraYearContext;
  transitYearStars?: MoiraYearContext;
  /** The chart whose saved inputs produced this result; omitted for an uncommitted draft. */
  snapshotSourceSignature?: string;
  electionReading?: React.ReactNode;
  studyTab?: QiZhengTab | null;
  onStudyTabChange?: (value: QiZhengTab) => void;
}

export type QiZhengTab = 'overview' | 'stars' | 'palace' | 'gods' | 'limits' | 'judgment' | 'transit' | 'mansions' | 'pattern' | 'aspects' | 'ancient' | 'election' | 'pick';
const QIZHENG_TABS: Array<{ value: QiZhengTab; label: string }> = [
  { value: 'overview', label: '概览' }, { value: 'stars', label: '星度' },
  { value: 'palace', label: '宫限' }, { value: 'gods', label: '神煞' },
  { value: 'pattern', label: '格局' }, { value: 'aspects', label: '相位' },
  { value: 'limits', label: '年限' }, { value: 'judgment', label: '断语' },
  { value: 'transit', label: '流时' }, { value: 'mansions', label: '宿度' },
  { value: 'ancient', label: '古历' }, { value: 'election', label: '择日判据' },
];

function YearStarGroups({ title, context, sequence }: { title: string; context: MoiraYearContext; sequence: unknown }) {
  if (!context.groups?.length) return null;
  return <section aria-label={title} className="grid gap-2 rounded-md border border-xy-border bg-xy-surface px-2.5 py-2">
    <div className="flex flex-wrap items-baseline justify-between gap-1">
      <h4 className="m-0 text-xs font-semibold text-xy-text">{title}</h4>
      <span className="text-xs text-xy-text-secondary">{[context.yearPole, context.yearStar && `首曜 ${context.yearStar}`].filter(Boolean).join(' · ')}</span>
    </div>
    <dl className="m-0 divide-y divide-xy-border text-xs">
      {context.groups.map(({ main, mainStar, items }, index) => <div key={`${main}-${index}`} className="grid grid-cols-[5.5em_minmax(0,1fr)] items-baseline gap-x-2 py-1.5">
        <dt className="flex items-baseline gap-1 font-semibold text-xy-text">
          <span>{moiraTenGodName(main, sequence)}</span>
          {mainStar && <span className="font-medium text-xy-accent">{mainStar}</span>}
        </dt>
        <dd className="m-0 flex flex-wrap gap-x-2 gap-y-1 text-xy-text-secondary">
          {items.slice(1).map(({ name, star }, itemIndex) => <span key={`${name}-${itemIndex}`}>
            {name}{star && <span className="ml-0.5 text-xy-accent">{star}</span>}
          </span>)}
        </dd>
      </div>)}
    </dl>
  </section>;
}

function QiZhengRunLaw({ law, summary = false }: { law: ReturnType<typeof buildGuolaoMoiraInfoFacts>['runLaw']; summary?: boolean }) {
  const type = law?.type;
  const title = type === 'dongwei' ? '洞微大限' : type === 'tong' ? '童限'
    : type === 'minor' ? '小限' : type === 'month' ? '月限' : '百六大限';
  const dongwei = type === 'dongwei';
  const activeIndex = dongwei ? law.rows.findIndex((row: { fromAge: number; toAge: number }) =>
    law.age !== null && law.age >= row.fromAge && law.age < row.toAge) : law?.curIdx;
  const active = law?.rows?.[activeIndex];
  return (
    <div className="horosa-guolao-moira-section">
      <div className="horosa-guolao-moira-section-title">行运法 · {title}</div>
      {!law ? (
        <div className="horosa-guolao-moira-empty">未取数（当前限法的盘面资料不足）</div>
      ) : type === 'tong' || type === 'month' || type === 'minor' || dongwei || summary ? (
        <div className="horosa-guolao-moira-kv-grid">
          {type === 'tong' ? <>
            <div className="horosa-guolao-moira-kv"><span>{law.baseName} · 出童限</span><strong>{law.exitAge} 岁</strong></div>
            <div className="horosa-guolao-moira-kv"><span>行限顺序</span><strong>{law.palaces.join(' → ')}</strong></div>
          </> : type === 'month' || type === 'minor' ? <>
            <div className="horosa-guolao-moira-kv"><span>{law.age} 岁 · 行限</span><strong>{law.palaceZi} · {law.palaceName}</strong></div>
            {type === 'month' && <div className="horosa-guolao-moira-kv"><span>生月</span><strong>{law.bMonth} 月</strong></div>}
          </> : dongwei ? <>
            <div className="horosa-guolao-moira-kv"><span>起限年龄</span><strong>{law.startAge} 岁</strong></div>
            <div className="horosa-guolao-moira-kv"><span>当前限度</span><strong>{active && law.curDiaodu ? `${active.palace} · ${law.curDiaodu.deg}°` : '未到起限或超出限表'}</strong></div>
          </> : (
            <div className="horosa-guolao-moira-kv"><span>当前限</span><strong>{active ? `${active.palace} · ${active.fromAge}–${active.toAge} 岁` : '不在限表范围内'}</strong></div>
          )}
        </div>
      ) : null}
      {!summary && law?.rows?.length > 0 && (
        <SharedTable aria-label={title} density="compact" containerProps={{ className: 'qizheng-table-container' }} className="qizheng-data-table">
          <thead><tr><th>宫</th><th>年数</th><th>起止年龄</th><th>{dongwei ? '入宫度' : '起止公历'}</th></tr></thead>
          <tbody>
            {law.rows.map((row: { index: number; palace: string; years: number; fromAge: number; toAge: number; entryDeg?: number; fromYear?: number; toYear?: number }, index: number) => (
              <tr key={row.index} className={activeIndex === index ? 'is-current' : undefined} aria-current={activeIndex === index || undefined}>
                <td>{row.palace}</td><td>{row.years}</td><td>{row.fromAge}–{row.toAge}</td>
                <td>{dongwei ? `${row.entryDeg}°` : `${row.fromYear}–${row.toYear}`}</td>
              </tr>
            ))}
          </tbody>
        </SharedTable>
      )}
    </div>
  );
}

export const QiZhengMoiraPanel: React.FC<QiZhengMoiraPanelProps> = ({
  rootValue: rawRootValue,
  value,
  params,
  transitParams,
  display = {},
  fields,
  moiraChart,
  transitValue,
  transitEnabled,
  transitLoading,
  transitIssue,
  birthYearStars,
  transitYearStars,
  snapshotSourceSignature,
  electionReading,
  studyTab,
  onStudyTabChange,
}) => {
  // 契约全段由 `/charts/calculate {kind:"qizhengkin"}` 提供；这里只补星曜
  // UI 标识别名，不改动任何真实数值。非契约结果原样返回。
  const rootValue = useMemo(() => normalizeQizhengkinContract(rawRootValue), [rawRootValue]);
  const contractPan = useMemo(
    () => (isQizhengkinContract(rootValue) ? rootValue : null),
    [rootValue],
  );
  const contractQz = contractPan?.qizheng;
  const contractNatalView = useMemo(
    () => (contractPan ? contractQizhengNatalView(contractPan) : null),
    [contractPan],
  );
  const contractMeta = (rootValue as any)?.qizhengkinContract;
  // 回退路径：hook 已把真实 qizheng/natal 本命盘写入 result，面板不再重复请求。
  const fullSource = rawRootValue?.guolaoSource === 'full-astrology';
  const rootedNatal = useMemo(() => {
    if (fullSource && Array.isArray(rawRootValue?.chart?.objects)) return {
      chart: rawRootValue.chart, planets: rawRootValue.chart.objects,
      houses: rawRootValue.chart.houses, bazi: rawRootValue.chart.nongli?.bazi,
    };
    return rawRootValue && Array.isArray(rawRootValue.planets) ? rawRootValue : null;
  }, [rawRootValue, fullSource]);

  const tabId = useId();
  const [localTab, setLocalTab] = useState<QiZhengTab | null>(null);
  const selectedTab = studyTab ?? localTab;
  const kinStyle = params?.chartStyle === 'qizhengkin' || params?.chartStyle === 'vertical';
  const readingTabs = QIZHENG_TABS.filter(tab => !kinStyle ||
    ((tab.value !== 'gods' || display.showShensha !== false) && (tab.value !== 'judgment' || display.showZhangguo !== false)));
  const tabs = electionReading ? [{ value: 'pick' as const, label: '择日' }, ...readingTabs] : readingTabs;
  const activeTab = selectedTab && tabs.some(tab => tab.value === selectedTab) ? selectedTab : tabs[0].value;

  // ── 七政本命 step1：原生 qizheng/natal（真实黄经/黄纬/逆行/宿度/宫位/立命） ──
  // 只在原生端且出生时刻/坐标齐全时取数；失败**不回落**任何近似盘，直接把原因显示出来。
  const [nativeNatal, setNativeNatal] = useState<{ key: string; value: any } | null>(null);
  const [nativeError, setNativeError] = useState<string>('');
  const natalParams = useMemo(() => {
    const src = params || {};
    const lat = Number(src.latitude ?? src.lat);
    const lon = Number(src.longitude ?? src.lon);
    if (!src.date || !src.time || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    return {
      date: String(src.date),
      time: String(src.time),
      zone: String(src.zone || '+08:00'),
      latitude: lat,
      longitude: lon,
      gender: typeof src.gender === 'number' ? (src.gender === 0 ? 'female' : 'male') : String(src.gender || ''),
    };
  }, [params]);
  const natalKey = natalParams ? JSON.stringify(natalParams) : '';
  // Do not render or save an old asynchronous result under new input props,
  // even during the render before the request effect clears its state.
  const effectiveNatal = contractNatalView || rootedNatal || (nativeNatal?.key === natalKey ? nativeNatal.value : null);

  useEffect(() => {
    let cancelled = false;
    setNativeNatal(null);
    setNativeError('');
    // 契约全段或 hook 已回退写入的真实本命盘 → 直接驱动盘面，不再重复请求。
    if (contractNatalView || rootedNatal) return () => { cancelled = true; };
    if (!natalParams) return () => { cancelled = true; };
    invokeUniversalBackendRpc<any>('qizheng/natal', natalParams)
      .then((res) => {
        if (cancelled) return;
        const result = res?.Result ?? res;
        if (!result || typeof result !== 'object' || !Array.isArray(result.planets)) {
          setNativeError('原生 qizheng/natal 未返回可用本命盘（缺 planets）');
          return;
        }
        setNativeNatal({ key: natalKey, value: normalizeQizhengNatal(result) });
      })
      .catch((error) => {
        if (cancelled) return;
        setNativeNatal(null);
        setNativeError(String(error instanceof Error ? error.message : error));
      });
    return () => {
      cancelled = true;
    };
  }, [natalParams, natalKey, contractNatalView, rootedNatal]);

  // ── 流时：按当前流年目标时刻重算原生 qizheng/natal，只显示真实行运星曜 ──
  const [transitNatal, setTransitNatal] = useState<any>(null);
  const [transitError, setTransitError] = useState('');
  const transitNatalParams = useMemo(() => {
    if (!natalParams || !transitParams?.date) return null;
    return {
      ...natalParams,
      date: String(transitParams.date),
      time: String(transitParams.time || '12:00:00'),
    };
  }, [natalParams, transitParams?.date, transitParams?.time]);

  useEffect(() => {
    let cancelled = false;
    setTransitNatal(null);
    setTransitError('');
    // 契约模式只认契约 `qizheng.transit`；为 null 时显示未取数，
    // 不用本命盘或另一通道的重算结果冒充契约流时。
    if (contractPan || fullSource) return () => { cancelled = true; };
    if (!transitNatalParams) return () => { cancelled = true; };
    invokeUniversalBackendRpc<any>('qizheng/natal', transitNatalParams)
      .then((res) => {
        if (cancelled) return;
        const result = res?.Result ?? res;
        if (!result || typeof result !== 'object' || !Array.isArray(result.planets)) {
          setTransitError('原生 qizheng/natal 未返回可用流时盘（缺 planets）');
          return;
        }
        setTransitNatal(result);
      })
      .catch((error) => {
        if (cancelled) return;
        setTransitNatal(null);
        setTransitError(String(error instanceof Error ? error.message : error));
      });
    return () => {
      cancelled = true;
    };
  }, [transitNatalParams, contractPan, fullSource]);

  // 完整盘事实使用选定命度的盘面坐标；旧契约沿用其立命字段。
  const factsRoot = useMemo(() => {
    // 占星上升档必须用上升点；仅日出/遇卯/赤黄转换等非上升档才让立命黄经生效。
    const lifeMode = String(params?.guolaoLifeMode || 'asc');
    const hideAscendant = fullSource || lifeMode !== 'asc';
    const chart = effectiveNatal?.chart
      ? {
          ...effectiveNatal.chart,
          ...(hideAscendant ? { ascendant: undefined, ascendantText: undefined } : {}),
          ...(fullSource ? { liming: undefined } : {}),
        }
      : null;
    // 原生 `qizheng/natal` 现在自带真实四柱（契约同形 snake_case 字段）；把它并入
    // facts 根，`buildGuolaoMoiraInfoFacts` 的 `resolveBaziPillars` 才能取到真值。
    const bazi = effectiveNatal?.bazi ?? (rootValue as any)?.bazi;
    if (!chart && !bazi) return rootValue;
    return {
      ...(rootValue || {}),
      ...(chart ? { chart } : {}),
      ...(bazi ? { bazi } : {}),
      params: { ...(rootValue?.params || {}), ...(natalParams || {}) },
    };
  }, [effectiveNatal, rootValue, natalParams, params?.guolaoLifeMode, fullSource]);

  const natalChart = useMemo(() => {
    if (effectiveNatal?.chart) {
      return {
        ...effectiveNatal.chart,
        planets: effectiveNatal.planets,
        houses: effectiveNatal.houses,
      };
    }
    return rootValue?.chart || rootValue?.qizheng?.chart || rootValue?.qizheng || {};
  }, [effectiveNatal, rootValue]);

  // 契约未提供的展示字段从真实输入与盘面当前坐标补算。
  const localSun = useMemo(() => qizhengSunTimes(params), [params]);
  const localSelfFields = useMemo(() => qizhengSelfFields(natalChart, params), [natalChart, params]);
  const localLifeFields = useMemo(() => qizhengLifeFields(natalChart, params), [natalChart, params]);
  const localBirthLunarMonth = useMemo(() => qizhengLunarMonth(params), [params]);
  const factsRootWithLocal = useMemo(() => {
    const base: any = factsRoot || {};
    const lunar = localBirthLunarMonth !== null ? { lunarMonthNum: localBirthLunarMonth } : {};
    if (!base.chart || typeof base.chart !== "object") {
      return { ...base, ...localSelfFields, ...localLifeFields, ...lunar };
    }
    return { ...base, ...lunar, chart: { ...base.chart, ...localSelfFields, ...localLifeFields } };
  }, [factsRoot, localSelfFields, localLifeFields, localBirthLunarMonth]);
  const facts = useMemo(() => {
    return buildGuolaoMoiraInfoFacts({
      rootValue: factsRootWithLocal,
      value,
      params,
      transitParams,
      transitValue,
      display,
      fields,
    });
  }, [factsRootWithLocal, value, params, transitParams, transitValue, display, fields]);

  const stellar = useMemo(() => fullSource && (!Array.isArray(natalChart?.fixedStarSu28) || natalChart.fixedStarSu28.length !== 28)
    ? [] : stellarTableOf(natalChart), [natalChart, fullSource]);

  const transitPlanets = useMemo(() => {
    const raw = fullSource ? transitValue?.chart?.objects : transitNatal?.planets;
    if (!Array.isArray(raw)) return [];
    const fixed = transitValue?.chart?.fixedStarSu28;
    const transitStellar = fullSource && Array.isArray(fixed) && fixed.length === 28 &&
      fixed.every((star: any) => star?.name && star?.ra !== null && star?.ra !== undefined &&
        star?.ra !== '' && Number.isFinite(Number(star.ra))) ? stellarTableOf(transitValue.chart) : [];
    const list = fullSource ? MOIRA_PLANET_DEFS.map(def => ({ def, item: findMoiraObject(raw, def) })).filter(row => row.item)
      : raw.map((item: any) => ({ item, def: null }));
    return list.map(({ item, def }: any) => {
      const lonRaw = item?.longitude ?? item?.lon ?? (fullSource ? undefined : item?.ra);
      const lon = lonRaw === null || lonRaw === undefined || lonRaw === '' ? null : Number(lonRaw);
      const safeLon = lon !== null && Number.isFinite(lon) ? ((lon % 360) + 360) % 360 : null;
      const degree = fullSource ? (moiraDisplayPosition(item, transitValue?.chart, params)?.degree ?? null) : safeLon;
      const coordinate = fullSource ? moiraDisplayCoordinate(item, transitValue?.chart, params) : '黄经';
      const at = degree == null || (fullSource && !transitStellar.length) ? null
        : mansionAtLongitude(degree, fullSource ? transitStellar : stellar);
      return {
        id: def?.id ?? item?.id ?? item?.label ?? item?.name ?? '—',
        label: def?.fullName ?? item?.label ?? item?.name ?? item?.id ?? '—',
        lon: safeLon, displayDegree: degree, coordinate,
        mansion: typeof item?.mansion === 'string' ? item.mansion : (at ? `${at.name}宿 ${at.degree.toFixed(1)}°` : '未取数'),
      };
    });
  }, [transitNatal, transitValue, fullSource, stellar, params]);

  const nativeSu28 = useMemo(
    () => Array.isArray(natalChart?.fixedStarSu28) && natalChart.fixedStarSu28.length === 28,
    [natalChart],
  );

  // 本命星曜：完整盘按当前仪制定位，另保留真实黄经供需要黄道的计算。
  const natalPlanets = useMemo(() => {
    const raw = natalChart?.objects || natalChart?.planets || natalChart?.qizheng?.planets
      || rootValue?.qizheng?.planets || rootValue?.planets || [];
    const sourceObj: Record<string, any> = {};
    if (Array.isArray(raw)) {
      raw.forEach((cur: any) => {
        if (!cur) return;
        if (cur.id) sourceObj[cur.id] = cur;
        if (cur.name) sourceObj[cur.name] = cur;
        if (cur.label) sourceObj[cur.label] = cur;
        if (cur.fullName) sourceObj[cur.fullName] = cur;
      });
    } else if (raw && typeof raw === 'object') {
      Object.entries(raw).forEach(([k, v]) => {
        sourceObj[k] = v;
      });
    }

    const sunFound = sourceObj['Sun'] || sourceObj['日'] || sourceObj['太阳'];
    const sunLonRaw = sunFound?.longitude ?? sunFound?.lon ?? sunFound?.ra;
    const sunLon = fullSource ? (moiraDisplayPosition(sunFound, natalChart, params)?.degree ?? null)
      : (sunLonRaw !== undefined && sunLonRaw !== null && sunLonRaw !== '' && Number.isFinite(Number(sunLonRaw)) ? Number(sunLonRaw) : null);

    return MOIRA_PLANET_DEFS.map((def) => {
      const found = (fullSource && Array.isArray(raw) ? findMoiraObject(raw, def) : null)
        || sourceObj[def.id] || sourceObj[def.label] || sourceObj[def.fullName];
      const lonRaw = found?.longitude ?? found?.lon;
      const lon = lonRaw !== undefined && lonRaw !== null && lonRaw !== '' && Number.isFinite(Number(lonRaw))
        ? ((Number(lonRaw) % 360) + 360) % 360 : null;
      const displayDegree = fullSource ? (moiraDisplayPosition(found, natalChart, params)?.degree ?? null) : lon;
      const coordinate = fullSource ? moiraDisplayCoordinate(found, natalChart, params) : '黄经';
      const zhi = displayDegree === null ? null : TWELVE_SIGNS[(Math.floor(displayDegree / 30) + 11) % 12] || null;
      // 庙旺（殿/垣/庙/旺/乐…）仍按既有验收口径留白：只认盘面显式给出的 dignity。
      const dignity = found?.dignity || '';
      const speedRaw = found?.speed ?? found?.dailySpeed ?? found?.lonspeed;
      const speed = speedRaw !== undefined && speedRaw !== null && speedRaw !== '' && Number.isFinite(Number(speedRaw))
        ? Number(speedRaw) : null;
      // 契约/原生没给速度时，行度仍可用盘面显式顺逆；升顶角点无自行。
      const explicitMotion = !speed && def.type !== 'angle' && typeof found?.motion === 'string'
        ? found.motion.replace(/行$/, '')
        : '';
      const motion = speed !== null
        ? starMotionState(def.label, speed, starCombust(def.label, displayDegree ?? undefined, sunLon ?? undefined))
        : (found ? (explicitMotion || starMotionState(def.label, undefined)) : '');
      const mansion = typeof found?.mansion === 'string'
        ? found.mansion
        : (displayDegree == null || (fullSource && !stellar.length)
            ? null
            : (() => {
                const at = mansionAtLongitude(displayDegree, stellar);
                return at ? `${at.name}宿 ${at.degree.toFixed(1)}°` : null;
              })());
      return {
        def,
        lon, displayDegree, coordinate,
        zhi,
        dignity,
        motion,
        speed,
        house: displayDegree === null ? null : `${(Math.floor(displayDegree / 30) % 12) + 1}宫`,
        mansion,
      };
    });
  }, [natalChart, rootValue, stellar, fullSource, params]);

  // 相位计算按盘面当前坐标口径，仅在双方位置真实可得时参与。
  const aspectsList = useMemo(
    () => moiraAspectRows(computeMoiraAspectPairs((rootValue?.qizheng?.chart || natalChart), rootValue, params, display)),
    [(rootValue?.qizheng?.chart || natalChart), rootValue, params, display],
  );
  const coordinateNotice = useMemo(
    () => moiraCoordinateNotice((rootValue?.qizheng?.chart || natalChart), rootValue, params, display),
    [(rootValue?.qizheng?.chart || natalChart), rootValue, params, display],
  );

  // 真实神煞（缺则空数组，UI 显示未取数，不再输出固定清单）。
  // 原生 `qizheng/natal` 的 `shensha` 与契约 `qizheng.shensha` 同形（items/branchMap），
  // 因此契约全段、hook 回退本命盘与面板自取原生盘三路共用同一解析器。
  const shenshaNames = useMemo(() => {
    const listed = resolveShenshaNames(
      contractQz?.shensha?.items,
      contractQz?.shensha,
      effectiveNatal?.shensha,
      natalChart?.shensha,
      rootValue?.shensha,
      natalChart?.qizheng?.shensha,
      rootValue?.qizheng?.chart?.shensha
    );
    if (listed.length || !fullSource) return listed;
    return Array.from(new Set(Object.values(resolveBranchShensha(natalChart?.nongli)).flat()));
  }, [contractQz, effectiveNatal, natalChart, rootValue, fullSource]);

  // 生年干化曜及当前盘面坐标下的宫支。
  const huayao = useMemo(() => {
    const stem = facts.birthYearStem || '';
    const raw = stem ? HUAYAO_A[stem] || '' : '';
    const label = normalizeHuayaoStar(raw);
    const planet = label ? natalPlanets.find((p) => p.def.label === label) : null;
    return {
      stem,
      star: raw,
      fullName: planet ? planet.def.fullName : label,
      zhi: planet?.zhi || null,
    };
  }, [facts.birthYearStem, natalPlanets]);

  // 原版 Moira 政余规则层消费同参西方盘（/chart）：命度取 LifeMasterDeg74/Asc，
  // 宿界取 fixedStarSu28，神煞取 nongli.bazi.guolaoGods；契约盘仅作回退。
  const patternRoot = useMemo(() => {
    if (!moiraChart || typeof moiraChart !== 'object') return null;
    const objects = Array.isArray(moiraChart.objects) ? moiraChart.objects : [];
    const ascObj = objects.find((item: any) => item?.id === 'Asc');
    const lifeObj = objects.find((item: any) => item?.id === 'LifeMasterDeg74');
    const asc = fullSource ? moiraDisplayPosition(ascObj, moiraChart, params)?.degree : Number(ascObj?.lon);
    const lifeLon = fullSource ? guolaoLifeCoordinates(moiraChart, params).display : Number(lifeObj?.lon ?? ascObj?.lon);
    return {
      ...moiraChart,
      ...(asc !== null && asc !== undefined && Number.isFinite(asc) ? { ascendant: asc } : {}),
      ...(lifeLon !== null && Number.isFinite(lifeLon) ? { liming: lifeLon } : {}),
    };
  }, [moiraChart, fullSource, params]);

  // 政余格局「本盘命中」：原版 Java Moira 规则层（moira_s.prop DSL + 近似提示）
  // 逐函数移植后按当前盘真实字段求值；缺字段的规则进 skipped，绝不计入命中。
  const patternResult: QizhengPatternResult = useMemo(
    () => evaluateQizhengMoiraPatterns({
      chart: patternRoot || {
        ...(natalChart || {}),
        mansions: contractQz?.mansions ?? effectiveNatal?.mansions,
      },
      planets: patternRoot?.objects || natalChart?.planets || natalChart?.objects,
      houses: patternRoot?.houses || natalChart?.houses,
      params: {
        date: params?.date ?? natalParams?.date ?? effectiveNatal?.input?.date,
        time: params?.time ?? natalParams?.time ?? effectiveNatal?.input?.time,
        guolaoLifeMode: params?.guolaoLifeMode,
        guolaoBodyMode: params?.guolaoBodyMode,
      },
      // 西方盘自带 nongli.bazi.guolaoGods；契约/原生盘则显式传其 shensha。
      shensha: patternRoot ? undefined : (contractQz?.shensha ?? effectiveNatal?.shensha),
      bazi: patternRoot?.nongli?.bazi ?? effectiveNatal?.bazi ?? contractQz?.bazi,
    }),
    [natalChart, contractQz, effectiveNatal, params, natalParams, patternRoot],
  );

  // 原版「政余格局」只列 moira_s.prop DSL 命中；patternHints 属近似提示，不进正式清单。
  const patternHits = useMemo(
    () => patternResult.hits.filter((hit) => hit.source !== 'moira-hint'),
    [patternResult],
  );

  // AI 快照：有完整契约结果时优先原版契约 `snapshot`（契约全段逐段文本），
  // 否则维持现有本命盘合成逻辑；空结果不注册/不写快照。
  const contractSnapshotText = contractPan && typeof contractPan.snapshot === 'string'
    ? contractPan.snapshot.trim()
    : '';

  const currentContractSnapshot = contractSnapshotText ? withMoiraAspectSnapshot(contractSnapshotText, aspectsList, coordinateNotice) : '';
  const natalSnapshotText = useMemo(
    () => !contractPan && !fullSource && effectiveNatal ? qizhengkinNatalSnapshot(effectiveNatal) : '',
    [contractPan, fullSource, effectiveNatal],
  );
  const currentNatalSnapshot = natalSnapshotText ? withMoiraAspectSnapshot(natalSnapshotText, aspectsList, coordinateNotice) : '';
  // 契约和备用本命盘都保留原始段，相位段随当前盘面设置同步更新。
  useEffect(() => {
    const text = currentContractSnapshot || currentNatalSnapshot;
    if (!text || !snapshotSourceSignature) return;
    try {
      saveTechniqueSnapshot('qizhengkin', text, currentContractSnapshot
        ? { tab: 'qizhengkin-contract', endpoint: '/charts/calculate', source: 'qizhengkin.snapshot+moira-aspects', sourceSignature: snapshotSourceSignature }
        : { tab: 'qizhengkin-natal', endpoint: 'qizheng/natal', source: 'ai/original/eastern/kinAstroSnapshot+moira-aspects', sourceSignature: snapshotSourceSignature });
    } catch {
      /* 快照失败不影响盘面 */
    }
  }, [currentContractSnapshot, currentNatalSnapshot, snapshotSourceSignature]);

  // AI 快照：仅在盘面真实提供星曜黄经/宿度、神煞、四柱或命度之一时注册；
  // 缺字段写「未取数」；本盘格局走 Moira 规则实算（patternResult），不得把条文库名单当作命中。
  useEffect(() => {
    const hasRealChart = natalPlanets.some((p) => p.lon !== null || !!p.mansion)
      || shenshaNames.length > 0 || facts.pillars.length > 0 || !!facts.life;
    if (!hasRealChart) return;
    const txt = (v: any): string => (v === null || v === undefined || v === '' ? '未取数' : `${v}`);
    const timeText = params?.date ? `${params.date} ${params.time || ''}`.trim() : '';
    const lifeText = facts.life ? `${facts.life.signName} ${facts.life.degreeText}`.trim() : '';
    const lines = [
      `本命时间：${timeText || '未取数'}；四柱：${facts.pillars.length ? facts.pillars.join(' ') : '未取数'}`,
      ...(fullSource ? guolaoAscModeLines(natalChart, params) : []),
      `命度：${lifeText || '未取数'}${fullSource && facts.life?.longitude != null ? `（盘面坐标 ${Number(facts.life.longitude).toFixed(2)}°）` : ''}；命主：${txt(fullSource ? facts.masters.lifeMasterStar : natalChart?.lifeMaster)}`,
      '星曜（盘面坐标 / 落宫 / 宿度 / 庙旺 / 行度）：',
      ...natalPlanets.map((p) =>
        `· ${p.def.fullName}（${p.def.label}）：${p.coordinate || '坐标'} ${p.displayDegree === null ? '未取数' : `${p.displayDegree.toFixed(2)}°`}；落宫 ${p.zhi ? `${p.zhi}宫` : '未取数'}；宿度 ${p.mansion || '未取数'}；庙旺 ${p.dignity || '未取数'}；行度 ${p.motion || '未取数'}`),
      `生年干化曜：${huayao.stem
        ? `${huayao.stem}干 → ${huayao.fullName || huayao.star || '未取数'}${huayao.zhi ? `（落 ${huayao.zhi}宫）` : ''}`
        : '未取数（缺真实生年）'}`,
      `神煞：${shenshaNames.length ? shenshaNames.join('、') : '未取数'}`,
      `格局（Moira 政余规则实算）：${
        patternResult.available
          ? (patternHits.length
            ? patternHits.map((h) => `${h.name}（${h.level === 'good' ? '喜' : '忌'}）`).join('、')
            : '本盘未命中已接入的喜格/忌格')
          : patternResult.unavailableReason
      }`,
      ...(coordinateNotice ? [coordinateNotice] : []),
      ...(aspectsList.length
        ? aspectsList.map((row) =>
            `· 相位：${row.from} ${row.aspect} ${row.to}（${row.state}，误差 ${row.orb}）`)
        : [`相位：无可显示的相位`]),
    ];
    const text = currentContractSnapshot || lines.join(String.fromCharCode(10));
    if (fullSource && snapshotSourceSignature) {
      try { saveTechniqueSnapshot('guolao', text, { tab: 'guolao-full', endpoint: 'astro.chart', source: 'full-astrology+moira-aspects', sourceSignature: snapshotSourceSignature }); }
      catch { /* 快照失败不影响盘面 */ }
    }
    const snapshotId = contractPan || (!fullSource && effectiveNatal) ? 'qizhengkin.chart' : 'qizheng.chart';
    return registerAiSnapshot(snapshotId, () => ({
      id: snapshotId,
      title: contractSnapshotText
        ? '七政四余（实算）'
        : '七政四余果老星宗（盘面实算）',
      text,
      ...(snapshotSourceSignature ? { sourceSignature: snapshotSourceSignature } : {}),
    }));
  }, [natalPlanets, shenshaNames, facts, aspectsList, huayao, natalChart, params, contractSnapshotText, currentContractSnapshot, coordinateNotice, patternResult, fullSource, contractPan, effectiveNatal, snapshotSourceSignature]);

  const firstText = (...values: any[]): string => {
    for (const v of values) {
      if (v === undefined || v === null) continue;
      if (typeof v === 'object') continue;
      const s = `${v}`.trim();
      if (s) return s;
    }
    return '';
  };

  // 概览真值：全部来自根数据/盘面字段，缺则空字符串（UI 显示未取数）
  const baziText = useMemo(
    () => firstText(pickDeepValue(rootValue, ['baziText', 'bazi_text', 'baziGanZhi']), facts.pillars.join(' ')),
    [rootValue, facts.pillars]
  );
  const lunarDisplay = useMemo(
    () => firstText(
      pickDeepValue(rootValue, ['lunarText', 'nongliText', 'lunar']),
      lunarText(rootValue, natalChart),
      qizhengLunarText(params),
    ),
    [rootValue, natalChart, params]
  );
  const trueSolar = useMemo(
    () => apparentSolarText(rootValue || {}, natalChart) || qizhengTrueSolarText(params),
    [rootValue, natalChart, params]
  );
  const solarTimeText = firstText(params?.date ? `${params.date} ${params.time || ''}` : '');
  const geoLon = coordinateMinutes(params?.longitude ?? params?.lon, 'lon');
  const geoLat = coordinateMinutes(params?.latitude ?? params?.lat, 'lat');
  const axis = (minutes: number, positive: string, negative: string) => `${(Math.abs(minutes) / 60).toFixed(2)}°${minutes < 0 ? negative : positive}`;
  const geoText = geoLon !== null && geoLat !== null ? `${axis(geoLon, 'E', 'W')} · ${axis(geoLat, 'N', 'S')}` : '';
  const timerStar = MOIRA_PLANET_DEFS.find(item => item.id === natalChart?.timerStar)?.fullName || natalChart?.timerStar;
  const reportStar = firstText(reportStarText(rootValue, natalChart), timerStar) || (fullSource ? '' : qizhengReportStar(params, localSun));
  const sunriseTextValue = firstText(sunriseText(rootValue, natalChart)) || (fullSource ? '' : localSun.sunrise);
  const sunsetTextValue = firstText(sunsetText(rootValue, natalChart)) || (fullSource ? '' : localSun.sunset);

  // ── 契约全段：只做展示，不在前端补算任何缺失段 ──
  const contractValueText = (value: any): string => {
    if (value === null || value === undefined || value === '') return '未取数';
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      return String(value);
    }
    if (Array.isArray(value)) {
      return value.length ? value.map(contractValueText).join('、') : '未取数';
    }
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  };
  const contractDasha: any = contractQz?.dasha;
  const contractDashaPeriods: any[] = Array.isArray(contractDasha?.periods) ? contractDasha.periods : [];
  const contractTransit: any = contractQz?.transit;
  const contractTransitPlanets: any[] = Array.isArray(contractTransit?.planets) ? contractTransit.planets : [];
  const contractElectional: any = contractQz?.electional;
  const contractRatedDates: any[] = Array.isArray(contractElectional?.ratedDates) ? contractElectional.ratedDates : [];
  const contractZhangguo: any = contractQz?.zhangguo;
  const contractReadings: any[] = Array.isArray(contractZhangguo?.readings) ? contractZhangguo.readings : [];
  const contractPatternGroups: Array<[string, any[]]> = contractZhangguo?.patternsByCategory
    && typeof contractZhangguo.patternsByCategory === 'object'
    ? Object.entries(contractZhangguo.patternsByCategory) as Array<[string, any[]]>
    : [];
  const contractShensha: any = contractQz?.shensha;
  const contractShenshaItems: any[] = Array.isArray(contractShensha?.items) ? contractShensha.items : [];
  const contractShenshaBranchMap: Record<string, any[]> = contractShensha?.branchMap
    && typeof contractShensha.branchMap === 'object'
    ? contractShensha.branchMap
    : {};
  const contractMansions: any[] = Array.isArray(contractQz?.mansions) ? contractQz.mansions : [];
  const contractSnapshot = typeof contractPan?.snapshot === 'string' ? contractPan.snapshot.trim() : '';
  const contractFallback = contractMeta && contractMeta.mode && contractMeta.mode !== 'contract'
    ? contractMeta
    : null;

  return (
    <div className="horosa-guolao-moira-panel">
      {effectiveNatal && <span aria-label="七政本命盘已取数" style={{ display: "none" }} />}
      {/* 顶部 Tab 导航 */}
      <div className="qizheng-tab-header">
        <InspectorTabStrip aria-label="七政判读页签" value={activeTab} items={tabs.map(item => ({
          ...item, id: `${tabId}-tab-${item.value}`, controlsId: `${tabId}-panel-${item.value}`,
        }))} onValueChange={onStudyTabChange ?? setLocalTab} />
      </div>
      {tabs.filter(item => item.value !== activeTab).map(item => <div key={item.value}
        id={`${tabId}-panel-${item.value}`} role="tabpanel" aria-labelledby={`${tabId}-tab-${item.value}`} hidden />)}
      <div className="qizheng-tab-content"
        id={`${tabId}-panel-${activeTab}`} role="tabpanel" aria-labelledby={`${tabId}-tab-${activeTab}`} tabIndex={0}>
        {contractFallback && (
          <div
            className="horosa-guolao-moira-empty"
            role="status"
            aria-label="七政盘面数据不完整"
          >
            部分盘面数据未取数，已按可用数据展示；缺失项显示「未取数」。
          </div>
        )}
        {nativeError && (
          <div className="horosa-guolao-moira-empty" role="status" aria-label="七政本命取数失败">
            本命盘取数失败：{nativeError}
            （星曜/宿度/宫位等缺失项显示「未取数」）
          </div>
        )}
        {/* Tab 1: 概览 */}
        {activeTab === 'election' && (
          <>
            {contractPan && (
              <div className="horosa-guolao-moira-section" aria-label="择日">
                <div className="horosa-guolao-moira-section-title">
                  择日 · {contractValueText(contractElectional?.criteriaName)}
                </div>
                {contractRatedDates.length ? (
                  <>
                    <div className="horosa-guolao-moira-kv-grid">
                      <div className="horosa-guolao-moira-kv">
                        <span>日期范围</span>
                        <strong>{contractValueText(contractElectional?.startDate)} 至 {contractValueText(contractElectional?.endDate)}</strong>
                      </div>
                      <div className="horosa-guolao-moira-kv">
                        <span>首选日期</span>
                        <strong>{contractValueText(contractElectional?.bestDate)}</strong>
                      </div>
                      <div className="horosa-guolao-moira-kv">
                        <span>候选日期</span>
                        <strong>{contractRatedDates.length} 日</strong>
                      </div>
                    </div>
                    
                      <SharedTable density="compact" containerProps={{"className":"qizheng-table-container"}} className="qizheng-data-table">
                        <thead>
                          <tr>
                            <th>日期</th>
                            <th>星期</th>
                            <th>干支</th>
                            <th>评分</th>
                            <th>吉星</th>
                            <th>忌星</th>
                            <th>宜</th>
                            <th>忌</th>
                          </tr>
                        </thead>
                        <tbody>
                          {contractRatedDates.map((item: any, idx: number) => (
                            <tr key={`contract-election-${item?.date ?? idx}`}>
                              <td><strong>{contractValueText(item?.date)}</strong></td>
                              <td>{contractValueText(item?.weekday)}</td>
                              <td>{contractValueText(item?.stemBranch)}</td>
                              <td>{contractValueText(item?.score)}</td>
                              <td>{contractValueText(item?.auspiciousStars)}</td>
                              <td>{contractValueText(item?.inauspiciousStars)}</td>
                              <td>{contractValueText(item?.suitableFor)}</td>
                              <td>{contractValueText(item?.avoid)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </SharedTable>
                    
                  </>
                ) : (
                  <div className="horosa-guolao-moira-empty">未取数</div>
                )}
              </div>
            )}
            <QiZhengElectionSnapshotPanel rootValue={rootValue} params={params} />
            <QiZhengElectionDynamicPanel params={params} />
          </>
        )}
        {activeTab === 'pick' && electionReading}
        {activeTab === 'ancient' && <QiZhengGuolaoAncientPanel rootValue={rootValue} />}
        {activeTab === 'overview' && (
          <div className="qizheng-tab-pane">
            {/* 起盘与流年 */}
            <div className="horosa-guolao-moira-section">
              <div className="horosa-guolao-moira-section-title">起盘与流年</div>
              <div className="horosa-guolao-moira-kv-grid">
                <div className="horosa-guolao-moira-kv">
                  <span>计算法</span>
                  <strong>地心计算法</strong>
                </div>
                <div className="horosa-guolao-moira-kv">
                  <span>本命时间</span>
                  <strong>{solarTimeText.trim() || '未取数'}</strong>
                </div>
                <div className="horosa-guolao-moira-kv">
                  <span>本命四柱</span>
                  <strong>{baziText || '未取数'}</strong>
                </div>
                <div className="horosa-guolao-moira-kv">
                  <span>流年</span>
                  <strong>
                    {facts.transitYearText} {facts.transitYear}年 {facts.age !== null ? `(${facts.age}岁)` : '(岁数未取数)'}
                  </strong>
                </div>
                <div className="horosa-guolao-moira-kv">
                  <span>地点坐标</span>
                  <strong>{geoText || '未取数'}</strong>
                </div>
                <div className="horosa-guolao-moira-kv">
                  <span>农历</span>
                  <strong>{lunarDisplay || '未取数'}</strong>
                </div>
              </div>
            </div>

            {/* 真太阳与出没 */}
            <div className="horosa-guolao-moira-section">
              <div className="horosa-guolao-moira-section-title">真太阳与出没</div>
              <div className="horosa-guolao-moira-kv-grid">
                <div className="horosa-guolao-moira-kv">
                  <span>真太阳时间</span>
                  <strong>{trueSolar?.match(/\d{2}:\d{2}(?::\d{2})?/)?.[0] || trueSolar || '未取数'}</strong>
                </div>
                <div className="horosa-guolao-moira-kv">
                  <span>报时星 (时星)</span>
                  <strong>{reportStar || '未取数'}</strong>
                </div>
                <div className="horosa-guolao-moira-kv">
                  <span>日出时刻</span>
                  <strong>{sunriseTextValue || '未取数'}</strong>
                </div>
                <div className="horosa-guolao-moira-kv">
                  <span>日落时刻</span>
                  <strong>{sunsetTextValue || '未取数'}</strong>
                </div>
              </div>
            </div>

            {/* 命身与限度 */}
            {(!kinStyle || display.showMingGong !== false) && <div className="horosa-guolao-moira-section">
              <div className="horosa-guolao-moira-section-title">命身与限度</div>
              <div className="horosa-guolao-moira-anchor-grid">
                <div className="horosa-guolao-moira-anchor">
                  <span>命主 / 命度</span>
                  <strong>{facts.life ? `${facts.life.signName} ${facts.life.degreeText}`.trim() : '未取数'}</strong>
                  <em>{facts.life ? `${facts.life.zi}宫 · ${facts.life.area} · 命度点` : '缺真实命度数据'}</em>
                </div>
                <div className="horosa-guolao-moira-anchor">
                  <span>身主 / 身度</span>
                  <strong>{facts.self ? `${facts.self.signName} ${facts.self.degreeText}`.trim() : '未取数'}</strong>
                  <em>{facts.self ? `${facts.self.zi}宫 · ${facts.self.area} · 身度参考` : '缺真实身度数据'}</em>
                </div>
              </div>

              <div className="horosa-guolao-moira-anchor-grid horosa-guolao-moira-su-anchor-grid" style={{ marginTop: 6 }}>
                <div className="horosa-guolao-moira-anchor">
                  <span>命度宿主</span>
                  <strong>{facts.lifeSuHost?.value || '未取数'}</strong>
                </div>
                <div className="horosa-guolao-moira-anchor">
                  <span>身度宿主</span>
                  <strong>{facts.selfSuHost?.value || '未取数'}</strong>
                </div>
              </div>

              {facts.masterItems.length > 0 && (
                <div style={{ marginTop: 8 }}>
                  <div className="horosa-guolao-moira-subtitle">三主 · 命宫配干 · 化曜（{facts.useDu ? '专度主' : '主宫主'}）</div>
                  <div className="horosa-guolao-moira-kv-grid">
                    {facts.masterItems.map((item, idx) => (
                      <div className="horosa-guolao-moira-kv" key={`master-${idx}`}>
                        <span>{item.label}</span>
                        <strong>{item.value}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>}

            {/* 难仇恩用 */}
            {facts.helperRows.length > 0 && (
              <div className="horosa-guolao-moira-section">
                <div className="horosa-guolao-moira-section-title">难仇恩用（主星五行四役）</div>
                <div className="qizheng-helper-table">
                  {facts.helperRows.map((row) => (
                    <div className="qizheng-helper-row" key={`hlp-${row.head}`}>
                      <div className="qizheng-helper-head">
                        <strong>{row.head}行</strong>
                        <span>({row.main})</span>
                      </div>
                      <div className="qizheng-helper-items">
                        <span>难：<b>{row.roles[0]}</b></span>
                        <span>仇：<b>{row.roles[1]}</b></span>
                        <span>恩：<b>{row.roles[2]}</b></span>
                        <span>用：<b>{row.roles[3]}</b></span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 虚实四柱 */}
            <div className="horosa-guolao-moira-section">
              <div className="horosa-guolao-moira-section-title">虚实四柱（虚＝旬空）</div>
              {facts.weakSolid ? (
                <div className="horosa-guolao-moira-kv-grid">
                  <div className="horosa-guolao-moira-kv">
                    <span>虚 (旬空支)</span>
                    <strong>{facts.weakSolid.weak.join(' ')}</strong>
                  </div>
                  <div className="horosa-guolao-moira-kv">
                    <span>实 (实柱支)</span>
                    <strong>{facts.weakSolid.solid.join(' ')}</strong>
                  </div>
                </div>
              ) : (
                <div className="horosa-guolao-moira-empty">未取数（缺真实四柱干支）</div>
              )}
            </div>

            {/* 飞限 · 童限 · 小限 · 月限 · 限度 */}
            <div className="horosa-guolao-moira-section">
              <div className="horosa-guolao-moira-section-title">
                {facts.limits
                  ? `飞限 · 童限 · 小限 · 月限 · 限度（${facts.limits.age}岁 · ${facts.limits.transitYearText}年）`
                  : '飞限 · 童限 · 小限 · 月限 · 限度'}
              </div>
              {facts.limits ? (
                <div className="horosa-guolao-moira-kv-grid">
                  {facts.limits.items.map((it: any, idx: number) => (
                    <div className="horosa-guolao-moira-kv" key={`lim-${idx}`}>
                      <span>{it.label}</span>
                      <strong style={it.missing ? { color: '#94a3b8' } : undefined}>{it.value}</strong>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="horosa-guolao-moira-empty">未取数（缺真实命度 / 生年，无法起限）</div>
              )}
            </div>

            <QiZhengRunLaw law={facts.runLaw} summary />
          </div>
        )}

        {/* Tab 2: 星度 */}
        {activeTab === 'stars' && (
          <div className="qizheng-tab-pane">
            <div className="horosa-guolao-moira-section">
              <div className="horosa-guolao-moira-section-title">本命星点动态（庙旺所属 · 速度）</div>
              
                <SharedTable density="compact" containerProps={{"className":"qizheng-table-container"}} className="qizheng-data-table">
                  <thead>
                    <tr>
                      <th>星曜</th>
                      <th>{fullSource ? '盘面坐标' : '黄经'}</th>
                      <th>落宫</th>
                      <th>宿度</th>
                      <th>状态</th>
                      <th>速度</th>
                      <th>行度</th>
                    </tr>
                  </thead>
                  <tbody>
                    {natalPlanets.map((p) => (
                      <tr key={`dyn-${p.def.id}`}>
                        <td><strong>{p.def.fullName}</strong></td>
                        <td>{p.displayDegree === null ? '未取数' : `${p.displayDegree.toFixed(2)}°${fullSource && p.coordinate ? `（${p.coordinate}）` : ''}`}</td>
                        <td>{p.zhi ? `${p.zhi}宫` : '未取数'}</td>
                        <td>{p.mansion || '未取数'}</td>
                        <td><span className={`qizheng-badge ${p.dignity}`}>{p.dignity || '未取数'}</span></td>
                        <td>{p.speed === null ? '未取数' : `${p.speed.toFixed(3)}°`}</td>
                        <td>{p.motion || '未取数'}</td>
                      </tr>
                    ))}
                  </tbody>
                </SharedTable>
              
            </div>

            <div className="horosa-guolao-moira-section">
              <div className="horosa-guolao-moira-section-title">宫位化曜（本命 / 流年）</div>
              <div className="horosa-guolao-moira-kv-grid">
                <div className="horosa-guolao-moira-kv">
                  <span>生年干化曜（A诀）</span>
                  <strong>
                    {huayao.stem
                      ? `${huayao.stem}干化曜：${huayao.fullName || huayao.star || '未取数'}`
                      : '未取数（缺真实生年）'}
                  </strong>
                </div>
                <div className="horosa-guolao-moira-kv">
                  <span>化曜落宫</span>
                  <strong>{huayao.zhi ? `${huayao.zhi}宫` : '未取数'}</strong>
                </div>
              </div>
            </div>
            {(birthYearStars?.groups?.length || transitYearStars?.groups?.length) ? <section className="horosa-guolao-moira-section">
              <h3 className="horosa-guolao-moira-section-title">年曜与十神</h3>
              <div className="grid gap-2">
                {birthYearStars && <YearStarGroups title="本命年曜" context={birthYearStars} sequence={display.tenGodSeq} />}
                {transitYearStars && <YearStarGroups title="流年年曜" context={transitYearStars} sequence={display.tenGodSeq} />}
              </div>
            </section> : null}
          </div>
        )}

        {/* Tab 3: 宫限 */}
        {activeTab === 'palace' && (
          <div className="qizheng-tab-pane">
            <div className="horosa-guolao-moira-section">
              <div className="horosa-guolao-moira-section-title">十二宫位与分野</div>
              <div className="qizheng-palace-grid">
                {HOUSE_BRANCH.map((hName, idx) => {
                  const zhi = TWELVE_SIGNS[idx];
                  const sign = SIGN_NAMES[idx];
                  const lord = palaceLordName(zhi);
                  const years = palaceLimitYears(hName);
                  return (
                    <div className="qizheng-palace-card" key={`h-${idx}`}>
                      <div className="qizheng-palace-card-head">
                        <strong>{idx + 1}. {hName}</strong>
                        <span>{zhi}宫 · {sign}</span>
                      </div>
                      <div className="qizheng-palace-card-body">
                        <span>主宰：<b>{lord || '未取数'}</b></span>
                        <span>限期：<b>{years !== null ? `${years}年` : '未取数'}</b></span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: 神煞 */}
        {activeTab === 'gods' && (
          <div className="qizheng-tab-pane">
            <div className="horosa-guolao-moira-section" aria-label="神煞">
              <div className="horosa-guolao-moira-section-title">
                神煞全表（吉 / 凶 / 平）{contractPan ? `` : ''}
              </div>
              {contractPan ? (
                contractShenshaItems.length ? (
                  <div className="qizheng-gods-list">
                    {Object.entries(contractShenshaBranchMap).map(([branch, names]) => (
                      <div className="qizheng-god-item" key={`contract-god-${branch}`}>
                        <div className="qizheng-god-name">{branch}支（{names.length}）</div>
                        <div className="qizheng-god-desc">{contractValueText(names)}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="horosa-guolao-moira-empty">未取数</div>
                )
              ) : shenshaNames.length > 0 ? (
                <div className="qizheng-gods-list">
                  {shenshaNames.map((god) => (
                    <div className="qizheng-god-item" key={`god-card-${god}`}>
                      <div className="qizheng-god-name">{god}</div>
                      <div className="qizheng-god-desc">{guolaoShenShaTip(god)}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="horosa-guolao-moira-empty">
                  未取数（缺真实神煞数据，不显示固定示例清单）。
                </div>
              )}
            </div>
          </div>
        )}

        {/* 年限：飞限/童限/小限/月限/限度 + 行运算法真值 */}
        {activeTab === 'limits' && (
          <div className="qizheng-tab-pane">
            {contractPan && (
              <div className="horosa-guolao-moira-section" aria-label="大限">
                <div className="horosa-guolao-moira-section-title">
                  大限 · {contractValueText(contractDasha?.currentAge)} 岁
                </div>
                {contractDashaPeriods.length ? (
                  <>
                    <div className="horosa-guolao-moira-kv-grid">
                      <div className="horosa-guolao-moira-kv">
                        <span>当前大限</span>
                        <strong>
                          {contractValueText(contractDasha?.current?.palace_name)}
                          {contractDasha?.current?.start_age !== undefined
                            ? ` · ${contractValueText(contractDasha.current.start_age)}-${contractValueText(contractDasha.current.end_age)}岁`
                            : ''}
                          {contractDasha?.current?.lord ? ` · 主 ${contractValueText(contractDasha.current.lord)}` : ''}
                        </strong>
                      </div>
                      <div className="horosa-guolao-moira-kv">
                        <span>流年</span>
                        <strong>
                          {contractValueText(contractDasha?.flowYearBranchName)}｜{contractValueText(contractDasha?.flowYearPalace)}
                        </strong>
                      </div>
                      <div className="horosa-guolao-moira-kv">
                        <span>当前年龄</span>
                        <strong>{contractValueText(contractDasha?.currentAge)}</strong>
                      </div>
                    </div>
                    
                      <SharedTable density="compact" containerProps={{"className":"qizheng-table-container"}} className="qizheng-data-table">
                        <thead>
                          <tr>
                            <th>序</th>
                            <th>宫</th>
                            <th>支</th>
                            <th>主</th>
                            <th>年数</th>
                            <th>起止年龄</th>
                            <th>起止公历</th>
                          </tr>
                        </thead>
                        <tbody>
                          {contractDashaPeriods.map((period: any, idx: number) => (
                            <tr
                              key={`contract-dasha-${period?.palace_index ?? idx}`}
                              className={Number(contractDasha?.currentIndex) === idx ? 'is-current' : undefined}
                            >
                              <td>{contractValueText(period?.palace_index !== undefined ? Number(period.palace_index) + 1 : idx + 1)}</td>
                              <td><strong>{contractValueText(period?.palace_name)}</strong></td>
                              <td>{contractValueText(period?.branch_name)}</td>
                              <td>{contractValueText(period?.lord)}</td>
                              <td>{contractValueText(period?.years)}</td>
                              <td>{contractValueText(period?.start_age)} ~ {contractValueText(period?.end_age)}</td>
                              <td>{contractValueText(period?.start_year)} ~ {contractValueText(period?.end_year)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </SharedTable>
                    
                  </>
                ) : (
                  <div className="horosa-guolao-moira-empty">未取数</div>
                )}
              </div>
            )}
            <div className="horosa-guolao-moira-section">
              <div className="horosa-guolao-moira-section-title">
                年限 · {facts.age !== null ? `${facts.age} 岁` : '岁数未取数'}
                {facts.transitYearText ? ` · ${facts.transitYearText} 年` : ''}
              </div>
              {facts.limits?.items?.length ? (
                <div className="horosa-guolao-moira-kv-grid">
                  {facts.limits.items.map((item: any) => (
                    <div className="horosa-guolao-moira-kv" key={`limit-${item.label}`}>
                      <span>{item.label}</span>
                      <strong className={item.missing ? 'is-missing' : undefined}>{item.value}</strong>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="horosa-guolao-moira-empty">
                  未取数（缺真实命度或年龄，未以固定表推算年限）。
                </div>
              )}
            </div>
            <QiZhengRunLaw law={facts.runLaw} />
          </div>
        )}

        {/* 断语：只汇总真实盘面结构，不自动输出吉凶判词 */}
        {activeTab === 'judgment' && (
          <div className="qizheng-tab-pane">
            {contractPan && (
              <div className="horosa-guolao-moira-section" aria-label="张果断语">
                <div className="horosa-guolao-moira-section-title">
                  张果星宗断语 · 匹配 {contractReadings.length} 条 · 格局库 {contractValueText(contractZhangguo?.patternCount)} 条
                </div>
                {contractReadings.length ? (
                  <div className="qizheng-patterns-list">
                    {contractReadings.slice(0, 24).map((item: any, idx: number) => (
                      <div className="qizheng-pattern-card" key={`contract-reading-${item?.entry_id ?? idx}`}>
                        <div className="qizheng-pattern-head">
                          <span className="qizheng-level-tag">{contractValueText(item?.reading_type)}</span>
                          <strong>{contractValueText(item?.star)}临{contractValueText(item?.branch)}</strong>
                        </div>
                        <div className="qizheng-pattern-body">
                          {contractValueText(item?.description)}
                          {item?.note ? `（${contractValueText(item.note)}）` : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="horosa-guolao-moira-empty">未取数</div>
                )}
                {contractPatternGroups.length > 0 && (
                  <div style={{ marginTop: 8 }}>
                    <div className="horosa-guolao-moira-subtitle">
                      格局分类（{contractPatternGroups.length} 类）
                    </div>
                    <div className="horosa-guolao-moira-kv-grid">
                      {contractPatternGroups.map(([category, patterns]) => (
                        <div className="horosa-guolao-moira-kv" key={`contract-pattern-${category}`}>
                          <span>{category}</span>
                          <strong>{patterns.length} 条</strong>
                        </div>
                      ))}
                    </div>
                    <ul className="qizheng-aspect-summary">
                      {contractPatternGroups.flatMap(([category, patterns]) =>
                        patterns.slice(0, 2).map((pattern: any) => (
                          <li key={`contract-pattern-row-${category}-${pattern?.pattern_id ?? pattern?.name}`}>
                            {category} · {contractValueText(pattern?.name)}｜{contractValueText(pattern?.condition)}
                          </li>
                        )),
                      ).slice(0, 24)}
                    </ul>
                  </div>
                )}
              </div>
            )}
            <div className="horosa-guolao-moira-section">
              <div className="horosa-guolao-moira-section-title">命身与主曜</div>
              <div className="horosa-guolao-moira-kv-grid">
                <div className="horosa-guolao-moira-kv">
                  <span>命度</span>
                  <strong>{facts.lifeSuHost?.value ?? '未取数'}</strong>
                </div>
                <div className="horosa-guolao-moira-kv">
                  <span>身度</span>
                  <strong>{facts.selfSuHost?.value ?? '未取数'}</strong>
                </div>
                {facts.masterItems?.map((item: any) => (
                  <div className="horosa-guolao-moira-kv" key={`master-${item.label}`}>
                    <span>{item.label}</span>
                    <strong>{item.value}</strong>
                  </div>
                ))}
              </div>
              <div className="horosa-guolao-moira-empty" style={{ marginTop: 10 }}>
                断语页只汇总真实命度、主曜、相位与神煞结构；原版自动吉凶判词规则层尚未交付，
                不以固定断语替代。
              </div>
            </div>
            <div className="horosa-guolao-moira-section">
              <div className="horosa-guolao-moira-section-title">相位结构（{aspectsList.length}）</div>
              {aspectsList.length ? (
                <ul className="qizheng-aspect-summary">
                  {aspectsList.slice(0, 12).map((row: any) => (
                    <li key={`judge-${row.key}`}>
                      {row.from} {row.aspect} {row.to} · {row.state}（{row.orb}）
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="horosa-guolao-moira-empty">未形成主相位或星曜黄经不足。</div>
              )}
            </div>
            <div className="horosa-guolao-moira-section">
              <div className="horosa-guolao-moira-section-title">神煞（{shenshaNames.length}）</div>
              <div className="qizheng-gods-list">
                {shenshaNames.length ? (
                  shenshaNames.map((god: string) => (
                    <span className="qizheng-god-chip" key={`judge-god-${god}`}>{god}</span>
                  ))
                ) : (
                  <div className="horosa-guolao-moira-empty">未取数</div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 流时：按目标流年重算的真实行运星曜 */}
        {activeTab === 'transit' && (
          <div className="qizheng-tab-pane">
            <div className="horosa-guolao-moira-section" aria-label="流时">
              <div className="horosa-guolao-moira-section-title">
                流时 · {contractPan
                  ? (contractTransit
                      ? `${contractValueText(contractTransit.year)}-${contractValueText(contractTransit.month)}-${contractValueText(contractTransit.day)} ${contractValueText(contractTransit.hour)}:${contractValueText(contractTransit.minute)}`
                      : '流时未取数')
                  : (transitParams?.date || '目标日期未取数')}
                {facts.transitYearText ? ` · ${facts.transitYearText} 年` : ''}
              </div>
              {contractPan ? (
                contractTransitPlanets.length ? (
                  
                    <SharedTable density="compact" containerProps={{"className":"qizheng-table-container"}} className="qizheng-data-table">
                      <thead>
                        <tr>
                          <th>星曜</th>
                          <th>星次</th>
                          <th>星度</th>
                          <th>宿度</th>
                          <th>状态</th>
                        </tr>
                      </thead>
                      <tbody>
                        {contractTransitPlanets.map((row: any, idx: number) => (
                          <tr key={`contract-transit-${row?.name ?? idx}`}>
                            <td><strong>{contractValueText(row?.name)}</strong></td>
                            <td>{contractValueText(row?.signChinese)}</td>
                            <td>{contractValueText(row?.signDegreeText)}</td>
                            <td>{contractValueText(row?.mansionText)}</td>
                            <td>{contractValueText(row?.status)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </SharedTable>
                  
                ) : (
                  <div className="horosa-guolao-moira-empty" role="status">
                    未取数。
                  </div>
                )
              ) : fullSource && transitEnabled === false ? (
                <div className="horosa-guolao-moira-empty" role="status">流年未开启。</div>
              ) : fullSource && transitLoading ? (
                <div className="horosa-guolao-moira-empty" role="status">流年计算中。</div>
              ) : fullSource && transitIssue ? (
                <div className="horosa-guolao-moira-empty" role="status">流年计算失败：{transitIssue}</div>
              ) : transitError ? (
                <div className="horosa-guolao-moira-empty" role="status">
                  未取数：{transitError}（不以本命星曜冒充行运）。
                </div>
              ) : transitPlanets.length ? (
                
                  <SharedTable density="compact" containerProps={{"className":"qizheng-table-container"}} className="qizheng-data-table">
                    <thead>
                      <tr>
                        <th>星曜</th>
                        <th>{fullSource ? '盘面坐标' : '黄经'}</th>
                        <th>宿度</th>
                      </tr>
                    </thead>
                    <tbody>
                      {transitPlanets.map((row: any) => (
                        <tr key={`transit-${row.id}`}>
                          <td><strong>{row.label}</strong></td>
                          <td>{row.displayDegree === null ? '未取数' : `${row.displayDegree.toFixed(4)}°${fullSource && row.coordinate ? `（${row.coordinate}）` : ''}`}</td>
                          <td>{row.mansion}</td>
                        </tr>
                      ))}
                    </tbody>
                  </SharedTable>
                
              ) : (
                <div className="horosa-guolao-moira-empty" role="status">
                  未取数。
                </div>
              )}
            </div>
          </div>
        )}

        {/* 宿度：本命星曜宿度 + 二十八宿距星表 */}
        {activeTab === 'mansions' && (
          <div className="qizheng-tab-pane">
            {contractPan ? (
              contractMansions.length ? (
                contractMansions.map((system: any, systemIdx: number) => (
                  <div
                    className="horosa-guolao-moira-section"
                    aria-label="宿度"
                    key={`contract-mansions-${system?.label ?? systemIdx}`}
                  >
                    <div className="horosa-guolao-moira-section-title">
                      {contractValueText(system?.label)}宿度 · 宿界与入宿
                    </div>
                    <div className="horosa-guolao-moira-empty">
                      宿界：
                      {Array.isArray(system?.boundaries) && system.boundaries.length
                        ? system.boundaries.map((b: any) => `${contractValueText(b?.name)} ${contractValueText(b?.position)}`).join('  ')
                        : '未取数'}
                    </div>
                    {Array.isArray(system?.planets) && system.planets.length ? (
                      
                        <SharedTable density="compact" containerProps={{"className":"qizheng-table-container"}} className="qizheng-data-table">
                          <thead>
                            <tr>
                              <th>星曜</th>
                              <th>五行</th>
                              <th>入宿</th>
                              <th>宿元素</th>
                              <th>入宿度</th>
                              <th>黄道位置</th>
                              <th>高度角</th>
                              <th>状态</th>
                            </tr>
                          </thead>
                          <tbody>
                            {system.planets.map((planet: any, idx: number) => (
                              <tr key={`contract-mansion-${systemIdx}-${planet?.name ?? idx}`}>
                                <td><strong>{contractValueText(planet?.name)}</strong></td>
                                <td>{contractValueText(planet?.element)}</td>
                                <td>{contractValueText(planet?.mansion)}</td>
                                <td>{contractValueText(planet?.mansionElement)}</td>
                                <td>{contractValueText(planet?.mansionDegree)}</td>
                                <td>{contractValueText(planet?.zodiacPosition)}</td>
                                <td>{contractValueText(planet?.altitude)}</td>
                                <td>{contractValueText(planet?.status)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </SharedTable>
                      
                    ) : (
                      <div className="horosa-guolao-moira-empty">未取数</div>
                    )}
                  </div>
                ))
              ) : (
                <div className="horosa-guolao-moira-section">
                  <div className="horosa-guolao-moira-empty">未取数</div>
                </div>
              )
            ) : (
              <>
                <div className="horosa-guolao-moira-section">
                  <div className="horosa-guolao-moira-section-title">本命星曜宿度</div>
                  
                    <SharedTable density="compact" containerProps={{"className":"qizheng-table-container"}} className="qizheng-data-table">
                      <thead>
                        <tr>
                          <th>星曜</th>
                          <th>{fullSource ? '盘面坐标' : '黄经'}</th>
                          <th>宫支</th>
                          <th>宿度</th>
                        </tr>
                      </thead>
                      <tbody>
                        {natalPlanets.map((p) => (
                          <tr key={`mansion-${p.def.id}`}>
                            <td><strong>{p.def.fullName}</strong></td>
                            <td>{p.displayDegree === null ? '未取数' : `${p.displayDegree.toFixed(4)}°${fullSource && p.coordinate ? `（${p.coordinate}）` : ''}`}</td>
                            <td>{p.zhi ?? '未取数'}</td>
                            <td>{p.mansion ?? '未取数'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </SharedTable>
                  
                </div>
                <div className="horosa-guolao-moira-section">
                  <div className="horosa-guolao-moira-section-title">
                    二十八宿距星 · {nativeSu28 ? '原生 fixedStarSu28' : '通行距星表（非本盘结果）'}
                  </div>
                  
                    <SharedTable density="compact" containerProps={{"className":"qizheng-table-container"}} className="qizheng-data-table">
                      <thead>
                        <tr>
                          <th>宿</th>
                          <th>距星赤经 / 黄经</th>
                        </tr>
                      </thead>
                      <tbody>
                        {stellar.map(([name, value], index) => (
                          <tr key={`su28-${name}-${index}`}>
                            <td><strong>{name}</strong></td>
                            <td>{Number.isFinite(value) ? value.toFixed(4) : '未取数'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </SharedTable>
                  
                </div>
              </>
            )}
          </div>
        )}

        {/* Tab 5: 格局（星阙同款：只列本盘命中的政余喜格/忌格） */}
        {activeTab === 'pattern' && (
          <div className="qizheng-tab-pane">
            <div className="horosa-guolao-moira-section">
              <div className="horosa-guolao-moira-section-title">政余格局</div>
              {!patternResult.available ? (
                <div className="horosa-guolao-moira-empty">{patternResult.unavailableReason}</div>
              ) : patternHits.length > 0 ? (
                <div className="qizheng-patterns-list">
                  {patternHits.map((hit) => (
                    <div className={`qizheng-pattern-card ${hit.level}`} key={hit.id}>
                      <div className="qizheng-pattern-head">
                        <span className={`qizheng-level-tag ${hit.level}`}>
                          {hit.level === 'good' ? '吉' : hit.level === 'bad' ? '忌' : '平'}
                        </span>
                        <strong>{hit.name}</strong>
                      </div>
                      <div className="qizheng-pattern-body">
                        {hit.detail}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="horosa-guolao-moira-empty">当前盘未命中已接入的 Moira 政余喜格/忌格。</div>
              )}
            </div>
          </div>
        )}

        {/* Tab 6: 相位 */}
        {activeTab === 'aspects' && (
          <div className="qizheng-tab-pane">
            <div className="horosa-guolao-moira-section">
              <div className="horosa-guolao-moira-section-title">曜间相位列表（容许度误差）</div>
              {coordinateNotice && <div className="horosa-guolao-moira-empty" role="note">{coordinateNotice}</div>}
              {aspectsList.length > 0 ? (
                                  <SharedTable density="compact" containerProps={{"className":"qizheng-table-container"}} className="qizheng-data-table">
                    <thead>
                      <tr>
                        <th>主星</th>
                        <th>相位</th>
                        <th>客星</th>
                        <th>状态</th>
                        <th>误差</th>
                      </tr>
                    </thead>
                    <tbody>
                      {aspectsList.map((row) => (
                        <tr key={row.key}>
                          <td><strong>{row.from}</strong></td>
                          <td><span style={{ color: row.color, fontWeight: 700 }}>{row.aspect}</span></td>
                          <td><strong>{row.to}</strong></td>
                          <td>{row.state}</td>
                          <td>{row.orb}</td>
                        </tr>
                      ))}
                    </tbody>
                  </SharedTable>
                
              ) : (
                <div className="horosa-guolao-moira-empty">
                  {natalPlanets.filter((p) => p.lon !== null).length < 2
                    ? '未取数（缺真实星曜黄经，无法计算相位）。'
                    : '当前容许度下未形成主相位。'}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
