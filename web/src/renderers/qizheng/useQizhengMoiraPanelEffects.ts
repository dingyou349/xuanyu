import { useEffect, useMemo, useState } from 'react';
import { registerAiSnapshot } from '../../ai/snapshotRegistry';
import { saveTechniqueSnapshot } from '../../ai/techniqueSnapshots';
import { scheduleDeferredSideEffect } from '../../platform/deferredIdleWork';
import type { QizhengPatternResult } from '../../platform/qizheng/qizhengMoiraRules';
import { invokeUniversalBackendRpc } from '../../platform/tauriBridge';
import { buildGuolaoAiSnapshotText } from './qizhengAiSnapshot';
import { withMoiraAspectSnapshot, type moiraAspectRows } from './qizhengAspects';
import type { buildGuolaoMoiraInfoFacts } from './qizhengMoiraTables';
import { normalizeQizhengNatal } from './qizhengNatalNormalize';
import { asRecord } from './qizhengRecordHelpers';
import type { QizhengParams, QizhengRecord } from './qizhengTypes';
import {
  qizhengkinNatalSnapshot,
  type MoiraHuayaoInfo,
  type MoiraNatalPlanetItem,
} from './qizhengMoiraPanelHelpers';

export interface QizhengMoiraNatalParams {
  date: string;
  time: string;
  zone: string;
  latitude: number;
  longitude: number;
  gender: string;
}

export function useQizhengMoiraRpcNatal(
  params: QizhengParams | QizhengRecord | null | undefined,
  transitParams: QizhengParams | QizhengRecord | null | undefined,
  contractNatalView: QizhengRecord | null,
  rootedNatal: QizhengRecord | null,
  contractPan: QizhengRecord | null,
  fullSource: boolean,
) {
  const [nativeNatal, setNativeNatal] = useState<{ key: string; value: QizhengRecord } | null>(null);
  const [nativeError, setNativeError] = useState<string>('');
  const natalParams = useMemo<QizhengMoiraNatalParams | null>(() => {
    const src = asRecord(params) || {};
    const lat = Number(src.latitude ?? src.lat);
    const lon = Number(src.longitude ?? src.lon);
    if (!src.date || !src.time || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    return {
      date: String(src.date),
      time: String(src.time),
      zone: String(src.zone || '+08:00'),
      latitude: lat,
      longitude: lon,
      gender:
        typeof src.gender === 'number'
          ? src.gender === 0
            ? 'female'
            : 'male'
          : String(src.gender || ''),
    };
  }, [params]);
  const natalKey = natalParams ? JSON.stringify(natalParams) : '';
  const effectiveNatal =
    contractNatalView || rootedNatal || (nativeNatal?.key === natalKey ? nativeNatal.value : null);

  useEffect(() => {
    let cancelled = false;
    setNativeNatal(null);
    setNativeError('');
    if (contractNatalView || rootedNatal || !natalParams) return () => { cancelled = true; };
    invokeUniversalBackendRpc<unknown>('qizheng/natal', natalParams)
      .then((res) => {
        if (cancelled) return;
        const resRec = asRecord(res);
        const result = asRecord(resRec?.Result ?? res);
        if (!result || !Array.isArray(result.planets)) {
          setNativeError('七政本命盘星曜数据暂未生成');
          return;
        }
        setNativeNatal({ key: natalKey, value: normalizeQizhengNatal(result) });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setNativeNatal(null);
        setNativeError(String(error instanceof Error ? error.message : error));
      });
    return () => { cancelled = true; };
  }, [natalParams, natalKey, contractNatalView, rootedNatal]);

  const [transitNatal, setTransitNatal] = useState<QizhengRecord | null>(null);
  const [transitError, setTransitError] = useState('');
  const tpDate = asRecord(transitParams)?.date;
  const tpTime = asRecord(transitParams)?.time;
  const transitNatalParams = useMemo(() => {
    if (!natalParams || !tpDate) return null;
    return { ...natalParams, date: String(tpDate), time: String(tpTime || '12:00:00') };
  }, [natalParams, tpDate, tpTime]);

  useEffect(() => {
    let cancelled = false;
    setTransitNatal(null);
    setTransitError('');
    if (contractPan || fullSource || !transitNatalParams) return () => { cancelled = true; };
    invokeUniversalBackendRpc<unknown>('qizheng/natal', transitNatalParams)
      .then((res) => {
        if (cancelled) return;
        const resRec = asRecord(res);
        const result = asRecord(resRec?.Result ?? res);
        if (!result || !Array.isArray(result.planets)) {
          setTransitError('七政流时盘星曜数据暂未生成');
          return;
        }
        setTransitNatal(result);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setTransitNatal(null);
        setTransitError(String(error instanceof Error ? error.message : error));
      });
    return () => { cancelled = true; };
  }, [transitNatalParams, contractPan, fullSource]);

  return { natalParams, effectiveNatal, nativeError, transitNatal, transitError };
}

export function useQizhengMoiraPanelSnapshots(input: {
  contractPan: QizhengRecord | null;
  fullSource: boolean;
  effectiveNatal: QizhengRecord | null;
  snapshotSourceSignature?: string;
  facts: ReturnType<typeof buildGuolaoMoiraInfoFacts>;
  natalChart: QizhengRecord;
  params: QizhengParams | QizhengRecord | null | undefined;
  natalPlanets: MoiraNatalPlanetItem[];
  huayao: MoiraHuayaoInfo;
  shenshaNames: string[];
  patternResult: QizhengPatternResult;
  patternHits: QizhengPatternResult['hits'];
  coordinateNotice: string;
  aspectsList: ReturnType<typeof moiraAspectRows>;
}) {
  const {
    contractPan,
    fullSource,
    effectiveNatal,
    snapshotSourceSignature,
    facts,
    natalChart,
    params,
    natalPlanets,
    huayao,
    shenshaNames,
    patternResult,
    patternHits,
    coordinateNotice,
    aspectsList,
  } = input;

  const contractSnapshotText =
    contractPan && typeof contractPan.snapshot === 'string' ? contractPan.snapshot.trim() : '';
  const currentContractSnapshot = contractSnapshotText
    ? withMoiraAspectSnapshot(contractSnapshotText, aspectsList, coordinateNotice)
    : '';
  const natalSnapshotText = useMemo(
    () => (!contractPan && !fullSource && effectiveNatal ? qizhengkinNatalSnapshot(effectiveNatal) : ''),
    [contractPan, fullSource, effectiveNatal],
  );
  const currentNatalSnapshot = natalSnapshotText
    ? withMoiraAspectSnapshot(natalSnapshotText, aspectsList, coordinateNotice)
    : '';

  useEffect(() => {
    const text = currentContractSnapshot || currentNatalSnapshot;
    if (!text || !snapshotSourceSignature) return;
    return scheduleDeferredSideEffect(() => {
      try {
        saveTechniqueSnapshot(
          'qizhengkin',
          text,
          currentContractSnapshot
            ? {
                tab: 'qizhengkin-contract',
                endpoint: '/charts/calculate',
                source: 'qizhengkin.snapshot+moira-aspects',
                sourceSignature: snapshotSourceSignature,
              }
            : {
                tab: 'qizhengkin-natal',
                endpoint: 'qizheng/natal',
                source: 'ai/original/eastern/kinAstroSnapshot+moira-aspects',
                sourceSignature: snapshotSourceSignature,
              },
        );
      } catch {
        /* 快照失败不影响盘面 */
      }
    });
  }, [currentContractSnapshot, currentNatalSnapshot, snapshotSourceSignature]);

  useEffect(() => {
    const hasRealChart =
      natalPlanets.some((p) => p.lon !== null || !!p.mansion) ||
      shenshaNames.length > 0 ||
      facts.pillars.length > 0 ||
      !!facts.life;
    if (!hasRealChart) return;
    const buildText = () =>
      currentContractSnapshot ||
      buildGuolaoAiSnapshotText({
        facts,
        natalChart,
        params,
        fullSource,
        natalPlanets,
        huayao,
        shenshaNames,
        patternResult,
        patternHits,
        coordinateNotice,
        aspectsList,
      });
    const cancelDeferred = fullSource && snapshotSourceSignature
      ? scheduleDeferredSideEffect(() => {
          try {
            saveTechniqueSnapshot('guolao', buildText(), {
              tab: 'guolao-full',
              endpoint: 'astro.chart',
              source: 'full-astrology+moira-aspects',
              sourceSignature: snapshotSourceSignature,
            });
          } catch {
            /* 快照失败不影响盘面 */
          }
        })
      : () => {};
    const snapshotId = contractPan || (!fullSource && effectiveNatal) ? 'qizhengkin.chart' : 'qizheng.chart';
    const unregister = registerAiSnapshot(snapshotId, () => ({
      id: snapshotId,
      title: contractSnapshotText ? '七政四余（实算）' : '七政四余果老星宗（盘面实算）',
      text: buildText(),
      ...(snapshotSourceSignature ? { sourceSignature: snapshotSourceSignature } : {}),
    }));
    return () => {
      cancelDeferred();
      unregister();
    };
  }, [
    natalPlanets,
    shenshaNames,
    facts,
    aspectsList,
    huayao,
    natalChart,
    params,
    contractSnapshotText,
    currentContractSnapshot,
    coordinateNotice,
    patternResult,
    patternHits,
    fullSource,
    contractPan,
    effectiveNatal,
    snapshotSourceSignature,
  ]);
}
