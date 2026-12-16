import type { Params } from "../../types";

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

export function asRecord(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

export function asArray<T = unknown>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export function asString(value: unknown, fallback = ""): string {
  if (value === undefined || value === null) return fallback;
  const text = String(value).trim();
  return text || fallback;
}

export function asNumber(value: unknown, fallback = NaN): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

export interface LiuYaoShenShaConfig { on?: boolean; set?: string[] | null; base?: string }

export interface LiuYaoSettings {
  school?: string; schoolBase?: string; askType?: string; yongOverride?: string;
  yuepoMode?: string; tuChangsheng?: string; bianyaoScope?: string; guashen?: boolean;
  fushen?: string; biangua?: string; shensha?: LiuYaoShenShaConfig | null; guirenFa?: string;
  sixGods?: boolean; yearBoundary?: string; coinFace?: string; randomAlgo?: string;
  randomConfirm?: boolean; defaultYaoState?: string; bianguaSimplify?: boolean;
  relatedCards?: string[] | null; wangShuaiCol?: boolean; showTips?: boolean; yaoHotkeys?: boolean;
  titleAlign?: string; writeDir?: string; shenshaEx?: LiuYaoShenShaConfig | null; shishen?: string;
  yueLiushen?: boolean; jinTuiTu?: string; changshengYinYang?: string; changshengUse?: string;
  tianshiSchool?: string; yuqi?: boolean; yingqi?: boolean; doctrine?: boolean; gufa?: boolean;
  benming?: string;
  [key: string]: unknown;
}

export interface LiuYaoPalaceType { palace?: string; type?: string; shi?: number; ying?: number }
export interface LiuYaoGuaInfo { name?: string; index?: number; value?: number[] }
export interface LiuYaoFushen { pos?: number; zhi?: string; wuxing?: string; liuqin?: string }
export interface LiuYaoLiuShenItem { pos?: number; liushen?: string }
export interface LiuYaoShenShaPerYao { pos: number; zhi?: string; shensha: string[] }
export interface LiuYaoShenShaData { shaMap: Record<string, string[]>; perYao: LiuYaoShenShaPerYao[] }
export interface LiuYaoRiYueTag { t: string; tone?: "good" | "bad"; why?: string }
export interface LiuYaoRiYueSide { tags: LiuYaoRiYueTag[] }
export interface LiuYaoRiYuePerYao { pos: number; gan?: string; zhi?: string; liuqin?: string; day?: LiuYaoRiYueSide; month?: LiuYaoRiYueSide }
export interface LiuYaoRiYueData { dayGan?: string; dayZhi?: string; monthGan?: string; monthZhi?: string; perYao: LiuYaoRiYuePerYao[] }
export interface LiuYaoBasicYao { zhi: string; wuxing: string; liuqin: string }
export interface LiuYaoMoveHuiTou { sheng?: boolean; ke?: boolean; chong?: boolean; he?: boolean; [key: string]: boolean | undefined }
export interface LiuYaoBlindEffect { from: number; to: number; rel: string; toLiuqin: string }
export interface LiuYaoYongShenCandidate { pos: number; score?: number | string; flags?: string[] }
export interface LiuYaoYongShenSlot { target?: string; primary?: number | null; candidates?: LiuYaoYongShenCandidate[]; multiple?: boolean }
export interface LiuYaoYingQiRule { rule?: string; targets?: string[]; scope?: string; source?: string; hint?: string }
export interface LiuYaoYingQi { rules?: LiuYaoYingQiRule[]; byAsk?: LiuYaoYingQiRule[]; yongPos?: number }
export interface LiuYaoHeHui { type?: string; zhis?: string; wuxing?: string; hasMoving?: boolean }
export interface LiuYaoCastSummary { mode?: string; lines?: number[]; moving?: number[]; guaIndex?: number | null; guaName?: string }
export interface LiuYaoYongShenCategory { key: string; label: string; yong: string; secondary?: string; note?: string }
export interface LiuYaoDoctrineRow { source?: string; text: string }
export type LiuYaoDoctrineMap = Record<string, LiuYaoDoctrineRow[]>;
export interface LiuYaoDoctrineSummaryItem { men?: string; source?: string; text?: string }

export interface LiuYaoYao {
  pos: number; yin?: boolean | number | null; zhi?: string; wuxing?: string; liuqin?: string;
  shiYing?: string; moving?: boolean; wangShuai?: string; xunKong?: boolean; voidKind?: string;
  yuePo?: boolean; ruMu?: boolean; changsheng?: string; anDong?: string; sanCeng?: string[];
  yuqiStrong?: boolean; fushen?: LiuYaoFushen | null;
}

export interface LiuYaoMove {
  pos: number; ben: LiuYaoBasicYao; bian: LiuYaoBasicYao;
  jinShen?: boolean; tuiShen?: boolean; fuYin?: boolean; fanYin?: boolean;
  huaKong?: boolean; huaPo?: boolean; huaMu?: boolean; huaJue?: boolean;
  huiTou?: LiuYaoMoveHuiTou;
  [key: string]: unknown;
}

export interface LiuYaoDongBian {
  movingCount?: number;
  bianGua?: { name: string };
  moves: LiuYaoMove[];
  guaFuYin?: boolean;
  guaFanYin?: boolean;
  blindEffects?: LiuYaoBlindEffect[];
}

export interface LiuYaoYongShen {
  key?: string; label?: string; yong?: string; secondary?: string | null; note?: string;
  roles?: { yuan?: string; ji?: string; chou?: string } | null;
  located?: {
    yong?: LiuYaoYongShenSlot | null;
    secondary?: LiuYaoYongShenSlot | null;
    yuan?: LiuYaoYongShenSlot | null;
    ji?: LiuYaoYongShenSlot | null;
    chou?: LiuYaoYongShenSlot | null;
  };
}

export interface LiuYaoRelatedGua {
  name?: string; index?: number; settings?: LiuYaoSettings; palaceType?: LiuYaoPalaceType;
  yaos?: LiuYaoYao[]; gans?: string[]; riYue?: LiuYaoRiYueData | null;
  guaShen?: { body?: string; onChart?: boolean } | null;
  liuShen?: LiuYaoLiuShenItem[] | null;
  shenSha?: LiuYaoShenShaData | null;
  fushenAll?: LiuYaoFushen[] | null;
  shiShen?: { pos?: number; zhi?: string; wuxing?: string; liuqin?: string; mode?: string } | null;
}

export type LiuYaoRelatedMap = Partial<Record<"bian" | "hu" | "fu" | "zong" | "cuo", LiuYaoRelatedGua | null>>;

export interface LiuYaoDuanJueXinpaiScore { score: number | string; grade: string; parts: string[]; note?: string }

export interface LiuYaoDuanJueData {
  anDong: number[];
  chongSan: number[];
  jueSheng: Array<{ pos: number; liuqin?: string; savers: string[] }>;
  heChong: Array<{ pos: number; liuqin?: string; by?: string; duan?: string }>;
  suiGuan?: { hits: Array<{ kind: string; pos?: number }>; duan?: string; shaMu?: boolean } | null;
  zhuGui?: { duan?: string } | null;
  wuGui?: { duan?: string } | null;
  mieMo?: { kind?: string; duan?: string; season?: string } | null;
  chengGang: number[];
  xieQi: Array<{ pos: number; duan?: string }>;
  suiJinFu: Array<{ kind: string; from: number; liuqin?: string; notes: string[] }>;
  feiFu: Array<{ pos: number; rel?: string; duan?: string; usable?: { usable?: boolean; reasons: string[] } | null }>;
  jinSuoShi?: Array<{ k: string; on?: boolean }> | null;
  xinpaiShi?: LiuYaoDuanJueXinpaiScore | null;
  xinpaiYong?: LiuYaoDuanJueXinpaiScore | null;
  xinpaiYongLiuqin?: string;
}

export interface LiuYaoGuFaData {
  shengJiang?: {
    zhongqi: string;
    upYao: { name: string; pos: number; zhi: string };
    downYao: { name: string; pos: number; zhi: string };
    upMatch: boolean;
    keSheng?: { fromPos: number; atZhi: string } | null;
  } | null;
  sixteen: Array<{ step: number; vname: string; name: string }>;
  sixteenPos?: { step: number; vname: string; duan?: string } | null;
  guaSheng?: { body: string; bodyWx: string; target: string; hits: Array<{ pos: number; liuqin: string; liushen?: string }> } | null;
  zhiFu?: { perFu: Array<{ jian: string; name: string; zhi: string; wuxing: string; yaoPos: number[] }>; noneOn?: boolean } | null;
  sanXian?: {
    seg: Array<{ side: string; pos: number; zhi: string; wuxing: string; liuqin: string; years: number; moving?: boolean }>;
    bianSeg?: Array<{ pos: number; zhi: string; zhu: string }> | null;
    shiYang: boolean;
    liuNian: Array<{ year: number; zhi: string }>;
  } | null;
  baJie?: { jie: string; map: Record<string, string>; neiTai?: { state?: string; isTai?: boolean } | null } | null;
  pastFuture?: { perYao: Array<{ pos: number; phase: string }> } | null;
}

export interface LiuYaoAnalysis {
  settings?: LiuYaoSettings;
  gua?: LiuYaoGuaInfo;
  guaName?: string;
  cast?: LiuYaoCastSummary;
  palaceType?: LiuYaoPalaceType;
  guaXing?: { ben?: string; bian?: string };
  heHui?: LiuYaoHeHui[];
  yaos?: LiuYaoYao[];
  guaShen?: { body?: string; onChart?: boolean } | null;
  yongShen?: LiuYaoYongShen | null;
  dongBian?: LiuYaoDongBian | null;
  shenSha?: LiuYaoShenShaData | null;
  shenShaEx?: { perYao?: LiuYaoShenShaPerYao[] } | null;
  liuShen?: LiuYaoLiuShenItem[] | null;
  fushenAll?: LiuYaoFushen[] | null;
  related?: LiuYaoRelatedMap | null;
  kongPair?: string;
  monthKong?: string;
  env?: Record<string, string>;
  gans?: string[];
  riYue?: LiuYaoRiYueData | null;
  nayinDay?: { name: string; wuxing: string } | null;
  shiShen?: { pos: number; zhi?: string; wuxing?: string; liuqin?: string; mode?: string } | null;
  duanJue?: LiuYaoDuanJueData | null;
  gufa?: LiuYaoGuFaData | null;
  yingqi?: LiuYaoYingQi | null;
  shiYingRel?: { shiPos: number; yingPos: number; shiYao: LiuYaoBasicYao; yingYao: LiuYaoBasicYao; rel: string; note: string } | null;
  guaBianDuan?: { ben: string; bian: string; duan: string } | null;
  dongTai?: { tai: string; count: number; note: string };
  jianYao?: Array<LiuYaoBasicYao & { pos: number; moving: boolean; tags: string[] }>;
  [key: string]: unknown;
}

export interface LiuYaoBoardChart<P extends object = Params> {
  id?: string;
  calculationId?: string;
  calculatedAt?: string;
  revision?: number;
  name?: string;
  kind?: string;
  params?: P;
}
