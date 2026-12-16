#!/usr/bin/env node
/**
 * 按「技法 / 改动」选择测试 —— 迭代期的模块化测试入口。
 *
 * 为什么需要：全量 `vitest run` 涉及上千个文件，每次改一行都跑一遍，反馈慢、也浪费机器；
 * 但只按文件名猜又会漏（很多测试是通过 import 间接覆盖某技法的）。这里用 vitest 自带的
 * `related` —— 它按静态 import 图反查受影响的测试，比只猜文件名更全面；仍有下述边界。
 *
 * 用法：
 *   node scripts/test-technique.mjs --changed        # 按当前 git 改动自动选（默认模式）
 *   node scripts/test-technique.mjs ziwei            # 只跑紫微相关
 *   node scripts/test-technique.mjs astro direction  # 可给多个技法
 *   node scripts/test-technique.mjs --tech ziwei     # 显式形式（npm 下更稳）
 *   node scripts/test-technique.mjs --list           # 列出技法表与文件数
 *   node scripts/test-technique.mjs --full           # 全量（准确度验收用，等价 pnpm test）
 *   node scripts/test-technique.mjs --full --workers 12 # 显式设置并发；缺省继承项目配置
 *   node scripts/test-technique.mjs ziwei --plan     # 只列选中的文件，不跑
 *   node scripts/test-technique.mjs ziwei --related  # 再用 import 图补漏（更全更慢）
 *   node scripts/test-technique.mjs ziwei --watch    # 监听已选技法，修改后复用 Vitest 进程
 *   node scripts/test-technique.mjs --tech ai --focus chat --plan  # 按路径关键词缩小范围
 *   node scripts/test-technique.mjs --changed --base HEAD~1 --plan # 包含基线后的提交与工作区改动
 *
 * 根 package.json 别名：`pnpm test:tech -- --tech ziwei` / `pnpm test:changed` / `pnpm test:full`
 * ⚠️ 准确度边界（务必知道）：
 *   · `related` 只覆盖「import 了被改文件」的测试。**不**覆盖按文本扫描源码的测试
 *     （如逐字账本 sha256、UI 棘轮、technique-invariants），也不覆盖后端 Rust 测试。
 *   · 删除、改名或修改资源/测试配置时，改动模式回退全量，避免漏掉旧引用和文件读取。
 *   · 因此迭代期用本脚本，**提交/合并前仍须跑全量**：
 *       node scripts/test-technique.mjs --full
 *       node scripts/audit/ui-unification.mjs --check && node scripts/audit/check-technique-invariants.mjs
 *       powershell -File scripts/build-rust-service.ps1 -Test
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { readSuiteMigrations, testAliases } from "./test-maintenance/migrations.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..");
const suiteMigrations = readSuiteMigrations(repo);
const web = join(repo, "web");
const SRC = join(web, "src");

/**
 * 技法表：`match` 是路径关键词（对 web/src 下的相对路径做小写包含判断），
 * 用来挑出该技法的源文件；`tests` 是测试文件名关键词（同样小写包含）。
 * 不写死文件清单 —— 目录结构一变就自动跟上，避免表腐烂。
 */
const TECHNIQUES = {
  ziwei: { label: "紫微斗数", match: ["/ziwei/", "ziweistudio", "ziweischool", "ziweioptions", "ziweipresets", "ziweicalculation"], tests: ["ziwei"] },
  astro: { label: "占星", match: ["/astro", "astroresultstudio", "astrosettings", "astroinfodeck", "astrowheel", "astrodirectboard"], tests: ["astro", "aizhanxing"] },
  direction: { label: "星运（推运）", match: ["/direction/", "astroswiss", "astropredictive", "primarydirection", "pdoriginal", "astrodirectboard"], tests: ["direction", "astro-direction", "star-workbench"] },
  qimen: { label: "奇门遁甲", match: ["/qimen/", "qimen"], tests: ["qimen"] },
  taiyi: { label: "太乙", match: ["/taiyi", "taiyi"], tests: ["taiyi"] },
  bazi: { label: "八字", match: ["/bazi/", "bazi"], tests: ["bazi"] },
  india: { label: "印占", match: ["/india", "vedic"], tests: ["india", "vedic"] },
  liureng: { label: "六壬", match: ["/liuren", "/liureng", "liuren", "liureng"], tests: ["liuren", "liureng"] },
  liuyao: { label: "六爻", match: ["/liuyao", "liuyao", "guazhan"], tests: ["liuyao", "guazhan"] },
  qizheng: { label: "七政四余", match: ["/qizheng", "guolao"], tests: ["qizheng", "guolao"] },
  tarot: { label: "塔罗", match: ["/tarot", "tarot"], tests: ["tarot"] },
  fengshui: { label: "风水", match: ["/fengshui", "fengshui"], tests: ["fengshui", "luopan"] },
  shusuan: { label: "数算", match: ["/shusuan", "shusuan"], tests: ["shusuan"] },
  zeri: { label: "择日", match: ["/zeri", "zeri"], tests: ["zeri"] },
  cnyibu: { label: "其他卜术", match: ["/cnyibu", "lingqijing", "xiaoliuren", "jinkou"], tests: ["cnyibu", "lingqi", "xiaoliuren"] },
  auxchart: { label: "辅盘", match: ["/auxchart", "germany"], tests: ["auxchart", "germany"] },
  relative: { label: "合盘", match: ["/relativechart", "synastry", "composite"], tests: ["relative", "synastry", "composite"] },
  xuanshi: { label: "玄学史", match: ["/xuanshi/", "xuanshi"], tests: ["xuanshi"] },
  ai: { label: "AI 解读", match: ["/ai/", "aisnapshot", "aittechnique", "aimodel", "techniquesnapshot"], tests: ["ai-", "snapshot", "ai-export"] },
  shell: { label: "外壳/导航/档案", match: ["/design/", "/routes/", "/pages/", "/archive/", "app.tsx", "resultpanel"], tests: ["design-", "route", "archive", "menu", "home-", "subtabs"] },
  contract: { label: "契约/后端桥", match: ["/platform/", "/api.ts", "contract"], tests: ["contract", "payload", "bridge", "tauri"] },
};

const args = process.argv.slice(2);
const flags = new Set();
const names = [];
const values = {};
for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === "--") continue;
  if (["--tech", "--focus", "--base", "--workers"].includes(arg)) {
    const value = args[++i];
    if (!value || value.startsWith("--") || values[arg] !== undefined) {
      console.error(`${arg} 需要一个非空参数，且只能指定一次。`);
      process.exit(2);
    }
    values[arg] = value;
  } else if (["--list", "--full", "--changed", "--plan", "--related", "--watch"].includes(arg)) {
    flags.add(arg);
  } else if (arg.startsWith("-")) {
    console.error(`未知选项：${arg}`);
    process.exit(2);
  } else names.push(arg);
}
names.push(...(values["--tech"] || "").split(",").map((s) => s.trim()).filter(Boolean));
const focus = values["--focus"]?.trim().toLowerCase();
const base = values["--base"];
const watch = flags.has("--watch");
const workers = values["--workers"] === undefined ? undefined : Number(values["--workers"]);
if (workers !== undefined && (!/^\d+$/.test(values["--workers"]) || !Number.isSafeInteger(workers) || workers < 1 || workers > 64)) {
  console.error("--workers 必须是 1 到 64 的整数。");
  process.exit(2);
}
if (watch && (!names.length || flags.has("--related"))) {
  console.error("--watch 只支持按技法直接运行，可搭配 --focus。");
  process.exit(2);
}
const workerArgs = workers === undefined ? [] : [`--maxWorkers=${workers}`];
if ((values["--tech"] !== undefined && !values["--tech"].split(",").some((name) => name.trim())) ||
    (names.length && (flags.has("--changed") || flags.has("--full") || flags.has("--list"))) ||
    (flags.has("--full") && (flags.has("--changed") || flags.has("--list"))) ||
    (values["--focus"] !== undefined && (!focus || !names.length || flags.has("--full") || flags.has("--list") || flags.has("--changed"))) ||
    (base && (names.length || flags.has("--full") || flags.has("--list")))) {
  console.error("请选择一种模式；--focus 只适用于技法模式，--base 只适用于改动模式。");
  process.exit(2);
}

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".mimosa" || entry.name === ".vite") continue;
    const full = join(dir, entry.name);
    // Preserve traversal of existing linked directories while avoiding a stat
    // for every ordinary file in this large tree.
    const kind = entry.isSymbolicLink() ? statSync(full) : entry;
    if (kind.isDirectory()) walk(full, out);
    else if (kind.isFile() && /\.(ts|tsx|js|jsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

// A leading slash lets directory patterns also match at the source root.
const relSrc = (file) => "/" + relative(SRC, file).split(sep).join("/").toLowerCase();
let sourceFiles;
let testFiles;

function sourcesFor(keys) {
  const patterns = keys.flatMap((k) => TECHNIQUES[k].match);
  sourceFiles ??= walk(SRC);
  return sourceFiles.filter((f) => {
    const p = relSrc(f);
    return patterns.some((m) => p.includes(m.toLowerCase())) && (!focus || p.includes(focus));
  });
}

function testFilesFor(keys) {
  const patterns = keys.flatMap((k) => TECHNIQUES[k].tests);
  const dirs = [join(web, "tests"), join(web, "src")].filter(existsSync);
  testFiles ??= dirs.flatMap(dir => walk(dir)).filter((file) => /\.test\.(ts|tsx)$/.test(file) &&
    (process.env.XUANYU_RUN_LISTENING_TESTS === "1" || !/(?:\.browser|-browser)\.test\.ts$/.test(file)));
  return testFiles.filter((f) => {
    const aliases = testAliases(relative(repo, f).split(sep).join("/"), suiteMigrations).map(p => p.toLowerCase());
    return aliases.some(p => patterns.some((m) => p.includes(m.toLowerCase()))) && (!focus || aliases.some(p => p.includes(focus)));
  });
}

let missingChangedSources = [];
let changedNonCodeInputs = [];
function collectGitPaths(args) {
  return new Promise((resolveRun, rejectRun) => {
    const command = `git ${args.join(" ")}`;
    const git = spawn("git", args, { cwd: repo, stdio: ["ignore", "pipe", "pipe"] });
    const paths = [];
    let partialPath = "";
    let stderr = "";
    git.stdout.setEncoding("utf8").on("data", (chunk) => {
      const completePaths = (partialPath + chunk).split("\0");
      partialPath = completePaths.pop();
      paths.push(...completePaths);
    });
    git.stderr.setEncoding("utf8").on("data", (chunk) => { stderr += chunk; });
    git.once("error", (error) => rejectRun(new Error(`${command} 失败`, { cause: error })));
    git.once("close", (code, signal) => {
      if (code === 0) resolveRun(paths);
      else rejectRun(new Error(`${command} 失败：${stderr.trim() || signal || `退出码 ${code}`}`));
    });
  });
}

async function changedFiles() {
  // Treat renames as a deletion plus an addition: the removed import path
  // cannot be recovered reliably from Vitest's current module graph.
  const target = base || "HEAD";
  const verified = spawnSync("git", ["rev-parse", "--verify", "--end-of-options", `${target}^{commit}`], { cwd: repo, encoding: "utf8" });
  if (verified.status !== 0) {
    console.error(`无法解析比较基线：${target}`);
    process.exit(2);
  }
  // Git can prune other subtrees before enumerating unrelated untracked files.
  const scope = [
    "web/src", "web/tests", "web/scripts", "web/public", "web/index.html", "web/package.json",
    "web/vite.config.ts", ":(glob)web/vitest.*.ts", "web/tsconfig.json", ":(glob)web/tsconfig.*.json",
    "shared", "package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", ".npmrc",
  ];
  const [tracked, untracked] = await Promise.all([
    collectGitPaths(["diff", "--no-renames", "--name-only", "-z", verified.stdout.trim(), "--", ...scope]),
    collectGitPaths(["ls-files", "--others", "--exclude-standard", "-z", "--", ...scope]),
  ]);
  const paths = new Set([...tracked, ...untracked]);
  const all = [...paths].map((p) => join(repo, p));
  const testRoot = join(web, "tests");
  const isInput = (p) => p.startsWith(SRC + sep) || p.startsWith(testRoot + sep);
  const isCode = (p) => /\.(ts|tsx|js|jsx)$/.test(p);
  const setups = new Set([join(testRoot, "setup.ts"), join(testRoot, "setup.fetch.ts")]);
  missingChangedSources = all.filter((p) => isInput(p) && isCode(p) && !existsSync(p));
  changedNonCodeInputs = all.filter((p) => !isInput(p) || !isCode(p) || setups.has(p));
  return all.filter((p) => isInput(p) && isCode(p) && existsSync(p) && !p.includes(`${sep}node_modules${sep}`));
}

function runFull() {
  if (flags.has("--plan")) {
    console.log(`▸ 全量运行：vitest run${workerArgs.length ? " " + workerArgs.join(" ") : "（继承项目并发配置）"}`);
    return;
  }
  const res = spawnSync(process.execPath, [join(web, "node_modules", "vitest", "vitest.mjs"), "run", ...workerArgs], { cwd: web, stdio: "inherit" });
  process.exit(res.status ?? 1);
}

function runVitest(files, { related = false } = {}) {
  const unique = [...new Set(files)];
  if (!unique.length) {
    console.log("没有匹配到文件；如需全量请加 --full。");
    process.exit(0);
  }
  const rel = unique.map((f) => relative(web, f).split(sep).join("/"));
  // Windows limits a process command line to 32,767 UTF-16 units. Falling back
  // to the full suite preserves coverage instead of failing on large changes.
  if (process.platform === "win32" && rel.reduce((length, path) => length + path.length + 3, 0) > 27000) {
    if (watch) {
      console.error("监听的文件参数过长，请用 --focus 缩小范围。");
      process.exit(2);
    }
    console.log("文件参数过长，改为全量运行以保留覆盖。");
    runFull();
    return;
  }
  // `related` 要先建模块图，单文件成本远高于直接跑（实测 11 文件 73s vs 4 文件 13s），
  // 所以只在需要按 import 图补漏时才用它。
  const prefix = related ? ["related"] : watch ? ["watch", "--reporter=default"] : ["run"];
  const argv = [...prefix, ...rel, ...(related ? ["--run"] : []), ...workerArgs];
  console.log(`▸ ${related ? "related（import 图）" : watch ? "监听重跑" : "直接运行"}：${rel.length} 个文件`);
  if (flags.has("--plan")) {
    for (const f of rel) console.log(`   ${f}`);
    return;
  }
  const res = spawnSync(process.execPath, [join(web, "node_modules", "vitest", "vitest.mjs"), ...argv], {
    cwd: web,
    stdio: "inherit",
  });
  process.exit(res.status ?? 1);
}

if (flags.has("--list")) {
  for (const [key, def] of Object.entries(TECHNIQUES)) {
    console.log(`${key.padEnd(12)} ${def.label.padEnd(10)} 源文件 ${String(sourcesFor([key]).length).padStart(4)} · 同名测试 ${String(testFilesFor([key]).length).padStart(3)}`);
  }
  process.exit(0);
}

if (flags.has("--full")) {
  runFull();
  process.exit(0);
}

if (names.length) {
  const unknown = names.filter((n) => !TECHNIQUES[n]);
  if (unknown.length) {
    console.error(`未知技法：${unknown.join(", ")}\n可用：${Object.keys(TECHNIQUES).join(", ")}`);
    process.exit(2);
  }
  // 技法模式默认**只跑同名测试**：秒级反馈，适合改一行的迭代。
  // `--related` 再按 import 图把「间接覆盖该技法」的测试补上（更全，但慢得多——
  // 本仓 App/ResultPanel 几乎 import 了所有面板，任何面板改动都会传递影响大批测试）。
  const seeds = testFilesFor(names);
  const sources = flags.has("--related") ? sourcesFor(names) : [];
  if (focus && !seeds.length && !sources.length) {
    console.error(`没有匹配“${focus}”的文件，请调整 --focus。`);
    process.exit(2);
  }
  console.log(`技法 ${names.join("+")}${focus ? `，路径筛选 ${focus}（可能遗漏相关测试）` : ""}：同名测试 ${seeds.length} 个${flags.has("--related") ? " + import 图补漏" : "（如需补漏加 --related）"}`);
  runVitest([...seeds, ...sources], { related: flags.has("--related") });
  process.exit(0); // --plan returns from runVitest; do not also run changed mode.
}

// 默认：按当前 git 改动选
if (base) console.log(`▸ 改动基线：${base}；同时包含工作区和未跟踪文件`);
const changed = await changedFiles();
if (missingChangedSources.length) {
  console.log(`${missingChangedSources.length} 个已删除的源文件或测试文件无法通过 import 图反查，改为全量运行。`);
  runFull();
  process.exit(0);
}
if (changedNonCodeInputs.length) {
  console.log(`${changedNonCodeInputs.length} 个资源、测试资料或配置有改动（含共享入口），改为全量运行。`);
  runFull();
  process.exit(0);
}
if (!changed.length) {
  console.log("工作区没有 web/src、web/tests 下的改动；如需全量请加 --full。");
  process.exit(0);
}
// 测试文件本身可以直接运行，源码或测试辅助模块需要反查依赖。
runVitest(changed, { related: flags.has("--related") || changed.some((file) => !/\.test\.(ts|tsx)$/.test(file)) });
