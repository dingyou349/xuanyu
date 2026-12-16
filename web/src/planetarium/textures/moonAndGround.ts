// Procedural Moon-phase disc renderer and horizon ground silhouette surface.

import { clamp, degToRad } from '../planetariumMath';
import type { MoonPhaseInfo } from '../planetariumTypes';
import {
  addCraterField,
  blitPixels,
  clamp01,
  hashPixel,
  makeLattice,
  mixNumber,
  noise2,
  sampleLattice,
  smoothstep,
} from './noiseAndFields';

const MOON_MARIA_DISC: readonly (readonly number[])[] = [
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
 * Pure Moon-phase renderer: transparent outside the disc, opaque inside,
 * using phaseAngle to determine lit/unlit hemisphere with maria & crater shading.
 */
export function renderMoonPhasePixels(phase: MoonPhaseInfo | null | undefined, size: number): Uint8ClampedArray {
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
      let albedo = 0.8 + (grain - 0.5) * 0.06 + (surface - 0.5) * 0.1;
      let maria = 0;
      for (let i = 0; i < MOON_MARIA_DISC.length; i += 1) {
        const m = MOON_MARIA_DISC[i];
        const dx = (nx - m[0]) / m[2];
        const dy = (ny - m[1]) / m[3];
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
  phase: MoonPhaseInfo | null | undefined,
  size: number,
): void {
  const s = Math.max(8, Math.round(size));
  blitPixels(ctx, s, s, renderMoonPhasePixels(phase, s));
}

export function paintHorizonGroundSurface(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  horizonV: number,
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
