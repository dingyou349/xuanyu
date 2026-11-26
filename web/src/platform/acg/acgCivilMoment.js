// 移动端日期控件适配：the two v3.14 civilMoment label operations.
// These values are historical year labels passed verbatim to native calculation.
// They are not JS dates representing Julian-calendar instants.
import moment from './moment.js';

const invalid = () => moment(new Date(NaN));
export function labelMomentOfCivilDateStr(value) {
  const match = typeof value === 'string'
    ? /^(-?\d{1,6})[/-](\d{1,2})[/-](\d{1,2})(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/.exec(value.trim()) : null;
  if (!match) return invalid();
  const [year, month, day, hour, minute, second] = match.slice(1).map((v) => Number(v || 0));
  if (!year || month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) return invalid();
  const date = new Date(0);
  date.setFullYear(year, month - 1, day);
  date.setHours(hour, minute, second, 0);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return invalid();
  return moment(date);
}

export function addLabelMonths(value, months) {
  const count = Math.trunc(Number(months));
  if (!value || !value.isValid() || !Number.isFinite(count)) return value;
  const previous = value.toDate();
  const year = previous.getFullYear();
  const total = (year < 0 ? year + 1 : year) * 12 + previous.getMonth() + count;
  const astro = Math.floor(total / 12);
  const targetYear = astro <= 0 ? astro - 1 : astro;
  const targetMonth = total - astro * 12;
  const next = new Date(previous.getTime());
  next.setDate(1);
  next.setFullYear(targetYear, targetMonth, 1);
  const last = new Date(next.getTime());
  last.setMonth(targetMonth + 1, 0);
  next.setDate(Math.min(previous.getDate(), last.getDate()));
  return moment(next);
}
