/**
 * Bespoke Horological Engraved Aspect & Motion Vector Library (Single Source of Truth).
 *
 * Geometry: unified 24x24 optical grid ([2.4, 21.6] safe frame), closed sculpted
 * variable-width silhouettes (fillRule = "evenodd"), zero runtime font dependency.
 */

export type AspectGlyphCategory = "major" | "minor" | "declination";

export type AspectGlyphId =
  | "0"
  | "30"
  | "45"
  | "60"
  | "72"
  | "90"
  | "120"
  | "135"
  | "144"
  | "150"
  | "180"
  | "parallel"
  | "contraparallel";

export type MotionGlyphId = "retrograde" | "stationary" | "direct";

export interface AspectGlyphSpec {
  readonly id: AspectGlyphId;
  readonly degree: number | null;
  readonly zh: string;
  readonly zhShort: string;
  readonly en: string;
  readonly category: AspectGlyphCategory;
  readonly unicode: string;
  readonly legacyKey: string;
  readonly viewBox: "0 0 24 24";
  readonly fillRule: "evenodd";
  readonly paths: readonly string[];
}

export interface MotionGlyphSpec {
  readonly id: MotionGlyphId;
  readonly zh: string;
  readonly abbr: string;
  readonly unicode: string;
  readonly legacyKey: string;
  readonly viewBox: "0 0 24 24";
  readonly fillRule: "evenodd";
  readonly paths: readonly string[];
}

export const ASPECT_GLYPH_LIST: readonly AspectGlyphSpec[] = [
  {
    id: "0",
    degree: 0,
    zh: "合相",
    zhShort: "合",
    en: "Conjunction",
    category: "major",
    unicode: "☌",
    legacyKey: "M",
    viewBox: "0 0 24 24",
    fillRule: "evenodd",
    paths: [
      "M13.65 15.20L13.41 16.70L13.12 17.40L12.23 18.63L11.00 19.52L10.30 19.81L8.80 20.05L7.30 19.81L6.60 19.52L5.37 18.63L4.48 17.40L4.19 16.70L3.95 15.20L4.19 13.70L4.48 13.00L5.37 11.77L6.60 10.88L8.04 10.41L8.80 10.35L10.30 10.59L11.00 10.88L12.23 11.77L13.12 13.00L13.41 13.70Z M11.85 15.20L11.70 14.16L11.52 13.68L10.96 12.83L10.18 12.22L9.74 12.01L8.80 11.85L7.86 12.01L7.42 12.22L6.64 12.83L6.08 13.68L5.90 14.16L5.75 15.20L5.90 16.24L6.08 16.72L6.64 17.57L7.42 18.18L7.86 18.39L8.80 18.55L9.74 18.39L10.18 18.18L10.96 17.57L11.52 16.72L11.70 16.24Z",
      "M12.61 12.61L18.69 6.53L20.31 5.11L18.89 3.69L17.47 5.31L11.39 11.39Z",
    ],
  },
  {
    id: "30",
    degree: 30,
    zh: "半六合",
    zhShort: "半六合",
    en: "Semi-Sextile",
    category: "minor",
    unicode: "⚺",
    legacyKey: "N",
    viewBox: "0 0 24 24",
    fillRule: "evenodd",
    paths: [
      "M4.60 17.35L7.56 17.22L16.44 17.22L19.40 17.35L19.40 15.45L16.44 15.58L7.56 15.58L4.60 15.45Z",
      "M12.84 16.40L12.84 8.40L12.97 6.40L11.03 6.40L11.16 8.40L11.16 16.40Z",
      "M12.59 15.89L7.63 10.13L6.49 8.61L5.11 9.79L6.45 11.15L11.41 16.91Z",
      "M12.59 16.91L17.55 11.15L18.89 9.79L17.51 8.61L16.37 10.13L11.41 15.89Z",
    ],
  },
  {
    id: "45",
    degree: 45,
    zh: "半刑",
    zhShort: "半刑",
    en: "Semi-Square",
    category: "minor",
    unicode: "∠",
    legacyKey: "O",
    viewBox: "0 0 24 24",
    fillRule: "evenodd",
    paths: [
      "M17.88 4.68L15.30 7.46L4.58 18.18L5.82 19.42L16.54 8.70L19.32 6.12Z",
      "M5.20 19.66L16.40 19.66L19.20 19.80L19.20 17.80L16.40 17.94L5.20 17.94Z",
    ],
  },
  {
    id: "60",
    degree: 60,
    zh: "六合",
    zhShort: "六合",
    en: "Sextile",
    category: "major",
    unicode: "⚹",
    legacyKey: "P",
    viewBox: "0 0 24 24",
    fillRule: "evenodd",
    paths: [
      "M11.05 4.00L11.18 7.20L11.18 16.80L11.05 20.00L12.95 20.00L12.82 16.80L12.82 7.20L12.95 4.00Z",
      "M4.63 8.80L6.07 9.51L14.36 14.29L18.43 16.80L19.37 15.20L17.93 14.49L13.78 12.11L6.89 8.09L5.57 7.20Z",
      "M18.43 7.20L15.74 8.91L7.46 13.71L4.63 15.20L5.57 16.80L8.26 15.09L16.54 10.29L19.37 8.80Z",
    ],
  },
  {
    id: "72",
    degree: 72,
    zh: "五分相",
    zhShort: "五分",
    en: "Quintile",
    category: "minor",
    unicode: "Q",
    legacyKey: "",
    viewBox: "0 0 24 24",
    fillRule: "evenodd",
    paths: [
      "M18.35 11.40L18.27 12.41L18.05 13.39L17.68 14.33L17.18 15.20L16.55 15.99L15.81 16.68L14.98 17.25L14.07 17.68L13.10 17.98L12.10 18.13L11.10 18.13L10.10 17.98L9.13 17.68L8.23 17.25L7.39 16.68L6.65 15.99L6.02 15.20L5.52 14.33L5.15 13.39L4.93 12.41L4.85 11.40L4.93 10.39L5.15 9.41L5.52 8.47L6.02 7.60L6.65 6.81L7.39 6.12L8.22 5.55L9.13 5.12L10.10 4.82L11.10 4.67L12.10 4.67L13.10 4.82L14.07 5.12L14.97 5.55L15.81 6.12L16.55 6.81L17.18 7.60L17.68 8.47L18.05 9.41L18.27 10.39Z M16.35 11.40L16.14 9.85L15.88 9.12L15.08 7.83L13.97 6.85L13.34 6.51L11.95 6.16L10.54 6.28L9.86 6.51L8.64 7.30L8.12 7.83L7.32 9.12L7.06 9.85L6.85 11.40L7.06 12.95L7.32 13.68L8.12 14.97L9.22 15.95L9.86 16.29L11.25 16.64L12.66 16.52L13.34 16.29L14.56 15.50L15.52 14.36L15.88 13.68L16.14 12.95Z",
      "M12.19 14.98L13.24 16.75L13.98 17.77L15.19 19.03L16.06 19.67L17.47 20.31L18.46 20.47L19.93 20.31L20.26 20.15L20.48 19.85L20.51 19.47L20.35 19.14L20.05 18.92L18.94 18.94L18.29 18.84L17.65 18.60L16.68 17.98L15.30 16.65L13.14 13.96L12.77 13.88L12.42 13.99L12.16 14.26L12.08 14.63Z",
    ],
  },
  {
    id: "90",
    degree: 90,
    zh: "刑相",
    zhShort: "刑",
    en: "Square",
    category: "major",
    unicode: "□",
    legacyKey: "R",
    viewBox: "0 0 24 24",
    fillRule: "evenodd",
    paths: [
      "M5.00 5.00L19.00 5.00L19.00 19.00L5.00 19.00Z M6.95 17.05L17.05 17.05L17.05 6.95L6.95 6.95Z",
    ],
  },
  {
    id: "120",
    degree: 120,
    zh: "拱相",
    zhShort: "拱",
    en: "Trine",
    category: "major",
    unicode: "△",
    legacyKey: "S",
    viewBox: "0 0 24 24",
    fillRule: "evenodd",
    paths: [
      "M12.00 3.80L20.20 18.40L3.80 18.40Z M7.10 16.45L16.90 16.45L12.00 7.60Z",
    ],
  },
  {
    id: "135",
    degree: 135,
    zh: "补八分",
    zhShort: "补八分",
    en: "Sesquiquadrate",
    category: "minor",
    unicode: "⚼",
    legacyKey: "T",
    viewBox: "0 0 24 24",
    fillRule: "evenodd",
    paths: [
      "M8.40 4.20L15.60 4.20L15.60 11.40L8.40 11.40Z M10.10 9.70L13.90 9.70L13.90 5.90L10.10 5.90Z",
      "M11.21 11.61L4.61 18.21L5.79 19.39L12.39 12.79Z",
      "M5.20 19.64L16.24 19.64L19.00 19.77L19.00 17.83L16.24 17.96L5.20 17.96Z",
    ],
  },
  {
    id: "144",
    degree: 144,
    zh: "倍五分",
    zhShort: "倍五分",
    en: "Biquintile",
    category: "minor",
    unicode: "bQ",
    legacyKey: "",
    viewBox: "0 0 24 24",
    fillRule: "evenodd",
    paths: [
      "M3.25 5.40L3.38 7.76L3.38 14.84L3.25 17.20L5.15 17.20L5.02 14.84L5.02 7.76L5.15 5.40Z",
      "M4.19 11.15L5.58 11.32L6.54 11.78L6.90 12.07L7.37 12.73L7.62 13.80L7.37 14.87L6.90 15.53L6.54 15.82L5.58 16.28L4.19 16.45L4.21 17.55L5.85 17.44L7.23 16.96L8.29 16.13L8.95 15.03L9.12 14.42L9.12 13.18L8.67 11.99L7.80 11.02L7.23 10.64L5.85 10.16L4.21 10.05Z",
      "M20.05 12.00L19.98 12.81L19.77 13.59L19.43 14.32L18.96 14.99L18.39 15.56L17.73 16.03L16.99 16.37L16.21 16.58L15.40 16.65L14.59 16.58L13.81 16.37L13.08 16.03L12.41 15.56L11.84 14.99L11.37 14.33L11.03 13.59L10.82 12.81L10.75 12.00L10.82 11.19L11.03 10.41L11.37 9.67L11.84 9.01L12.41 8.44L13.07 7.97L13.81 7.63L14.59 7.42L15.40 7.35L16.21 7.42L16.99 7.63L17.72 7.97L18.39 8.44L18.96 9.01L19.43 9.68L19.77 10.41L19.98 11.19Z M18.55 12.00L18.36 10.82L17.81 9.78L16.98 9.01L16.48 8.76L15.40 8.55L14.32 8.76L13.38 9.36L12.67 10.27L12.44 10.82L12.25 12.00L12.44 13.18L12.99 14.22L13.82 14.99L14.85 15.40L15.40 15.45L16.48 15.24L17.42 14.64L18.13 13.72L18.36 13.18Z",
      "M15.64 14.51L17.01 16.78L17.70 17.66L18.42 18.36L19.62 19.00L20.51 19.09L21.20 18.90L21.40 18.63L21.43 18.30L21.30 18.00L21.03 17.80L20.19 17.81L19.73 17.68L18.94 17.11L18.05 16.05L16.53 13.65L16.21 13.56L15.89 13.64L15.65 13.87L15.56 14.19Z",
    ],
  },
  {
    id: "150",
    degree: 150,
    zh: "梅花相",
    zhShort: "梅花",
    en: "Quincunx",
    category: "minor",
    unicode: "⚻",
    legacyKey: "V",
    viewBox: "0 0 24 24",
    fillRule: "evenodd",
    paths: [
      "M4.60 8.55L7.56 8.42L16.44 8.42L19.40 8.55L19.40 6.65L16.44 6.78L7.56 6.78L4.60 6.65Z",
      "M11.16 7.60L11.16 15.60L11.03 17.60L12.97 17.60L12.84 15.60L12.84 7.60Z",
      "M11.41 7.09L6.45 12.85L5.11 14.21L6.49 15.39L7.63 13.87L12.59 8.11Z",
      "M11.41 8.11L16.37 13.87L17.51 15.39L18.89 14.21L17.55 12.85L12.59 7.09Z",
    ],
  },
  {
    id: "180",
    degree: 180,
    zh: "冲相",
    zhShort: "冲",
    en: "Opposition",
    category: "major",
    unicode: "☍",
    legacyKey: "W",
    viewBox: "0 0 24 24",
    fillRule: "evenodd",
    paths: [
      "M10.75 17.10L10.52 18.42L9.85 19.57L8.83 20.43L8.22 20.72L6.90 20.95L5.58 20.72L4.43 20.05L3.95 19.57L3.28 18.42L3.05 17.10L3.28 15.78L3.57 15.18L4.43 14.15L5.58 13.48L6.90 13.25L8.22 13.48L9.37 14.15L10.23 15.18L10.52 15.78Z M9.15 17.10L9.01 16.26L8.62 15.53L8.03 14.98L7.67 14.80L6.90 14.65L6.13 14.80L5.45 15.22L4.95 15.88L4.79 16.26L4.65 17.10L4.79 17.94L5.18 18.67L5.77 19.22L6.13 19.40L6.90 19.55L7.67 19.40L8.02 19.22L8.62 18.67L9.01 17.94Z",
      "M20.95 6.90L20.72 8.22L20.05 9.37L19.03 10.23L18.42 10.52L17.10 10.75L15.78 10.52L15.18 10.23L14.15 9.37L13.48 8.22L13.25 6.90L13.48 5.58L14.15 4.43L15.17 3.57L15.78 3.28L17.10 3.05L18.42 3.28L19.02 3.57L20.05 4.43L20.72 5.58Z M19.35 6.90L19.21 6.06L18.82 5.33L18.55 5.02L17.87 4.60L17.10 4.45L16.33 4.60L15.65 5.02L15.15 5.67L14.99 6.06L14.85 6.90L14.99 7.74L15.38 8.47L15.98 9.02L16.33 9.20L17.10 9.35L17.87 9.20L18.55 8.78L19.05 8.12L19.21 7.74Z",
      "M9.99 15.19L15.19 9.99L14.01 8.81L8.81 14.01Z",
    ],
  },
  {
    id: "parallel",
    degree: null,
    zh: "平行",
    zhShort: "平行",
    en: "Parallel",
    category: "declination",
    unicode: "∥",
    legacyKey: "",
    viewBox: "0 0 24 24",
    fillRule: "evenodd",
    paths: [
      "M7.78 4.20L7.92 7.32L7.92 16.68L7.78 19.80L9.82 19.80L9.68 16.68L9.68 7.32L9.82 4.20Z",
      "M14.18 4.20L14.32 7.32L14.32 16.68L14.18 19.80L16.22 19.80L16.08 16.68L16.08 7.32L16.22 4.20Z",
    ],
  },
  {
    id: "contraparallel",
    degree: null,
    zh: "反平行",
    zhShort: "反平行",
    en: "Contra-Parallel",
    category: "declination",
    unicode: "∦",
    legacyKey: "",
    viewBox: "0 0 24 24",
    fillRule: "evenodd",
    paths: [
      "M7.83 4.20L7.96 7.32L7.96 16.68L7.83 19.80L9.77 19.80L9.64 16.68L9.64 7.32L9.77 4.20Z",
      "M14.23 4.20L14.36 7.32L14.36 16.68L14.23 19.80L16.17 19.80L16.04 16.68L16.04 7.32L16.17 4.20Z",
      "M5.16 18.17L6.57 17.00L9.52 14.82L18.41 8.36L19.96 7.37L18.84 5.83L15.96 8.10L7.08 14.58L4.04 16.63Z",
    ],
  },
] as const;

export const ASPECT_GLYPH_MAP: Readonly<Record<AspectGlyphId, AspectGlyphSpec>> = {
  "0": ASPECT_GLYPH_LIST[0],
  "30": ASPECT_GLYPH_LIST[1],
  "45": ASPECT_GLYPH_LIST[2],
  "60": ASPECT_GLYPH_LIST[3],
  "72": ASPECT_GLYPH_LIST[4],
  "90": ASPECT_GLYPH_LIST[5],
  "120": ASPECT_GLYPH_LIST[6],
  "135": ASPECT_GLYPH_LIST[7],
  "144": ASPECT_GLYPH_LIST[8],
  "150": ASPECT_GLYPH_LIST[9],
  "180": ASPECT_GLYPH_LIST[10],
  "parallel": ASPECT_GLYPH_LIST[11],
  "contraparallel": ASPECT_GLYPH_LIST[12],
};

const LEGACY_ASPECT_KEY_INDEX: Readonly<Record<string, number>> = {
  "M": 0, "N": 1, "O": 2, "P": 3, "R": 5, "S": 6, "T": 7, "V": 9, "W": 10,
};

const ASPECT_DEGREE_INDEX: Readonly<Record<number, number>> = {
  0: 0, 30: 1, 45: 2, 60: 3, 72: 4, 90: 5, 120: 6, 135: 7, 144: 8, 150: 9, 180: 10,
};

const ASPECT_ALIAS_INDEX: Readonly<Record<string, number>> = {
  "0": 0,
  "0°": 0,
  "asp0": 0,
  "conjunction": 0,
  "conj": 0,
  "合": 0,
  "合相": 0,
  "会": 0,
  "會": 0,
  "☌": 0,
  "30": 1,
  "30°": 1,
  "asp30": 1,
  "semisextile": 1,
  "semi-sextile": 1,
  "半六合": 1,
  "⚺": 1,
  "45": 2,
  "45°": 2,
  "asp45": 2,
  "semisquare": 2,
  "semi-square": 2,
  "octile": 2,
  "半刑": 2,
  "八分": 2,
  "∠": 2,
  "60": 3,
  "60°": 3,
  "asp60": 3,
  "sextile": 3,
  "sext": 3,
  "六合": 3,
  "⚹": 3,
  "*": 3,
  "72": 4,
  "72°": 4,
  "asp72": 4,
  "quintile": 4,
  "五分": 4,
  "五分相": 4,
  "q": 4,
  "90": 5,
  "90°": 5,
  "asp90": 5,
  "square": 5,
  "sq": 5,
  "刑": 5,
  "刑相": 5,
  "四分": 5,
  "□": 5,
  "120": 6,
  "120°": 6,
  "asp120": 6,
  "trine": 6,
  "tri": 6,
  "拱": 6,
  "拱相": 6,
  "三分": 6,
  "△": 6,
  "135": 7,
  "135°": 7,
  "asp135": 7,
  "sesquiquadrate": 7,
  "sesquisquare": 7,
  "补八分": 7,
  "補八分": 7,
  "补半刑": 7,
  "⚼": 7,
  "144": 8,
  "144°": 8,
  "asp144": 8,
  "biquintile": 8,
  "倍五分": 8,
  "倍五分相": 8,
  "bq": 8,
  "150": 9,
  "150°": 9,
  "asp150": 9,
  "quincunx": 9,
  "inconjunct": 9,
  "梅花": 9,
  "梅花相": 9,
  "补十二分": 9,
  "⚻": 9,
  "180": 10,
  "180°": 10,
  "asp180": 10,
  "opposition": 10,
  "opp": 10,
  "冲": 10,
  "衝": 10,
  "冲相": 10,
  "对冲": 10,
  "對衝": 10,
  "☍": 10,
  "parallel": 11,
  "par": 11,
  "平行": 11,
  "赤纬平行": 11,
  "∥": 11,
  "contraparallel": 12,
  "contra-parallel": 12,
  "cpar": 12,
  "反平行": 12,
  "赤纬反平行": 12,
  "∦": 12,
};

export const MOTION_GLYPH_MAP: Readonly<Record<MotionGlyphId, MotionGlyphSpec>> = {
  retrograde: {
    id: "retrograde",
    zh: "逆行",
    abbr: "Rx",
    unicode: "℞",
    legacyKey: "Z",
    viewBox: "0 0 24 24",
    fillRule: "evenodd",
    paths: [
      "M5.31 4.80L5.46 7.52L5.46 15.68L5.31 18.40L7.49 18.40L7.34 15.68L7.34 7.52L7.49 4.80Z",
      "M4.60 5.45L5.28 5.36L8.00 5.45L8.00 4.15L7.32 4.24L4.60 4.15Z",
      "M4.60 19.05L5.36 18.96L8.40 19.05L8.40 17.75L7.64 17.84L4.60 17.75Z",
      "M6.41 5.78L8.35 5.87L9.16 6.02L10.48 6.48L10.98 6.77L11.67 7.40L12.00 8.00L12.08 8.52L11.99 9.06L11.66 9.67L10.96 10.32L10.46 10.62L9.15 11.11L8.34 11.28L6.39 11.42L6.41 12.58L8.50 12.52L10.28 12.19L11.05 11.93L12.35 11.24L13.31 10.31L13.85 9.15L13.92 8.52L13.85 7.90L13.30 6.75L12.34 5.83L11.72 5.47L10.26 4.93L8.48 4.64L7.47 4.60L6.39 4.62Z",
      "M9.96 12.44L16.20 18.68L17.66 20.34L19.14 18.86L17.48 17.40L11.24 11.16Z",
      "M13.03 20.05L14.80 18.16L18.53 14.57L19.23 14.05L17.97 12.75L17.43 13.43L15.58 15.24L12.47 18.23L11.77 18.75Z",
    ],
  },
  stationary: {
    id: "stationary",
    zh: "留驻",
    abbr: "S",
    unicode: "S",
    legacyKey: "",
    viewBox: "0 0 24 24",
    fillRule: "evenodd",
    paths: [
      "M17.53 7.00L17.40 6.44L17.06 5.84L16.59 5.37L15.44 4.74L13.42 4.32L11.97 4.33L10.54 4.58L8.57 5.32L7.43 6.13L6.98 6.69L6.65 7.38L6.48 8.15L6.50 8.85L6.72 9.51L7.08 10.07L7.54 10.53L8.61 11.27L13.05 13.26L14.66 14.16L15.60 15.09L15.88 15.95L15.79 16.68L15.62 17.03L14.95 17.71L14.47 17.99L13.89 18.15L11.96 18.32L10.05 18.06L9.01 17.66L8.61 17.41L8.11 16.90L7.67 15.93L7.24 15.68L6.75 15.68L6.33 15.93L6.08 16.36L6.08 16.85L6.25 17.43L6.62 18.04L7.12 18.52L7.70 18.89L9.01 19.40L10.47 19.65L11.99 19.68L14.20 19.26L15.53 18.75L16.71 18.01L17.19 17.47L17.54 16.81L17.72 16.05L17.70 15.31L17.50 14.62L17.15 14.02L16.18 13.08L15.02 12.36L11.14 10.64L9.51 9.79L8.57 8.93L8.36 8.49L8.34 7.83L8.59 7.07L9.22 6.38L10.20 5.87L11.41 5.69L13.25 5.77L14.77 6.26L15.38 6.72L15.90 7.84L16.31 8.10L16.80 8.13L17.24 7.90L17.50 7.49Z",
    ],
  },
  direct: {
    id: "direct",
    zh: "顺行",
    abbr: "D",
    unicode: "D",
    legacyKey: "",
    viewBox: "0 0 24 24",
    fillRule: "evenodd",
    paths: [
      "M5.49 5.00L5.64 7.80L5.64 16.20L5.49 19.00L7.71 19.00L7.56 16.20L7.56 7.80L7.71 5.00Z",
      "M4.80 5.65L5.48 5.56L8.20 5.65L8.20 4.35L7.52 4.44L4.80 4.35Z",
      "M4.80 19.65L5.48 19.56L8.20 19.65L8.20 18.35L7.52 18.44L4.80 18.35Z",
      "M6.59 5.98L7.83 6.01L9.94 6.38L10.84 6.69L12.34 7.50L13.45 8.50L14.21 9.62L14.65 10.79L14.79 12.00L14.65 13.21L14.21 14.38L13.45 15.50L12.94 16.01L11.64 16.93L9.94 17.62L7.83 17.99L6.59 18.02L6.61 19.18L9.12 19.10L10.26 18.92L12.29 18.27L13.18 17.82L14.69 16.68L15.29 16.01L16.19 14.50L16.48 13.69L16.71 12.00L16.48 10.31L16.19 9.50L15.29 7.99L13.98 6.71L12.29 5.73L11.32 5.36L9.12 4.90L6.61 4.82Z",
    ],
  },
} as const;

const MOTION_ALIAS_MAP: Readonly<Record<string, MotionGlyphId>> = {
  "retrograde": "retrograde",
  "retro": "retrograde",
  "rx": "retrograde",
  "r": "retrograde",
  "逆": "retrograde",
  "逆行": "retrograde",
  "℞": "retrograde",
  "stationary": "stationary",
  "station": "stationary",
  "stat": "stationary",
  "sr": "stationary",
  "sd": "stationary",
  "留": "stationary",
  "留驻": "stationary",
  "留駐": "stationary",
  "direct": "direct",
  "dir": "direct",
  "顺": "direct",
  "順": "direct",
  "顺行": "direct",
  "順行": "direct",
};

export function resolveAspectGlyph(
  input: number | string | AspectGlyphId | null | undefined,
): AspectGlyphSpec | null {
  if (input === null || input === undefined) return null;
  if (typeof input === "number") {
    if (!Number.isFinite(input)) return null;
    const rounded = Math.round(Math.abs(input));
    return rounded in ASPECT_DEGREE_INDEX ? ASPECT_GLYPH_LIST[ASPECT_DEGREE_INDEX[rounded]] : null;
  }
  const cleaned = input.replace(/[\uFE0E\uFE0F]/g, "").trim();
  if (!cleaned) return null;
  if (cleaned.length === 1 && cleaned in LEGACY_ASPECT_KEY_INDEX) {
    return ASPECT_GLYPH_LIST[LEGACY_ASPECT_KEY_INDEX[cleaned]];
  }
  const lower = cleaned.toLowerCase();
  if (lower in ASPECT_ALIAS_INDEX) {
    return ASPECT_GLYPH_LIST[ASPECT_ALIAS_INDEX[lower]];
  }
  return null;
}

export function resolveMotionGlyph(
  input: string | MotionGlyphId | null | undefined,
): MotionGlyphSpec | null {
  if (typeof input !== "string") return null;
  const cleaned = input.replace(/[\uFE0E\uFE0F]/g, "").trim();
  if (!cleaned) return null;
  if (cleaned === "Z") return MOTION_GLYPH_MAP.retrograde;
  if (cleaned === "S") return MOTION_GLYPH_MAP.stationary;
  if (cleaned === "D") return MOTION_GLYPH_MAP.direct;
  const lower = cleaned.toLowerCase();
  if (lower in MOTION_ALIAS_MAP) {
    return MOTION_GLYPH_MAP[MOTION_ALIAS_MAP[lower]];
  }
  return null;
}
