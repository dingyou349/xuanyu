/**
 * 大六壬右栏八面板（格局/信息/毕法/参考/概览/占断/取象/七政）数据入口。
 *
 * 计算链全部来自原版：
 *  - 天地盘/四课/三传/旬空/神煞池：`liurenReference.js`（lrzhan/LiuRengMain.js 逐字提取段，
 *    buildLiuRengReferenceBundle → buildLiuRengReferenceContext）；
 *  - 毕法：`LRBiFaDoc.js`（原版 matchBiFa）；神煞：`LRShenShaDoc.js`；取象：`LRXiangDoc.js`；
 *    占断：`LRZhanDuanDoc.js`；间传/全局：`LRJianChuanDoc.js`；旬空落点/遁干/年命：`LRKongDunNianDoc.js`；
 *    贵神特殊态：`LRBiFa.js`；应期：`LRYingQiDoc.js`；三传关系：`LRSanChuanRelationMini.jsx`；
 *    七政：`liurenReference.js` 的 buildQiZhengItems。
 *  - 旬（旬首/旬尾/旬空/遁丁）由原版 `LRConst.getXun`（日柱所在旬十支）推导。
 *
 * 不编造：原版由后端神煞表提供的 gods/godsGan/godsMonth/godsZi/godsYear 未随包 → 传空表，
 * 依赖它们的命门如实不命中；缺星历时七政只有太阳（月将）一项。
 */
import { computeLiurenCase, type LiurenComputeParams } from "./compute";
import * as LRConst from "./LRConst.js";
import { ZSList, ZhangSheng, judgeKongWang, liurengWangXiang } from "./LRZhangSheng.js";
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

export interface LiurenEngineInput {
  dayGanZi: string;
  timeGanZi: string;
  monthGanZi: string;
  yearGanZi: string;
  /** 月将对应之太阳星座（getChartYue 口径：LRConst.SignZiList 反查） */
  sign: string;
  isDiurnal: boolean;
  guirengType: number;
  /** 土旺衰：'siji'（四季月土旺·默认）/ 'huotu' */
  tuWangShuai?: "siji" | "huotu";
  /** 年神排序：'sanyuan'（四利三元·默认）/ 'suigui' */
  yearShenShaSort?: "sanyuan" | "suigui";
  /** 占断占事类型（ZHANDUAN_CATEGORIES 的 key；默认 general） */
  zhanCategory?: string;
  /** 起课所依日干五行（未传则按日干推算） */
  zhangshengElem?: string;
  /** 行年（择日/年命盘专用；主页起课不传）。 */
  runyear?: any;
  /** 本命支（年命上神、空亡取用；未传则不产出该位）。 */
  benMingBranch?: string;
  /** 已起好的课（择日扫描侧复用，避免重算三传入参）。 */
  prebuilt?: any;
}

/** 起课图（与原版 chartObj 同构；星历缺省时 objects 只有太阳 = 月将）。 */
export function buildEngineChartObject(input: LiurenEngineInput): any {
  return {
    objects: [{ id: "Sun", sign: input.sign, lon: 15 }],
    isDiurnal: !!input.isDiurnal,
    nongli: {
      dayGanZi: input.dayGanZi,
      time: input.timeGanZi,
      monthGanZi: input.monthGanZi,
      yearGanZi: input.yearGanZi,
    },
  };
}

/**
 * 原版 liureng 数据对象（右栏上下文消费）。
 * 旬 = 原版 LRConst.getXun（日柱所在旬十支）：旬首甲X / 旬尾癸Z / 旬空二支 / 遁丁丁Y。
 * gods 只给可得字段（日支驿马 = 原版 LRConst.ZiYiMa 表）；后端神煞表不编造。
 */
export function buildEngineLiurengObject(input: LiurenEngineInput): any {
  const dayGan = input.dayGanZi.substring(0, 1);
  const dayZhi = input.dayGanZi.substring(1, 2);
  const xunBranches: string[] = LRConst.getXun(dayGan, dayZhi) || [];
  const xunKong = (LRConst.ZiList as string[]).filter((z) => xunBranches.indexOf(z) < 0);
  const monthBranch = input.monthGanZi.substring(1, 2);
  const season: Record<string, string> = {};
  for (const z of LRConst.ZiList as string[]) {
    season[z] = liurengWangXiang(LRConst.GanZiWuXing[z] || "", monthBranch, "siji");
  }
  const dingBranch = xunBranches[3] || "";
  return {
    xun: {
      旬首: xunBranches.length === 10 ? `甲${xunBranches[0]}` : "",
      旬尾: xunBranches.length === 10 ? `癸${xunBranches[9]}` : "",
      旬空: xunKong.join(""),
      遁丁: dingBranch ? `丁${dingBranch}` : "",
      旬丁: dingBranch ? `丁${dingBranch}` : "",
    },
    gods: { 驿马: LRConst.ZiYiMa[dayZhi] || "" },
    season,
    fourColumns: {
      year: { ganzi: input.yearGanZi },
      month: { ganzi: input.monthGanZi },
      day: { ganzi: input.dayGanZi },
      time: { ganzi: input.timeGanZi },
    },
    godsGan: {},
    godsMonth: {},
    godsZi: {},
    godsYear: { taisui1: {} },
  };
}

/** 信息面板投影（与金标生成器 harness 的同名函数同口径）。 */
export function projectLiurenInfo(context: any, fourColumns?: Record<string, string>): any {
  return {
    fourColumns: fourColumns || {},
    dayGanZi: context.dayGanZi,
    dayGan: context.dayGan,
    dayZhi: context.dayZhi,
    yearBranch: context.yearBranch,
    monthBranch: context.monthBranch,
    timeBranch: context.timeBranch,
    yueGeneralBranch: context.yueGeneralBranch,
    guizi: context.guizi,
    dayGuiBranch: context.dayGuiBranch,
    nightGuiBranch: context.nightGuiBranch,
    dayNight: context.dayNight,
    xunHeadGanZi: context.xunHeadGanZi,
    xunHeadBranch: context.xunHeadBranch,
    xunTailBranch: context.xunTailBranch,
    xunKongBranches: context.xunKongBranches,
    yiMaBranches: context.yiMaBranches,
    dingHorseBranches: context.dingHorseBranches,
    horseBranches: context.horseBranches,
    ke1Up: context.ke1Up,
    ke3Up: context.ke3Up,
    runYearBranch: context.runYearBranch,
    courseName: context.courseName,
    sanChuanText: context.sanChuanText,
    sanChuanGodText: context.sanChuanGodText,
    season: context.season,
    seasonMap: context.seasonMap,
    guChenBranch: context.guChenBranch,
    guaSuBranch: context.guaSuBranch,
    panStyleName: context.panStyle ? context.panStyle.name : "",
    jieqi: context.jieqi,
    zhangshengElem: context.dayGanWuXing || "",
  };
}

export interface LiurenPanels {
  ok: boolean;
  error?: string;
  context: any;
  engine: { chartObj: any; liureng: any; layout: any; ke: any; sanChuan: any };
  input: LiurenEngineInput;
  zhangshengElem: string;
  bifa: any[];
  bifaAll: any[];
  bifaMatchers: Set<number>;
  shensha: {
    list: any[];
    yearList: any[];
    monthList: any[];
    guiSpecials: any[];
    jianchuan: any;
    wangShuai: any[];
    kongZhenJia: any[];
    kongLoc: any;
    dun: any[];
    nianMing: any[];
  };
  dage: any[];
  xiaoju: any[];
  xiaojuMain: any[];
  xiaojuReferences: any[];
  overview: any[];
  dageText: (item: any) => string;
  xiaojuText: (item: any) => string;
  overviewText: (item: any) => string;
  zhanduan: {
    categories: any[];
    byCategory: Record<string, any | null>;
    key: string;
    current: any | null;
  };
  yingqi: any[];
  xiang: Array<{ branch: string; xiang: any }>;
  sanChuanRelation: { facts: any; lines: string[] };
  qizheng: any[];
  info: { projection: any; groups: Array<{ title: string; rows: Array<{ key: string; value: string }> }> };
}

const empty = (error?: string): LiurenPanels => ({ ok: false, error } as any);

/** 引擎层入口：由已定的四柱/月将/贵人法起右栏八面板（金标测试与日期入口共用）。 */
export function buildLiurenPanelsFromEngine(input: LiurenEngineInput): LiurenPanels {
  const touch = String(input.dayGanZi || "");
  if (touch.length < 2 || !(LRConst.ZiList as string[]).includes(touch.substring(1, 2))) {
    return empty("六壬右栏需要真实日干支");
  }
  const chartObj = buildEngineChartObject(input);
  const liureng = buildEngineLiurengObject(input);
  const bundle: any = buildLiuRengReferenceBundle(liureng, chartObj, input.guirengType, input.runyear ?? null, null,
    input.benMingBranch || input.prebuilt ? { benMingBranch: input.benMingBranch, prebuilt: input.prebuilt } : null);
  const context: any = bundle.context;
  if (!context || !context.dayGan) {
    return empty("六壬右栏上下文构建失败");
  }
  const elem = context.dayGanWuXing;
  const tuMode = input.tuWangShuai === "huotu" ? "huotu" : "siji";

  const bifa = matchBiFa(context).map((h: any) => ({ ...h }));
  const guiSpecials = detectGuiSpecials(context);
  const list = computeFrontendShenSha(context.dayGan, context.dayZhi, context.courseBranches);
  const yearList = computeYearShenSha(context.yearBranch, input.yearShenShaSort || "sanyuan", context.courseBranches);
  const monthList = computeMonthShenSha(context.monthBranch, context.courseBranches);
  const jianchuan = detectJianChuan(context.sanChuanBranches);
  const kongLoc = analyzeKongLocations(context);
  const dun = analyzeDunGan(context);
  const nianMing = analyzeNianMing(context);
  const wangShuai = (context.sanChuanBranches || [])
    .map((z: string, i: number) => {
      const wx = LRConst.GanZiWuXing[`${z || ""}`.trim().substring(0, 1)] || "";
      return { pos: ["初传", "中传", "末传"][i] || "", zhi: z, wx, ws: liurengWangXiang(wx, context.monthBranch, tuMode) };
    })
    .filter((x: any) => x.ws);
  const kongZhenJia = (context.xunKongBranches || [])
    .map((z: string) => {
      const wx = LRConst.GanZiWuXing[`${z || ""}`.trim().substring(0, 1)] || "";
      const j = judgeKongWang(wx, context.monthBranch, tuMode);
      return j ? { zhi: z, wx, kind: j.kind, ws: j.ws, basis: j.basis, inSanChuan: (context.sanChuanBranches || []).indexOf(z) >= 0 } : null;
    })
    .filter(Boolean);

  const xiang = (context.courseBranches || [])
    .map((z: string) => {
      const cx = buildXiangContext(z, context.dayGan, elem);
      return cx ? { branch: z, xiang: cx } : null;
    })
    .filter(Boolean) as Array<{ branch: string; xiang: any }>;

  const sanChuanRelationData = {
    branches: context.sanChuanBranches,
    gans: context.sanChuanGans || [],
    dayGan: context.dayGan || "",
    dayZhi: context.dayZhi || "",
    xunKong: context.xunKongBranches || [],
  };
  const sanChuanRelation = {
    facts: buildSanChuanRelationFacts(sanChuanRelationData),
    lines: sanChuanRelationSnapshotLines(sanChuanRelationData),
  };

  const zhanKey = input.zhanCategory || "general";
  const byCategory: Record<string, any | null> = {};
  const godValues = context.branchGodMap ? Object.keys(context.branchGodMap).map((k) => context.branchGodMap[k]) : [];
  const yongLuo: string[] = [];
  if (context.ke1Up) yongLuo.push(`日干上神 ${context.ke1Up}`);
  if (context.ke3Up) yongLuo.push(`日支上神 ${context.ke3Up}`);
  if (context.runYearBranch) yongLuo.push(`年命 ${context.runYearBranch}`);
  for (const category of ZHANDUAN_CATEGORIES) {
    const zd = ZHANDUAN_DOC[category.key];
    if (!zd) {
      byCategory[category.key] = null;
      continue;
    }
    byCategory[category.key] = {
      key: category.key,
      name: zd.name,
      mainYong: (zd.mainYong || []).map((y: any) => `${y.role}：${y.mean}`),
      favor: zd.favor || [],
      avoid: zd.avoid || [],
      sanChuanTip: zd.sanChuanTip || "",
      relBifa: (RELATED_BIFA[category.key] || [])
        .map((no: number) => BIFA_LIST.find((b: any) => b.no === no))
        .filter(Boolean),
      keyJiangPresent: (zd.keyJiang || []).filter((j: string) => godValues.indexOf(j) >= 0),
      keyJiangAbsent: (zd.keyJiang || []).filter((j: string) => godValues.indexOf(j) < 0),
      yongLuo,
    };
  }

  const projection = projectLiurenInfo(context, {
    year: input.yearGanZi,
    month: input.monthGanZi,
    day: input.dayGanZi,
    time: input.timeGanZi,
  });

  const xiaoju: any[] = bundle.xiaoju || [];
  return {
    ok: true,
    context,
    engine: { chartObj, liureng, layout: context.layout, ke: context.keData, sanChuan: context.sanChuan },
    input,
    zhangshengElem: elem,
    bifa,
    bifaAll: BIFA_LIST,
    bifaMatchers: new Set(Object.keys(BIFA_MATCHERS).map((k) => Number(k))),
    shensha: { list, yearList, monthList, guiSpecials, jianchuan, wangShuai, kongZhenJia, kongLoc, dun, nianMing },
    dage: bundle.dage || [],
    xiaoju,
    xiaojuMain: xiaoju.filter((item: any) => !XIAO_JU_REFERENCE_TAB_KEYS.has(item.key)),
    xiaojuReferences: xiaoju.filter((item: any) => XIAO_JU_REFERENCE_TAB_KEYS.has(item.key)),
    overview: bundle.overview || [],
    dageText: (item: any) => buildReferenceDocumentText(item, "dage"),
    xiaojuText: (item: any) => buildReferenceDocumentText(item, "xiaoju"),
    overviewText: (item: any) => buildOverviewReferenceText(item),
    zhanduan: {
      categories: ZHANDUAN_CATEGORIES,
      byCategory,
      key: zhanKey,
      current: byCategory[zhanKey] || null,
    },
    yingqi: computeYingQi(context),
    xiang,
    sanChuanRelation,
    qizheng: buildQiZhengItems(chartObj),
    info: { projection, groups: buildInfoGroups(context, projection, yearList) },
  };
}

/** 信息面板分组（原版「信息」tab 的 9 组口径；后端神煞表未随包的组如实写未取数）。 */
function buildInfoGroups(
  context: any,
  projection: any,
  yearList: any[],
): Array<{ title: string; rows: Array<{ key: string; value: string }> }> {
  const dash = (v: unknown) => (v === null || v === undefined || v === "" ? "未取数" : String(v));
  const four = projection.fourColumns || {};
  const yearSeven = ["岁驾", "丧门", "官符", "死符", "岁破", "吊客", "病符"].map((name) => {
    const src = yearList.find((s: any) => (name === "岁驾" ? s.name === "太岁" : s.name === name));
    return { key: name, value: src ? src.branch : "未取数" };
  });
  const zhangsheng = (ZSList as string[]).map((item) => ({
    key: item,
    value: ZhangSheng.wxphase[`${projection.zhangshengElem}_${item}`] || "未取数",
  }));
  const rowsOf = (map: Record<string, string> | null | undefined) =>
    map && Object.keys(map).length
      ? Object.keys(map).map((key) => ({ key, value: dash(map[key]) }))
      : [];
  return [
    {
      title: "四柱",
      rows: [
        { key: "年柱", value: dash(four.year) },
        { key: "月柱", value: dash(four.month) },
        { key: "日柱", value: dash(four.day) },
        { key: "时柱", value: dash(four.time) },
      ],
    },
    {
      title: "起课",
      rows: [
        { key: "月将", value: dash(projection.yueGeneralBranch) },
        { key: "占时", value: dash(projection.timeBranch) },
        { key: "昼夜", value: projection.dayNight === "昼" ? "昼占" : "夜占" },
        { key: "贵人", value: dash(projection.guizi) },
        { key: "昼贵位", value: dash(projection.dayGuiBranch) },
        { key: "夜贵位", value: dash(projection.nightGuiBranch) },
        { key: "盘式", value: dash(projection.panStyleName) },
        { key: "节气", value: dash(projection.jieqi) },
      ],
    },
    {
      title: "课体",
      rows: [
        { key: "课式", value: dash(projection.courseName) },
        { key: "三传", value: dash(projection.sanChuanText) },
        { key: "三传天将", value: dash(projection.sanChuanGodText) },
        { key: "干上神", value: dash(projection.ke1Up) },
        { key: "支上神", value: dash(projection.ke3Up) },
      ],
    },
    {
      title: "旬日",
      rows: [
        { key: "旬空", value: dash((projection.xunKongBranches || []).join("")) },
        { key: "旬首", value: dash(projection.xunHeadGanZi) },
        { key: "旬尾", value: projection.xunTailBranch ? `癸${projection.xunTailBranch}` : "未取数" },
        { key: "遁丁", value: (projection.dingHorseBranches || []).join("") || "未取数" },
      ],
    },
    {
      title: "驿马",
      rows: [
        { key: "日马", value: dash((projection.yiMaBranches || []).join("")) },
        { key: "丁马", value: dash((projection.dingHorseBranches || []).join("")) },
        { key: "孤辰", value: dash(projection.guChenBranch) },
        { key: "寡宿", value: dash(projection.guaSuBranch) },
      ],
    },
    { title: "旺衰（以月令）", rows: rowsOf(projection.seasonMap) },
    { title: "年煞（四利三元序）", rows: yearSeven },
    { title: `${projection.zhangshengElem || ""}十二长生`, rows: zhangsheng },
    {
      title: "行年 / 本命",
      rows: [
        { key: "行年", value: dash(projection.runYearBranch) },
        { key: "本命", value: dash(context.benMingBranch) },
      ],
    },
    {
      title: "神煞表（基础 / 干煞 / 月煞 / 支煞）",
      rows: [
        { key: "基础神煞", value: "未取数（后端神煞表未随包）" },
        { key: "干煞", value: "未取数（同上）" },
        { key: "月煞", value: "未取数（同上）" },
        { key: "支煞", value: "未取数（同上）" },
      ],
    },
  ];
}

/** 日期入口：起课后装配右栏八面板（月将/昼夜/贵人法/阴阳归属与盘面同一套选择）。 */
export function buildLiurenPanels(params: LiurenComputeParams & { zhanCategory?: string }): LiurenPanels {
  const computed = computeLiurenCase(params);
  if (!computed.ok || !computed.meta) {
    return empty(computed.error || "六壬起课失败");
  }
  const meta: any = computed.meta;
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
    tuWangShuai: (params as any).tuWangShuai,
    yearShenShaSort: (params as any).yearShenShaSort,
    zhanCategory: (params as any).zhanCategory,
  });
}

/** SignZiList（戌→Aries…亥→Pisces）与星座名反查表（与 compute.ts signForYuejiang 互逆）。 */
const SIGN_BY_INDEX = [
  "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
  "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
];
