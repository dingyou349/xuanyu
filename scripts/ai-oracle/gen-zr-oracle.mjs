/**
 * 生成「黄道星释（Zodiacal Releasing）」AI 快照金标（oracle）—— **直接执行星阙原版源码**。
 *
 * 用法（仓库根）：node scripts/ai-oracle/gen-zr-oracle.mjs
 *   （前置：python scripts/ai-oracle/gen-zr-fixtures.py —— 用原版 zreleasing.py 产出真实 zr 期表输入）
 *
 * 通道（**不调用本仓移植实现**，避免自证）：
 *   R. 行区间通道：按 sha256 校验原版文件后，按 1-based 行区间**逐字节抽取**：
 *      - components/astro/AstroZR.js 的 AI_MODE 常量、8 个 ZR 专属 helper、
 *        zrLocateCurrent/zrCurrentPeriodLine 等期定位 helper、buildZRAISnapshot(+Body)、
 *        ZR_DEFAULT_OPTS/ZR_BASE_POINTS/ZR_AI_MODES、zrNatalParamsStandalone、
 *        buildZodialReleaseSnapshotText（async 入口）
 *      - components/astro/AstroHelper.js:195-214 getObject（startSign 解析用；原文件其余部分依赖 d3，
 *        不随包抽取）
 *      - utils/astroAiSnapshot.js:1956-2146（[当前时点]/[方法说明] 共享 helper 的**原版**实现）
 *   拼成临时 ESM 入口，用 esbuild 打包后在 node 内执行。
 *
 * 取数层替换（**唯一**改动点，1 处）：原版入口 `buildZodialReleaseSnapshotText` 内
 *   `POST {ServerRoot}/predict/zr`（原文件 :388-394）→ 由本脚本注入的 `__zrFetchList`
 *   返回 fixture 中**原版 zreleasing.py 真实产出**的 `result.zr` 列表。
 *   其余行（含 opts 归一化、basePoint/aiMode 回退、`!list.length → ''`、try/catch → ''）逐字不动。
 *
 * 冻结时钟：oracle 侧把 `Date` 冻结为 fixtures.frozenNow；本仓测试用 vi.setSystemTime 同刻。
 *
 * 输出：web/tests/fixtures/ai-zr-oracle.json（含 sources/sha256/ranges/replacements + expected/expectedSha256）。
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
const FIXTURES = path.join(WEB, "tests", "fixtures", "ai-zr-fixtures.json");
const OUT = path.join(WEB, "tests", "fixtures", "ai-zr-oracle.json");

/**
 * 抽取区间（1-based，闭区间）。
 * 注：任务书记载「230-313 主链 + 150-227 的 8 个 helper」为**段落语义**描述；
 * 实际行号以本表为准（helper 分散在 :50-184 与 :186-227 两处，含其依赖的 4 个期定位函数）。
 */
const ZR_RANGES = [
	{ from: 26, to: 48, note: "AI_MODE_L1_ALL…AI_MODE_ITEMS（四档输出模式）" },
	{ from: 50, to: 62, note: "safeIdx" },
	{ from: 64, to: 69, note: "signName" },
	{ from: 71, to: 80, note: "nodeLine（含 LB / 截 标）" },
	{ from: 82, to: 115, note: "markZRSpecialFlags（Loosing of the Bond 递归标注）" },
	{ from: 117, to: 120, note: "modeLabel" },
	{ from: 122, to: 140, note: "resolveSelectedNodes" },
	{ from: 142, to: 180, note: "appendBirthAndChart" },
	{ from: 182, to: 184, note: "safeHelperLines" },
	{ from: 186, to: 227, note: "zrPeriodStartMs / zrLocateCurrent / zrFmtDayUTC / zrCurrentPeriodLine" },
	{ from: 230, to: 238, note: "buildZRAISnapshot（外壳）" },
	{ from: 240, to: 313, note: "buildZRAISnapshotBody（正文，多路 return 逐字不动）" },
	{ from: 316, to: 334, note: "ZR_DEFAULT_OPTS / ZR_BASE_POINTS / ZR_AI_MODES" },
	{ from: 336, to: 363, note: "zrNatalParamsStandalone（原版入参装配）" },
	{
		from: 365,
		to: 413,
		note: "buildZodialReleaseSnapshotText（async 入口；仅 :388-394 取数段被替换，见下）",
		replace: [
			{
				from: 388,
				to: 394,
				lines: ["\t\tconst list = await __zrFetchList(params);"],
				note: "POST {ServerRoot}/predict/zr → 注入 __zrFetchList（返回原版 zreleasing.py 真实产出的 result.zr）",
			},
		],
	},
];

const SOURCES = [
	{
		file: "components/astro/AstroZR.js",
		sha256: "11CCCB973C3D46838C533C9273F1A214CFF3266D38E8BC850C4D79852A44559F",
		ranges: ZR_RANGES,
	},
	{
		file: "components/astro/AstroHelper.js",
		sha256: "69F70B37462CF6FB9DE0A7319282853561BA80BEA8CE44C35E01146F72DA247B",
		ranges: [{ from: 195, to: 214, note: "getObject（startSign 解析；其余部分依赖 d3 不抽取）" }],
	},
	{
		file: "utils/astroAiSnapshot.js",
		sha256: "FA6C91296A4740BFD65A6BF8EA7C0816900ED2CB537E6D6D1674E79067B282EA",
		ranges: [
			{ from: 45, to: 61, note: "msg（文件内私有；buildPredictiveBirthLines 依赖）" },
			{ from: 1956, to: 2146, note: "buildPredictiveBirthLines…buildMethodNoteLines（[当前时点]/[方法说明]）" },
		],
	},
];

const REPLACEMENTS = [
	{
		file: "components/astro/AstroZR.js",
		range: "388-394",
		original: "await request(`${Constants.ServerRoot}/predict/zr`, {…}) → data[ResultKey].zr",
		replacement: "await __zrFetchList(params)（fixture 中由原版 zreleasing.py 真实产出的 zr 列表）",
		reason: "本仓无 /predict/zr 后端；期表由原生 universal_backend_rpc('western/timing/compute',{method:'zr-level'}) 生成",
	},
	{
		file: "components/astro/AstroZR.js:19 (import)",
		range: "外源性 import",
		original: "import { natalClassicalParams } from './AstroExtraCommon'",
		replacement: "__natalClassicalParams(qp) → ({})",
		reason:
			"该展开只服务于原版后端查询（古典单源键）；快照文本 appendBirthAndChart 不读这些键 → 注入空对象与「不展开」等价",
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
	if (to > lines.length) {
		throw new Error(`抽取区间越界：${from}-${to} > ${lines.length}`);
	}
	return lines.slice(from - 1, to).join("\n");
}

/** 按区间抽取，并在区间内做**行级**替换（替换前后行数可不同；未替换行逐字节保留）。 */
function sliceWithReplacements(text, range) {
	const lines = text.split(/\r?\n/);
	const replace = range.replace || [];
	if (!replace.length) {
		return sliceRange(text, range.from, range.to);
	}
	const out = [];
	let cursor = range.from;
	for (const patch of [...replace].sort((a, b) => a.from - b.from)) {
		if (patch.from < cursor || patch.to > range.to) {
			throw new Error(`替换区间越界：${range.from}-${range.to} vs ${patch.from}-${patch.to}`);
		}
		if (patch.from > cursor) {
			out.push(...lines.slice(cursor - 1, patch.from - 1));
		}
		out.push(...patch.lines);
		cursor = patch.to + 1;
	}
	if (cursor <= range.to) {
		out.push(...lines.slice(cursor - 1, range.to));
	}
	return out.join("\n");
}

function verifySources() {
	const verified = [];
	for (const source of SOURCES) {
		const actual = sha256Upper(readOriginal(source.file));
		if (actual !== source.sha256) {
			throw new Error(
				`原版文件 sha256 不符（可能已换版）：${source.file}\n  期望 ${source.sha256}\n  实得 ${actual}`,
			);
		}
		verified.push({
			channel: "ranges",
			file: source.file,
			sha256: actual,
			ranges: source.ranges.map(({ from, to, note }) => ({ from, to, note })),
		});
	}
	return verified;
}

function buildEntry(fixtures) {
	const zr = readOriginal("components/astro/AstroZR.js");
	const helper = readOriginal("components/astro/AstroHelper.js");
	const astroAiSnapshot = readOriginal("utils/astroAiSnapshot.js");
	const chunks = [];
	chunks.push(`import * as AstroConst from ${JSON.stringify(path.join(REF_ROOT, "constants", "AstroConst"))};`);
	chunks.push(`import * as AstroText from ${JSON.stringify(path.join(REF_ROOT, "constants", "AstroText"))};`);
	chunks.push("");
	chunks.push("// ── 原版 utils/astroAiSnapshot.js:45-61 + 1956-2146（逐字节；[当前时点]/[方法说明] 真值来源） ──");
	chunks.push(sliceRange(astroAiSnapshot, 45, 61));
	chunks.push(sliceRange(astroAiSnapshot, 1956, 2146));
	chunks.push("");
	chunks.push("// ── 原版 components/astro/AstroHelper.js:195-214（逐字节）──");
	chunks.push(sliceRange(helper, 195, 214));
	chunks.push("const AstroHelper = { getObject };");
	chunks.push("");
	chunks.push("// 原版 AstroZR.js:19 外源性 import 的等价注入（见 REPLACEMENTS）");
	chunks.push("const natalClassicalParams = () => ({});");
	chunks.push("// 原版 :388-394 取数段的注入点（见 REPLACEMENTS）");
	chunks.push("let __zrFetchList = async () => [];");
	chunks.push("");
	for (const range of ZR_RANGES) {
		chunks.push(`// ── 原版 components/astro/AstroZR.js:${range.from}-${range.to} ${range.note} ──`);
		chunks.push(sliceWithReplacements(zr, range));
		chunks.push("");
	}
	chunks.push(`
export { buildZRAISnapshot, buildZRAISnapshotBody };
export function __setZrFetchList(fn) { __zrFetchList = fn; }
export async function runZrOracle(fixtures) {
	const out = {};
	for (const [key, testCase] of Object.entries(fixtures.cases)) {
		let served = 0;
		const rows = (fixtures.lists && testCase.listRef && fixtures.lists[testCase.listRef]) || [];
		__setZrFetchList(async (params) => {
			served += 1;
			if (!Array.isArray(rows) || rows.length === 0) return [];
			// 单次请求语义：原版一次 /predict/zr 返回整棵 zr 树
			const copy = JSON.parse(JSON.stringify(rows));
			return copy;
		});
		const text = await buildZodialReleaseSnapshotText(fixtures.chartObj, testCase.opts);
		out[key] = { text, fetchCalls: served };
	}
	return out;
}
`);
	return chunks.join("\n");
}

function frozenDateFactory(iso) {
	const RealDate = Date;
	const fixed = RealDate.parse(iso);
	class FrozenDate extends RealDate {
		constructor(...args) {
			if (args.length === 0) {
				super(fixed);
				return;
			}
			super(...args);
		}
		static now() {
			return fixed;
		}
	}
	return FrozenDate;
}

/** 把只被无关 UI/网络/打印依赖用到的包与样式顶掉（抽取段不依赖它们）。 */
const STUB_PLUGIN = {
	name: "oracle-stubs",
	setup(buildApi) {
		buildApi.onResolve({ filter: /(\.less|\.css|\.png|\.svg|\.jpg)$/ }, (args) => ({
			path: args.path,
			namespace: "oracle-stub",
		}));
		buildApi.onResolve({ filter: /.*/ }, (args) => {
			const spec = args.path;
			const isRelative = spec.startsWith(".") || spec.startsWith("/") || /^[A-Za-z]:[\\/]/.test(spec);
			if (isRelative) return undefined;
			return { path: spec, namespace: "oracle-stub" };
		});
		buildApi.onLoad({ filter: /.*/, namespace: "oracle-stub" }, () => ({
			contents:
				"const stub = new Proxy(function(){}, { get: () => stub, apply: () => stub, construct: () => stub }); module.exports = stub;",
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
		loader: { ".js": "jsx", ".jsx": "jsx" },
		jsx: "automatic",
	});
	return import(pathToFileURL(outfile).href);
}

async function main() {
	const verified = verifySources();
	const fixtures = JSON.parse(readFileSync(FIXTURES, "utf8"));
	const dir = mkdtempSync(path.join(tmpdir(), "horosa-zr-oracle-"));

	const entryPath = path.join(dir, "zr-entry.mjs");
	writeFileSync(entryPath, buildEntry(fixtures), "utf8");
	const zrModule = await bundleEntry(entryPath, path.join(dir, "zr-bundle.mjs"));

	const restoreDate = globalThis.Date;
	globalThis.Date = frozenDateFactory(fixtures.frozenNow);
	let results;
	try {
		results = await zrModule.runZrOracle(fixtures);
	} finally {
		globalThis.Date = restoreDate;
	}

	mkdirSync(path.dirname(OUT), { recursive: true });
	const cases = {};
	for (const [key, testCase] of Object.entries(fixtures.cases)) {
		const expected = results[key]?.text;
		if (typeof expected !== "string") continue;
		cases[key] = {
			// 不内嵌 fixture（chartObj/list 体积大且与 ai-zr-fixtures.json 完全重复）：
			// 测试侧按 key 关联两份文件。
			listRef: testCase.listRef,
			stopLevelIdxInFixture: testCase.stopLevelIdx,
			expected,
			expectedSha256: sha256Upper(expected),
			oracleFetchCalls: results[key].fetchCalls,
		};
	}
	const payload = {
		meta: {
			generatedBy: "scripts/ai-oracle/gen-zr-oracle.mjs",
			fixtureGenerator: fixtures._source?.generator || "scripts/ai-oracle/gen-zr-fixtures.py",
			generatedAt: new Date().toISOString(),
			frozenNow: fixtures.frozenNow,
			referenceRoot: "astrostudyui/src (Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c)",
			sources: verified,
			replacements: REPLACEMENTS,
			normalizations: [
				"行区间通道：按 1-based 行区间逐字节抽取原版 AstroZR.js / AstroHelper.js:195-214 / utils/astroAiSnapshot.js:45-61+1956-2146；跨文件 import 由 esbuild 解析到原版 constants 源",
				"取数层替换（唯一）：AstroZR.js:388-394 的 POST /predict/zr → 注入 __zrFetchList，返回原版 zreleasing.py 真实产出的 zr 列表",
				"外源性 import 注入：natalClassicalParams(qp) → ({})（只服务原版后端查询，快照文本不读这些键）",
				"AstroHelper 不整文件抽取（其依赖 d3）；只取 getObject:195-214 逐字节",
				"oracle 侧把 Date 冻结为 fixtures.frozenNow；本仓测试用 vi.setSystemTime 同刻",
				"fixture 期表按 (起始星座, stopLevelIdx) 去重存于 ai-zr-fixtures.json 的 lists；本文件不内嵌 fixture 副本，测试按 key 关联",
			],
			keys: Object.keys(cases),
		},
		cases,
	};
	writeFileSync(OUT, JSON.stringify(payload, null, 2) + "\n", "utf8");
	console.log(`oracle 写入 ${path.relative(REPO, OUT)}`);
	for (const [key, value] of Object.entries(cases)) {
		console.log(
			`  ${key}: ${(value.expected || "").length} chars, sha256=${value.expectedSha256.slice(0, 16)}…, fetch=${value.oracleFetchCalls}`,
		);
	}
}

main().catch((error) => {
	console.error(error);
	process.exit(1);
});
