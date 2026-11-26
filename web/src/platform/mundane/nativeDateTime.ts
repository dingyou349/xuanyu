/**
 * [mobile] 世俗占星（mundane）适配层 —— 原版 `components/comp/DateTime` 的移动端最小忠实实现。
 *
 * 原版 DateTime 是全站日历内核（含儒略/格里高利切换、时辰步进、四柱联动等），移动端本仓不需要
 * 它：世俗盘链路里只有 `momentPipeline.chartAtMoment` / `momentToDateTime` 用到
 * `setZone / parse(str,'YYYY-MM-DD HH:mm:ss') / calcJdn / ad / zone / format(...)`。
 * 本实现**只**提供这些成员，语义与原版一致：
 *  - 解析失败返回 null（原版 `parsed || dt` 的取法保持不变）；
 *  - `ad` = 年份 > 0 ? 1 : -1（历史纪年，无零年）；
 *  - `calcJdn()` 按 1582-10-15 起的格里高利历切换计算儒略日（与后端 swisseph 口径同源）。
 * 不提供原版其余成员：调用方一旦越界即抛错，绝不静默近似。
 */

import { civilJuldayDisplay, civilYmdExists } from "../calendar/civilCalendar";

const pad = (n: number, w = 2) => String(Math.abs(n)).padStart(w, "0");

export interface ParsedMoment {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const MOMENT_RE = /^(-?\d{1,6})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/;

export class DateTime {
  year = 0;
  month = 1;
  day = 1;
  hour = 0;
  minute = 0;
  second = 0;
  zone = "+00:00";
  ad = 1;
  /** calcJdn() 之后为儒略日（JD，含时区折算）；此前 null。 */
  jd: number | null = null;

  constructor(source?: ParsedMoment | string) {
    if (typeof source === "string") {
      this.parse(source, "YYYY-MM-DD HH:mm:ss");
    } else if (source) {
      this.assign(source);
    } else {
      const now = new Date();
      this.assign({
        year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate(),
        hour: now.getHours(), minute: now.getMinutes(), second: now.getSeconds(),
      });
    }
  }

  private assign(m: ParsedMoment) {
    this.year = m.year; this.month = m.month; this.day = m.day;
    this.hour = m.hour; this.minute = m.minute; this.second = m.second;
    this.ad = this.year > 0 ? 1 : -1;
    this.jd = null;
  }

  setZone(zone: string): this {
    this.zone = zone || this.zone;
    return this;
  }

  parse(text: string, _fmt?: string): this | null {
    const m = MOMENT_RE.exec(String(text || "").trim());
    if (!m) return null;
    const parsed = {
      year: Number(m[1]), month: Number(m[2]), day: Number(m[3]),
      hour: Number(m[4] || 0), minute: Number(m[5] || 0), second: Number(m[6] || 0),
    };
    if (!civilYmdExists(parsed.year, parsed.month, parsed.day)
      || parsed.hour > 23 || parsed.minute > 59 || parsed.second > 59) return null;
    this.assign(parsed);
    return this;
  }

  /** 时区偏移（小时，东为正）。 '+08:00' → 8；缺省 0。 */
  zoneHours(): number {
    const m = /^([+-])(\d{1,2}):?(\d{2})?$/.exec(String(this.zone || ""));
    if (!m) return 0;
    const value = Number(m[2]) + Number(m[3] || 0) / 60;
    return m[1] === "-" ? -value : value;
  }

  calcJdn(): this {
    if (!civilYmdExists(this.year, this.month, this.day)) throw Error("Invalid civil calendar date");
    const jdn = civilJuldayDisplay(this.year, this.month, this.day, 12);
    this.jd = jdn + (this.hour + this.minute / 60 + this.second / 3600) / 24 - this.zoneHours() / 24 - 0.5;
    return this;
  }

  clone(): DateTime {
    const copy = new DateTime();
    copy.year = this.year; copy.month = this.month; copy.day = this.day;
    copy.hour = this.hour; copy.minute = this.minute; copy.second = this.second;
    copy.zone = this.zone; copy.ad = this.ad; copy.jd = this.jd;
    return copy;
  }

  format(fmt: string): string {
    const y = this.year < 0 ? `-${pad(this.year, 4)}` : pad(this.year, 4);
    return String(fmt || "")
      .replace(/YYYY/g, y)
      .replace(/MM/g, pad(this.month))
      .replace(/DD/g, pad(this.day))
      .replace(/HH/g, pad(this.hour))
      .replace(/mm/g, pad(this.minute))
      .replace(/ss/g, pad(this.second));
  }
}

export default DateTime;
