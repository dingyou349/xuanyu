// 一掌经 · 原版金标生成器（严禁造假：金标只来自原版未改动代码的直接执行）。
//
// 用 esbuild 把星阙原版（Windows astrostudyui/src）的三个模块打包为 CJS 后在 node 里直接执行：
//   - utils/yizhangjingLocal.js  —— 纯前端排盘引擎（十二星落宫/命宫/人事十二宫/大限/小限/巡宫…）
//   - utils/yizhangjingReport.js —— 模型装配 + AI 快照文本（含神煞合参层/诗词/显示层开关）
//   - utils/baziLunarLocal.js    —— 原版四柱农历入口（金标入参四柱与闰月口径同链）
// 逐组冻结：完整模型 JSON（含全部派生字段）+ 小限逐岁 + 流年十二神逐宫 + 快照 sha256
// （anchor 全档另存快照全文），并冻结源文件 LF 归一 sha256 供「逐字随包」测试核对。
//
// 用例：190 组确定性抽样（跨 1902–2023 年 × 12 月 × 28 日 × 14 时辰档 × 男女 × 经度/时法/日界开关）
// + 1985-06-20 09:30 anchor × 13 流派档 + 闰月例（初五/十五早子/十七）+ 边界例（跨年/2·29/晚子时）。
//
// 运行：node scripts/generate-yizhangjing-oracle.cjs
// 输出：web/tests/fixtures/yizhangjing-oracle.json（被 .gitignore 覆盖，勿 git add）
// 可用 YIZHANGJING_ORIGINAL_SRC 覆盖原版源码根目录。
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const esbuild = require("../node_modules/esbuild");

const WEB = path.join(__dirname, "..", "web");
const ORIGINAL_SRC = process.env.YIZHANGJING_ORIGINAL_SRC || path.join(
	process.env.USERPROFILE || process.env.HOME || "", "Desktop", "Horosa",
	"Horosa-Web-App-comprehensively-improved-Windows", "local", "workspace",
	"Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c", "astrostudyui", "src",
);
const FIXTURE = path.join(WEB, "tests", "fixtures", "yizhangjing-oracle.json");

const sha256Lf = (text) => crypto.createHash("sha256").update(text.replace(/\r\n/g, "\n")).digest("hex");
const sha256 = (text) => crypto.createHash("sha256").update(text).digest("hex");

// ── 原版源文件哈希（逐字随包验收基准）────────────────────────────────────────
const SOURCE_FILES = [
	"utils/yizhangjingLocal.js",
	"utils/yizhangjingReport.js",
	"utils/dayBoundary.js",
	"utils/data/yizhangjingData.json",
	"utils/data/yizhangjingLore.json",
	"utils/data/yizhangjingShensha.json",
];
const sourceHashes = {};
for (const rel of SOURCE_FILES) {
	sourceHashes[rel] = sha256Lf(fs.readFileSync(path.join(ORIGINAL_SRC, rel), "utf8"));
}

// ── 打包并执行原版模块 ───────────────────────────────────────────────────────
const bundlePath = path.join(os.tmpdir(), `yizhangjing-oracle-bundle-${process.pid}.cjs`);
esbuild.buildSync({
	stdin: {
		contents: `module.exports = {
			local: require(${JSON.stringify(path.join(ORIGINAL_SRC, "utils/yizhangjingLocal.js"))}),
			report: require(${JSON.stringify(path.join(ORIGINAL_SRC, "utils/yizhangjingReport.js"))}),
			bazi: require(${JSON.stringify(path.join(ORIGINAL_SRC, "utils/baziLunarLocal.js"))}),
		};`,
		resolveDir: path.join(ORIGINAL_SRC, "utils"),
		loader: "js",
	},
	bundle: true,
	platform: "node",
	format: "cjs",
	outfile: bundlePath,
	nodePaths: [path.join(WEB, "node_modules")],
	logLevel: "warning",
});
const original = require(bundlePath);
const { Solar } = require(path.join(WEB, "node_modules", "lunar-javascript"));
const L = original.local;
const R = original.report;
const B = original.bazi;

// ── 确定性抽样 ───────────────────────────────────────────────────────────────
const SEED = 20261017;
let rngState = SEED >>> 0;
const rnd = () => {
	rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
	return rngState / 4294967296;
};
const pad2 = (n) => String(n).padStart(2, "0");
const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

const HOURS = [
	["23", "05"], ["00", "30"], ["01", "10"], ["03", "20"], ["05", "50"], ["07", "05"], ["09", "30"],
	["11", "15"], ["13", "40"], ["15", "25"], ["17", "55"], ["19", "05"], ["21", "45"], ["23", "45"],
];
const LONS = [120, 116.4, 110, 100, 87.6, 126, 135];
const OPTS = [
	{},
	{ mingGongMethod: "shuZhiMao", dayunLength: 10 },
	{ dayunStartAge: "age1", xiaoxianStart: "yue" },
	{ flowShenSet: "B", shunniRule: "menShunNvNi" },
	{ flowShenSet: "C", zaoZiAdjust: true },
	{ gradeSet: "variant", starNaming: "B" },
	{ starNaming: "C", daoTerm: "edao" },
	{ annualMethod: "liunian", chongfanKou: "beta" },
	{ annualMethod: "xiaoxian", xiaoxianDir: "always", tongxianShow: false },
	{ shenshaLayer: true },
	{ dingYue: "jieqi" },
	{ leapRule: "midnight" },
	{ shenshaLayer: true, starNaming: "B", gradeSet: "variant" },
];

const ANCHOR_PARAMS = {
	date: "1985-06-20", time: "09:30:00", lon: 120, timeAlg: 1, gender: 1,
	after23NewDay: 1, lateZiHourUseNextDay: 1, zone: "",
};
const ANCHOR_OPTS = [
	{},
	{ starNaming: "A" },
	{ starNaming: "B" },
	{ gradeSet: "standard" },
	{ gradeSet: "variant" },
	{ annualMethod: "xiaoxian" },
	{ annualMethod: "liunian" },
	{ shenshaLayer: true },
	{ mingGongMethod: "shuZhiMao" },
	{ dayunStartAge: "age1", xiaoxianStart: "yue" },
	{ flowShenSet: "B" },
	{ dingYue: "jieqi" },
	{ daoTerm: "edao", starNaming: "C" },
];

function randomCases() {
	const out = [];
	for (let i = 0; i < 190; i++) {
		const year = 1902 + Math.floor(rnd() * 122); // 1902..2023（lunar-js 可靠域内）
		const month = 1 + Math.floor(rnd() * 12);
		const day = 1 + Math.floor(rnd() * daysInMonth(year, month));
		const [hh, mm] = HOURS[i % HOURS.length];
		out.push({
			date: `${year}-${pad2(month)}-${pad2(day)}`,
			time: `${hh}:${mm}:${pad2((i * 7) % 60)}`,
			lon: LONS[i % LONS.length],
			timeAlg: i % 3 === 0 ? 0 : 1,
			gender: i % 2,
			after23NewDay: i % 5 === 0 ? 0 : 1,
			lateZiHourUseNextDay: i % 4 === 0 ? 0 : 1,
			zone: i % 11 === 0 ? "+09:00" : "",
			opts: OPTS[i % OPTS.length],
		});
	}
	return out;
}

// 闰月例：找各年闰月首日，取 初五 / 十五(早子) / 十七 三个样本（覆盖「十五折半 / 夜半折半 / 十五后作下月」）。
function leapCases() {
	const out = [];
	for (let y = 1995; y <= 2026 && out.length < 12; y++) {
		let start = null;
		for (let m = 1; m <= 12 && !start; m++) {
			for (let d = 1; d <= daysInMonth(y, m); d++) {
				const lunar = Solar.fromYmd(y, m, d).getLunar();
				if (lunar.getMonth() < 0 && lunar.getDay() === 1) { start = Solar.fromYmd(y, m, d); break; }
			}
		}
		if (!start) continue;
		const mk = (k, time, opts) => ({
			date: start.next(k).toYmd(), time, lon: 120, timeAlg: 1, gender: k % 2,
			after23NewDay: 1, lateZiHourUseNextDay: 1, zone: "", opts,
		});
		out.push(mk(4, "10:20:00", { leapRule: "midnight" }));   // 初五（十五前作本月）
		out.push(mk(14, "00:20:00", { leapRule: "midnight" }));  // 十五·早子 00:xx（夜半折半 → 作下月）
		out.push(mk(16, "10:20:00", {}));                        // 十七（十五后作下月）
	}
	return out.slice(0, 12);
}

function boundaryCases() {
	const defs = [
		["1985-01-01", "00:00:00", 1, 120, 1, 1, 1, ""],
		["1968-12-31", "23:59:00", 0, 116.4, 1, 1, 0, ""],
		["2020-02-29", "12:00:00", 1, 110, 1, 1, 1, ""],
		["1962-02-28", "23:30:00", 0, 87.6, 1, 0, 1, ""],
		["2023-12-31", "23:05:00", 1, 120, 0, 1, 1, "+09:00"],
		["1902-01-01", "01:05:00", 0, 100, 1, 1, 1, ""],
		["2000-02-29", "00:10:00", 1, 126, 1, 0, 0, ""],
		["1999-12-31", "22:59:00", 0, 135, 1, 1, 1, ""],
	];
	return defs.map((d, i) => ({
		date: d[0], time: d[1], gender: d[2], lon: d[3], timeAlg: d[4],
		after23NewDay: d[5], lateZiHourUseNextDay: d[6], zone: d[7],
		opts: [ {}, { zaoZiAdjust: true }, { xiaoxianStart: "yue" }, { flowShenSet: "C" },
			{ mingGongMethod: "shuZhiMao" }, { dayunLength: 10 }, { gradeSet: "variant" }, { annualMethod: "liunian" } ][i],
	}));
}

const rawCases = [
	...randomCases(),
	...ANCHOR_OPTS.map((opts) => ({ ...ANCHOR_PARAMS, opts, __full: true })),
	...leapCases(),
	...boundaryCases(),
];

// 去重（同参数同 opts 只留一组）
const seen = new Set();
const caseDefs = [];
for (const c of rawCases) {
	const key = [c.date, c.time, c.lon, c.timeAlg, c.gender, c.after23NewDay, c.lateZiHourUseNextDay, c.zone, JSON.stringify(c.opts)].join("|");
	if (seen.has(key) && !c.__full) continue;
	seen.add(key);
	caseDefs.push(c);
}

const jsonSafe = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));

function trimBazi(bazi) {
	const nl = bazi.nongli || {};
	return {
		gender: bazi.gender,
		nongli: {
			year: nl.year, month: nl.month, day: nl.day, leap: nl.leap,
			monthNum: nl.monthNum, dayNum: nl.dayNum,
			ziweiMonthNum: nl.ziweiMonthNum, ziweiDayNum: nl.ziweiDayNum, ziweiLeap: nl.ziweiLeap,
			yearGZByLunar: nl.yearGZByLunar, shengXiaoLunar: nl.shengXiaoLunar,
			clockTime: nl.clockTime,
		},
		fourColumns: {
			year: { ganzi: bazi.fourColumns.year.ganzi },
			month: { ganzi: bazi.fourColumns.month.ganzi },
			day: { ganzi: bazi.fourColumns.day.ganzi },
			time: { ganzi: bazi.fourColumns.time.ganzi },
		},
	};
}

const cases = [];
const skipped = [];
let n = 0;
for (const def of caseDefs) {
	const { opts, __full, ...params } = def;
	n++;
	const id = `c${String(n).padStart(3, "0")}`;
	try {
		const bazi = B.buildLocalBaziResult(params).bazi;
		const model = R.buildYizhangjingModel(bazi, opts);
		if (!model) throw new Error("buildYizhangjingModel 返回 null");
		const chart = model.chart;
		const snapshot = R.buildYizhangjingSnapshotText(model);
		const xiaoDir = opts.xiaoxianDir === "always" ? "always" : "chart";
		const xiaoStars = [];
		for (let a = 1; a <= 12; a++) xiaoStars.push(L.xiaoxianStarAtDir(chart.xiaoStartIdx, chart.dir, a, xiaoDir));
		const xunShenYearRow = [];
		for (let i = 0; i < 12; i++) xunShenYearRow.push(L.xunShenAt(chart.fourIdx.year, i, chart.opts.flowSet));
		const expect = {
			model: jsonSafe(model),
			xiaoStars,
			xunShenYearRow,
			snapshotSha256: sha256(snapshot),
		};
		if (__full) expect.snapshotText = snapshot;
		cases.push({ id, params, opts, bazi: trimBazi(bazi), expect });
	} catch (err) {
		skipped.push({ id, params, reason: String((err && err.message) || err) });
	}
}

// ── 引擎小函数金标 ───────────────────────────────────────────────────────────
const helpers = {
	gradeOf: {
		standard: Object.fromEntries(L.STARS.map((s) => [s, L.gradeOf(s)])),
		variant: Object.fromEntries(L.STARS.map((s) => [s, L.gradeOf(s, "variant")])),
	},
	daoOf: Array.from({ length: 12 }, (_, i) => L.daoOf(i)),
	xunShenAt: Object.fromEntries(["A", "B", "C"].map((set) => [
		set,
		Array.from({ length: 12 }, (_, flow) => Array.from({ length: 12 }, (_, target) => L.xunShenAt(flow, target, set))),
	])),
	xiaoxianQuick: [[2, 0, 6], [7, 3, 11], [0, 0, 0], [11, 11, 11], [5, 1, 9], [3, 10, 2], [9, 4, 4], [6, 6, 1]]
		.map(([mingIdx, yearIdx, flowIdx]) => ({ mingIdx, yearIdx, flowIdx, expect: L.xiaoxianQuick(mingIdx, yearIdx, flowIdx) })),
	xiaoxianAtStart: { startIdx: 4, dir: -1, expect: Array.from({ length: 12 }, (_, i) => L.xiaoxianStarAt(4, -1, i + 1)) },
	starLabel: Object.fromEntries(["A", "B", "C"].map((naming) => [naming, L.STARS.map((s) => L.starLabel(s, naming))])),
	daoLabel: {
		gui: Object.fromEntries(Object.values(L.DAO).filter((v, i, a) => a.indexOf(v) === i).map((d) => [d, L.daoLabel(d, "gui")])),
		edao: Object.fromEntries(Object.values(L.DAO).filter((v, i, a) => a.indexOf(v) === i).map((d) => [d, L.daoLabel(d, "edao")])),
	},
	ziSubPeriod: [[23, 5], [23, 39], [23, 40], [23, 59], [0, 0], [0, 19], [0, 20], [0, 59], [12, 0]]
		.map(([hh, mm]) => ({ hh, mm, expect: L.ziSubPeriod(hh, mm) })),
	wuxingState: L.BRANCHES.flatMap((monthBranch) => L.BRANCHES.map((targetBranch) => ({ monthBranch, targetBranch, expect: L.wuxingState(monthBranch, targetBranch) }))),
	fourPalacesSample: L.fourPalaces(1, 5, 3, 5, 1, "yangNanYinNv", false),
};

const payload = {
	generatedBy: "scripts/generate-yizhangjing-oracle.cjs",
	source: "星阙原版 astrostudyui/src utils/yizhangjingLocal.js + utils/yizhangjingReport.js + utils/baziLunarLocal.js（esbuild 打包后直接执行，未改动）",
	seed: SEED,
	sourceHashes,
	caseCount: cases.length,
	anchorDate: ANCHOR_PARAMS.date,
	anchorTime: ANCHOR_PARAMS.time,
	skipped,
	helpers,
	cases,
};

fs.mkdirSync(path.dirname(FIXTURE), { recursive: true });
fs.writeFileSync(FIXTURE, JSON.stringify(payload), "utf8");
try { fs.unlinkSync(bundlePath); } catch (e) { /* noop */ }

console.log(`[yizhangjing-oracle] cases=${cases.length} skipped=${skipped.length} bytes=${fs.statSync(FIXTURE).size} -> ${FIXTURE}`);
if (skipped.length) console.log("skipped:", JSON.stringify(skipped.slice(0, 5)));
const yearSpan = new Set(cases.map((c) => c.params.date.slice(0, 4)));
const hourSpan = new Set(cases.map((c) => c.bazi.fourColumns.time.ganzi.charAt(1)));
console.log(`[yizhangjing-oracle] years=${yearSpan.size} hourBranches=${hourSpan.size} leap=${cases.filter((c) => c.bazi.nongli.leap || c.bazi.nongli.ziweiLeap).length} fullSnapshots=${cases.filter((c) => c.expect.snapshotText).length}`);
