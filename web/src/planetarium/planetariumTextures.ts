import { clamp } from './planetariumMath';
import { SKY_POLE_SEAL, sealSkyPoles } from './skyPoleSeal';
import type { SkyPaletteConfig } from './planetariumTypes';
import {
  TAU,
  blitPixels,
  clamp01,
  hashPixel,
  makeLattice,
  noise2,
  sampleLattice,
  wrapDelta,
} from './textures/noiseAndFields';
import {
  paintPlanetSurface,
  paintSaturnRingTexture,
  renderPlanetSurfacePixels,
} from './textures/planetShaders';
import {
  paintHorizonGroundSurface,
  paintMoonPhase,
  renderMoonPhasePixels,
} from './textures/moonAndGround';

export {
  SKY_POLE_SEAL,
  sealSkyPoles,
  noise2,
  renderPlanetSurfacePixels,
  paintPlanetSurface,
  paintSaturnRingTexture,
  renderMoonPhasePixels,
  paintMoonPhase,
  paintHorizonGroundSurface,
};

export function drawEllipse(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string,
  alpha = 1,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function colorArrayCss(color: readonly number[] | undefined, alpha = 1): string {
  const c = color || [0, 0, 0];
  return `rgba(${Math.round(clamp(c[0], 0, 1) * 255)}, ${Math.round(clamp(c[1], 0, 1) * 255)}, ${Math.round(clamp(c[2], 0, 1) * 255)}, ${alpha})`;
}

export function mixColorArray(a: readonly number[], b: readonly number[], t: number): number[] {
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
  palette: SkyPaletteConfig | null | undefined,
): void {
  const p = palette || {};
  const zenith = p.zenith || [0.004, 0.007, 0.022];
  const mid = p.sky || [0.018, 0.04, 0.11];
  const horizon = p.horizon || p.clear || [0.04, 0.08, 0.18];
  const paperArmillary = !!p.paperArmillary;
  ctx.clearRect(0, 0, width, height);

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, colorArrayCss(zenith, 1));
  grad.addColorStop(0.28, colorArrayCss(mixColorArray(zenith, mid, 0.56), 1));
  grad.addColorStop(0.5, colorArrayCss(mid, 1));
  grad.addColorStop(0.68, colorArrayCss(mixColorArray(mid, horizon, 0.62), 1));
  grad.addColorStop(0.8, colorArrayCss(horizon, 1));
  grad.addColorStop(1, colorArrayCss(mixColorArray(zenith, horizon, 0.34), 1));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  const horizonGlow = ctx.createRadialGradient(width * 0.5, height * 0.72, width * 0.05, width * 0.5, height * 0.72, width * 0.74);
  horizonGlow.addColorStop(0, colorArrayCss(p.glow || horizon, p.skyGlowAlpha || 0.18));
  horizonGlow.addColorStop(0.52, colorArrayCss(p.glow || horizon, (p.skyGlowAlpha || 0.18) * 0.36));
  horizonGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = horizonGlow;
  ctx.fillRect(0, 0, width, height);

  if (paperArmillary) {
    for (let i = 0; i < 1200; i += 1) {
      const x = noise2(i, 11, 71) * width;
      const y = noise2(i, 13, 72) * height;
      const alpha = (noise2(i, 17, 73) - 0.5) * 0.018;
      if (Math.abs(alpha) < 0.002) {
        continue;
      }
      ctx.fillStyle = alpha > 0 ? `rgba(255, 253, 248, ${alpha})` : `rgba(124, 116, 104, ${-alpha})`;
      ctx.fillRect(x, y, 1, 1);
    }
    sealSkyPoles(ctx, width, height);
    return;
  }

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

  const vignette = ctx.createRadialGradient(width * 0.5, height * 0.52, width * 0.2, width * 0.5, height * 0.52, width * 0.8);
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(1, 'rgba(0, 0, 0, 0.16)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
  sealSkyPoles(ctx, width, height);
}

/**
 * Deterministic procedural Milky Way surface (equirectangular galactic band).
 */
export function renderMilkyWayPixels(width: number, height: number): Uint8ClampedArray {
  const w = Math.max(16, Math.round(width));
  const h = Math.max(8, Math.round(height));
  const out = new Uint8ClampedArray(w * h * 4);
  const cloudLow = makeLattice(12, 8, 907);
  const cloudMid = makeLattice(28, 16, 919);
  const cloudFine = makeLattice(64, 32, 937);
  const riftNoise = makeLattice(24, 12, 953);

  for (let y = 0; y < h; y += 1) {
    const v = y / (h - 1);
    const dv = v - 0.5;
    if (Math.abs(dv) > 0.26) {
      continue;
    }
    const coreEnv = Math.exp(-(dv * dv) / (2 * 0.055 * 0.055));
    const haloEnv = Math.exp(-(dv * dv) / (2 * 0.12 * 0.12));
    for (let x = 0; x < w; x += 1) {
      const u = x / w;
      const lonRad = u * TAU;
      const centerGlow = 0.44 + 0.56 * Math.pow(0.5 + 0.5 * Math.cos(lonRad), 1.65);
      const cygnusArm = 0.18 * Math.exp(-Math.pow(wrapDelta(u, 0.21) / 0.12, 2));
      const warp = 0.011 * Math.sin(lonRad * 2 + 0.4) + 0.006 * Math.sin(lonRad * 3 - 0.7);
      const dvWarped = dv - warp;
      const nLow = sampleLattice(cloudLow, u, v);
      const nMid = sampleLattice(cloudMid, u, v);
      const nFine = sampleLattice(cloudFine, u, v);
      const cloud = nLow * 0.48 + nMid * 0.34 + nFine * 0.18;
      const riftCenter = 0.008 * Math.sin(lonRad * 1.5 + 0.6);
      const riftBand = Math.exp(-Math.pow((dvWarped - riftCenter) / 0.022, 2));
      const riftLongitudeMask = Math.exp(-Math.pow(wrapDelta(u, 0.09) / 0.22, 2));
      const riftSample = sampleLattice(riftNoise, u, v);
      const dustAbsorption = clamp01(riftBand * riftLongitudeMask * (0.45 + 0.55 * riftSample) * 0.72);

      const grain = hashPixel(x, y, 971) * 0.06;
      const rawDensity = (coreEnv * 0.72 + haloEnv * 0.36) * (centerGlow + cygnusArm) * (0.58 + 0.62 * cloud + grain);
      const density = clamp01(rawDensity * (1 - dustAbsorption));
      if (density <= 0.01) {
        continue;
      }

      const warmth = clamp01(coreEnv * centerGlow * 0.85);
      const idx = (y * w + x) * 4;
      out[idx] = Math.round(clamp(168 + warmth * 68 + nFine * 18, 0, 255));
      out[idx + 1] = Math.round(clamp(182 + warmth * 34 + nMid * 16, 0, 255));
      out[idx + 2] = Math.round(clamp(228 - warmth * 36 + nLow * 16, 0, 255));
      out[idx + 3] = Math.round(clamp(density * 148, 0, 255));
    }
  }
  return out;
}

export function paintMilkyWaySurface(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): void {
  const w = Math.max(16, Math.round(width));
  const h = Math.max(8, Math.round(height));
  blitPixels(ctx, w, h, renderMilkyWayPixels(w, h));
}

export function paintHorizonMistSurface(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  palette: SkyPaletteConfig | null | undefined,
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
    width * 0.58,
  );
  centerGlow.addColorStop(0, colorArrayCss(glow, (p.mistAlpha || 0.16) * 0.55));
  centerGlow.addColorStop(0.55, colorArrayCss(glow, (p.mistAlpha || 0.16) * 0.2));
  centerGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = centerGlow;
  ctx.fillRect(0, 0, width, height);
}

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
  quality: PlanetTextureQuality = 'high',
): { width: number; height: number } {
  const scale = TEXTURE_QUALITY_SCALE[quality] || 1;
  const round = (value: number): number => Math.max(64, Math.round((value * scale) / 2) * 2);
  if (id === 'Moon') {
    return { width: round(1024), height: round(1024) };
  }
  return { width: round(1024), height: round(512) };
}
