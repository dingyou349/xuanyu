/** The reference endpoint calls this field lonspeed; older native responses used speed. */
export function progressionSpeed(position: {lonspeed?: number | null; speed?: number | null}): number | null {
  for (const value of [position.lonspeed, position.speed]) {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
  }
  return null;
}
