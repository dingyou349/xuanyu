import React, { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FieldSelect } from '@/components/shared/FieldSelect';
import { Table as SharedTable } from '@/components/ui/table';
import { MOIRA_PLANET_DEFS } from './qizhengConstants';
import { invokeQizhengElectionRpc } from './qizhengElectionRpc';
import { parseQizhengElectionCoordinate } from './useQizhengElectionPan';

export interface QiZhengPickSearchProps {
  transitParams?: { date?: string; time?: string; zone?: string } | null;
  latitude?: string | number | null;
  longitude?: string | number | null;
  onAdopt: (moment: { date: string; time: string }) => void;
}

type SearchRow = { date: string; time: string; azimuth?: number };
type SearchResult = { title: string; target?: number; rows: SearchRow[] };
type SearchKind = 'azimuth' | 'solar' | 'lunar';

/** 方位与日月食搜索使用与双轮相同的时地，结果由工作台采用。 */
export function QiZhengPickSearch({ transitParams, latitude, longitude, onAdopt }: QiZhengPickSearchProps) {
  const [body, setBody] = useState('日');
  const [target, setTarget] = useState('0');
  const [days, setDays] = useState('3');
  const [result, setResult] = useState<SearchResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const sequence = useRef(0);
  const date = transitParams?.date || '';
  const time = transitParams?.time || '00:00:00';
  const zone = transitParams?.zone || '8:00';
  const lat = parseQizhengElectionCoordinate(latitude, 'lat');
  const lon = parseQizhengElectionCoordinate(longitude, 'lon');

  useEffect(() => {
    sequence.current += 1;
    setBusy(false);
    setResult(null);
    setError('');
    return () => { sequence.current += 1; };
  }, [date, time, zone, lat, lon, body, target, days]);

  async function search(kind: SearchKind) {
    setResult(null);
    setError('');
    if (!date) { setError('请先设置择日时刻。'); return; }
    const az = target.trim() ? Number(target) : NaN;
    const dayCount = days.trim() ? Number(days) : NaN;
    if (kind === 'azimuth') {
      if (lat === null || lon === null) { setError('方位搜索需要有效的经纬度。'); return; }
      if (!Number.isFinite(az) || az < 0 || az > 359.9) { setError('目标方位需在 0–359.9° 之间。'); return; }
      if (!Number.isInteger(dayCount) || dayCount < 1 || dayCount > 30) { setError('未来天数需在 1–30 天之间。'); return; }
    }
    const seq = ++sequence.current;
    setBusy(true);
    try {
      const value = kind === 'azimuth'
        ? await invokeQizhengElectionRpc<unknown>('qizhengelection/azimuthsearch', {
          date, time, zone, gpsLat: lat, gpsLon: lon, body, targetAz: az, days: dayCount,
        })
        : await invokeQizhengElectionRpc<unknown>('qizhengelection/eclipses', { date, zone, kind, count: 8 });
      if (seq !== sequence.current) return;
      if (!Array.isArray(value) || value.some(row => !row || typeof row !== 'object'
        || typeof row.date !== 'string' || typeof row.time !== 'string'
        || (kind === 'azimuth' && (typeof row.azimuth !== 'number' || !Number.isFinite(row.azimuth))))) {
        throw new Error('搜索结果格式不完整。');
      }
      setResult({ title: kind === 'azimuth' ? `${body} · 目标 ${az.toFixed(1)}°（未来 ${dayCount} 天）`
        : kind === 'solar' ? '未来日食' : '未来月食',
        ...(kind === 'azimuth' ? { target: az } : {}), rows: value as SearchRow[] });
    } catch (reason) {
      if (seq === sequence.current) setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      if (seq === sequence.current) setBusy(false);
    }
  }

  return <section className="xuanyu-guolao-moira-section" aria-label="天星择日搜索">
    <div className="xuanyu-guolao-moira-section-title">方位与日月食搜索</div>
    <div className="qizheng-pick-search-fields">
      <div className="qizheng-pick-field">
        <FieldSelect
          label="星曜"
          ariaLabel="星曜"
          density="compact"
          value={body}
          onChange={next => setBody(next)}
          options={MOIRA_PLANET_DEFS.slice(0, 7).map(def => ({ value: def.label, label: def.label }))}
        />
      </div>
      <label className="qizheng-pick-field">
        <span>目标方位°</span>
        <Input aria-label="目标方位°" type="number" min={0} max={359.9} step={0.1} value={target}
          onChange={event => setTarget(event.target.value)} />
      </label>
      <label className="qizheng-pick-field">
        <span>未来天数</span>
        <Input aria-label="未来天数" type="number" min={1} max={30} step={1} value={days}
          onChange={event => setDays(event.target.value)} />
      </label>
    </div>
    <div className="qizheng-pick-search-actions">
      <Button type="button" size="sm" disabled={busy} onClick={() => { void search('azimuth'); }}>方位搜索</Button>
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => { void search('solar'); }}>日食</Button>
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => { void search('lunar'); }}>月食</Button>
    </div>
    {busy && <p className="qizheng-pick-search-status" role="status">搜索中…</p>}
    {error && <p className="qizheng-pick-search-error" role="alert">{error}</p>}
    {result && <>
      <div className="qizheng-pick-search-title">{result.title}</div>
      {result.rows.length ? <SharedTable density="compact" containerProps={{ className: 'qizheng-table-container' }}
        className="qizheng-data-table" aria-label="择日搜索结果">
        <thead><tr><th>日期</th><th>时刻</th><th>方位</th><th>操作</th></tr></thead>
        <tbody>{result.rows.map((row, index) => {
          const difference = row.azimuth === undefined || result.target === undefined ? null
            : Math.abs((((row.azimuth - result.target) % 360) + 540) % 360 - 180);
          return <tr key={`${row.date}-${row.time}-${index}`}>
            <td>{row.date}</td><td>{row.time}</td>
            <td>{row.azimuth === undefined ? '食' : <>{row.azimuth.toFixed(1)}°
              {difference !== null && difference > 0.1 ? `（偏差 ${difference.toFixed(1)}°）` : ''}</>}</td>
            <td><Button type="button" size="sm" variant="outline" onClick={() => onAdopt({ date: row.date, time: row.time })}>设为择时</Button></td>
          </tr>;
        })}</tbody>
      </SharedTable> : <p className="qizheng-pick-search-status">没有找到结果。</p>}
    </>}
  </section>;
}
