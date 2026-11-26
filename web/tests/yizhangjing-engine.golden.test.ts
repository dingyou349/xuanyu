import { describe, expect, it } from "vitest";
import { restoreProjectDisplaySource } from "./helpers/restoreProjectDisplaySource";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
	BRANCHES, STARS, calcYizhangjing, buildYizhangjingModel, buildYizhangjingSnapshotText,
	resolveLunarInput, daoOf, daoLabel, gradeOf, starLabel, wuxingState,
	xiaoxianQuick, xiaoxianStarAt, xiaoxianStarAtDir, xunShenAt, ziSubPeriod, fourPalaces,
} from "../src/platform/yizhangjing";
import { modelForYizhangjingReference, textForYizhangjingReference } from "./fixtures/yizhangjing-reference-compat";

/**
 * 一掌经 · 原版金标逐项一致（≥200 组四柱）。
 *
 * 金标由 `scripts/generate-yizhangjing-oracle.cjs` 在 node 里 **直接执行原版未改动代码**
 * （astrostudyui/src 的 utils/yizhangjingLocal.js + utils/yizhangjingReport.js，经 esbuild 打包，
 * 四柱农历同链原版 utils/baziLunarLocal.js）产出：190+ 随机年月日时辰 × 男女 × 流派开关 +
 * 1985-06-20 09:30 anchor 全档 + 闰月例 + 边界例，逐组冻结完整模型 JSON 与快照 sha256。
 *
 * 本测试断言：
 * ① calcYizhangjing 盘面逐字段一致（十二星落宫/命宫/人事十二宫/品级/六道/大限）；
 * ② buildYizhangjingModel 完整模型逐字段一致（六道数据键的两处补全单独校验后回归原版）；
 * ③ 小限逐岁、流年十二神逐宫（面板与快照同源数据）；
 * ④ 六道补全单独校验后，buildYizhangjingSnapshotText 与原版逐字节一致（全量 sha256 + 代表例全文）；
 * ⑤ 引擎小函数金标（gradeOf/daoOf/xunShenAt/starLabel/daoLabel/ziSubPeriod/wuxingState）；
 * ⑥ 逐字随包：平台目录移植文件与原版源件 LF 归一 sha256 一致。
 *
 * 夹具按运行时读取（~3MB）；避免 resolveJsonModule 为整份 JSON 推断巨型字面量类型拖垮 tsc。
 */
const oracle: any = JSON.parse(
	readFileSync(path.resolve(process.cwd(), "tests/fixtures/yizhangjing-oracle.json"), "utf8"),
);
const cases: any[] = Array.isArray(oracle.cases) ? oracle.cases : [];

const sha = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
const lf = (text: string) => text.replace(/\r\n/g, "\n");

function jsonSafe(value: unknown): any {
	return value === undefined ? null : JSON.parse(JSON.stringify(value));
}

/** 首个差异的路径 + 两侧取值（金标失败时便于定位）。 */
function firstDiff(expected: any, actual: any, at = "$"): string {
	if (typeof expected !== typeof actual) return `${at}: 类型 expected=${typeof expected} actual=${typeof actual}`;
	if (expected === null || actual === null || typeof expected !== "object") {
		return JSON.stringify(expected) === JSON.stringify(actual) ? "" : `${at}: expected=${JSON.stringify(expected)} actual=${JSON.stringify(actual)}`;
	}
	const keys = new Set([...Object.keys(expected), ...Object.keys(actual)]);
	for (const k of keys) {
		const d = firstDiff(expected[k], actual[k], `${at}.${k}`);
		if (d) return d;
	}
	return "";
}

describe("一掌经引擎移植 · 原版金标", () => {
	it("金标覆盖 ≥200 组四柱（跨年/月/日/时辰 × 男女 × 流派开关 × 闰月）", () => {
		expect(cases.length, "金标组数").toBeGreaterThanOrEqual(200);
		const years = new Set(cases.map((c) => Number(String(c.params.date).slice(0, 4))));
		const months = new Set(cases.map((c) => Number(String(c.params.date).slice(5, 7))));
		const hourBranches = new Set(cases.map((c) => String(c.bazi.fourColumns.time.ganzi).charAt(1)));
		const genders = new Set(cases.map((c) => c.bazi.gender));
		expect(years.size, "跨年数").toBeGreaterThanOrEqual(60);
		expect(months.size, "跨月数").toBe(12);
		expect(hourBranches.size, "跨时辰数").toBe(12);
		expect(genders.has("Male") && genders.has("Female"), "须含男女").toBe(true);
		expect(cases.some((c) => !!(c.bazi.nongli.leap || c.bazi.nongli.ziweiLeap)), "须含闰月例").toBe(true);
		const withOpts = cases.filter((c) => c.opts && Object.keys(c.opts).length > 0);
		expect(withOpts.length, "带流派开关组数").toBeGreaterThanOrEqual(100);
		expect(withOpts.some((c) => c.opts.starNaming === "B" || c.opts.starNaming === "C"), "星名系统例").toBe(true);
		expect(withOpts.some((c) => c.opts.gradeSet === "variant"), "品级变体例").toBe(true);
		expect(withOpts.some((c) => c.opts.annualMethod === "xiaoxian"), "逐年法·小限例").toBe(true);
		expect(withOpts.some((c) => c.opts.annualMethod === "liunian"), "逐年法·流年例").toBe(true);
		expect(withOpts.some((c) => c.opts.shenshaLayer === true), "神煞合参层例").toBe(true);
	});

	it("calcYizhangjing 逐组盘面与原版一致（十二星落宫/命宫/人事十二宫/品级/六道/大限）", () => {
		let checked = 0;
		for (const c of cases) {
			const input = resolveLunarInput(c.bazi, c.opts);
			expect(input, `${c.id} 应能解析农历输入`).toBeTruthy();
			const chart = calcYizhangjing({ ...(input as any), opts: c.opts });
			expect(chart, `${c.id} 盘面应非空`).toBeTruthy();
			const diff = firstDiff(c.expect.model.chart, jsonSafe(chart));
			expect(diff, `${c.id} (${c.params.date} ${c.params.time}) 盘面差异`).toBe("");
			checked++;
		}
		expect(checked).toBe(cases.length);
	});

	it("buildYizhangjingModel 逐组模型与原版一致（神煞命中/诗词候选/显示层开关全含）", () => {
		for (const c of cases) {
			const model = buildYizhangjingModel(c.bazi, c.opts);
			expect(model, `${c.id} 模型应非空`).toBeTruthy();
			const diff = firstDiff(c.expect.model, jsonSafe(modelForYizhangjingReference(model)));
			expect(diff, `${c.id} (${c.params.date} ${c.params.time} opts=${JSON.stringify(c.opts)}) 模型差异`).toBe("");
		}
	});

	it("小限逐岁 / 流年十二神逐宫与原版一致（面板与快照同源数据）", () => {
		for (const c of cases) {
			const input = resolveLunarInput(c.bazi, c.opts) as any;
			const chart = calcYizhangjing({ ...input, opts: c.opts }) as any;
			const xiaoDir = c.opts && c.opts.xiaoxianDir === "always" ? "always" : "chart";
			const stars: string[] = [];
			for (let a = 1; a <= 12; a++) stars.push(xiaoxianStarAtDir(chart.xiaoStartIdx, chart.dir, a, xiaoDir));
			expect(stars, `${c.id} 小限逐岁`).toEqual(c.expect.xiaoStars);
			const flowSet = chart.opts.flowSet;
			const flowIdx = chart.fourIdx.year;
			const row: string[] = [];
			for (let i = 0; i < 12; i++) row.push(xunShenAt(flowIdx, i, flowSet));
			expect(row, `${c.id} 流年十二神逐宫`).toEqual(c.expect.xunShenYearRow);
		}
	});

	it("buildYizhangjingSnapshotText 与原版逐字节一致（全量 sha256 + 代表例全文）", () => {
		let fullChecked = 0;
		for (const c of cases) {
			const model = buildYizhangjingModel(c.bazi, c.opts);
			const text = textForYizhangjingReference(buildYizhangjingSnapshotText(model));
			expect(sha(text), `${c.id} 快照 sha256`).toBe(c.expect.snapshotSha256);
			if (typeof c.expect.snapshotText === "string") {
				expect(text, `${c.id} 快照全文`).toBe(c.expect.snapshotText);
				fullChecked++;
			}
		}
		expect(fullChecked, "全文比对代表例数").toBeGreaterThanOrEqual(8);
	});

	it("引擎小函数金标（品级/六道/巡宫/小限/星名/术语/子时细分/旺衰）", () => {
		const h = oracle.helpers;
		for (const s of STARS) {
			expect(gradeOf(s), `gradeOf ${s}`).toBe(h.gradeOf.standard[s]);
			expect(gradeOf(s, "variant"), `gradeOf variant ${s}`).toBe(h.gradeOf.variant[s]);
		}
		const daos: string[] = [];
		for (let i = 0; i < 12; i++) daos.push(daoOf(i));
		expect(daos).toEqual(h.daoOf);
		for (const set of ["A", "B", "C"]) {
			const rows: string[][] = [];
			for (let flow = 0; flow < 12; flow++) {
				const row: string[] = [];
				for (let target = 0; target < 12; target++) row.push(xunShenAt(flow, target, set));
				rows.push(row);
			}
			expect(rows, `xunShenAt ${set}`).toEqual(h.xunShenAt[set]);
		}
		const quick: any[] = [];
		for (const t of h.xiaoxianQuick) quick.push(xiaoxianQuick(t.mingIdx, t.yearIdx, t.flowIdx));
		expect(quick).toEqual(h.xiaoxianQuick.map((t: any) => t.expect));
		const xiaoAt: string[] = [];
		for (let a = 1; a <= 12; a++) xiaoAt.push(xiaoxianStarAt(h.xiaoxianAtStart.startIdx, h.xiaoxianAtStart.dir, a));
		expect(xiaoAt).toEqual(h.xiaoxianAtStart.expect);
		for (const naming of ["A", "B", "C"] as const) {
			const labels = STARS.map((s) => starLabel(s, naming));
			expect(labels, `starLabel ${naming}`).toEqual(h.starLabel[naming]);
		}
		const gui: string[] = [];
		const edao: string[] = [];
		for (const d of Object.keys(h.daoLabel.gui)) {
			gui.push(daoLabel(d, "gui"));
			edao.push(daoLabel(d, "edao"));
		}
		expect(gui, "daoLabel gui").toEqual(Object.values(h.daoLabel.gui));
		expect(edao, "daoLabel edao").toEqual(Object.values(h.daoLabel.edao));
		for (const z of h.ziSubPeriod) {
			expect(ziSubPeriod(z.hh, z.mm), `ziSubPeriod ${z.hh}:${z.mm}`).toEqual(z.expect);
		}
		for (const w of h.wuxingState) {
			expect(wuxingState(w.monthBranch, w.targetBranch), `wuxingState ${w.monthBranch}${w.targetBranch}`).toBe(w.expect);
		}
		const fp = fourPalaces(1, 5, 3, 5, 1, "yangNanYinNv", false);
		expect(fp, "fourPalaces 抽查").toEqual(h.fourPalacesSample);
		expect(BRANCHES.length).toBe(12);
	});

	it("逐字随包：平台目录移植文件与原版源件 LF 归一 sha256 一致", () => {
		const files: string[] = [
			"yizhangjingLocal.js",
			"yizhangjingReport.js",
			"dayBoundary.js",
			"data/yizhangjingData.json",
			"data/yizhangjingLore.json",
			"data/yizhangjingShensha.json",
		];
		for (const rel of files) {
			const file = path.resolve(process.cwd(), "src/platform/yizhangjing", rel);
			const text = restoreProjectDisplaySource(readFileSync(file), file).toString("utf8");
			const key = `utils/${rel}`;
			expect(oracle.sourceHashes[key], `夹具缺原版哈希 ${key}`).toBeTruthy();
			expect(sha(lf(text)), `${rel} 必须与原版逐字一致`).toBe(oracle.sourceHashes[key]);
		}
	});
});
