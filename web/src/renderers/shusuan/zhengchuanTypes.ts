export type DadingCeItem = {
  gz: string;
  nayin: string;
  gan: number | string;
  zhi: number | string;
  ben: number | string;
  ce: number | string;
};

export type DadingMonthScanItem = {
  monthNo: number;
  gz: string;
  sum: number;
  mul: number;
  prod: number;
  r45: number;
  tripled: number;
  r12: number;
  exhausted?: boolean;
};

export type DadingStep = {
  label: string;
  detail: string;
  value: unknown;
};

export type DadingYearResult = {
  sum: number;
  r45: number;
  r12: number;
  exhausted?: boolean;
  items: DadingCeItem[];
  steps: DadingStep[];
};

export type DadingMonthResult = {
  hit?: { monthNo: number; gz: string } | null;
  scan: DadingMonthScanItem[];
} | null;

export type DadingDerived = {
  year?: number | string | null;
  age?: number | null;
  dayun?: string | null;
  xiaoyun?: string | null;
  suijun?: string | null;
  beforeQiYun?: boolean;
};

export type DadingModel = {
  school: "dading";
  input: { pillars: string[]; dayun: string; xiaoyun: string; suijun: string; age: number };
  year: DadingYearResult;
  month: DadingMonthResult;
  derived: DadingDerived;
};

export type LiuqinStep = {
  label: string;
  detail: string;
  value: unknown;
};

export type LiuqinDun = {
  hitGz: string;
  shengxiao: string;
  ganUsed: string;
  p0Gua: string;
  p0: number | string;
  xunShou: string;
  k: number | string;
  pGua: string;
  p: number | string;
  dunGan: string;
};

export type LiuqinShengxiaoItem = {
  gong: string;
  gz: string;
  dun: LiuqinDun;
};

export type LiuqinCandidate = {
  name: string;
  zhi: string;
};

export type LiuqinModel = {
  input: { pillars: string[] };
  shengxiao: {
    items: { spouse: LiuqinShengxiaoItem; parent: LiuqinShengxiaoItem };
    steps: LiuqinStep[];
  };
  xingshi: {
    missing?: string;
    candidates?: LiuqinCandidate[];
    chengShuNote?: string;
    steps: LiuqinStep[];
  };
  xuanji?: {
    gong?: string;
    sixiang?: string;
    dongYao?: number | string;
    steps: LiuqinStep[];
  } | null;
  meta?: { gaps?: Array<{ item?: unknown; reason?: unknown }> };
};

export type TiebanStep = {
  key: string;
  label: string;
  input: string;
  table: string;
  output: unknown;
};

export type TiebanBenmingRow = {
  item: string;
  num?: number | string | null;
  segment?: string;
  skipped?: boolean;
  reason?: string;
  text?: string;
};

export type TiebanLiunianRow = {
  age: number;
  gz: string;
  tianSiSheng: string;
  mark: string;
  letter: string;
  missing?: boolean;
  num?: number | string | null;
};

export type TiebanZhengchuanModel = {
  benming: {
    ke: string;
    benMingShu: number | string;
    biGua?: string;
    base?: number | string | null;
    xuShu?: number | string | null;
    steps: TiebanStep[];
    notes?: string[];
  };
  liunian?: {
    seq: string[];
    houTian: number | string;
    rows: TiebanLiunianRow[];
  } | null;
};

export type TiebanZhengchuanResult =
  | {
      ok: true;
      input: { yearGz: string; monthGz: string; dayGz: string; hourGz: string; gender: string };
      lunar: { month: number; day: number; leap?: boolean; solar?: string };
      lunarSource?: string;
      askGz: string;
      model: TiebanZhengchuanModel;
    }
  | {
      ok: false;
      reason: string;
      askGz?: undefined;
      model?: undefined;
    };

export type TiebanFrameworkModel = {
  schoolInfo: { label: string; zhuGan: string; guaPref: string; tiaowen: string };
  keSystemInfo: { label: string; note: string; juStruct: string };
  sanyuanLabel: string;
  ju?: { label: string } | null;
  liuQin: Array<{
    label: string;
    ganzhi: string;
    shengxiao?: string;
    liuqin: string;
    taixuanGan: number | string;
    taixuanZhi: number | string;
    note?: string;
  }>;
  eightKe: Array<{ ke: number; gan: string; active?: boolean }>;
  baseGua: { name: string };
  frameworkNum: number | string;
  roll: {
    weight: number | string;
    bianYao9: { remainder: number | string; pos: number | string; ying: string };
    bianYao6: { remainder: number | string; pos: number | string };
    seq: Array<{ name: string }>;
  };
  piduan: Array<{ name: string; pillar: string }>;
  subsystems: Array<{ name: string; struct: string; source: string }>;
};

export type XinyiCellItem = number | { mark?: string; num: number | string };

export type XinyiBakeRow = { ke: string; guas: string[] };

export type XinyiXiangRow = { sound: string; cell: XinyiCellItem[] };

export type XinyiXingqingRow = { zhi: string; cells: number[][] };

export type XinyiModel = {
  bake?: { gua?: string };
  xiang?: {
    picked?: Array<{ mark?: string; num: number | string }>;
    pickNote?: string;
    all?: XinyiCellItem[];
    bracketNote?: string;
  };
  xingqing?: { nums?: Array<number | string>; ambiguous?: string };
  meta?: { gaps?: Array<{ item?: unknown; reason?: unknown }> };
};
