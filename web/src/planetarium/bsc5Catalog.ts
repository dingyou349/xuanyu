/**
 * 原版 BSC5 星表（astropy/resources/bsc5-horosa.json，8404 颗）加载器。
 *
 * 天文馆的恒星层必须来自这份原版真实星表；历史上用的 28 条"距星 + 固定 1.5 星等"
 * 只是示意数据，已停用。
 */
import { resolveAssetUrl } from "../utils/assetPath";

export interface Bsc5Star {
  /** HR 编号（原版目录主键），形如 HR2491 */
  id: string;
  hr: string;
  name: string;
  ra: number;
  decl: number;
  mag: number;
  bv: number | null;
  k: number | null;
  spectral: string;
}

/** "00h 05m 03.8s" → 度数（小时 ×15） */
export function parseBsc5RightAscension(text: unknown): number | null {
  if (typeof text !== "string") return null;
  const m = text.match(/(\d+(?:\.\d+)?)\s*h\s*(\d+(?:\.\d+)?)?\s*m?\s*(\d+(?:\.\d+)?)?/);
  if (!m) return null;
  const hours = Number(m[1]);
  const minutes = Number(m[2] || 0);
  const seconds = Number(m[3] || 0);
  if (!Number.isFinite(hours)) return null;
  return (hours + minutes / 60 + seconds / 3600) * 15;
}

/** "-00° 30′ 11″" → 有符号度数 */
export function parseBsc5Declination(text: unknown): number | null {
  if (typeof text !== "string") return null;
  const m = text.match(/([+\-−])?\s*(\d+(?:\.\d+)?)\s*°?\s*(\d+(?:\.\d+)?)?\s*[′']?\s*(\d+(?:\.\d+)?)?/);
  if (!m) return null;
  const sign = m[1] === "-" || m[1] === "−" ? -1 : 1;
  const deg = Number(m[2]);
  const minutes = Number(m[3] || 0);
  const seconds = Number(m[4] || 0);
  if (!Number.isFinite(deg)) return null;
  return sign * (deg + minutes / 60 + seconds / 3600);
}

export function parseBsc5Rows(rows: unknown): Bsc5Star[] {
  if (!Array.isArray(rows)) return [];
  const stars: Bsc5Star[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const rec = row as Record<string, unknown>;
    const ra = parseBsc5RightAscension(rec.RA);
    const decl = parseBsc5Declination(rec.Dec);
    const mag = Number(rec.Vmag);
    if (ra === null || decl === null || !Number.isFinite(mag)) continue;
    const hr = String(rec.HR || "").trim();
    stars.push({
      id: hr ? `HR${hr}` : `BSC5-${stars.length + 1}`,
      hr,
      name: hr ? `HR ${hr}` : "BSC5",
      ra,
      decl,
      mag,
      bv: Number.isFinite(Number(rec["B-V"])) ? Number(rec["B-V"]) : null,
      k: Number.isFinite(Number(rec.K)) ? Number(rec.K) : null,
      spectral: String(rec.SpectralCls || "").trim(),
    });
  }
  return stars;
}

let cache: Bsc5Star[] | null = null;

/** 加载并入缓存原版 BSC5 星表；失败时抛出，由调用方显式处理（不得静默降级为示意星表）。 */
export async function loadBsc5Catalog(fetcher: typeof fetch = fetch): Promise<Bsc5Star[]> {
  if (cache) return cache;
  const url = resolveAssetUrl("data/planetarium/bsc5-horosa.json");
  const response = await fetcher(url);
  if (!response.ok) throw new Error(`BSC5 星表加载失败：HTTP ${response.status}`);
  const stars = parseBsc5Rows(await response.json());
  if (stars.length < 1000) throw new Error(`BSC5 星表数据不完整：仅 ${stars.length} 条`);
  cache = stars;
  return stars;
}

/** 仅测试用：重置缓存 */
export function __resetBsc5Cache() {
  cache = null;
}
