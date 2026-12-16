/**
 * 星阙原版「度数/数字格式化」helper（逐字副本）。
 *
 * 原版来源（相对参考端 `astrostudyui/src/`）：
 *   components/astro/AstroExtraCommon.js  行 63-82（signName / fmtNum / fmtDegree）
 *   原文件 sha256: 31B864975D8BFF4B4AD671BD430DA9CB81E0CDB48E956DB355C4853CA9508C2B
 *   消费处：astroProgSnapshot.js / AstroReturnTimeline.js / AstroPrenatalSyzygy.js 等推运族格式段。
 *
 * 为什么有副本：本仓 `renderers/astroClassical/AstroExtraCommon.jsx` 顶部 import 了若干仓库内
 * 不存在的可选模块（`../../utils/customCalibreStores` 等），在本族的 oracle/node 环境不可解析；
 * 本族只需要这三个纯格式化函数，故按原版逐字节照抄。`AstroText` → 本仓 vendored 逐字件。
 */
import * as AstroText from "../../../renderers/astroClassical/astroText.js";

const astroTextMod = AstroText as {
	AstroTxtMsg?: Record<string, string>;
	AstroMsg?: Record<string, string>;
};

export function signName(id: unknown): string {
	const key = typeof id === "string" ? id : String(id ?? "");
	return (astroTextMod.AstroTxtMsg && astroTextMod.AstroTxtMsg[key]) || (astroTextMod.AstroMsg && astroTextMod.AstroMsg[key]) || key || '-';
}

export function fmtNum(value: unknown, digits = 2): string {
	const num = Number(value);
	if (!Number.isFinite(num)) {
		return '-';
	}
	return num.toFixed(digits);
}

export function fmtDegree(item: { sign?: unknown; signlon?: unknown; lon?: unknown } | null | undefined): string {
	if (!item) {
		return '-';
	}
	const sign = signName(item.sign);
	const signlon = item.signlon !== undefined ? item.signlon : (Number(item.lon) % 30);
	return `${sign} ${fmtNum(signlon, 2)}°`;
}
