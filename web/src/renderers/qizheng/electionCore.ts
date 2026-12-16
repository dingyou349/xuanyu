// 天星择日双轮纯数学核(对照 PC 端 electionCore.js / fengshuiData.js)

export const SHAN_ORDER = [
  '壬', '子', '癸', '丑', '艮', '寅', '甲', '卯', '乙', '辰', '巽', '巳',
  '丙', '午', '丁', '未', '坤', '申', '庚', '酉', '辛', '戌', '乾', '亥'
];

const SHAN_CENTER_DEG: Record<string, number> = (() => {
  const out: Record<string, number> = {};
  SHAN_ORDER.forEach((s, i) => {
    out[s] = (345 + i * 15) % 360;
  });
  return out;
})();

function normDeg(deg: number): number {
  let v = Number(deg) % 360;
  if (!Number.isFinite(v)) return 0;
  if (v < 0) v += 360;
  return v;
}

function swissAzToCompass(azSouthZero: number): number {
  return normDeg(Number(azSouthZero) + 180);
}

function azTheta(azCompass: number, globalRot = 0): number {
  return 90 + normDeg(azCompass) + (Number(globalRot) || 0);
}

export const PLATE_OFFSET: Record<string, number> = { tian: 7.5, di: 0, ren: -7.5 };

function shanIndexAt(azCompass: number, plate = 'di'): number {
  const off = PLATE_OFFSET[plate] !== undefined ? PLATE_OFFSET[plate] : 0;
  const adj = normDeg(azCompass - off + 7.5);
  return (Math.floor(adj / 15) + 1) % 24;
}

function shanNameAt(azCompass: number, plate = 'di'): string {
  return SHAN_ORDER[shanIndexAt(azCompass, plate)];
}

export function mountainPosition(azCompass: number, plate = 'di') {
  const idx = shanIndexAt(azCompass, plate);
  const shan = SHAN_ORDER[idx];
  const off = PLATE_OFFSET[plate] !== undefined ? PLATE_OFFSET[plate] : 0;
  const center = SHAN_CENTER_DEG[shan] + off;
  const inDeg = normDeg(azCompass - center + 7.5) % 15;
  const totalMin = Math.round(inDeg * 60) % (15 * 60);
  const deg = Math.floor(totalMin / 60);
  const minute = totalMin % 60;
  return {
    deg,
    shan,
    minute,
    text: `${String(deg).padStart(2, '0')}${shan}山${String(minute).padStart(2, '0')}`,
  };
}

export function quickWheelAz(lonEcl: number, cusps: number[]): number | null {
  if (!Array.isArray(cusps) || cusps.length < 12) {
    return null;
  }
  const lon = normDeg(lonEcl);
  let houseIdx = -1;
  let ratio = 0;
  for (let i = 0; i < 12; i++) {
    const start = normDeg(cusps[i]);
    const end = normDeg(cusps[(i + 1) % 12]);
    const span = normDeg(end - start) || 30;
    const offset = normDeg(lon - start);
    if (offset < span) {
      houseIdx = i;
      ratio = offset / span;
      break;
    }
  }
  if (houseIdx < 0) {
    houseIdx = 0;
  }
  const chartDeg = 30 * ratio + 180 + houseIdx * 30;
  return normDeg(315 - chartDeg);
}

export function applyDeclination(azCompass: number, ziZheng: string, declination: number): number {
  if (ziZheng !== 'magnetic') {
    return normDeg(azCompass);
  }
  return normDeg(azCompass - (Number(declination) || 0));
}

const SHAN_WUXING_MAIN: Record<string, string> = {
  壬: '水', 子: '水', 癸: '水', 丑: '土', 艮: '土', 寅: '木', 甲: '木', 卯: '木', 乙: '木',
  辰: '土', 巽: '木', 巳: '火', 丙: '火', 午: '火', 丁: '火', 未: '土', 坤: '土', 申: '金',
  庚: '金', 酉: '金', 辛: '金', 戌: '土', 乾: '金', 亥: '水',
};

const SHAN_WUXING_COMBO: Record<string, string> = {
  壬: '木', 子: '水', 癸: '金', 丑: '金', 艮: '火', 寅: '火', 甲: '火', 卯: '木', 乙: '水',
  辰: '水', 巽: '木', 巳: '金', 丙: '火', 午: '火', 丁: '木', 未: '木', 坤: '水', 申: '水',
  庚: '金', 酉: '金', 辛: '火', 戌: '火', 乾: '金', 亥: '木',
};

const WUXING_COLOR: Record<string, string> = {
  木: 'var(--moira-green)',
  火: 'var(--moira-red)',
  土: 'var(--moira-brown)',
  金: 'var(--moira-gold)',
  水: 'var(--moira-blue)',
};

export function shanElement(shan: string, wuxingMode = 'main'): string {
  const table = wuxingMode === 'combo' ? SHAN_WUXING_COMBO : SHAN_WUXING_MAIN;
  return table[shan] || '土';
}

export function shanColor(shan: string, wuxingMode = 'main'): string {
  return WUXING_COLOR[shanElement(shan, wuxingMode)] || 'var(--moira-ink)';
}

export function resolveRingShifts(
  azList: number[],
  minGapDeg: number,
  lockedSet?: Set<number> | null
): number[] {
  const isLocked = (idx: number) => !!(lockedSet && lockedSet.has(idx));
  const items = azList.map((az, idx) => ({ idx, az: ((az % 360) + 360) % 360, locked: isLocked(idx), shifted: ((az % 360) + 360) % 360 }))
    .sort((a, b) => a.az - b.az);

  if (items.length > 1 && minGapDeg > 0) {
    for (let round = 0; round < 16; round++) {
      let moved = false;
      for (let i = 0; i < items.length; i++) {
        const L = items[i];
        const R = items[(i + 1) % items.length];
        const gap = i + 1 < items.length ? (R.shifted - L.shifted) : (R.shifted + 360 - L.shifted);
        if (gap < minGapDeg - 0.01) {
          const push = (minGapDeg - gap) / 2 + 0.05;
          if (L.locked && R.locked) {
            continue;
          }
          if (L.locked) {
            R.shifted += push * 2;
          } else if (R.locked) {
            L.shifted -= push * 2;
          } else {
            L.shifted -= push;
            R.shifted += push;
          }
          moved = true;
        }
      }
      if (!moved) break;
    }
  }
  const out = new Array<number>(azList.length);
  items.forEach((it) => {
    out[it.idx] = ((it.shifted % 360) + 360) % 360;
  });
  return out;
}

export interface PickLayoutDef {
  ringPos: number[];
  slots: Record<string, [number, number]>;
  markBands: [number, number][];
}

export const PICK_LAYOUTS: Record<string, PickLayoutDef> = {
  pick: {
    ringPos: [0.19, 0.31, 0.37, 0.43, 0.51, 0.54, 0.60, 0.68, 0.71, 0.77, 0.92, 0.95, 1.0],
    slots: { nowPlanets: [6, 7], mountainTick: [7, 8], mountain: [8, 9], gods: [9, 10], degreeTick: [10, 11] },
    markBands: [[4, 5], [7, 8], [10, 11]],
  },
  compass: {
    ringPos: [0.19, 0.31, 0.37, 0.43, 0.51, 0.54, 0.60, 0.66, 0.72, 0.75, 0.83, 0.86, 0.92, 0.95, 1.0],
    slots: { nowPlanets: [9, 10], mountain: [7, 8], compassRing: [11, 12], degreeTick: [12, 13] },
    markBands: [[4, 5], [10, 11], [13, 14]],
  },
  fixstar: {
    ringPos: [0.16, 0.28, 0.34, 0.40, 0.48, 0.50, 0.56, 0.58, 0.72, 0.78, 0.80, 0.93, 0.95, 1.0],
    slots: { nowPlanets: [10, 11], mountain: [8, 9], starRing: [7, 8], degreeTick: [11, 12] },
    markBands: [[4, 5], [7, 8], [12, 13]],
  },
};

export function pickLayoutMode(ele?: { showFixstar?: unknown } | null): string {
  if (ele && ele.showFixstar === true) {
    return 'fixstar';
  }
  return 'pick';
}

export const COMPASS_STELLAR: [string, number][] = [
  ['娄', 16], ['胃', 29], ['昴', 44], ['毕', 55], ['觜', 70.5], ['参', 71], ['井', 80],
  ['鬼', 110], ['柳', 113], ['星', 126], ['张', 133], ['翼', 150], ['轸', 170],
  ['角', 189], ['亢', 201], ['氐', 211], ['房', 227], ['心', 233], ['尾', 239], ['箕', 256],
  ['斗', 266], ['牛', 288], ['女', 295], ['虚', 306], ['危', 315], ['室', 331], ['壁', 349], ['奎', 358],
];
