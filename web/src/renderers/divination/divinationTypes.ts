import type { Chart } from "../../types";

export type ChartWithAiSource = Chart & {
  aiSource?: {
    namespace?: string;
  };
};

export interface NativeLiurengChartResponse {
  result?: {
    liureng?: Record<string, unknown>;
  };
}

export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function asRecordList(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => asRecord(item));
}

export function asStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item ?? ""));
}

export interface FeiGongJu {
  qiZhi: string;
  jianZhi: string;
  longGong: number;
  dayGan?: string;
  dayZhi?: string;
  tianGan: {
    gongGan: Record<number, string[]>;
    zhongGong: string[];
  };
  baMen: {
    gongMen: Record<number, string>;
  };
  yuanShen: Record<string, string>;
  tianXing: Record<string, string>;
}

export interface FeiGongZhiEntry {
  zhi: string;
  shen: string;
  xing: string;
}

export interface FeiGongGongDuan {
  gua: string;
  men?: string;
  gan: string[];
  zhis: FeiGongZhiEntry[];
  menDuan?: {
    jiXiong?: string;
    ti?: string;
  };
}

export interface FeiGongLiuNianRow {
  age: number;
  zhi: string;
  gong: number;
  shen: string;
  xing: string;
  men: string;
}

export interface GuiceGuaResult {
  fa?: string;
  name?: string;
  dongYao?: number;
  error?: string;
  [key: string]: unknown;
}

export interface GuicePan {
  askEvent?: string;
  gua?: GuiceGuaResult;
  bianName?: string;
  bian?: Record<string, unknown>;
  yan?: Record<string, unknown>;
  duan?: Record<string, unknown>;
  ying?: Record<string, unknown>;
  lishi?: Record<string, unknown>;
  shiFang?: {
    ying?: {
      fang?: string;
      duan?: string;
    };
  };
  dading?: {
    value?: unknown;
    steps?: unknown[];
  };
}

export interface XiaoLiuRenBaiJieRow {
  victim: string;
  aggressor: string;
  bai: string;
}

export interface XiaoLiuRenTeLiRow {
  text: string;
}

export interface XiaoLiuRenPairRow {
  relText: string;
  duan?: string;
  rel?: string;
}

export interface XiaoLiuRenAnalysis {
  chuan?: string[];
  baiJie?: XiaoLiuRenBaiJieRow[];
  teLi?: XiaoLiuRenTeLiRow[];
  pairs?: XiaoLiuRenPairRow[];
  across?: {
    rel?: string;
  };
}

export interface XiaoLiuRenNativeResult {
  chuan?: string[];
  analysis?: XiaoLiuRenAnalysis;
}
