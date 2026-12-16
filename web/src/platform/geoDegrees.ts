export function parseGeoDegrees(value: unknown, limit: number): number | null {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (typeof value === "number") {
    return Math.abs(value) <= limit ? value : null;
  }
  const text = `${value}`.trim().toLowerCase();
  const compass = text.match(/^(\d+(?:\.\d+)?)([ewns])(?:(\d+(?:\.\d+)?))?$/);
  if (compass) {
    const deg = Number(compass[1]);
    const min = Number(compass[3] || 0);
    if (!Number.isFinite(deg) || !Number.isFinite(min)) {
      return null;
    }
    const sign = compass[2] === "w" || compass[2] === "s" ? -1 : 1;
    const result = sign * (deg + min / 60);
    return Math.abs(result) <= limit ? result : null;
  }
  const n = Number(text);
  return Number.isFinite(n) && Math.abs(n) <= limit ? n : null;
}
