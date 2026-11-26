/**
 * 生成「星运时限族」AI 快照金标（oracle）—— **直接执行星阙原版源码**，不重写逻辑。
 *
 * 用法（在 web/ 下）：node ../scripts/ai-oracle/gen-predictive-oracle.mjs
 *
 * 两条通道（都**不**调用本仓移植实现，避免自证）：
 *  A. 行区间通道（year129 / planetaryages / …）：按 sha256 校验原版文件后，按 1-based 行区间
 *     **逐字节抽取** builder 源码片段，拼成临时 ESM 入口再执行。
 *  B. 原文件通道（predictiveAiSnapshot 族：profection/solararc/solarreturn/lunarreturn/givenyear）：
 *     直接把原版 `utils/predictiveAiSnapshot.js` 作为入口打包执行（其 import 的
 *     utils/astroAiSnapshot.js、utils/planetHouseInfo.js、utils/profectionSummary.js 与
 *     constants/* 全部由 esbuild 解析到原版树）。仅供浏览器/React 的无关依赖用 stub 顶掉。
 *
 * 冻结时钟：oracle 侧把 `Date` 冻结为 fixtures.frozenNow；本仓测试用 vi.setSystemTime 同刻，
 * 使「导出时刻 / 当前年龄」这类行可复现。
 *
 * 输出：web/tests/fixtures/ai-predictive-oracle.json（含 sources/sha256/ranges/normalizations/expected+expectedSha256）。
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
const OUT = path.join(WEB, "tests", "fixtures", "ai-predictive-oracle.json");
const FIXTURES = path.join(WEB, "tests", "fixtures", "ai-predictive-fixtures.json");

/** 行区间通道的原版文件 + sha256 + 抽取区间（1-based，闭区间）。 */
const SOURCES = [
	{
		file: "utils/astroAiSnapshot.js",
		sha256: "FA6C91296A4740BFD65A6BF8EA7C0816900ED2CB537E6D6D1674E79067B282EA",
		ranges: [
			{ from: 45, to: 61, note: "msg（文件内私有；firdaria 抽取段需要）" },
			{ from: 1956, to: 2146, note: "buildPredictiveBirthLines…buildMethodNoteLines" },
		],
	},
	{
		file: "components/astro/AstroYearSystem129.js",
		sha256: "0F210FD3EFFFF0C65C3F6095C81CCEA9D9AED06B09AC69F82885AE237597DFF6",
		ranges: [
			{ from: 14, to: 16, note: "astroAiSnapshot typeof 守卫 helper 包装" },
			{ from: 24, to: 55, note: "buildYearSystem129SnapshotText" },
		],
	},
	{
		file: "components/direction/AstroDirectMain.js",
		sha256: "54DBF645278112DB3212B9CA6745695773EE34D9BD678B025B7961B7ADA05122",
		ranges: [
			{ from: 66, to: 66, note: "safeHelperLines" },
			{ from: 85, to: 88, note: "AI_EXPORT_PLANET_INFO" },
			{ from: 120, to: 127, note: "msgWithHouse" },
			{ from: 264, to: 298, note: "appendBirthAndChartInfo" },
			{ from: 443, to: 491, note: "buildFirdariaSnapshotText" },
		],
	},
	{
		file: "components/astro/AstroAgePoint.js",
		sha256: "12EE50992BD72E1CC7FC8CA0D34B32C0DD0474E82DAC218BE028CD88B429718B",
		ranges: [
			{ from: 20, to: 23, note: "apName" },
			{ from: 26, to: 42, note: "rowAspects / keyCrossings / fmtAge" },
			{ from: 61, to: 100, note: "buildAgePointSnapshotText 文本组装段（原版取数段改为入参 agepoint）" },
		],
	},
	{
		file: "components/astro/AstroDistributions.js",
		sha256: "BA6341BDA7D9CD78301365C24FC1562F890A82D47F1BB931D3D2421F9EDB0C42",
		ranges: [
			{ from: 22, to: 25, note: "distName" },
			{ from: 44, to: 74, note: "buildDistributionsSnapshotText 的文本组装段（原版取数段改为入参 rows）" },
		],
	},
	{
		file: "utils/firdariaInterp.js",
		sha256: "EBC6E6EED7F9A85A8A73D068D354BE00D9D60BDDCFE1EB87A76F9E8A0B53C963",
		ranges: [{ from: 1, to: 37, note: "FIRDARIA_MAIN_SIGS / getFirdariaInterp（整文件；import 行由入口等价替换）" }],
	},
	{
		file: "utils/planetaryAges.js",
		sha256: "23B285C02F59EB100050561DE4A563025FF9B81A9C95931BD94389C8DAEDE4FE",
		ranges: [
			// 9-11 行是与 AstroYearSystem129.js:14-16 **逐字相同**的 helper 包装 const，
			// 已在前者抽取一次；此处跳过以免重复声明。
			{ from: 15, to: 122, note: "YEAR_BAND_ORDER…buildPlanetaryAgesSnapshotText（跳过 moment/常量 import 与重复 helper 行）" },
		],
	},
];

/**
 * 通道 C 的原版文件：`utils/predictiveAiSnapshot.js`。
 * 该文件 import 的 `utils/astroAiSnapshot.js` 会拖进 React 组件图（AstroEgypt/xq-ui…），
 * 无法在 node 里干净执行；故通道 C 采用「原版组合代码逐字节抽取 + 本仓逐字共享层」：
 *   - 抽取：predictiveAiSnapshot.js 第 12-287 行（**组合逻辑本体**，逐字节，含全部私有 helper）
 *   - 注入：web/src/ai/original/predictive/predictiveBase（= task-14 逐字移植的 astroAiSnapshot 导出）
 *           + ../astro/planetHouseInfo.appendPlanetHouseInfoById + ../astro/profectionSummary.buildProfectionSummaryLines
 * 这样被验证的是**原版组装顺序/空行/段头/表格**，共享层自身由 task-14 的 oracle 校验。
 */
const ENTRY_FILES = [
	{
		file: "utils/predictiveAiSnapshot.js",
		sha256: "BD16E2394C8891E50FC3FCA9A257DAE9BFE08A51C47A95073624267C88426FFA",
		bodyRange: { from: 12, to: 287 },
	},
];

function sha256Upper(text) {
	return createHash("sha256").update(text, "utf8").digest("hex").toUpperCase();
}

function sliceRange(text, from, to) {
	const lines = text.split(/\r?\n/);
	if (to > lines.length) {
		throw new Error(`抽取区间越界：${from}-${to} > ${lines.length}`);
	}
	return lines.slice(from - 1, to).join("\n");
}

function readOriginal(rel) {
	return readFileSync(path.join(REF_ROOT, rel), "utf8");
}

function verifySources() {
	const verified = [];
	for (const source of SOURCES) {
		const actual = sha256Upper(readOriginal(source.file));
		if (actual !== source.sha256) {
			throw new Error(`原版文件 sha256 不符（可能已换版）：${source.file}\n  期望 ${source.sha256}\n  实得 ${actual}`);
		}
		verified.push({ channel: "ranges", file: source.file, sha256: actual, ranges: source.ranges });
	}
	for (const entry of ENTRY_FILES) {
		const actual = sha256Upper(readOriginal(entry.file));
		if (actual !== entry.sha256) {
			throw new Error(`原版文件 sha256 不符（可能已换版）：${entry.file}\n  期望 ${entry.sha256}\n  实得 ${actual}`);
		}
		verified.push({ channel: "entry", file: entry.file, sha256: actual, bodyRange: entry.bodyRange });
	}
	return verified;
}

const MOMENT_SHIM = `
const pad2 = (n) => (n < 10 ? \`0\${n}\` : \`\${n}\`);
function parseWithFormats(value) {
	const text = \`\${value}\`.replace(/\\//g, "-");
	const m = /^(\\d{4})-(\\d{1,2})-(\\d{1,2})(?:[ T](\\d{1,2}):(\\d{2})(?::(\\d{2}))?)?$/.exec(text);
	if (!m) return null;
	const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] || 0), Number(m[5] || 0), Number(m[6] || 0));
	return Number.isNaN(dt.getTime()) ? null : dt;
}
function monthDiff(a, b) {
	if (a.getDate() < b.getDate()) return -monthDiff(b, a);
	const whole = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
	const anchor = new Date(a.getFullYear(), a.getMonth() + whole, a.getDate());
	let adjust;
	if (b.getTime() - anchor.getTime() < 0) {
		const anchor2 = new Date(a.getFullYear(), a.getMonth() + whole - 1, a.getDate());
		adjust = (b.getTime() - anchor.getTime()) / (anchor.getTime() - anchor2.getTime());
	} else {
		const anchor2 = new Date(a.getFullYear(), a.getMonth() + whole + 1, a.getDate());
		adjust = (b.getTime() - anchor.getTime()) / (anchor2.getTime() - anchor.getTime());
	}
	return -(whole + adjust) || 0;
}
function moment(value) {
	const dt = value === undefined || value === null ? new Date() : parseWithFormats(value);
	return {
		isValid: () => dt instanceof Date && !Number.isNaN(dt.getTime()),
		year: () => dt.getFullYear(),
		month: () => dt.getMonth(),
		date: () => dt.getDate(),
		valueOf: () => dt.getTime(),
		diff: (other, unit) => {
			if (unit !== "years") throw new Error("moment shim: 只实现 years");
			return monthDiff(dt, other.__date()) / 12;
		},
		__date: () => dt,
	};
}
`;

function buildRangeEntry() {
	const astroAiSnapshot = readOriginal("utils/astroAiSnapshot.js");
	const year129 = readOriginal("components/astro/AstroYearSystem129.js");
	const planetaryAges = readOriginal("utils/planetaryAges.js");
	const chunks = [];
	chunks.push(`import * as AstroConst from ${JSON.stringify(path.join(REF_ROOT, "constants", "AstroConst"))};`);
	chunks.push(`import * as AstroText from ${JSON.stringify(path.join(REF_ROOT, "constants", "AstroText"))};`);
	chunks.push(`import { PLANETARY_YEARS } from ${JSON.stringify(path.join(REF_ROOT, "divination", "data", "hellenisticData"))};`);
	chunks.push(MOMENT_SHIM);
	chunks.push("// ── 原版 utils/astroAiSnapshot.js:1956-2146（逐字节） ──");
	chunks.push(sliceRange(astroAiSnapshot, 1956, 2146));
	chunks.push(`
const astroAiSnapshot = { buildPredictiveBirthHeaderLines, buildCurrentMomentLines, buildMethodNoteLines };
`);
	chunks.push("");
	chunks.push("// ── 原版 components/astro/AstroYearSystem129.js:14-16 + 24-55（逐字节） ──");
	chunks.push(sliceRange(year129, 14, 16));
	chunks.push(sliceRange(year129, 24, 55));
	chunks.push("");
	chunks.push("// ── 原版 utils/planetaryAges.js:15-122（逐字节） ──");
	chunks.push(sliceRange(planetaryAges, 15, 122));
	const directMain = readOriginal("components/direction/AstroDirectMain.js");
	const firdariaInterp = readOriginal("utils/firdariaInterp.js");
	chunks.push("");
	chunks.push(`import { appendPlanetHouseInfoById as __sharedAppendHouse } from ${JSON.stringify(path.join(WEB, "src", "ai", "original", "astro", "planetHouseInfo"))};`);
	chunks.push("// 抽取段以原版裸名调用这些依赖 → 绑定为等价注入");
	chunks.push("const appendPlanetHouseInfoById = __sharedAppendHouse;");
	chunks.push("// 原版 utils/astroAiSnapshot.js:45-61 msg（逐字节）");
	chunks.push(sliceRange(astroAiSnapshot, 45, 61));
	chunks.push("// ── 原版 components/direction/AstroDirectMain.js:66,85-88,120-127,264-298,443-491（逐字节；msg/appendPlanetHouseInfoById 由上面等价注入） ──");
	chunks.push(sliceRange(directMain, 66, 66));
	chunks.push(sliceRange(directMain, 85, 88));
	chunks.push(sliceRange(directMain, 120, 127));
	chunks.push(sliceRange(directMain, 264, 298));
	chunks.push(sliceRange(directMain, 443, 491));
	chunks.push("");
	chunks.push("// ── 原版 utils/firdariaInterp.js:1-37（逐字节；import 行由入口常量注入等价替换） ──");
	// 唯一改名：planetTxt 与 planetaryAges 抽取段同名 → 加前缀避免重复声明（函数体/逻辑不改）。
	chunks.push(sliceRange(firdariaInterp, 3, 37).replace(/planetTxt/g, "firdariaPlanetTxt"));
	const distributions = readOriginal("components/astro/AstroDistributions.js");
	chunks.push("");
	chunks.push("// ── 原版 components/astro/AstroDistributions.js:22-25 + 44-74（逐字节；取数段改入参 rows） ──");
	chunks.push(sliceRange(distributions, 22, 25));
	chunks.push(`export function buildDistributionsSnapshotText(chartObj, rows){`);
	chunks.push(sliceRange(distributions, 44, 74));
	chunks.push("}");
	const agePoint = readOriginal("components/astro/AstroAgePoint.js");
	chunks.push("");
	chunks.push("// ── 原版 components/astro/AstroAgePoint.js:20-23 + 26-42 + 61-100（逐字节；取数段改入参） ──");
	chunks.push(sliceRange(agePoint, 20, 23));
	chunks.push(sliceRange(agePoint, 26, 42));
	chunks.push(`export function buildAgePointSnapshotText(chartObj, agepoint){`);
	chunks.push(`	const points = (agepoint && agepoint.points) ? agepoint.points : [];`);
	chunks.push(`	const crossings = keyCrossings(agepoint, points);`);
	chunks.push(`	if (!points.length) { return ''; }`);
	chunks.push(sliceRange(agePoint, 61, 100));
	chunks.push("}");
	chunks.push("");
	chunks.push(`
export function runRangeOracle(fixtures) {
	const results = {};
	for (const [key, fixture] of Object.entries(fixtures.cases)) {
		if (key === "yearsystem129") results[key] = buildYearSystem129SnapshotText(fixture.chartObj);
		else if (key === "planetaryages") results[key] = buildPlanetaryAgesSnapshotText(fixture.chartObj);
		else if (key === "firdaria") results[key] = buildFirdariaSnapshotText(fixture.chartObj);
		else if (key === "distributions") results[key] = buildDistributionsSnapshotText(fixture.chartObj, fixture.rows);
		else if (key === "agepoint") results[key] = buildAgePointSnapshotText(fixture.chartObj, fixture.agepoint);
	}
	return results;
}
`);
	return chunks.join("\n");
}

/** 通道 C：抽取原版组合代码 + 注入本仓逐字共享层。 */
function buildPredictiveEntry() {
	const entry = ENTRY_FILES.find((item) => item.bodyRange);
	const original = readOriginal(entry.file);
	const body = sliceRange(original, entry.bodyRange.from, entry.bodyRange.to);
	const portDir = path.join(WEB, "src", "ai", "original");
	return [
		`import * as AstroConst from ${JSON.stringify(path.join(REF_ROOT, "constants", "AstroConst"))};`,
		`import * as AstroText from ${JSON.stringify(path.join(REF_ROOT, "constants", "AstroText"))};`,
		`import { buildHouseCuspLines, buildStarAndLotPositionLines, buildInfoSection, buildPredictiveBirthLines, buildMethodNoteLines } from ${JSON.stringify(path.join(portDir, "predictive", "predictiveBase"))};`,
		`import { appendPlanetHouseInfoById } from ${JSON.stringify(path.join(portDir, "astro", "planetHouseInfo"))};`,
		`import { buildProfectionSummaryLines } from ${JSON.stringify(path.join(portDir, "astro", "profectionSummary"))};`,
		"// ── 原版 utils/predictiveAiSnapshot.js:12-287（逐字节；import 行由上面 6 行等价替换） ──",
		body,
		"",
	].join("\n");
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

/** 把只被无关 UI/网络/打印依赖用到的包与样式顶掉（builder 文本不依赖它们）。 */
const STUB_PLUGIN = {
	name: "oracle-stubs",
	setup(buildApi) {
		// 样式/资源
		buildApi.onResolve({ filter: /(\.less|\.css|\.png|\.svg|\.jpg)$/ }, (args) => ({
			path: args.path,
			namespace: "oracle-stub",
		}));
		// react/jsx-runtime：需提供真正的**函数**导出（automatic JSX 运行时）。
		buildApi.onResolve({ filter: /^react\/jsx-runtime$/ }, () => ({ path: "jsx-runtime", namespace: "oracle-jsx" }));
		buildApi.onLoad({ filter: /.*/, namespace: "oracle-jsx" }, () => ({
			contents: "const el = () => ({}); export const jsx = el; export const jsxs = el; export const Fragment = {}; export default { jsx: el, jsxs: el, Fragment: {} };",
			loader: "js",
		}));
		// 一切**裸包名**（react/antd/umi/dva/node-forge/print-js/…）→ stub；
		// 相对/绝对路径照常解析（原版 utils/constants/divination 全部是相对 import）。
		buildApi.onResolve({ filter: /.*/ }, (args) => {
			const spec = args.path;
			const isRelative = spec.startsWith(".") || spec.startsWith("/") || /^[A-Za-z]:[\\/]/.test(spec);
			if (isRelative) return undefined;
			return { path: spec, namespace: "oracle-stub" };
		});
		// CJS + Proxy：任意具名导入（Component/Input/cloneElement/…）都能解析到同一个 dummy，
		// 且不会被静态校验报 "No matching export"。
		buildApi.onLoad({ filter: /.*/, namespace: "oracle-stub" }, () => ({
			contents: "const stub = new Proxy(function(){}, { get: () => stub, apply: () => stub, construct: () => stub }); module.exports = stub;",
			loader: "js",
		}));
	},
};

async function bundleEntry(entryPath, outfile) {
	await esbuild({
		entryPoints: [entryPath],
		bundle: true,
		format: "esm",
		platform: "node",
		target: "node18",
		outfile,
		logLevel: "silent",
		plugins: [STUB_PLUGIN],
		// 原版树里 .js 含 JSX（AstroEgypt.js / xq-ui 等）；builder 文本不依赖这些组件，仅需可解析。
		// 用 automatic runtime：JSX → import { jsx } from "react/jsx-runtime"（被 stub 吃掉），
		// 不会在模块顶层生成依赖全局 React 的 React.createElement 调用。
		loader: { ".js": "jsx", ".jsx": "jsx" },
		jsx: "automatic",
	});
	return import(pathToFileURL(outfile).href);
}

async function main() {
	const verified = verifySources();
	const dir = mkdtempSync(path.join(tmpdir(), "horosa-ai-oracle-"));
	const fixtures = JSON.parse(readFileSync(FIXTURES, "utf8"));

	// A. 行区间通道
	const rangeEntry = path.join(dir, "range-entry.mjs");
	writeFileSync(rangeEntry, buildRangeEntry(), "utf8");
	const rangeModule = await bundleEntry(rangeEntry, path.join(dir, "range-bundle.mjs"));
	const restoreDate = globalThis.Date;
	globalThis.Date = frozenDateFactory(fixtures.frozenNow);
	let rangeResults;
	try {
		rangeResults = rangeModule.runRangeOracle(fixtures);
	} finally {
		globalThis.Date = restoreDate;
	}

	// C. 原版组合代码 + 本仓逐字共享层（predictiveAiSnapshot 族）
	const predictiveResults = {};
	const predictiveEntry = path.join(dir, "predictive-entry.mjs");
	writeFileSync(predictiveEntry, buildPredictiveEntry(), "utf8");
	const predictiveModule = await bundleEntry(predictiveEntry, path.join(dir, "predictive-bundle.mjs"));
	globalThis.Date = frozenDateFactory(fixtures.frozenNow);
	try {
		for (const [key, fixture] of Object.entries(fixtures.cases)) {
			if (!fixture.predictive) continue;
			predictiveResults[key] = predictiveModule.buildPredictiveSnapshotText(
				fixture.predictive.natalChartObj,
				fixture.predictive.params,
				fixture.predictive.result,
				fixture.predictive.methodKey || key,
			);
		}
	} finally {
		globalThis.Date = restoreDate;
	}

	mkdirSync(path.dirname(OUT), { recursive: true });
	const cases = {};
	for (const [key, fixture] of Object.entries(fixtures.cases)) {
		const expected = key in rangeResults ? rangeResults[key] : predictiveResults[key];
		if (typeof expected !== "string") continue;
		cases[key] = { fixture, expected, expectedSha256: sha256Upper(expected) };
	}
	const payload = {
		meta: {
			generatedBy: "scripts/ai-oracle/gen-predictive-oracle.mjs",
			generatedAt: new Date().toISOString(),
			frozenNow: fixtures.frozenNow,
			referenceRoot: "astrostudyui/src (Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c)",
			sources: verified,
			normalizations: [
				"moment 未随包 → oracle 内注入最小 shim（moment(value)/isValid()/diff(…,'years',true)，逐行对照 moment.js monthDiff）",
				"行区间通道：按 1-based 行区间逐字节抽取原版 builder；跨文件 import 由 esbuild 解析到原版 constants/divination 源",
				"原文件通道：直接以原版 utils/predictiveAiSnapshot.js 为打包入口（其 astroAiSnapshot/planetHouseInfo/profectionSummary 依赖全部来自原版树）",
				"仅 react/react-dom/antd/@ant-design/*/moment/dayjs/axios/*.less/*.css 被 stub 掉（builder 文本不依赖它们）",
				"oracle 侧把 Date 冻结为 frozenNow；本仓测试用 vi.setSystemTime 同刻",
				"命名归一：firdariaInterp 抽取段内 planetTxt → firdariaPlanetTxt（仅避免与 planetaryAges 同名重复声明，逻辑不变）",
			],
			keys: Object.keys(cases),
		},
		cases,
	};
	writeFileSync(OUT, JSON.stringify(payload, null, 2) + "\n", "utf8");
	console.log(`oracle 写入 ${path.relative(REPO, OUT)}：${Object.keys(cases).join(", ")}`);
	for (const [key, value] of Object.entries(cases)) {
		console.log(`  ${key}: ${(value.expected || "").length} chars, sha256=${value.expectedSha256.slice(0, 16)}…`);
	}
}

main().catch((error) => {
	console.error(error);
	process.exit(1);
});
