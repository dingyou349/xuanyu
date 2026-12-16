import { civilJdnOfYmd, civilWallMs, civilYmdExists, formatCivilMomentWallMs, gregYmdOfJdn } from '../platform/calendar/civilCalendar';
import { asRecord, type DirectionChartLike } from './directionTypes';

/** Fixed-offset timeline arithmetic on the reference civil calendar's linear day axis. */
export class FixedOffsetDecennialMoment {
  constructor(private timestamp: number, private offsetMinutes: number, private local = false) {}

  isValid(): boolean {
    return Number.isFinite(this.timestamp) && Number.isFinite(this.offsetMinutes);
  }

  clone(): FixedOffsetDecennialMoment {
    return new FixedOffsetDecennialMoment(this.timestamp, this.offsetMinutes, this.local);
  }

  utcOffset(): number;
  utcOffset(offset: number): FixedOffsetDecennialMoment;
  utcOffset(offset?: number): number | FixedOffsetDecennialMoment {
    if (offset === undefined) {
      return this.local ? -new Date(this.timestamp).getTimezoneOffset() : this.offsetMinutes;
    }
    this.offsetMinutes = offset;
    this.local = false;
    return this;
  }

  add(amount: number, unit: string): FixedOffsetDecennialMoment {
    if (unit !== 'minutes') throw new Error('Decennial timeline supports minutes only');
    this.timestamp += amount * 60000;
    return this;
  }

  diff(other: FixedOffsetDecennialMoment, unit: string, _floating?: boolean): number {
    if (unit !== 'minutes') throw new Error('Decennial timeline supports minutes only');
    return (this.timestamp - other.timestamp) / 60000;
  }

  valueOf(): number {
    return this.timestamp;
  }

  format(template: string): string {
    if (!this.isValid()) return 'Invalid date';
    const offset = this.local ? -new Date(this.timestamp).getTimezoneOffset() : this.offsetMinutes;
    const value = formatCivilMomentWallMs(this.timestamp + offset * 60000);
    if (!value) return 'Invalid date';
    if (template === 'YYYY-MM-DD') return value.split(' ')[0];
    if (template === 'YYYY-MM-DD HH:mm') return value.slice(0, -3);
    if (template === 'HH:mm') return value.split(' ')[1].slice(0, 5);
    return value.split(' ')[0];
  }
}

type Factory = {
  (): FixedOffsetDecennialMoment;
  fromChart(chart: DirectionChartLike): FixedOffsetDecennialMoment;
};

const invalid = () => new FixedOffsetDecennialMoment(NaN, 0);
const DATE_TIME = /^([+-]?\d{1,6})(?:([-/])(\d{1,2})(?:([-/])(\d{1,2}))?)?(?:(?:T|\s+)(\d{1,2}):(\d{1,2})(?::(\d{1,2})(?:[.,](\d+))?)?)?\s*(Z|z|[+-]\d{2}(?::?\d{2})?)?$/;

function zoneOffset(zone: unknown): number | null {
  if (zone === undefined || zone === null || zone === '') return null;
  if (typeof zone === 'number') return Number.isFinite(zone) ? Math.round(zone * 60) : null;
  const text = String(zone).trim();
  const match = /^([+-]?)(\d{1,2})(?::?(\d{2}))?$/.exec(text);
  if (match) return (match[1] === '-' ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3] || 0));
  const value = Number(zone);
  return Number.isFinite(value) ? Math.round(value * 60) : null;
}

const createMoment = (() => new FixedOffsetDecennialMoment(Date.now(), 0)) as Factory;
createMoment.fromChart = (chart: DirectionChartLike) => {
  const params = asRecord(asRecord(chart).params);
  const birth = String(params.birth || '').trim() || `${String(params.date || '').trim()} ${String(params.time || '').trim()}`.trim();
  const match = DATE_TIME.exec(birth);
  if (!match) return invalid();
  const [, ys, separator, monthText, , dayText, hourText, minuteText, secondText, fraction, embeddedZone] = match;
  if (separator === undefined && !/^(?:\d{4}|[+-]\d{4,6})$/.test(ys)) return invalid();
  const year = Number(ys);
  const month = Number(monthText || 1);
  const day = Number(dayText || 1);
  const hour = Number(hourText || 0);
  const minute = Number(minuteText || 0);
  const second = Number(secondText || 0);
  if (
    !civilYmdExists(year, month, day) || hour > 24 || minute > 59 || second > 59 ||
    (hour === 24 && (minute !== 0 || second !== 0 || Number(fraction || 0) !== 0))
  ) {
    return invalid();
  }
  if (embeddedZone && embeddedZone.toLowerCase() !== 'z') {
    const z = /^([+-])(\d{2}):?(\d{2})?$/.exec(embeddedZone);
    if (!z || Number(z[2]) > 23 || Number(z[3] || 0) > 59) return invalid();
  }
  const zone = params.zone === undefined || params.zone === null || String(params.zone).trim() === '' ? '+08:00' : params.zone;
  let offset = zoneOffset(zone);
  if (offset === null) {
    const greg = gregYmdOfJdn(civilJdnOfYmd(year, month, day));
    const local = new Date(0);
    local.setFullYear(greg.astroYear, greg.month - 1, greg.day);
    local.setHours(hour, minute, second, 0);
    return new FixedOffsetDecennialMoment(local.getTime(), -local.getTimezoneOffset(), true);
  }
  if (offset !== 0 && Math.abs(offset) < 16) offset *= 60;
  return new FixedOffsetDecennialMoment(civilWallMs(year, month, day, hour, minute, second) - offset * 60000, offset);
};

export const decennialMoment = createMoment;
