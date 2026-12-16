// ==========================================
// 国学八字细盘权威算法与关系定义 (对齐 PC BaZiFineChart.js)
// ==========================================

export const GAN_HE: [string, string, string][] = [
  ["甲", "己", "土"],
  ["乙", "庚", "金"],
  ["丙", "辛", "水"],
  ["丁", "壬", "木"],
  ["戊", "癸", "火"],
];

export const GAN_CHONG: [string, string][] = [
  ["甲", "庚"],
  ["乙", "辛"],
  ["丙", "壬"],
  ["丁", "癸"],
];

export const ZHI_LIUHE: [string, string, string][] = [
  ["子", "丑", "土"],
  ["寅", "亥", "木"],
  ["卯", "戌", "火"],
  ["辰", "酉", "金"],
  ["巳", "申", "水"],
  ["午", "未", "火"],
];

export const ZHI_CHONG: [string, string][] = [
  ["子", "午"],
  ["丑", "未"],
  ["寅", "申"],
  ["卯", "酉"],
  ["辰", "戌"],
  ["巳", "亥"],
];

export const ZHI_SANHE: [[string, string, string], string][] = [
  [["申", "子", "辰"], "水"],
  [["亥", "卯", "未"], "木"],
  [["寅", "午", "戌"], "火"],
  [["巳", "酉", "丑"], "金"],
];

export const ZHI_SANHUI: [[string, string, string], string][] = [
  [["寅", "卯", "辰"], "木"],
  [["巳", "午", "未"], "火"],
  [["申", "酉", "戌"], "金"],
  [["亥", "子", "丑"], "水"],
];

export const ZHI_XING: [string, string][] = [
  ["寅", "巳"],
  ["巳", "申"],
  ["申", "寅"],
  ["丑", "戌"],
  ["戌", "未"],
  ["未", "丑"],
  ["子", "卯"],
  ["辰", "辰"],
  ["午", "午"],
  ["酉", "酉"],
  ["亥", "亥"],
];

export const ZHI_HAI: [string, string][] = [
  ["子", "未"],
  ["丑", "午"],
  ["寅", "巳"],
  ["卯", "辰"],
  ["申", "亥"],
  ["酉", "戌"],
];

export const ZHI_PO: [string, string][] = [
  ["子", "酉"],
  ["午", "卯"],
  ["申", "巳"],
  ["寅", "亥"],
  ["辰", "丑"],
  ["戌", "未"],
];

export const STEM_ELEMENT: Record<string, string> = {
  甲: "Wood",
  乙: "Wood",
  丙: "Fire",
  丁: "Fire",
  戊: "Earth",
  己: "Earth",
  庚: "Metal",
  辛: "Metal",
  壬: "Water",
  癸: "Water",
};

export const BRANCH_MAIN_STEM: Record<string, string> = {
  子: "癸",
  丑: "己",
  寅: "甲",
  卯: "乙",
  辰: "戊",
  巳: "丙",
  午: "丁",
  未: "己",
  申: "庚",
  酉: "辛",
  戌: "戊",
  亥: "壬",
};

const ELEMENT_INDEX: Record<string, number> = {
  Wood: 0, wood: 0, 木: 0,
  Fire: 1, fire: 1, 火: 1,
  Earth: 2, earth: 2, 土: 2,
  Metal: 3, metal: 3, 金: 3,
  Water: 4, water: 4, 水: 4,
};

export const ELEMENT_COLOR_VARS: Record<string, string> = {
  Wood: "var(--horosa-bazi-wood)",
  Fire: "var(--horosa-bazi-fire)",
  Earth: "var(--horosa-bazi-earth)",
  Metal: "var(--horosa-bazi-metal)",
  Water: "var(--horosa-bazi-water)",
};

export const ELEMENT_ZH_LABEL: Record<string, string> = {
  Wood: "木",
  Fire: "火",
  Earth: "土",
  Metal: "金",
  Water: "水",
};

export const YANG_STEMS_SET = new Set(["甲", "丙", "戊", "庚", "壬"]);

const TEN_GOD_MSG: Record<string, string> = {
  才: "偏财",
  财: "正财",
  伤: "伤官",
  食: "食神",
  杀: "七杀",
  官: "正官",
  印: "正印",
  枭: "偏印",
  比: "比肩",
  劫: "劫财",
  日元: "日元",
};

export function formatRel(rel?: string): string {
  if (!rel) return "";
  if (rel === "日元") return "日元";
  return TEN_GOD_MSG[rel] || rel;
}

export function cellElementIndex(cell?: string): number | null {
  if (!cell) return null;
  const stem = STEM_ELEMENT[cell] ? cell : BRANCH_MAIN_STEM[cell];
  const el = STEM_ELEMENT[stem];
  const idx = el ? ELEMENT_INDEX[el] : undefined;
  return idx === undefined ? null : idx;
}

export function interactionOf(
  ea: number | null,
  eb: number | null,
): "same" | "forward" | "backward" | null {
  if (ea === null || eb === null) return null;
  if (ea === eb) return "same";
  if ((ea + 1) % 5 === eb) return "forward";
  if ((eb + 1) % 5 === ea) return "backward";
  return null;
}

export interface RelationItem {
  key: string;
  start: number;
  end: number;
  label: string;
  type: string;
  lane?: number;
}

type RelationPair = [string, string] | [string, string, string];

function pairRelations(
  values: string[],
  pairs: RelationPair[],
  type: string,
  fixedLabel?: string,
): RelationItem[] {
  const rels: RelationItem[] = [];
  for (let i = 0; i < values.length; i++) {
    for (let j = i + 1; j < values.length; j++) {
      const a = values[i];
      const b = values[j];
      if (!a || !b) continue;
      for (const pair of pairs) {
        if ((a === pair[0] && b === pair[1]) || (a === pair[1] && b === pair[0])) {
          const label = fixedLabel || (pair.length === 3 ? pair[2] : "");
          rels.push({
            key: `${type}-${i}-${j}-${label}`,
            start: i,
            end: j,
            label,
            type,
          });
        }
      }
    }
  }
  return rels;
}

function groupRelations(
  values: string[],
  groups: [[string, string, string], string][],
  type: string,
): RelationItem[] {
  const rels: RelationItem[] = [];
  groups.forEach((group) => {
    const branches = group[0];
    const label = group[1];
    const idxs = branches.map((b) => values.indexOf(b)).filter((idx) => idx >= 0);
    if (idxs.length === branches.length) {
      const start = Math.min(...idxs);
      const end = Math.max(...idxs);
      rels.push({
        key: `${type}-${start}-${end}-${label}`,
        start,
        end,
        label,
        type,
      });
    }
  });
  return rels;
}

function compactRelations(rels: RelationItem[], limit: number): RelationItem[] {
  const seen = new Set<string>();
  return rels
    .filter((item) => {
      if (seen.has(item.key)) return false;
      seen.add(item.key);
      return true;
    })
    .sort((a, b) => (b.end - a.start) - (a.end - a.start))
    .slice(0, limit);
}

function relOverlaps(a: RelationItem, b: RelationItem): boolean {
  return !(a.end < b.start || a.start > b.end);
}

export function layoutRelations(rels: RelationItem[]): RelationItem[] {
  const lanes: RelationItem[][] = [];
  return rels.map((item) => {
    let lane = lanes.findIndex((line) => !line.some((existing) => relOverlaps(existing, item)));
    if (lane < 0) {
      lane = lanes.length;
      lanes.push([]);
    }
    const next = { ...item, lane };
    lanes[lane].push(next);
    return next;
  });
}

export function elementClass(label: string): string {
  const map: Record<string, string> = {
    木: "wood",
    火: "fire",
    土: "earth",
    金: "metal",
    水: "water",
    冲: "clash",
    刑: "xing",
    害: "hai",
    破: "po",
  };
  return map[label] || "neutral";
}

export function computeStemRelations(stems: string[], showRelations: boolean): RelationItem[] {
  const rels = [
    ...pairRelations(stems, GAN_HE, "stem-he"),
    ...(showRelations ? pairRelations(stems, GAN_CHONG, "stem-chong", "冲") : []),
  ];
  return compactRelations(rels, 4);
}

export function computeBranchRelations(branches: string[], showRelations: boolean): RelationItem[] {
  const rels = [
    ...groupRelations(branches, ZHI_SANHE, "branch-sanhe"),
    ...groupRelations(branches, ZHI_SANHUI, "branch-sanhui"),
    ...pairRelations(branches, ZHI_LIUHE, "branch-liuhe"),
    ...(showRelations ? [
      ...pairRelations(branches, ZHI_CHONG, "branch-chong", "冲"),
      ...pairRelations(branches, ZHI_XING, "branch-xing", "刑"),
      ...pairRelations(branches, ZHI_HAI, "branch-hai", "害"),
      ...pairRelations(branches, ZHI_PO, "branch-po", "破"),
    ] : []),
  ];
  return compactRelations(rels, 9);
}
