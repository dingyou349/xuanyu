import React, { useEffect, useState } from 'react';
import { IsoDateTimeField } from '../../components/time/IsoDateTimeField';
import { FormField, FieldSelect } from '../../components/shared';
import { parseAstroCivilTime } from "../shared/civilTime";

type Settings = Record<string, unknown>;
type TransitMode = 'none' | 'same' | 'now' | 'custom';
type Criteria = 'general' | 'marriage' | 'travel' | 'business' | 'moving';

const transitModes: Array<{ value: TransitMode; label: string }> = [
  { value: 'none', label: '关闭' }, { value: 'same', label: '同刻' },
  { value: 'now', label: '此刻' }, { value: 'custom', label: '自定' },
];
const criteriaOptions: Array<{ value: Criteria; label: string }> = [
  { value: 'general', label: '通用' }, { value: 'marriage', label: '嫁娶' },
  { value: 'travel', label: '出行' }, { value: 'business', label: '开市' }, { value: 'moving', label: '搬迁' },
];
const visibilityOptions = [{ value: 'on', label: '显示' }, { value: 'off', label: '隐藏' }];

function localMinute(now: Date) {
  const pad = (number: number) => String(number).padStart(2, '0');
  return {
    date: `${String(now.getFullYear()).padStart(4, '0')}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    time: `${pad(now.getHours())}:${pad(now.getMinutes())}:00`,
  };
}

function integer(value: unknown, fallback: number, min: number, max: number): number {
  if (value === undefined || value === null || value === '') return fallback;
  const result = Number(value);
  if (!Number.isInteger(result) || result < min || result > max) throw new Error(`请输入 ${min}–${max} 的整数`);
  return result;
}

// Stored preferences may predate the strict workbench schema.  Mirror the
// reference panel's bounded defaults when restoring them, while keeping new
// edits strict and sending only integers accepted by the native contract.
function restoredInteger(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN;
  const number = Number.isFinite(parsed) && parsed !== 0 ? Math.trunc(parsed) : fallback;
  return Math.max(min, Math.min(max, number));
}

function moment(date: string, time: string) {
  const parsed = parseAstroCivilTime(`${date} ${time}`);
  // This is the strict calculate contract's four- or five-digit civil year.
  if (!/^-?\d{4,5}-\d{2}-\d{2}$/.test(parsed.date)) throw new Error('日期超出可排盘范围');
  return parsed;
}

function restoredMoment(date: string, time: string, fallback: { date: string; time: string }) {
  try { return moment(date, time); }
  catch { return fallback; }
}

/** Resolve the source panel defaults; saved legacy transitMode/transitDate remain readable. */
export function resolveQizhengKinSettings(values: Settings, birthDate: string, now = new Date()) {
  const current = localMinute(now);
  const mode = String(values.qizhengKinTransitMode ?? values.transitMode ?? 'none') as TransitMode;
  const criteria = String(values.qizhengKinElectionalCriteria ?? 'general') as Criteria;
  const transit = restoredMoment(String(values.qizhengKinTransitDate || values.transitDate || current.date),
    String(values.qizhengKinTransitTime || values.transitTime || current.time), current);
  const start = restoredMoment(String(values.qizhengKinElectionalStartDate || birthDate), '00:00:00', { date: birthDate, time: '00:00:00' });
  return {
    qizhengKinCurrentYear: restoredInteger(values.qizhengKinCurrentYear, now.getFullYear(), 1, 9999),
    qizhengKinTransitMode: transitModes.some(item => item.value === mode) ? mode : 'none',
    qizhengKinTransitDate: transit.date,
    qizhengKinTransitTime: transit.time,
    qizhengKinElectionalStartDate: start.date,
    qizhengKinElectionalCriteria: criteriaOptions.some(item => item.value === criteria) ? criteria : 'general',
    qizhengKinElectionalDays: restoredInteger(values.qizhengKinElectionalDays, 30, 1, 60),
    showZhangguo: values.showZhangguo !== false,
    showShensha: values.showShensha !== false,
    showMingGong: values.showMingGong !== false,
  };
}

/** Only calculation options accepted by the qizhengkin contract. */
export function qizhengKinContractOptions(values: Settings, birthDate: string, now = new Date()): Settings {
  const resolved = resolveQizhengKinSettings(values, birthDate, now);
  const options: Settings = {
    qizhengKinCurrentYear: resolved.qizhengKinCurrentYear,
    qizhengKinTransitMode: resolved.qizhengKinTransitMode,
    qizhengKinTransitDate: resolved.qizhengKinTransitDate,
    qizhengKinTransitTime: resolved.qizhengKinTransitTime,
    qizhengKinElectionalCriteria: resolved.qizhengKinElectionalCriteria,
    qizhengKinElectionalDays: resolved.qizhengKinElectionalDays,
  };
  // An unset start means "use the birth date" each time, not "freeze the
  // current birth date" into the saved options when the chart is recalculated.
  if (values.qizhengKinElectionalStartDate) {
    options.qizhengKinElectionalStartDate = resolved.qizhengKinElectionalStartDate;
  }
  return options;
}

export interface QiZhengKinSettingsProps {
  values: Settings;
  birthDate: string;
  zone?: string;
  now?: Date;
  onChange: (patch: Settings) => void;
}

export function QiZhengKinSettings({ values, birthDate, zone = '+08:00', now, onChange }: QiZhengKinSettingsProps) {
  // Freeze source-panel defaults for this mounted editor; choosing custom must
  // submit the date and time shown to the user rather than the natal moment.
  const [startedAt] = useState(() => now ?? new Date());
  const resolved = resolveQizhengKinSettings(values, birthDate, startedAt);
  const [year, setYear] = useState(String(resolved.qizhengKinCurrentYear));
  const [days, setDays] = useState(String(resolved.qizhengKinElectionalDays));
  const [yearError, setYearError] = useState('');
  const [daysError, setDaysError] = useState('');
  const [dateError, setDateError] = useState('');
  useEffect(() => { setYear(String(resolved.qizhengKinCurrentYear)); }, [resolved.qizhengKinCurrentYear]);
  useEffect(() => { setDays(String(resolved.qizhengKinElectionalDays)); }, [resolved.qizhengKinElectionalDays]);

  const commitInteger = (value: string, key: string, fallback: number, max: number, setValue: (value: string) => void, setError: (error: string) => void) => {
    try {
      const next = integer(value, fallback, 1, max);
      setValue(String(next));
      setError('');
      onChange({ [key]: next });
    } catch (error) { setError(error instanceof Error ? error.message : '输入无效'); }
  };
  const commitMoment = (date: string, time: string, transit: boolean) => {
    try {
      const next = moment(date, time);
      setDateError('');
      onChange(transit
        ? { qizhengKinTransitDate: next.date, qizhengKinTransitTime: next.time }
        : { qizhengKinElectionalStartDate: next.date });
    } catch (error) { setDateError(error instanceof Error ? error.message : '日期或时间无效'); }
  };

  return <div className="qizheng-method-fields qizheng-set-single-col xuanyu-guolao-kinastro-options">
    <FieldSelect label="流时" value={resolved.qizhengKinTransitMode} options={transitModes} onChange={mode => {
      if (mode === 'custom') {
        try {
          const next = moment(resolved.qizhengKinTransitDate, resolved.qizhengKinTransitTime);
          setDateError('');
          onChange({ qizhengKinTransitMode: mode, qizhengKinTransitDate: next.date, qizhengKinTransitTime: next.time });
        } catch (error) { setDateError(error instanceof Error ? error.message : '日期或时间无效'); }
      } else onChange({ qizhengKinTransitMode: mode });
    }} />
    <FormField label="推运年份" name="qizhengKinCurrentYear" type="number" min={1} max={9999} step={1}
      value={year} error={yearError} onChange={event => setYear(event.target.value)}
      onBlur={() => commitInteger(year, 'qizhengKinCurrentYear', startedAt.getFullYear(), 9999, setYear, setYearError)} />
    {resolved.qizhengKinTransitMode === 'custom' && <div className="xuanyu-guolao-select-field full-span-field">
      <span>流时日期时间</span>
      <IsoDateTimeField label="流时日期时间" date={resolved.qizhengKinTransitDate} time={resolved.qizhengKinTransitTime} zone={zone}
        onChange={next => commitMoment(next.date, next.time, true)} />
    </div>}
    <div className="xuanyu-guolao-select-field full-span-field">
      <span>择日起日</span>
      <IsoDateTimeField label="择日起日" date={resolved.qizhengKinElectionalStartDate} zone={zone} showTime={false}
        placeholder="空 = 出生日" onChange={next => commitMoment(next.date, '00:00:00', false)} />
    </div>
    {dateError && <div className="full-span-field" role="alert">{dateError}</div>}
    <FieldSelect label="择日用途" value={resolved.qizhengKinElectionalCriteria} options={criteriaOptions}
      onChange={criteria => onChange({ qizhengKinElectionalCriteria: criteria })} />
    <FormField label="择日天数" name="qizhengKinElectionalDays" type="number" min={1} max={60} step={1}
      value={days} error={daysError} onChange={event => setDays(event.target.value)}
      onBlur={() => commitInteger(days, 'qizhengKinElectionalDays', 30, 60, setDays, setDaysError)} />
    {([
      ['古籍断语', 'showZhangguo'], ['神煞', 'showShensha'], ['命宫解读', 'showMingGong'],
    ] as const).map(([label, key]) => <FieldSelect key={key} label={label} value={resolved[key] ? 'on' : 'off'}
      options={visibilityOptions} onChange={value => onChange({ [key]: value === 'on' })} />)}
  </div>;
}
