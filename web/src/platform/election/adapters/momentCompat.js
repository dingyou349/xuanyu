/* [mobile-election-adapter] 原版 returnCharts / workflow 的 moment 最小等价实现。
 *
 * 原版这两件只用到 moment 的少量成员：
 *   returnCharts: moment(str, fmt) / isValid / clone / add|subtract(n,'seconds') / isAfter / format / diff(days)
 *   workflow:     clone / addDate / setTime / 数字属性 month、date、hour、minute
 *
 * 本实现不引入第三方时间库，也不使用浏览器本地时区：所有字符串都按「同一只墙钟」
 * （UTC 纪元毫秒）解析与格式化。回归求根把得到的时刻串连同同一 fieldsLike.zone 交给
 * 排盘端点，因此解析/算术/格式化必须保持同一时区口径；用浏览器本地时区会在
 * 浏览器时区 ≠ 盘面时区时把回归时刻整体平移（原版 moment 的隐式本地时区即此风险）。
 * 这不是近似：秒级加减与格式化都是精确的墙钟算术。
 */

import { civilYmdExists, civilWallMs, civilPartsFromWallMs } from '../../calendar/civilCalendar';
const MOMENT_RE = /^(-?\d{1,6})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/;

const pad = (n, width = 2) => String(Math.abs(n)).padStart(width, "0");

function partsOf(text) {
  const m = MOMENT_RE.exec(String(text == null ? "" : text).trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const hour = Number(m[4] || 0);
  const minute = Number(m[5] || 0);
  const second = Number(m[6] || 0);
  if (!civilYmdExists(year, month, day)) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;
  return { year, month, day, hour, minute, second };
}

function epochMs(parts) {
  return civilWallMs(parts.year, parts.month, parts.day, parts.hour, parts.minute, parts.second);
}

const UNIT_MS = {
  millisecond: 1,
  milliseconds: 1,
  second: 1000,
  seconds: 1000,
  minute: 60000,
  minutes: 60000,
  hour: 3600000,
  hours: 3600000,
  day: 86400000,
  days: 86400000,
};

/**
 * moment 子集。add/subtract/addDate/setTime 与 moment 一样**原地修改**并返回自身
 * （vendored workflow.generateCandidates 依赖 `dt.addDate(d)` / `dt.setTime(...)` 的原地语义）。
 */
export class ElectionMoment {
  constructor(text, _fmt) {
    const parts = partsOf(text);
    this._valid = !!parts;
    this._ms = parts ? epochMs(parts) : NaN;
  }

  isValid() {
    return this._valid;
  }

  clone() {
    const copy = new ElectionMoment();
    copy._valid = this._valid;
    copy._ms = this._ms;
    return copy;
  }

  format(fmt) {
    if (!this._valid) return "Invalid date";
    const d = civilPartsFromWallMs(this._ms);
    const year = d.year;
    const yearText = year < 0 ? `-${pad(year, 4)}` : pad(year, 4);
    return String(fmt || "YYYY-MM-DD HH:mm:ss")
      .replace(/YYYY/g, yearText)
      .replace(/MM/g, pad(d.month))
      .replace(/DD/g, pad(d.day))
      .replace(/HH/g, pad(d.hour))
      .replace(/mm/g, pad(d.minute))
      .replace(/ss/g, pad(d.second));
  }

  add(amount, unit) {
    const scale = UNIT_MS[unit];
    if (!scale) throw new Error(`ElectionMoment 不支持的时间单位：${unit}`);
    return this._shift(Number(amount) * scale);
  }

  subtract(amount, unit) {
    return this.add(-Number(amount), unit);
  }

  addDate(days) {
    return this.add(days, "days");
  }

  /** 只改钟点，日期不变（workflow 的逐时候选；原地修改）。 */
  setTime(hour, minute, second) {
    if (!this._valid) return this;
    const d = civilPartsFromWallMs(this._ms);
    this._ms = civilWallMs(d.year, d.month, d.day, Number(hour) || 0, Number(minute) || 0, Number(second) || 0);
    return this;
  }

  isAfter(other) {
    return !!other && this._valid && other._valid && this._ms > other._ms;
  }

  diff(other, unit) {
    const scale = UNIT_MS[unit];
    if (!scale) throw new Error(`ElectionMoment 不支持的时间单位：${unit}`);
    if (!this._valid || !other || !other._valid) return NaN;
    const delta = this._ms - other._ms;
    // moment.diff 向零截断（-1.5 日 → -1 日），与 returnCharts 的 ±windowDays 过滤口径一致。
    return delta < 0 ? -Math.floor(-delta / scale) : Math.floor(delta / scale);
  }

  valueOf() {
    return this._ms;
  }

  _shift(deltaMs) {
    if (this._valid) this._ms += deltaMs;
    return this;
  }

  get year() { return this._valid ? civilPartsFromWallMs(this._ms).year : NaN; }
  get month() { return this._valid ? civilPartsFromWallMs(this._ms).month : NaN; }
  get date() { return this._valid ? civilPartsFromWallMs(this._ms).day : NaN; }
  get hour() { return this._valid ? civilPartsFromWallMs(this._ms).hour : NaN; }
  get minute() { return this._valid ? civilPartsFromWallMs(this._ms).minute : NaN; }
  get second() { return this._valid ? civilPartsFromWallMs(this._ms).second : NaN; }
}

export default function moment(text, fmt) {
  return new ElectionMoment(text, fmt);
}
