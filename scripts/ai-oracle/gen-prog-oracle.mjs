/**
 * 生成「占星推运格式层」5 键 AI 快照金标（oracle）—— 直接执行星阙原版源码，不重写格式逻辑。
 *
 * 用法（在 web/ 下）：node ../scripts/ai-oracle/gen-prog-oracle.mjs
 *
 * 独立于 `gen-predictive-oracle.mjs`（那份被其他批次共用；本批用独立文件避免互相覆盖）。
 *
 * 做法：sha256 校验原版文件 → 按 1-based 行区间**逐字节抽取**原版 builder 的**格式段**，
 * 拼成临时 ESM 入口（取数段以入参替代，替换事实逐条登记在 meta.normalizations），
 * esbuild 打包后在 node 内以冻结时钟执行 → 写 web/tests/fixtures/ai-prog-oracle.json。
 *
 * 输出：web/tests/fixtures/ai-prog-oracle.json（sources/sha256/ranges + cases.expected/expectedSha256）
 * 输入 fixture：web/tests/fixtures/ai-prog-fixtures.json
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build as esbuild } from "../../web/node_modules/esbuild/lib/main.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "../..");
const WEB = path.join(REPO, "web");
const REF_ROOT = path.resolve(
	REPO,
	"Horosa-Web-App-comprehensively-improved-Windows",
	"local",
	"workspace",
	"Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c",
	"astrostudyui",
	"src",
);
const OUT = path.join(WEB, "tests", "fixtures", "ai-prog-oracle.json");
const FIXTURES = path.join(WEB, "tests", "fixtures", "ai-prog-fixtures.json");
const PORT_ASTRO = path.join(WEB, "src", "ai", "original", "astro");

const SOURCES = [
	{
		file: "components/astro/astroProgSnapshot.js",
		sha256: "C8710AEE6853CE869F5990C43359C57EE492515F181A6CE84D6C5C0E03512848",
		ranges: [
			{ from: 16, to: 19, note: "today()" },
			{ from: 21, to: 21, note: "EVENT_POINTS" },
			{ from: 25, to: 25, note: "safeHelperLines" },
			{ from: 27, to: 29, note: "methodTab" },
			{ from: 34, to: 48, note: "PROG_SNAPSHOT_VARIANTS" },
			{ from: 53, to: 58, note: "variant/opts/targetDate/targetTime/minorVariant 前导（原版 59-76 的 fetch 段改为入参 progResult）" },
			{ from: 77, to: 141, note: "格式段（自 const methods 起至 return）" },
			{ from: 144, to: 151, note: "buildVedicProgSnapshotText / buildTropicalProgSnapshotText" },
		],
	},
	{
		file: "components/astro/AstroExtraCommon.js",
		sha256: "31B864975D8BFF4B4AD671BD430DA9CB81E0CDB48E956DB355C4853CA9508C2B",
		ranges: [{ from: 63, to: 82, note: "signName / fmtNum / fmtDegree" }],
	},
	{
		file: "components/astro/AstroProgChart.js",
		sha256: null,
		ranges: [{ from: 0, to: 0, note: "MINOR_VARIANT_LABEL 由 meta.minorVariantLabel 逐字注入（三档常量）" }],
	},
	{
		file: "components/astro/AstroReturnTimeline.js",
		sha256: "207386BEAC0B7DC694D45123E8BCBE71320999B83E8A6B86F6ACCA6C3AE56AEA",
		ranges: [
			{ from: 10, to: 12, note: "rtBirthHeaderLines / rtCurrentMomentLines / rtMethodNoteLines 守卫包装" },
			{ from: 13, to: 17, note: "rtDeg" },
			{ from: 31, to: 44, note: "格式段（原版 fetch /astroextra/returns 的 rows 改为入参）" },
		],
	},
	{
		file: "components/astro/AstroPrenatalSyzygy.js",
		sha256: "F2972B502CB9846595B32807ECAC40016FC1ADD1F8FA616E0570BB4AD3FAC2B5",
		ranges: [
			{ from: 28, to: 28, note: "SYZYGY_TYPE_CN" },
			{ from: 30, to: 32, note: "psBirthHeaderLines / psCurrentMomentLines / psMethodNoteLines 守卫包装" },
			{ from: 33, to: 36, note: "psName" },
			{ from: 47, to: 54, note: "格式段前半（原版 prenatal_syzygy 取数改为入参 syzygy）" },
			{ from: 63, to: 79, note: "格式段后半（原版 /chart 排盘改为入参 syzygyChart）" },
			{ from: 82, to: 87, note: "splitDateTime（本移植未取数，仅保留）" },
		],
	},
];

function sha256Upper(text) {
	return createHash("sha256").update(text, "utf8").digest("hex").toUpperCase();
}
function readOriginal(rel) {
	return readFileSync(path.join(REF_ROOT, rel), "utf8");
}
function sliceRange(text, from, to) {
	const lines = text.split(/\r?\n/);
	if (to > lines.length) { throw new Error(`抽取区间越界：${from}-${to} > ${lines.length}`); }
	return lines.slice(from - 1, to).join("\n");
}
function verify() {
	const verified = [];
	for (const source of SOURCES) {
		if (!source.sha256) { verified.push({ file: source.file, note: "常量表逐字注入（见 normalizations）", ranges: source.ranges }); continue; }
		const actual = sha256Upper(readOriginal(source.file));
		if (actual !== source.sha256) {
			throw new Error(`原版文件 sha256 不符：${source.file}\n  期望 ${source.sha256}\n  实得 ${actual}`);
		}
		verified.push({ file: source.file, sha256: actual, ranges: source.ranges });
	}
	return verified;
}

const MINOR_VARIANT_LABEL_SRC = `const MINOR_VARIANT_LABEL = {
	synodic: '朔望月每年（标准·默认）',
	sidereal: '恒星月每年',
	engine: '引擎历史值（≈无推进）',
};`;

function buildProgEntry(fixtures) {
	const prog = readOriginal("components/astro/astroProgSnapshot.js");
	const shared = (names) => `import { ${names.join(", ")} } from ${JSON.stringify(path.join(PORT_ASTRO, "astroAiSnapshot"))};`;
	const extraCommon = readOriginal("components/astro/AstroExtraCommon.js");
	const fmtBlock = ["// ── 原版 components/astro/AstroExtraCommon.js:63-82（逐字节） ──", sliceRange(extraCommon, 63, 82), ""];
	return [
		`import * as AstroText from ${JSON.stringify(path.join(REF_ROOT, "constants", "AstroText"))};`,
		`import * as AstroTextForFmt from ${JSON.stringify(path.join(REF_ROOT, "constants", "AstroText"))};`,
		...fmtBlock,
		shared(["buildStarAndLotPositionLines", "buildHouseCuspLines", "buildPredictiveBirthLines", "buildCurrentMomentLines", "buildMethodNoteLines"]),
		"// ── 原版 astroProgSnapshot.js 抽段（逐字节） ──",
		sliceRange(prog, 16, 19),
		sliceRange(prog, 21, 21),
		sliceRange(prog, 25, 25),
		sliceRange(prog, 27, 29),
		"// MINOR_VARIANT_LABEL：原版 AstroProgChart.js MINOR_VARIANT_OPTIONS 三档 → reduce 表，逐字等值",
		MINOR_VARIANT_LABEL_SRC,
		sliceRange(prog, 34, 48),
		`export function buildProgSnapshotText(chartObj, opts, variantKey, progResult){`,
		sliceRange(prog, 53, 58),
		`	const result = progResult || {};`,
		sliceRange(prog, 77, 141),
		"}",
		sliceRange(prog, 144, 151),
		"",
	].join("\n");
}

function buildReturnTimelineEntry() {
	const file = readOriginal("components/astro/AstroReturnTimeline.js");
	const extraCommon = readOriginal("components/astro/AstroExtraCommon.js");
	return [
		`import * as AstroText from ${JSON.stringify(path.join(REF_ROOT, "constants", "AstroText"))};`,
		`import { buildPredictiveBirthHeaderLines, buildCurrentMomentLines, buildMethodNoteLines } from ${JSON.stringify(path.join(PORT_ASTRO, "astroAiSnapshot"))};`,
		`const astroAiSnapshot = { buildPredictiveBirthHeaderLines, buildCurrentMomentLines, buildMethodNoteLines };`,
		"// ── 原版 components/astro/AstroExtraCommon.js:63-82（逐字节） ──",
		sliceRange(extraCommon, 63, 82),
		"// ── 原版 AstroReturnTimeline.js:13-17 + 31-45（逐字节；rows 改入参） ──",
		sliceRange(file, 10, 12),
		sliceRange(file, 13, 17),
		`export function buildReturnTimelineSnapshotText(chartObj, opts, rows){`,
		`	if (!chartObj) { return ''; }`,
		`	const o = { startYear: new Date().getFullYear(), count: 12, ...(opts || {}) };`,
		`	if (!Array.isArray(rows) || !rows.length) { return ''; }`,
		sliceRange(file, 31, 44),
		"}",
		"",
	].join("\n");
}

function buildSyzygyEntry() {
	const file = readOriginal("components/astro/AstroPrenatalSyzygy.js");
	const extraCommon = readOriginal("components/astro/AstroExtraCommon.js");
	return [
		`import * as AstroConst from ${JSON.stringify(path.join(REF_ROOT, "constants", "AstroConst"))};`,
		`import * as AstroText from ${JSON.stringify(path.join(REF_ROOT, "constants", "AstroText"))};`,
		`import * as AstroTextForFmt from ${JSON.stringify(path.join(REF_ROOT, "constants", "AstroText"))};`,
		`import { buildPredictiveBirthHeaderLines, buildCurrentMomentLines, buildMethodNoteLines } from ${JSON.stringify(path.join(PORT_ASTRO, "astroAiSnapshot"))};`,
		`const astroAiSnapshot = { buildPredictiveBirthHeaderLines, buildCurrentMomentLines, buildMethodNoteLines };`,
		"// ── 原版 components/astro/AstroExtraCommon.js:63-82（逐字节） ──",
		sliceRange(extraCommon, 63, 82),
		`const signItemOfLon = () => null; // 原版 :17-22，本格式段未使用`,
		"// ── 原版 AstroPrenatalSyzygy.js:28,33-36,47-79,82-87（逐字节；双取数改入参） ──",
		sliceRange(file, 28, 28),
		sliceRange(file, 30, 32),
		sliceRange(file, 33, 36),
		`export function buildPrenatalSyzygySnapshotText(chartObj, syzygy, syzygyChart){`,
		`	if (!chartObj) { return ''; }`,
		`	const s = syzygy || null;`,
		`	if (!s || !s.type) { return ''; }`,
		sliceRange(file, 47, 54),
		`	const chart = syzygyChart || null;`,
		sliceRange(file, 63, 79),
		"}",
		sliceRange(file, 82, 87),
		"",
	].join("\n");
}

function buildEphemerisEntry() {
	const file = readOriginal("components/astro/AstroEphemeris.js");
	const extraCommon = readOriginal("components/astro/AstroExtraCommon.js");
	return [
		`import * as AstroText from ${JSON.stringify(path.join(REF_ROOT, "constants", "AstroText"))};`,
		`import { buildPredictiveBirthHeaderLines, buildCurrentMomentLines, buildMethodNoteLines } from ${JSON.stringify(path.join(PORT_ASTRO, "astroAiSnapshot"))};`,
		`const astroAiSnapshot = { buildPredictiveBirthHeaderLines, buildCurrentMomentLines, buildMethodNoteLines };`,
		"// ── 原版 components/astro/AstroExtraCommon.js:63-82（逐字节） ──",
		sliceRange(extraCommon, 63, 82),
		"// ── 原版 AstroEphemeris.js:17-19,20-26,27-30,98-109,111-114,117-128（逐字节） ──",
		sliceRange(file, 17, 19),
		sliceRange(file, 20, 26),
		sliceRange(file, 27, 30),
		sliceRange(file, 98, 109),
		sliceRange(file, 111, 114),
		sliceRange(file, 117, 128),
		`export function buildEphemerisSnapshotText(chartObj, opts, ephemerisResult){`,
		`	if (!chartObj) { return ''; }`,
		`	const o = { ...defaultEphemerisWindow(), ...(opts || {}) };`,
		`	const r = ephemerisResult || null;`,
		`	if (!r) { return ''; }`,
		sliceRange(file, 49, 95),
		"}",
		"",
	].join("\n");
}

const STUB_PLUGIN = {
	name: "oracle-stubs",
	setup(buildApi) {
		buildApi.onResolve({ filter: /(\.less|\.css|\.png|\.svg|\.jpg)$/ }, (args) => ({ path: args.path, namespace: "oracle-stub" }));
		buildApi.onResolve({ filter: /.*/ }, (args) => {
			const spec = args.path;
			const isRelative = spec.startsWith(".") || spec.startsWith("/") || /^[A-Za-z]:[\\/]/.test(spec);
			if (isRelative) { return undefined; }
			return { path: spec, namespace: "oracle-stub" };
		});
		buildApi.onLoad({ filter: /.*/, namespace: "oracle-stub" }, () => ({
			contents: "const stub = new Proxy(function(){}, { get: () => stub, apply: () => stub, construct: () => stub }); module.exports = stub;",
			loader: "js",
		}));
	},
};

async function bundle(entryPath, outfile) {
	await esbuild({
		entryPoints: [entryPath],
		bundle: true, format: "esm", platform: "node", target: "node18",
		outfile, logLevel: "silent", plugins: [STUB_PLUGIN],
		loader: { ".js": "jsx", ".jsx": "jsx" },
		jsx: "automatic",
	});
	return import(pathToFileURL(outfile).href);
}

function frozenDateFactory(iso) {
	const RealDate = Date;
	const fixed = RealDate.parse(iso);
	class FrozenDate extends RealDate {
		constructor(...args) {
			if (args.length === 0) { super(fixed); return; }
			super(...args);
		}
		static now() { return fixed; }
	}
	return FrozenDate;
}

async function main() {
	const verified = verify();
	const fixtures = JSON.parse(readFileSync(FIXTURES, "utf8"));
	const dir = mkdtempSync(path.join(tmpdir(), "horosa-prog-oracle-"));
	const write = (name, code) => {
		const file = path.join(dir, name);
		writeFileSync(file, code, "utf8");
		return file;
	};

	const progEntry = write("prog-entry.mjs", buildProgEntry(fixtures));
	const rtEntry = write("rt-entry.mjs", buildReturnTimelineEntry());
	const psEntry = write("ps-entry.mjs", buildSyzygyEntry());
	const ephEntry = write("eph-entry.mjs", buildEphemerisEntry());

	const progMod = await bundle(progEntry, path.join(dir, "prog-bundle.mjs"));
	const rtMod = await bundle(rtEntry, path.join(dir, "rt-bundle.mjs"));
	const psMod = await bundle(psEntry, path.join(dir, "ps-bundle.mjs"));
	const ephMod = await bundle(ephEntry, path.join(dir, "eph-bundle.mjs"));

	const restore = globalThis.Date;
	globalThis.Date = frozenDateFactory(fixtures.frozenNow);
	const results = {};
	try {
		for (const [key, fixture] of Object.entries(fixtures.cases)) {
			if (key === "prog" || key === "vedicprog") {
				results[key] = progMod.buildProgSnapshotText(fixture.chartObj, fixture.opts, key, fixture.progResult);
			} else if (key === "returntimeline") {
				results[key] = rtMod.buildReturnTimelineSnapshotText(fixture.chartObj, fixture.opts, fixture.rows);
			} else if (key === "ephemeris") {
				results[key] = ephMod.buildEphemerisSnapshotText(fixture.chartObj, fixture.opts, fixture.ephemerisResult);
			} else if (key === "prenatalsyzygy") {
				results[key] = psMod.buildPrenatalSyzygySnapshotText(fixture.chartObj, fixture.syzygy, fixture.syzygyChart);
			}
		}
	} finally {
		globalThis.Date = restore;
	}

	mkdirSync(path.dirname(OUT), { recursive: true });
	const cases = {};
	for (const [key, fixture] of Object.entries(fixtures.cases)) {
		const expected = results[key];
		if (typeof expected !== "string") { continue; }
		cases[key] = { fixture, expected, expectedSha256: sha256Upper(expected) };
	}
	writeFileSync(OUT, JSON.stringify({
		meta: {
			generatedBy: "scripts/ai-oracle/gen-prog-oracle.mjs",
			generatedAt: new Date().toISOString(),
			frozenNow: fixtures.frozenNow,
			referenceRoot: "astrostudyui/src (Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c)",
			sources: verified,
			normalizations: [
				"取数层替换：prog/vedicprog 原版 request('/astroextra/progressions') → 入参 progResult；returntimeline 原版 request('/astroextra/returns') → 入参 rows；prenatalsyzygy 原版 prenatal_syzygy + /chart 双取数 → 入参 syzygy / syzygyChart",
				"格式段按 1-based 行区间逐字节抽取；跨文件 import 由 esbuild 解析到原版 constants 或本仓逐字移植件",
				"fmtDegree/fmtNum 复用本仓 renderers/astroClassical/AstroExtraCommon（原版同名函数逐字移植件）",
				"MINOR_VARIANT_LABEL 由原版 AstroProgChart.js MINOR_VARIANT_OPTIONS 三档表逐字等值注入（reduce 结果同值）",
				"共享 helper 取本仓 ai/original/astro/astroAiSnapshot（task-14 逐字移植，另有其自身 oracle 校验）",
				"仅 react/antd/umi 等裸包与样式被 stub（格式段不依赖它们）",
				"oracle 侧 Date 冻结为 frozenNow；测试用 vi.setSystemTime 同刻",
			],
			keys: Object.keys(cases),
		},
		cases,
	}, null, 2) + "\n", "utf8");
	console.log(`oracle 写入 ${path.relative(REPO, OUT)}：${Object.keys(cases).join(", ")}`);
	for (const [key, value] of Object.entries(cases)) {
		console.log(`  ${key}: ${(value.expected || "").length} chars, sha256=${value.expectedSha256.slice(0, 16)}…`);
	}
}

main().catch((error) => {
	console.error(error);
	process.exit(1);
});
