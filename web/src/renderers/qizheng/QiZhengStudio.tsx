import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import React, { useState, useMemo, useRef, useEffect, useId } from 'react';
import { TechniqueGlassDialog } from '../../components/TechniqueGlassDialog';
import { TechniqueQuickFunctions } from '../../components/result/TechniqueQuickFunctions';
import { ResponsiveWorkbench } from '../../components/workbench/ResponsiveWorkbench';
import { Icon } from '../../design/icons';
import { useCompactViewport } from '../../pages/home/useCompactViewport';
import { QiZhengMoiraWheel } from './QiZhengMoiraWheel';
import { QiZhengPickWheel } from './QiZhengPickWheel';
import { QiZhengVerticalWheel } from './QiZhengVerticalWheel';
import { QiZhengKinPanel } from './QiZhengKinPanel';
import { isQizhengUnknownGender } from './qizhengGlobalSettings';
import { QiZhengClassicWheel } from './QiZhengClassicWheel';
import { QiZhengSettingsSidebar } from './QiZhengSettingsSidebar';
import { QiZhengMoiraPanel, type QiZhengTab } from './QiZhengMoiraPanel';
import { QiZhengPickReading } from './QiZhengPickReading';
import { QiZhengPickSearch } from './QiZhengPickSearch';
import { computeMoiraAspectPairs, findMoiraObject, moiraDisplayPosition, moiraDisplayCoordinate, moiraAspectRows, moiraCoordinateNotice } from './qizhengAspects';
import { readQizhengDisplay, writeQizhengDisplay } from './qizhengDisplayStore';
import {
  MOIRA_PLANET_DEFS,
  HUAYAO_A,
  SHIHUA_ORDER,
  YEAR_STAR_BY_STEM,
  starCombust,
  starDignityStatuses,
  starMotionState,
  TWELVE_SIGNS,
  contractMansionSystemLabel,
  QIZHENG_CHART_STYLES,
} from './qizhengConstants';
import {
  buildGuolaoMoiraInfoFacts,
  guolaoShenShaTip,
  mansionAtLongitude,
  resolveBranchShensha,
  resolveShenshaNames,
  stellarTableOf,
} from './qizhengMoiraTables';
import { apparentSolarText } from './qizhengWheelCaptions';
import { normalizeQizhengkinContract } from './qizhengNatalNormalize';
import { calculateChartNative } from '../../platform/tauriBridge';
import { civilLastDayOfMonth } from '../../platform/calendar/civilCalendar';
import { chartZoneCurrentCivil } from '../astroOriginalRadixParams';
import { invalidateTechniqueSnapshot } from '../../ai/techniqueSnapshots';
import { sourceSignature } from '../../ai/sourceIdentity';
import { applyGuolaoNodeMode, guolaoChartForDisplay, guolaoLifeCoordinates, useGuolaoFullChart } from './qizhengFullChart';
import { moiraGodBranches, useQizhengMoiraStudy } from './qizhengMoiraStudy';
import { qizhengLifeFields, qizhengSelfFields } from './qizhengLocalDerived';
import { qizhengKinContractOptions } from './QiZhengKinSettings';
import { useQizhengElectionPan } from './useQizhengElectionPan';
import { getQizhengMagneticDeclination } from './qizhengMagneticDeclination';
import { LiuYaoTimePlace, type LiuYaoTimePlaceValue } from '../liuyao/LiuYaoTimePlace';
import {
  evaluateQizhengMoiraPatterns,
  filterQizhengPatternDisplay,
  type QizhengPatternResult,
} from '../../platform/qizheng/qizhengMoiraRules';

export const MOIRA_QUICK_ACTIONS = [
  { key: 'patterns', label: '格局', icon: '' },
  { key: 'yearStars', label: '化曜', icon: '' },
  { key: 'weakSolid', label: '虚实', icon: '☯' },
  { key: 'natalStars', label: '命曜', icon: '' },
  { key: 'transitStars', label: '流曜', icon: '' },
  { key: 'aspects', label: '相位', icon: '' },
  { key: 'gods', label: '神煞', icon: '' },
];

export interface QiZhengStudioProps {
  chart: any;
  result?: any;
  onRecalculate?: (patch: Record<string, any>) => void;
  onRecalculateCancel?: () => void;
  showMobileDrawer?: boolean;
  setShowMobileDrawer?: (show: boolean) => void;
  sidebarExtra?: React.ReactNode;
  zeriMode?: boolean;
  onChartReady?: (result: any | null) => void;
}

function qizhengFieldsFromParams(params: any): Record<string, any> {
  const initial = { ...(params?.options || {}), ...(params || {}) };
  const gender = initial.gender;
  const female = gender === 0 || gender === false || ['0', 'female', '女', '坤造'].includes(String(gender).toLowerCase());
  const unknownGender = isQizhengUnknownGender(gender);
  return {
    date: initial.date ?? '', time: initial.time ?? '', zone: initial.zone ?? '', cityName: initial.cityName || initial.place || initial.pos || '',
    longitude: initial.longitude ?? initial.lon ?? '', latitude: initial.latitude ?? initial.lat ?? '',
    ad: initial.ad,
    after23NewDay: initial.after23NewDay, lateZiHourUseNextDay: initial.lateZiHourUseNextDay,
    gender: unknownGender ? -1 : female ? 0 : 1,
    doubingSu28: initial.doubingSu28 ?? 0,
    guolaoAyanamsa: initial.guolaoAyanamsa ?? '',
    guolaoLifeMode: initial.guolaoLifeMode || 'asc',
    guolaoNodeMode: initial.guolaoNodeMode || 'north_ketu',
    guolaoTrueSolarTime: initial.guolaoTrueSolarTime || 'true',
    guolaoNodeType: initial.guolaoNodeType || 'mean',
    guolaoLilithType: initial.guolaoLilithType || 'mean',
    guolaoBodyMode: initial.guolaoBodyMode || 'taiyin',
    guolaoTuibianMethod: initial.guolaoTuibianMethod || 'jiyuan',
    guolaoGufaPrecess: Number(initial.guolaoGufaPrecess ?? 0),
    guolaoEqTropicalAnchor: initial.guolaoEqTropicalAnchor || 'dongzhi',
    lifeMasterMode: initial.lifeMasterMode || 'gong',
    minorLimitType: initial.minorLimitType || '',
    tongxianBase: initial.tongxianBase || 'tong10',
    limitChildBase: initial.limitChildBase ?? 9,
    limitYearBoundary: initial.limitYearBoundary || 'gregorian',
    hsys: typeof initial.hsys === 'string' && /^[A-Z]$/.test(initial.hsys) ? initial.hsys : 'P',
    chartStyle: initial.chartStyle || 'moira',
    classicShape: initial.classicShape === 'circle' ? 'circle' : 'square',
    eleLifeMode: initial.eleLifeMode || 'sunrise', eleLifeCustomTime: initial.eleLifeCustomTime || '12:00:00',
    dynMode: initial.dynMode === 'quick' ? 'quick' : 'horizon',
    degreeDisplay: initial.degreeDisplay === 'zodiac' ? 'zodiac' : 'mountain',
    ziZheng: initial.ziZheng === 'magnetic' ? 'magnetic' : 'true',
    plate: ['tian', 'ren'].includes(initial.plate) ? initial.plate : 'di',
    wuxing: initial.wuxing === 'combo' ? 'combo' : 'main',
    zuoShanDeg: initial.zuoShanDeg ?? 0, alignNorth: initial.alignNorth !== false,
    adjNorth: initial.adjNorth !== false, magShiftManual: initial.magShiftManual ?? 0,
    transitMode: initial.transitMode, transitDate: initial.transitDate,
    qizhengKinCurrentYear: initial.qizhengKinCurrentYear,
    qizhengKinTransitMode: initial.qizhengKinTransitMode,
    qizhengKinTransitDate: initial.qizhengKinTransitDate,
    qizhengKinTransitTime: initial.qizhengKinTransitTime,
    qizhengKinElectionalStartDate: initial.qizhengKinElectionalStartDate,
    qizhengKinElectionalCriteria: initial.qizhengKinElectionalCriteria,
    qizhengKinElectionalDays: initial.qizhengKinElectionalDays,
  };
}

export const QiZhengStudio: React.FC<QiZhengStudioProps> = ({
  chart,
  result,
  onRecalculate,
  onRecalculateCancel,
  showMobileDrawer = false,
  setShowMobileDrawer,
  sidebarExtra,
  zeriMode = false,
  onChartReady,
}) => {
  const [fields, setFields] = useState<Record<string, any>>(() => qizhengFieldsFromParams(chart?.params));
  const [studyTab, setStudyTab] = useState<QiZhengTab | null>(null);
  const [display, setDisplay] = useState<Record<string, any>>(readQizhengDisplay);
  useEffect(() => { if (!zeriMode) writeQizhengDisplay(display); }, [display, zeriMode]);
  const displayFields = useMemo(() => ({ ...fields, guolaoAscRaMode: display.ascRaMode }), [fields, display.ascRaMode]);
  const birthTimePlaceValue = (source: Record<string, any>): LiuYaoTimePlaceValue => ({
    date: source.date || '', time: source.time || '', zone: source.zone || '',
    latitude: source.latitude, longitude: source.longitude, cityName: source.cityName || '',
  });
  const [birthDraft, setBirthDraft] = useState(() => birthTimePlaceValue(fields));
  const birthDraftPending = JSON.stringify(birthTimePlaceValue(birthDraft)) !== JSON.stringify(birthTimePlaceValue(fields));
  useEffect(() => {
    setBirthDraft(birthTimePlaceValue(fields));
  }, [fields.date, fields.time, fields.zone, fields.latitude, fields.longitude, fields.cityName]);

  // 恢复记录时连同它保存的盘面选项一起切换，即使出生资料恰好相同。
  const incomingFields = qizhengFieldsFromParams(chart?.params);
  const incomingSignature = JSON.stringify(incomingFields);
  const [appliedSignature, setAppliedSignature] = useState(incomingSignature);
  const profileUpdating = incomingSignature !== appliedSignature;
  useEffect(() => {
    if (incomingSignature === appliedSignature) return;
    invalidateTechniqueSnapshot('qizhengkin');
    invalidateTechniqueSnapshot('guolao');
    setFields(incomingFields);
    setAppliedSignature(incomingSignature);
  }, [incomingSignature, appliedSignature]);

  const style = String(fields.chartStyle || 'moira').toLowerCase();
  const fullMode = style !== 'qizhengkin' && style !== 'vertical';
  const full = useGuolaoFullChart(chart?.params, fields, fullMode && !profileUpdating, chart?.name || '七政');
  const usingFull = fullMode;
  // 坚七政结果由父级异步回传；设置或出生资料未回传前不能展示旧契约盘。
  const legacyWaiting = !usingFull && JSON.stringify(fields) !== incomingSignature;
  const fullWaiting = profileUpdating || legacyWaiting || (usingFull && full.status !== 'ready');
  // Draft values may already have produced a visible result while the parent
  // still holds the previous saved chart. Never attribute that result to it.
  const snapshotSourceSignature = !zeriMode && !fullWaiting && !birthDraftPending && JSON.stringify(fields) === incomingSignature &&
    ['date', 'time', 'zone', 'latitude', 'longitude'].every(key => fields[key] !== undefined && fields[key] !== null && fields[key] !== '')
    ? sourceSignature(chart) : undefined;
  const rawRootValue = profileUpdating || legacyWaiting ? {} : usingFull ? (full.value || {}) : (result || chart?.result || {});
  useEffect(() => {
    onChartReady?.(fullWaiting ? null : (usingFull ? full.value : result || chart?.result || null));
  }, [onChartReady, fullWaiting, usingFull, full.value, result, chart?.result]);
  // 坚七政沿用其独立契约；果老盘只使用同参完整占星结果。
  const rootValue = useMemo(() => {
    const value: any = normalizeQizhengkinContract(rawRootValue);
    if (value?.guolaoSource !== 'full-astrology') return value;
    const selected = applyGuolaoNodeMode(value, fields.guolaoNodeMode);
    const displayChart = guolaoChartForDisplay(selected.chart, displayFields);
    return { ...selected, chart: { ...displayChart, ...qizhengLifeFields(displayChart, displayFields),
      ...qizhengSelfFields(displayChart, displayFields) } };
  }, [rawRootValue, displayFields]);
  const qzChart = rootValue?.qizheng?.chart || rootValue?.chart || {};

  const contractQz = rootValue?.qizheng && (
    rootValue.qizheng.dasha
    || rootValue.qizheng.electional
    || rootValue.qizheng.zhangguo
    || rootValue.qizheng.sections
  )
    ? rootValue.qizheng
    : null;
  const contractTransit = contractQz?.transit;



  // 原版果老盘首次取本盘时区的当前时刻；坚七政契约仍使用原有的流年日期。
  const currentTransitMoment = (zone: unknown) => {
    const transitZone = String(zone || '+00:00');
    try { return { ...chartZoneCurrentCivil(new Date(), transitZone), zone: transitZone }; }
    catch { return { ...chartZoneCurrentCivil(new Date(), '+00:00'), zone: '+00:00' }; }
  };
  const [transitAnchor, setTransitAnchor] = useState(() => currentTransitMoment(fields.zone));
  const [transitDraft, setTransitDraft] = useState(transitAnchor);
  const [transitInputIssue, setTransitInputIssue] = useState('');
  // 坚七政的存档流年选项只属于其独立引擎；果老盘默认按该盘时区的此刻起流年。
  const [fullTransitYear, setFullTransitYear] = useState<number>(() => Number(transitAnchor.date.slice(0, 4)));
  const [fullTransitEnabled, setFullTransitEnabled] = useState(true);
  const transitYear = fullTransitYear;
  const [transitYearDraft, setTransitYearDraft] = useState(String(transitYear));
  useEffect(() => setTransitYearDraft(String(transitYear)), [transitYear]);
  const draftYear = Number(transitYearDraft);
  const validDraftYear = /^\d{1,4}$/.test(transitYearDraft) && Number.isInteger(draftYear) && draftYear >= 1 && draftYear <= 9999;
  const transitParams = useMemo(() => {
    const [month, day] = transitAnchor.date.slice(5).split('-').map(Number);
    const maxDay = civilLastDayOfMonth(transitYear, month);
    return { date: `${String(transitYear).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(Math.min(day, maxDay)).padStart(2, '0')}`,
      time: transitAnchor.time, zone: transitAnchor.zone };
  }, [transitYear, transitAnchor]);

  const transitActive = usingFull && fullTransitEnabled;
  const fullParamKey = JSON.stringify(full.params);
  const transitKey = JSON.stringify([usingFull, fullParamKey, transitParams, chart?.name,
    chart?.params?.date, chart?.params?.time, chart?.params?.zone,
    chart?.params?.latitude, chart?.params?.longitude, chart?.params?.gender,
    chart?.params?.hsys, chart?.params?.zodiacal]);
  const [transitState, setTransitState] = useState<{ key: string; value?: any; error?: string } | null>(null);
  const localTransit = transitState?.key === transitKey ? transitState.value : null;
  const transitPending = usingFull && transitActive && full.status === 'ready' &&
    (!transitState || transitState.key !== transitKey || (!transitState.value && !transitState.error));
  const transitError = transitState?.key === transitKey ? transitState.error : '';
  useEffect(() => {
    if (!usingFull || !transitActive || full.status !== 'ready' || !chart?.params?.date || !transitParams.date) {
      setTransitState(null);
      return;
    }
    let cancelled = false;
    setTransitState({ key: transitKey });
    void (async () => {
      try {
        const data = await calculateChartNative<any>({
          kind: 'astrology',
          name: chart?.name || '七政流年',
          fullAstrology: true,
          params: { ...JSON.parse(fullParamKey), date: transitParams.date,
            time: transitParams.time, zone: transitParams.zone, ad: 1, predictive: 1 },
        });
        if (cancelled) return;
        const transitRoot = data?.result || {};
        const transitChart = transitRoot.chart || data?.chart || {};
        const objects: any[] = transitChart.objects || transitRoot.objects || data?.objects || [];
        if (!objects.length) throw new Error('未返回流年星曜');
        // 保留农历数据供神煞环使用；键与时刻不一致的旧响应绝不上屏。
        setTransitState({ key: transitKey, value: { ...transitRoot, chart: { ...transitChart, objects }, planets: objects } });
      } catch (error) {
        if (!cancelled) setTransitState({ key: transitKey, error: String(error instanceof Error ? error.message : error) });
      }
    })();
    return () => { cancelled = true; };
  }, [transitKey, usingFull, transitActive, full.status]);

  const displayTransit = useMemo(() => usingFull && transitActive ? applyGuolaoNodeMode(localTransit, fields.guolaoNodeMode) : null,
    [usingFull, transitActive, localTransit, fields.guolaoNodeMode]);

  const phone = useCompactViewport('(max-width: 767px)');
  const medium = useCompactViewport('(max-width: 1023px)') && !phone;
  const viewTabsId = useId();
  // Medium-width layouts retain their existing view switch.
  const [mobileActiveView, setMobileActiveView] = useState<'wheel' | 'deck' | 'settings'>('wheel');

  // Zoom scale + pan offset（放大后鼠标/触屏拖拽，重置回中）
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panGesture = useRef({
    pointerId: null as number | null,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
  });
  const canPan = zoomLevel > 1.0001;

  // 所选宿度制 → 契约系统 label；无对应系统时为 null（盘面显式未取数）。
  const mansionSystem = useMemo(
    () => contractMansionSystemLabel(fields.doubingSu28),
    [fields.doubingSu28],
  );

  const requestTransit = (year: number | null) => {
    setFullTransitEnabled(year !== null);
    if (year === null) return;
    const nextYear = Math.max(1, Math.min(9999, year));
    const [month, day] = transitDraft.date.slice(5).split('-').map(Number);
    const maxDay = civilLastDayOfMonth(nextYear, month);
    const next = { ...transitDraft, date: `${String(nextYear).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(Math.min(day, maxDay)).padStart(2, '0')}` };
    setTransitDraft(next);
    setTransitAnchor(next);
    setFullTransitYear(nextYear);
  };

  const changeTransitYear = (delta: number) => requestTransit(transitYear + delta);

  const changeZoom = (delta: number) => {
    const next = Math.min(1.6, Math.max(0.7, Math.round((zoomLevel + delta) * 10) / 10));
    setZoomLevel(next);
    if (next <= 1) setPanOffset({ x: 0, y: 0 });
  };

  const resetView = () => {
    setZoomLevel(1);
    setPanOffset({ x: 0, y: 0 });
    setIsPanning(false);
    panGesture.current.pointerId = null;
  };

  // jsdom / 部分环境不构造 PointerEvent，pointerId/clientX 可能缺失；统一归一化，
  // 真实鼠标/触屏事件不受影响。
  const pointerNumber = (value: unknown, fallback = 0) =>
    Number.isFinite(Number(value)) ? Number(value) : fallback;

  const handlePanDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!canPan) return;
    const pointerId = pointerNumber(event.pointerId);
    panGesture.current = {
      pointerId,
      startX: pointerNumber(event.clientX),
      startY: pointerNumber(event.clientY),
      originX: panOffset.x,
      originY: panOffset.y,
    };
    try {
      event.currentTarget.setPointerCapture?.(pointerId);
    } catch {
      /* jsdom / 旧浏览器无 pointer capture 时仍可拖拽 */
    }
    setIsPanning(true);
  };

  const handlePanMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const gesture = panGesture.current;
    if (gesture.pointerId === null || gesture.pointerId !== pointerNumber(event.pointerId)) return;
    setPanOffset({
      x: gesture.originX + pointerNumber(event.clientX) - gesture.startX,
      y: gesture.originY + pointerNumber(event.clientY) - gesture.startY,
    });
  };

  const handlePanEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    const gesture = panGesture.current;
    const pointerId = pointerNumber(event.pointerId);
    if (gesture.pointerId === null || gesture.pointerId !== pointerId) return;
    try {
      event.currentTarget.releasePointerCapture?.(pointerId);
    } catch {
      /* ignore */
    }
    panGesture.current.pointerId = null;
    setIsPanning(false);
  };

  // Left sidebar collapsed state for desktop
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const handleFieldsChange = (patch: Record<string, any>) => {
    const updated: Record<string, any> = { ...fields, ...patch };
    invalidateTechniqueSnapshot('qizhengkin');
    invalidateTechniqueSnapshot('guolao');
    setFields(updated);
    // 输入未完成时保留草稿，取消此前在途请求；不能让父级回退旧坐标并覆盖输入。
    const complete = ['date', 'time', 'zone', 'latitude', 'longitude'].every(key =>
      updated[key] !== undefined && updated[key] !== null && updated[key] !== '');
    if (!complete) {
      onRecalculateCancel?.();
      return;
    }
    const nextStyle = String(updated.chartStyle || 'moira').toLowerCase();
    if (nextStyle !== style) {
      setStudyTab(null);
      setActiveQuickDialog(null);
    }
    if (nextStyle === 'qizhengkin' || nextStyle === 'vertical') {
      const options = { ...chart?.params?.options, ...qizhengKinContractOptions(updated, updated.date) };
      onRecalculate?.({ ...updated, options });
      return;
    }
    onRecalculate?.(updated);
  };
  const dayBoundaryKey = `${full.params.after23NewDay}:${full.params.lateZiHourUseNextDay}`;
  const previousKinDayBoundary = useRef(dayBoundaryKey);
  useEffect(() => {
    if (previousKinDayBoundary.current === dayBoundaryKey) return;
    previousKinDayBoundary.current = dayBoundaryKey;
    if (!usingFull && !profileUpdating) onRecalculate?.(fields);
  }, [dayBoundaryKey, fields, onRecalculate, profileUpdating, usingFull]);
  const updateBirthTime = (value: LiuYaoTimePlaceValue, commit: boolean) => {
    setBirthDraft(value);
    if (commit) handleFieldsChange({ ...value, place: value.cityName });
    else {
      invalidateTechniqueSnapshot('qizhengkin');
      invalidateTechniqueSnapshot('guolao');
      onRecalculateCancel?.();
    }
  };
  const birthTimePlace = birthDraft.date && birthDraft.time && birthDraft.zone ? <LiuYaoTimePlace label="七政" referenceView
    className="qizheng-time-place" value={birthDraft}
    onChange={(value, action) => updateBirthTime(value, action !== 'edit')}
    onApply={value => updateBirthTime(value, true)} /> : undefined;
  const updateTransitTime = (value: { date: string; time: string; zone: string }, commit: boolean) => {
    const match = /^(\d{4})-\d{2}-\d{2}$/.exec(value.date);
    const year = match ? Number(match[1]) : 0;
    if (year < 1 || year > 9999) { setTransitInputIssue('流年时间请选择公元 1 至 9999 年。'); return; }
    setTransitInputIssue('');
    const next = { date: value.date, time: value.time, zone: value.zone };
    setTransitDraft(next);
    if (commit) {
      setTransitAnchor(next);
      setFullTransitYear(year);
      setFullTransitEnabled(true);
    }
  };
  const transitTime = usingFull && ['moira', 'pick'].includes(style) ? <>
    <LiuYaoTimePlace label="七政流年" referenceView showLocation={false} className="qizheng-time-place"
      heading={style === 'pick' ? '天星择日动盘' : 'Moira流年'}
      value={{ ...transitDraft, cityName: '' }}
      onChange={(value, action) => updateTransitTime(value, action !== 'edit')}
      onApply={value => updateTransitTime(value, true)} />
    {transitInputIssue && <p role="alert">{transitInputIssue}</p>}
  </> : undefined;

  const handleDisplayChange = (patch: Record<string, any>) => {
    setDisplay((prev) => ({ ...prev, ...patch }));
  };

  // QuickDock Dialog state
  const [activeQuickDialog, setActiveQuickDialog] = useState<string | null>(null);
  const [patternDisplayLevel, setPatternDisplayLevel] = useState(3);

  const facts = useMemo(() => {
    // 与研学面板一致：完整盘的命宫按当前选定的真实命度，而不是旧的上升字段。
    const factsRoot = usingFull
      ? { ...rootValue, chart: { ...qzChart, ascendant: undefined, ascendantText: undefined, liming: undefined } }
      : rootValue;
    return buildGuolaoMoiraInfoFacts({
      rootValue: factsRoot,
      value: rootValue,
      params: displayFields,
      transitParams,
      transitValue: displayTransit,
      display,
      fields: displayFields,
    });
  }, [rootValue, qzChart, displayFields, transitParams, displayTransit, display, usingFull]);

  const electionPan = useQizhengElectionPan({
    enabled: !fullWaiting && ((style === 'pick' && transitActive) || (style === 'moira' && display.westernHouseGrid !== false)),
    date: transitParams.date, time: transitParams.time, zone: transitParams.zone,
    staticDate: fields.date, staticTime: fields.time, latitude: fields.latitude, longitude: fields.longitude,
    eleLifeMode: fields.eleLifeMode, eleLifeCustomTime: fields.eleLifeCustomTime,
    nodeType: fields.guolaoNodeType, lilithType: fields.guolaoLilithType, transitObjects: localTransit?.chart?.objects,
  });
  // 待本命和当前流年就绪后，复用本地规则服务补齐神煞和年曜。规则请求不阻塞出盘。
  const studyRequest = useMemo(() => {
    if (fullWaiting || transitPending || (style !== 'moira' && style !== 'pick')) return null;
    return {
      chartObj: rootValue,
      params: JSON.parse(fullParamKey),
      ...(displayTransit ? { transitChartObj: displayTransit, transitParams } : {}),
    };
  }, [fullWaiting, transitPending, style, rootValue, fullParamKey, displayTransit, transitParams]);
  const moiraStudy = useQizhengMoiraStudy(studyRequest);
  const birthGods = useMemo(() => {
    const branches = moiraGodBranches(moiraStudy?.godHits);
    return Object.keys(branches).length ? branches : resolveBranchShensha(
      qzChart?.shensha, rootValue?.shensha, qzChart?.qizheng?.shensha, contractQz?.shensha, qzChart?.nongli, rootValue?.nongli,
    );
  }, [moiraStudy, qzChart, rootValue, contractQz]);
  const transitGods = useMemo(() => {
    const branches = moiraGodBranches(displayTransit ? moiraStudy?.transitGodHits : undefined);
    return Object.keys(branches).length ? branches : resolveBranchShensha(
      displayTransit?.shensha, displayTransit?.chart?.shensha, displayTransit?.chart?.nongli,
      displayTransit?.nongli, rootValue?.qizheng?.transitShensha, contractQz?.transit?.shensha,
    );
  }, [moiraStudy, displayTransit, rootValue, contractQz]);
  const magneticOffset = useMemo(() => style === 'pick' && fields.adjNorth !== false
    ? getQizhengMagneticDeclination({ date: transitParams.date, latitude: fields.latitude, longitude: fields.longitude })
    : null, [style, fields.adjNorth, fields.latitude, fields.longitude, transitParams.date]);
  const manualDeclination = Number(fields.magShiftManual);
  const pickDeclination = fields.adjNorth === false
    ? (Number.isFinite(manualDeclination) ? manualDeclination : undefined) : magneticOffset?.declination;

  const natalStellar = useMemo(() => usingFull && (!Array.isArray(qzChart?.fixedStarSu28) || qzChart.fixedStarSu28.length !== 28)
    ? [] : stellarTableOf(qzChart), [qzChart, usingFull]);

  // 本命星曜：仅盘面真值；缺值一律 null（UI 显示未取数），不折 0/「平」/固定速度
  const natalPlanets = useMemo(() => {
    const raw = qzChart?.objects || qzChart?.planets || rootValue?.qizheng?.planets
      || rootValue?.planets || [];
    const sourceObj: Record<string, any> = {};
    if (Array.isArray(raw)) {
      raw.forEach((cur: any) => {
        if (!cur) return;
        if (cur.id) sourceObj[cur.id] = cur;
        if (cur.name) sourceObj[cur.name] = cur;
        if (cur.label) sourceObj[cur.label] = cur;
        if (cur.fullName) sourceObj[cur.fullName] = cur;
      });
    }
    const sunFound = sourceObj['Sun'] || sourceObj['日'] || sourceObj['太阳'];
    const sunLonRaw = sunFound?.longitude ?? sunFound?.lon ?? sunFound?.ra;
    const sunLon = usingFull ? (moiraDisplayPosition(sunFound, qzChart, fields)?.degree ?? null)
      : (sunLonRaw !== undefined && sunLonRaw !== null && sunLonRaw !== '' && Number.isFinite(Number(sunLonRaw)) ? Number(sunLonRaw) : null);

    return MOIRA_PLANET_DEFS.map((def) => {
      const found = (usingFull && Array.isArray(raw) ? findMoiraObject(raw, def) : null)
        || sourceObj[def.id] || sourceObj[def.label] || sourceObj[def.fullName];
      const lonRaw = found?.longitude ?? found?.lon;
      const lon = lonRaw !== undefined && lonRaw !== null && lonRaw !== '' && Number.isFinite(Number(lonRaw))
        ? ((Number(lonRaw) % 360) + 360) % 360 : null;
      const displayDegree = usingFull ? (moiraDisplayPosition(found, qzChart, fields)?.degree ?? null) : lon;
      const zhi = displayDegree === null ? null : TWELVE_SIGNS[(Math.floor(displayDegree / 30) + 11) % 12] || null;
      const dignityList = zhi ? starDignityStatuses(def.label, zhi) : [];
      // 契约模式只认契约给出的 dignity；缺值显示未取数，不用本地表点亮。
      const dignity = found?.dignity || (contractQz ? '' : dignityList[0]) || '';
      const speedRaw = found?.speed ?? found?.dailySpeed ?? found?.lonspeed;
      const speed = speedRaw !== undefined && speedRaw !== null && speedRaw !== '' && Number.isFinite(Number(speedRaw))
        ? Number(speedRaw) : null;
      const motion = speed !== null
        ? starMotionState(def.label, speed, starCombust(def.label, displayDegree ?? undefined, sunLon ?? undefined))
        : (found ? starMotionState(def.label, undefined) : '');
      const mansion = typeof found?.mansion === 'string'
        ? found.mansion
        : (displayDegree == null || (usingFull && !natalStellar.length)
            ? null
            : (() => {
                const at = mansionAtLongitude(displayDegree, natalStellar);
                return at ? `${at.name}宿 ${at.degree.toFixed(1)}°` : null;
              })());
      return {
        def,
        lon,
        displayDegree,
        zhi,
        dignity,
        motion,
        speed,
        house: displayDegree === null ? null : `${(Math.floor(displayDegree / 30) % 12) + 1}宫`,
        mansion,
      };
    });
  }, [qzChart, rootValue, natalStellar, usingFull, fields]);

  // 政余格局「本盘命中」：原版 Java Moira 规则层真实求值（缺字段显式 skipped）。
  const patternResult: QizhengPatternResult = useMemo(
    () => evaluateQizhengMoiraPatterns({
      chart: {
        ...(qzChart || {}),
        ...(usingFull ? { ascendant: moiraDisplayPosition(qzChart?.objects?.find((o: any) => o?.id === 'Asc'), qzChart, fields)?.degree,
          liming: guolaoLifeCoordinates(qzChart, fields).display } : {}),
        mansions: rootValue?.qizheng?.mansions ?? qzChart?.mansions,
      },
      planets: qzChart?.objects || qzChart?.planets || rootValue?.qizheng?.planets || rootValue?.planets,
      houses: qzChart?.houses || rootValue?.qizheng?.houses,
      params: {
        date: fields?.date,
        time: fields?.time,
        guolaoLifeMode: fields?.guolaoLifeMode,
        guolaoBodyMode: fields?.guolaoBodyMode,
      },
      shensha: contractQz?.shensha,
      bazi: rootValue?.qizheng?.bazi,
    }),
    [qzChart, rootValue, fields, contractQz, usingFull],
  );

  const aspectsList = useMemo(
    () => moiraAspectRows(computeMoiraAspectPairs(qzChart, rootValue, fields, display)),
    [qzChart, rootValue, fields, display],
  );
  const coordinateNotice = useMemo(
    () => moiraCoordinateNotice(qzChart, rootValue, fields, display),
    [qzChart, rootValue, fields, display],
  );

  // 真实神煞（缺则空，UI 显示未取数，不输出固定清单）
  const shenshaNames = useMemo(
    () => resolveShenshaNames(
      contractQz?.shensha?.items,
      contractQz?.shensha,
      qzChart?.shensha,
      rootValue?.shensha,
      rootValue?.qizheng?.chart?.shensha,
    ),
    [contractQz, qzChart, rootValue]
  );

  const renderQuickDialogContent = (dialogKey: string) => {
  // 星阙同款：只列本盘命中的政余喜格/忌格。
  const renderMoiraPatternSections = () => {
    const allHits = patternResult.hits.filter((hit) => hit.source !== 'moira-hint');
    const patternHits = filterQizhengPatternDisplay(allHits, patternDisplayLevel);
    return (
        <div className="horosa-guolao-quick-section">
          <div className="horosa-guolao-quick-section-title">政余格局</div>
          {patternResult.available ? (
            <>
            <div className="mb-3 rounded-lg border border-xy-border bg-xy-surface px-3 py-2">
              <div className="flex items-baseline justify-between gap-2 text-xs text-xy-text-secondary">
                <strong className="text-xy-text">格局档位</strong><span>{patternHits.length} / {allHits.length} 条</span>
              </div>
              <Slider min={1} max={5} step={1} value={patternDisplayLevel} onValueChange={setPatternDisplayLevel}
                thumbLabel="格局档位" thumbValueText={`${patternDisplayLevel} 档，显示档位 ${5 - patternDisplayLevel} 及以上`} />
              <div className="flex justify-between gap-2 text-xs text-xy-text-secondary"><span>最低</span><span>{patternDisplayLevel} 档</span><span>最高</span></div>
            </div>
            {patternHits.length > 0 ? (
              <div className="horosa-guolao-quick-card-grid">
                {patternHits.map((hit) => (
                  <div className={`horosa-guolao-quick-card ${hit.level}`} key={`pattern-hit-${hit.id}`}>
                    <div className="horosa-guolao-quick-card-title">
                      {hit.name} <span>{hit.level === 'good' ? '吉' : hit.level === 'bad' ? '忌' : '平'}</span>
                    </div>
                    <div className="horosa-guolao-quick-card-text">
                      {hit.detail}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="horosa-guolao-moira-empty">{allHits.length ? '当前档位无匹配格局。' : '当前盘未命中 Moira 政余格局。'}</div>
            )}</>
          ) : (
            <div className="horosa-guolao-moira-empty">{patternResult.unavailableReason}</div>
          )}
        </div>
    );
  };

    if (dialogKey === 'patterns') {
      return (
        <div className="horosa-guolao-quick-dialog">
          {renderMoiraPatternSections()}
        </div>
      );
    }
    if (dialogKey === 'yearStars') {
      return (
        <div className="horosa-guolao-quick-dialog">
          <div className="horosa-guolao-quick-section">
            <div className="horosa-guolao-quick-section-title">十干生年化曜 (A诀) 与流年化星</div>
            <div className="horosa-guolao-quick-table">
              <div className="horosa-guolao-quick-table-row horosa-guolao-quick-table-head">
                <span>天干</span><span>化曜</span><span>五行</span><span>当前命中状态</span>
              </div>
              {Object.entries(HUAYAO_A).map(([stem, star]) => {
                const isYear = facts.birthYearStem === stem;
                const isTransit = facts.transitYearStem === stem;
                return (
                  <div className="horosa-guolao-quick-table-row" key={stem}>
                    <strong>{stem}干</strong>
                    <span>{star}</span>
                    <span>{YEAR_STAR_BY_STEM[stem] || '政曜'}</span>
                    <span>{isYear ? '【本命年干化曜】' : isTransit ? '【当前流年化曜】' : '-'}</span>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="horosa-guolao-quick-section">
            <div className="horosa-guolao-quick-section-title">天禄至天权 (十神化曜体系)</div>
            <div className="horosa-guolao-quick-card-grid">
              {SHIHUA_ORDER.map(([god, palace, hua]) => (
                <div className="horosa-guolao-quick-card" key={god}>
                  <div className="horosa-guolao-quick-card-title">{god} {hua && <span style={{ color: 'var(--xy-gold)' }}>{hua}</span>}</div>
                  <div className="horosa-guolao-quick-card-text">主掌：{palace}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    }
    if (dialogKey === 'weakSolid') {
      return (
        <div className="horosa-guolao-quick-dialog">
          <div className="horosa-guolao-quick-section">
            <div className="horosa-guolao-quick-section-title">虚实四柱 (实柱与旬空虚支)</div>
            {facts.weakSolid ? (
              <div className="horosa-guolao-quick-table">
                <div className="horosa-guolao-quick-table-row horosa-guolao-quick-table-head">
                  <span>四柱</span><span>柱支 (实)</span><span>旬空支 (虚)</span>
                </div>
                {facts.pillars.map((pillar: string, idx: number) => {
                  const pName = ['年柱', '月柱', '日柱', '时柱'][idx] || `第${idx + 1}柱`;
                  const solid = facts.weakSolid?.solid?.[idx] || '';
                  const weak = facts.weakSolid?.weak?.[idx] || '';
                  return (
                    <div className="horosa-guolao-quick-table-row" key={pName}>
                      <strong>{pName} {pillar}</strong>
                      <span style={{ color: 'var(--xy-success)' }}>实支：{solid}</span>
                      <span style={{ color: 'var(--xy-danger)' }}>空亡：{weak}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="horosa-guolao-moira-empty">未取数（缺真实四柱干支，不显示推断虚实）。</div>
            )}
          </div>
          <div className="horosa-guolao-quick-section">
            <div className="horosa-guolao-quick-section-title">恩难仇用主客生克律</div>
            {facts.helpers.length > 0 ? (
              <div className="horosa-guolao-quick-card-grid">
                {facts.helpers.map((h: any) => (
                  <div className="horosa-guolao-quick-card" key={h.head}>
                    <div className="horosa-guolao-quick-card-title">{h.head}主：{h.main}</div>
                    <div className="horosa-guolao-quick-card-text">
                      难星：{h.roles[0]} · 仇星：{h.roles[1]}<br />
                      恩星：{h.roles[2]} · 用星：{h.roles[3]}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="horosa-guolao-moira-empty">未取数（缺真实宫主 / 度主，无法排难仇恩用）。</div>
            )}
          </div>
        </div>
      );
    }
    if (dialogKey === 'natalStars') {
      return (
        <div className="horosa-guolao-quick-dialog">
          <div className="horosa-guolao-quick-section">
            <div className="horosa-guolao-quick-section-title">本命十六曜详细度数与庙旺</div>
            <div className="horosa-guolao-quick-table">
              <div className="horosa-guolao-quick-table-row horosa-guolao-quick-table-head">
                <span>星曜</span><span>黄道宫</span><span>星宿度数</span><span>庙旺</span><span>运行</span>
              </div>
              {natalPlanets.map((p) => (
                <div className="horosa-guolao-quick-table-row" key={p.def.id}>
                  <strong>{p.def.fullName} ({p.def.label})</strong>
                  <span>{p.zhi ? `${p.zhi}宫` : '未取数'}</span>
                  <span>{p.mansion || '未取数'}</span>
                  <span style={{ color: p.dignity === '庙' || p.dignity === '旺' ? 'var(--xy-gold)' : 'var(--xy-text-secondary)' }}>{p.dignity || '未取数'}</span>
                  <span>{p.displayDegree === null ? '未取数' : (p.motion || '未取数')}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    }
    if (dialogKey === 'transitStars') {
      const transitPlanets = Array.isArray(contractTransit?.planets) ? contractTransit.planets : [];
      const transitChart = displayTransit?.chart;
      const rawObjects = Array.isArray(transitChart?.objects) ? transitChart.objects : [];
      const transitStellar = Array.isArray(transitChart?.fixedStarSu28) && transitChart.fixedStarSu28.length === 28 &&
        transitChart.fixedStarSu28.every((star: any) => star?.name && star?.ra !== null && star?.ra !== undefined &&
          star?.ra !== '' && Number.isFinite(Number(star.ra))) ? stellarTableOf(transitChart) : [];
      const fullTransitPlanets = MOIRA_PLANET_DEFS.flatMap((def) => {
        const item = findMoiraObject(rawObjects, def);
        if (!item) return [];
        const degree = moiraDisplayPosition(item, transitChart, fields)?.degree ?? null;
        const coordinate = moiraDisplayCoordinate(item, transitChart, fields);
        const mansion = degree == null || !transitStellar.length ? null : mansionAtLongitude(degree, transitStellar);
        const speedRaw = item.lonspeed ?? item.speed ?? item.dailySpeed;
        const speed = speedRaw !== null && speedRaw !== undefined && speedRaw !== '' && Number.isFinite(Number(speedRaw))
          ? Number(speedRaw) : null;
        return [{ def, degree, coordinate, mansion, motion: speed === null ? '' : starMotionState(def.label, speed) }];
      });
      return (
        <div className="horosa-guolao-quick-dialog">
          <div className="horosa-guolao-quick-section">
            <div className="horosa-guolao-quick-section-title">流年太岁与流曜天象参数</div>
            {usingFull && (!transitActive ? (
              <div className="horosa-guolao-moira-empty" role="status">流年未开启。</div>
            ) : transitPending ? (
              <div className="horosa-guolao-moira-empty" role="status">流年计算中。</div>
            ) : transitError ? (
              <div className="horosa-guolao-moira-empty" role="status">流年计算失败：{transitError}</div>
            ) : fullTransitPlanets.length ? (
              <div className="horosa-guolao-quick-table">
                <div className="horosa-guolao-quick-table-row horosa-guolao-quick-table-head">
                  <span>星曜</span><span>盘面坐标</span><span>地支</span><span>宿度</span><span>状态</span>
                </div>
                {fullTransitPlanets.map(({ def, degree, coordinate, mansion, motion }) => (
                  <div className="horosa-guolao-quick-table-row" key={`full-quick-transit-${def.id}`}>
                    <strong>{def.fullName}</strong>
                    <span>{degree === null ? '未取数' : `${degree.toFixed(2)}°${coordinate ? `（${coordinate}）` : ''}`}</span>
                    <span>{degree === null ? '未取数' : TWELVE_SIGNS[(Math.floor(degree / 30) + 11) % 12]}</span>
                    <span>{mansion ? `${mansion.name}宿 ${mansion.degree.toFixed(1)}°` : '未取数'}</span>
                    <span>{motion || '未取数'}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="horosa-guolao-moira-empty" role="status">流年星曜未取数。</div>
            ))}
            {contractQz && (
              transitPlanets.length ? (
                <div className="horosa-guolao-quick-table">
                  <div className="horosa-guolao-quick-table-row horosa-guolao-quick-table-head">
                    <span>星曜</span><span>星次</span><span>星度</span><span>宿度</span><span>状态</span>
                  </div>
                  {transitPlanets.map((planet: any, idx: number) => (
                    <div className="horosa-guolao-quick-table-row" key={`contract-quick-transit-${planet?.name ?? idx}`}>
                      <strong>{planet?.name ?? '未取数'}</strong>
                      <span>{planet?.signChinese ?? '未取数'}</span>
                      <span>{planet?.signDegreeText ?? '未取数'}</span>
                      <span>{planet?.mansionText ?? '未取数'}</span>
                      <span>{planet?.status ?? '未取数'}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="horosa-guolao-moira-empty">未取数</div>
              )
            )}
            <div className="horosa-guolao-quick-card-grid">
              <div className="horosa-guolao-quick-card">
                <div className="horosa-guolao-quick-card-title">流年年份</div>
                <div className="horosa-guolao-quick-card-text">{transitYear} 年</div>
              </div>
              <div className="horosa-guolao-quick-card">
                <div className="horosa-guolao-quick-card-title">流年干支</div>
                <div className="horosa-guolao-quick-card-text">{facts.transitYearText} 年</div>
              </div>
              <div className="horosa-guolao-quick-card">
                <div className="horosa-guolao-quick-card-title">流年首曜化星</div>
                <div className="horosa-guolao-quick-card-text">{facts.transitYearStem ? YEAR_STAR_BY_STEM[facts.transitYearStem] || '未取数' : '未取数'}</div>
              </div>
              <div className="horosa-guolao-quick-card">
                <div className="horosa-guolao-quick-card-title">小限与飞限行宫</div>
                <div className="horosa-guolao-quick-card-text">
                  小限：{facts.limits?.small || '-'}宫 · 飞限：{facts.limits?.fly || '-'}
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }
    if (dialogKey === 'aspects') {
      return (
        <div className="horosa-guolao-quick-dialog">
          <div className="horosa-guolao-quick-section">
            <div className="horosa-guolao-quick-section-title">七政星曜交角相位网清单</div>
            {coordinateNotice && <div className="horosa-guolao-moira-empty" role="note">{coordinateNotice}</div>}
            {aspectsList.length > 0 ? (
              <div className="horosa-guolao-quick-table">
                <div className="horosa-guolao-quick-table-row horosa-guolao-quick-table-head">
                  <span>主星</span><span>相位</span><span>客星</span><span>状态</span><span>误差</span>
                </div>
                {aspectsList.map((row) => (
                  <div className="horosa-guolao-quick-table-row" key={row.key}>
                    <strong>{row.from}</strong>
                    <span style={{ color: row.color, fontWeight: 700 }}>{row.aspect}</span>
                    <span>{row.to}</span>
                    <span>{row.state}</span>
                    <span>{row.orb}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ color: 'var(--xy-text-secondary)', padding: 12 }}>
                {natalPlanets.filter((p) => p.lon !== null).length < 2
                  ? '未取数（缺真实星曜黄经，无法计算相位）。'
                  : '当前容许度范围内无相位入相。'}
              </div>
            )}
          </div>
        </div>
      );
    }
    if (dialogKey === 'gods') {
      return (
        <div className="horosa-guolao-quick-dialog">
          <div className="horosa-guolao-quick-section">
            <div className="horosa-guolao-quick-section-title">本命神煞清单</div>
            {shenshaNames.length > 0 ? (
              <div className="horosa-guolao-quick-card-grid">
                {shenshaNames.map((god) => (
                  <div className="horosa-guolao-quick-card" key={god}>
                    <div className="horosa-guolao-quick-card-title">{god}</div>
                    <div className="horosa-guolao-quick-card-text">{guolaoShenShaTip(god)}</div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="horosa-guolao-moira-empty">未取数（缺真实神煞数据，不显示固定清单）。</div>
            )}
          </div>
        </div>
      );
    }
    return <div style={{ padding: 16 }}>请选择一个快捷功能。</div>;
  };

  const chartStyleName = QIZHENG_CHART_STYLES.find(option => option.value === (style === 'vertical' ? 'qizhengkin' : style))?.label || 'Moira 圆盘';
  const lifeDegree = Number(qzChart?.mingDuDegree);
  const sunMoment = apparentSolarText(rootValue || {}, qzChart);

  return (
    <Tabs unstyled className="horosa-qizheng-studio" value={mobileActiveView}
      onValueChange={(value) => { if (value === 'wheel' || value === 'deck' || value === 'settings') setMobileActiveView(value); }}>
      <TechniqueQuickFunctions kind={["qizhengkin", "qizheng"]} label="七政四余" />
      {/* The three-way switch remains available on medium-width screens. */}
      {!phone && <TabsList unstyled activateOnFocus className="qizheng-mobile-view-toggle" aria-label="七政四余移动端视图切换">
        <TabsTrigger unstyled value="wheel" id={`${viewTabsId}-tab-wheel`} aria-controls={`${viewTabsId}-panel-wheel`}
          className={`qizheng-mobile-tab-btn ${mobileActiveView === 'wheel' ? 'active' : ''}`}
        >
           轮盘天象
        </TabsTrigger>
        <TabsTrigger unstyled value="deck" id={`${viewTabsId}-tab-deck`} aria-controls={`${viewTabsId}-panel-deck`}
          className={`qizheng-mobile-tab-btn ${mobileActiveView === 'deck' ? 'active' : ''}`}
        >
          研学甲板
        </TabsTrigger>
        <TabsTrigger unstyled value="settings" id={`${viewTabsId}-tab-settings`} aria-controls={`${viewTabsId}-panel-settings`}
          className={`qizheng-mobile-tab-btn ${mobileActiveView === 'settings' ? 'active' : ''}`}
        >
          七政设置
        </TabsTrigger>
      </TabsList>}

      <ResponsiveWorkbench desktopColumns="standard" title="七政" preserveStage
        className={`qizheng-workbench-layout${isSidebarCollapsed ? ' is-settings-collapsed' : ''}`} overlayClassName="qizheng-mobile-overlay"
        settingsOpen={phone && setShowMobileDrawer ? showMobileDrawer : undefined}
        onSettingsOpenChange={phone ? setShowMobileDrawer : undefined}
        settings={<aside data-workbench-settings="" className={`qizheng-sidebar-pane ${!phone && isSidebarCollapsed ? 'collapsed' : ''} ${!phone && mobileActiveView !== 'settings' ? 'mobile-hidden' : ''}`}
          role={medium ? 'tabpanel' : undefined} id={medium ? `${viewTabsId}-panel-settings` : undefined} aria-labelledby={medium ? `${viewTabsId}-tab-settings` : undefined}>
          <div className="qizheng-sidebar-collapse-bar">
            <ShadcnButton variant="ghost" size="sm"
              type="button"
              className="qizheng-collapse-toggle-btn"
              onClick={() => setIsSidebarCollapsed((prev) => !prev)}
              aria-expanded={!isSidebarCollapsed}
              aria-label={isSidebarCollapsed ? '展开七政设置' : '收起七政设置'}
              title={isSidebarCollapsed ? '展开七政设置' : '收起七政设置'}
            >
              <Icon name="settings" size={15} />
              {!isSidebarCollapsed && <span>七政设置</span>}
            </ShadcnButton>
          </div>
          {(!isSidebarCollapsed || phone) && (
            <>
              {sidebarExtra}
              <QiZhengSettingsSidebar
                fields={fields}
                display={display}
                onFieldsChange={handleFieldsChange}
                onDisplayChange={handleDisplayChange}
                onKinDisplayChange={handleDisplayChange}
                planetaryHourMethod={full.params.planetaryHourMethod}
                magneticOffset={magneticOffset}
                birthGods={birthGods}
                transitGods={transitGods}
                timePlace={birthTimePlace}
                transitTime={transitTime}
              />
              {usingFull && <div className="horosa-sidebar-quick-bar">
                <ShadcnButton type="button" variant="outline" size="sm" aria-haspopup="dialog"
                  className="w-full min-w-0 justify-start gap-1.5 px-2 text-xs"
                  onClick={() => setActiveQuickDialog('patterns')}>
                  <Icon name="chart" className="size-3.5 text-xy-text-muted" />
                  <span className="flex-1 text-left">格局档位</span>
                  <Icon name="chevron" className="size-3 text-xy-text-muted" />
                </ShadcnButton>
              </div>}
            </>
          )}
        </aside>}
        stage={<main className={`qizheng-wheel-stage-pane ${!phone && mobileActiveView !== 'wheel' ? 'mobile-hidden' : ''}`}
          role={medium ? 'tabpanel' : undefined} id={medium ? `${viewTabsId}-panel-wheel` : undefined} aria-labelledby={medium ? `${viewTabsId}-tab-wheel` : undefined}>
          <header className="qizheng-stage-toolbar">
            <div className="qizheng-stage-summary">
              <h2>{chartStyleName}</h2>
              {style === 'pick' ? <div className="qizheng-stage-chips">
                <span className="qizheng-chip"><span>立命</span><b>{electionPan.data?.lifeDeg == null ? '未取数' : `${electionPan.data.lifeDeg.toFixed(2)}°`}</b></span>
                <span className="qizheng-chip"><span>真太阳时</span><b>{electionPan.data?.trueSolarTime || '未取数'}</b></span>
              </div> : !usingFull ? <div className="qizheng-stage-chips">
                <span className="qizheng-chip"><span>立命</span><b>{qzChart?.limingText || '未取数'}</b></span>
                <span className="qizheng-chip"><span>命宫</span><b>{qzChart?.mingGongBranchName || '未取数'}</b></span>
                <span className="qizheng-chip"><span>当前大限</span><b>{contractQz?.dasha?.current?.palace_name || '未取数'}</b></span>
              </div> : <div className="qizheng-stage-chips">
              <span className="qizheng-chip">
                <span>命度</span>
                <b>
                  {qzChart?.mingDuMansion
                    ? `${qzChart.mingDuMansion}${qzChart.mingDuDegree != null && qzChart.mingDuDegree !== '' && Number.isFinite(lifeDegree) ? ` ${lifeDegree.toFixed(2)}°` : ''}`
                    : '未取数'}
                </b>
              </span>
              <span className="qizheng-chip">
                <span>命主</span><b>{facts.masters.lifeMasterStar || '未取数'}</b>
              </span>
              <span className="qizheng-chip" title={sunMoment || undefined}>
                <span>真太阳时</span><b>{sunMoment?.match(/\d{2}:\d{2}(?::\d{2})?/)?.[0] || sunMoment || '未取数'}</b>
              </span>
              </div>}
            </div>

            <div className="qizheng-floating-right-controls">
              {usingFull && style !== 'classic' && <div className="qizheng-transit-nav" role="group" aria-label={style === 'pick' ? '动盘年份' : '流年'}>
                <ShadcnButton unstyled type="button" className="qizheng-mini-btn" aria-label="上一流年" onClick={() => changeTransitYear(-1)}>‹</ShadcnButton>
                <ShadcnInput type="number" min={1} max={9999} step={1} aria-label="流年年份" value={transitYearDraft}
                  onChange={(event) => setTransitYearDraft(event.target.value)}
                  onKeyDown={(event) => { if (event.key === 'Enter' && validDraftYear) { event.preventDefault(); requestTransit(draftYear); } }} />
                <ShadcnButton unstyled type="button" className="qizheng-mini-btn" disabled={!validDraftYear} onClick={() => requestTransit(draftYear)}>应用流年</ShadcnButton>
                <ShadcnButton unstyled type="button" className="qizheng-mini-btn" aria-label="下一流年" onClick={() => changeTransitYear(1)}>›</ShadcnButton>
                <ShadcnButton unstyled
                  type="button"
                  className={`qizheng-mini-btn ${transitActive ? 'is-active' : ''}`}
                  aria-pressed={transitActive}
                  title={transitActive ? '关闭流年' : '按所选流年查看流年盘'}
                  onClick={() => requestTransit(transitActive ? null : transitYear)}
                >
                  {transitActive ? '关流年' : '开流年'}
                </ShadcnButton>
              </div>}
              <div className="qizheng-zoom-controls" role="group" aria-label="盘面缩放">
                <ShadcnButton unstyled type="button" className="qizheng-mini-btn" aria-label="缩小星盘" onClick={() => changeZoom(-0.1)}>−</ShadcnButton>
                <span className="qizheng-zoom-value">{Math.round(zoomLevel * 100)}%</span>
                <ShadcnButton unstyled type="button" className="qizheng-mini-btn" aria-label="放大星盘" onClick={() => changeZoom(0.1)}>+</ShadcnButton>
                <ShadcnButton unstyled type="button" className="qizheng-mini-btn" aria-label="重置缩放并回中" onClick={resetView}>重置</ShadcnButton>
              </div>
            </div>
          </header>

          {coordinateNotice && (fields.chartStyle || 'moira').toLowerCase() === 'moira' && (
            <div className="horosa-guolao-moira-empty" role="note">{coordinateNotice}</div>
          )}
          {fullWaiting && <div className="horosa-guolao-moira-empty" role={full.error ? 'alert' : 'status'}>
            {legacyWaiting ? '正在计算坚七政…' : full.status === 'invalid' ? full.error : full.error ? `果老盘计算失败：${full.error}` : '正在计算果老盘…'}
          </div>}
          {style === 'pick' && (electionPan.loading || electionPan.error) && <p className="qizheng-stage-status" role={electionPan.error ? 'alert' : 'status'}>
            {electionPan.error ? `天星动盘取数失败：${electionPan.error}` : '正在计算天星动盘…'}
          </p>}
          {style === 'moira' && (transitPending || transitError) && <p className="qizheng-stage-status" role={transitError ? 'alert' : 'status'}>
            {transitError ? `流年盘计算失败：${transitError}` : '正在计算流年盘…'}
          </p>}
          {/* 核心轮盘容器：100%全高自适应 */}
          {!fullWaiting && <div className="qizheng-wheel-viewport">
            <div
              className={`qizheng-wheel-zoom-container${canPan ? ' is-pannable' : ''}${isPanning ? ' is-panning' : ''}`}
              style={{
                transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoomLevel})`,
                transformOrigin: 'center center',
                transition: isPanning ? 'none' : 'transform 0.15s ease-out',
                touchAction: canPan ? 'none' : 'auto',
                cursor: canPan ? (isPanning ? 'grabbing' : 'grab') : 'default',
                userSelect: 'none',
                width: '100%',
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              onPointerDown={handlePanDown}
              onPointerMove={handlePanMove}
              onPointerUp={handlePanEnd}
              onPointerCancel={handlePanEnd}
            >
              {(() => {
                const style = (fields.chartStyle || 'moira').toLowerCase();
                if (style === 'classic') {
                  return (
                    <QiZhengClassicWheel
                      rootValue={rootValue}
                      chart={qzChart}
                      params={displayFields}
                      display={display}
                    />
                  );
                }
                if (style === 'pick') {
                  return (
                    <QiZhengPickWheel
                      rootValue={rootValue}
                      chart={qzChart}
                      params={displayFields}
                      election={fields}
                      electionData={electionPan.data}
                      transitParams={transitParams}
                      birthGods={Object.keys(birthGods).length ? birthGods : undefined}
                      declination={pickDeclination}
                      declinationOutOfRange={magneticOffset?.outOfRange}
                      display={display}
                    />
                  );
                }
                if (style === 'qizhengkin' || style === 'vertical') {
                  return (
                    <QiZhengVerticalWheel
                      pan={rootValue}
                      chart={qzChart}
                      params={fields}
                    />
                  );
                }
                return (
                  <QiZhengMoiraWheel
                    rootValue={rootValue}
                    chart={qzChart}
                    params={displayFields}
                    transitParams={transitParams}
                    transitValue={contractTransit || displayTransit || undefined}
                    birthGods={birthGods}
                    transitGods={transitGods}
                    mansionSystem={mansionSystem}
                    display={display}
                    electionData={electionPan.data}
                    onAgeClick={(yr) => {
                      if (!Number.isInteger(yr) || yr < 1 || yr > 9999) return;
                      updateTransitTime({ ...transitDraft, date: `${String(yr).padStart(4, '0')}-07-01`, time: '12:00:00' }, true);
                    }}
                  />
                );
              })()}
            </div>
          </div>}
        </main>}
        details={<aside className={`qizheng-deck-pane ${!phone && mobileActiveView !== 'deck' ? 'mobile-hidden' : ''}`}
          role={medium ? 'tabpanel' : undefined} id={medium ? `${viewTabsId}-panel-deck` : undefined} aria-labelledby={medium ? `${viewTabsId}-tab-deck` : undefined}>
          {!fullWaiting && (!usingFull ? <QiZhengKinPanel
            result={rootValue} display={display} snapshotSourceSignature={snapshotSourceSignature}
          /> : <QiZhengMoiraPanel
            rootValue={rootValue}
            value={rootValue}
            params={displayFields}
            snapshotSourceSignature={snapshotSourceSignature}
            transitParams={transitParams}
            display={display}
            fields={displayFields}
            moiraChart={qzChart}
            transitValue={usingFull ? displayTransit : undefined}
            transitEnabled={usingFull ? transitActive : undefined}
            transitLoading={usingFull ? transitPending : undefined}
            transitIssue={usingFull ? transitError : undefined}
            birthYearStars={moiraStudy?.yearStars?.birth}
            transitYearStars={displayTransit ? moiraStudy?.yearStars?.transit : undefined}
            studyTab={studyTab}
            onStudyTabChange={setStudyTab}
            electionReading={style === 'pick' ? <>
              <QiZhengPickReading electionData={electionPan.data} loading={electionPan.loading} error={electionPan.error}
                transitParams={transitParams} transitChart={displayTransit} election={fields}
                declination={pickDeclination} />
              <QiZhengPickSearch transitParams={transitParams} latitude={fields.latitude} longitude={fields.longitude}
                onAdopt={moment => updateTransitTime({ ...moment, zone: transitAnchor.zone }, true)} />
            </> : undefined}
          />)}
          {usingFull && <section className="qizheng-study-actions" aria-label="七政速查研学">
            {MOIRA_QUICK_ACTIONS.map(item => <ShadcnButton key={item.key} type="button" variant="outline" size="sm"
              aria-haspopup="dialog" aria-expanded={activeQuickDialog === item.key}
              onClick={() => setActiveQuickDialog(item.key)}>{item.label}</ShadcnButton>)}
          </section>}
        </aside>}
      />

      {/* 7大快捷研学模态框 */}
      {activeQuickDialog && (
        <TechniqueGlassDialog
          label={`Moira ${MOIRA_QUICK_ACTIONS.find((action) => action.key === activeQuickDialog)?.label ?? ''}速查研学`}
          className="horosa-guolao-quick-modal-card"
          backdropClassName="horosa-guolao-modal-backdrop"
          onClose={() => setActiveQuickDialog(null)}
        >
            <div className="horosa-guolao-modal-header">
              <div className="horosa-guolao-modal-title">
                <span>{MOIRA_QUICK_ACTIONS.find((a) => a.key === activeQuickDialog)?.icon}</span>
                <span>Moira {MOIRA_QUICK_ACTIONS.find((a) => a.key === activeQuickDialog)?.label}速查研学</span>
              </div>
              <ShadcnButton unstyled type="button" className="horosa-guolao-modal-close" aria-label="关闭速查研学" onClick={() => setActiveQuickDialog(null)}>
                ✕
              </ShadcnButton>
            </div>
            <div className="horosa-guolao-modal-body">
              {renderQuickDialogContent(activeQuickDialog)}
            </div>
        </TechniqueGlassDialog>
      )}

      {/* 移动端底部设置抽屉 */}
      {!phone && (
        <TechniqueGlassDialog open={Boolean(showMobileDrawer)} label="七政设置" className="qizheng-drawer-content xy-workbench-side" backdropClassName="qizheng-drawer-backdrop" onClose={() => setShowMobileDrawer?.(false)}>
            <QiZhengSettingsSidebar
              fields={fields}
              display={display}
              onFieldsChange={handleFieldsChange}
              onDisplayChange={handleDisplayChange}
              onKinDisplayChange={handleDisplayChange}
              planetaryHourMethod={full.params.planetaryHourMethod}
              magneticOffset={magneticOffset}
              birthGods={birthGods}
              transitGods={transitGods}
              onCloseMobile={() => setShowMobileDrawer?.(false)}
              timePlace={birthTimePlace}
              transitTime={transitTime}
            />
        </TechniqueGlassDialog>
      )}
    </Tabs>
  );
};
