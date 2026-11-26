/** Points shown in the reference progression position tables. */
export const PROGRESSION_EVENT_POINTS = new Set([
  'Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Asc', 'MC',
]);

const ASPECT_NAMES: Record<number, string> = {0:'合', 60:'六合', 90:'刑', 120:'拱', 180:'冲'};

export function progressionAspectLabel(value: number): string {
  const angle = Number(value);
  if (!Number.isFinite(angle)) return '-';
  return ASPECT_NAMES[Math.round(angle)] || `${angle.toFixed(0)}°`;
}
