/**
 * 大六壬右栏引擎上下文构建与信息分组投影（拆自 liureng/panels.ts，零 explicit any）。
 */
import * as LRConst from "./LRConst.js";
import {
  ZSList,
  liurengWangXiang,
  zhangShengBranchOf,
  zhangShengKeyShort,
} from "./LRZhangSheng.js";
import type {
  LiurenContext,
  LiurenEngineInput,
  LiurenInfoGroup,
  LiurenInfoProjection,
  LiurenPanels,
  LiurenRecord,
  LiurenShenShaBadgeItem,
} from "./panelsTypes";

export type {
  LiurenBiFaItem,
  LiurenContext,
  LiurenDunItem,
  LiurenEngineInput,
  LiurenEngineKe,
  LiurenEngineLayout,
  LiurenEngineSanChuan,
  LiurenGuiSpecialItem,
  LiurenInfoGroup,
  LiurenInfoProjection,
  LiurenJianChuanItem,
  LiurenKongLoc,
  LiurenKongLocHit,
  LiurenKongZhenJiaItem,
  LiurenNianMingItem,
  LiurenOverviewItem,
  LiurenPanels,
  LiurenQiZhengItem,
  LiurenRecord,
  LiurenReferenceItem,
  LiurenSanChuanRelationFacts,
  LiurenSanChuanRelationLink,
  LiurenSanChuanRelationNode,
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
} from "./panelsTypes";

/** 优先读取预建课盘的同课星历。无星历时只为旧起课入口提供月将星座。 */
export function buildEngineChartObject(input: LiurenEngineInput): LiurenRecord {
  const objects = input.prebuilt?.chartLite?.objects;
  return {
    objects: Array.isArray(objects) ? objects : [{ id: "Sun", sign: input.sign }],
    isDiurnal: !!input.isDiurnal,
    nongli: {
      dayGanZi: input.dayGanZi,
      time: input.timeGanZi,
      monthGanZi: input.monthGanZi,
      yearGanZi: input.yearGanZi,
    },
  };
}

/** 原版 liureng 数据对象（右栏上下文消费）。 */
export function buildEngineLiurengObject(input: LiurenEngineInput): LiurenRecord {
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
export function projectLiurenInfo(context: LiurenContext, fourColumns?: Record<string, string>): LiurenInfoProjection {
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
    xunKongBranches: context.xunKongBranches || [],
    yiMaBranches: context.yiMaBranches || [],
    dingHorseBranches: context.dingHorseBranches || [],
    horseBranches: context.horseBranches || [],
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
    panStyleName: context.panStyle?.name ? String(context.panStyle.name) : "",
    jieqi: context.jieqi,
    zhangshengElem: String(context.dayGanWuXing || ""),
  };
}

/** 信息面板分组（原版「信息」tab 的 9 组口径；后端神煞表未随包的组如实写未取数）。 */
export function buildInfoGroups(
  context: LiurenContext,
  projection: LiurenInfoProjection,
  yearList: LiurenShenShaBadgeItem[],
): LiurenInfoGroup[] {
  const dash = (v: unknown) => (v === null || v === undefined || v === "" ? "暂无数据" : String(v));
  const four = projection.fourColumns || {};
  const yearSeven = ["岁驾", "丧门", "官符", "死符", "岁破", "吊客", "病符"].map((name) => {
    const src = yearList.find((s) => (name === "岁驾" ? s.name === "太岁" : s.name === name));
    return { key: name, value: src?.branch ? src.branch : "暂无数据" };
  });
  const zhangsheng = (ZSList as string[]).map((item) => ({
    key: item,
    value: zhangShengBranchOf(projection.zhangshengElem, item) || "暂无数据",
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
        { key: "旬尾", value: projection.xunTailBranch ? `癸${String(projection.xunTailBranch)}` : "暂无数据" },
        { key: "遁丁", value: (projection.dingHorseBranches || []).join("") || "暂无数据" },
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
    { title: `${zhangShengKeyShort(projection.zhangshengElem) || ""}十二长生`, rows: zhangsheng },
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
        { key: "基础神煞", value: "暂无数据（当前版本暂不支持该项神煞）" },
        { key: "干煞", value: "暂无数据（同上）" },
        { key: "月煞", value: "暂无数据（同上）" },
        { key: "支煞", value: "暂无数据（同上）" },
      ],
    },
  ];
}
