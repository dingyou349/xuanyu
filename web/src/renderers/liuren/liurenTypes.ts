import type { LiurenPanels } from "../../platform/liureng/panels";
import type { buildLiurenWorkbenchPan } from "../../platform/liureng/workbench";

export type {
  LiurenBiFaItem,
  LiurenDunItem,
  LiurenGuiSpecialItem,
  LiurenJianChuanItem,
  LiurenKongLoc,
  LiurenKongLocHit,
  LiurenKongZhenJiaItem,
  LiurenNianMingItem,
  LiurenOverviewItem,
  LiurenQiZhengItem,
  LiurenReferenceItem,
  LiurenShenShaBadgeItem,
  LiurenShenShaData,
  LiurenWangShuaiItem,
  LiurenXianKongItem,
  LiurenXiangDetail,
  LiurenXiangRelationNote,
  LiurenXiangRow,
  LiurenXiangWuxing,
  LiurenYingQiItem,
  LiurenZhanCategory,
  LiurenZhanDuanEntry,
} from "../../platform/liureng/panelsTypes";

export type LiurenCourse = ReturnType<typeof buildLiurenWorkbenchPan>;

export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export interface LiurenBackendNongli {
  solarTime?: string;
  birth?: string;
  year?: string;
  yearJieqi?: string;
  yearGanZi?: string;
  monthGanZi?: string;
  dayGanZi?: string;
  time?: string;
  [key: string]: unknown;
}

export interface LiurenBackendPayload {
  nongli?: LiurenBackendNongli;
  fourColumns?: Record<string, { ganzi?: string; ganZhi?: string; [key: string]: unknown }>;
  xun?: {
    旬首?: string;
    旬尾?: string;
    旬空?: string;
    遁丁?: string;
    旬丁?: string;
    [key: string]: unknown;
  };
  gods?: {
    驿马?: string;
    禄勋?: string;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface LiurenAstroChartPayload {
  isDiurnal?: boolean;
  objects?: Array<{
    id?: string;
    sign?: string;
    lon?: number;
    lonspeed?: number;
    [key: string]: unknown;
  }>;
  [key: string]: unknown;
}

export interface LiurenCalendarResponse {
  result?: {
    liureng?: LiurenBackendPayload;
  };
}

export interface LiurenAstroResponse {
  result?: {
    chart?: LiurenAstroChartPayload;
  };
}

export interface LiurenSquareComputed {
  layout?: {
    downZi?: string[];
    upZi?: string[];
    houseTianJiang?: string[];
    guizi?: string;
    [key: string]: unknown;
  } | null;
  ke?: {
    raw?: string[][];
    [key: string]: unknown;
  } | null;
  sanChuan?: {
    name?: string;
    cuang?: string[];
    tianJiang?: string[];
    liuQin?: string[];
    dunGan?: string[];
    [key: string]: unknown;
  } | null;
  meta?: {
    dayGanZi?: string;
    hourZhi?: string;
    yue?: string;
    isDiurnal?: boolean;
    [key: string]: unknown;
  } | null;
  [key: string]: unknown;
}

export interface LiurenSquareBackend {
  xun?: {
    旬空?: string;
    旬首?: string;
    [key: string]: unknown;
  } | null;
  gods?: {
    驿马?: string;
    禄勋?: string;
    [key: string]: unknown;
  } | null;
  [key: string]: unknown;
}

export interface LiurenDaGeMetaEntry {
  highlight?: string;
  summary?: string;
  keywords?: string;
}

export interface LiurenSanChuanRelationData {
  branches: string[];
  gans: string[];
  dayGan: string;
  dayZhi: string;
  xunKong: string[];
}

export const BIFA_XINJUE_NOS: readonly number[] = [93, 94, 96, 97, 98, 99, 100];

export function buildSanChuanRelationData(
  panels: LiurenPanels,
): LiurenSanChuanRelationData | null {
  if (!panels.sanChuanRelation.facts) return null;
  return {
    branches: panels.context.sanChuanBranches || [],
    gans: panels.context.sanChuanGans || [],
    dayGan: panels.context.dayGan || "",
    dayZhi: panels.context.dayZhi || "",
    xunKong: panels.context.xunKongBranches || [],
  };
}
