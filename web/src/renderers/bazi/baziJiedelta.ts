/**
 * 八字「节气后第 N 天」显示口径（对齐星阙桌面端前端算法）。
 *
 * 事实（2026-10-19 实测，桌面端 v… 打包 UI + 内嵌核心）：
 *  - 桌面端八字页对 2026-10-19 04:05:48 / 119.3167E 显示「寒露后第12天」；
 *  - 本仓固定核心返回 `nongli.jiedelta = "寒露后第11天"`（非含头口径）；
 *  - 桌面端前端（原版 utils/baziLunarLocal）的口径为
 *    `出生时刻与交节时刻的整日差 + 1`（交节当天 = 第 1 天）→ 11 + 1 = 12。
 *
 * 因此此处按原版前端同式重算；仅在能确定计算口径时覆盖，否则回退核心字符串
 * （fail-open 到既有值，不伪造、不乱改非 +08:00 时区）。
 */
import { Solar } from "lunar-javascript";

/** 归一化时区串（"+08:00" / "UTC+08:00" / "+8" / 8）→ 小时偏移；无法解析返回 null。 */
function zoneOffsetHours(zone: unknown): number | null {
  if (zone === undefined || zone === null || zone === "") return 8; // 原版缺省按东八区
  if (typeof zone === "number" && Number.isFinite(zone)) return zone;
  const text = String(zone).trim();
  const match = text.match(/(?:UTC)?([+-])\s*(\d{1,2})(?::?(\d{2}))?/i);
  if (!match) return null;
  const sign = match[1] === "-" ? -1 : 1;
  const hours = Number(match[2]);
  const minutes = Number(match[3] || 0);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  return sign * (hours + minutes / 60);
}

/**
 * 计算「某节后第 N 天」（原版前端口径）。
 *
 * @param coreJiedelta 固定核心返回的 `nongli.jiedelta`（回退用）
 * @param date 出生公历日期 `YYYY-MM-DD`
 * @param time 出生时刻 `HH:MM[:SS]`
 * @param zone 时区，缺省 +08:00
 * @returns 原版口径字符串；无法重算时返回核心字符串
 */
export function resolveBaziJiedelta(
  coreJiedelta: string | undefined | null,
  date?: string | null,
  time?: string | null,
  zone?: unknown,
): string {
  const fallback = typeof coreJiedelta === "string" ? coreJiedelta : "";
  if (!date || !time) return fallback;
  const dateMatch = String(date).match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const timeMatch = String(time).match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!dateMatch || !timeMatch) return fallback;
  const offset = zoneOffsetHours(zone);
  // 原版历法（lunar-javascript）的节气时刻按东八区给出；非东八区需做时区换算，
  // 这里不做近似换算，直接回退核心值，避免给出错误的日数。
  if (offset === null || offset !== 8) return fallback;
  try {
    const solar = Solar.fromYmdHms(
      Number(dateMatch[1]),
      Number(dateMatch[2]),
      Number(dateMatch[3]),
      Number(timeMatch[1]),
      Number(timeMatch[2]),
      Number(timeMatch[3] || 0),
    );
    // The switch happens at the actual term time, not at midnight on its date.
    const prevJie = solar.getLunar().getPrevJieQi(false);
    if (!prevJie) return fallback;
    const days = solar.subtract(prevJie.getSolar()) + 1;
    if (!Number.isFinite(days)) return fallback;
    return `${prevJie.getName()}后第${Math.max(1, days)}天`;
  } catch {
    return fallback;
  }
}
