import { parseCivilInputDate } from '../calendar/civilCalendar';
import { SixtyJiaZi } from '../offline/offlineBazi';

export type DadingSettings = { year: string; age: string; dayun: string; xiaoyun: string; suijun: string };

export function dadingYearBounds(birthDate: string): { min: number; max: number } | null {
  const year = parseCivilInputDate(birthDate)?.year;
  return typeof year === 'number' && Number.isInteger(year) && year >= 1 && year <= 9999
    ? { min: year, max: year + 120 } : null;
}

export function dadingSettingsError(settings: DadingSettings, birthDate: string): string {
  const bounds = dadingYearBounds(birthDate);
  if (settings.year && !bounds) return '请先填写公元 1 至 9999 年的有效出生日期';
  if (settings.year && bounds && (!/^\d+$/.test(settings.year) || Number(settings.year) < bounds.min || Number(settings.year) > bounds.max)) {
    return `所推流年应为 ${bounds.min} 至 ${bounds.max} 的整数`;
  }
  if (settings.age && (!/^\d+$/.test(settings.age) || Number(settings.age) < 1 || Number(settings.age) > 120)) return '虚岁应为 1 至 120 的整数';
  for (const [label, value] of [['大运', settings.dayun], ['小运', settings.xiaoyun], ['岁君', settings.suijun]]) {
    if (value && !SixtyJiaZi.includes(value)) return `${label}须填写有效干支`;
  }
  return '';
}

export function shaoziSettingsError(fatherAge: string, motherAge: string, yuan: string): string {
  const ageValid = (value: string) => /^\d+$/.test(value) && Number(value) >= 12 && Number(value) <= 99;
  if (!ageValid(fatherAge) || !ageValid(motherAge)) return '父母年龄须为 12 至 99 的整数';
  if (!['shang', 'zhong', 'xia'].includes(yuan)) return '请选择有效的元运';
  return '';
}
