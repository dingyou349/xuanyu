/**
 * 各技法「操作手册」注册表：本仓 kind（技法键 / 页面键）→ 帮助文档组件。
 *
 * 移植口径：原版（PC）的 techniqueHelpRegistry.js 按 `currentTab` 取手册，本仓导航以
 * `kind`（见 src/domainRegistry.ts 的 TECHNIQUE_METADATA）为单位，故把注册表改造成
 * **kind → 帮助文档**；原版 tab 键与本仓 kind 名对不上的，逐条列在下方注释与报告里。
 * 帮助内容不进 AI 快照、不写存储（与原版一致：纯展示组件，零副作用）。
 *
 * 取不到手册时返回 null —— 由调用方（HelpSheet）显示「该技法暂无操作手册」，
 * 绝不回落到别的技法手册。
 */
import type { ComponentType } from "react";
import { TECHNIQUE_METADATA } from "../../domainRegistry";

import AstroHelpDoc from "./AstroHelpDoc";
import GermanyHelpDoc from "./GermanyHelpDoc";
import GuoLaoHelpDoc from "./GuoLaoHelpDoc";
import ZiweiHelpDoc from "./ZiweiHelpDoc";
import BaziHelpDoc from "./BaziHelpDoc";
import IndiaHelpDoc from "./IndiaHelpDoc";
import LiuRenHelpDoc from "./LiuRenHelpDoc";
import DunjiaHelpDoc from "./DunjiaHelpDoc";
import GuazhanHelpDoc from "./GuazhanHelpDoc";
import TaiyiHelpDoc from "./TaiyiHelpDoc";
import FengshuiHelpDoc from "./FengshuiHelpDoc";
import CnyibuHelpDoc from "./CnyibuHelpDoc";
import TarotHelpDoc from "./TarotHelpDoc";
import SanshiHelpDoc from "./SanshiHelpDoc";
import DirectionHelpDoc from "./DirectionHelpDoc";
import MingOtherHelpDoc from './MingOtherHelpDoc';
import AuxchartHelpDoc from "./AuxchartHelpDoc";
import {MundaneHelpDocV314,BabylonHelpDocV314} from "./MundaneBabylonHelpV314";
import {AcgHelpDocV314} from "./AcgHelpV314";
import RelativeHelpDoc from "./RelativeHelpDoc";
import JieqiHelpDoc from "./JieqiHelpDoc";
import ShusuanHelpDoc from "./ShusuanHelpDoc";
import YanqinHelpDoc from "./YanqinHelpDoc";
import CalendarHelpDoc from "./CalendarHelpDoc";
import PlanetariumHelpDoc from "./PlanetariumHelpDoc";
import CntraditionHelpDoc from "./CntraditionHelpDoc";
import Astro3DHelpDoc from "./Astro3DHelpDoc";
import XuanshiHelpDoc from "./XuanshiHelpDoc";
import AIAnalysisHelpDoc from "./AIAnalysisHelpDoc";
import YizhangjingHelpDoc from "./YizhangjingHelpDoc";
import AstrodataHelpDoc from "./AstrodataHelpDoc";
import DongyaHelpDoc from './DongyaHelpDoc';
import ZhufangHelpDoc from './ZhufangHelpDoc';
import ZeriHelpDoc from "./ZeriHelpDoc";
import DianjiHelpDoc from "./DianjiHelpDoc";
import VerifyHelpDoc from "./VerifyHelpDoc";

/**
 * 本仓 key → 手册组件。
 * key 平时是本仓技法 kind；`ai` / `astrodata` / `xuanshi` 是本仓的**页面键**（App.tsx 的
 * page 值，不是 kind —— 这三页在 TECHNIQUE_METADATA 里没有条目），按页面键登记，帮助入口
 * 在那三页上传页面键即可。
 *
 * 原版 tab → 本仓 kind 的映射：
 *   astrochart→astrology · bazi→bazi · ziwei→ziwei · indiachart→india · guolao→qizhengkin
 *   direction→solararc/secondary/profection/solarreturn/lunarreturn/planetaryarc/zodiacalrelease
 *   auxchart→germany/harmonic/draconic/relocation/analysis（原版量化盘是辅盘的子页签，本仓已升为独立 kind）
 *   relativechart→synastry/composite · shusuan→shaozi/tieban/fendjing/beiji/nanji/chunzi/canping/heluo/zhengchuan/shusuan
 *   mingother→yizhangjing/cetian-yiyu · cnyibu→jinkou/wuzhao/wangji/taixuan/jingjue/shenyishu/lingqijing/tongshefa/xiaochengtu/suzhan/geomancy
 *   liureng→liureng-gods · dunjia→qimen · guazhan→guazhan · taiyi→taiyi · jieqichart→fenzhi
 *   fengshui→fengshui · tarot→tarot · planetarium→planetarium · calendar→calendar/nongli
 *   cntradition→auxiliary-gong12/auxiliary-pithy/auxiliary-guasym · astrochart3D→chart3d
 *   yanqin→xianqin（本仓「万化仙禽」） · aianalysis→页面键 ai · astrodata→页面键 astrodata · xuanshi→页面键 xuanshi
 *   germanytech→germany（原版是辅盘子页签，本仓即 kind germany）
 * 原版 tab 与菜单 id 不一致的两处，按**真实 kind** 登记（不按菜单 id）：三式合一菜单 id 是
 * sanshiunited、本仓 kind 是 sanshi；择日菜单 id 是 zeri、一级与 9 个子页 kind 也都是 zeri。
 * 照菜单 id 登记会永远取不到手册（只能落到「该技法暂无操作手册」空态）。
 */
/** Canonical page books, also used by AI help-resource discovery. */
export const HELP_DOC_BY_PAGE:Record<string,ComponentType>={
 astrochart:AstroHelpDoc,germanytech:GermanyHelpDoc,guolao:GuoLaoHelpDoc,ziwei:ZiweiHelpDoc,bazi:BaziHelpDoc,indiachart:IndiaHelpDoc,
 liureng:LiuRenHelpDoc,dunjia:DunjiaHelpDoc,guazhan:GuazhanHelpDoc,taiyi:TaiyiHelpDoc,fengshui:FengshuiHelpDoc,cnyibu:CnyibuHelpDoc,
 tarot:TarotHelpDoc,sanshiunited:SanshiHelpDoc,direction:DirectionHelpDoc,auxchart:AuxchartHelpDoc,relativechart:RelativeHelpDoc,
 jieqichart:JieqiHelpDoc,shusuan:ShusuanHelpDoc,yanqin:YanqinHelpDoc,dongya:DongyaHelpDoc,zhufang:ZhufangHelpDoc,
 calendar:CalendarHelpDoc,planetarium:PlanetariumHelpDoc,cntradition:CntraditionHelpDoc,astrochart3D:Astro3DHelpDoc,
 xuanshi:XuanshiHelpDoc,aianalysis:AIAnalysisHelpDoc,mingother:MingOtherHelpDoc,yizhangjing:YizhangjingHelpDoc,astrodata:AstrodataHelpDoc,zeri:ZeriHelpDoc,
 dianji:DianjiHelpDoc,verify:VerifyHelpDoc,
};

export const HELP_DOC_BY_KEY: Record<string, ComponentType> = {
	...HELP_DOC_BY_PAGE,
	auxchart:AuxchartHelpDoc,
	relativechart:RelativeHelpDoc,
	mingother:MingOtherHelpDoc,
	cnyibu:CnyibuHelpDoc,
	cntradition:CntraditionHelpDoc,
	acg: AcgHelpDocV314,
	mundane: MundaneHelpDocV314,
	babylon: BabylonHelpDocV314,
	astrology: AstroHelpDoc,
	bazi: BaziHelpDoc,
	ziwei: ZiweiHelpDoc,
	qizhengkin: GuoLaoHelpDoc,
	india: IndiaHelpDoc,

	solararc: DirectionHelpDoc,
	secondary: DirectionHelpDoc,
	profection: DirectionHelpDoc,
	solarreturn: DirectionHelpDoc,
	lunarreturn: DirectionHelpDoc,
	planetaryarc: DirectionHelpDoc,
	zodiacalrelease: DirectionHelpDoc,
	// 星运**模块**本身的手册键（菜单 id，不是 kind）：星运借 `astrology` 取本命盘，
	// 但它的手册是推运那一套。菜单表用 `helpKey: "direction"` 显式指向这里，
	// 否则星运页的帮助会取到占星手册。
	direction: DirectionHelpDoc,

	synastry: RelativeHelpDoc,
	composite: RelativeHelpDoc,

	germany: AuxchartHelpDoc,
	harmonic: AuxchartHelpDoc,
	draconic: AuxchartHelpDoc,
	relocation: AuxchartHelpDoc,
	analysis: AuxchartHelpDoc,

	shaozi: ShusuanHelpDoc,
	tieban: ShusuanHelpDoc,
	fendjing: ShusuanHelpDoc,
	beiji: ShusuanHelpDoc,
	nanji: ShusuanHelpDoc,
	chunzi: ShusuanHelpDoc,
	canping: ShusuanHelpDoc,
	heluo: ShusuanHelpDoc,
	zhengchuan: ShusuanHelpDoc,
	shusuan: ShusuanHelpDoc,

	qimen: DunjiaHelpDoc,
	taiyi: TaiyiHelpDoc,
	"liureng-gods": LiuRenHelpDoc,
	jinkou: CnyibuHelpDoc,

	guazhan: GuazhanHelpDoc,
	wuzhao: CnyibuHelpDoc,
	wangji: CnyibuHelpDoc,
	taixuan: CnyibuHelpDoc,
	jingjue: CnyibuHelpDoc,
	shenyishu: CnyibuHelpDoc,
	lingqijing: CnyibuHelpDoc,
	tongshefa: CnyibuHelpDoc,
	xiaochengtu: CnyibuHelpDoc,
	suzhan: CnyibuHelpDoc,
	geomancy: CnyibuHelpDoc,
	// 菜单 cnyibu 的这 3 个子页 kind 在 TECHNIQUE_METADATA 里暂无条目（数据面遗留，
	// 见 docs/parity/2026-10-23-e5-subtabs-help-ia.md）。手册必须照 kind 登记，
	// 否则点帮助只会得到「该技法暂无操作手册」空态。
	guice: CnyibuHelpDoc,
	xiaoliuren: CnyibuHelpDoc,
	feigong: CnyibuHelpDoc,

	"cetian-yiyu": MingOtherHelpDoc,
	xianqin: YanqinHelpDoc,
	yizhangjing: YizhangjingHelpDoc,
	dongya: DongyaHelpDoc,
	zhufang: ZhufangHelpDoc,

	tarot: TarotHelpDoc,
	fengshui: FengshuiHelpDoc,
	chart3d: Astro3DHelpDoc,
	planetarium: PlanetariumHelpDoc,
	nongli: CalendarHelpDoc,
	calendar: CalendarHelpDoc,
	fenzhi: JieqiHelpDoc,

	// 三式合一 / 择日：菜单 id 分别是 sanshiunited / zeri，本仓真实 kind 是 sanshi / zeri。
	// 手册按 kind 取，故按 kind 登记；按菜单 id 登记会永远取不到（只能落空态）。
	sanshi: SanshiHelpDoc,
	zeri: ZeriHelpDoc,

	"auxiliary-gong12": CntraditionHelpDoc,
	"auxiliary-pithy": CntraditionHelpDoc,
	"auxiliary-guasym": CntraditionHelpDoc,

	// 页面键（非 kind）：本仓 App.tsx 的 page 值
	ai: AIAnalysisHelpDoc,
	astrodata: AstrodataHelpDoc,
	xuanshi: XuanshiHelpDoc,
	dianji: DianjiHelpDoc,
	verify: VerifyHelpDoc,
};

/**
 * 未登记手册的 kind 白名单：必须保持为空（空 = 全覆盖）。契约 kind 的覆盖情况由
 * tests/help-coverage.test.ts 对照 rust/xuanyu-contract/src/lib.rs 的 CATALOG 实时核对，
 * 新 kind 漏登记会直接红，不允许静默回落到 null。
 */
export const HELP_UNMAPPED_KINDS: readonly string[] = [];

/** 页面键（非 kind）的中文名：取 App.tsx 页面标题表（去掉窗口标题后缀），与页面自身称谓一致。 */
const PAGE_LABELS: Record<string, string> = {
	ai: "AI 解读",
	astrodata: "名人数据库",
	xuanshi: "中国玄学史",
	dianji: "典籍",
	verify: "验证",
};

/**
 * 无 metadata 的 kind 的标题兜底（中文名取 techniqueMenu 子页 label，避免标题退化成英文 kind）。
 * `direction` 是**菜单级帮助键**（见 techniqueMenu.helpKey），同样没有 TECHNIQUE_METADATA 条目。
 */
const TITLE_FALLBACKS: Record<string, string> = {
	auxchart:'辅盘',
	relativechart:'合盘',
	mingother:'命·其他',
	cnyibu:'其他术数',
	cntradition:'辅助',
	acg: "占星地图",
	mundane: "世俗盘",
	babylon: "巴比伦占星",
	guice: "皇极轨策",
	xiaoliuren: "小六壬",
	feigong: "飞宫小奇门",
	direction: "星运推运",
	dongya: "东亚诸术",
	zhufang: "诸方杂术",
};

/** key → 手册组件；未登记（含空值）一律 null。 */
export function getHelpDoc(key?: string | null): ComponentType | null {
	if (!key) {
		return null;
	}
	return Object.prototype.hasOwnProperty.call(HELP_DOC_BY_KEY,key)?HELP_DOC_BY_KEY[key]:null;
}

/** key → 弹窗标题里的技法名（单一真值源 TECHNIQUE_METADATA；未登记则回落 key 本身）。 */
export function getHelpTitle(key: string): string {
	const meta = TECHNIQUE_METADATA[key];
	if (meta && meta.name) {
		return meta.name;
	}
	return PAGE_LABELS[key] || TITLE_FALLBACKS[key] || key;
}
