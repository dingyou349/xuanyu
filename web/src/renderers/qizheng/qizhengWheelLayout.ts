// ============================================================================
// 七政 Moira 轮动态环布局算法 (完全移植自 PC moiraWheelLayout.js)
// ============================================================================

const MOIRA_HUB_POS = 0.10;
const MOIRA_HUB_POS_HALF = 0.12;

export interface BandDef {
  key: string;
  width: number;
  toggle?: string;
}

const MOIRA_RING_BANDS: BandDef[] = [
  { key: 'branchStars', width: 0.12 },
  { key: 'numbers', width: 0.06 },
  { key: 'houseNames', width: 0.06 },
  { key: 'nowPlanets', width: 0.09, toggle: 'nowPlanets' },
  { key: 'stellarTickUp', width: 0.02 },
  { key: 'stellarNames', width: 0.06 },
  { key: 'stellarTickDown', width: 0.02 },
  { key: 'birthPlanets', width: 0.09 },
  { key: 'birthGods', width: 0.15, toggle: 'birthGods' },
  { key: 'transitGods', width: 0.15, toggle: 'transitGods' },
  { key: 'limitBand', width: 0.03, toggle: 'ageRing' },
  { key: 'outerEdge', width: 0.05, toggle: 'ageRing' },
];

const MOIRA_RING_BANDS_HALF: BandDef[] = [
  { key: 'branchStars', width: 0.18 },
  { key: 'numbers', width: 0.06 },
  { key: 'houseNames', width: 0.08 },
  { key: 'nowPlanets', width: 0 },
  { key: 'stellarTickUp', width: 0 },
  { key: 'stellarNames', width: 0.06 },
  { key: 'stellarTickDown', width: 0.03 },
  { key: 'birthPlanets', width: 0.09 },
  { key: 'birthGods', width: 0.15, toggle: 'birthGods' },
  { key: 'transitGods', width: 0.15, toggle: 'transitGods' },
  { key: 'limitBand', width: 0.03, toggle: 'ageRing' },
  { key: 'outerEdge', width: 0.05, toggle: 'ageRing' },
];

const MOIRA_HUB_POS_ASPECTS = 0.38;
const ASPECTS_RING_POS_13 = [0.38, 0.42, 0.51, 0.54, 0.62, 0.69, 0.76, 0.92, 0.95, 0.95, 0.92, 0.95, 1.0];

export function computeRingPositions(visibility?: Record<string, boolean>, mode?: string): number[] {
  if (mode === 'aspects') {
    return ASPECTS_RING_POS_13.slice();
  }
  const half = mode === 'half';
  const bands = half ? MOIRA_RING_BANDS_HALF : MOIRA_RING_BANDS;
  const hub = half ? MOIRA_HUB_POS_HALF : MOIRA_HUB_POS;
  const vis = visibility || {};
  const bandOn = (band: BandDef) => !band.toggle || vis[band.toggle] !== false;
  const total = bands.reduce((sum, band) => sum + (bandOn(band) ? band.width : 0), 0);
  const scale = total > 0 ? (1 - hub) / total : 0;
  const pos = [hub];
  bands.forEach((band) => {
    const width = bandOn(band) ? band.width * scale : 0;
    pos.push(Math.min(1, pos[pos.length - 1] + width));
  });
  return pos;
}

export function ringCollapsed(pos: number[], idx: number): boolean {
  return idx > 0 && (pos[idx] - pos[idx - 1]) < 0.0005;
}
