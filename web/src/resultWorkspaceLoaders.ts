import { resultWorkspace } from "./components/workbench/resultWorkspace";
import { preloadAuxiliaryWorkspace } from "./renderers/auxiliary/auxiliaryWorkspaces";
import { SHUSUAN_KINDS } from "./renderers/shusuan/shusuanPageSettings";
import { ZERI_WORKBENCHES, zeriWorkbenchOf } from "./renderers/zeri/zeriWorkbenches";

export const resultPanelWorkspace = resultWorkspace(() => import("./ResultPanel").then(module => module.ResultPanel));
export const moduleResultsWorkspace = resultWorkspace(() => import("./ModuleResults").then(module => module.ModuleResults));
export const astroResultWorkspace = resultWorkspace(() => import("./renderers/astro/AstroStudio").then(module => module.AstroStudio));
export const baZiResultWorkspace = resultWorkspace(() => import("./renderers/bazi/BaZiStudio").then(module => module.BaZiStudio));
export const ziWeiResultWorkspace = resultWorkspace(() => import("./renderers/ziwei/ZiWeiStudio").then(module => module.ZiWeiStudio));
export const qiZhengResultWorkspace = resultWorkspace(() => import("./renderers/qizheng/QiZhengStudio").then(module => module.QiZhengStudio));
export const vedicResultWorkspace = resultWorkspace(() => import("./renderers/vedic/VedicStudio").then(module => module.VedicStudio));
export const tarotResultWorkspace = resultWorkspace(() => import("./renderers/tarot/TarotSpread").then(module => module.TarotSpreadBoard));
export const auxiliaryResultWorkspace = resultWorkspace(() => import("./renderers/auxiliary/AuxiliaryChartBoard").then(module => module.AuxiliaryChartBoard));
export const relativeResultWorkspace = resultWorkspace(() => import("./renderers/relative/RelativeWorkbench").then(module => module.RelativeWorkbench));
export const shuSuanResultWorkspace = resultWorkspace(() => import("./renderers/shusuan/ShuSuanBoard").then(module => module.ShuSuanBoard));
export const derivedResultWorkspace = resultWorkspace(() => import("./direction/AstroOriginalDerivedPanel").then(module => module.AstroOriginalDerivedPanel));
export const progressionResultWorkspace = resultWorkspace(() => import("./direction/AstroSwissOriginalPanels").then(module => module.SwissProgressionPanel));
export const profectionResultWorkspace = resultWorkspace(() => import("./direction/AstroProfectionOriginalPanel").then(module => module.AstroProfectionOriginalPanel));
export const solarArcResultWorkspace = resultWorkspace(() => import("./direction/AstroTrueSolarArcTransitPanel").then(module => module.AstroTrueSolarArcTransitPanel));
export const planetaryArcResultWorkspace = resultWorkspace(() => import("./direction/AstroPlanetaryArcNativePanel").then(module => module.AstroPlanetaryArcNativePanel));
export const solarLunarReturnResultWorkspace = resultWorkspace(() => import("./direction/AstroSolarLunarReturnOriginalPanel").then(module => module.AstroSolarLunarReturnOriginalPanel));
export const zodiacalReleaseResultWorkspace = resultWorkspace(() => import("./direction/AstroZodiacalReleaseOriginalPanel").then(module => module.AstroZodiacalReleaseOriginalPanel));
export const spaceChartResultWorkspace = resultWorkspace(() => import("./renderers/space/SpaceChartWorkspace").then(module => module.SpaceChartWorkspace));
export const zeriResultWorkspace = resultWorkspace(() => import("./renderers/zeri/ZeriBoard").then(module => module.ZeriBoard));
export const calendarResultWorkspace = resultWorkspace(() => import("./renderers/calendar/CalendarAlmanacBoard").then(module => module.CalendarAlmanacBoard));
export const riziResultWorkspace = resultWorkspace(() => import("./renderers/calendar/RiziDayPanel").then(module => module.RiziDayPanel));
export const sanshiResultWorkspace = resultWorkspace(() => import("./renderers/sanshi/SanShiUnitedPanel").then(module => module.SanShiUnitedPanel));

export const cetianResultWorkspace = resultWorkspace(() => import("./renderers/cetian/CetianWorkbench").then(module => module.CetianWorkbench));
export const xianQinResultWorkspace = resultWorkspace(() => import("./renderers/xianqin/XianQinWorkbench").then(module => module.XianQinWorkbench));
export const yiZhangJingResultWorkspace = resultWorkspace(() => import("./renderers/yizhangjing/YiZhangJingPanel").then(module => module.YiZhangJingPanel));
export const eastAsiaResultWorkspace = resultWorkspace(() => import("./renderers/eastasia/EastAsiaPanel").then(module => module.EastAsiaPanel));
export const zhufangResultWorkspace = resultWorkspace(() => import("./renderers/zhufang/ZhufangPanel").then(module => module.ZhufangPanel));
export const suZhanResultWorkspace = resultWorkspace(() => import("./renderers/suzhan/SuZhanPanel").then(module => module.SuZhanPanel));
export const jinKouResultWorkspace = resultWorkspace(() => import("./renderers/jinkou/JinKouBoard").then(module => module.JinKouBoard));
export const tongSheFaResultWorkspace = resultWorkspace(() => import("./renderers/tongshefa/TongSheFaPanel").then(module => module.TongSheFaPanel));
export const wangJiResultWorkspace = resultWorkspace(() => import("./renderers/divination/WangJiBoard").then(module => module.WangJiBoard));
export const wuZhaoResultWorkspace = resultWorkspace(() => import("./renderers/divination/WuZhaoBoard").then(module => module.WuZhaoBoard));
export const taiXuanResultWorkspace = resultWorkspace(() => import("./renderers/divination/TaiXuanBoard").then(module => module.TaiXuanBoard));
export const guiceResultWorkspace = resultWorkspace(() => import("./renderers/divination/GuiceBoard").then(module => module.GuiceBoard));
export const xiaoLiuRenResultWorkspace = resultWorkspace(() => import("./renderers/divination/XiaoLiuRenBoard").then(module => module.XiaoLiuRenBoard));
export const xiaoChengTuResultWorkspace = resultWorkspace(() => import("./renderers/divination/XiaoChengTuPanel").then(module => module.XiaoChengTuPanel));
export const feiGongResultWorkspace = resultWorkspace(() => import("./renderers/divination/FeiGongBoard").then(module => module.FeiGongBoard));
export const jingJueResultWorkspace = resultWorkspace(() => import("./renderers/divination/JingJueBoard").then(module => module.JingJueBoard));
export const shenYiShuResultWorkspace = resultWorkspace(() => import("./renderers/divination/ShenYiShuBoard").then(module => module.ShenYiShuBoard));
export const geoMancyResultWorkspace = resultWorkspace(() => import("./renderers/geomancy/GeomancyBoard").then(module => module.GeoMancyBoard));
export const lingQiJingResultWorkspace = resultWorkspace(() => import("./renderers/lingqi/LingQiJingBoard").then(module => module.LingQiJingBoard));

const dedicatedRenderers = new Map<string, () => Promise<unknown>>([
  ["astrology", astroResultWorkspace.preload],
  ["bazi", baZiResultWorkspace.preload],
  ["ziwei", ziWeiResultWorkspace.preload],
  ["qizheng", qiZhengResultWorkspace.preload],
  ["qizhengkin", qiZhengResultWorkspace.preload],
  ["india", vedicResultWorkspace.preload],
  ["tarot", tarotResultWorkspace.preload],
]);

const moduleDetailRenderers = new Map<string, () => Promise<unknown>>([
  ["synastry", relativeResultWorkspace.preload],
  ["harmonic", derivedResultWorkspace.preload],
  ["draconic", derivedResultWorkspace.preload],
  ["relocation", derivedResultWorkspace.preload],
  ["secondary", progressionResultWorkspace.preload],
  ["profection", profectionResultWorkspace.preload],
  ["solararc", solarArcResultWorkspace.preload],
  ["planetaryarc", planetaryArcResultWorkspace.preload],
  ["solarreturn", solarLunarReturnResultWorkspace.preload],
  ["lunarreturn", solarLunarReturnResultWorkspace.preload],
  ["zodiacalrelease", zodiacalReleaseResultWorkspace.preload],
  ["chart3d", spaceChartResultWorkspace.preload],
  ["zeri", zeriResultWorkspace.preload],
  ["calendar", calendarResultWorkspace.preload],
  ["nongli", calendarResultWorkspace.preload],
  ["sanshi", sanshiResultWorkspace.preload],
  ["cetian-yiyu", cetianResultWorkspace.preload],
  ["xianqin", xianQinResultWorkspace.preload],
  ["yizhangjing", yiZhangJingResultWorkspace.preload],
  ["dongya", eastAsiaResultWorkspace.preload],
  ["zhufang", zhufangResultWorkspace.preload],
  ["suzhan", suZhanResultWorkspace.preload],
  ["jinkou", jinKouResultWorkspace.preload],
  ["tongshefa", tongSheFaResultWorkspace.preload],
  ["wangji", wangJiResultWorkspace.preload],
  ["wuzhao", wuZhaoResultWorkspace.preload],
  ["taixuan", taiXuanResultWorkspace.preload],
  ["guice", guiceResultWorkspace.preload],
  ["xiaoliuren", xiaoLiuRenResultWorkspace.preload],
  ["xiaochengtu", xiaoChengTuResultWorkspace.preload],
  ["feigong", feiGongResultWorkspace.preload],
  ["jingjue", jingJueResultWorkspace.preload],
  ["shenyishu", shenYiShuResultWorkspace.preload],
  ["geomancy", geoMancyResultWorkspace.preload],
  ["lingqijing", lingQiJingResultWorkspace.preload],
]);

export function preloadResultWorkspace(kind: string, variant?: string) {
  // These imports are also the lazy renderers. A failure observed here is
  // handled by the normal workspace boundary if the renderer is needed.
  void resultPanelWorkspace.preload().catch(() => {});
  void (dedicatedRenderers.get(kind) ?? moduleResultsWorkspace.preload)().catch(() => {});
  void moduleDetailRenderers.get(kind)?.().catch(() => {});
  if (kind === "germany") {
    void auxiliaryResultWorkspace.preload().catch(() => {});
    preloadAuxiliaryWorkspace(variant);
  } else if (SHUSUAN_KINDS.has(kind) || kind === "zhengguan") {
    void shuSuanResultWorkspace.preload().catch(() => {});
  } else if (kind === "zeri") {
    const selected = zeriWorkbenchOf(variant) ?? ZERI_WORKBENCHES[0];
    void selected.Workspace?.preload().catch(() => {});
  } else if (kind === "calendar" && variant === "rizi") {
    void riziResultWorkspace.preload().catch(() => {});
  }
}
