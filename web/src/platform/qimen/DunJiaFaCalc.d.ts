type Pan = Record<string, any>;

interface Position {
  palaceNum: number;
  palaceName: string;
  direction: string;
  symbol?: string;
  hazards?: string[];
}

interface NamedPosition extends Position {
  name: string;
  note?: string;
}

interface RelationPosition extends Position {
  rel: string;
}

export function computeYongShen(pan: Pan, context: { faceToFace?: boolean; chartCategory?: unknown }): {
  dayRole: string;
  timeRole: string;
  dayGan: Position;
  timeGan: Position;
  ganHe: Position | null;
  zhiFu: Position;
  zhiShi: Position;
  liuQin: RelationPosition[];
  yongShenText: string;
} | null;

export function computeWealth(pan: Pan): {
  items: NamedPosition[];
  month: { zhi: string; wuxing: string; relation: string };
  ganCai: (Position & { src: string; symbol: string })[];
  industryHint: string;
} | null;

export function computeCareer(pan: Pan): {
  items: NamedPosition[];
  fuShi: RelationPosition[];
  zhuGan: RelationPosition[];
  industryHint: string;
} | null;

export function computeRomance(pan: Pan): {
  zhengYuan: NamedPosition[];
  taoHua: { sanQi: (Position & { gan: string })[]; muYu: Position & { zhi: string } };
  zhanTaoHua: string;
  trouble: string[];
} | null;

export function computeGuGua(pan: Pan): { name: string; zhi: string; jie: string }[];
