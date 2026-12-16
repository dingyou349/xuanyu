/** 跨技法共享儒略日整数序数计算（自动区分 1582-10-15 格里历/儒略历）。 */
export function julianDayIndex(year: number, month: number, day: number): number {
  const ay = year < 0 ? year + 1 : year;
  const a = Math.floor((14 - month) / 12);
  const y = ay + 4800 - a;
  const m = month + 12 * a - 3;
  const isGreg = year > 1582 || (year === 1582 && (month > 10 || (month === 10 && day >= 15)));
  if (isGreg) {
    return day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
  }
  return day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - 32083;
}
