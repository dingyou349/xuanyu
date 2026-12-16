import { useState, useMemo, useEffect, useRef } from 'react';
import { sourceSignature } from '../ai/sourceIdentity';
import { primaryVisibleRows } from './primaryDirectionVisibility';
import { loadDirectionCalculation } from './directionCalculationCache';
import { buildPdQueryBase, writeStorage } from './directionPanelHelpers';
import { buildVerifiedAstroRadix } from '../renderers/astro/astroOriginalRadixParams';
import { readOriginalPdSettings } from './pdOriginalSettings';
import { writePdSession } from './pdSettingsSession';
import { supportsPdAspectSide, type PdAspectSide } from './pdAspectSide';
import { supportsPdPointOptions } from './pdPointOptions';
import { supportsPdTradConverse } from './pdTradConverse';
import { supportsPdAspectLatitude, normalizePdAspectLatitude } from './pdAspectLatitude';
import { hasMundaneGeometryChoice } from './pdProjectionChoices';
import { parsePdCustomTerms, readSavedPdCustomTerms, savePdCustomTerms } from './pdOriginalCustomTerms';
import { PD_SCHOOL_PRESETS, PD_OPTIONAL_COLUMNS, pdPresetOf } from './directionConstants';
import {
  type PdEventRow,
  type PdQueryParams,
  fetchPrimaryDirections,
  formatPdOrbRange,
} from './primaryDirectionEngine';
import { savePrimaryDirectSnapshotFor } from '../ai/original/astro/primaryDirectPersist';
import { invalidateTechniqueSnapshot } from '../ai/techniqueSnapshots';
import { originalPrimaryBirthMs, originalPrimaryRowAge } from './AstroPrimaryEventTimeline';
import { primaryColumnMatch } from './pdOriginalTable';
import { usePdTableLens } from './usePdTableLens';
import { usePdTablePoles } from './usePdTablePoles';
import {
  asOptionalRecord,
  asRecord,
  asString,
  errorMessage,
  extractRawChart,
  type DirectionChartLike,
  type DirectionParamsLike,
  type PdPresetSyncOverrides,
} from './directionTypes';

const PD_COLUMNS_KEY = 'horosa.pd.columns.v1';
const PD_ORB_KEY = 'horosa.pd.orb.v1';
const PD_PAGE_SIZE_KEY = 'horosa.pd.pageSize';
const PD_PAGE_SIZES = [20, 50, 100, 200];

function readNumStorage(key: string, fallback: number, accept: (n: number) => boolean): number {
  try {
    const v = Number(localStorage.getItem(key));
    if (Number.isFinite(v) && accept(v)) return v;
  } catch {}
  return fallback;
}

function readVisibleColumns(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(PD_COLUMNS_KEY) || 'null');
    if (Array.isArray(value)) {
      const allowed = PD_OPTIONAL_COLUMNS.map((c) => c.key);
      return value.filter((key): key is string => typeof key === 'string' && allowed.includes(key));
    }
  } catch {}
  return PD_OPTIONAL_COLUMNS.filter((c) => c.core).map((c) => c.key);
}

const readOrbYears = () => readNumStorage(PD_ORB_KEY, 0.25, (v) => v > 0 && v <= 10);
const readPageSize = () => readNumStorage(PD_PAGE_SIZE_KEY, 50, (v) => PD_PAGE_SIZES.includes(v));

export function usePrimaryDirectionState(chartParams?: DirectionParamsLike, chart?: DirectionChartLike) {
  const chartRec = asRecord(chart);
  const chartParamsRec = asRecord(chartParams);

  const [saved] = useState(() => readOriginalPdSettings(chart, chartParams));
  const [pdPreset, setPdPreset] = useState<string>(saved.pdPreset);
  const [pdProjection, setPdProjection] = useState<string>(saved.pdProjection);
  const [pdGeometry, setPdGeometry] = useState<'improved' | 'classic'>(saved.pdGeometry);
  const [pdFrame, setPdFrame] = useState<string>(saved.pdFrame);
  const [pdFramework, setPdFramework] = useState<string>(saved.pdFramework);
  const [pdTimeKey, setPdTimeKey] = useState<string>(saved.pdTimeKey);
  const [pdTimeKeyCustom, setPdTimeKeyCustom] = useState<number | null>(saved.pdTimeKeyCustom);
  const [pdType, setPdType] = useState<number>(saved.pdtype);
  const [pdDirect, setPdDirect] = useState<boolean>(saved.pdDirect);
  const [pdConverse, setPdConverse] = useState<boolean>(saved.pdConverse);
  const [pdAspectSide, setPdAspectSide] = useState<PdAspectSide>(saved.pdAspectSide);
  const [pdPointOptions, setPdPointOptions] = useState(saved.pdPointOptions);
  const [pdPromAspectLat, setPdPromAspectLat] = useState(saved.pdPromAspectLat);
  const [pdTradConverse, setPdTradConverse] = useState(saved.pdTradConverse);

  const pointOptionsSupported = supportsPdPointOptions(pdType, pdFramework, pdProjection, pdFrame);
  const tradConverseSupported = supportsPdTradConverse(pdType, pdFramework, pdProjection, pdFrame);
  const aspectSideSupported = supportsPdAspectSide(pdType, pdFramework, pdProjection, pdFrame);
  const aspectLatitudeSupported = supportsPdAspectLatitude(pdType, pdFramework, pdProjection);

  const [pdYears, setPdYears] = useState<number>(saved.pdYears);
  const [pdYearDays, setPdYearDays] = useState<0 | 1>(saved.pdYearDays);
  const [pdSolarArcRegressive, setPdSolarArcRegressive] = useState(saved.pdSolarArcRegressive);
  const [pdSignificators, setPdSignificators] = useState<string[]>(saved.pdSignificators);
  const [pdPromissorTypes, setPdPromissorTypes] = useState<string[]>(saved.pdPromissorTypes);
  const [pdAntiscia, setPdAntiscia] = useState<boolean>(saved.pdAntiscia);
  const [pdTerms, setPdTerms] = useState<boolean>(saved.pdTerms);
  const [pdParallel, setPdParallel] = useState<boolean>(saved.pdParallel);
  const [pdRaptParallel, setPdRaptParallel] = useState<boolean>(saved.pdRaptParallel);
  const activeRaptParallel = pdType === 1 && pdRaptParallel;

  useEffect(() => {
    if (pdGeometry === 'classic' && !hasMundaneGeometryChoice(pdProjection, { pdtype: pdType, pdFrame, pdParallel })) {
      setPdGeometry('improved');
    }
  }, [pdGeometry, pdProjection, pdType, pdFrame, pdParallel]);

  const [termsVariant, setTermsVariant] = useState<number>(saved.termsVariant);
  const [customTermsDraft, setCustomTermsDraft] = useState(() => readSavedPdCustomTerms(chart, chartParams));

  const [visibleCols, setVisibleColsState] = useState<string[]>(readVisibleColumns);
  const [orbYears, setOrbYearsState] = useState<number>(readOrbYears);
  const setVisibleCols = (value: string[]) => {
    setVisibleColsState(value);
    writeStorage(PD_COLUMNS_KEY, JSON.stringify(value));
  };
  const setOrbYears = (value: number) => {
    setOrbYearsState(value);
    writeStorage(PD_ORB_KEY, String(value));
  };

  const [loading, setLoading] = useState<boolean>(false);
  const requestSeqRef = useRef(0);
  useEffect(() => () => { requestSeqRef.current++; }, []);
  const [rows, setRows] = useState<PdEventRow[]>([]);
  const [appliedQuery, setAppliedQuery] = useState<PdQueryParams | null>(null);
  const [appliedSignature, setAppliedSignature] = useState<string | null>(null);

  const draftSignature = JSON.stringify({
    pdProjection, pdGeometry, pdFrame, pdFramework, pdTimeKey, pdTimeKeyCustom, pdType,
    pdDirect, pdConverse, pdAspectSide, pdPointOptions, pdPromAspectLat, pdTradConverse, pdYears, pdYearDays,
    pdSolarArcRegressive, pdSignificators, pdPromissorTypes, pdAntiscia, pdTerms, pdParallel,
    pdRaptParallel: activeRaptParallel, termsVariant,
    customTerms: termsVariant === 4 && (pdTerms || pdFramework === 'bounds' || pdType === 2 || pdType === 3)
      ? customTermsDraft : null,
  });
  const dirty = appliedSignature === null || draftSignature !== appliedSignature;
  const lens = usePdTableLens(appliedQuery);
  const poles = usePdTablePoles(appliedQuery, visibleCols.includes('pole'));
  const [, setIsOfflineEngine] = useState<boolean>(false);
  const [calcError, setCalcError] = useState<string | null>(null);

  const setDirty = (next: boolean) => {
    if (next) {
      requestSeqRef.current++;
      setLoading(false);
    }
  };

  const [aspectFilter, setAspectFilter] = useState<string>('all');
  const [searchKeyword, setSearchKeyword] = useState<string>('');
  const [promFilters, setPromFilters] = useState<string[]>([]);
  const [sigFilters, setSigFilters] = useState<string[]>([]);
  const [dateFilter, setDateFilter] = useState('');
  const clearColumnFilters = () => {
    setPromFilters([]);
    setSigFilters([]);
    setDateFilter('');
  };
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSizeState] = useState<number>(readPageSize);
  const setPageSize = (value: number) => {
    setPageSizeState(value);
    writeStorage(PD_PAGE_SIZE_KEY, String(value));
  };

  const handlePresetChange = (presetKey: string) => {
    setPdPreset(presetKey);
    const p = PD_SCHOOL_PRESETS[presetKey];
    if (p) {
      setPdProjection(p.pdProjection);
      setPdFrame(p.pdFrame);
      setPdFramework(p.pdFramework);
      setPdType(p.pdtype);
      setPdDirect(p.pdDirect === 1);
      setPdConverse(p.pdConverse === 1);
      setPdTimeKey(p.pdTimeKey);
      setPdParallel(p.pdParallel === 1);
      setPdPromAspectLat(normalizePdAspectLatitude(p.pdPromAspectLat));
      setDirty(true);
    }
  };

  const checkPresetSync = (overrides: PdPresetSyncOverrides = {}) => {
    const current = {
      pdProjection, pdFrame, pdtype: pdType, pdFramework,
      pdDirect: pdDirect ? 1 : 0, pdConverse: pdConverse ? 1 : 0,
      pdTimeKey, pdParallel: pdParallel ? 1 : 0, pdPromAspectLat,
      ...overrides,
    };
    setPdPreset(pdPresetOf(current));
    setDirty(true);
  };

  const loadPdData = async (bypass = false) => {
    const requestSeq = ++requestSeqRef.current;
    const requestSignature = draftSignature;
    setLoading(true);
    setCalcError(null);
    try {
      if (!extractRawChart(chart)) {
        throw Error('当前没有真实出生星盘；请先用本命资料完成占星排盘。');
      }
      const verified = buildVerifiedAstroRadix(chart, asOptionalRecord(chartParams));
      if (!verified.hasBirth) {
        const hasRealCoordinate = (x: unknown) => x !== undefined && x !== null && String(x).trim() !== '';
        if (!hasRealCoordinate(verified.params.lat) || !hasRealCoordinate(verified.params.lon)) {
          throw Error('主限计算缺少真实经纬度，不能使用默认地理坐标。');
        }
        throw Error(verified.reason || '出生星盘尚未经过原生计算；主限年表禁止默认占位数据。');
      }
      const qry: PdQueryParams = {
        ...buildPdQueryBase(verified.params, {
          pdMethod: saved.pdMethod, pdProjection, pdGeometry, pdFrame,
          pdAspectSide, pdTradConverse, pdPromAspectLat, pdPointOptions,
          pdFramework, pdTimeKey, pdYearDays, pdSolarArcRegressive,
          pdTimeKeyCustom, pdtype: pdType, pdDirect, pdConverse, pdAntiscia,
          pdTerms, pdParallel, pdRaptParallel: activeRaptParallel, pdYears, pdSignificators,
          pdPromissorTypes, termsVariant,
        }, pointOptionsSupported),
        pdTimeKeyCustom: pdTimeKey === 'User' && pdTimeKeyCustom != null ? pdTimeKeyCustom : undefined,
      };
      if ((pdTerms || pdFramework === 'bounds' || pdType === 2 || pdType === 3) && termsVariant === 4) {
        const custom = parsePdCustomTerms(customTermsDraft);
        qry.customTermsDay = custom.day;
        qry.customTermsNight = custom.night ?? null;
        savePdCustomTerms(custom);
      }
      if (!qry.date || !qry.time || !qry.zone || qry.lat === undefined || qry.lon === undefined) {
        throw Error('主限计算需要真实本命时间、时区及经纬度。');
      }
      const calcId = asString(chartRec.calculationId) || undefined;
      const res = await loadDirectionCalculation(
        calcId,
        'predictive:primary_direction',
        qry,
        () => fetchPrimaryDirections(qry),
        { bypass, cacheable: (value) => !value.error && Array.isArray(value.rows) },
      );
      if (requestSeq !== requestSeqRef.current) return;
      if (!res.error) {
        writePdSession(
          verified.params,
          { ...qry, pdAspectSide, pdTradConverse, pdPromAspectLat, ...pdPointOptions },
          res.rows.length,
        );
      }
      setRows(primaryVisibleRows(res.rows, qry));
      setAppliedQuery(qry);
      setIsOfflineEngine(res.isOffline);
      if (res.error) {
        setAppliedSignature(null);
        setCalcError(res.error);
      } else {
        setCalcError(null);
        setAppliedSignature(requestSignature);
        clearColumnFilters();
      }
      setPage(1);
    } catch (err: unknown) {
      if (requestSeq !== requestSeqRef.current) return;
      setAppliedSignature(null);
      setCalcError(errorMessage(err, '主限推运计算请求失败，服务暂不可用'));
      setRows([]);
      setAppliedQuery(null);
    } finally {
      if (requestSeq === requestSeqRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (dirty || loading || calcError || !rows.length || !appliedQuery) {
      invalidateTechniqueSnapshot('primarydirect', sourceSignature(chart));
      return;
    }
    savePrimaryDirectSnapshotFor({
      rows: rows as unknown as Array<Record<string, unknown>>,
      chart,
      params: { ...appliedQuery } as Record<string, unknown>,
      birthParams: { ...chartParamsRec },
    });
  }, [dirty, loading, calcError, rows, appliedQuery, chart, chartParams]);

  useEffect(() => {
    void loadPdData();
  }, [
    chartRec.calculationId, chartRec.params, chartParamsRec.date, chartParamsRec.time,
    chartParamsRec.zone, chartParamsRec.lat, chartParamsRec.latitude,
    chartParamsRec.lon, chartParamsRec.longitude, chartParamsRec.hsys,
    chartParamsRec.zodiacal, chartParamsRec.siderealAyanamsa, chartParamsRec.ad,
  ]);

  const displayRows = useMemo(
    () =>
      (loading || calcError ? [] : rows).map((row) => ({
        ...row,
        orbRange: formatPdOrbRange(row.date, orbYears),
        pole: (() => {
          const body = row.significatorId.split('_')[1];
          const value = poles?.[body];
          return typeof value === 'number' && Number.isFinite(value) ? `${value.toFixed(2)}°` : '—';
        })(),
      })),
    [rows, orbYears, poles, loading, calcError],
  );

  const filteredRows = useMemo(() => {
    return displayRows.filter((r) => {
      if (aspectFilter !== 'all') {
        if (aspectFilter === '0' && r.aspectGlyph !== '☌') return false;
        if (aspectFilter === '60' && r.aspectGlyph !== '✶') return false;
        if (aspectFilter === '90' && r.aspectGlyph !== '□') return false;
        if (aspectFilter === '120' && r.aspectGlyph !== '△') return false;
        if (aspectFilter === '180' && r.aspectGlyph !== '☍') return false;
        if (aspectFilter === 'dexter' && r.aspectHand !== 'dexter') return false;
        if (aspectFilter === 'sinister' && r.aspectHand !== 'sinister') return false;
        if (aspectFilter === 'antiscia' && r.aspectGlyph !== '映' && r.aspectGlyph !== '反') return false;
      }
      if (promFilters.length && !promFilters.some((value) => primaryColumnMatch(value, r.promittorId))) return false;
      if (sigFilters.length && !sigFilters.some((value) => primaryColumnMatch(value, r.significatorId))) return false;
      if (dateFilter && !r.date.toLowerCase().includes(dateFilter.toLowerCase())) return false;
      if (searchKeyword.trim()) {
        const kw = searchKeyword.trim().toLowerCase();
        const text = `${r.promittorText} ${r.significatorText} ${r.date} ${r.age}`.toLowerCase();
        if (!text.includes(kw)) return false;
      }
      return true;
    });
  }, [displayRows, aspectFilter, promFilters, sigFilters, dateFilter, searchKeyword]);

  const total = filteredRows.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pagedRows = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, currentPage, pageSize]);

  const birthMs = useMemo(() => originalPrimaryBirthMs(appliedQuery), [appliedQuery]);
  const currentAge = useMemo(() => {
    if (!Number.isFinite(birthMs) || !appliedQuery) return null;
    const age = (Date.now() - birthMs) / (365.2425 * 86400000);
    const limit = typeof appliedQuery.pdYears === 'number' && Number.isFinite(appliedQuery.pdYears) ? appliedQuery.pdYears : pdYears;
    return age >= 0 && age <= limit ? age : null;
  }, [birthMs, appliedQuery, pdYears]);

  const nearestCurrentSeq = useMemo(() => {
    if (currentAge === null || displayRows.length === 0) return null;
    let bestSeq: number | null = null;
    let minDist = Infinity;
    for (const r of displayRows) {
      const d = Math.abs(originalPrimaryRowAge(r, birthMs) - currentAge);
      if (d < minDist) {
        minDist = d;
        bestSeq = r.seq;
      }
    }
    return bestSeq;
  }, [currentAge, displayRows, birthMs]);

  const activeFilterCount =
    (aspectFilter !== 'all' ? 1 : 0) +
    (searchKeyword.trim() ? 1 : 0) +
    (promFilters.length > 0 ? 1 : 0) +
    (sigFilters.length > 0 ? 1 : 0) +
    (dateFilter ? 1 : 0);

  const resetAllFilters = () => {
    setAspectFilter('all');
    setSearchKeyword('');
    clearColumnFilters();
    setPage(1);
  };

  const handleJumpAge = (targetAge: number) => {
    const targetIdx = filteredRows.findIndex((r) => r.ageNum >= targetAge);
    if (targetIdx >= 0) setPage(Math.floor(targetIdx / pageSize) + 1);
  };

  const extCount =
    pdSignificators.length + pdPromissorTypes.length +
    (pdAntiscia ? 1 : 0) + (pdTerms ? 1 : 0) + (pdParallel ? 1 : 0) +
    (activeRaptParallel ? 1 : 0) + (pdAspectSide !== 0 ? 1 : 0) +
    (pdPromAspectLat !== 0 ? 1 : 0) + (!pdTradConverse ? 1 : 0) +
    Object.values(pdPointOptions).filter(Boolean).length +
    (pdYearDays !== 0 ? 1 : 0) + (pdSolarArcRegressive ? 1 : 0);

  return {
    pdPreset, pdProjection, setPdProjection, pdGeometry, setPdGeometry,
    pdFrame, setPdFrame, pdFramework, setPdFramework, pdTimeKey, setPdTimeKey,
    pdTimeKeyCustom, setPdTimeKeyCustom, pdType, setPdType, pdDirect, setPdDirect,
    pdConverse, setPdConverse, pdAspectSide, setPdAspectSide, pdPointOptions, setPdPointOptions,
    pdPromAspectLat, setPdPromAspectLat, pdTradConverse, setPdTradConverse,
    pointOptionsSupported, tradConverseSupported, aspectSideSupported, aspectLatitudeSupported,
    pdYears, setPdYears, pdYearDays, setPdYearDays, pdSolarArcRegressive, setPdSolarArcRegressive,
    pdSignificators, setPdSignificators, pdPromissorTypes, setPdPromissorTypes,
    pdAntiscia, setPdAntiscia, pdTerms, setPdTerms, pdParallel, setPdParallel,
    pdRaptParallel, setPdRaptParallel, termsVariant, setTermsVariant,
    customTermsDraft, setCustomTermsDraft, visibleCols, setVisibleCols, orbYears, setOrbYears,
    loading, appliedQuery, dirty, lens, calcError, setDirty,
    aspectFilter, setAspectFilter, searchKeyword, setSearchKeyword,
    promFilters, setPromFilters, sigFilters, setSigFilters, dateFilter, setDateFilter,
    page, setPage, pageSize, setPageSize, handlePresetChange, checkPresetSync, loadPdData,
    displayRows, pagedRows, total, totalPages, currentPage, currentAge, nearestCurrentSeq,
    activeFilterCount, resetAllFilters, handleJumpAge, extCount,
  };
}
