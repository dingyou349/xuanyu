/** Shared RealSunTimeOffset formula used by the reference natal/divination engines.
 * Keep the reference's y²/y⁴ terms. Guolao reporting-star tables are a separate algorithm.
 * Calendar conversion, longitude fallback and second rounding belong to each caller.
 */
export function referenceEquationOfTimeMinutes(jd: number): number {
  const t = (jd - 2451545.0) / 36525.0;
  const rad = Math.PI / 180;
  const l0 = (280.46646 + 36000.76983 * t + 0.0003032 * t * t) % 360;
  const m = 357.52911 + 35999.05029 * t - 0.0001537 * t * t;
  const e = 0.016708634 - 0.000042037 * t - 0.0000001267 * t * t;
  const epsilon = 23.43929111 - (46.815 * t + 0.00059 * t * t - 0.001813 * t * t * t) / 3600;
  const y = Math.tan((epsilon / 2) * rad);
  const y2 = y * y;
  const offset = y2 * Math.sin(2 * l0 * rad) - 2 * e * Math.sin(m * rad)
    + 4 * e * y2 * Math.sin(m * rad) * Math.cos(2 * l0 * rad)
    - 0.5 * y2 * y2 * Math.sin(4 * l0 * rad) - 1.25 * e * e * Math.sin(2 * m * rad);
  return (offset / rad) * 4;
}
