import { clamp, degToRad } from './planetariumMath';

export function noise2(x: number, y: number, seed: number): number {
  const v = Math.sin(x * 12.9898 + y * 78.233 + seed * 37.719) * 43758.5453;
  return v - Math.floor(v);
}

export function drawEllipse(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string,
  alpha = 1
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function colorArrayCss(color: number[] | undefined, alpha = 1): string {
  const c = color || [0, 0, 0];
  return `rgba(${Math.round(clamp(c[0], 0, 1) * 255)}, ${Math.round(clamp(c[1], 0, 1) * 255)}, ${Math.round(clamp(c[2], 0, 1) * 255)}, ${alpha})`;
}

export function mixColorArray(a: number[], b: number[], t: number): number[] {
  const ratio = clamp(t, 0, 1);
  return [
    (a[0] || 0) * (1 - ratio) + (b[0] || 0) * ratio,
    (a[1] || 0) * (1 - ratio) + (b[1] || 0) * ratio,
    (a[2] || 0) * (1 - ratio) + (b[2] || 0) * ratio,
  ];
}

export function paintSkySurface(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  palette: any
): void {
  const p = palette || {};
  const zenith = p.zenith || [0.004, 0.007, 0.022];
  const mid = p.sky || [0.018, 0.04, 0.11];
  const horizon = p.horizon || p.clear || [0.04, 0.08, 0.18];
  ctx.clearRect(0, 0, width, height);

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, colorArrayCss(zenith, 1));
  grad.addColorStop(0.44, colorArrayCss(mid, 1));
  grad.addColorStop(0.72, colorArrayCss(horizon, 1));
  grad.addColorStop(1, colorArrayCss(mixColorArray(zenith, horizon, 0.34), 1));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  const horizonGlow = ctx.createRadialGradient(
    width * 0.5,
    height * 0.7,
    width * 0.06,
    width * 0.5,
    height * 0.7,
    width * 0.72
  );
  horizonGlow.addColorStop(0, colorArrayCss(p.glow || horizon, p.skyGlowAlpha || 0.18));
  horizonGlow.addColorStop(0.55, colorArrayCss(p.glow || horizon, (p.skyGlowAlpha || 0.18) * 0.38));
  horizonGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = horizonGlow;
  ctx.fillRect(0, 0, width, height);

  for (let i = 0; i < 1800; i += 1) {
    const x = noise2(i, 11, 71) * width;
    const y = noise2(i, 13, 72) * height;
    const alpha = (noise2(i, 17, 73) - 0.5) * 0.025;
    if (Math.abs(alpha) < 0.003) {
      continue;
    }
    ctx.fillStyle = alpha > 0 ? `rgba(255, 255, 255, ${alpha})` : `rgba(0, 0, 0, ${-alpha})`;
    ctx.fillRect(x, y, 1, 1);
  }

  const vignette = ctx.createRadialGradient(
    width * 0.5,
    height * 0.52,
    width * 0.18,
    width * 0.5,
    height * 0.52,
    width * 0.78
  );
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(1, 'rgba(0, 0, 0, 0.2)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
}

export function paintHorizonMistSurface(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  palette: any
): void {
  const p = palette || {};
  const glow = p.glow || p.horizon || [0.2, 0.28, 0.5];
  const clear = p.clear || [0.006, 0.01, 0.02];
  ctx.clearRect(0, 0, width, height);

  const vertical = ctx.createLinearGradient(0, 0, 0, height);
  vertical.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vertical.addColorStop(0.34, colorArrayCss(glow, (p.mistAlpha || 0.16) * 0.16));
  vertical.addColorStop(0.52, colorArrayCss(glow, p.mistAlpha || 0.16));
  vertical.addColorStop(0.72, colorArrayCss(mixColorArray(glow, clear, 0.55), (p.mistAlpha || 0.16) * 0.34));
  vertical.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = vertical;
  ctx.fillRect(0, 0, width, height);

  const centerGlow = ctx.createRadialGradient(
    width * 0.5,
    height * 0.56,
    width * 0.08,
    width * 0.5,
    height * 0.56,
    width * 0.58
  );
  centerGlow.addColorStop(0, colorArrayCss(glow, (p.mistAlpha || 0.16) * 0.55));
  centerGlow.addColorStop(0.55, colorArrayCss(glow, (p.mistAlpha || 0.16) * 0.2));
  centerGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = centerGlow;
  ctx.fillRect(0, 0, width, height);
}

/* --------------------------------------------------------------------------
 * Deterministic procedural body surfaces.
 *
 * Everything below is generated from integer hash noise, wrapped value-noise
 * turbulence and stamped crater fields.  No network access and no third-party
 * imagery is used.  The result is an artistic, physically-motivated
 * approximation - it deliberately does not claim to be real planetary
 * cartography, and it never touches ephemerides or body positions.
 * ------------------------------------------------------------------------ */

export type PlanetTextureQuality = 'high' | 'balanced' | 'low';

const TEXTURE_QUALITY_SCALE: Record<PlanetTextureQuality, number> = {
  high: 1,
  balanced: 0.5,
  low: 0.25,
};

let textureQualityOverride: PlanetTextureQuality | null = null;

/** Test/host hook: force a quality level (null restores auto detection). */
export function setPlanetTextureQuality(quality: PlanetTextureQuality | null): void {
  textureQualityOverride = quality;
}

/**
 * Default is high fidelity.  Only genuinely low-end devices drop a level so
 * the one-off texture bake stays within a mobile frame budget.
 */
export function planetTextureQuality(): PlanetTextureQuality {
  if (textureQualityOverride) {
    return textureQualityOverride;
  }
  if (typeof navigator === 'undefined') {
    return 'high';
  }
  const nav = navigator as Navigator & { deviceMemory?: number };
  const memory = Number(nav.deviceMemory) || 8;
  const cores = Number(nav.hardwareConcurrency) || 8;
  if (memory <= 2 || cores <= 3) {
    return 'balanced';
  }
  // Phones render the bodies only tens of pixels wide; 512px maps are
  // indistinguishable there and cut the one-off bake cost by 4x.
  if (typeof window !== 'undefined') {
    const dpr = Number(window.devicePixelRatio) || 1;
    const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    if (coarse && dpr >= 2.5) {
      return 'balanced';
    }
  }
  return 'high';
}

export function planetTextureSize(
  id: string,
  quality: PlanetTextureQuality = 'high'
): { width: number; height: number } {
  const scale = TEXTURE_QUALITY_SCALE[quality] || 1;
  const round = (value: number): number => Math.max(64, Math.round((value * scale) / 2) * 2);
  if (id === 'Moon') {
    return { width: round(1024), height: round(1024) };
  }
  return { width: round(1024), height: round(512) };
}

const TAU = Math.PI * 2;
type MutableRGB = [number, number, number];
type SurfaceShader = (u: number, v: number, x: number, y: number, out: MutableRGB) => void;

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function smoothCurve(value: number): number {
  return value * value * (3 - 2 * value);
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  if (edge0 === edge1) {
    return value < edge0 ? 0 : 1;
  }
  const t = clamp01((value - edge0) / (edge1 - edge0));
  return smoothCurve(t);
}

function mixNumber(a: number, b: number, t: number): number {
  return a + (b - a) * clamp01(t);
}

function mixRGB(a: number[], b: number[], t: number, out: MutableRGB): void {
  const k = clamp01(t);
  out[0] = a[0] + (b[0] - a[0]) * k;
  out[1] = a[1] + (b[1] - a[1]) * k;
  out[2] = a[2] + (b[2] - a[2]) * k;
}

/** Deterministic integer hash in [0, 1). */
function hashPixel(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function makeRng(seed: number): () => number {
  let state = seed >>> 0;
  return (): number => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** Shortest signed distance on the 0..1 longitude circle. */
function wrapDelta(u: number, center: number): number {
  const d = u - center;
  return d - Math.round(d);
}

interface NoiseLattice {
  gw: number;
  gh: number;
  data: Float32Array;
}

function makeLattice(gw: number, gh: number, seed: number): NoiseLattice {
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
function sampleLattice(lattice: NoiseLattice, u: number, v: number): number {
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

interface Turbulence {
  base: NoiseLattice;
  low: NoiseLattice;
  mid: NoiseLattice;
  fine: NoiseLattice;
}

function makeTurbulence(seed: number): Turbulence {
  return {
    base: makeLattice(5, 3, seed + 1),
    low: makeLattice(11, 6, seed + 2),
    mid: makeLattice(23, 12, seed + 3),
    fine: makeLattice(47, 24, seed + 4),
  };
}

function turbulenceAt(turb: Turbulence, u: number, v: number): number {
  return (
    sampleLattice(turb.base, u, v) * 0.42 +
    sampleLattice(turb.low, u, v) * 0.28 +
    sampleLattice(turb.mid, u, v) * 0.19 +
    sampleLattice(turb.fine, u, v) * 0.11
  );
}

function blobMask(
  u: number,
  v: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  soft = 0.3,
  wobble = 0
): number {
  const dx = wrapDelta(u, cx) / rx;
  const dy = (v - cy) / ry;
  const d = Math.sqrt(dx * dx + dy * dy) + wobble;
  return 1 - smoothstep(1 - soft, 1 + soft * 0.35, d);
}

function orientedBlob(
  u: number,
  v: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  angle: number,
  soft = 0.3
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

function stampCrater(
  map: Float32Array,
  width: number,
  height: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  strength: number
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
      // Narrow, dim rim: a bright halo around every crater reads as soap
      // bubbles at planet scale.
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

function addCraterField(
  map: Float32Array,
  width: number,
  height: number,
  seed: number,
  count: number,
  minRadius: number,
  maxRadius: number,
  strength = 1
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

function addSunspotField(map: Float32Array, width: number, height: number, seed: number, count: number): void {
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

const SUN_DEEP = [0.58, 0.13, 0.025];
const SUN_MID = [1.0, 0.5, 0.09];
const SUN_BRIGHT = [1.0, 0.79, 0.3];
const SUN_HOT = [1.0, 0.95, 0.72];

function buildSunShader(width: number, height: number, seed: number, turb: Turbulence): SurfaceShader {
  const spots = new Float32Array(width * height);
  addSunspotField(spots, width, height, seed + 17, 7);
  const fineA = makeLattice(72, 36, seed + 31);
  const fineB = makeLattice(144, 72, seed + 32);
  return (u, v, x, y, out): void => {
    const t = turbulenceAt(turb, u, v);
    const cells = sampleLattice(fineA, u, v) * 0.62 + sampleLattice(fineB, u, v) * 0.38;
    const grain = hashPixel(x, y, seed + 41);
    let lum = 0.62 + (t - 0.5) * 0.32 + (cells - 0.5) * 0.24 + (grain - 0.5) * 0.07;
    lum += spots[y * width + x];
    lum = clamp01(lum);
    if (lum < 0.5) {
      mixRGB(SUN_DEEP, SUN_MID, lum * 2, out);
    } else if (lum < 0.78) {
      mixRGB(SUN_MID, SUN_BRIGHT, (lum - 0.5) / 0.28, out);
    } else {
      mixRGB(SUN_BRIGHT, SUN_HOT, (lum - 0.78) / 0.22, out);
    }
  };
}

const MOON_MARIA_EQ: number[][] = [
  [0.28, 0.38, 0.085, 0.075],
  [0.36, 0.47, 0.075, 0.06],
  [0.22, 0.55, 0.07, 0.06],
  [0.45, 0.58, 0.09, 0.07],
  [0.55, 0.4, 0.055, 0.05],
  [0.16, 0.44, 0.06, 0.05],
];

function buildMoonShader(width: number, height: number, seed: number, turb: Turbulence): SurfaceShader {
  const craters = new Float32Array(width * height);
  addCraterField(craters, width, height, seed + 3, 170, 0.004, 0.04, 1.0);
  return (u, v, x, y, out): void => {
    const t = turbulenceAt(turb, u, v);
    const grain = hashPixel(x, y, seed + 9);
    let albedo = 0.8 + (t - 0.5) * 0.16 + (grain - 0.5) * 0.05 + craters[y * width + x] * 0.7;
    let maria = 0;
    for (let i = 0; i < MOON_MARIA_EQ.length; i += 1) {
      const m = MOON_MARIA_EQ[i];
      maria = Math.max(maria, blobMask(u, v, m[0], m[1], m[2], m[3], 0.35, (t - 0.5) * 0.55));
    }
    albedo = mixNumber(albedo, 0.46 + (t - 0.5) * 0.05, maria * 0.9);
    const ray = 1 - smoothstep(0, 0.09, Math.sqrt(Math.pow(wrapDelta(u, 0.62), 2) + Math.pow((v - 0.66) * 1.7, 2)));
    albedo += ray * 0.14;
    const c = clamp01(albedo);
    out[0] = c * 0.93;
    out[1] = c * 0.95;
    out[2] = c * 0.97;
  };
}

function buildMercuryShader(width: number, height: number, seed: number, turb: Turbulence): SurfaceShader {
  const craters = new Float32Array(width * height);
  addCraterField(craters, width, height, seed + 6, 185, 0.004, 0.042, 0.95);
  return (u, v, x, y, out): void => {
    const t = turbulenceAt(turb, u, v);
    const grain = hashPixel(x, y, seed + 14);
    const plains = blobMask(u, v, 0.56, 0.47, 0.3, 0.2, 0.5);
    let lum = 0.56 + (t - 0.5) * 0.26 + (grain - 0.5) * 0.07 + craters[y * width + x] * 0.9 + plains * 0.05;
    lum = clamp01(lum);
    out[0] = lum * 1.01;
    out[1] = lum * 0.98;
    out[2] = lum * 0.94;
  };
}

const VENUS_DARK = [0.48, 0.28, 0.11];
const VENUS_CREAM = [0.99, 0.93, 0.76];

function buildVenusShader(width: number, height: number, seed: number, turb: Turbulence): SurfaceShader {
  return (u, v, x, y, out): void => {
    const t = turbulenceAt(turb, u, v);
    const swirl = Math.sin(v * TAU * 8 + u * TAU * 2 + Math.sin(u * TAU * 3 + v * TAU * 5) * 1.6 + (t - 0.5) * 3.4);
    const fine = hashPixel(x, y, seed + 21);
    let lum = 0.6 + swirl * 0.19 + (t - 0.5) * 0.18 + (fine - 0.5) * 0.05;
    lum += 0.07 * (1 - smoothstep(0.18, 0.5, Math.abs(v - 0.5)));
    mixRGB(VENUS_DARK, VENUS_CREAM, clamp01(lum), out);
  };
}

const OCEAN_DEEP = [0.025, 0.1, 0.28];
const OCEAN_LIGHT = [0.11, 0.4, 0.7];
const LAND_GREEN = [0.18, 0.4, 0.19];
const LAND_DESERT = [0.62, 0.52, 0.31];
const EARTH_ICE = [0.9, 0.95, 1.0];
const EARTH_CLOUD = [0.96, 0.98, 1.0];

function buildEarthShader(width: number, height: number, seed: number, turb: Turbulence): SurfaceShader {
  const cloudsTurb = makeTurbulence(seed + 77);
  const cloudDetail = makeLattice(48, 24, seed + 88);
  const land: number[][] = [
    [0.13, 0.34, 0.085, 0.13],
    [0.2, 0.44, 0.07, 0.09],
    [0.33, 0.57, 0.11, 0.09],
    [0.53, 0.36, 0.13, 0.13],
    [0.62, 0.49, 0.1, 0.1],
    [0.75, 0.58, 0.11, 0.11],
    [0.87, 0.32, 0.075, 0.1],
    [0.45, 0.2, 0.075, 0.07],
    [0.92, 0.62, 0.06, 0.06],
  ];
  return (u, v, x, y, out): void => {
    const t = turbulenceAt(turb, u, v);
    // Keep the cloud domain strictly periodic in longitude; scaling u and
    // wrapping would leave a visible vertical seam at u=0/1.
    const cloudU = ((u + 0.03 * Math.sin(v * TAU * 3)) % 1 + 1) % 1;
    const t2 = turbulenceAt(cloudsTurb, cloudU, v);
    const grain = hashPixel(x, y, seed + 33);
    let mask = 0;
    const warpU = (u + (t - 0.5) * 0.05 + 1) % 1;
    const warpV = clamp01(v + (t2 - 0.5) * 0.04);
    for (let i = 0; i < land.length; i += 1) {
      const b = land[i];
      mask = Math.max(mask, blobMask(warpU, warpV, b[0], b[1], b[2], b[3], 0.38, (t2 - 0.5) * 0.5));
    }
    const coastField = mask + (t - 0.5) * 0.26 + (grain - 0.5) * 0.03;
    const isLand = smoothstep(0.44, 0.58, coastField);
    const shallow = smoothstep(0.3, 0.5, coastField) * (1 - isLand);
    const ocean = clamp01(0.34 + (t2 - 0.5) * 0.18);
    mixRGB(OCEAN_DEEP, OCEAN_LIGHT, ocean, out);
    mixRGB(out, [0.14, 0.48, 0.58], shallow * 0.65, out);
    const arid = smoothstep(0.18, 0.34, Math.abs(v - 0.5)) * (0.35 + 0.65 * t2);
    const landR0 = out[0];
    const landG0 = out[1];
    const landB0 = out[2];
    mixRGB(LAND_GREEN, LAND_DESERT, arid, out);
    const landBlend = isLand * 0.95;
    out[0] = landR0 + (out[0] - landR0) * landBlend;
    out[1] = landG0 + (out[1] - landG0) * landBlend;
    out[2] = landB0 + (out[2] - landB0) * landBlend;
    const northIce = 1 - smoothstep(0.03, 0.085, v + (t - 0.5) * 0.02);
    const southIce = smoothstep(0.915, 0.97, v - (t - 0.5) * 0.02);
    const ice = Math.max(northIce, southIce);
    mixRGB(out, EARTH_ICE, ice * 0.92, out);
    const cd = sampleLattice(cloudDetail, cloudU, v);
    const cloud = smoothstep(0.52, 0.8, t2 * 0.75 + cd * 0.4 + 0.07 * Math.sin(v * TAU * 3));
    mixRGB(out, EARTH_CLOUD, cloud * 0.38, out);
  };
}

const MARS_DARK = [0.32, 0.11, 0.07];
const MARS_LIGHT = [0.85, 0.48, 0.29];
const MARS_CAP = [0.94, 0.92, 0.9];

function buildMarsShader(width: number, height: number, seed: number, turb: Turbulence): SurfaceShader {
  const craters = new Float32Array(width * height);
  addCraterField(craters, width, height, seed + 8, 95, 0.004, 0.032, 0.8);
  const streaks: number[][] = [
    [0.28, 0.46, 0.11, 0.042, -0.5],
    [0.63, 0.41, 0.08, 0.032, 0.7],
    [0.46, 0.63, 0.09, 0.028, 0.2],
    [0.84, 0.55, 0.06, 0.03, -0.9],
  ];
  return (u, v, x, y, out): void => {
    const t = turbulenceAt(turb, u, v);
    const grain = hashPixel(x, y, seed + 18);
    let albedo = 0.55 + (t - 0.5) * 0.3 + (grain - 0.5) * 0.05 + craters[y * width + x] * 0.8;
    let dark = 0;
    for (let i = 0; i < streaks.length; i += 1) {
      const s = streaks[i];
      dark = Math.max(dark, orientedBlob(u, v, s[0], s[1], s[2], s[3], s[4], 0.35));
    }
    albedo -= dark * 0.26;
    mixRGB(MARS_DARK, MARS_LIGHT, clamp01(albedo), out);
    const edge = (t - 0.5) * 0.05 + 0.012 * Math.sin(u * TAU * 3);
    const northCap = 1 - smoothstep(0.05, 0.095, v + edge);
    const southCap = smoothstep(0.905, 0.95, v - edge);
    const cap = Math.max(northCap, southCap);
    if (cap > 0) {
      mixRGB(out, MARS_CAP, cap * 0.9, out);
    }
  };
}

const JUP_DARK = [0.5, 0.29, 0.17];
const JUP_LIGHT = [0.96, 0.84, 0.65];
const JUP_POLE = [0.56, 0.57, 0.6];

function buildJupiterShader(width: number, height: number, seed: number, turb: Turbulence): SurfaceShader {
  const ovals: number[][] = [
    [0.26, 0.35, 0.026, 0.018],
    [0.43, 0.7, 0.03, 0.02],
    [0.83, 0.38, 0.024, 0.016],
  ];
  return (u, v, x, y, out): void => {
    const t = turbulenceAt(turb, u, v);
    const grain = hashPixel(x, y, seed + 27);
    const warp = (t - 0.5) * 0.07 + 0.01 * Math.sin(u * TAU * 4 + v * TAU * 14);
    const vv = v + warp;
    const bandA = Math.sin(vv * Math.PI * 13 + 0.9 * Math.sin(vv * Math.PI * 5) + 1.1);
    const bandB = Math.sin(vv * Math.PI * 29 + 2.3);
    const band = 0.5 + 0.5 * (bandA * 0.72 + bandB * 0.28);
    let lum = band * 0.7 + (t - 0.5) * 0.26 + (grain - 0.5) * 0.05 + 0.04;
    mixRGB(JUP_DARK, JUP_LIGHT, clamp01(lum), out);
    const polar = smoothstep(0.74, 1.0, Math.abs(v - 0.5) * 2);
    mixRGB(out, JUP_POLE, polar * 0.45, out);
    for (let i = 0; i < ovals.length; i += 1) {
      const o = ovals[i];
      const dx = wrapDelta(u, o[0]) / o[2];
      const dy = (v - o[1]) / o[3];
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < 1.4) {
        mixRGB(out, [0.98, 0.94, 0.84], (1 - smoothstep(0.3, 1.2, d)) * 0.7, out);
      }
    }
    // Great Red Spot: an oval vortex with a lighter inner core.
    const du = wrapDelta(u, 0.68) / 0.062;
    const dv = (v - 0.58) / 0.072;
    const gd = Math.sqrt(du * du + dv * dv);
    if (gd < 1.35) {
      const core = 1 - smoothstep(0.22, 1.16, gd);
      mixRGB(out, [0.72, 0.23, 0.12], core * 0.92, out);
      const inner = 1 - smoothstep(0, 0.52, gd);
      mixRGB(out, [0.93, 0.49, 0.29], inner * 0.55, out);
      const angle = Math.atan2(dv, du);
      const swirl = 0.045 * Math.sin(angle * 3 + gd * 8) * (1 - smoothstep(0.3, 1.3, gd));
      out[0] += swirl;
      out[1] += swirl * 0.7;
      out[2] += swirl * 0.4;
    }
  };
}

const SAT_DARK = [0.62, 0.5, 0.31];
const SAT_LIGHT = [0.95, 0.88, 0.69];
const SAT_POLE = [0.55, 0.62, 0.66];

function buildSaturnShader(width: number, height: number, seed: number, turb: Turbulence): SurfaceShader {
  return (u, v, x, y, out): void => {
    const t = turbulenceAt(turb, u, v);
    const grain = hashPixel(x, y, seed + 37);
    const warp = (t - 0.5) * 0.03 + 0.008 * Math.sin(u * TAU * 5 + v * TAU * 9);
    const vv = v + warp;
    const band = 0.5 + 0.5 * Math.sin(vv * Math.PI * 15 + 0.7 * Math.sin(vv * Math.PI * 6) + 0.6);
    let lum = band * 0.52 + (t - 0.5) * 0.17 + (grain - 0.5) * 0.035 + 0.24;
    mixRGB(SAT_DARK, SAT_LIGHT, clamp01(lum), out);
    const polar = smoothstep(0.78, 1.0, Math.abs(v - 0.5) * 2);
    mixRGB(out, SAT_POLE, polar * 0.32, out);
  };
}

const URA_DARK = [0.42, 0.76, 0.82];
const URA_LIGHT = [0.64, 0.93, 0.95];
const URA_HOOD = [0.75, 0.96, 0.97];

function buildUranusShader(width: number, height: number, seed: number, turb: Turbulence): SurfaceShader {
  return (u, v, x, y, out): void => {
    const t = turbulenceAt(turb, u, v);
    const grain = hashPixel(x, y, seed + 47);
    const band = 0.5 + 0.5 * Math.sin(v * Math.PI * 11 + 0.8 * Math.sin(v * Math.PI * 4) + (t - 0.5) * 1.5);
    const lum = 0.42 + band * 0.26 + (grain - 0.5) * 0.03 + (t - 0.5) * 0.08;
    mixRGB(URA_DARK, URA_LIGHT, clamp01(lum), out);
    const hood = 1 - smoothstep(0.06, 0.3, v);
    mixRGB(out, URA_HOOD, hood * 0.4, out);
    // Faint dark storm oval (Uranus has only subtle discrete features).
    const du = wrapDelta(u, 0.4) / 0.075;
    const dv = (v - 0.55) / 0.035;
    const d = Math.sqrt(du * du + dv * dv);
    if (d < 1.3) {
      mixRGB(out, [0.32, 0.62, 0.7], (1 - smoothstep(0.3, 1.2, d)) * 0.38, out);
    }
  };
}

const NEP_DARK = [0.11, 0.24, 0.62];
const NEP_LIGHT = [0.35, 0.56, 0.94];
const NEP_STORM = [0.06, 0.13, 0.38];

function buildNeptuneShader(width: number, height: number, seed: number, turb: Turbulence): SurfaceShader {
  return (u, v, x, y, out): void => {
    const t = turbulenceAt(turb, u, v);
    const grain = hashPixel(x, y, seed + 57);
    const warp = (t - 0.5) * 0.04;
    const band = 0.5 + 0.5 * Math.sin((v + warp) * Math.PI * 11 + 0.8 * Math.sin(v * Math.PI * 4));
    const lum = 0.36 + band * 0.24 + (grain - 0.5) * 0.04 + (t - 0.5) * 0.1;
    mixRGB(NEP_DARK, NEP_LIGHT, clamp01(lum), out);
    // Great Dark Spot.
    const du = wrapDelta(u, 0.62) / 0.062;
    const dv = (v - 0.62) / 0.044;
    const d = Math.sqrt(du * du + dv * dv);
    if (d < 1.3) {
      mixRGB(out, NEP_STORM, (1 - smoothstep(0.25, 1.2, d)) * 0.8, out);
    }
    // Bright companion cloud.
    const cu = wrapDelta(u, 0.69) / 0.03;
    const cv = (v - 0.545) / 0.018;
    const cd = Math.sqrt(cu * cu + cv * cv);
    if (cd < 1.3) {
      mixRGB(out, [0.88, 0.94, 1.0], (1 - smoothstep(0.2, 1.2, cd)) * 0.75, out);
    }
    const streak = smoothstep(0.62, 0.8, t + 0.12 * Math.sin(u * TAU * 6 + v * TAU * 10));
    mixRGB(out, [0.82, 0.9, 1.0], streak * 0.18, out);
  };
}

const PLUTO_BASE = [0.62, 0.52, 0.42];
const PLUTO_DARK = [0.28, 0.2, 0.15];
const PLUTO_HEART = [0.95, 0.9, 0.8];

function buildPlutoShader(width: number, height: number, seed: number, turb: Turbulence): SurfaceShader {
  const craters = new Float32Array(width * height);
  addCraterField(craters, width, height, seed + 12, 70, 0.004, 0.04, 0.75);
  return (u, v, x, y, out): void => {
    const t = turbulenceAt(turb, u, v);
    const grain = hashPixel(x, y, seed + 24);
    let lum = 0.55 + (t - 0.5) * 0.22 + (grain - 0.5) * 0.05 + craters[y * width + x] * 0.6;
    mixRGB([0.42, 0.34, 0.28], [0.78, 0.68, 0.56], clamp01(lum), out);
    const cthulhu = orientedBlob(u, v, 0.18, 0.62, 0.17, 0.055, -0.35, 0.35);
    mixRGB(out, PLUTO_DARK, cthulhu * 0.82, out);
    // Tombaugh Regio: a two-lobed bright "heart".
    const dx = wrapDelta(u, 0.55) / 0.15;
    const dy = (0.53 - v) / 0.13;
    const heartValue = Math.pow(dx * dx + dy * dy - 1, 3) - dx * dx * Math.pow(Math.max(0.0001, dy), 3);
    const heart = 1 - smoothstep(-0.12, 0.12, heartValue);
    if (heart > 0) {
      mixRGB(out, PLUTO_HEART, heart * 0.88, out);
    }
  };
}

function buildFallbackShader(seed: number, turb: Turbulence): SurfaceShader {
  return (u, v, x, y, out): void => {
    const t = turbulenceAt(turb, u, v);
    const grain = hashPixel(x, y, seed + 99);
    const lum = clamp01(0.5 + (t - 0.5) * 0.4 + (grain - 0.5) * 0.08);
    out[0] = lum * 0.86;
    out[1] = lum * 0.9;
    out[2] = lum * 0.96;
  };
}

const BODY_TEXTURE_SEEDS: Record<string, number> = {
  Sun: 101,
  Moon: 211,
  Mercury: 307,
  Venus: 401,
  Earth: 503,
  Mars: 601,
  Jupiter: 701,
  Saturn: 809,
  Uranus: 907,
  Neptune: 1009,
  Pluto: 1103,
};

function buildSurfaceShader(id: string, width: number, height: number): SurfaceShader {
  const seed = BODY_TEXTURE_SEEDS[id] || 1237;
  const turb = makeTurbulence(seed);
  switch (id) {
    case 'Sun':
      return buildSunShader(width, height, seed, turb);
    case 'Moon':
      return buildMoonShader(width, height, seed, turb);
    case 'Mercury':
      return buildMercuryShader(width, height, seed, turb);
    case 'Venus':
      return buildVenusShader(width, height, seed, turb);
    case 'Earth':
      return buildEarthShader(width, height, seed, turb);
    case 'Mars':
      return buildMarsShader(width, height, seed, turb);
    case 'Jupiter':
      return buildJupiterShader(width, height, seed, turb);
    case 'Saturn':
      return buildSaturnShader(width, height, seed, turb);
    case 'Uranus':
      return buildUranusShader(width, height, seed, turb);
    case 'Neptune':
      return buildNeptuneShader(width, height, seed, turb);
    case 'Pluto':
      return buildPlutoShader(width, height, seed, turb);
    default:
      return buildFallbackShader(seed, turb);
  }
}

/**
 * Pure software renderer: same input -> byte-identical RGBA buffer.  Exposed
 * so tests can assert pixels without a native canvas implementation.
 */
export function renderPlanetSurfacePixels(id: string, width: number, height: number): Uint8ClampedArray {
  const w = Math.max(2, Math.round(width));
  const h = Math.max(2, Math.round(height));
  const shader = buildSurfaceShader(id, w, h);
  const data = new Uint8ClampedArray(w * h * 4);
  const out: MutableRGB = [0, 0, 0];
  let index = 0;
  for (let y = 0; y < h; y += 1) {
    const v = (y + 0.5) / h;
    for (let x = 0; x < w; x += 1) {
      shader((x + 0.5) / w, v, x, y, out);
      data[index] = out[0] * 255;
      data[index + 1] = out[1] * 255;
      data[index + 2] = out[2] * 255;
      data[index + 3] = 255;
      index += 4;
    }
  }
  return data;
}

function blitPixels(ctx: CanvasRenderingContext2D, width: number, height: number, data: Uint8ClampedArray): void {
  ctx.clearRect(0, 0, width, height);
  const image = ctx.createImageData(width, height);
  image.data.set(data);
  ctx.putImageData(image, 0, 0);
}

export function paintPlanetSurface(
  ctx: CanvasRenderingContext2D,
  id: string,
  width: number,
  height: number
): void {
  const w = Math.max(2, Math.round(width));
  const h = Math.max(2, Math.round(height));
  blitPixels(ctx, w, h, renderPlanetSurfacePixels(id, w, h));
}

export function paintSaturnRingTexture(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const w = Math.max(2, Math.round(width));
  const h = Math.max(2, Math.round(height));
  const image = ctx.createImageData(w, h);
  for (let y = 0; y < h; y += 1) {
    const t = (y + 0.5) / h;
    // Integer harmonics keep the tube seam (v=0/1) continuous.
    let lum = 0.55 + 0.16 * Math.sin(t * TAU * 5 + 0.7) + 0.08 * Math.sin(t * TAU * 11 + 2.1);
    lum *= 1 - 0.68 * Math.exp(-Math.pow((t - 0.62) / 0.032, 2));
    lum *= 0.52 + 0.48 * Math.sin(Math.PI * clamp01(t));
    lum = clamp01(lum);
    const r = Math.round(lum * 250);
    const g = Math.round(lum * 231);
    const b = Math.round(lum * 186);
    for (let x = 0; x < w; x += 1) {
      const idx = (y * w + x) * 4;
      image.data[idx] = r;
      image.data[idx + 1] = g;
      image.data[idx + 2] = b;
      image.data[idx + 3] = 255;
    }
  }
  ctx.clearRect(0, 0, w, h);
  ctx.putImageData(image, 0, 0);
}

const MOON_MARIA_DISC: number[][] = [
  [-0.34, -0.28, 0.3, 0.24],
  [-0.05, -0.36, 0.24, 0.18],
  [0.22, -0.3, 0.16, 0.13],
  [0.34, -0.06, 0.22, 0.2],
  [-0.52, 0.1, 0.26, 0.3],
  [0.46, 0.22, 0.13, 0.11],
  [-0.12, 0.2, 0.14, 0.12],
];

let moonPhaseCache: { key: string; data: Uint8ClampedArray } | null = null;

/**
 * Pure Moon-phase renderer.  The phase alpha contract is unchanged from the
 * original implementation: transparent outside the disc, opaque inside, with
 * the lit/unlit test using the same phase angle semantics.  Maria, craters
 * and rays only modulate the surface shading.
 */
export function renderMoonPhasePixels(phase: any, size: number): Uint8ClampedArray {
  const s = Math.max(8, Math.round(size));
  const angle = degToRad(Number(phase && phase.phaseAngle) || 0);
  const cacheKey = `${s}|${angle.toFixed(6)}`;
  if (moonPhaseCache && moonPhaseCache.key === cacheKey) {
    return moonPhaseCache.data;
  }
  const radius = s * 0.45;
  const cx = s / 2;
  const cy = s / 2;
  const cosA = Math.cos(angle);
  const data = new Uint8ClampedArray(s * s * 4);
  const craters = new Float32Array(s * s);
  addCraterField(craters, s, s, 517, 140, 0.006, 0.05, 0.9);
  const surfaceNoise = makeLattice(64, 64, 631);
  for (let y = 0; y < s; y += 1) {
    for (let x = 0; x < s; x += 1) {
      const nx = (x - cx) / radius;
      const ny = (y - cy) / radius;
      const idx = (y * s + x) * 4;
      const d = nx * nx + ny * ny;
      if (d > 1) {
        data[idx + 3] = 0;
        continue;
      }
      const grain = hashPixel(x, y, 733);
      const surface = sampleLattice(surfaceNoise, (nx + 1) / 2, (ny + 1) / 2);
      let albedo = 0.8 + (grain - 0.5) * 0.06;
      albedo += (surface - 0.5) * 0.1;
      let maria = 0;
      for (let i = 0; i < MOON_MARIA_DISC.length; i += 1) {
        const m = MOON_MARIA_DISC[i];
        const dx = (nx - m[0]) / m[2];
        const dy = (ny - m[1]) / m[3];
        // Wobble the ellipse distance so maria keep ragged, natural edges.
        const dist = Math.sqrt(dx * dx + dy * dy) + (surface - 0.5) * 0.55;
        maria = Math.max(maria, 1 - smoothstep(0.72, 1.12, dist));
      }
      albedo = mixNumber(albedo, 0.44 + (grain - 0.5) * 0.05, maria * 0.92);
      albedo += craters[y * s + x] * 0.65;
      const ray = 1 - smoothstep(0, 0.11, Math.sqrt(Math.pow(nx - 0.08, 2) + Math.pow((ny - 0.42) * 1.5, 2)));
      albedo += ray * 0.1;
      const shade = clamp(1 - d * 0.22 + grain * 0.05, 0, 1);
      const limb = Math.sqrt(Math.max(0, 1 - ny * ny));
      const lit = angle <= Math.PI ? nx > cosA * limb : nx < -cosA * limb;
      const a = clamp01(albedo);
      if (lit) {
        const v = Math.round((140 + shade * 70) * (0.62 + 0.45 * a));
        data[idx] = v;
        data[idx + 1] = v + 2;
        data[idx + 2] = v + 8;
      } else {
        const v = Math.round((20 + shade * 26) * (0.65 + 0.35 * a));
        data[idx] = v;
        data[idx + 1] = v;
        data[idx + 2] = v + 4;
      }
      data[idx + 3] = 255;
    }
  }
  moonPhaseCache = { key: cacheKey, data };
  return data;
}

export function paintMoonPhase(
  ctx: CanvasRenderingContext2D,
  phase: any,
  size: number
): void {
  const s = Math.max(8, Math.round(size));
  blitPixels(ctx, s, s, renderMoonPhasePixels(phase, s));
}

export function paintHorizonGroundSurface(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  horizonV: number
): void {
  ctx.clearRect(0, 0, width, height);
  const hv = clamp(Number(horizonV) || 0.37, 0.02, 0.98);
  const yH = height * hv;

  const ridgePath = (baseY: number, amp: number, freqs: [number, number, number][]) => {
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width; x += 3) {
      const t = x / width;
      let y = baseY;
      for (let k = 0; k < freqs.length; k += 1) {
        y -= Math.sin(t * Math.PI * 2 * freqs[k][0] + freqs[k][1]) * amp * freqs[k][2];
      }
      ctx.lineTo(x, y);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
  };

  ctx.save();
  ridgePath(yH + height * 0.018, height * 0.030, [[3, 0.4, 1], [7, 2.1, 0.4], [13, 4.3, 0.16], [23, 1.1, 0.07]]);
  ctx.clip();
  const ground = ctx.createLinearGradient(0, yH - height * 0.05, 0, height);
  ground.addColorStop(0, 'rgba(150, 150, 150, 1)');
  ground.addColorStop(0.22, 'rgba(112, 112, 112, 1)');
  ground.addColorStop(0.6, 'rgba(72, 72, 72, 1)');
  ground.addColorStop(1, 'rgba(42, 42, 42, 1)');
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  ridgePath(yH + height * 0.085, height * 0.050, [[2, 3.1, 1], [5, 1.2, 0.5], [11, 5.5, 0.22]]);
  ctx.fillStyle = 'rgba(70, 70, 70, 1)';
  ctx.fill();
  ridgePath(yH + height * 0.170, height * 0.064, [[2, 1.7, 1], [4, 4.8, 0.45], [9, 0.9, 0.22]]);
  ctx.fillStyle = 'rgba(47, 47, 47, 1)';
  ctx.fill();

  for (let i = 0; i < 1600; i += 1) {
    const x = noise2(i, 2, 71) * width;
    const fy = 0.42 + noise2(i, 4, 72) * 0.58;
    const y = yH + fy * (height - yH);
    const len = 2 + noise2(i, 6, 73) * 8;
    const lean = (noise2(i, 8, 74) - 0.5) * 3.2;
    const g = 54 + Math.round(noise2(i, 9, 75) * 44);
    ctx.strokeStyle = `rgba(${g}, ${g}, ${g}, 0.15)`;
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + lean, y - len);
    ctx.stroke();
  }

  const haze = ctx.createLinearGradient(0, yH, 0, yH + height * 0.07);
  haze.addColorStop(0, 'rgba(200, 200, 200, 0.26)');
  haze.addColorStop(1, 'rgba(200, 200, 200, 0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, yH, width, height * 0.07);

  const vign = ctx.createLinearGradient(0, height * 0.58, 0, height);
  vign.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vign.addColorStop(1, 'rgba(0, 0, 0, 0.34)');
  ctx.fillStyle = vign;
  ctx.fillRect(0, height * 0.58, width, height * 0.42);
}
