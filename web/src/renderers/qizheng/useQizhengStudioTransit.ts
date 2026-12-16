import { useCallback, useEffect, useMemo, useState } from 'react';
import { civilLastDayOfMonth } from '../../platform/calendar/civilCalendar';
import { calculateChartNative } from '../../platform/tauriBridge';
import { applyGuolaoNodeMode } from './qizhengFullChart';
import { asRecord } from './qizhengRecordHelpers';
import type { QizhengRecord } from './qizhengTypes';
import { currentTransitMoment } from './qizhengStudioModel';

export interface UseQizhengStudioTransitInput {
  zone: unknown;
  usingFull: boolean;
  fullStatus: string;
  fullParamKey: string;
  chartName?: string;
  chartParams: QizhengRecord | null;
  guolaoNodeMode: unknown;
}

export function useQizhengStudioTransit({
  zone,
  usingFull,
  fullStatus,
  fullParamKey,
  chartName,
  chartParams,
  guolaoNodeMode,
}: UseQizhengStudioTransitInput) {
  const [transitAnchor, setTransitAnchor] = useState(() => currentTransitMoment(zone));
  const [transitDraft, setTransitDraft] = useState(transitAnchor);
  const [transitInputIssue, setTransitInputIssue] = useState('');
  const [fullTransitYear, setFullTransitYear] = useState<number>(() => Number(transitAnchor.date.slice(0, 4)));
  const [fullTransitEnabled, setFullTransitEnabled] = useState(true);
  const transitYear = fullTransitYear;
  const [transitYearDraft, setTransitYearDraft] = useState(String(transitYear));
  useEffect(() => setTransitYearDraft(String(transitYear)), [transitYear]);

  const draftYear = Number(transitYearDraft);
  const validDraftYear =
    /^\d{1,4}$/.test(transitYearDraft) && Number.isInteger(draftYear) && draftYear >= 1 && draftYear <= 9999;

  const transitParams = useMemo(() => {
    const [month, day] = transitAnchor.date.slice(5).split('-').map(Number);
    const maxDay = civilLastDayOfMonth(transitYear, month);
    return {
      date: `${String(transitYear).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(Math.min(day, maxDay)).padStart(2, '0')}`,
      time: transitAnchor.time,
      zone: transitAnchor.zone,
    };
  }, [transitYear, transitAnchor]);

  const transitActive = usingFull && fullTransitEnabled;
  const transitKey = JSON.stringify([
    usingFull,
    fullParamKey,
    transitParams,
    chartName,
    chartParams?.date,
    chartParams?.time,
    chartParams?.zone,
    chartParams?.latitude,
    chartParams?.longitude,
    chartParams?.gender,
    chartParams?.hsys,
    chartParams?.zodiacal,
  ]);
  const [transitState, setTransitState] = useState<{
    key: string;
    value?: QizhengRecord;
    error?: string;
  } | null>(null);
  const localTransit = transitState?.key === transitKey ? (transitState.value ?? null) : null;
  const transitPending =
    usingFull &&
    transitActive &&
    fullStatus === 'ready' &&
    (!transitState || transitState.key !== transitKey || (!transitState.value && !transitState.error));
  const transitError = transitState?.key === transitKey ? (transitState.error ?? '') : '';

  useEffect(() => {
    if (!usingFull || !transitActive || fullStatus !== 'ready' || !chartParams?.date || !transitParams.date) {
      setTransitState(null);
      return;
    }
    let cancelled = false;
    setTransitState({ key: transitKey });
    void (async () => {
      try {
        const data = await calculateChartNative<QizhengRecord>({
          kind: 'astrology',
          name: chartName || '七政流年',
          fullAstrology: true,
          params: {
            ...(JSON.parse(fullParamKey) as QizhengRecord),
            date: transitParams.date,
            time: transitParams.time,
            zone: transitParams.zone,
            ad: 1,
            predictive: 1,
          },
        });
        if (cancelled) return;
        const dataRec = asRecord(data) || {};
        const transitRoot = asRecord(dataRec.result) || {};
        const transitChart = asRecord(transitRoot.chart) || asRecord(dataRec.chart) || {};
        const rawObjects = transitChart.objects ?? transitRoot.objects ?? dataRec.objects;
        const objects = Array.isArray(rawObjects) ? rawObjects : [];
        if (!objects.length) throw new Error('未返回流年星曜');
        setTransitState({
          key: transitKey,
          value: { ...transitRoot, chart: { ...transitChart, objects }, planets: objects },
        });
      } catch (error: unknown) {
        if (!cancelled) {
          setTransitState({
            key: transitKey,
            error: String(error instanceof Error ? error.message : error),
          });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [transitKey, usingFull, transitActive, fullStatus]);

  const displayTransit = useMemo<QizhengRecord | null>(
    () => (usingFull && transitActive ? applyGuolaoNodeMode(localTransit, guolaoNodeMode) : null),
    [usingFull, transitActive, localTransit, guolaoNodeMode],
  );

  const requestTransit = (year: number | null) => {
    setFullTransitEnabled(year !== null);
    if (year === null) return;
    const nextYear = Math.max(1, Math.min(9999, year));
    const [month, day] = transitDraft.date.slice(5).split('-').map(Number);
    const maxDay = civilLastDayOfMonth(nextYear, month);
    const next = {
      ...transitDraft,
      date: `${String(nextYear).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(Math.min(day, maxDay)).padStart(2, '0')}`,
    };
    setTransitDraft(next);
    setTransitAnchor(next);
    setFullTransitYear(nextYear);
  };

  const changeTransitYear = (delta: number) => requestTransit(transitYear + delta);

  const handleAlignToday = useCallback(() => {
    const nowMoment = currentTransitMoment(zone);
    const yr = Number(nowMoment.date.slice(0, 4));
    setTransitInputIssue('');
    setTransitDraft(nowMoment);
    setTransitAnchor(nowMoment);
    if (Number.isFinite(yr) && yr >= 1 && yr <= 9999) {
      setFullTransitYear(yr);
    }
    setFullTransitEnabled(true);
  }, [zone]);

  const updateTransitTime = (value: { date: string; time: string; zone: string }, commit: boolean) => {
    const match = /^(\d{4})-\d{2}-\d{2}$/.exec(value.date);
    const year = match ? Number(match[1]) : 0;
    if (year < 1 || year > 9999) {
      setTransitInputIssue('流年时间请选择公元 1 至 9999 年。');
      return;
    }
    setTransitInputIssue('');
    const next = { date: value.date, time: value.time, zone: value.zone };
    setTransitDraft(next);
    if (commit) {
      setTransitAnchor(next);
      setFullTransitYear(year);
      setFullTransitEnabled(true);
    }
  };

  return {
    transitAnchor,
    transitDraft,
    transitInputIssue,
    transitYear,
    transitYearDraft,
    setTransitYearDraft,
    draftYear,
    validDraftYear,
    transitParams,
    transitActive,
    localTransit,
    transitPending,
    transitError,
    displayTransit,
    requestTransit,
    changeTransitYear,
    handleAlignToday,
    updateTransitTime,
  };
}
