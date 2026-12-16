/**
 * 全站高定天文与炼金符号矢量单一真源 — 连续天文月相几何引擎 & 铜版斜角炼金五元素
 *
 * 设计规范：
 * - 零外部运行时依赖（纯 TypeScript 数学与常量），供 Web / Tauri / 官网 / 测试共用。
 * - 炼金五元素（Fire / Water / Air / Earth / Spirit）采用 24×24 铜版微斜角闭环路径（even-odd 镂空），
 *   与行星、相位、十二星座矢量符号保持一致的制表雕刻笔韵。
 * - 月相引擎支持 0°–360° 连续日月黄经差（elongation）精确球面明暗界线（Lambertian terminator），
 *   并内置传统农历月相名（朔/既生霸/上弦/望/既望/下弦/残月/晦）、八相名与 Emoji 别名解析。
 */

export type AlchemicalElementId = "fire" | "water" | "air" | "earth" | "spirit";

export interface ElementGlyphSpec {
  readonly id: AlchemicalElementId;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly symbol: string;
  /** 24×24 坐标空间内的实心雕刻多边形路径（fill-rule="evenodd"） */
  readonly paths: readonly string[];
}

export const ELEMENT_GLYPH_LIST: readonly ElementGlyphSpec[] = [
  {
    id: "fire",
    nameZh: "火",
    nameEn: "Fire",
    symbol: "🜂",
    paths: [
      "M12.00 3.20L20.60 19.00L3.40 19.00Z M6.65 16.75L16.85 16.75L12.15 7.10Z",
    ],
  },
  {
    id: "water",
    nameZh: "水",
    nameEn: "Water",
    symbol: "🜄",
    paths: [
      "M12.00 20.80L20.60 5.00L3.40 5.00Z M6.65 7.25L16.85 7.25L12.15 16.90Z",
    ],
  },
  {
    id: "air",
    nameZh: "风",
    nameEn: "Air",
    symbol: "🜁",
    paths: [
      "M12.00 3.20L20.60 19.00L3.40 19.00Z M6.65 16.75L16.85 16.75L12.15 7.10Z",
      "M4.80 10.40L7.68 10.28L16.32 10.28L19.20 10.40L19.20 8.60L16.32 8.72L7.68 8.72L4.80 8.60Z",
    ],
  },
  {
    id: "earth",
    nameZh: "土",
    nameEn: "Earth",
    symbol: "🜃",
    paths: [
      "M12.00 20.80L20.60 5.00L3.40 5.00Z M6.65 7.25L16.85 7.25L12.15 16.90Z",
      "M4.80 15.40L7.68 15.28L16.32 15.28L19.20 15.40L19.20 13.60L16.32 13.72L7.68 13.72L4.80 13.60Z",
    ],
  },
  {
    id: "spirit",
    nameZh: "以太",
    nameEn: "Spirit",
    symbol: "✦",
    paths: [
      "M12.00 3.10L13.80 10.20L20.90 12.00L13.80 13.80L12.00 20.90L10.20 13.80L3.10 12.00L10.20 10.20Z",
    ],
  },
] as const;

export const ELEMENT_GLYPH_MAP: Readonly<Record<AlchemicalElementId, ElementGlyphSpec>> =
  Object.freeze(
    ELEMENT_GLYPH_LIST.reduce((acc, item) => {
      acc[item.id] = item;
      return acc;
    }, {} as Record<AlchemicalElementId, ElementGlyphSpec>),
  );

const ELEMENT_ALIASES: Readonly<Record<string, AlchemicalElementId>> = Object.freeze({
  fire: "fire",
  "火": "fire",
  "火元素": "fire",
  wands: "fire",
  wand: "fire",
  clubs: "fire",
  "权杖": "fire",
  "🜂": "fire",

  water: "water",
  "水": "water",
  "水元素": "water",
  cups: "water",
  cup: "water",
  hearts: "water",
  "圣杯": "water",
  "🜄": "water",

  air: "air",
  "风": "air",
  "風": "air",
  "风元素": "air",
  "氣": "air",
  swords: "air",
  sword: "air",
  spades: "air",
  "宝剑": "air",
  "🜁": "air",

  earth: "earth",
  "土": "earth",
  "土元素": "earth",
  pentacles: "earth",
  pentacle: "earth",
  disks: "earth",
  disk: "earth",
  coins: "earth",
  diamonds: "earth",
  "星币": "earth",
  "钱币": "earth",
  "🜃": "earth",

  spirit: "spirit",
  aether: "spirit",
  ether: "spirit",
  quintessence: "spirit",
  "以太": "spirit",
  "灵": "spirit",
  "靈": "spirit",
  "✦": "spirit",
});

export function resolveElementGlyph(
  input: string | null | undefined,
): ElementGlyphSpec | null {
  if (input == null) return null;
  const raw = String(input).trim();
  if (!raw) return null;
  const direct = ELEMENT_ALIASES[raw] ?? ELEMENT_ALIASES[raw.toLowerCase()];
  if (direct) return ELEMENT_GLYPH_MAP[direct];
  return null;
}

/* ==========================================================================
   连续天文月相引擎（Northern Hemisphere 球面明暗界线）
   ========================================================================== */

export type MoonPhaseId =
  | "new"
  | "waxing_crescent"
  | "first_quarter"
  | "waxing_gibbous"
  | "full"
  | "waning_gibbous"
  | "last_quarter"
  | "waning_crescent";

export interface MoonPhaseSpec {
  readonly id: MoonPhaseId;
  readonly nameZh: string;
  readonly nameEn: string;
  /** 该月相的代表日月黄经差（度，0°=朔，90°=上弦，180°=望，270°=下弦） */
  readonly representativeElongation: number;
  readonly sectorStart: number;
  readonly sectorEnd: number;
}

export const MOON_PHASE_LIST: readonly MoonPhaseSpec[] = [
  {
    id: "new",
    nameZh: "新月",
    nameEn: "New Moon",
    representativeElongation: 0,
    sectorStart: 0,
    sectorEnd: 45,
  },
  {
    id: "waxing_crescent",
    nameZh: "蛾眉月",
    nameEn: "Waxing Crescent",
    representativeElongation: 45,
    sectorStart: 45,
    sectorEnd: 90,
  },
  {
    id: "first_quarter",
    nameZh: "上弦月",
    nameEn: "First Quarter",
    representativeElongation: 90,
    sectorStart: 90,
    sectorEnd: 135,
  },
  {
    id: "waxing_gibbous",
    nameZh: "盈凸月",
    nameEn: "Waxing Gibbous",
    representativeElongation: 135,
    sectorStart: 135,
    sectorEnd: 180,
  },
  {
    id: "full",
    nameZh: "满月",
    nameEn: "Full Moon",
    representativeElongation: 180,
    sectorStart: 180,
    sectorEnd: 225,
  },
  {
    id: "waning_gibbous",
    nameZh: "亏凸月",
    nameEn: "Waning Gibbous",
    representativeElongation: 225,
    sectorStart: 225,
    sectorEnd: 270,
  },
  {
    id: "last_quarter",
    nameZh: "下弦月",
    nameEn: "Last Quarter",
    representativeElongation: 270,
    sectorStart: 270,
    sectorEnd: 315,
  },
  {
    id: "waning_crescent",
    nameZh: "残月",
    nameEn: "Waning Crescent",
    representativeElongation: 315,
    sectorStart: 315,
    sectorEnd: 360,
  },
] as const;

const MOON_PHASE_MAP: Readonly<Record<MoonPhaseId, MoonPhaseSpec>> =
  Object.freeze(
    MOON_PHASE_LIST.reduce((acc, item) => {
      acc[item.id] = item;
      return acc;
    }, {} as Record<MoonPhaseId, MoonPhaseSpec>),
  );

interface MoonPhaseAliasResolution {
  readonly spec: MoonPhaseSpec;
  readonly elongation: number;
}

const MOON_PHASE_ALIASES: Readonly<
  Record<string, { id: MoonPhaseId; elongation?: number }>
> = Object.freeze({
  // 0° 朔 / 新月
  new: { id: "new", elongation: 0 },
  new_moon: { id: "new", elongation: 0 },
  "new moon": { id: "new", elongation: 0 },
  "新月": { id: "new", elongation: 0 },
  "朔": { id: "new", elongation: 0 },
  "朔月": { id: "new", elongation: 0 },
  "既朔": { id: "new", elongation: 14 },
  "既朔月": { id: "new", elongation: 14 },
  "🌑": { id: "new", elongation: 0 },

  // 45° 蛾眉月 / 新月后
  waxing_crescent: { id: "waxing_crescent", elongation: 45 },
  "waxing crescent": { id: "waxing_crescent", elongation: 45 },
  crescent: { id: "waxing_crescent", elongation: 45 },
  "蛾眉月": { id: "waxing_crescent", elongation: 45 },
  "峨眉月": { id: "waxing_crescent", elongation: 45 },
  "蛾眉新": { id: "waxing_crescent", elongation: 36 },
  "蛾眉新月": { id: "waxing_crescent", elongation: 40 },
  "蛾眉": { id: "waxing_crescent", elongation: 60 },
  "夕": { id: "waxing_crescent", elongation: 72 },
  "眉月": { id: "waxing_crescent", elongation: 45 },
  "新月后": { id: "waxing_crescent", elongation: 50 },
  "既生霸": { id: "waxing_crescent", elongation: 52 },
  "🌒": { id: "waxing_crescent", elongation: 45 },

  // 90° 上弦
  first_quarter: { id: "first_quarter", elongation: 90 },
  "first quarter": { id: "first_quarter", elongation: 90 },
  firstquarter: { id: "first_quarter", elongation: 90 },
  "上弦": { id: "first_quarter", elongation: 90 },
  "上弦月": { id: "first_quarter", elongation: 90 },
  "九夜": { id: "first_quarter", elongation: 108 },
  "宵": { id: "first_quarter", elongation: 120 },
  "🌓": { id: "first_quarter", elongation: 90 },

  // 135° 盈凸月
  waxing_gibbous: { id: "waxing_gibbous", elongation: 135 },
  "waxing gibbous": { id: "waxing_gibbous", elongation: 135 },
  gibbous: { id: "waxing_gibbous", elongation: 135 },
  "盈凸月": { id: "waxing_gibbous", elongation: 135 },
  "渐盈凸": { id: "waxing_gibbous", elongation: 144 },
  "渐盈凸月": { id: "waxing_gibbous", elongation: 135 },
  "小望": { id: "waxing_gibbous", elongation: 165 },
  "几望": { id: "waxing_gibbous", elongation: 158 },
  "幾望": { id: "waxing_gibbous", elongation: 158 },
  "既旁生霸": { id: "waxing_gibbous", elongation: 145 },
  "🌔": { id: "waxing_gibbous", elongation: 135 },

  // 180° 望 / 满月
  full: { id: "full", elongation: 180 },
  full_moon: { id: "full", elongation: 180 },
  "full moon": { id: "full", elongation: 180 },
  "满月": { id: "full", elongation: 180 },
  "滿月": { id: "full", elongation: 180 },
  "望": { id: "full", elongation: 180 },
  "望月": { id: "full", elongation: 180 },
  "既望": { id: "full", elongation: 196 },
  "🌕": { id: "full", elongation: 180 },

  // 225° 亏凸月
  waning_gibbous: { id: "waning_gibbous", elongation: 225 },
  "waning gibbous": { id: "waning_gibbous", elongation: 225 },
  disseminating: { id: "waning_gibbous", elongation: 225 },
  "亏凸月": { id: "waning_gibbous", elongation: 225 },
  "虧凸月": { id: "waning_gibbous", elongation: 225 },
  "渐亏凸": { id: "waning_gibbous", elongation: 248 },
  "渐亏凸月": { id: "waning_gibbous", elongation: 225 },
  "散播月": { id: "waning_gibbous", elongation: 225 },
  "立待": { id: "waning_gibbous", elongation: 205 },
  "居待": { id: "waning_gibbous", elongation: 215 },
  "寝待": { id: "waning_gibbous", elongation: 228 },
  "更待": { id: "waning_gibbous", elongation: 240 },
  "既生魄": { id: "waning_gibbous", elongation: 220 },
  "🌖": { id: "waning_gibbous", elongation: 225 },

  // 270° 下弦
  last_quarter: { id: "last_quarter", elongation: 270 },
  "last quarter": { id: "last_quarter", elongation: 270 },
  third_quarter: { id: "last_quarter", elongation: 270 },
  "third quarter": { id: "last_quarter", elongation: 270 },
  lastquarter: { id: "last_quarter", elongation: 270 },
  "下弦": { id: "last_quarter", elongation: 270 },
  "下弦月": { id: "last_quarter", elongation: 270 },
  "🌗": { id: "last_quarter", elongation: 270 },

  // 315° 残月 / 有明 / 晦
  waning_crescent: { id: "waning_crescent", elongation: 315 },
  "waning crescent": { id: "waning_crescent", elongation: 315 },
  balsamic: { id: "waning_crescent", elongation: 325 },
  "有明": { id: "waning_crescent", elongation: 294 },
  "蛾眉残": { id: "waning_crescent", elongation: 318 },
  "蛾眉残月": { id: "waning_crescent", elongation: 325 },
  "残": { id: "waning_crescent", elongation: 332 },
  "残月": { id: "waning_crescent", elongation: 315 },
  "殘月": { id: "waning_crescent", elongation: 315 },
  "晓": { id: "waning_crescent", elongation: 342 },
  "晓月": { id: "waning_crescent", elongation: 315 },
  "晦": { id: "waning_crescent", elongation: 348 },
  "晦月": { id: "waning_crescent", elongation: 348 },
  "🌘": { id: "waning_crescent", elongation: 315 },
});

function normalizeElongation(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  return ((deg % 360) + 360) % 360;
}

/**
 * 将连续日月黄经差（0°–360°）映射到八大古典月相之一。
 * 使用以 0°/45°/90°/135°/180°/225°/270°/315° 为中心的 45° 扇区，
 * 使 0° 新月、90° 上弦、180° 满月、270° 下弦精准落在语义中心。
 */
export function moonPhaseFromElongation(deg: number): MoonPhaseSpec {
  const norm = normalizeElongation(deg);
  const idx = Math.floor(((norm + 22.5) % 360) / 45);
  return MOON_PHASE_LIST[idx] ?? MOON_PHASE_LIST[0];
}

export function resolveMoonPhase(
  input: string | number | null | undefined,
): MoonPhaseAliasResolution | null {
  if (input == null) return null;
  if (typeof input === "number") {
    if (!Number.isFinite(input)) return null;
    const norm = normalizeElongation(input);
    return { spec: moonPhaseFromElongation(norm), elongation: norm };
  }
  const raw = String(input).trim();
  if (!raw) return null;
  const hit = MOON_PHASE_ALIASES[raw] ?? MOON_PHASE_ALIASES[raw.toLowerCase()];
  if (hit) {
    const spec = MOON_PHASE_MAP[hit.id];
    return {
      spec,
      elongation: hit.elongation ?? spec.representativeElongation,
    };
  }
  // 兼容带“月”后缀的传统词（如“既望月”、“上弦月”已覆盖，额外容错去掉尾部“月”）
  if (raw.endsWith("月") && raw.length > 1) {
    const trimmed = MOON_PHASE_ALIASES[raw.slice(0, -1)];
    if (trimmed) {
      const spec = MOON_PHASE_MAP[trimmed.id];
      return {
        spec,
        elongation: trimmed.elongation ?? spec.representativeElongation,
      };
    }
  }
  return null;
}

export interface MoonTerminatorGeometry {
  readonly normalizedDeg: number;
  /** 光照比例 [0, 1] */
  readonly illumination: number;
  readonly isNew: boolean;
  readonly isFull: boolean;
  readonly isWaxing: boolean;
  /** 球面投影光照区 SVG path（新月为空字符串，满月为空字符串改由整圆渲染） */
  readonly litPath: string;
}

function fmtCoord(v: number): string {
  return (Math.round(v * 1000) / 1000).toString();
}

/**
 * 精确计算球面投影月相明暗界线路径（北半球天文惯例：盈月亮右侧，亏月亮左侧）。
 *
 * @param elongation 日月黄经差（度，0°=朔，90°=上弦，180°=望，270°=下弦）
 * @param cx 圆心 X
 * @param cy 圆心 Y
 * @param r 月面半径
 */
export function computeMoonTerminator(
  elongation: number,
  cx = 12,
  cy = 12,
  r = 9.2,
): MoonTerminatorGeometry {
  const normalizedDeg = normalizeElongation(elongation);
  const rad = (normalizedDeg * Math.PI) / 180;
  const cosTheta = Math.cos(rad);
  const illumination = (1 - cosTheta) / 2;
  const isWaxing = normalizedDeg > 0 && normalizedDeg < 180;

  if (normalizedDeg < 1.5 || normalizedDeg > 358.5) {
    return {
      normalizedDeg,
      illumination: 0,
      isNew: true,
      isFull: false,
      isWaxing: false,
      litPath: "",
    };
  }

  if (Math.abs(normalizedDeg - 180) < 1.5) {
    return {
      normalizedDeg,
      illumination: 1,
      isNew: false,
      isFull: true,
      isWaxing: false,
      litPath: "",
    };
  }

  const topY = fmtCoord(cy - r);
  const botY = fmtCoord(cy + r);
  const cxS = fmtCoord(cx);
  const rS = fmtCoord(r);
  const rx = Math.abs(cosTheta) * r;
  const rxS = fmtCoord(rx);

  // 盈月（0° < deg < 180°）：外弧沿右侧顺时针 (sweep = 1) 从上极到下极
  // 亏月（180° < deg < 360°）：外弧沿左侧逆时针 (sweep = 0) 从上极到下极
  const outerSweep = isWaxing ? 1 : 0;

  if (rx < 0.08) {
    // 精确弦月（90° / 270°）：直线明暗界线
    return {
      normalizedDeg,
      illumination,
      isNew: false,
      isFull: false,
      isWaxing,
      litPath: `M${cxS} ${topY}A${rS} ${rS} 0 0 ${outerSweep} ${cxS} ${botY}L${cxS} ${topY}Z`,
    };
  }

  // 明暗界线由下极返回上极：
  // - 盈蛾眉 (cos > 0, waxing): 向右凹 (sweep = 0)
  // - 盈凸月 (cos < 0, waxing): 向左凸 (sweep = 1)
  // - 亏凸月 (cos < 0, waning): 向右凸 (sweep = 0)
  // - 亏残月 (cos > 0, waning): 向左凹 (sweep = 1)
  const termSweep = isWaxing ? (cosTheta > 0 ? 0 : 1) : cosTheta > 0 ? 1 : 0;

  return {
    normalizedDeg,
    illumination,
    isNew: false,
    isFull: false,
    isWaxing,
    litPath: `M${cxS} ${topY}A${rS} ${rS} 0 0 ${outerSweep} ${cxS} ${botY}A${rxS} ${rS} 0 0 ${termSweep} ${cxS} ${topY}Z`,
  };
}
