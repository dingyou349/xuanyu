/**
 * Song-Carved 8 Trigrams & 64 Hexagrams Mathematical Vector Engine (Single Source of Truth).
 *
 * Every trigram (3-bit, bottom-to-top) and hexagram (6-bit, King Wen 1..64) is
 * derived mathematically with micro-beveled Song woodblock bamboo-slip yao geometry.
 * Zero external dependencies — shared across HTML UI, SVG diagrams, and tests.
 */

export type YaoBit = 0 | 1;

export type TrigramId =
  | "Qian"
  | "Dui"
  | "Li"
  | "Zhen"
  | "Xun"
  | "Kan"
  | "Gen"
  | "Kun";

export interface TrigramSpec {
  readonly id: TrigramId;
  readonly zh: string;
  readonly zhTraditional: string;
  readonly nature: string;
  readonly element: "金" | "木" | "水" | "火" | "土";
  readonly earlyHeaven: number;
  readonly laterHeaven: number;
  /** Bottom-to-top 3 yao bits: [初爻, 中爻, 上爻], 1 = yang, 0 = yin. */
  readonly bits: readonly [YaoBit, YaoBit, YaoBit];
  readonly bitKey: string;
  readonly unicode: string;
}

export const TRIGRAM_LIST: readonly TrigramSpec[] = [
  { id: "Qian", zh: "乾", zhTraditional: "乾", nature: "天", element: "金", earlyHeaven: 1, laterHeaven: 6, bits: [1, 1, 1], bitKey: "111", unicode: "☰" },
  { id: "Dui",  zh: "兑", zhTraditional: "兌", nature: "泽", element: "金", earlyHeaven: 2, laterHeaven: 7, bits: [1, 1, 0], bitKey: "110", unicode: "☱" },
  { id: "Li",   zh: "离", zhTraditional: "離", nature: "火", element: "火", earlyHeaven: 3, laterHeaven: 9, bits: [1, 0, 1], bitKey: "101", unicode: "☲" },
  { id: "Zhen", zh: "震", zhTraditional: "震", nature: "雷", element: "木", earlyHeaven: 4, laterHeaven: 3, bits: [1, 0, 0], bitKey: "100", unicode: "☳" },
  { id: "Xun",  zh: "巽", zhTraditional: "巽", nature: "风", element: "木", earlyHeaven: 5, laterHeaven: 4, bits: [0, 1, 1], bitKey: "011", unicode: "☴" },
  { id: "Kan",  zh: "坎", zhTraditional: "坎", nature: "水", element: "水", earlyHeaven: 6, laterHeaven: 1, bits: [0, 1, 0], bitKey: "010", unicode: "☵" },
  { id: "Gen",  zh: "艮", zhTraditional: "艮", nature: "山", element: "土", earlyHeaven: 7, laterHeaven: 8, bits: [0, 0, 1], bitKey: "001", unicode: "☶" },
  { id: "Kun",  zh: "坤", zhTraditional: "坤", nature: "地", element: "土", earlyHeaven: 8, laterHeaven: 2, bits: [0, 0, 0], bitKey: "000", unicode: "☷" },
] as const;

export const TRIGRAM_MAP: Readonly<Record<TrigramId, TrigramSpec>> = {
  Qian: TRIGRAM_LIST[0],
  Dui:  TRIGRAM_LIST[1],
  Li:   TRIGRAM_LIST[2],
  Zhen: TRIGRAM_LIST[3],
  Xun:  TRIGRAM_LIST[4],
  Kan:  TRIGRAM_LIST[5],
  Gen:  TRIGRAM_LIST[6],
  Kun:  TRIGRAM_LIST[7],
};

export interface HexagramSpec {
  readonly kingWen: number;
  readonly name: string;
  readonly fullName: string;
  readonly upper: TrigramId;
  readonly lower: TrigramId;
  /** Bottom-to-top 6 yao bits: [初爻, 二爻, 三爻, 四爻, 五爻, 上爻]. */
  readonly bits: readonly [YaoBit, YaoBit, YaoBit, YaoBit, YaoBit, YaoBit];
  readonly bitKey: string;
  readonly unicode: string;
}

const KING_WEN_DEFS: ReadonlyArray<readonly [number, string, string, TrigramId, TrigramId, readonly string[]]> = [
  [1,  "乾",   "乾为天",   "Qian", "Qian", ["乾卦", "乾為天"]],
  [2,  "坤",   "坤为地",   "Kun",  "Kun",  ["坤卦", "坤為地"]],
  [3,  "屯",   "水雷屯",   "Kan",  "Zhen", ["屯卦"]],
  [4,  "蒙",   "山水蒙",   "Gen",  "Kan",  ["蒙卦"]],
  [5,  "需",   "水天需",   "Kan",  "Qian", ["需卦"]],
  [6,  "讼",   "天水讼",   "Qian", "Kan",  ["訟", "天水訟", "讼卦"]],
  [7,  "师",   "地水师",   "Kun",  "Kan",  ["師", "地水師", "师卦"]],
  [8,  "比",   "水地比",   "Kan",  "Kun",  ["比卦"]],
  [9,  "小畜", "风天小畜", "Xun",  "Qian", ["風天小畜"]],
  [10, "履",   "天泽履",   "Qian", "Dui",  ["天澤履", "履卦"]],
  [11, "泰",   "地天泰",   "Kun",  "Qian", ["泰卦"]],
  [12, "否",   "天地否",   "Qian", "Kun",  ["否卦"]],
  [13, "同人", "天火同人", "Qian", "Li",   []],
  [14, "大有", "火天大有", "Li",   "Qian", []],
  [15, "谦",   "地山谦",   "Kun",  "Gen",  ["謙", "地山謙", "谦卦"]],
  [16, "豫",   "雷地豫",   "Zhen", "Kun",  ["豫卦"]],
  [17, "随",   "泽雷随",   "Dui",  "Zhen", ["隨", "澤雷隨", "随卦"]],
  [18, "蛊",   "山风蛊",   "Gen",  "Xun",  ["蠱", "山風蠱", "蛊卦"]],
  [19, "临",   "地泽临",   "Kun",  "Dui",  ["臨", "地澤臨", "临卦"]],
  [20, "观",   "风地观",   "Xun",  "Kun",  ["觀", "風地觀", "观卦"]],
  [21, "噬嗑", "火雷噬嗑", "Li",   "Zhen", []],
  [22, "贲",   "山火贲",   "Gen",  "Li",   ["賁", "山火賁", "贲卦"]],
  [23, "剥",   "山地剥",   "Gen",  "Kun",  ["剝", "山地剝", "剥卦"]],
  [24, "复",   "地雷复",   "Kun",  "Zhen", ["復", "地雷復", "复卦"]],
  [25, "无妄", "天雷无妄", "Qian", "Zhen", ["無妄", "天雷無妄"]],
  [26, "大畜", "山天大畜", "Gen",  "Qian", []],
  [27, "颐",   "山雷颐",   "Gen",  "Zhen", ["頤", "山雷頤", "颐卦"]],
  [28, "大过", "泽风大过", "Dui",  "Xun",  ["大過", "澤風大過"]],
  [29, "坎",   "坎为水",   "Kan",  "Kan",  ["坎卦", "坎為水", "习坎"]],
  [30, "离",   "离为火",   "Li",   "Li",   ["離", "離為火", "离卦"]],
  [31, "咸",   "泽山咸",   "Dui",  "Gen",  ["澤山咸", "咸卦"]],
  [32, "恒",   "雷风恒",   "Zhen", "Xun",  ["恆", "雷風恆", "恒卦"]],
  [33, "遁",   "天山遁",   "Qian", "Gen",  ["遯", "天山遯", "遁卦"]],
  [34, "大壮", "雷天大壮", "Zhen", "Qian", ["大壯", "雷天大壯"]],
  [35, "晋",   "火地晋",   "Li",   "Kun",  ["晉", "火地晉", "晋卦"]],
  [36, "明夷", "地火明夷", "Kun",  "Li",   []],
  [37, "家人", "风火家人", "Xun",  "Li",   ["風火家人"]],
  [38, "睽",   "火泽睽",   "Li",   "Dui",  ["火澤睽", "睽卦"]],
  [39, "蹇",   "水山蹇",   "Kan",  "Gen",  ["蹇卦"]],
  [40, "解",   "雷水解",   "Zhen", "Kan",  ["解卦"]],
  [41, "损",   "山泽损",   "Gen",  "Dui",  ["損", "山澤損", "损卦"]],
  [42, "益",   "风雷益",   "Xun",  "Zhen", ["風雷益", "益卦"]],
  [43, "夬",   "泽天夬",   "Dui",  "Qian", ["澤天夬", "夬卦"]],
  [44, "姤",   "天风姤",   "Qian", "Xun",  ["天風姤", "姤卦"]],
  [45, "萃",   "泽地萃",   "Dui",  "Kun",  ["澤地萃", "萃卦"]],
  [46, "升",   "地风升",   "Kun",  "Xun",  ["地風升", "升卦"]],
  [47, "困",   "泽水困",   "Dui",  "Kan",  ["澤水困", "困卦"]],
  [48, "井",   "水风井",   "Kan",  "Xun",  ["水風井", "井卦"]],
  [49, "革",   "泽火革",   "Dui",  "Li",   ["澤火革", "革卦"]],
  [50, "鼎",   "火风鼎",   "Li",   "Xun",  ["火風鼎", "鼎卦"]],
  [51, "震",   "震为雷",   "Zhen", "Zhen", ["震卦", "震為雷"]],
  [52, "艮",   "艮为山",   "Gen",  "Gen",  ["艮卦", "艮為山"]],
  [53, "渐",   "风山渐",   "Xun",  "Gen",  ["漸", "風山漸", "渐卦"]],
  [54, "归妹", "雷泽归妹", "Zhen", "Dui",  ["歸妹", "雷澤歸妹"]],
  [55, "丰",   "雷火丰",   "Zhen", "Li",   ["豐", "雷火豐", "丰卦"]],
  [56, "旅",   "火山旅",   "Li",   "Gen",  ["旅卦"]],
  [57, "巽",   "巽为风",   "Xun",  "Xun",  ["巽卦", "巽為風"]],
  [58, "兑",   "兑为泽",   "Dui",  "Dui",  ["兌", "兌為澤", "兑卦"]],
  [59, "涣",   "风水涣",   "Xun",  "Kan",  ["渙", "風水渙", "涣卦"]],
  [60, "节",   "水泽节",   "Kan",  "Dui",  ["節", "水澤節", "节卦"]],
  [61, "中孚", "风泽中孚", "Xun",  "Dui",  ["風澤中孚"]],
  [62, "小过", "雷山小过", "Zhen", "Gen",  ["小過", "雷山小過"]],
  [63, "既济", "水火既济", "Kan",  "Li",   ["既濟", "水火既濟"]],
  [64, "未济", "火水未济", "Li",   "Kan",  ["未濟", "火水未濟"]],
];

export const HEXAGRAM_LIST: readonly HexagramSpec[] = KING_WEN_DEFS.map(
  ([kingWen, name, fullName, upper, lower]) => {
    const lo = TRIGRAM_MAP[lower].bits;
    const hi = TRIGRAM_MAP[upper].bits;
    const bits: readonly [YaoBit, YaoBit, YaoBit, YaoBit, YaoBit, YaoBit] = [
      lo[0], lo[1], lo[2], hi[0], hi[1], hi[2],
    ];
    return {
      kingWen,
      name,
      fullName,
      upper,
      lower,
      bits,
      bitKey: bits.join(""),
      unicode: String.fromCodePoint(0x4dc0 + kingWen - 1),
    };
  },
);

const TRIGRAM_LOOKUP = new Map<string, TrigramSpec>();
for (const tri of TRIGRAM_LIST) {
  TRIGRAM_LOOKUP.set(tri.id.toLowerCase(), tri);
  TRIGRAM_LOOKUP.set(tri.zh, tri);
  TRIGRAM_LOOKUP.set(tri.zhTraditional, tri);
  TRIGRAM_LOOKUP.set(`${tri.zh}宫`, tri);
  TRIGRAM_LOOKUP.set(`${tri.zhTraditional}宫`, tri);
  TRIGRAM_LOOKUP.set(`${tri.zh}卦`, tri);
  TRIGRAM_LOOKUP.set(tri.unicode, tri);
  TRIGRAM_LOOKUP.set(tri.bitKey, tri);
}

const HEXAGRAM_BY_BITS = new Map<string, HexagramSpec>();
const HEXAGRAM_LOOKUP = new Map<string, HexagramSpec>();
for (let i = 0; i < HEXAGRAM_LIST.length; i += 1) {
  const hex = HEXAGRAM_LIST[i];
  const aliases = KING_WEN_DEFS[i][5];
  HEXAGRAM_BY_BITS.set(hex.bitKey, hex);
  HEXAGRAM_LOOKUP.set(hex.name, hex);
  HEXAGRAM_LOOKUP.set(hex.fullName, hex);
  HEXAGRAM_LOOKUP.set(`${hex.name}卦`, hex);
  HEXAGRAM_LOOKUP.set(`${hex.fullName}卦`, hex);
  HEXAGRAM_LOOKUP.set(hex.unicode, hex);
  HEXAGRAM_LOOKUP.set(hex.bitKey, hex);
  for (const al of aliases) {
    HEXAGRAM_LOOKUP.set(al, hex);
  }
}

export function resolveTrigram(
  input: string | TrigramId | readonly (0 | 1 | boolean)[] | null | undefined,
): TrigramSpec | null {
  if (input === null || input === undefined) return null;
  if (Array.isArray(input)) {
    if (input.length !== 3) return null;
    const key = input.map((v) => (v ? "1" : "0")).join("");
    return TRIGRAM_LOOKUP.get(key) ?? null;
  }
  if (typeof input !== "string") return null;
  const cleaned = input.replace(/[\uFE0E\uFE0F]/g, "").trim();
  if (!cleaned) return null;
  return TRIGRAM_LOOKUP.get(cleaned) ?? TRIGRAM_LOOKUP.get(cleaned.toLowerCase()) ?? null;
}

export function resolveHexagram(
  input: number | string | readonly (0 | 1 | boolean)[] | null | undefined,
): HexagramSpec | null {
  if (input === null || input === undefined) return null;
  if (typeof input === "number") {
    if (!Number.isFinite(input)) return null;
    const kw = Math.trunc(input);
    return kw >= 1 && kw <= 64 ? HEXAGRAM_LIST[kw - 1] : null;
  }
  if (Array.isArray(input)) {
    if (input.length !== 6) return null;
    const key = input.map((v) => (v ? "1" : "0")).join("");
    return HEXAGRAM_BY_BITS.get(key) ?? null;
  }
  if (typeof input !== "string") return null;
  const cleaned = input.replace(/[\uFE0E\uFE0F]/g, "").trim();
  if (!cleaned) return null;
  const direct = HEXAGRAM_LOOKUP.get(cleaned);
  if (direct) return direct;
  const stripped = cleaned.replace(/卦$/, "");
  return HEXAGRAM_LOOKUP.get(stripped) ?? null;
}

export function hexagramFromTrigrams(
  upper: TrigramId | string,
  lower: TrigramId | string,
): HexagramSpec | null {
  const up = resolveTrigram(upper);
  const lo = resolveTrigram(lower);
  if (!up || !lo) return null;
  return HEXAGRAM_BY_BITS.get(`${lo.bitKey}${up.bitKey}`) ?? null;
}

/**
 * Song-carved micro-beveled horizontal bamboo-slip yao bar path.
 * Subtle chamfered outer corners and crisp interior split evoke classical woodblock prints.
 */
export function buildSongYaoBarPath(
  x: number,
  y: number,
  width: number,
  height: number,
  bevel = Math.min(height * 0.34, 0.85),
): string {
  const x0 = x;
  const x1 = x + width;
  const y0 = y;
  const y1 = y + height;
  const b = Math.min(bevel, width * 0.16, height * 0.45);
  return (
    `M${(x0 + b).toFixed(2)} ${y0.toFixed(2)}` +
    `L${(x1 - b).toFixed(2)} ${y0.toFixed(2)}` +
    `L${x1.toFixed(2)} ${(y0 + b).toFixed(2)}` +
    `L${x1.toFixed(2)} ${(y1 - b).toFixed(2)}` +
    `L${(x1 - b).toFixed(2)} ${y1.toFixed(2)}` +
    `L${(x0 + b).toFixed(2)} ${y1.toFixed(2)}` +
    `L${x0.toFixed(2)} ${(y1 - b).toFixed(2)}` +
    `L${x0.toFixed(2)} ${(y0 + b).toFixed(2)}Z`
  );
}
