// Deterministic procedural noise, turbulence, crater, and sunspot helpers
// shared by sky, Milky Way, planet, Moon, and ground texture generators.

export const TAU = Math.PI * 2;
export type MutableRGB = [number, number, number];
export type SurfaceShader = (u: number, v: number, x: number, y: number, out: MutableRGB) => void;

export interface NoiseLattice {
  gw: number;
  gh: number;
  data: Float32Array;
}

export interface Turbulence {
  base: NoiseLattice;
  low: NoiseLattice;
  mid: NoiseLattice;
  fine: NoiseLattice;
}

export function noise2(x: number, y: number, seed: number): number {
  const v = Math.sin(x * 12.9898 + y * 78.233 + seed * 37.719) * 43758.5453;
  return v - Math.floor(v);
}

export function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

export function smoothCurve(value: number): number {
  return value * value * (3 - 2 * value);
}

export function smoothstep(edge0: number, edge1: number, value: number): number {
  if (edge0 === edge1) {
    return value < edge0 ? 0 : 1;
  }
  const t = clamp01((value - edge0) / (edge1 - edge0));
  return smoothCurve(t);
}

export function mixNumber(a: number, b: number, t: number): number {
  return a + (b - a) * clamp01(t);
}

export function mixRGB(a: readonly number[], b: readonly number[], t: number, out: MutableRGB): void {
  const k = clamp01(t);
  out[0] = a[0] + (b[0] - a[0]) * k;
  out[1] = a[1] + (b[1] - a[1]) * k;
  out[2] = a[2] + (b[2] - a[2]) * k;
}

/** Deterministic integer hash in [0, 1). */
export function hashPixel(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function makeRng(seed: number): () => number {
  let state = seed >>> 0;
  return (): number => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** Shortest signed distance on the 0..1 longitude circle. */
export function wrapDelta(u: number, center: number): number {
  const d = u - center;
  return d - Math.round(d);
}

export function makeLattice(gw: number, gh: number, seed: number): NoiseLattice {
  const width = Math.max(2, Math.round(gw));
  const height = Math.max(2, Math.round(gh));
  const data = new Float32Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      data[y * width + x] = hashPixel(x, y, seed);
    }
  }
  return { gw: width, gh: height, data };
}

/** Bilinear value-noise lookup; wraps in both axes so longitude seams vanish. */
export function sampleLattice(lattice: NoiseLattice, u: number, v: number): number {
  const xf = u * lattice.gw;
  const yf = v * lattice.gh;
  const xi = Math.floor(xf);
  const yi = Math.floor(yf);
  const tx = smoothCurve(xf - xi);
  const ty = smoothCurve(yf - yi);
  const gw = lattice.gw;
  const gh = lattice.gh;
  let x0 = xi % gw;
  if (x0 < 0) x0 += gw;
  let y0 = yi % gh;
  if (y0 < 0) y0 += gh;
  const x1 = x0 + 1 === gw ? 0 : x0 + 1;
  const y1 = y0 + 1 === gh ? 0 : y0 + 1;
  const data = lattice.data;
  const row0 = y0 * gw;
  const row1 = y1 * gw;
  const a = data[row0 + x0];
  const b = data[row0 + x1];
  const c = data[row1 + x0];
  const d = data[row1 + x1];
  const top = a + (b - a) * tx;
  const bottom = c + (d - c) * tx;
  return top + (bottom - top) * ty;
}

export function makeTurbulence(seed: number): Turbulence {
  return {
    base: makeLattice(5, 3, seed + 1),
    low: makeLattice(11, 6, seed + 2),
    mid: makeLattice(23, 12, seed + 3),
    fine: makeLattice(47, 24, seed + 4),
  };
}

export function turbulenceAt(turb: Turbulence, u: number, v: number): number {
  return (
    sampleLattice(turb.base, u, v) * 0.42 +
    sampleLattice(turb.low, u, v) * 0.28 +
    sampleLattice(turb.mid, u, v) * 0.19 +
    sampleLattice(turb.fine, u, v) * 0.11
  );
}

export function blobMask(
  u: number,
  v: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  soft = 0.3,
  wobble = 0,
): number {
  const dx = wrapDelta(u, cx) / rx;
  const dy = (v - cy) / ry;
  const d = Math.sqrt(dx * dx + dy * dy) + wobble;
  return 1 - smoothstep(1 - soft, 1 + soft * 0.35, d);
}

export function orientedBlob(
  u: number,
  v: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  angle: number,
  soft = 0.3,
): number {
  const du = wrapDelta(u, cx);
  const dv = v - cy;
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const px = du * ca + dv * sa;
  const py = -du * sa + dv * ca;
  const d = Math.sqrt((px / rx) * (px / rx) + (py / ry) * (py / ry));
  return 1 - smoothstep(1 - soft, 1 + soft * 0.35, d);
}

export function stampCrater(
  map: Float32Array,
  width: number,
  height: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  strength: number,
): void {
  const x0 = Math.floor(cx - rx * 1.45);
  const x1 = Math.ceil(cx + rx * 1.45);
  const y0 = Math.max(0, Math.floor(cy - ry * 1.45));
  const y1 = Math.min(height - 1, Math.ceil(cy + ry * 1.45));
  const invRx = 1 / Math.max(0.5, rx);
  const invRy = 1 / Math.max(0.5, ry);
  for (let yi = y0; yi <= y1; yi += 1) {
    const dy = (yi - cy) * invRy;
    const dy2 = dy * dy;
    const row = yi * width;
    for (let xi = x0; xi <= x1; xi += 1) {
      const dx = (xi - cx) * invRx;
      const d2 = dx * dx + dy2;
      if (d2 > 2.1) continue;
      const d = Math.sqrt(d2);
      let value = 0;
      if (d < 0.85) {
        value = -0.24 * strength * (1 - d / 0.85);
      }
      const rim = Math.exp(-((d - 1.0) * (d - 1.0)) / 0.0048);
      value += 0.16 * strength * rim;
      if (d > 1.12) {
        value += 0.035 * strength * (1.4 - d);
      }
      let x = xi % width;
      if (x < 0) x += width;
      map[row + x] += value;
    }
  }
}

export function addCraterField(
  map: Float32Array,
  width: number,
  height: number,
  seed: number,
  count: number,
  minRadius: number,
  maxRadius: number,
  strength = 1,
): void {
  const rand = makeRng(seed);
  for (let i = 0; i < count; i += 1) {
    const cu = rand();
    const cv = 0.08 + rand() * 0.84;
    const radius = Math.max(1.1, (minRadius + Math.pow(rand(), 2.6) * (maxRadius - minRadius)) * width);
    const lat = (0.5 - cv) * Math.PI;
    const stretch = 1 / Math.max(0.3, Math.cos(lat));
    stampCrater(map, width, height, cu * width, cv * height, radius * stretch, radius, strength * (0.55 + rand() * 0.8));
  }
}

export function addSunspotField(map: Float32Array, width: number, height: number, seed: number, count: number): void {
  const rand = makeRng(seed);
  for (let i = 0; i < count; i += 1) {
    const cx = rand() * width;
    const cy = (0.16 + rand() * 0.68) * height;
    const rx = (0.012 + rand() * 0.03) * width;
    const ry = rx * (0.55 + rand() * 0.55);
    const strength = 0.62 + rand() * 0.38;
    const ex = rx * 2.2;
    const ey = ry * 2.2;
    const x0 = Math.floor(cx - ex);
    const x1 = Math.ceil(cx + ex);
    const y0 = Math.max(0, Math.floor(cy - ey));
    const y1 = Math.min(height - 1, Math.ceil(cy + ey));
    for (let yi = y0; yi <= y1; yi += 1) {
      const dy = (yi - cy) / ry;
      const row = yi * width;
      for (let xi = x0; xi <= x1; xi += 1) {
        const dx = (xi - cx) / rx;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > 2.2) continue;
        let value = 0;
        if (d < 1) {
          value -= strength * 0.86 * (1 - smoothstep(0.5, 1, d));
        }
        value -= strength * 0.26 * Math.exp(-((d - 1.28) * (d - 1.28)) / 0.075);
        value += strength * 0.11 * Math.exp(-((d - 1.95) * (d - 1.95)) / 0.12);
        let x = xi % width;
        if (x < 0) x += width;
        map[row + x] += value;
      }
    }
  }
}

export function blitPixels(ctx: CanvasRenderingContext2D, width: number, height: number, data: Uint8ClampedArray): void {
  ctx.clearRect(0, 0, width, height);
  const image = ctx.createImageData(width, height);
  image.data.set(data);
  ctx.putImageData(image, 0, 0);
}
