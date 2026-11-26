import React from 'react';
import { Table as SharedTable } from '@/components/ui/table';
import { MOIRA_PLANET_DEFS, hsysDisplayName } from './qizhengConstants';
import { findMoiraObject } from './qizhengAspects';
import { applyDeclination, mountainPosition, quickWheelAz } from './electionCore';
import type { QizhengElectionPanData } from './useQizhengElectionPan';

export interface QiZhengPickReadingProps {
  electionData: QizhengElectionPanData | null;
  transitParams?: { date?: string; time?: string } | null;
  transitChart?: any;
  election?: { eleLifeMode?: string; dynMode?: string; hsys?: string; ziZheng?: string; plate?: string };
  declination?: number;
  loading?: boolean;
  error?: string | null;
}

const BRANCHES = ['戌', '酉', '申', '未', '午', '巳', '辰', '卯', '寅', '丑', '子', '亥'];
const LIFE_NAMES: Record<string, string> = { sunrise: '日出立命', noon: '正午立命', sunset: '日落立命', custom: '自定立命' };

function finite(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
}

function branchDegree(value: number | null): string {
  if (value === null) return '未取数';
  const v = ((value % 360) + 360) % 360;
  const sign = Math.floor(v / 30);
  const inSign = v - sign * 30;
  return `${String(Math.floor(inSign)).padStart(2, '0')}${BRANCHES[sign]}${String(Math.floor((inSign % 1) * 60)).padStart(2, '0')}`;
}

function heightText(value: unknown): string {
  const height = finite(value);
  if (height === null) return '未取数';
  return `${height < 0 ? '−' : '+'}${Math.abs(height).toFixed(2)}°`;
}

/** 只消费择日盘的已计算结果，供工作台右栏复用。 */
export function QiZhengPickReading({
  electionData, transitParams, transitChart, election = {}, declination, loading, error,
}: QiZhengPickReadingProps) {
  if (loading) return <div className="horosa-guolao-moira-empty" role="status">择日盘计算中…</div>;
  if (error) return <div className="horosa-guolao-moira-empty" role="alert">择日盘取数失败：{error}</div>;
  if (!electionData || !Array.isArray(electionData.planets) || !electionData.planets.length) {
    return <div className="horosa-guolao-moira-empty">择日盘数据未取数。</div>;
  }

  const objects = transitChart?.chart?.objects ?? transitChart?.objects;
  const pool = Array.isArray(objects) ? objects : [];
  const life = finite(electionData.lifeDeg);
  const lifeName = LIFE_NAMES[election.eleLifeMode || 'sunrise'] || LIFE_NAMES.sunrise;
  const rise = electionData.rise || {};
  const risePair = (first: unknown, second: unknown) => `${first || '—'} / ${second || '—'}`;
  const cusps = electionData.housesBySystem?.[election.hsys || 'P'] || electionData.housesBySystem?.A;
  const usableCusps = Array.isArray(cusps) && cusps.length >= 12 && cusps.slice(0, 12).every(value => finite(value) !== null);
  const magnetic = election.ziZheng === 'magnetic';
  const magneticOffset = finite(declination);
  const moment = transitParams?.date ? `${transitParams.date} ${transitParams.time || ''}`.trim() : '未取数';

  return <section className="horosa-guolao-moira-section" aria-label="天星择日信息">
    <div className="horosa-guolao-moira-section-title">天星择日</div>
    <div className="horosa-guolao-moira-kv-grid">
      <div className="horosa-guolao-moira-kv"><span>择日时刻</span><strong>{moment}</strong></div>
      <div className="horosa-guolao-moira-kv"><span>真太阳时</span><strong>{electionData.trueSolarTime || '未取数'}</strong></div>
      <div className="horosa-guolao-moira-kv"><span>立命</span><strong>{lifeName} · {life === null ? '未取数' : `${life.toFixed(2)}°`}</strong></div>
      <div className="horosa-guolao-moira-kv"><span>日出 / 日落</span><strong>{risePair(rise.sunrise, rise.sunset)}</strong></div>
      <div className="horosa-guolao-moira-kv"><span>月出 / 月落</span><strong>{risePair(rise.moonrise, rise.moonset)}</strong></div>
      <div className="horosa-guolao-moira-kv"><span>动盘</span><strong>{election.dynMode === 'quick'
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
        const mountain = adjustedAzimuth === null ? '未取数' : mountainPosition(adjustedAzimuth, election.plate || 'di').text;
        return <tr key={planet.id}>
          <td>{planet.label || planet.id}</td><td>{branchDegree(lon)}</td><td>{mountain}</td>
          <td>{heightText(planet.altitudeTrue)}</td><td>{planet.retrograde === true ? '逆' : planet.retrograde === false ? '顺' : '未取数'}</td>
        </tr>;
      })}</tbody>
    </SharedTable>
  </section>;
}
