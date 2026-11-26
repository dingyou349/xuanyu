import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, open, readFile, realpath, stat, unlink } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import {
  atomicOutput, batchColumns, batchKind, batchOverrides, batchSections, castBatchCase, loadBatchCases,
  object, objectArgument, optionInteger, prepareBatchCast, resolveBatchClock, usageError,
  type BatchCase, type BatchCast, type BatchInput, type BatchRow, type HeadlessCommandIO, type JsonObject,
} from "./batch.js";
import { allowedKeys, canonical, compileClaim, fingerprint, sha256, type VerifyCase, type VerifyText } from "./verifyKernel.js";

const FORMAT = "horosa-verify-certificate/1";
const HELP = [
  "verify <命题.json> [-o <输出目录>] [--reuse] [--json]",
  "verify --check <凭据.json> [--cases <命例文件>] [--strict] [--json]",
  "--concurrency 控制并行命例数，--timeout 以秒指定起盘超时，--no-probe 跳过验证起盘。",
  "verify --explain 查看命题格式。",
].join("\n");
const EXPLAIN = [
  "命题文件包含 cases、clock、define 和 statements。clock.now 固定计算时刻，clock.tz 默认 Asia/Shanghai。",
  '命例来源为 { "file": "cases.csv" } 或 { "celebrities": { "rodden": ["AA", "A"], "withTime": true } }。',
  '正文判据可用 { "technique": "bazi", "section": "起盘信息", "contains": "乾造" } 或使用 regex 或 number。',
  "资料判据支持 field、category 和 event。const、ref、not、all、any 用于组合判据。",
  "implication 使用 if 和 then。association 使用 feature 和 label 做 Fisher 精确检验。rate 使用 feature 和 p0 做二项精确检验。",
  "alpha、p0、minLift 使用十进制或分数字符串。correction 支持 none、bonferroni 和 holm。",
  "options 覆盖技法设置，sections 可按技法选择正文段落。校验按命题指定的设置起盘。",
].join("\n");

type VerifyOptions = {
  claim?: string;
  out?: string;
  check?: string;
  cases?: string;
  json?: boolean;
  strict?: boolean;
  reuse?: boolean;
  help?: boolean;
  explain?: boolean;
  probe: boolean;
  concurrency: number;
  timeoutMs?: number;
};

function commandOptions(argv: string[]): VerifyOptions {
  const options: VerifyOptions = { probe: true, concurrency: 1 };
  const tokens = argv.flatMap(arg => {
    const pair = /^(--[a-z-]+)=(.*)$/s.exec(arg);
    return pair ? [pair[1]!, pair[2]!] : [arg];
  });
  for (let i = 0; i < tokens.length; i++) {
    const arg = tokens[i]!;
    const take = () => {
      const value = tokens[++i];
      if (!value || value.startsWith("--")) usageError(arg + " 后需要一个值。");
      return value;
    };
    switch (arg) {
      case "-h": case "--help": options.help = true; break;
      case "--explain": options.explain = true; break;
      case "-o": case "--out": options.out = take(); break;
      case "--check": options.check = take(); break;
      case "--cases": options.cases = take(); break;
      case "--json": options.json = true; break;
      case "--strict": options.strict = true; break;
      case "--reuse": options.reuse = true; break;
      case "--no-probe": options.probe = false; break;
      case "-j": case "--concurrency": options.concurrency = optionInteger(take(), 1, 16, arg); break;
      case "--timeout": options.timeoutMs = optionInteger(take(), 5, 1800, arg) * 1000; break;
      default:
        if (arg.startsWith("-") || options.claim) usageError("未知校验参数 " + arg);
        options.claim = arg;
    }
  }
  if (options.help || options.explain) return options;
  if (Boolean(options.claim) === Boolean(options.check)) usageError("指定一份命题文件或 --check <凭据>。");
  if (!options.check && (options.cases || options.strict)) usageError("--cases 和 --strict 需要 --check。");
  return options;
}

type Claim = {
  cases: {
    file?: string;
    celebrities?: BatchInput["celebrities"];
    format?: BatchInput["format"];
    map?: BatchInput["columns"];
    kind?: "timepoint";
    offset?: number;
    limit?: number;
  };
  clock: { now: string; tz: string };
  techniques: string[];
  options: NonNullable<BatchCast["options"]>;
  sections?: BatchCast["sections"];
  define: unknown;
  statements: unknown;
  correction: unknown;
};

function loadClaim(raw: JsonObject) {
  allowedKeys(raw, ["title", "description", "cases", "clock", "techniques", "options", "sections", "define", "statements", "correction"], "命题");
  const source = raw.cases;
  if (!object(source) || (source.file === undefined) === (source.celebrities === undefined)) usageError("cases 需指定 file 或 celebrities。");
  allowedKeys(source, ["file", "celebrities", "offset", "limit", "format", "map", "kind"], "cases");
  const kind = batchKind(source.kind);
  const cases: Claim["cases"] = {};
  if (source.file !== undefined) {
    if (typeof source.file !== "string" || !source.file) usageError("cases.file 应为文件路径。");
    cases.file = source.file;
    if (source.format !== undefined) {
      if (source.format !== "csv" && source.format !== "tsv" && source.format !== "json" && source.format !== "jsonl") usageError("cases.format 支持 csv、tsv、jsonl、json。");
      cases.format = source.format;
    }
    if (source.map !== undefined) cases.map = batchColumns(source.map);
    if (kind === "timepoint") cases.kind = kind;
  } else {
    if (kind === "timepoint") usageError("名人库需使用 natal。");
    const sample = source.celebrities === true ? {} : source.celebrities;
    if (!object(sample)) usageError("cases.celebrities 应为 true 或筛选对象。");
    allowedKeys(sample, ["rodden", "withTime"], "cases.celebrities");
    cases.celebrities = {};
    if (sample.rodden !== undefined) {
      if (!Array.isArray(sample.rodden) || !sample.rodden.length || !sample.rodden.every(item => typeof item === "string")) usageError("cases.celebrities.rodden 应为非空评级数组。");
      cases.celebrities.rodden = sample.rodden.map(item => item.trim().toUpperCase());
    }
    if (sample.withTime !== undefined) {
      if (typeof sample.withTime !== "boolean") usageError("cases.celebrities.withTime 应为布尔值。");
      cases.celebrities.withTime = sample.withTime;
    }
  }
  for (const key of ["offset", "limit"] as const) {
    const number = source[key];
    if (number === undefined) continue;
    if (typeof number !== "number") usageError(`cases.${key} 应为整数。`);
    cases[key] = optionInteger(number, key === "limit" ? 1 : 0, Number.MAX_SAFE_INTEGER, "cases." + key);
  }
  if (!object(raw.clock) || typeof raw.clock.now !== "string" || !raw.clock.now.trim()) usageError("命题必须指定 clock.now。");
  allowedKeys(raw.clock, ["now", "tz"], "clock");
  const fixed = resolveBatchClock(raw.clock.now, raw.clock.tz === undefined ? undefined : String(raw.clock.tz).trim());
  const clock = { now: fixed.now!, tz: fixed.timezone! };
  const define = raw.define === undefined ? {} : raw.define;
  const correction = raw.correction === undefined ? "bonferroni" : raw.correction;
  const compiled = compileClaim(define, raw.statements, correction);
  const extra = raw.techniques === undefined ? [] : raw.techniques;
  if (!Array.isArray(extra) || extra.some(key => typeof key !== "string" || !key)) usageError("techniques 应为技法键数组。");
  const techniques: string[] = [...new Set([...compiled.techniques, ...extra])].sort();
  if (!techniques.length || techniques.includes("all")) usageError("命题至少需要一个具体的技法。");
  const options = batchOverrides(raw.options === undefined ? {} : raw.options);
  const sections = raw.sections === undefined ? undefined : batchSections(raw.sections);
  if (sections && !Object.keys(sections).length) usageError("sections 应包含要取段的技法。");
  if ([...Object.keys(options), ...Object.keys(sections ?? {})].some(key => !techniques.includes(key))) usageError("options 或 sections 引用了未选定的技法。");
  const claim: Claim = { cases, clock, techniques, options, ...(sections ? { sections } : {}), define, statements: raw.statements, correction };
  return { claim, compiled, title: raw.title === undefined ? "" : String(raw.title) };
}

type Loaded = ReturnType<typeof loadClaim>;
type RunCase = BatchCase & VerifyCase & {
  state?: "input" | "computed";
  marks?: Record<string, string>;
  truncated?: string[];
};

function judgeRow(compiled: Loaded["compiled"], item: RunCase, row: BatchRow, techniques: string[]) {
  if (row.error) { item.state = "input"; return; }
  item.state = "computed";
  const marks: Record<string, string> = Object.create(null) as Record<string, string>;
  const texts = new Map<string, VerifyText>();
  const truncated = [];
  for (const technique of techniques) {
    const result = row.results[technique];
    if (!result?.ok || !object(result.data) || typeof result.data.content !== "string") {
      marks[technique] = "ERR:" + (result?.code || "E_MISSING");
      continue;
    }
    const data = result.data;
    const content = data.content as string;
    const cut = data.truncated === true;
    if (cut) truncated.push(technique);
    marks[technique] = sha256(content);
    texts.set(technique, { content, sections: result.sections ?? [], truncated: cut });
  }
  item.marks = marks;
  item.truncated = truncated;
  compiled.judge(item, texts);
}

async function hashFile(path: string, signal?: AbortSignal) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) {
    signal?.throwIfAborted();
    hash.update(chunk);
  }
  return hash.digest("hex");
}

function runStats(cases: RunCase[], techniques: string[], reused: boolean) {
  const cells = Object.fromEntries(techniques.map(name => [name, { ok: 0, failed: 0, truncated: 0 }]));
  let inputErrors = 0, missing = 0;
  for (const item of cases) {
    if (item.state === "input") { inputErrors++; continue; }
    if (item.state === undefined) { missing++; continue; }
    for (const [name, cell] of Object.entries(cells)) {
      if (item.marks?.[name]?.startsWith("ERR:") || !item.marks?.[name]) cell.failed++;
      else {
        cell.ok++;
        if (item.truncated?.includes(name)) cell.truncated++;
      }
    }
  }
  return { reused, inputErrors, missing, cells };
}

const cellMark = (item: RunCase, name: string) => item.marks?.[name] ?? "ERR:E_MISSING";
const resultMarks = (cases: RunCase[], techniques: string[]) => ({
  results: fingerprint(cases.map(item => [item.key, techniques.map(name => cellMark(item, name))])),
  resultsByTechnique: Object.fromEntries(techniques.map(name => [name, fingerprint(cases.map(item => [item.key, cellMark(item, name)]))])),
});

const line = (value: unknown) => JSON.stringify(value) + "\n";
const writeDocument = (path: string, content: string) => atomicOutput(path, handle => handle.writeFile(content, "utf8"));

async function readableFile(path: string) {
  try { return (await stat(path)).isFile(); }
  catch { return false; }
}

async function loadDocument(path: string, label: string): Promise<JsonObject> {
  let content: string;
  try { content = await readFile(path, "utf8"); }
  catch { usageError(label + "无法读取 " + path); }
  return objectArgument(content.replace(/^\uFEFF/, ""), label);
}

function cachedRow(value: unknown, item: RunCase, techniques: string[]): value is BatchRow {
  if (!object(value) || typeof value.ok !== "boolean" || !object(value.results)) return false;
  if (value.error !== undefined) return Boolean(item.error) && object(value.error) && typeof value.error.code === "string";
  if (item.error) return false;
  const results = value.results;
  return techniques.every(name => {
    const cell = results[name];
    if (!object(cell) || typeof cell.ok !== "boolean") return false;
    if (!cell.ok) return typeof cell.code === "string";
    return object(cell.data) && typeof cell.data.content === "string" && Array.isArray(cell.sections) && cell.sections.every(
      part => object(part) && typeof part.title === "string" && typeof part.text === "string");
  });
}

async function reuseRows(out: string, stamp: JsonObject, loaded: Loaded, cases: RunCase[], io: HeadlessCommandIO) {
  const resultsPath = join(out, "results.jsonl");
  try {
    const previous = JSON.parse(await readFile(join(out, "results.stamp.json"), "utf8"));
    if (canonical(previous) !== canonical(stamp) || !(await readableFile(resultsPath))) return false;
  } catch { return false; }
  const byKey = new Map(cases.map(item => [item.key, item]));
  const remaining = new Set(byKey.keys());
  const input = createReadStream(resultsPath);
  const records = createInterface({ input, crlfDelay: Infinity });
  try {
    for await (const record of records) {
      io.signal?.throwIfAborted();
      if (!record.trim()) continue;
      let row: unknown;
      try { row = JSON.parse(record); }
      catch { return false; }
      if (!object(row) || typeof row.key !== "string" || !remaining.delete(row.key)) return false;
      const item = byKey.get(row.key)!;
      if (!cachedRow(row, item, loaded.claim.techniques)) return false;
      judgeRow(loaded.compiled, item, row, loaded.claim.techniques);
    }
    return remaining.size === 0;
  } finally { records.close(); input.destroy(); }
}

async function collectResults(cases: RunCase[], loaded: Loaded, run: BatchCast, options: VerifyOptions, io: HeadlessCommandIO, write: (row: BatchRow) => Promise<void>) {
  for (let offset = 0; offset < cases.length; offset += options.concurrency) {
    io.signal?.throwIfAborted();
    const group = cases.slice(offset, offset + options.concurrency);
    const replies = await Promise.allSettled(group.map((item, index) => castBatchCase({ ...item, n: offset + index + 1 }, run, io)));
    const failure = replies.find(reply => reply.status === "rejected");
    if (failure?.status === "rejected") throw failure.reason;
    for (const [index, reply] of replies.entries()) {
      if (reply.status !== "fulfilled") continue;
      await write(reply.value);
      judgeRow(loaded.compiled, group[index]!, reply.value, run.techniques);
    }
  }
  io.signal?.throwIfAborted();
}

async function runClaim(loaded: Loaded, options: VerifyOptions, io: HeadlessCommandIO, sourceFile?: string, out?: string) {
  const { claim } = loaded;
  const kind = claim.cases.kind ?? "natal";
  const input: BatchInput = { ...claim.cases, file: sourceFile, columns: claim.cases.map, kind, verify: true };
  const fileMeta = sourceFile ? await stat(sourceFile) : undefined;
  const cases: RunCase[] = [];
  for await (const item of loadBatchCases(input, io)) cases.push(item);
  io.signal?.throwIfAborted();
  if (!cases.length) usageError("命例清单为空，请检查命例范围和筛选条件。");
  const fileSha256 = sourceFile ? await hashFile(sourceFile, io.signal) : null;
  if (sourceFile && fileMeta) {
    const current = await stat(sourceFile);
    if (current.size !== fileMeta.size || current.mtimeMs !== fileMeta.mtimeMs || current.ino !== fileMeta.ino) usageError("命例文件在读取时发生变化，请重新执行。");
  }
  const sample = claim.cases.celebrities;
  const source = sourceFile ? "文件 " + basename(sourceFile) : "内置名人库" +
    (sample?.rodden ? " · 评级 " + sample.rodden.join("/") : "") + (sample?.withTime ? " · 有出生时刻" : "");
  const fpCases = fingerprint(cases.map(item => [item.key, item.fields, item.categories, item.events]));
  const engineVersion = await io.engineVersion?.() ?? "3.15.0";
  const stamp = { cases: fpCases, kind, techniques: claim.techniques, clock: claim.clock, options: claim.options, sections: claim.sections ?? null, engine: engineVersion };
  const reused = Boolean(out && options.reuse && await reuseRows(out, stamp, loaded, cases, io));
  if (!reused) {
    for (const item of cases) {
      delete item.state;
      delete item.marks;
      delete item.truncated;
      delete item.judgments;
    }
    const run = await prepareBatchCast({ techniques: claim.techniques, options: claim.options, sections: claim.sections,
      maxChars: 60_000, splitSections: true, timeoutMs: options.timeoutMs, noSettings: true,
      clock: { now: claim.clock.now, timezone: claim.clock.tz } }, kind, io, options.probe);
    if (out) {
      await atomicOutput(join(out, "cases.jsonl"), async handle => {
        const natal = ["name", "birth", "zone", "gpsLat", "gpsLon", "pos", "gender"];
        for (const item of cases) {
          const fields = sample ? Object.fromEntries(natal.map(key => [key, item.fields[key]])) : item.fields;
          await handle.writeFile(line({ ...fields, id: item.key }), "utf8");
        }
      });
      const stampPath = join(out, "results.stamp.json");
      await unlink(stampPath).catch(error => { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; });
      await atomicOutput(join(out, "results.jsonl"), handle => collectResults(cases, loaded, run, options, io, row => handle.writeFile(line(row), "utf8")));
      await writeDocument(stampPath, line(stamp));
    } else {
      await collectResults(cases, loaded, run, options, io, async () => {});
    }
  }
  const { definitions, statements } = loaded.compiled.evaluate(cases);
  return {
    format: FORMAT, title: loaded.title, claim,
    cases: { count: cases.length, source, file: sourceFile ? basename(sourceFile) : null, fileSha256 },
    run: runStats(cases, claim.techniques, reused), definitions, statements,
    verdict: statements.every(item => item.verdict === "holds") ? "holds" : "not_all_hold",
    fingerprints: { claim: fingerprint(claim), cases: fpCases, ...resultMarks(cases, claim.techniques),
      definitions: fingerprint(definitions), statements: fingerprint(statements) },
    engine: { version: engineVersion, node: process.versions.node, platform: process.platform, arch: process.arch },
  };
}

type Certificate = Awaited<ReturnType<typeof runClaim>>;

function report(cert: Certificate) {
  const statuses = { holds: "成立", refuted: "有反例", insufficient: "样本不足", not_supported: "证据不足" };
  const lines = [cert.title ? "命题验证报告 · " + cert.title : "命题验证报告",
    `${cert.cases.count} 例 · ${cert.cases.source} · ${cert.claim.clock.now} (${cert.claim.clock.tz})`,
    `输入错误 ${cert.run.inputErrors} 例，缺失 ${cert.run.missing} 例。`];
  for (const [technique, count] of Object.entries(cert.run.cells)) lines.push(`${technique} 起盘成功 ${count.ok} 格，失败 ${count.failed} 格，截断 ${count.truncated} 格。`);
  for (const item of cert.definitions) lines.push(`判据 ${item.name} 为真 ${item.yes} 例，为假 ${item.no} 例，无法判定 ${item.unknown} 例。`);
  for (const item of cert.statements) {
    lines.push(`${item.id}${item.title ? " · " + item.title : ""} · ${statuses[item.verdict]}（人群 ${item.population} 例，无法判定 ${item.unknown} 例）`);
    if (item.kind === "implication") {
      lines.push(`  前件成立 ${item.support} 例，反例 ${item.counterexamples} 例。`);
      if (Array.isArray(item.counterexampleKeys) && item.counterexampleKeys.length) lines.push("  反例编号 " + item.counterexampleKeys.join("、"));
    } else {
      lines.push(`  纳入 ${item.n} 例，p = ${item.p}${item.threshold === undefined ? "" : `，门槛 ${item.threshold}`}。`);
      if (item.kind === "rate") lines.push(`  满足特征 ${item.hits} 例，比例 ${item.rate}，假设比例 ${item.p0}。`);
      else if (object(item.table)) lines.push(`  四格表 ${item.table.featureAndLabel}／${item.table.featureOnly}／${item.table.labelOnly}／${item.table.neither}，提升 ${item.lift}，比值比 ${item.oddsRatio}。`);
    }
  }
  lines.push(cert.verdict === "holds" ? "所有命题成立。" : "存在未成立的命题。",
    "命题 " + cert.fingerprints.claim.slice(0, 16) + " · 命例 " + cert.fingerprints.cases.slice(0, 16) +
      " · 起盘 " + cert.fingerprints.results.slice(0, 16) + " · 判定 " + cert.fingerprints.statements.slice(0, 16),
    `引擎 ${cert.engine.version} · ${cert.engine.platform} ${cert.engine.arch}`);
  return lines.join("\n");
}

async function check(options: VerifyOptions, io: HeadlessCommandIO) {
  const path = resolve(io.cwd, options.check!);
  const certificate = await loadDocument(path, "校验凭据");
  const hashes = certificate.fingerprints;
  if (certificate.format !== FORMAT || !object(certificate.claim) || !object(hashes) || !Array.isArray(certificate.statements)) usageError("凭据格式无效。");
  if (fingerprint(certificate.claim) !== hashes.claim || fingerprint(certificate.statements) !== hashes.statements ||
    (hashes.definitions !== undefined && fingerprint(certificate.definitions) !== hashes.definitions)) usageError("凭据内容与所记录的指纹不符。");
  const loaded = loadClaim({ ...certificate.claim, title: certificate.title });
  const dir = dirname(path);
  let file: string | undefined;
  if (loaded.claim.cases.file) {
    const name = loaded.claim.cases.file;
    const originalPath = object(certificate.cases) && typeof certificate.cases.file === "string" && isAbsolute(certificate.cases.file) ? [certificate.cases.file] : [];
    const candidates = options.cases ? [resolve(io.cwd, options.cases)] : [resolve(dir, name), resolve(dir, "..", name), ...originalPath];
    for (const candidate of candidates) { if (await readableFile(candidate)) { file = candidate; break; } }
    if (!file) usageError("找不到凭据指定的命例文件，请用 --cases 提供文件。");
  }
  const again = await runClaim(loaded, options, io, file);
  const layers = { claim: "命题", cases: "命例清单", results: "起盘结果", definitions: "判据计数", statements: "判定(计数 / 检验值 / 裁决)" } as const;
  const changes = (Object.keys(layers) as (keyof typeof layers)[]).filter(key =>
    (key !== "definitions" || hashes[key] !== undefined) && hashes[key] !== again.fingerprints[key]);
  const level = changes.some(key => key !== "results") ? "none" : changes.length ? "statements" : "full";
  const originalByTechnique = object(hashes.resultsByTechnique) ? hashes.resultsByTechnique : {};
  const differingTechniques = changes.includes("results") ? Object.keys(again.fingerprints.resultsByTechnique).filter(key =>
    Object.hasOwn(originalByTechnique, key) && originalByTechnique[key] !== again.fingerprints.resultsByTechnique[key]).sort() : [];
  const consistent = level === "full" || (level === "statements" && !options.strict);
  const differing = changes.map(key => layers[key]);
  if (options.json) io.write(JSON.stringify({ consistent, level, differing, differingTechniques, certificate: hashes, recomputed: again.fingerprints, verdict: again.verdict }));
  else if (level === "full") io.write("复核一致，所有层级的指纹相同。");
  else if (level === "statements") io.write(`${consistent ? "判定层复核一致" : "严格复核未通过"}。起盘正文存在差异${differingTechniques.length ? "，涉及 " + differingTechniques.join("、") : ""}。`);
  else io.write("复核有差异，涉及" + differing.join("、") + "。");
  return consistent ? 0 : 1;
}

export async function runHeadlessVerify(argv: string[], io: HeadlessCommandIO): Promise<number> {
  const options = commandOptions(argv);
  if (options.help || options.explain) { io.write(options.help ? HELP : EXPLAIN); return 0; }
  if (options.check) return check(options, io);
  const claimFile = resolve(io.cwd, options.claim!);
  const loaded = loadClaim(await loadDocument(claimFile, "命题文件"));
  const file = loaded.claim.cases.file === undefined ? undefined : resolve(dirname(claimFile), loaded.claim.cases.file);
  if (file && !(await readableFile(file))) usageError("命例文件无法读取 " + file);
  const out = resolve(io.cwd, options.out ?? claimFile.replace(/\.json$/i, "") + ".verify");
  await mkdir(out, { recursive: true, mode: 0o700 });
  const actualOut = await realpath(out);
  const reserved = new Set(["certificate.json", "report.txt", "cases.jsonl", "results.jsonl", "results.stamp.json", ".verify.lock"].map(name => join(actualOut, name)));
  for (const input of [claimFile, file]) {
    if (input && (reserved.has(input) || reserved.has(await realpath(input)))) usageError("输出文件路径与输入重合。");
  }
  const lock = join(actualOut, ".verify.lock");
  const guard = await open(lock, "wx", 0o600).catch(error => {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") return usageError("已有校验在写入该目录。");
    throw error;
  });
  try {
    const certificate = await runClaim(loaded, options, io, file, actualOut);
    const summary = report(certificate);
    const path = join(actualOut, "certificate.json");
    await writeDocument(join(actualOut, "report.txt"), summary + "\n");
    await writeDocument(path, JSON.stringify(certificate, null, 1) + "\n");
    io.write(options.json ? JSON.stringify(certificate) : summary + "\n凭据 " + path);
    return certificate.verdict === "holds" ? 0 : 1;
  } finally { await guard.close().finally(() => unlink(lock)); }
}
