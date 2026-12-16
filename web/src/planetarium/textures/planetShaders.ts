// Deterministic procedural planetary surface shaders and Saturn ring texture.

import {
  TAU,
  type MutableRGB,
  type SurfaceShader,
  type Turbulence,
  addCraterField,
  addSunspotField,
  blitPixels,
  blobMask,
  clamp01,
  hashPixel,
  makeLattice,
  makeTurbulence,
  mixNumber,
  mixRGB,
  orientedBlob,
  sampleLattice,
  smoothstep,
  turbulenceAt,
  wrapDelta,
} from './noiseAndFields';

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

const MOON_MARIA_EQ: readonly (readonly number[])[] = [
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
    const lum = clamp01(0.56 + (t - 0.5) * 0.26 + (grain - 0.5) * 0.07 + craters[y * width + x] * 0.9 + plains * 0.05);
    out[0] = lum * 1.01;
    out[1] = lum * 0.98;
    out[2] = lum * 0.94;
  };
}

const VENUS_DARK = [0.48, 0.28, 0.11];
const VENUS_CREAM = [0.99, 0.93, 0.76];

function buildVenusShader(seed: number, turb: Turbulence): SurfaceShader {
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

function buildEarthShader(seed: number, turb: Turbulence): SurfaceShader {
  const cloudsTurb = makeTurbulence(seed + 77);
  const cloudDetail = makeLattice(48, 24, seed + 88);
  const land: readonly (readonly number[])[] = [
    [0.13, 0.34, 0.085, 0.13], [0.2, 0.44, 0.07, 0.09], [0.33, 0.57, 0.11, 0.09],
    [0.53, 0.36, 0.13, 0.13], [0.62, 0.49, 0.1, 0.1], [0.75, 0.58, 0.11, 0.11],
    [0.87, 0.32, 0.075, 0.1], [0.45, 0.2, 0.075, 0.07], [0.92, 0.62, 0.06, 0.06],
  ];
  return (u, v, x, y, out): void => {
    const t = turbulenceAt(turb, u, v);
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
    mixRGB(OCEAN_DEEP, OCEAN_LIGHT, clamp01(0.34 + (t2 - 0.5) * 0.18), out);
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
    mixRGB(out, EARTH_ICE, Math.max(northIce, southIce) * 0.92, out);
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
  const streaks: readonly (readonly number[])[] = [
    [0.28, 0.46, 0.11, 0.042, -0.5], [0.63, 0.41, 0.08, 0.032, 0.7],
    [0.46, 0.63, 0.09, 0.028, 0.2], [0.84, 0.55, 0.06, 0.03, -0.9],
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
    const cap = Math.max(1 - smoothstep(0.05, 0.095, v + edge), smoothstep(0.905, 0.95, v - edge));
    if (cap > 0) mixRGB(out, MARS_CAP, cap * 0.9, out);
  };
}

const JUP_DARK = [0.5, 0.29, 0.17];
const JUP_LIGHT = [0.96, 0.84, 0.65];
const JUP_POLE = [0.56, 0.57, 0.6];

function buildJupiterShader(seed: number, turb: Turbulence): SurfaceShader {
  const ovals: readonly (readonly number[])[] = [
    [0.26, 0.35, 0.026, 0.018], [0.43, 0.7, 0.03, 0.02], [0.83, 0.38, 0.024, 0.016],
  ];
  return (u, v, x, y, out): void => {
    const t = turbulenceAt(turb, u, v);
    const grain = hashPixel(x, y, seed + 27);
    const vv = v + (t - 0.5) * 0.07 + 0.01 * Math.sin(u * TAU * 4 + v * TAU * 14);
    const bandA = Math.sin(vv * Math.PI * 13 + 0.9 * Math.sin(vv * Math.PI * 5) + 1.1);
    const bandB = Math.sin(vv * Math.PI * 29 + 2.3);
    const band = 0.5 + 0.5 * (bandA * 0.72 + bandB * 0.28);
    mixRGB(JUP_DARK, JUP_LIGHT, clamp01(band * 0.7 + (t - 0.5) * 0.26 + (grain - 0.5) * 0.05 + 0.04), out);
    mixRGB(out, JUP_POLE, smoothstep(0.74, 1.0, Math.abs(v - 0.5) * 2) * 0.45, out);
    for (let i = 0; i < ovals.length; i += 1) {
      const o = ovals[i];
      const d = Math.sqrt(Math.pow(wrapDelta(u, o[0]) / o[2], 2) + Math.pow((v - o[1]) / o[3], 2));
      if (d < 1.4) mixRGB(out, [0.98, 0.94, 0.84], (1 - smoothstep(0.3, 1.2, d)) * 0.7, out);
    }
    const du = wrapDelta(u, 0.68) / 0.062;
    const dv = (v - 0.58) / 0.072;
    const gd = Math.sqrt(du * du + dv * dv);
    if (gd < 1.35) {
      mixRGB(out, [0.72, 0.23, 0.12], (1 - smoothstep(0.22, 1.16, gd)) * 0.92, out);
      mixRGB(out, [0.93, 0.49, 0.29], (1 - smoothstep(0, 0.52, gd)) * 0.55, out);
      const swirl = 0.045 * Math.sin(Math.atan2(dv, du) * 3 + gd * 8) * (1 - smoothstep(0.3, 1.3, gd));
      out[0] += swirl;
      out[1] += swirl * 0.7;
      out[2] += swirl * 0.4;
    }
  };
}

const SAT_DARK = [0.62, 0.5, 0.31];
const SAT_LIGHT = [0.95, 0.88, 0.69];
const SAT_POLE = [0.55, 0.62, 0.66];

function buildSaturnShader(seed: number, turb: Turbulence): SurfaceShader {
  return (u, v, x, y, out): void => {
    const t = turbulenceAt(turb, u, v);
    const grain = hashPixel(x, y, seed + 37);
    const vv = v + (t - 0.5) * 0.03 + 0.008 * Math.sin(u * TAU * 5 + v * TAU * 9);
    const band = 0.5 + 0.5 * Math.sin(vv * Math.PI * 15 + 0.7 * Math.sin(vv * Math.PI * 6) + 0.6);
    mixRGB(SAT_DARK, SAT_LIGHT, clamp01(band * 0.52 + (t - 0.5) * 0.17 + (grain - 0.5) * 0.035 + 0.24), out);
    mixRGB(out, SAT_POLE, smoothstep(0.78, 1.0, Math.abs(v - 0.5) * 2) * 0.32, out);
  };
}

const URA_DARK = [0.42, 0.76, 0.82];
const URA_LIGHT = [0.64, 0.93, 0.95];
const URA_HOOD = [0.75, 0.96, 0.97];

function buildUranusShader(seed: number, turb: Turbulence): SurfaceShader {
  return (u, v, x, y, out): void => {
    const t = turbulenceAt(turb, u, v);
    const grain = hashPixel(x, y, seed + 47);
    const band = 0.5 + 0.5 * Math.sin(v * Math.PI * 11 + 0.8 * Math.sin(v * Math.PI * 4) + (t - 0.5) * 1.5);
    mixRGB(URA_DARK, URA_LIGHT, clamp01(0.42 + band * 0.26 + (grain - 0.5) * 0.03 + (t - 0.5) * 0.08), out);
    mixRGB(out, URA_HOOD, (1 - smoothstep(0.06, 0.3, v)) * 0.4, out);
    const d = Math.sqrt(Math.pow(wrapDelta(u, 0.4) / 0.075, 2) + Math.pow((v - 0.55) / 0.035, 2));
    if (d < 1.3) mixRGB(out, [0.32, 0.62, 0.7], (1 - smoothstep(0.3, 1.2, d)) * 0.38, out);
  };
}

const NEP_DARK = [0.11, 0.24, 0.62];
const NEP_LIGHT = [0.35, 0.56, 0.94];
const NEP_STORM = [0.06, 0.13, 0.38];

function buildNeptuneShader(seed: number, turb: Turbulence): SurfaceShader {
  return (u, v, x, y, out): void => {
    const t = turbulenceAt(turb, u, v);
    const grain = hashPixel(x, y, seed + 57);
    const band = 0.5 + 0.5 * Math.sin((v + (t - 0.5) * 0.04) * Math.PI * 11 + 0.8 * Math.sin(v * Math.PI * 4));
    mixRGB(NEP_DARK, NEP_LIGHT, clamp01(0.36 + band * 0.24 + (grain - 0.5) * 0.04 + (t - 0.5) * 0.1), out);
    const d = Math.sqrt(Math.pow(wrapDelta(u, 0.62) / 0.062, 2) + Math.pow((v - 0.62) / 0.044, 2));
    if (d < 1.3) mixRGB(out, NEP_STORM, (1 - smoothstep(0.25, 1.2, d)) * 0.8, out);
    const cd = Math.sqrt(Math.pow(wrapDelta(u, 0.69) / 0.03, 2) + Math.pow((v - 0.545) / 0.018, 2));
    if (cd < 1.3) mixRGB(out, [0.88, 0.94, 1.0], (1 - smoothstep(0.2, 1.2, cd)) * 0.75, out);
    const streak = smoothstep(0.62, 0.8, t + 0.12 * Math.sin(u * TAU * 6 + v * TAU * 10));
    mixRGB(out, [0.82, 0.9, 1.0], streak * 0.18, out);
  };
}

const PLUTO_DARK = [0.28, 0.2, 0.15];
const PLUTO_HEART = [0.95, 0.9, 0.8];

function buildPlutoShader(width: number, height: number, seed: number, turb: Turbulence): SurfaceShader {
  const craters = new Float32Array(width * height);
  addCraterField(craters, width, height, seed + 12, 70, 0.004, 0.04, 0.75);
  return (u, v, x, y, out): void => {
    const t = turbulenceAt(turb, u, v);
    const grain = hashPixel(x, y, seed + 24);
    const lum = clamp01(0.55 + (t - 0.5) * 0.22 + (grain - 0.5) * 0.05 + craters[y * width + x] * 0.6);
    mixRGB([0.42, 0.34, 0.28], [0.78, 0.68, 0.56], lum, out);
    mixRGB(out, PLUTO_DARK, orientedBlob(u, v, 0.18, 0.62, 0.17, 0.055, -0.35, 0.35) * 0.82, out);
    const dx = wrapDelta(u, 0.55) / 0.15;
    const dy = (0.53 - v) / 0.13;
    const heartValue = Math.pow(dx * dx + dy * dy - 1, 3) - dx * dx * Math.pow(Math.max(0.0001, dy), 3);
    const heart = 1 - smoothstep(-0.12, 0.12, heartValue);
    if (heart > 0) mixRGB(out, PLUTO_HEART, heart * 0.88, out);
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
  Sun: 101, Moon: 211, Mercury: 307, Venus: 401, Earth: 503,
  Mars: 601, Jupiter: 701, Saturn: 809, Uranus: 907, Neptune: 1009, Pluto: 1103,
};

function buildSurfaceShader(id: string, width: number, height: number): SurfaceShader {
  const seed = BODY_TEXTURE_SEEDS[id] || 1237;
  const turb = makeTurbulence(seed);
  switch (id) {
    case 'Sun': return buildSunShader(width, height, seed, turb);
    case 'Moon': return buildMoonShader(width, height, seed, turb);
    case 'Mercury': return buildMercuryShader(width, height, seed, turb);
    case 'Venus': return buildVenusShader(seed, turb);
    case 'Earth': return buildEarthShader(seed, turb);
    case 'Mars': return buildMarsShader(width, height, seed, turb);
    case 'Jupiter': return buildJupiterShader(seed, turb);
    case 'Saturn': return buildSaturnShader(seed, turb);
    case 'Uranus': return buildUranusShader(seed, turb);
    case 'Neptune': return buildNeptuneShader(seed, turb);
    case 'Pluto': return buildPlutoShader(width, height, seed, turb);
    default: return buildFallbackShader(seed, turb);
  }
}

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

export function paintPlanetSurface(ctx: CanvasRenderingContext2D, id: string, width: number, height: number): void {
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
