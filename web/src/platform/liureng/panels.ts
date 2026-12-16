/**
 * 大六壬右栏八面板（格局/信息/毕法/参考/概览/占断/取象/七政）数据入口。
 * 拆出上下文投影与信息分组至 panelsInfo.ts（零 explicit any）。
 */
import { computeLiurenCase, type LiurenComputeParams } from "./compute";
import * as LRConst from "./LRConst.js";
import {
  judgeKongWang,
  liurengWangXiang,
  resolveZhangShengKey,
} from "./LRZhangSheng.js";
import { BIFA_LIST, BIFA_MATCHERS, matchBiFa } from "./LRBiFaDoc.js";
import { computeFrontendShenSha, computeMonthShenSha, computeYearShenSha } from "./LRShenShaDoc.js";
import { buildXiangContext } from "./LRXiangDoc.js";
import { RELATED_BIFA, ZHANDUAN_CATEGORIES, ZHANDUAN_DOC } from "./LRZhanDuanDoc.js";
import { detectJianChuan } from "./LRJianChuanDoc.js";
import { analyzeDunGan, analyzeKongLocations, analyzeNianMing } from "./LRKongDunNianDoc.js";
import { detectGuiSpecials } from "./LRBiFa.js";
import { computeYingQi } from "./LRYingQiDoc.js";
import { buildSanChuanRelationFacts, sanChuanRelationSnapshotLines } from "./LRSanChuanRelationMini.jsx";
import {
  XIAO_JU_REFERENCE_TAB_KEYS,
  buildLiuRengReferenceBundle,
  buildOverviewReferenceText,
  buildQiZhengItems,
  buildReferenceDocumentText,
} from "./liurenReference.js";
import {
  buildEngineChartObject,
  buildEngineLiurengObject,
  buildInfoGroups,
  projectLiurenInfo,
  type LiurenBiFaItem,
  type LiurenContext,
  type LiurenDunItem,
  type LiurenEngineInput,
  type LiurenEngineKe,
  type LiurenEngineLayout,
  type LiurenEngineSanChuan,
  type LiurenGuiSpecialItem,
  type LiurenInfoGroup,
  type LiurenInfoProjection,
  type LiurenJianChuanItem,
  type LiurenKongLoc,
  type LiurenNianMingItem,
  type LiurenOverviewItem,
  type LiurenPanels,
  type LiurenQiZhengItem,
  type LiurenReferenceItem,
  type LiurenSanChuanRelationFacts,
  type LiurenShenShaBadgeItem,
  type LiurenXiangDetail,
  type LiurenXiangRow,
  type LiurenYingQiItem,
  type LiurenZhanCategory,
  type LiurenZhanDuanEntry,
} from "./panelsInfo";

export type { LiurenEngineInput, LiurenInfoGroup, LiurenInfoProjection, LiurenPanels };

const empty = (error?: string): LiurenPanels => ({ ok: false, error } as unknown as LiurenPanels);

/** 引擎层入口：由已定的四柱/月将/贵人法起右栏八面板（金标测试与日期入口共用）。 */
export function buildLiurenPanelsFromEngine(input: LiurenEngineInput): LiurenPanels {
  const touch = String(input.dayGanZi || "");
  if (touch.length < 2 || !(LRConst.ZiList as string[]).includes(touch.substring(1, 2))) {
    return empty("六壬右栏需要真实日干支");
  }
  const chartObj = buildEngineChartObject(input);
  const liureng = buildEngineLiurengObject(input);
  const bundle = buildLiuRengReferenceBundle(
    liureng,
    chartObj,
    input.guirengType,
    input.runyear ?? null,
    null,
    input.benMingBranch || input.prebuilt ? { benMingBranch: input.benMingBranch, prebuilt: input.prebuilt } : null,
  ) as {
    context?: LiurenContext;
    dage?: LiurenReferenceItem[];
    xiaoju?: LiurenReferenceItem[];
    overview?: LiurenOverviewItem[];
  };
  const context = bundle.context;
  if (!context || !context.dayGan) {
    return empty("六壬右栏上下文构建失败");
  }
  const elem = resolveZhangShengKey(input.zhangshengElem || "auto", context.dayGan, context.dayGanWuXing) as string;
  const tuMode = input.tuWangShuai === "huotu" ? "huotu" : "siji";

  const bifa = (matchBiFa(context) as LiurenBiFaItem[]).map((h) => ({ ...h }));
  const guiSpecials = detectGuiSpecials(context) as LiurenGuiSpecialItem[];
  const list = computeFrontendShenSha(context.dayGan, context.dayZhi, context.courseBranches) as LiurenShenShaBadgeItem[];
  const yearList = computeYearShenSha(
    context.yearBranch,
    input.yearShenShaSort || "sanyuan",
    context.courseBranches,
  ) as LiurenShenShaBadgeItem[];
  const monthList = computeMonthShenSha(context.monthBranch, context.courseBranches) as LiurenShenShaBadgeItem[];
  const jianchuan = (detectJianChuan(context.sanChuanBranches) as LiurenJianChuanItem | null) ?? null;
  const kongLoc = analyzeKongLocations(context) as LiurenKongLoc;
  const dun = analyzeDunGan(context) as LiurenDunItem[];
  const nianMing = analyzeNianMing(context) as LiurenNianMingItem[];
  const sanChuanBranches = context.sanChuanBranches || [];
  const wangShuai = sanChuanBranches
    .map((z, i) => {
      const wx = LRConst.GanZiWuXing[`${z || ""}`.trim().substring(0, 1)] || "";
      return {
        pos: ["初传", "中传", "末传"][i] || "",
        zhi: z,
        wx,
        ws: liurengWangXiang(wx, context.monthBranch, tuMode) as string,
      };
    })
    .filter((x) => Boolean(x.ws));
  const xunKongBranches = context.xunKongBranches || [];
  const kongZhenJia = xunKongBranches
    .map((z) => {
      const wx = LRConst.GanZiWuXing[`${z || ""}`.trim().substring(0, 1)] || "";
      const j = judgeKongWang(wx, context.monthBranch, tuMode) as { kind: string; ws: string; basis: string } | null;
      return j ? { zhi: z, wx, kind: j.kind, ws: j.ws, basis: j.basis, inSanChuan: sanChuanBranches.indexOf(z) >= 0 } : null;
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const courseBranches = context.courseBranches || [];
  const xiang: LiurenXiangRow[] = courseBranches
    .map((z) => {
      const cx = buildXiangContext(z, context.dayGan, elem) as LiurenXiangDetail | null;
      return cx ? { branch: z, xiang: cx } : null;
    })
    .filter((x): x is LiurenXiangRow => Boolean(x));

  const sanChuanRelationData = {
    branches: context.sanChuanBranches,
    gans: context.sanChuanGans || [],
    dayGan: context.dayGan || "",
    dayZhi: context.dayZhi || "",
    xunKong: context.xunKongBranches || [],
  };
  const sanChuanRelation = {
    facts: (buildSanChuanRelationFacts(sanChuanRelationData) as LiurenSanChuanRelationFacts | null) ?? null,
    lines: sanChuanRelationSnapshotLines(sanChuanRelationData) as string[],
  };

  const zhanKey = input.zhanCategory || "general";
  const byCategory: Record<string, LiurenZhanDuanEntry | null> = {};
  const branchGodMap = context.branchGodMap && typeof context.branchGodMap === "object"
    ? context.branchGodMap
    : null;
  const godValues = branchGodMap ? Object.keys(branchGodMap).map((k) => branchGodMap[k]!) : [];
  const yongLuo: string[] = [];
  if (context.ke1Up) yongLuo.push(`日干上神 ${String(context.ke1Up)}`);
  if (context.ke3Up) yongLuo.push(`日支上神 ${String(context.ke3Up)}`);
  if (context.runYearBranch) yongLuo.push(`年命 ${String(context.runYearBranch)}`);
  const bifaList = BIFA_LIST as LiurenBiFaItem[];
  const zhanduanCategories = ZHANDUAN_CATEGORIES as LiurenZhanCategory[];
  for (const category of zhanduanCategories) {
    const zd = (ZHANDUAN_DOC as Record<string, {
      name?: string;
      mainYong?: Array<{ role: string; mean: string }>;
      favor?: string[];
      avoid?: string[];
      sanChuanTip?: string;
      keyJiang?: string[];
    }>)[category.key];
    if (!zd) {
      byCategory[category.key] = null;
      continue;
    }
    const relNos = ((RELATED_BIFA as Record<string, number[]>)[category.key] || []);
    byCategory[category.key] = {
      key: category.key,
      name: zd.name || category.name,
      mainYong: (zd.mainYong || []).map((y) => `${y.role}：${y.mean}`),
      favor: zd.favor || [],
      avoid: zd.avoid || [],
      sanChuanTip: zd.sanChuanTip || "",
      relBifa: relNos
        .map((no) => bifaList.find((b) => b.no === no))
        .filter((b): b is LiurenBiFaItem => Boolean(b)),
      keyJiangPresent: (zd.keyJiang || []).filter((j) => godValues.indexOf(j) >= 0),
      keyJiangAbsent: (zd.keyJiang || []).filter((j) => godValues.indexOf(j) < 0),
      yongLuo,
    };
  }

  const projection: LiurenInfoProjection = {
    ...projectLiurenInfo(context, {
      year: input.yearGanZi,
      month: input.monthGanZi,
      day: input.dayGanZi,
      time: input.timeGanZi,
    }),
    zhangshengElem: elem,
  };

  const xiaoju = bundle.xiaoju || [];
  const qizheng = (buildQiZhengItems(chartObj) as LiurenQiZhengItem[])
    .filter((item) => Boolean(item.branch) && Number.isFinite(item.deg));
  const missing = ["日", "月", "水", "金", "火", "木", "土"].filter((name) => !qizheng.some((item) => item.name === name));
  return {
    ok: true,
    context,
    engine: {
      chartObj,
      liureng,
      layout: (context.layout || { downZi: [], upZi: [], houseTianJiang: [] }) as LiurenEngineLayout,
      ke: (context.keData || {}) as LiurenEngineKe,
      sanChuan: (context.sanChuan || {}) as LiurenEngineSanChuan,
    },
    input,
    zhangshengElem: elem,
    bifa,
    bifaAll: bifaList,
    bifaMatchers: new Set(Object.keys(BIFA_MATCHERS).map((k) => Number(k))),
    shensha: { list, yearList, monthList, guiSpecials, jianchuan, wangShuai, kongZhenJia, kongLoc, dun, nianMing },
    dage: bundle.dage || [],
    xiaoju,
    xiaojuMain: xiaoju.filter((item) => !XIAO_JU_REFERENCE_TAB_KEYS.has(item.key)),
    xiaojuReferences: xiaoju.filter((item) => XIAO_JU_REFERENCE_TAB_KEYS.has(item.key)),
    overview: bundle.overview || [],
    dageText: (item: unknown) => buildReferenceDocumentText(item, "dage") as string,
    xiaojuText: (item: unknown) => buildReferenceDocumentText(item, "xiaoju") as string,
    overviewText: (item: unknown) => buildOverviewReferenceText(item) as string,
    zhanduan: {
      categories: zhanduanCategories,
      byCategory,
      key: zhanKey,
      current: byCategory[zhanKey] || null,
    },
    yingqi: computeYingQi(context) as LiurenYingQiItem[],
    xiang,
    sanChuanRelation,
    qizheng,
    qizhengMissing: missing,
    info: { projection, groups: buildInfoGroups(context, projection, yearList) },
  };
}

/** 日期入口：起课后装配右栏八面板（月将/昼夜/贵人法/阴阳归属与盘面同一套选择）。 */
export function buildLiurenPanels(params: LiurenComputeParams & { zhanCategory?: string }): LiurenPanels {
  const computed = computeLiurenCase(params);
  if (!computed.ok || !computed.meta) {
    return empty(computed.error || "六壬起课失败");
  }
  const meta = computed.meta;
  const signList = LRConst.SignZiList as string[];
  const idx = signList.indexOf(meta.yue);
  const sign = LRConst.SignZiList && idx >= 0 ? SIGN_BY_INDEX[idx] : null;
  if (!sign) {
    return empty(`月将「${meta.yue}」无法映射到太阳星座，右栏无法起课`);
  }
  return buildLiurenPanelsFromEngine({
    dayGanZi: meta.dayGanZi,
    timeGanZi: meta.timeGanZi || `甲${meta.hourZhi}`,
    monthGanZi: meta.monthGanZi,
    yearGanZi: meta.yearGanZi || meta.monthGanZi,
    sign,
    isDiurnal: !!meta.isDiurnal,
    guirengType: Number(meta.guirengType ?? 2),
    tuWangShuai: params.tuWangShuai,
    yearShenShaSort: params.yearShenShaSort,
    zhanCategory: params.zhanCategory,
  });
}

/** SignZiList（戌→Aries…亥→Pisces）与星座名反查表（与 compute.ts signForYuejiang 互逆）。 */
const SIGN_BY_INDEX = [
  "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
  "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
];
