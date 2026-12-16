/**
 * 星阙原版「法达星限解读层」纯数据（逐字移植，非改写）。
 *
 * 原版来源（相对参考端 `astrostudyui/src/`）：
 *   utils/firdariaInterp.js  全文 37 行（FIRDARIA_MAIN_SIGS / getFirdariaInterp）
 *   原文件 sha256: EBC6E6EED7F9A85A8A73D068D354BE00D9D60BDDCFE1EB87A76F9E8A0B53C963
 *   消费处: components/direction/AstroDirectMain.js:481 `getFirdariaInterp(main.mainDirect)`
 *
 * 归一化声明（0 处语义变更）：
 *   1. `../constants/AstroConst|AstroText` → 本仓 vendored 逐字件
 *      `renderers/astroClassical/astroConst.js` / `astroText.js`。
 *   2. JS→TS 仅补类型标注（`planetTxt(id)`/`getFirdariaInterp(main, sub)`），数据与文案逐字不动。
 */
import * as AstroConst from "../../../renderers/astroClassical/astroConst.js";
import * as AstroText from "../../../renderers/astroClassical/astroText.js";

// 法达星限（Firdaria）解读层：纯数据。为每个主/子限时主提供时段象征，原位增强法达表。
// 时主吉凶须再结合该星在本命与流年的状态综合论断（此处只给「时段主题」之象）。

const astroConstMod = AstroConst as unknown as {
	SUN: string;
	MOON: string;
	MERCURY: string;
	VENUS: string;
	MARS: string;
	JUPITER: string;
	SATURN: string;
	NORTH_NODE: string;
	SOUTH_NODE: string;
};
const astroTxtMsg = (AstroText as unknown as { AstroTxtMsg?: Record<string, string> }).AstroTxtMsg || {};

export const FIRDARIA_MAIN_SIGS: Record<string, { short: string; theme: string }> = {
	[astroConstMod.SUN]: { short: '日', theme: '名誉/权威/事业显达/与父亲及男性长辈/健康活力；主见与公众形象之期。' },
	[astroConstMod.MOON]: { short: '月', theme: '情感/家庭/迁徙变动/大众事务/与母亲及女性/身心起伏；情绪与日常生活之期。' },
	[astroConstMod.MERCURY]: { short: '水', theme: '学业/文书/商贸/契约/沟通辩思/交通；心智与往来之期。' },
	[astroConstMod.VENUS]: { short: '金', theme: '情感婚恋/艺术审美/享乐社交/财帛人际；和合与愉悦之期。' },
	[astroConstMod.MARS]: { short: '火', theme: '行动/竞争/冲突争端/伤病手术/开创勇毅；进取与摩擦之期。' },
	[astroConstMod.JUPITER]: { short: '木', theme: '扩展/贵人提携/信仰法律/财富机遇/远行高教；增益与拓展之期。' },
	[astroConstMod.SATURN]: { short: '土', theme: '责任/限制磨练/迟滞沉淀/根基产业/老成持重；考验与立基之期。' },
	[astroConstMod.NORTH_NODE]: { short: '龙首', theme: '聚合增益/趋向发展/外缘汇入；增长之期。' },
	[astroConstMod.SOUTH_NODE]: { short: '龙尾', theme: '消减离散/释放旧业/内省回收；削减之期。' },
};

function planetTxt(id: unknown): string { const k = String(id); return astroTxtMsg[k] || k; }

// 取主/子限时主的组合解读。main 必填，sub 可空。
export function getFirdariaInterp(main: unknown, sub?: unknown): { mainShort: string; mainTheme: string; subShort: string; subTheme: string; combined: string } | null {
	const m = FIRDARIA_MAIN_SIGS[String(main ?? '')];
	if (!m) { return null; }
	const out = { mainShort: m.short, mainTheme: m.theme, subShort: '', subTheme: '', combined: '' };
	const s = sub ? FIRDARIA_MAIN_SIGS[String(sub)] : null;
	if (s) {
		out.subShort = s.short;
		out.subTheme = s.theme;
		out.combined = `${planetTxt(main)}主限 × ${planetTxt(sub)}子限：以「${m.short}」之事为主题，染「${s.short}」之色彩——${m.theme.split('；')[0]}，兼${s.theme.split('；')[0]}。`;
	} else {
		out.combined = `${planetTxt(main)}主限：${m.theme}`;
	}
	return out;
}

export default { FIRDARIA_MAIN_SIGS, getFirdariaInterp };
