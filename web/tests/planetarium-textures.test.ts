import { describe, it, expect } from 'vitest';
import {
  planetTextureSize,
  planetTextureQuality,
  setPlanetTextureQuality,
  renderPlanetSurfacePixels,
  renderMoonPhasePixels,
} from '../src/planetarium/planetariumTextures';

const BODIES = [
  'Sun',
  'Moon',
  'Mercury',
  'Venus',
  'Earth',
  'Mars',
  'Jupiter',
  'Saturn',
  'Uranus',
  'Neptune',
  'Pluto',
];

function digest(data: Uint8ClampedArray): string {
  let hash = 2166136261;
  for (let i = 0; i < data.length; i += 1) {
    hash = Math.imul(hash ^ data[i], 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function luminanceAt(data: Uint8ClampedArray, width: number, x: number, y: number): number {
  const index = (y * width + x) * 4;
  return 0.2126 * data[index] + 0.7152 * data[index + 1] + 0.0722 * data[index + 2];
}

function regionMean(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  channel = -1
): number {
  let total = 0;
  let count = 0;
  const left = Math.max(0, Math.floor(x0));
  const right = Math.min(width - 1, Math.ceil(x1));
  const top = Math.max(0, Math.floor(y0));
  const bottom = Math.min(height - 1, Math.ceil(y1));
  for (let y = top; y <= bottom; y += 1) {
    for (let x = left; x <= right; x += 1) {
      if (channel >= 0) {
        total += data[(y * width + x) * 4 + channel];
      } else {
        total += luminanceAt(data, width, x, y);
      }
      count += 1;
    }
  }
  return count ? total / count : 0;
}

function meanAndVariance(data: Uint8ClampedArray, width: number, height: number): { mean: number; variance: number } {
  let sum = 0;
  let sumSq = 0;
  const count = width * height;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const value = luminanceAt(data, width, x, y);
      sum += value;
      sumSq += value * value;
    }
  }
  const mean = sum / count;
  return { mean, variance: sumSq / count - mean * mean };
}

function uniqueColors(data: Uint8ClampedArray, width: number, height: number): number {
  const seen = new Set<number>();
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      seen.add((data[index] << 16) | (data[index + 1] << 8) | data[index + 2]);
    }
  }
  return seen.size;
}

describe('planetariumTextures resolution and quality', () => {
  it('bakes 1024x512 bodies and a 1024x1024 Moon by default', () => {
    expect(planetTextureSize('Moon')).toEqual({ width: 1024, height: 1024 });
    expect(planetTextureSize('Jupiter')).toEqual({ width: 1024, height: 512 });
    expect(planetTextureSize('Sun')).toEqual({ width: 1024, height: 512 });
    expect(planetTextureSize('Pluto')).toEqual({ width: 1024, height: 512 });
  });

  it('offers balanced/low quality downgrades while keeping the API', () => {
    expect(planetTextureSize('Moon', 'balanced')).toEqual({ width: 512, height: 512 });
    expect(planetTextureSize('Mars', 'balanced')).toEqual({ width: 512, height: 256 });
    expect(planetTextureSize('Mars', 'low')).toEqual({ width: 256, height: 128 });
    const original = planetTextureQuality();
    setPlanetTextureQuality('low');
    expect(planetTextureQuality()).toBe('low');
    setPlanetTextureQuality(null);
    expect(planetTextureQuality()).toBe(original);
  });
});

describe('planetariumTextures determinism', () => {
  it('produces byte-identical pixels for repeated renders', () => {
    const first = renderPlanetSurfacePixels('Jupiter', 256, 128);
    const second = renderPlanetSurfacePixels('Jupiter', 256, 128);
    expect(digest(first)).toBe(digest(second));

    const moonA = renderMoonPhasePixels({ phaseAngle: 120 }, 192);
    const moonB = renderMoonPhasePixels({ phaseAngle: 120 }, 192);
    expect(digest(moonA)).toBe(digest(moonB));
  });

  it('gives each body its own surface', () => {
    const digests = BODIES.map((id) => digest(renderPlanetSurfacePixels(id, 128, 64)));
    expect(new Set(digests).size).toBe(BODIES.length);
  });
});

describe('planetariumTextures surface detail', () => {
  it('is never a flat single colour', () => {
    for (const id of BODIES) {
      const width = 192;
      const height = id === 'Moon' ? 192 : 96;
      const data = renderPlanetSurfacePixels(id, width, height);
      const { variance } = meanAndVariance(data, width, height);
      expect(variance, `${id} luminance variance`).toBeGreaterThan(12);
      expect(uniqueColors(data, width, height), `${id} unique colours`).toBeGreaterThan(40);
    }
  });

  it('keeps the longitude seam continuous', () => {
    for (const id of BODIES) {
      const width = 192;
      const height = id === 'Moon' ? 192 : 96;
      const data = renderPlanetSurfacePixels(id, width, height);
      let seamTotal = 0;
      let neighbourTotal = 0;
      let neighbourCount = 0;
      let largestSeam = 0;
      let largestNeighbour = 0;
      for (let y = 1; y < height - 1; y += 1) {
        const seam = Math.abs(luminanceAt(data, width, 0, y) - luminanceAt(data, width, width - 1, y));
        seamTotal += seam;
        largestSeam = Math.max(largestSeam, seam);
        for (let x = 1; x < width - 2; x += 1) {
          const step = Math.abs(luminanceAt(data, width, x, y) - luminanceAt(data, width, x + 1, y));
          neighbourTotal += step;
          largestNeighbour = Math.max(largestNeighbour, step);
          neighbourCount += 1;
        }
      }
      const seamMean = seamTotal / (height - 2);
      const neighbourMean = neighbourTotal / Math.max(1, neighbourCount);
      // The seam must behave like any other adjacent column pair: no
      // systematic offset (mean) and no outlier edge the surface lacks.
      expect(seamMean, `${id} seam mean`).toBeLessThan(neighbourMean * 3 + 2.5);
      expect(largestSeam, `${id} worst seam row`).toBeLessThan(largestNeighbour * 1.6 + 8);
    }
  });

  it('renders granulation and spots on the Sun', () => {
    const width = 256;
    const height = 128;
    const data = renderPlanetSurfacePixels('Sun', width, height);
    let bright = 0;
    let dark = 0;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const value = luminanceAt(data, width, x, y);
        if (value > 185) bright += 1;
        if (value < 160) dark += 1;
      }
    }
    expect(bright).toBeGreaterThan(width * height * 0.05);
    expect(dark).toBeGreaterThan(600);
  });
});

describe('planetariumTextures key features', () => {
  it('puts a Great Red Spot on Jupiter at the documented longitude', () => {
    const width = 512;
    const height = 256;
    const data = renderPlanetSurfacePixels('Jupiter', width, height);
    const cx = width * 0.68;
    const cy = height * 0.58;
    const radius = 9;
    const spotRed = regionMean(data, width, height, cx - radius, cy - radius, cx + radius, cy + radius, 0);
    const spotGreen = regionMean(data, width, height, cx - radius, cy - radius, cx + radius, cy + radius, 1);
    const globalRed = regionMean(data, width, height, 0, 0, width - 1, height - 1, 0);
    expect(spotRed).toBeGreaterThan(globalRed + 12);
    expect(spotRed).toBeGreaterThan(spotGreen + 35);
  });

  it('dims the lunar maria against the highlands', () => {
    const size = 320;
    const data = renderMoonPhasePixels({ phaseAngle: 180 }, size);
    const radius = size * 0.45;
    const cx = size / 2;
    const cy = size / 2;
    const box = (nx: number, ny: number): number => {
      const x = cx + nx * radius;
      const y = cy + ny * radius;
      const half = radius * 0.13;
      return regionMean(data, size, size, x - half, y - half, x + half, y + half);
    };
    const maria = box(-0.34, -0.28);
    const highland = box(0.05, 0.55);
    expect(highland).toBeGreaterThan(maria + 10);
  });

  it('keeps the original Moon phase alpha contract', () => {
    const size = 200;
    const data = renderMoonPhasePixels({ phaseAngle: 180 }, size);
    const radius = size * 0.45;
    const cx = size / 2;
    const cy = size / 2;
    for (let y = 0; y < size; y += 5) {
      for (let x = 0; x < size; x += 5) {
        const dx = x - cx;
        const dy = y - cy;
        const d = Math.sqrt(dx * dx + dy * dy);
        const alpha = data[(y * size + x) * 4 + 3];
        if (d > radius + 1.5) {
          expect(alpha, `outside disc at ${x},${y}`).toBe(0);
        } else if (d < radius - 1.5) {
          expect(alpha, `inside disc at ${x},${y}`).toBe(255);
        }
      }
    }
    const fullLit = regionMean(data, size, size, cx - 8, cy - 8, cx + 8, cy + 8);
    const newMoon = renderMoonPhasePixels({ phaseAngle: 0 }, size);
    const newDark = regionMean(newMoon, size, size, cx - 8, cy - 8, cx + 8, cy + 8);
    expect(fullLit).toBeGreaterThan(newDark + 70);
  });

  it('separates the lit and unlit half of a quarter Moon', () => {
    const size = 200;
    const data = renderMoonPhasePixels({ phaseAngle: 90 }, size);
    const radius = size * 0.45;
    const cx = size / 2;
    const cy = size / 2;
    const right = regionMean(data, size, size, cx + radius * 0.2, cy - 12, cx + radius * 0.7, cy + 12);
    const left = regionMean(data, size, size, cx - radius * 0.7, cy - 12, cx - radius * 0.2, cy + 12);
    expect(right).toBeGreaterThan(left + 60);
  });

  it('adds bright polar caps and dark albedo streaks to Mars', () => {
    const width = 256;
    const height = 128;
    const data = renderPlanetSurfacePixels('Mars', width, height);
    const north = regionMean(data, width, height, 0, 0, width - 1, 2);
    const equator = regionMean(data, width, height, 0, 60, width - 1, 68);
    expect(north).toBeGreaterThan(equator + 15);
  });

  it("shows Pluto's bright heart beside the dark Cthulhu region", () => {
    const width = 256;
    const height = 128;
    const data = renderPlanetSurfacePixels('Pluto', width, height);
    const heart = regionMean(data, width, height, width * 0.55 - 7, height * 0.53 - 7, width * 0.55 + 7, height * 0.53 + 7);
    const dark = regionMean(data, width, height, width * 0.18 - 7, height * 0.62 - 7, width * 0.18 + 7, height * 0.62 + 7);
    expect(heart).toBeGreaterThan(dark + 25);
  });

  it('keeps Uranus and Neptune visibly banded/stormy rather than flat', () => {
    for (const id of ['Uranus', 'Neptune']) {
      const width = 256;
      const height = 128;
      const data = renderPlanetSurfacePixels(id, width, height);
      const { variance } = meanAndVariance(data, width, height);
      expect(variance, `${id} variance`).toBeGreaterThan(8);
    }
    const neptune = renderPlanetSurfacePixels('Neptune', 256, 128);
    const storm = regionMean(neptune, 256, 128, 256 * 0.62 - 6, 128 * 0.62 - 6, 256 * 0.62 + 6, 128 * 0.62 + 6);
    const belt = regionMean(neptune, 256, 128, 256 * 0.35 - 6, 128 * 0.5 - 6, 256 * 0.35 + 6, 128 * 0.5 + 6);
    expect(storm).toBeLessThan(belt - 8);
  });
});
