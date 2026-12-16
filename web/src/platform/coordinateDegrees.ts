/** Decimal degrees or the reference's 116e24 / 39n54 notation. */
export function parseCoordinateDegrees(value: unknown, axis: "latitude" | "longitude"): number | undefined {
  if (typeof value !== "number" && typeof value !== "string") return undefined;
  const match = String(value).trim().match(/^([+-]?\d+(?:\.\d+)?)(?:\s*([nsew])\s*(\d+(?:\.\d+)?)?)?$/i);
  if (!match) return undefined;
  const degrees = Number(match[1]), direction = (match[2] || "").toLowerCase(), minutes = Number(match[3] || 0);
  if ((direction && !(axis === "latitude" ? "ns" : "ew").includes(direction)) || minutes >= 60) return undefined;
  const number = (Math.abs(degrees) + minutes / 60) * (degrees < 0 || direction === "s" || direction === "w" ? -1 : 1);
  return Number.isFinite(number) && Math.abs(number) <= (axis === "latitude" ? 90 : 180) ? number : undefined;
}

/** The calculation contract rounds decimal coordinates to the nearest minute. */
export function coordinateToNearestMinute(value: number, positive: string, negative: string): string {
  const minutes = Math.round(Math.abs(value) * 60);
  return `${Math.floor(minutes / 60)}${value < 0 ? negative : positive}${String(minutes % 60).padStart(2, "0")}`;
}
