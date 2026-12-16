/**
 * 星阙原版 `msg()` 文案查表 helper（逐字副本）。
 *
 * 原版位置：`utils/astroAiSnapshot.js:45-61`（文件内私有函数，未被原版导出）。
 * 原文件 sha256: FA6C91296A4740BFD65A6BF8EA7C0816900ED2CB537E6D6D1674E79067B282EA
 * 消费处：`components/direction/AstroDirectMain.js:121`（msgWithHouse）等。
 *
 * 为什么有副本：task-14 的移植件 `../astro/astroAiSnapshot.ts` 目前**未导出** `msg`，
 * 而本族 `firdariaSnapshot.ts` 需要它。故此处按原版逐字节照抄（含 AstroTxtMsg→AstroMsg→id 的回落顺序）。
 * 一旦 task-14 补导出，本文件可删除并改为 `export { msg } from "../astro/astroAiSnapshot";`。
 */
import * as AstroText from "../../../renderers/astroClassical/astroText.js";

const astroTextMod = AstroText as unknown as {
	AstroTxtMsg?: Record<string, string>;
	AstroMsg?: Record<string, string>;
};

export function msg(id: unknown): string {
	if (id === undefined || id === null) {
		return '';
	}
	const key = String(id);
	if (astroTextMod.AstroTxtMsg?.[key]) {
		return astroTextMod.AstroTxtMsg[key];
	}
	if (astroTextMod.AstroMsg?.[key]) {
		return `${astroTextMod.AstroMsg[key]}`;
	}
	return key;
}
