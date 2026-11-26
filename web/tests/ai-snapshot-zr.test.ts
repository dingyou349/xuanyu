import { readFileSync } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	buildZRAISnapshot,
	buildZrL1List,
	buildZodialReleaseSnapshotText,
	buildZodialReleaseSnapshotTextWith,
	zrGetObject,
	zrNatalContext,
	ZR_AI_MODES,
	ZR_BASE_POINTS,
	ZR_DEFAULT_OPTS,
	ZR_TOTAL_DAYS,
	type ZrLevelParams,
} from "../src/ai/original/predictive/zrSnapshot";
import { PREDICTIVE_METHOD_NOTES } from "../src/ai/original/predictive/predictiveBase";
import {
	loadTechniqueSnapshot,
	saveTechniqueSnapshot,
	__resetTechniqueSnapshots,
} from "../src/ai/techniqueSnapshots";

/**
 * 黄道星释（Zodiacal Releasing）AI 快照 · 原版金标（task-21）。
 *
 * 双源取证（互不自证）：
 *  - 输入 `tests/fixtures/ai-zr-fixtures.json`：由 `scripts/ai-oracle/gen-zr-fixtures.py`
 *    **直接执行原版 `astropy/astrostudy/zreleasing.py` 的 `compute()`** 产出真实 zr 期表
 *    （`[{sign,level,date,days,sublevel,truncated?}]`）= 原版 `POST /predict/zr` 的 `Result.zr`；
 *    期表按 (起始星座, stopLevelIdx) 去重存于 `lists`，用例以 `listRef` 引用，盘面单份 `chartObj`。
 *  - 期望 `tests/fixtures/ai-zr-oracle.json`：由 `scripts/ai-oracle/gen-zr-oracle.mjs` 按 sha256 校验后
 *    **逐字节抽取原版 `components/astro/AstroZR.js`** 的 builder（+ `AstroHelper.js:195-214 getObject`
 *    + `utils/astroAiSnapshot.js:1956-2146` 共享 helper），esbuild 打包后以同一冻结时刻执行。
 *    唯一替换：`AstroZR.js:388-394` 的 `POST /predict/zr` → 注入上面那份真实 zr 列表。
 *
 * 因此本测试断言 = 本仓移植的「期表 → 文本」与原版 builder **逐字节相同**
 * （含 [起盘信息]/[星盘信息]/段头顺序/`-LB`/`-截`/空行）。
 */
const oracle: any = JSON.parse(
	readFileSync(path.resolve(process.cwd(), "tests/fixtures/ai-zr-oracle.json"), "utf8"),
);
const fixtures: any = JSON.parse(
	readFileSync(path.resolve(process.cwd(), "tests/fixtures/ai-zr-fixtures.json"), "utf8"),
);
const FROZEN_NOW = oracle.meta.frozenNow as string;
const CASE_KEYS = Object.keys(oracle.cases);
const SIGNS = [
	"Aries",
	"Taurus",
	"Gemini",
	"Cancer",
	"Leo",
	"Virgo",
	"Libra",
	"Scorpio",
	"Sagittarius",
	"Capricorn",
	"Aquarius",
	"Pisces",
];

function sha256Upper(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex").toUpperCase();
}

/** 用例的期表（fixture 侧按 listRef 去重）。 */
function rowsOf(caseKey: string): any[] {
	const testCase = fixtures.cases[caseKey];
	const rows = fixtures.lists[testCase.listRef];
	expect(Array.isArray(rows), `${caseKey} 的 listRef=${testCase.listRef} 必须命中 lists`).toBe(true);
	return rows;
}

/**
 * 用 fixture 中**原版 zreleasing.py 真实产出**的 L1 列表充当原生取数器：
 * 按顺序逐期发牌，并核对每次请求的星座与儒略日推进链（= 移植件 R2 的循环语义）。
 */
function callerFromCase(caseKey: string) {
	const rows = rowsOf(caseKey);
	const startJd: number = fixtures.chartObj.chart.date.jd;
	const calls: ZrLevelParams[] = [];
	let index = 0;
	let expectedJd = startJd;
	const caller = async (params: ZrLevelParams) => {
		calls.push(params);
		const row = rows[index];
		if (!row) throw new Error(`fixture 期表已耗尽（第 ${index + 1} 次调用）`);
		expect(params.sign, `第 ${index + 1} 期起始星座`).toBe(row.sign);
		expect(params.jd, `第 ${index + 1} 期起始儒略日`).toBeCloseTo(expectedJd, 6);
		expect(params.zone).toBe("+08:00");
		expect(params.levelIdx).toBe(0);
		// 取数层恒按原版 `stopLevelIdx: 3` 请求（fixture 期表深度另按「打印所需最小层级」造数）
		expect(params.stopLevelIdx).toBe(3);
		index += 1;
		expectedJd += row.days;
		return JSON.parse(JSON.stringify(row));
	};
	return { caller, calls };
}

/** 纯 builder 需要的 params：原版 `zrNatalParamsStandalone` 只回显 params 键，文本只读这些键。 */
function zrParamsFor(caseKey: string) {
	const testCase = fixtures.cases[caseKey];
	return {
		...fixtures.chartObj.params,
		startSign: testCase.startSign,
		stopLevelIdx: testCase.stopLevelIdx,
	};
}

beforeEach(() => {
	vi.useFakeTimers();
	vi.setSystemTime(new Date(FROZEN_NOW));
	__resetTechniqueSnapshots();
});

afterEach(() => {
	vi.useRealTimers();
});

describe("黄道星释快照 · oracle 元信息", () => {
	it("记录原版来源文件 + sha256 + 抽取行区间 + 取数层替换登记", () => {
		expect(oracle.meta.generatedBy).toContain("gen-zr-oracle.mjs");
		expect(oracle.meta.fixtureGenerator).toContain("gen-zr-fixtures.py");
		expect(oracle.meta.referenceRoot).toContain("astrostudyui");
		const files = oracle.meta.sources.map((s: any) => s.file);
		expect(files).toContain("components/astro/AstroZR.js");
		expect(files).toContain("components/astro/AstroHelper.js");
		expect(files).toContain("utils/astroAiSnapshot.js");
		for (const source of oracle.meta.sources) {
			expect(source.sha256, `${source.file} 必须记录原版 sha256`).toMatch(/^[0-9A-F]{64}$/);
			expect(source.ranges.length).toBeGreaterThan(0);
		}
		// 原版 AstroZR.js 主链（230-313）与 helper 区段必须在登记区间内
		const zrRanges = oracle.meta.sources.find((s: any) => s.file === "components/astro/AstroZR.js").ranges;
		const covered = (line: number) => zrRanges.some((r: any) => line >= r.from && line <= r.to);
		for (const line of [230, 240, 313, 316, 361]) expect(covered(line), `AstroZR.js:${line}`).toBe(true);
		for (const line of [50, 64, 71, 82, 117, 122, 142, 191, 217]) {
			expect(covered(line), `AstroZR.js:${line}`).toBe(true);
		}
		// 唯一取数层替换必须登记（含原因）
		const replacements = oracle.meta.replacements;
		expect(replacements.length).toBeGreaterThanOrEqual(1);
		expect(JSON.stringify(replacements)).toContain("388-394");
		expect(JSON.stringify(replacements)).toContain("zr-level");
		expect(oracle.meta.normalizations.join("\n")).toContain("__zrFetchList");
		// oracle 不内嵌 fixture：用例与 fixture 按 key 一一对应
		expect(CASE_KEYS.slice().sort()).toEqual(Object.keys(fixtures.cases).slice().sort());
		for (const key of CASE_KEYS) {
			expect(oracle.cases[key].fixture, `${key} 不得内嵌 fixture 副本`).toBeUndefined();
			expect(oracle.cases[key].listRef).toBe(fixtures.cases[key].listRef);
			expect(Array.isArray(rowsOf(key))).toBe(true);
		}
	});

	it("fixture 的 zr 期表确实来自原版 zreleasing.py（sha + 100 儒略年窗口）", () => {
		expect(fixtures._source.generator).toContain("gen-zr-fixtures.py");
		expect(fixtures._source.files[0].file).toContain("zreleasing.py");
		expect(fixtures._source.files[0].sha256).toMatch(/^[0-9A-F]{64}$/);
		const rows = rowsOf("zr_l1_all_fortuna");
		const sum = rows.reduce((acc: number, row: any) => acc + row.days, 0);
		// 原版 while(cnt < 36524.21904)：累计期长刚过 100 儒略年即停
		expect(sum).toBeGreaterThan(ZR_TOTAL_DAYS);
		expect(sum - rows[rows.length - 1].days).toBeLessThan(ZR_TOTAL_DAYS);
	});
});

describe("黄道星释快照 · 与原版 builder 逐字一致（含取数层替换）", () => {
	it.each(CASE_KEYS)("%s：oracle 自身 sha256 自校验", (key) => {
		const expected = oracle.cases[key].expected as string;
		expect(expected.length, `${key} 期望文本不能为空`).toBeGreaterThan(0);
		expect(sha256Upper(expected)).toBe(oracle.cases[key].expectedSha256);
	});

	it.each(CASE_KEYS)("%s：buildZrL1List + 原生取数器 → 与 oracle 逐字节相同", async (key) => {
		const { caller, calls } = callerFromCase(key);
		const actual = await buildZodialReleaseSnapshotTextWith(
			fixtures.chartObj,
			fixtures.cases[key].opts,
			caller,
		);
		const expected = oracle.cases[key].expected as string;
		expect(actual).toBe(expected);
		expect(sha256Upper(actual)).toBe(oracle.cases[key].expectedSha256);
		// 原版一次 /predict/zr；本仓按期逐次取 L1（期数 = 期表长度）
		expect(calls.length).toBe(rowsOf(key).length);
	});

	// `zr_mode_fallback` 的 aiMode 归一化发生在原版 async 入口（`buildZodialReleaseSnapshotText`），
	// 纯 builder 按设计**不做**归一化 → 该档只由上面两条「入口/取数层」用例覆盖。
	const PURE_KEYS = CASE_KEYS.filter((key) => key !== "zr_mode_fallback");

	it.each(PURE_KEYS)("%s：纯 builder（不经取数层）也逐字节相等", (key) => {
		const testCase = fixtures.cases[key];
		const actual = buildZRAISnapshot(
			fixtures.chartObj,
			zrParamsFor(key),
			testCase.opts.basePoint,
			JSON.parse(JSON.stringify(rowsOf(key))),
			{
				aiMode: testCase.opts.aiMode,
				aiL1Idx: Number(testCase.opts.aiL1Idx) || 0,
				aiL2Idx: Number(testCase.opts.aiL2Idx) || 0,
				aiL3Idx: Number(testCase.opts.aiL3Idx) || 0,
			},
		);
		expect(actual).toBe(oracle.cases[key].expected);
	});
});

describe("黄道星释快照 · 真实字段落在文本里", () => {
	it("默认档（福点起 / L1 全列）：起盘信息 + 全部 L1 + 当前所处 + 方法说明", async () => {
		const { caller } = callerFromCase("zr_l1_all_fortuna");
		const text = await buildZodialReleaseSnapshotTextWith(
			fixtures.chartObj,
			fixtures.cases.zr_l1_all_fortuna.opts,
			caller,
		);
		const rows = rowsOf("zr_l1_all_fortuna");
		expect(text.startsWith("[起盘信息]")).toBe(true);
		expect(text).toContain("出生时间：1990-04-12 08:30:00 星期四");
		expect(text).toContain("真太阳时：1990-04-12 08:18:22");
		expect(text).toContain("经纬度：116.4 39.9");
		expect(text).toContain("时区：+08:00");
		expect(text).toContain("[星盘信息]");
		expect(text).toContain("盘型：日生盘");
		expect(text).toContain("[基于福点推运]");
		expect(text).toContain("AI输出模式：输出所有L1（星座+时间）");
		expect(text).toContain("L1-1：狮子-1990-04-12");
		expect(text).toContain("[当前时点]");
		expect(text).toContain("导出时刻：2026-10-18 12:00");
		expect(text).toContain("当前所处：L1 ");
		expect(text).toContain("[方法说明]");
		expect(text).toContain(PREDICTIVE_METHOD_NOTES.zodialrelease[0]);
		expect(text).not.toContain("无推运数据");
		// L1 期序与真实期表日期逐期一致
		rows.forEach((row: any, i: number) => {
			expect(text).toContain(`L1-${i + 1}：`);
			expect(text).toContain(`${row.date}`);
		});
	});

	it("L4 档：LB（Loosing of the Bond）与「截」标都来自真实期表字段", async () => {
		const { caller } = callerFromCase("zr_l4_in_l3");
		const text = await buildZodialReleaseSnapshotTextWith(
			fixtures.chartObj,
			fixtures.cases.zr_l4_in_l3.opts,
			caller,
		);
		expect(text).toContain("AI输出模式：输出某个L3下全部L4");
		expect(text).toMatch(/L4-\d+：.+-\d{4}-\d{2}-\d{2}-LB/);
		expect(text).toMatch(/L4-\d+：.+-\d{4}-\d{2}-\d{2}-截/);
		expect(text).toContain("L1-2：");
		expect(text).toContain("L2-3：");
		expect(text).toContain("L3-4：");
	});

	it("基点直接选星座：startSign 直取，不经盘面天体", async () => {
		const { caller } = callerFromCase("zr_base_sign");
		const text = await buildZodialReleaseSnapshotTextWith(
			fixtures.chartObj,
			fixtures.cases.zr_base_sign.opts,
			caller,
		);
		expect(text).toContain("[基于牡羊推运]");
		expect(text).toContain("L1-1：牡羊-");
	});

	it("坏 aiMode / 坏下标回落默认档（原版 ZR_DEFAULT_OPTS 语义）", async () => {
		const { caller } = callerFromCase("zr_mode_fallback");
		const text = await buildZodialReleaseSnapshotTextWith(
			fixtures.chartObj,
			fixtures.cases.zr_mode_fallback.opts,
			caller,
		);
		expect(text).toContain("AI输出模式：输出所有L1（星座+时间）");
		expect(text).toBe(oracle.cases.zr_mode_fallback.expected);
		// 与默认档逐字节相同（坏值回落 = 默认即现状）
		expect(sha256Upper(text)).toBe(oracle.cases.zr_l1_all_fortuna.expectedSha256);
	});
});

describe("黄道星释快照 · 无真实结果不得产文本（fail-closed）", () => {
	it("缺 chart.date.jd（无真实儒略日）→ 空串，且一次原生取数都不发", async () => {
		let called = 0;
		const caller = async () => {
			called += 1;
			return { sign: "Leo", date: "1990-04-12", days: 5400, level: 1 };
		};
		const broken = JSON.parse(JSON.stringify(fixtures.chartObj));
		delete broken.chart.date.jd;
		expect(await buildZodialReleaseSnapshotTextWith(broken, {}, caller)).toBe("");
		expect(called).toBe(0);
	});

	it("盘面缺福点（startSign 解析不到）→ 空串，不猜星座", async () => {
		let called = 0;
		const caller = async () => {
			called += 1;
			return { sign: "Leo", date: "1990-04-12", days: 5400, level: 1 };
		};
		const broken = JSON.parse(JSON.stringify(fixtures.chartObj));
		broken.chart.lots = [{ id: "Pars Spirit", sign: "Scorpio", lon: 212.4 }];
		broken.lots = [{ id: "Pars Spirit", sign: "Scorpio", lon: 212.4 }];
		delete broken.objectMap;
		expect(await buildZodialReleaseSnapshotTextWith(broken, {}, caller)).toBe("");
		expect(called).toBe(0);
	});

	it("缺时区（无法定位期起钟面）→ 空串", async () => {
		const chartObj = JSON.parse(JSON.stringify(fixtures.chartObj));
		delete chartObj.params.zone;
		delete chartObj.chart.date.utcoffset;
		expect(zrNatalContext(chartObj)).toBeNull();
		expect(await buildZodialReleaseSnapshotTextWith(chartObj, {}, async () => null)).toBe("");
	});

	it("原生取数抛错 / 返回坏形状 → 空串（不拼假期表）", async () => {
		const chartObj = fixtures.chartObj;
		expect(
			await buildZodialReleaseSnapshotTextWith(chartObj, {}, async () => {
				throw new Error("native boom");
			}),
		).toBe("");
		expect(await buildZodialReleaseSnapshotTextWith(chartObj, {}, async () => ({ sign: "Leo" }))).toBe("");
		expect(
			await buildZodialReleaseSnapshotTextWith(chartObj, {}, async () => ({
				sign: "Taurus", // 与请求星座不符
				date: "1990-04-12",
				days: 3600,
				level: 1,
			})),
		).toBe("");
		expect(
			await buildZodialReleaseSnapshotTextWith(chartObj, {}, async () => ({
				sign: "Leo",
				date: "1990-04-12",
				days: Number.NaN,
				level: 1,
			})),
		).toBe("");
		expect(await buildZodialReleaseSnapshotTextWith(chartObj, {}, async () => [])).toBe("");
	});

	it("null chartObj → 空串；非原生环境默认取数器 → 空串", async () => {
		const chartObj = fixtures.chartObj;
		expect(await buildZodialReleaseSnapshotText(null)).toBe("");
		// 测试环境非 Tauri：默认取数器抛错 → 外层 catch → ''
		expect(await buildZodialReleaseSnapshotText(chartObj, {})).toBe("");
	});

	it("空文本不覆盖旧快照（原版 latest-wins + 空不覆盖）", () => {
		expect(saveTechniqueSnapshot("zodialrelease", "")).toBeNull();
		expect(loadTechniqueSnapshot("zodialrelease")).toBeNull();
		const saved = saveTechniqueSnapshot("zodialrelease", oracle.cases.zr_l1_all_fortuna.expected, {
			tab: "zodialrelease",
		});
		expect(saved?.module).toBe("zodialrelease");
		expect(saveTechniqueSnapshot("zodialrelease", "   ")).toBeNull();
		expect(loadTechniqueSnapshot("zodialrelease")?.content).toContain("[基于福点推运]");
	});
});

describe("黄道星释 · 取数层（原版 zreleasing.compute 的 L1 循环）", () => {
	/** 极简真值源：按星座给定固定期长，仅用于验证循环语义（不参与文本金标）。 */
	function fixedCaller(daysBySignIndex: number[]) {
		const calls: ZrLevelParams[] = [];
		const caller = async (params: ZrLevelParams) => {
			calls.push(params);
			const signIdx = SIGNS.indexOf(params.sign);
			return { sign: params.sign, level: 1, date: "2000-01-01", days: daysBySignIndex[signIdx % 12] };
		};
		return { caller, calls };
	}

	it("按 days 推进儒略日、星座顺行、累计跨过 100 儒略年即停", async () => {
		// 真实小年（15/8/20/25/19/20/8/15/12/27/30/12）× 360 天
		const { caller, calls } = fixedCaller([
			5400, 2880, 7200, 9000, 6840, 7200, 2880, 5400, 4320, 9720, 10800, 4320,
		]);
		const natalJd = 2448000.5;
		const list = await buildZrL1List(caller, { sign: "Leo", jd: natalJd, zone: "+08:00", stopLevelIdx: 3 });
		expect(list[0].sign).toBe("Leo");
		expect(list.map((r: any) => r.sign)).toEqual([
			"Leo",
			"Virgo",
			"Libra",
			"Scorpio",
			"Sagittarius",
			"Capricorn",
			"Aquarius",
		]);
		let expectedJd = natalJd;
		calls.forEach((call, i) => {
			expect(call.jd, `第 ${i + 1} 次取数儒略日`).toBeCloseTo(expectedJd, 6);
			expect(call.levelIdx).toBe(0);
			expect(call.stopLevelIdx).toBe(3);
			expectedJd += list[i].days;
		});
		const sum = list.reduce((acc: number, r: any) => acc + r.days, 0);
		expect(sum).toBeGreaterThan(ZR_TOTAL_DAYS);
		expect(sum - list[list.length - 1].days).toBeLessThan(ZR_TOTAL_DAYS);
	});

	it("L1 层不做内层跳宫（与原版 compute() 一致：不含 idx==signidx → +6）", async () => {
		const { caller } = fixedCaller(new Array(12).fill(3600)); // 每期 3600 天 → 第 11 期才跨过 100 年
		const list = await buildZrL1List(caller, { sign: "Pisces", jd: 2451545.0, zone: "+00:00", stopLevelIdx: 0 });
		expect(list.map((r: any) => r.sign)).toEqual([
			"Pisces",
			"Aries",
			"Taurus",
			"Gemini",
			"Cancer",
			"Leo",
			"Virgo",
			"Libra",
			"Scorpio",
			"Sagittarius",
			"Capricorn",
		]);
	});

	it("未知起始星座 / 非有限儒略日 → 抛错（外层归空串）", async () => {
		await expect(
			buildZrL1List(async () => null, { sign: "Ophiuchus", jd: 1, zone: "+00:00", stopLevelIdx: 3 }),
		).rejects.toThrow(/未知黄道释放起始星座/);
		await expect(
			buildZrL1List(async () => null, { sign: "Leo", jd: Number.NaN, zone: "+00:00", stopLevelIdx: 3 }),
		).rejects.toThrow(/儒略日/);
	});

	it("期长非正（无法推进）→ 抛错而非死循环", async () => {
		await expect(
			buildZrL1List(
				async (params: ZrLevelParams) => ({ sign: params.sign, level: 1, date: "2000-01-01", days: 0 }),
				{ sign: "Leo", jd: 2451545.0, zone: "+00:00", stopLevelIdx: 3 },
			),
		).rejects.toThrow(/原版字段/);
	});
});

describe("黄道星释 · 盘面解析与常量表", () => {
	it("getObject：objects + lots 合并索引，命中返回原对象", () => {
		const chartObj = JSON.parse(JSON.stringify(fixtures.chartObj));
		expect(zrGetObject(chartObj, "Pars Fortuna")?.sign).toBe("Leo");
		expect(zrGetObject(chartObj, "Asc")?.sign).toBe("Cancer");
		expect(zrGetObject(chartObj, "No Such Point")).toBeUndefined();
		expect(zrGetObject(null, "Pars Fortuna")).toBeNull();
	});

	it("zrNatalContext：数值型 utcoffset 也能格式化为 ±HH:MM", () => {
		const chartObj = JSON.parse(JSON.stringify(fixtures.chartObj));
		delete chartObj.params.zone;
		chartObj.chart.date.utcoffset = { value: -5.5 };
		expect(zrNatalContext(chartObj)).toEqual({
			jd: fixtures.chartObj.chart.date.jd,
			zone: "-05:30",
		});
	});

	it("常量表：默认档 = 福点 + 输出所有 L1；基点表 23 项（11 基点 + 12 星座）；输出模式 4 档", () => {
		expect(ZR_DEFAULT_OPTS.basePoint).toBe("Pars Fortuna");
		expect(ZR_DEFAULT_OPTS.aiMode).toBe("l1_all");
		expect(ZR_BASE_POINTS.length).toBe(23);
		expect(ZR_BASE_POINTS.slice(-12)).toEqual(SIGNS);
		expect(ZR_AI_MODES.map((m) => m.value)).toEqual(["l1_all", "l2_in_l1", "l3_in_l2", "l4_in_l3"]);
	});
});
