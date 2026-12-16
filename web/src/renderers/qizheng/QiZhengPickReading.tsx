import React from 'react';
import { Table as SharedTable } from '@/components/ui/table';
import { MOIRA_PLANET_DEFS, hsysDisplayName } from './qizhengConstants';
import { findMoiraObject } from './qizhengAspects';
import { applyDeclination, mountainPosition, quickWheelAz } from './electionCore';
import type { QizhengElectionPanData } from './useQizhengElectionPan';
import type { QiZhengSelectedTarget } from './qizhengPlainGuide';
import { asBodyList, asRecord } from './qizhengRecordHelpers';
import type { QizhengChartData, QizhengRecord, QizhengRootResult } from './qizhengTypes';

export interface QiZhengPickReadingProps {
  electionData: QizhengElectionPanData | null;
  transitParams?: { date?: string; time?: string } | null;
  transitChart?: QizhengRootResult | QizhengChartData | QizhengRecord | null;
  election?: { eleLifeMode?: string; dynMode?: string; hsys?: string; ziZheng?: string; plate?: string };
  declination?: number;
  loading?: boolean;
  error?: string | null;
  selectedTarget?: QiZhengSelectedTarget | null;
  onSelectTarget?: (target: QiZhengSelectedTarget) => void;
}

const BRANCHES = ['戌', '酉', '申', '未', '午', '巳', '辰', '卯', '寅', '丑', '子', '亥'];
const LIFE_NAMES: Record<string, string> = { sunrise: '日出立命', noon: '正午立命', sunset: '日落立命', custom: '自定立命' };

function finite(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
}

function branchDegree(value: number | null): string {
  if (value === null) return '暂无数据';
  const v = ((value % 360) + 360) % 360;
  const totalMin = Math.round(v * 60) % (360 * 60);
  const sign = Math.floor(totalMin / (30 * 60)) % 12;
  const rem = totalMin % (30 * 60);
  return `${String(Math.floor(rem / 60)).padStart(2, '0')}${BRANCHES[sign]}${String(rem % 60).padStart(2, '0')}`;
}

function heightText(value: unknown): string {
  const height = finite(value);
  if (height === null) return '暂无数据';
  return `${height < 0 ? '−' : '+'}${Math.abs(height).toFixed(2)}°`;
}

/** 只消费择日盘的已计算结果，供工作台右栏复用。 */
export function QiZhengPickReading({
  electionData, transitParams, transitChart, election = {}, declination, loading, error, selectedTarget, onSelectTarget,
}: QiZhengPickReadingProps) {
  if (loading) return <div className="xuanyu-guolao-moira-empty" role="status">择日盘计算中…</div>;
  if (error) return <div className="xuanyu-guolao-moira-empty" role="alert">择日盘计算暂未完成：{error}</div>;
  if (!electionData || !Array.isArray(electionData.planets) || !electionData.planets.length) {
    return <div className="xuanyu-guolao-moira-empty">择日盘暂无数据。</div>;
  }

  const tc = asRecord(transitChart);
  const objects = asRecord(tc?.chart)?.objects ?? tc?.objects;
  const pool = asBodyList(objects);
  const life = finite(electionData.lifeDeg);
  const lifeName = LIFE_NAMES[election.eleLifeMode || 'sunrise'] || LIFE_NAMES.sunrise;
  const rise = electionData.rise || {};
  const risePair = (first: unknown, second: unknown) => `${first || '—'} / ${second || '—'}`;
  const cusps = electionData.housesBySystem?.[election.hsys || 'P'] || electionData.housesBySystem?.A;
  const usableCusps = Array.isArray(cusps) && cusps.length >= 12 && cusps.slice(0, 12).every(value => finite(value) !== null);
  const magnetic = election.ziZheng === 'magnetic';
  const magneticOffset = finite(declination);
  const moment = transitParams?.date ? `${transitParams.date} ${transitParams.time || ''}`.trim() : '暂无数据';

  return <section className="xuanyu-guolao-moira-section" aria-label="天星择日信息">
    <div className="xuanyu-guolao-moira-section-title">天星择日</div>
    <div className="xuanyu-guolao-moira-kv-grid">
      <div className="xuanyu-guolao-moira-kv"><span>择日时刻</span><strong>{moment}</strong></div>
      <div className="xuanyu-guolao-moira-kv"><span>真太阳时</span><strong>{electionData.trueSolarTime || '暂无数据'}</strong></div>
      <div className="xuanyu-guolao-moira-kv"><span>立命</span><strong>{lifeName} · {life === null ? '暂无数据' : `${life.toFixed(2)}°`}</strong></div>
      <div className="xuanyu-guolao-moira-kv"><span>日出 / 日落</span><strong>{risePair(rise.sunrise, rise.sunset)}</strong></div>
      <div className="xuanyu-guolao-moira-kv"><span>月出 / 月落</span><strong>{risePair(rise.moonrise, rise.moonset)}</strong></div>
      <div className="xuanyu-guolao-moira-kv"><span>动盘</span><strong>{election.dynMode === 'quick'
        ? `黄道 · ${hsysDisplayName(election.hsys || 'P')}` : '地平'}</strong></div>
    </div>
    <SharedTable density="compact" containerProps={{ className: 'qizheng-table-container' }}
      className="qizheng-data-table" aria-label="择日双轮星曜">
      <thead><tr><th>星</th><th>黄道静盘</th><th>动盘</th><th>高度</th><th>态</th></tr></thead>
      <tbody>{electionData.planets.map(planet => {
        const def = MOIRA_PLANET_DEFS.find(item => item.id === planet.id || item.label === planet.label);
        const object = def ? findMoiraObject(pool, def) : null;
        const lon = finite(object?.lon) ?? finite(planet.lonTropical);
        const dynamicLongitude = finite(planet.lonTropical);
        const azimuth = election.dynMode === 'quick'
          ? (usableCusps && dynamicLongitude !== null ? quickWheelAz(dynamicLongitude, cusps) : null)
          : finite(planet.azimuth);
        const adjustedAzimuth = azimuth === null || (magnetic && magneticOffset === null)
          ? null : applyDeclination(azimuth, magnetic ? 'magnetic' : 'true', magneticOffset ?? 0);
        const mountain = adjustedAzimuth === null ? '暂无数据' : mountainPosition(adjustedAzimuth, election.plate || 'di').text;
        const isSelected =
          selectedTarget?.kind === 'planet' &&
          selectedTarget.isElectionDynamic &&
          (selectedTarget.id === planet.id || selectedTarget.label === (planet.label || def?.label));
        return <tr
          key={planet.id}
          className={onSelectTarget ? `qizheng-clickable-row${isSelected ? ' is-selected' : ''}` : undefined}
          onClick={onSelectTarget ? () => onSelectTarget({
            kind: 'planet',
            id: planet.id,
            label: planet.label || def?.label || planet.id,
            fullName: def?.fullName || planet.label || planet.id,
            isElectionDynamic: true,
            azimuth: adjustedAzimuth,
            altitude: finite(planet.altitudeTrue),
            mountainText: mountain === '暂无数据' ? null : mountain,
            degree: lon,
            coordinate: '黄经',
            motion: planet.retrograde === true ? '逆行' : planet.retrograde === false ? '顺行' : undefined,
          }) : undefined}
        >
          <td>{planet.label || planet.id}</td><td>{branchDegree(lon)}</td><td>{mountain}</td>
          <td>{heightText(planet.altitudeTrue)}</td><td>{planet.retrograde === true ? '逆' : planet.retrograde === false ? '顺' : '暂无数据'}</td>
        </tr>;
      })}</tbody>
    </SharedTable>
  </section>;
}
