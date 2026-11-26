// 在不改动原版择日引擎的前提下，把历史纪年和民用历衔接到页面。
import { Solar } from 'lunar-javascript';
import { astroYear, formatCivilDate } from './civilCalendar.js';
import { buildYearAuspicious } from './yearAuspicious.js';
import { sanyuanLiexiuDay, sanyuanYearPoints } from './tongshu/sanyuanLiexiu.js';
import { PAISHAN_STAR } from './tongshu/wutu.js';

const ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const GONG = { 子: 1, 丑: 8, 寅: 8, 卯: 3, 辰: 4, 巳: 4, 午: 9, 未: 2, 申: 2, 酉: 7, 戌: 6, 亥: 6 };
const YANG = new Set(['甲', '己', '丁', '壬', '戊', '癸']);

/** lunar-javascript 的负年 toYmd 形如 00-1；其输入年份为天文年。 */
export function civilDateFromEngine(value) {
  const match = /^(0+-\d+|[+-]?\d+)-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!match) return String(value || '');
  const year = Number(match[1].replace(/^0+(?=-)/, ''));
  return formatCivilDate(year, Number(match[2]), Number(match[3]));
}

// 相邻格子和快照反复读取同一个月首。只记最近的朔，闰月以朔日区分。
let cachedWutuSeed;
function civilWutuSeed(shuo) {
  const key = shuo.getJulianDay();
  if (cachedWutuSeed?.key === key) return cachedWutuSeed.value;
  let mao = shuo.next(-1);
  for (let i = 0; i < 12; i++, mao = mao.next(-1)) {
    const maoGZ = mao.getLunar().getDayInGanZhi();
    if (maoGZ[1] !== '卯') continue;
    const shuoGZ = shuo.getLunar().getDayInGanZhi();
    const diff = Math.round(key - mao.getJulianDay());
    const dir = YANG.has(maoGZ[0]) ? 1 : -1;
    const jiefaZhi = ZHI[((dir * diff) % 12 + 12) % 12];
    const value = { shuoGZ, maoGZ, jiefaZhi, seedGong: GONG[jiefaZhi], order: YANG.has(shuoGZ[0]) ? 1 : -1 };
    cachedWutuSeed = { key, value };
    return value;
  }
  return null;
}

function civilWutuDayValues(lunar, { shuoGZ, maoGZ, jiefaZhi, seedGong, order }) {
  const dayInMonth = lunar.getDay();
  const gong = ((seedGong - 1 + order * (dayInMonth - 1)) % 9 + 9) % 9 + 1;
  const star = PAISHAN_STAR[gong];
  return { dayGZ: lunar.getDayInGanZhi(), dayInMonth, shuoGZ, maoGZ, jiefaZhi, seedGong, gong, star: star.name,
    jx: star.jx, isSun: star.name === '太阳', isMoon: star.name === '太阴' };
}

/** 输入为历史纪年；朔前卯日的间隔使用民用历对应的儒略日。 */
export function civilWutuDay({ year, month, day }) {
  const solar = Solar.fromYmd(astroYear(year), month, day);
  const lunar = solar.getLunar();
  const seed = civilWutuSeed(solar.next(-(lunar.getDay() - 1)));
  return seed ? { y: year, m: month, d: day, ...civilWutuDayValues(lunar, seed) } : null;
}

export function civilWutuMonth({ year, month, day }) {
  const selected = Solar.fromYmd(astroYear(year), month, day);
  const shuo = selected.next(-(selected.getLunar().getDay() - 1));
  const seed = civilWutuSeed(shuo);
  const rows = [];
  if (!seed) return { shuoGZ: shuo.getLunar().getDayInGanZhi(), rows, sunDays: [], moonDays: [] };
  for (let i = 0; i < 30; i++) {
    const current = shuo.next(i);
    const lunar = current.getLunar();
    if (i > 0 && lunar.getDay() === 1) break;
    const { dayInMonth, dayGZ, star, jx, isSun, isMoon } = civilWutuDayValues(lunar, seed);
    rows.push({ dayInMonth, dayGZ, star, jx, isSun, isMoon,
      ymd: formatCivilDate(current.getYear(), current.getMonth(), current.getDay()) });
  }
  return { shuoGZ: seed.shuoGZ, rows,
    sunDays: rows.filter((row) => row.isSun), moonDays: rows.filter((row) => row.isMoon) };
}

/** 原版引擎接收天文年；日期输出转换为项目统一的历史纪年。 */
export function civilSanyuanDay({ year, month, day }) {
  const result = sanyuanLiexiuDay({ y: astroYear(year), m: month, d: day });
  const stars = result.stars.map((star) => star.hitDate ? { ...star, hitDate: civilDateFromEngine(star.hitDate) } : star);
  return { ...result, y: year, stars, hitStars: stars.filter((star) => star.hit) };
}

export function civilSanyuanYearPoints(engineYear) {
  return sanyuanYearPoints(engineYear).map((point) => ({ ...point, ymd: civilDateFromEngine(point.ymd) }));
}

export function civilYearAuspicious(year, options = {}) {
  const result = buildYearAuspicious(astroYear(year), options);
  if (year > 0) return result;
  return Object.fromEntries(Object.entries(result).map(([key, bucket]) => [key, {
    ...bucket, list: bucket.list.map((row) => ({ ...row, ymd: civilDateFromEngine(row.ymd) })),
  }]));
}
