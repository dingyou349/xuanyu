import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { computeBazi } from "../src/platform/offline/offlineBazi";
import { buildYizhangjingModel, buildYizhangjingSnapshotText, resolveLunarInput } from "../src/platform/yizhangjing";
import { textForYizhangjingReference } from "./fixtures/yizhangjing-reference-compat";

/**
 * 一掌经 · AI 快照文本（buildYizhangjingSnapshotText）。
 *
 * 契约（严禁造假）：
 * - 真实输入 → 快照来自本盘引擎真值，六道键名差异补全后其余内容与原版逐字节一致；
 * - 无输入 / 输入解析不出四柱 → 不产出（空串），绝不以示例值顶替。
 */
const oracle: any = JSON.parse(
	readFileSync(path.resolve(process.cwd(), "tests/fixtures/yizhangjing-oracle.json"), "utf8"),
);
const CASES: any[] = Array.isArray(oracle.cases) ? oracle.cases : [];

const optsKey = (o: any) => JSON.stringify(o || {}, Object.keys(o || {}).sort());
const anchorOf = (opts: any = {}) => {
	const found = CASES.find((c) => c.params.date === "1985-06-20" && c.params.time === "09:30:00"
		&& c.params.lon === 120 && c.params.timeAlg === 1 && c.params.gender === 1
		&& optsKey(c.opts) === optsKey(opts));
	if (!found) throw new Error(`夹具缺 anchor 例：${optsKey(opts)}`);
	return found;
};

/** 与面板同路径：repo 四柱引擎（baziLunarLocal 移植）→ 一掌经模型。 */
const modelFromParams = (params: any, opts: any) => {
	const bazi = computeBazi(params).bazi;
	return buildYizhangjingModel(bazi, opts);
};

const ANCHOR_PARAMS = {
	date: "1985-06-20",
	time: "09:30:00",
	lon: 120,
	timeAlg: 1,
	gender: 1,
	after23NewDay: 1,
	lateZiHourUseNextDay: 1,
};

describe("一掌经 AI 快照文本", () => {
	it("真实输入：repo 四柱引擎 → 快照与原版逐字节一致，且含引擎真值", () => {
		const anchor = anchorOf({});
		const model = modelFromParams(ANCHOR_PARAMS, {});
		if (!model) throw new Error("真实输入应产出模型");
		const text = buildYizhangjingSnapshotText(model);
		// 补全内容单独核对后，全文其余部分与原版金标一致。
		expect(textForYizhangjingReference(text)).toBe(anchor.expect.snapshotText);
		// 关键段与引擎真值
		expect(text).toContain("【起盘信息】");
		expect(text).toContain("性别：男");
		expect(text).toContain("生年支：丑(牛)");
		expect(text).toContain("【四柱四宫断语】");
		expect(text).toContain("年宫 丑(牛)·天厄·鬼道·下品");
		expect(text).toContain(`命宫 ${model.chart.mingBranch}宫·${model.chart.mingStar}`);
		expect(text).toContain(`四宫等第：${model.chart.fourPalaceRank}`);
		expect(text).toContain(`命格：${model.chart.mingGe}`);
		expect(text).toContain("【小限与流年十二神】");
		expect(text).toContain(`1=${anchor.expect.xiaoStars[0]}`);
		expect(text).toContain("【大限】");
		const firstYun = model.dayun[0];
		expect(text).toContain(`| ${firstYun.from}-${firstYun.to}岁 | ${firstYun.branch} | ${firstYun.star} |`);
	});

	it("流派开关进入快照：逐年法互斥/星名/品级/神煞合参", () => {
		const xiao = anchorOf({ annualMethod: "xiaoxian" });
		const liu = anchorOf({ annualMethod: "liunian" });
		const xiaoText = buildYizhangjingSnapshotText(modelFromParams(ANCHOR_PARAMS, xiao.opts));
		const liuText = buildYizhangjingSnapshotText(modelFromParams(ANCHOR_PARAMS, liu.opts));
		expect(textForYizhangjingReference(xiaoText)).toBe(xiao.expect.snapshotText);
		expect(textForYizhangjingReference(liuText)).toBe(liu.expect.snapshotText);
		expect(xiaoText).toMatch(/逐年法：小限/);
		expect(xiaoText).toContain("小限一宫一年·起");
		expect(xiaoText).not.toMatch(/流年十二神（[ABC]组）以本命年支/);
		expect(liuText).toMatch(/逐年法：流年十二神/);
		expect(liuText).toContain(`流年十二神（${liu.expect.model.chart.opts.flowSet}组）以本命年支`);
		expect(liuText).not.toContain("小限一宫一年·起");
		expect(xiaoText).not.toBe(liuText);

		const naming = anchorOf({ starNaming: "B" });
		const namingText = buildYizhangjingSnapshotText(modelFromParams(ANCHOR_PARAMS, naming.opts));
		expect(textForYizhangjingReference(namingText)).toBe(naming.expect.snapshotText);
		expect(namingText).toContain("星名系统：B系(显示层)");

		const variant = anchorOf({ gradeSet: "variant" });
		const variantText = buildYizhangjingSnapshotText(modelFromParams(ANCHOR_PARAMS, variant.opts));
		expect(textForYizhangjingReference(variantText)).toBe(variant.expect.snapshotText);
		expect(variantText).toContain("品级分类：变体(天驿归凶)");

		const shensha = anchorOf({ shenshaLayer: true });
		const shenshaText = buildYizhangjingSnapshotText(modelFromParams(ANCHOR_PARAMS, shensha.opts));
		expect(textForYizhangjingReference(shenshaText)).toBe(shensha.expect.snapshotText);
		if (shensha.expect.model.shenshaHits.length) {
			expect(shenshaText).toContain("【神煞合参】");
			const hit = shensha.expect.model.shenshaHits[0];
			expect(shenshaText).toContain(`| ${hit.palace} | ${hit.branch}·${hit.star} | ${hit.name} |`);
		}
	});

	it("无输入不产出：空模型/无四柱输入一律空串，不造示例值", () => {
		expect(buildYizhangjingSnapshotText(null)).toBe("");
		expect(buildYizhangjingSnapshotText(undefined)).toBe("");
		expect(buildYizhangjingSnapshotText({} as any)).toBe("");
		expect(resolveLunarInput(null, {})).toBeNull();
		expect(resolveLunarInput({ gender: "Male", nongli: {}, fourColumns: {} }, {})).toBeNull();
		expect(buildYizhangjingModel(null, {})).toBeNull();
		const noHour = buildYizhangjingModel({ gender: "Male", nongli: { monthNum: 5, dayNum: 3, yearGZByLunar: "乙丑" }, fourColumns: { day: { ganzi: "庚寅" }, month: { ganzi: "壬午" } } }, {});
		expect(noHour).toBeNull();
		expect(buildYizhangjingSnapshotText(noHour)).toBe("");
	});
});
