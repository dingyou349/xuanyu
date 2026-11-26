/**
 * 生成「十年大运（decennials）」AI 快照金标（oracle）—— **直接执行星阙原版源码**，不调用本仓移植实现。
 *
 * 用法（在 web/ 下）：node ../scripts/ai-oracle/gen-decennials-oracle.mjs
 *
 * 通道（与 gen-predictive-oracle.mjs 同思路，但**独立脚本/独立 fixture**，
 * 不改动共享的 gen-predictive-oracle.mjs 与 ai-snapshot-predictive.test.ts）：
 *  - 行区间逐字节抽取：components/astro/AstroDecennials.js 的 AI 快照纯函数区间
 *    （AI_MODE 常量 → buildDecennialsSnapshotText，见 SOURCES.ranges）；
 *  - 整文件 import：utils/decennials.js（timeline 引擎，原版 moment 依赖由本脚本注入
 *    最小 moment shim；不引入本仓 direction/decennialsOriginalSource）；
 *  - 行区间逐字节抽取：utils/astroAiSnapshot.js:1956-2146（buildCurrentMomentLines /
 *    buildMethodNoteLines 共享 helper，与 gen-predictive-oracle.mjs 同一区间）；
 *  - constants/AstroConst|AstroText 由 esbuild 直接解析到原版树。
 *
 * 冻结时钟：oracle 侧把 `Date` 冻结为 fixtures.frozenNow（timeline 的 `moment()` 当前时刻
 * 与「当前时点」段都依赖它）；本仓测试用 vi.setSystemTime 同刻。
 *
 * 输出：web/tests/fixtures/ai-decennials-oracle.json
 *   （含 sources/sha256(原字节 + LF 归一)/ranges/normalizations，以及每个 case 的
 *     expected 文本 + expectedSha256 + timeline probe）。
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
const OUT = path.join(WEB, "tests", "fixtures", "ai-decennials-oracle.json");
const FIXTURES = path.join(WEB, "tests", "fixtures", "ai-decennials-fixtures.json");

/**
 * 原版文件 + sha256（raw 字节 / LF 归一）+ 抽取区间（1-based，闭区间）。
 * 说明：参考端工作副本为 CRLF；本仓既有移植件（direction/decennialsOriginalSource.ts）
 * 头部登记的 7900F8CA… 即 LF 归一后的 sha256 —— 两种口径都记录，避免换行差异误判换版。
 */
const SOURCES = [
	{
		file: "components/astro/AstroDecennials.js",
		sha256: "E655343F903BE139E4F8B7600EE47A90CEA5FF9E555F0D66FD01FB066CE01634",
		sha256Lf: "F710BD9AE41C03CC8D581EAFCFA7A12D51D5D73DC94400678C2D3F74D3FB2603",
		ranges: [
			{ from: 39, to: 61, note: "AI_MODE_L1_ALL…AI_MODE_ITEMS（AI 输出模式枚举）" },
			{ from: 70, to: 82, note: "safeIdx（私有 helper）" },
			{ from: 84, to: 97, note: "modeLabel / nodeLine" },
			{ from: 99, to: 117, note: "resolveSelectedNodes" },
			{ from: 119, to: 154, note: "appendBirthAndChart" },
			{ from: 156, to: 182, note: "safeHelperLines / decennialCurrentPeriodLine / buildDecennialAISnapshot" },
			{ from: 184, to: 292, note: "buildDecennialAISnapshotBody + DECENNIALS_DEFAULT_OPTS + 选项数组导出" },
			{ from: 298, to: 332, note: "buildDecennialsSnapshotText（无头入口：buildDecennialTimeline + 默认设置回退）" },
		],
	},
	{
		file: "utils/decennials.js",
		sha256: "1EA5777342206F2AE7A4E9C9F40C8DD41C7B26FC7DA48E8B98456166DB0F5EEF",
		sha256Lf: "7900F8CAB7307B767986EB9252B20FC3E554D5EB71DEB8DF7E1FAE3D201CE5D0",
		fullFileImport: true,
		note: "timeline 引擎整文件 import（本仓 direction/decennialsOriginalSource.ts 即该文件 LF 版 sha256 7900F8CA… 的移植件）",
	},
	{
		file: "utils/astroAiSnapshot.js",
		sha256: "FA6C91296A4740BFD65A6BF8EA7C0816900ED2CB537E6D6D1674E79067B282EA",
		sha256Lf: "3DA8FCD790AF34FAC1D102CA7C45E7F47BFFC41F746286DC9BD85A10BC9589C9",
		ranges: [{ from: 1956, to: 2146, note: "buildPredictiveBirthLines…buildMethodNoteLines（含 buildCurrentMomentLines）" }],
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

function verifySources() {
	const verified = [];
	for (const source of SOURCES) {
		const file = path.join(REF_ROOT, source.file);
		const rawText = readFileSync(file);
		const rawSha = createHash("sha256").update(rawText).digest("hex").toUpperCase();
		const lfSha = createHash("sha256")
			.update(rawText.toString("utf8").replace(/\r\n/g, "\n"), "utf8")
			.digest("hex")
			.toUpperCase();
		if (rawSha !== source.sha256) {
			throw new Error(`原版文件 raw sha256 不符（可能已换版）：${source.file}\n  期望 ${source.sha256}\n  实得 ${rawSha}`);
		}
		if (lfSha !== source.sha256Lf) {
			throw new Error(`原版文件 LF 归一 sha256 不符：${source.file}\n  期望 ${source.sha256Lf}\n  实得 ${lfSha}`);
		}
		verified.push({
			file: source.file,
			sha256: rawSha,
			sha256Lf: lfSha,
			...(source.ranges ? { ranges: source.ranges } : {}),
			...(source.fullFileImport ? { fullFileImport: true } : {}),
			...(source.note ? { note: source.note } : {}),
		});
	}
	return verified;
}

/**
 * moment shim（仅实现 utils/decennials.js 实际调用的 API）。
 * 口径对照 moment.js：
 *  - moment() = 当前时刻（本地偏移）；随后源码立刻 `.utcOffset(birthOffset)` 固定偏移；
 *  - moment.parseZone(str, formats, strict)：解析带偏移的墙钟时间，实例保留该偏移；
 *  - add(n, 'minutes') 对固定偏移实例 = 时间戳 + n*60000（不涉 DST）；
 *  - diff(other, 'minutes') = (this - other)/60000；
 *  - format 以「时间戳 + 实例偏移」的 UTC 分量渲染。
 * 归一化声明：宽松接受 1/2 位月日（moment strict 会拒后回退 loose parseZone，同值同结果）。
 */
const MOMENT_SHIM = `
const __pad2 = (n) => (n < 10 ? \`0\${n}\` : \`\${n}\`);
const __pad4 = (n) => String(n).padStart(4, "0");
const __localOffsetMinutes = () => -new Date().getTimezoneOffset();

function __parseZoneText(raw) {
	const text = \`\${raw}\`.trim();
	const m = /^(-?\\d{1,6})-(\\d{1,2})-(\\d{1,2})[ T](\\d{1,2}):(\\d{2})(?::(\\d{2}))?\\s*([+-])(\\d{2}):?(\\d{2})$/.exec(text);
	if (!m) return null;
	const year = Number(m[1]);
	const month = Number(m[2]);
	const day = Number(m[3]);
	const hour = Number(m[4]);
	const minute = Number(m[5]);
	const second = Number(m[6] || 0);
	const offset = (m[7] === "+" ? 1 : -1) * (Number(m[8]) * 60 + Number(m[9]));
	if (month < 1 || month > 12 || day < 1 || day > 31) return null;
	if (hour > 23 || minute > 59 || second > 59) return null;
	if (Math.abs(offset) > 24 * 60) return null;
	const utcMs = Date.UTC(year, month - 1, day, hour, minute, second, 0);
	const check = new Date(utcMs);
	if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
	return { ts: utcMs - offset * 60000, offset };
}

class ShimMoment {
	constructor(ts, offsetMinutes) {
		this._ts = ts;
		this._off = offsetMinutes;
	}
	isValid() { return Number.isFinite(this._ts); }
	clone() { return new ShimMoment(this._ts, this._off); }
	utcOffset(value) {
		if (value === undefined) return this._off;
		this._off = Number(value);
		return this;
	}
	add(amount, unit) {
		if (unit !== "minutes") throw new Error("moment shim: 仅实现 add(..., 'minutes')");
		this._ts += Number(amount) * 60000;
		return this;
	}
	diff(other, unit) {
		if (unit !== "minutes") throw new Error("moment shim: 仅实现 diff(..., 'minutes')");
		return (this._ts - other._ts) / 60000;
	}
	valueOf() { return this._ts; }
	format(template) {
		if (!this.isValid()) return "Invalid date";
		const d = new Date(this._ts + this._off * 60000);
		const date = \`\${__pad4(d.getUTCFullYear())}-\${__pad2(d.getUTCMonth() + 1)}-\${__pad2(d.getUTCDate())}\`;
		if (template === "YYYY-MM-DD") return date;
		if (template === "YYYY-MM-DD HH:mm") return \`\${date} \${__pad2(d.getUTCHours())}:\${__pad2(d.getUTCMinutes())}\`;
		throw new Error(\`moment shim: 未实现 format(\${template})\`);
	}
}

function moment() {
	return new ShimMoment(Date.now(), __localOffsetMinutes());
}
moment.parseZone = function parseZone(raw) {
	const parsed = __parseZoneText(raw);
	if (!parsed) return new ShimMoment(NaN, 0);
	return new ShimMoment(parsed.ts, parsed.offset);
};
export default moment;
export { moment };
`;

function buildEntry() {
	const decennials = readOriginal("components/astro/AstroDecennials.js");
	const astroAiSnapshot = readOriginal("utils/astroAiSnapshot.js");
	const ranges = SOURCES.find((item) => item.file === "components/astro/AstroDecennials.js").ranges;
	const chunks = [];
	chunks.push(`import * as AstroConst from ${JSON.stringify(path.join(REF_ROOT, "constants", "AstroConst"))};`);
	chunks.push(`import * as AstroText from ${JSON.stringify(path.join(REF_ROOT, "constants", "AstroText"))};`);
	chunks.push(`import {
	DECENNIAL_START_MODE_SECT_LIGHT,
	DECENNIAL_ORDER_ZODIACAL,
	DECENNIAL_ORDER_CHALDEAN,
	DECENNIAL_DAY_METHOD_VALENS,
	DECENNIAL_DAY_METHOD_HEPHAISTIO,
	DECENNIAL_CALENDAR_TRADITIONAL,
	DECENNIAL_CALENDAR_ACTUAL,
	DECENNIAL_TRADITIONAL_PLANETS,
	buildDecennialTimeline,
	getDecennialCalendarLabel,
	getDecennialDayMethodLabel,
	getDecennialDisplayText,
	getDecennialNominalHint,
	getDecennialOrderLabel,
	getDecennialPlanetLongName,
	getDecennialStartLabel,
} from ${JSON.stringify(path.join(REF_ROOT, "utils", "decennials"))};`);
	chunks.push("");
	chunks.push("// ── 原版 utils/astroAiSnapshot.js:1956-2146（逐字节：buildCurrentMomentLines/buildMethodNoteLines 共享层） ──");
	chunks.push(sliceRange(astroAiSnapshot, 1956, 2146));
	chunks.push("");
	chunks.push("// ── 原版 components/astro/AstroDecennials.js 纯函数区间（逐字节；AI 快照链） ──");
	for (const range of ranges) {
		chunks.push(`// :${range.from}-${range.to} ${range.note}`);
		chunks.push(sliceRange(decennials, range.from, range.to));
	}
	chunks.push("");
	chunks.push(`
const __AI_MODE_DEFAULT = AI_MODE_L1_ALL;
export function runDecennialsOracle(cases) {
	const out = {};
	for (const [key, fixture] of Object.entries(cases)) {
		const opts = fixture.opts || {};
		let text = "";
		let error = "";
		try {
			text = buildDecennialsSnapshotText(fixture.chartObj, opts) || "";
		} catch (e) {
			error = \`\${e && e.message ? e.message : e}\`;
		}
		const settings = {
			startMode: opts.startMode || DECENNIAL_START_MODE_SECT_LIGHT,
			orderType: opts.orderType || DECENNIAL_ORDER_ZODIACAL,
			dayMethod: opts.dayMethod || DECENNIAL_DAY_METHOD_VALENS,
			calendarType: opts.calendarType || DECENNIAL_CALENDAR_TRADITIONAL,
		};
		let probe = null;
		try {
			const timeline = buildDecennialTimeline(fixture.chartObj || {}, settings);
			const list = Array.isArray(timeline.list) ? timeline.list : [];
			probe = {
				resolvedStartPlanet: timeline.resolvedStartPlanet || "",
				l1Count: list.length,
				first: list.length ? { startText: list[0].startText || "", endText: list[0].endText || "", planet: list[0].planet || "" } : null,
				last: list.length ? { startText: list[list.length - 1].startText || "", endText: list[list.length - 1].endText || "", planet: list[list.length - 1].planet || "" } : null,
				aiModeDefault: __AI_MODE_DEFAULT,
			};
		} catch (e) {
			probe = { error: \`\${e && e.message ? e.message : e}\` };
		}
		out[key] = { text, probe, error };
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
			if (args.length === 0) { super(fixed); return; }
			super(...args);
		}
		static now() { return fixed; }
	}
	return FrozenDate;
}

/** 只 stub 与 builder 文本无关的 UI/样式/裸包依赖；moment 由本脚本注入 shim。 */
const STUB_PLUGIN = {
	name: "decennials-oracle-stubs",
	setup(buildApi) {
		buildApi.onResolve({ filter: /^moment(\/|$)/ }, () => ({ path: "moment", namespace: "oracle-moment" }));
		buildApi.onLoad({ filter: /.*/, namespace: "oracle-moment" }, () => ({ contents: MOMENT_SHIM, loader: "js" }));
		buildApi.onResolve({ filter: /(\.less|\.css|\.png|\.svg|\.jpg)$/ }, (args) => ({
			path: args.path,
			namespace: "oracle-stub",
		}));
		buildApi.onResolve({ filter: /^react\/jsx-runtime$/ }, () => ({ path: "jsx-runtime", namespace: "oracle-jsx" }));
		buildApi.onLoad({ filter: /.*/, namespace: "oracle-jsx" }, () => ({
			contents: "const el = () => ({}); export const jsx = el; export const jsxs = el; export const Fragment = {}; export default { jsx: el, jsxs: el, Fragment: {} };",
			loader: "js",
		}));
		buildApi.onResolve({ filter: /.*/ }, (args) => {
			const spec = args.path;
			const isRelative = spec.startsWith(".") || spec.startsWith("/") || /^[A-Za-z]:[\\/]/.test(spec);
			if (isRelative) return undefined;
			return { path: spec, namespace: "oracle-stub" };
		});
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
		loader: { ".js": "jsx", ".jsx": "jsx" },
		jsx: "automatic",
	});
	return import(pathToFileURL(outfile).href);
}

async function main() {
	const verified = verifySources();
	const fixtures = JSON.parse(readFileSync(FIXTURES, "utf8"));
	const dir = mkdtempSync(path.join(tmpdir(), "horosa-decennials-oracle-"));
	const entryPath = path.join(dir, "decennials-entry.mjs");
	writeFileSync(entryPath, buildEntry(), "utf8");
	const module = await bundleEntry(entryPath, path.join(dir, "decennials-bundle.mjs"));
	const restoreDate = globalThis.Date;
	globalThis.Date = frozenDateFactory(fixtures.frozenNow);
	let results;
	try {
		results = module.runDecennialsOracle(fixtures.cases);
	} finally {
		globalThis.Date = restoreDate;
	}

	mkdirSync(path.dirname(OUT), { recursive: true });
	const cases = {};
	for (const [key, fixture] of Object.entries(fixtures.cases)) {
		const result = results[key];
		if (!result) throw new Error(`oracle 未产出 case：${key}`);
		cases[key] = {
			fixture,
			expected: result.text,
			expectedSha256: sha256Upper(result.text),
			probe: result.probe,
			...(result.error ? { builderError: result.error } : {}),
		};
	}
	const payload = {
		meta: {
			generatedBy: "scripts/ai-oracle/gen-decennials-oracle.mjs",
			generatedAt: new Date().toISOString(),
			frozenNow: fixtures.frozenNow,
			referenceRoot: "astrostudyui/src (Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c)",
			sources: verified,
			normalizations: [
				"moment 未随参考端 node_modules 分发 → oracle 注入最小 shim（moment()/parseZone/get-set utcOffset/add(...,'minutes')/diff(...,'minutes')/valueOf/format('YYYY-MM-DD'|'YYYY-MM-DD HH:mm')/isValid/clone），逐条对照 moment.js 语义；固定偏移实例的 minutes 加减不涉 DST",
				"行区间通道：AstroDecennials.js 的 AI 快照纯函数区间与 astroAiSnapshot.js:1956-2146 按 1-based 行区间逐字节抽取；跨文件依赖由 esbuild 解析到原版 constants/utils 源",
				"utils/decennials.js 整文件 import（timeline 引擎原版执行；本仓移植件仅在测试侧对拍）",
				"仅 react/jsx-runtime、antd 等裸包与 .less/.css/图片被 stub（builder 文本不依赖）",
				"oracle 侧把 Date 冻结为 fixtures.frozenNow；本仓测试用 vi.setSystemTime 同刻",
				"sha256 同时登记 raw 字节与 LF 归一两种口径（参考端工作副本为 CRLF）",
			],
			keys: Object.keys(cases),
		},
		cases,
	};
	writeFileSync(OUT, JSON.stringify(payload, null, 2) + "\n", "utf8");
	console.log(`oracle 写入 ${path.relative(REPO, OUT)}：${Object.keys(cases).join(", ")}`);
	for (const [key, value] of Object.entries(cases)) {
		console.log(`  ${key}: ${(value.expected || "").length} chars, sha256=${value.expectedSha256.slice(0, 16)}…, l1=${value.probe && value.probe.l1Count}`);
	}
}

main().catch((error) => {
	console.error(error);
	process.exit(1);
});
