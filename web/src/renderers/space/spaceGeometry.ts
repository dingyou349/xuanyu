/** Directions in the scene's ecliptic coordinate system: x = 0° longitude,
 * y = north ecliptic pole, z = -90° longitude. */
export type SpaceVector = [number, number, number];
export type SpaceGeometry = {
  equator: SpaceVector | null;
  horizon: SpaceVector | null;
  meridian: SpaceVector | null;
  primeVertical: SpaceVector | null;
  ascendant: SpaceVector | null;
};

const radians = (degrees: number) => degrees * Math.PI / 180;
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/**
 * Derive observer circles from the same geocentric natal chart as the scene.
 * MC is the ecliptic intersection of the meridian; its right ascension is the
 * local sidereal angle. When the natal zodiac is sidereal, the Sun's two real
 * longitudes convert the displayed MC and Asc back to the scene's tropical
 * ecliptic. No observer circles are invented when their inputs are missing.
 */
export function spaceGeometry(space: Record<string, unknown>, natal?: Record<string, any> | null): SpaceGeometry {
  const empty: SpaceGeometry = { equator: null, horizon: null, meridian: null, primeVertical: null, ascendant: null };
  if (!finite(space.eps)) return empty;
  const eps = radians(space.eps);
  const equator: SpaceVector = [0, Math.cos(eps), -Math.sin(eps)];
  const result = { ...empty, equator };
  if (space.center !== "geo" || !natal) return result;
  const chart = natal.chart;
  const latitude = chart?.geo?.lat;
  const objects = Array.isArray(chart?.objects) ? chart.objects : [];
  const mc = objects.find((object: any) => object?.id === "MC");
  const asc = objects.find((object: any) => object?.id === "Asc");
  const natalSun = objects.find((object: any) => object?.id === "Sun");
  const bodies = Array.isArray(space.bodies) ? space.bodies : [];
  const spaceSun = bodies.find((body: any) => body?.id === "Sun");
  if (!finite(latitude) || Math.abs(latitude) > 90 || !finite(mc?.lon) ||
      !finite(natalSun?.lon) || !finite(spaceSun?.lon)) return result;

  const offset = spaceSun.lon - natalSun.lon;
  const mcLon = radians(mc.lon + offset);
  const sidereal = Math.atan2(Math.sin(mcLon) * Math.cos(eps), Math.cos(mcLon));
  const phi = radians(latitude);
  const fromEquatorial = (x: number, y: number, z: number): SpaceVector => [
    x,
    -y * Math.sin(eps) + z * Math.cos(eps),
    -(y * Math.cos(eps) + z * Math.sin(eps)),
  ];
  const c = Math.cos(sidereal), s = Math.sin(sidereal);
  result.horizon = fromEquatorial(Math.cos(phi) * c, Math.cos(phi) * s, Math.sin(phi));
  result.meridian = fromEquatorial(-s, c, 0);
  result.primeVertical = fromEquatorial(-Math.sin(phi) * c, -Math.sin(phi) * s, Math.cos(phi));
  if (finite(asc?.lon)) {
    const longitude = radians(asc.lon + offset);
    result.ascendant = [Math.cos(longitude), 0, -Math.sin(longitude)];
  }
  return result;
}
