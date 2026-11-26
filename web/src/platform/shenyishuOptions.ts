export const SHENYISHU_SEASONS = ['春', '夏', '秋', '冬'] as const;
export type ShenyishuSeason = typeof SHENYISHU_SEASONS[number];

export function isShenyishuSeason(value: unknown): value is ShenyishuSeason {
  return SHENYISHU_SEASONS.some(season => season === value);
}

export function automaticShenyishuSeason(month = 0): ShenyishuSeason {
  if (month >= 3 && month <= 5) return '春';
  if (month >= 6 && month <= 8) return '夏';
  if (month >= 9 && month <= 11) return '秋';
  return '冬';
}

export function parseShenyishuHour(value: unknown): number | null {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
  const hour = Number(value);
  return Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : null;
}
