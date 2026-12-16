// ============================================================================
// PC Edition AstroConst & AstroText Exact Font & Glyph Mapping
// Using 'ywastrochart' / 'ywastro' / 'Morinus'
// ============================================================================

export const ZODIAC_GLYPH_FONT = "ywastrochart";

// Zodiac Sign metadata & Elemental Colors (PC Edition CHART_PLANETCOLORWITHSIGN)
// Fire = coral/red (#ff6f58) | Earth = gold/ochre (#d5b052) | Air = cyan (#5bc5e8) | Water = periwinkle blue (#8fa8ff)
export const ZODIAC_SIGNS = [
  { id: "Aries", zh: "白羊", glyph: "a", sym: "♈", color: "#ff6f58", element: "fire" },
  { id: "Taurus", zh: "金牛", glyph: "b", sym: "♉", color: "#d5b052", element: "earth" },
  { id: "Gemini", zh: "双子", glyph: "c", sym: "♊", color: "#5bc5e8", element: "air" },
  { id: "Cancer", zh: "巨蟹", glyph: "d", sym: "♋", color: "#8fa8ff", element: "water" },
  { id: "Leo", zh: "狮子", glyph: "e", sym: "♌", color: "#ff6f58", element: "fire" },
  { id: "Virgo", zh: "处女", glyph: "f", sym: "♍", color: "#d5b052", element: "earth" },
  { id: "Libra", zh: "天秤", glyph: "g", sym: "♎", color: "#5bc5e8", element: "air" },
  { id: "Scorpio", zh: "天蝎", glyph: "h", sym: "♏", color: "#8fa8ff", element: "water" },
  { id: "Sagittarius", zh: "射手", glyph: "i", sym: "♐", color: "#ff6f58", element: "fire" },
  { id: "Capricorn", zh: "摩羯", glyph: "j", sym: "♑", color: "#d5b052", element: "earth" },
  { id: "Aquarius", zh: "水瓶", glyph: "k", sym: "♒", color: "#5bc5e8", element: "air" },
  { id: "Pisces", zh: "双鱼", glyph: "l", sym: "♓", color: "#8fa8ff", element: "water" },
];

export function getZodiacSign(sign: string | number | null | undefined) {
  if (typeof sign === "number") return ZODIAC_SIGNS[sign - 1];
  if (typeof sign !== "string") return undefined;
  const key = sign.trim().toLowerCase().replace(/[\uFE0E\uFE0F]/g, "");
  return ZODIAC_SIGNS.find(entry => entry.id.toLowerCase() === key || entry.sym === key);
}

export const ASTRO_GLYPHS = {
  planets: {
    Sun: "A",
    Moon: "B",
    Mercury: "C",
    Venus: "D",
    Mars: "E",
    Jupiter: "F",
    Saturn: "G",
    Uranus: "H",
    Neptune: "I",
    Pluto: "J",
    "North Node": "K",
    "South Node": "L",
    "Pars Fortuna": "p",
    Chiron: "y",
    "Dark Moon": "v",
    MoonSun: "Q",
    SaturnMars: "X",
    JupiterVenus: "U",
    Asc: "0",
    MC: "1",
    IC: "2",
    Desc: "3",
  } as Record<string, string>,
  signs: Object.fromEntries(ZODIAC_SIGNS.map(sign => [sign.id, sign.glyph])),
  aspects: {
    0: "M",
    60: "P",
    90: "R",
    120: "S",
    180: "W",
  } as Record<number, string>,
  retrograde: "Z",
};

export const UNICODE_FALLBACK = {
  planets: {
    Sun: "☉",
    Moon: "☽",
    Mercury: "☿",
    Venus: "♀",
    Mars: "♂",
    Jupiter: "♃",
    Saturn: "♄",
    Uranus: "♅",
    Neptune: "♆",
    Pluto: "♇",
    "North Node": "☊",
    "South Node": "☋",
    "Pars Fortuna": "⨁",
    Chiron: "⚷",
    Asc: "ASC",
    Desc: "DSC",
    MC: "MC",
    IC: "IC",
    MoonSun: "日月",
    SaturnMars: "土火",
    JupiterVenus: "木金",
  } as Record<string, string>,
  signs: Object.fromEntries(ZODIAC_SIGNS.map(sign => [sign.id, sign.sym])),
  aspects: {
    0: "☌",
    60: "*",
    90: "□",
    120: "△",
    180: "☍",
  } as Record<number, string>,
  retrograde: "℞",
};

export const PLANET_ZH: Record<string, string> = {
  Sun: "太阳",
  Moon: "月亮",
  Mercury: "水星",
  Venus: "金星",
  Mars: "火星",
  Jupiter: "木星",
  Saturn: "土星",
  Uranus: "天王星",
  Neptune: "海王星",
  Pluto: "冥王星",
  "North Node": "北交点",
  "South Node": "南交点",
  "Pars Fortuna": "福点",
  Chiron: "凯龙星",
  "Dark Moon": "莉莉丝",
  MoonSun: "日月中点",
  SaturnMars: "火土中点",
  JupiterVenus: "金木中点",
  Asc: "上升",
  Desc: "下降",
  MC: "天顶",
  IC: "天底",
};

export const HOUSE_ZH_NAMES: Record<number, string> = {
  1: "第1宫 · 命宫 (Asc)",
  2: "第2宫 · 财帛宫",
  3: "第3宫 · 兄弟宫",
  4: "第4宫 · 田宅宫 (IC)",
  5: "第5宫 · 子女宫",
  6: "第6宫 · 奴仆宫",
  7: "第7宫 · 夫妻宫 (Desc)",
  8: "第8宫 · 疾厄宫",
  9: "第9宫 · 迁移宫",
  10: "第10宫 · 官禄宫 (MC)",
  11: "第11宫 · 福德宫",
  12: "第12宫 · 相貌宫",
};

export const DIGNITY_ZH: Record<string, string> = {
  Domicile: "本垣(庙)",
  Exaltation: "擢升(旺)",
  Detriment: "失势(陷)",
  Fall: "沦陷(落)",
  Triplicity: "三分",
  Term: "界",
  Face: "面",
  Hayyiz: "得时",
  Halb: "半得时",
  ruler: "本垣(庙)",
  domicile: "本垣(庙)",
  exalt: "擢升(旺)",
  exaltation: "擢升(旺)",
  exile: "失势(陷)",
  detriment: "失势(陷)",
  fall: "沦陷(落)",
};

export function formatRulership(val: unknown): string {
  if (!val) return "";
  const arr = Array.isArray(val) ? val : [val];
  return arr
    .map((item) => {
      const key = String(item);
      return DIGNITY_ZH[key] || key;
    })
    .filter(Boolean)
    .join(" · ");
}

export function getPlanetHouse(pLon: number, houses: ReadonlyArray<{ lon: number }>): number {
  if (!houses || houses.length < 12) return 1;
  const lon = ((pLon % 360) + 360) % 360;
  for (let i = 0; i < 12; i++) {
    const cur = ((houses[i].lon % 360) + 360) % 360;
    const next = ((houses[(i + 1) % 12].lon % 360) + 360) % 360;
    if (next > cur) {
      if (lon >= cur && lon < next) return i + 1;
    } else {
      if (lon >= cur || lon < next) return i + 1;
    }
  }
  return 1;
}

// Aspect Line colors aligned with PC AstroColor:
// 120° = #65d08a (Emerald Green)
// 60°  = #37d2cf (Cyan / Aqua)
// 90°  = #ff725f (Coral / Salmon)
// 180° = #f26183 (Rose Red / Crimson)
// 0°   = #d7a94f (Sacred Gold)
export const ASP_COLORS: Record<number, string> = {
  120: "#65d08a",
  60: "#37d2cf",
  90: "#ff725f",
  180: "#f26183",
  0: "#d7a94f",
};

export function splitDeg(deg: number): [number, number] {
  const normalized = ((deg % 360) + 360) % 360;
  const totalMinutes = Math.round(normalized * 60) % (360 * 60);
  return [Math.floor(totalMinutes / 60), totalMinutes % 60];
}

/** The reference rounds seconds first, then displays the resulting degree and minute. */
export function splitReferenceDegree(deg: number): [number, number] {
  const totalSeconds=Math.round(Math.abs(deg)*3600);
  const degrees=Math.floor(totalSeconds/3600);
  const minutes=Math.floor((totalSeconds%3600)/60);
  return [deg<0?-degrees:degrees,minutes];
}
