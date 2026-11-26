#!/usr/bin/env node
// scripts/audit/technique-modules.mjs — 40 个 kind 的模块化底账 + 拆分边界审计（只读，零依赖）
//
// 用法：
//   node scripts/audit/technique-modules.mjs           # 生成 .artifacts/technique-modules.json（同时记录基线行数）
//   node scripts/audit/technique-modules.mjs --check    # 门禁：新增 kind 未登记 / 模块文件消失 / 行数漂移>20%
//
// 数据来源（全部实测，不凭记忆）：
//   1) rust/horosa-contract/src/lib.rs  has_legacy() 的 kind 全集 + calculate_legacy_at() 分派（只做一致性校验）
//   2) rust/horosa-contract/src/*.rs     行数 / 每 kind 入口函数行号 / 多技法文件的 legacy() 内部 arm
//   3) rust/server-rs/tests/goldens/SUMMARY.json  每 kind 金标例数
//   4) 参考工程（REF_BASE）里的实现入口行号，登记在 REG 表
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = path.join(ROOT, '.artifacts', 'technique-modules.json');
const LIB = 'rust/horosa-contract/src/lib.rs';
const SUMMARY = 'rust/server-rs/tests/goldens/SUMMARY.json';
const REF_BASE = 'C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';

// 目标目录（docs/architecture/2026-10-23-type-migration-plan.md §3）
const TYPE_DIR = { A: 'a-java-native', B: 'b-vendor-python', C: 'c-python-core', D: 'd-frontend-js' };

// kind 底账：type / 分派模块 / 分派函数 / 本仓入口符号 / 参考实现入口 / 单技法测试函数名（'' = 无）
// ref 路径相对 REF_BASE；module 为 horosa-contract 内文件名（不含 .rs）或 'horosa-qimen/lingqi_engine'
const REG = [
  { kind: 'bazi',            type: 'A', module: 'bazi_ziwei',       fn: 'legacy',  entry: 'bazi',            ref: 'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/model/BaZi.java:347', test: '' },
  { kind: 'ziwei',           type: 'A', module: 'bazi_ziwei',       fn: 'legacy',  entry: 'ziwei',           ref: 'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/model/ZiWeiChart.java:70', test: '' },
  { kind: 'liureng-gods',    type: 'A', module: 'liureng',          fn: 'legacy',  entry: 'legacy',          ref: 'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/helper/LiuRengHelper.java:292', test: '' },
  { kind: 'nongli',          type: 'A', module: 'nongli_calendar',  fn: 'legacy',  entry: 'nongli',          ref: 'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/NongliHelper.java:423', test: 'nongli_golden' },
  { kind: 'calendar',        type: 'A', module: 'nongli_calendar',  fn: 'legacy',  entry: 'calendar',        ref: 'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/helper/CalendarHelper.java:18', test: 'calendar_golden' },

  { kind: 'qimen',           type: 'B', module: 'qimen',            fn: 'legacy',  entry: 'legacy',          ref: 'astropy/websrv/webqimensrv.py:182', test: '' },
  { kind: 'taiyi',           type: 'B', module: 'taiyi',            fn: 'legacy',  entry: 'legacy',          ref: 'astropy/websrv/webtaiyisrv.py:516', test: '' },
  { kind: 'jinkou',          type: 'B', module: 'jinkou',           fn: 'legacy',  entry: 'legacy',          ref: 'astropy/websrv/webjinkousrv.py:232', test: '' },
  { kind: 'wangji',          type: 'B', module: 'kin_python',       fn: 'legacy',  entry: 'wangji',          ref: 'astropy/websrv/webwangjisrv.py:358', test: 'wangji_golden' },
  { kind: 'wuzhao',          type: 'B', module: 'wuzhao',           fn: 'legacy',  entry: 'legacy',          ref: 'astropy/websrv/webwuzhaosrv.py:683', test: '' },
  { kind: 'taixuan',         type: 'B', module: 'kin_python',       fn: 'legacy',  entry: 'taixuan',         ref: 'astropy/websrv/webtaixuansrv.py:396', test: 'taixuan_golden' },
  { kind: 'jingjue',         type: 'B', module: 'kin_python',       fn: 'legacy',  entry: 'jingjue',         ref: 'astropy/websrv/webjingjuesrv.py:345', test: 'jingjue_golden' },
  { kind: 'shenyishu',       type: 'B', module: 'kin_python',       fn: 'legacy',  entry: 'shenyishu',       ref: 'astropy/websrv/webshenyishusrv.py:411', test: 'shenyishu_golden' },
  { kind: 'geomancy',        type: 'B', module: 'geomancy',         fn: 'legacy',  entry: 'legacy',          ref: 'astropy/websrv/webgeomancysrv.py:369', test: '' },
  { kind: 'shaozi',          type: 'B', module: 'shusuan_kinastro', fn: 'legacy',  entry: 'shaozi',          ref: 'astropy/websrv/webshaozisrv.py:163', test: 'shaozi_golden' },
  { kind: 'tieban',          type: 'B', module: 'tieban',           fn: 'legacy',  entry: 'legacy',          ref: 'astropy/websrv/webtiebansrv.py:256', test: '' },
  { kind: 'fendjing',        type: 'B', module: 'shusuan_kinastro', fn: 'legacy',  entry: 'fendjing',        ref: 'astropy/websrv/webfendjingsrv.py:114', test: 'fendjing_golden' },
  { kind: 'beiji',           type: 'B', module: 'shusuan_kinastro', fn: 'legacy',  entry: 'beiji',           ref: 'astropy/websrv/webbeijisrv.py:159', test: 'beiji_golden' },
  { kind: 'nanji',           type: 'B', module: 'shusuan_kinastro', fn: 'legacy',  entry: 'nanji',           ref: 'astropy/websrv/webnanjisrv.py:265', test: 'nanji_golden' },
  { kind: 'chunzi',          type: 'B', module: 'shusuan_kinastro/chunzi', fn: 'pan', entry: 'pan',          ref: 'astropy/websrv/webchunzisrv.py:272', test: 'chunzi_golden' },
  { kind: 'xianqin',         type: 'B', module: 'shusuan_kinastro', fn: 'legacy',  entry: 'xianqin',         ref: 'astropy/websrv/webxianqinsrv.py:285', test: 'xianqin_golden' },
  { kind: 'qizhengkin',      type: 'B', module: 'qizhengkin',       fn: 'legacy',  entry: 'legacy',          ref: 'astropy/websrv/webqizhengkinsrv.py:474', test: '' },
  { kind: 'analysis',        type: 'C', module: 'analysis',         fn: 'legacy',  entry: 'legacy',          ref: 'astropy/astrostudy/astroextra.py:1', test: '' },

  { kind: 'astrology',       type: 'C', module: 'astro_relative',   fn: 'legacy_at', entry: 'astrology',     ref: 'astropy/astrostudy/perchart.py:805', test: 'astrology_golden' },
  { kind: 'synastry',        type: 'C', module: 'astro_relative',   fn: 'legacy_at', entry: 'synastry',      ref: 'astropy/astrostudy/modern/chartsynastry.py:9', test: 'synastry_golden' },
  { kind: 'composite',       type: 'C', module: 'astro_relative',   fn: 'legacy_at', entry: 'composite',     ref: 'astropy/astrostudy/modern/chartcomposite.py:5', test: 'composite_golden' },
  { kind: 'india',           type: 'C', module: 'astro_relative',   fn: 'legacy_at', entry: 'india',         ref: 'astropy/astrostudy/india/jyotish_engine.py:3465', test: 'india_golden' },
  { kind: 'solarreturn',     type: 'C', module: 'astro_predictive', fn: 'legacy',  entry: 'solarreturn',     ref: 'astropy/astrostudy/perpredict.py:2011', test: 'solarreturn_golden' },
  { kind: 'lunarreturn',     type: 'C', module: 'astro_predictive', fn: 'legacy',  entry: 'lunarreturn',     ref: 'astropy/astrostudy/perpredict.py:2128', test: 'lunarreturn_golden' },
  { kind: 'harmonic',        type: 'C', module: 'astro_derived',    fn: 'legacy',  entry: 'harmonic',        ref: 'astropy/astrostudy/astroextra.py:1933', test: '' },
  { kind: 'draconic',        type: 'C', module: 'astro_derived',    fn: 'legacy',  entry: 'draconic',        ref: 'astropy/astrostudy/astroextra.py:2468', test: '' },
  { kind: 'relocation',      type: 'C', module: 'astro_derived',    fn: 'legacy',  entry: 'relocation',      ref: 'astropy/astrostudy/astroextra.py:1995', test: '' },
  { kind: 'germany',         type: 'C', module: 'astro_derived',    fn: 'legacy',  entry: 'germany',         ref: 'astropy/astrostudy/germany/midpoint.py:25', test: 'germany_golden' },
  { kind: 'secondary',       type: 'C', module: 'secondary',        fn: 'legacy',  entry: 'legacy',          ref: 'astropy/astrostudy/astroextra.py:1790', test: '' },
  { kind: 'profection',      type: 'C', module: 'astro_predictive', fn: 'legacy',  entry: 'profection',      ref: 'astropy/astrostudy/perpredict.py:1977', test: 'profection_golden' },
  { kind: 'solararc',        type: 'C', module: 'astro_predictive', fn: 'legacy',  entry: 'solararc',        ref: 'astropy/astrostudy/perpredict.py:2223', test: 'solararc_golden' },
  { kind: 'planetaryarc',    type: 'C', module: 'astro_predictive', fn: 'legacy',  entry: 'planetaryarc',    ref: 'astropy/astrostudy/perpredict.py:2270', test: 'planetaryarc_golden' },
  { kind: 'zodiacalrelease', type: 'C', module: 'astro_predictive', fn: 'legacy',  entry: 'zodiacalrelease', ref: 'astropy/astrostudy/perpredict.py:2357', test: 'zodiacalrelease_golden' },
  { kind: 'chart3d',         type: 'C', module: 'chart3d',          fn: 'legacy',  entry: 'legacy',          ref: 'astropy/astrostudy/chart3d.py:333', test: '' },

  { kind: 'lingqijing',      type: 'D', module: 'horosa-qimen/lingqi_engine', fn: 'compute_lingqi', entry: 'compute_lingqi', ref: 'astrostudyui/src/components/lingqi/LingQiMain.js:196', test: '' }
];

function readText(p) { return fs.readFileSync(path.join(ROOT, p), 'utf8'); }
function lineCount(p) { const t = readText(p); let n = 0; for (let i = 0; i < t.length; i++) if (t[i] === '\n') n++; return n; }
function exists(p) { return fs.existsSync(path.join(ROOT, p)); }
function stripComments(t) { return t.split('\n').map(function (l) { const i = l.indexOf('//'); return i >= 0 ? l.slice(0, i) : l; }).join('\n'); }

function modulePath(mod) {
  if (mod === 'horosa-qimen/lingqi_engine') return 'rust/horosa-qimen/src/lingqi_engine.rs';
  const p = 'rust/horosa-contract/src/' + mod + '.rs';
  if (exists(p)) return p;
  const sub = 'rust/horosa-contract/src/' + mod + '.rs';
  if (exists(sub)) return sub;
  return 'rust/horosa-contract/src/' + mod.split('/')[0] + '/' + mod.split('/')[1] + '.rs';
}

function detectHasLegacy() {
  const t = readText(LIB);
  const i = t.indexOf('pub fn has_legacy');
  if (i < 0) throw new Error('lib.rs 缺少 has_legacy');
  const j = t.indexOf('matches!(', i);
  const k = t.indexOf(')', j);
  const region = stripComments(t.slice(j, k));
  return (region.match(/"([a-z0-9-]+)"/g) || []).map(function (s) { return s.slice(1, -1); });
}

function fnDefLine(text, name) {
  const re = new RegExp('^\\s*(?:pub(?:\\([a-z]+\\))?\\s+)?fn\\s+' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\(');
  const ls = text.split('\n');
  for (let i = 0; i < ls.length; i++) if (re.test(ls[i])) return i + 1;
  return 0;
}

// 多技法模块：解析 pub fn legacy(kind: &str, ...) 内的 arm -> kind 与目标函数
function parseArms(text, fnName) {
  const start = fnDefLine(text, fnName);
  if (!start) return { start: 0, arms: [] };
  const ls = text.split('\n');
  const arms = [];
  let inMatch = false;
  for (let i = start; i < ls.length; i++) {
    const raw = stripComments(ls[i]);
    if (!inMatch) { if (/match\s+kind\s*\{/.test(raw)) inMatch = true; continue; }
    if (/^\s*\}\s*$/.test(raw)) break;
    const m = raw.match(/"([a-z0-9-]+)"\s*=>\s*(?:\{\s*)?([a-z_][a-z0-9_]*)::([a-z_][a-z0-9_]*)/);
    if (m) arms.push({ kind: m[1], target: m[2] + '::' + m[3], line: i + 1 });
    else {
      const m2 = raw.match(/"([a-z0-9-]+)"\s*=>\s*([a-z_][a-z0-9_]*)\s*\(/);
      if (m2) arms.push({ kind: m2[1], target: m2[2], line: i + 1 });
    }
  }
  return { start: start, arms: arms };
}

function fnList(text) {
  const out = [];
  const re = /^([ \t]*)(?:pub(?:\([a-z]+\))?[ \t]+)?fn[ \t]+([a-z0-9_]+)[ \t]*\(/gm;
  let m;
  while ((m = re.exec(text))) out.push({ name: m[2], line: text.slice(0, m.index).split('\n').length });
  return out;
}

function buildSections(fileText, entries) {
  // entries: [{kind, line}] -> 以入口行号为界切段；入口前视为 common 段
  const sorted = entries.slice().sort(function (a, b) { return a.line - b.line; });
  const sections = [{ label: 'common', start: 1, end: sorted.length ? sorted[0].line - 1 : 999999, kind: '' }];
  for (let i = 0; i < sorted.length; i++) {
    sections.push({ label: sorted[i].kind, start: sorted[i].line, end: i + 1 < sorted.length ? sorted[i + 1].line - 1 : 999999, kind: sorted[i].kind });
  }
  return sections.filter(function (s) { return s.end >= s.start; });
}

function sharedHelpers(fileText, sections, entries, exclude) {
  const entryNames = new Set(entries.map(function (e) { return e.entry; }));
  const defs = fnList(fileText).filter(function (f) {
    return !entryNames.has(f.name) && !(exclude && exclude.has(f.name));
  });
  const result = [];
  for (const d of defs) {
    const sectionsUsing = [];
    const re = new RegExp('(?:^|[^a-z0-9_])' + d.name + '\\s*\\(');
    for (const s of sections) {
      if (s.label === 'common') continue;
      const seg = fileText.split('\n').slice(s.start - 1, s.end === 999999 ? undefined : s.end).join('\n');
      if (re.test(seg)) sectionsUsing.push(s.label);
    }
    if (sectionsUsing.length >= 2) result.push({ name: d.name, line: d.line, sections: sectionsUsing.sort() });
  }
  return result;
}

function fnBodyEnd(text, defLine) {
  const ls = text.split('\n');
  for (let i = defLine; i < ls.length; i++) if (/^\}\s*$/.test(ls[i])) return i + 1;
  return ls.length;
}

function calleesOf(text, defLine, defs) {
  if (!defLine) return [];
  const ls = text.split('\n');
  const body = ls.slice(defLine - 1, fnBodyEnd(text, defLine)).join('\n');
  const out = [];
  for (const d of defs) {
    if (d.line === defLine) continue;
    if (new RegExp('(?:^|[^a-z0-9_])' + d.name + '\\s*\\(').test(body)) out.push({ name: d.name, line: d.line });
  }
  return out.sort(function (a, b) { return a.line - b.line; });
}

function firstLineMatching(text, re) {
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) if (re.test(lines[i])) return i + 1;
  return 0;
}

function dataAnchors(text) {
  const out = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (/^\/\/\s*[\u2500=\-]{3,}/.test(lines[i])) out.push({ line: i + 1, text: lines[i].trim().slice(0, 90) });
  }
  return out;
}

function listRsFiles(dir, acc) {
  acc = acc || [];
  if (!exists(dir)) return acc;
  for (const name of fs.readdirSync(dir)) {
    const p = dir + '/' + name;
    const st = fs.statSync(p);
    if (st.isDirectory()) listRsFiles(p, acc);
    else if (/\.rs$/.test(name)) acc.push(p);
  }
  return acc;
}

function scanGoldenTests() {
  const map = {};
  const roots = ['rust/horosa-contract/src', 'rust/horosa-qimen/src'];
  for (const root of roots) {
    for (const f of listRsFiles(root)) {
      const text = readText(f);
      const re = /^\s*fn\s+([a-z0-9_]+_golden)\s*\(/gm;
      let m;
      while ((m = re.exec(text))) map[m[1]] = { file: f, line: text.slice(0, m.index).split('\n').length };
    }
  }
  return map;
}

// ────────────────────────────── 主流程 ──────────────────────────────
const hasLegacy = detectHasLegacy();
const summary = JSON.parse(readText(SUMMARY));
const goldenCases = {};
for (const k of summary.kinds) goldenCases[k.kind] = k.cases;

const gateErrors = [];
const gateWarns = [];

// 分组模块（一个文件 >1 kind，且共用 legacy()/legacy_at() 入口）
const byModule = {};
for (const r of REG) { (byModule[r.module] = byModule[r.module] || []).push(r); }

const moduleInfo = {};
for (const mod of Object.keys(byModule)) {
  const mp = modulePath(mod);
  if (!exists(mp)) { gateErrors.push('G2 模块文件消失: ' + mod + ' -> ' + mp); continue; }
  const text = readText(mp);
  const info = { moduleFile: mp, moduleLines: lineCount(mp), kinds: byModule[mod].map(function (r) { return r.kind; }), entries: [], arms: [], sections: [], shared: [] };
  // 分组模块：解析 legacy()/legacy_at() 内部 arm（跨 kind 共享入口）
  const grouped = byModule[mod].length > 1;
  if (grouped) {
    const fns = Array.from(new Set(byModule[mod].map(function (r) { return r.fn; })));
    for (const f of fns) { const p = parseArms(text, f); if (p.arms.length) info.arms = info.arms.concat(p.arms); }
  }
  for (const r of byModule[mod]) {
    const def = fnDefLine(text, r.entry);
    const arm = info.arms.find(function (a) { return a.kind === r.kind; });
    const line = def || (arm ? arm.line : 0);
    if (!line) gateErrors.push('G4 入口缺失: ' + r.kind + ' -> ' + mp + ' fn ' + r.entry + (arm ? '' : '（且无 arm）'));
    info.entries.push({ kind: r.kind, entry: r.entry, line: line, defLine: def, armLine: arm ? arm.line : 0 });
  }
  info.sections = buildSections(text, info.entries);
  const cutLine = firstLineMatching(text, /^#\[cfg\(test\)\]\s*$/);
  if (cutLine) {
    info.sections = info.sections.map(function (s) {
      return { label: s.label, start: s.start, end: Math.min(s.end, cutLine - 1), kind: s.kind };
    }).filter(function (s) { return s.end >= s.start; });
  }
  info.testStart = cutLine;
  info.dataAnchors = dataAnchors(text);
  const dispatchTargets = new Set();
  for (const a of info.arms) dispatchTargets.add(String(a.target).split('::').pop());
  const excludeNames = new Set(Array.from(dispatchTargets).concat(['legacy', 'legacy_at']).concat(REG.map(function (x) { return x.fn; })));
  info.defs = fnList(text);
  info.shared = grouped ? sharedHelpers(text, info.sections, info.entries, excludeNames) : [];
  moduleInfo[mod] = info;
}

const goldenTests = scanGoldenTests();
const rows = [];
for (const r of REG) {
  const info = moduleInfo[r.module];
  const mp = info ? info.moduleFile : modulePath(r.module);
  const entry = info ? info.entries.find(function (e) { return e.kind === r.kind; }) : null;
  const section = info ? info.sections.find(function (s) { return s.label === r.kind; }) : null;
  const text = exists(mp) ? readText(mp) : '';
  const sharedNames = [];
  if (info) {
    const labels = section ? section.label : 'common';
    for (const h of info.shared) {
      if (h.sections.indexOf(labels) >= 0) sharedNames.push(mp + ':' + h.name);
    }
  }
  const callees = info && entry ? calleesOf(text, entry.line, info.defs) : [];
  for (const helper of ['java_args', 'engine_params', 'calculate_engine_error']) {
    if (text.indexOf(helper + '(') >= 0) sharedNames.push('rust/horosa-contract/src/lib.rs:' + helper);
  }
  sharedNames.push('rust/horosa-contract/src/goldens.rs');
  const testFn = r.test || '';
  const testHit = testFn ? goldenTests[testFn] : null;
  rows.push({
    kind: r.kind,
    type: r.type,
    referenceImpl: r.ref,
    crate: r.module === 'horosa-qimen/lingqi_engine' ? 'horosa-qimen' : 'horosa-contract',
    moduleFile: mp,
    moduleLines: info ? info.moduleLines : (exists(mp) ? lineCount(mp) : 0),
    entrySymbol: r.entry,
    entryLine: entry ? entry.line : 0,
    dispatchFn: r.fn,
    section: section ? [section.start, section.end === 999999 ? info.moduleLines : section.end] : null,
    sharedFiles: Array.from(new Set(sharedNames)),
    callees: callees.map(function (c) { return mp + ':' + c.name + '@' + c.line; }),
    goldenCases: goldenCases[r.kind] || 0,
    hasDedicatedTest: !!testHit,
    testFile: testHit ? testHit.file + ':' + testHit.line : null,
    testCommand: testHit
      ? 'cargo test -p horosa-contract --lib ' + testFn
      : 'cargo test --manifest-path rust/server-rs/Cargo.toml --test bff_goldens # HOROSA_GOLDEN_KINDS=' + r.kind,
    splitTarget: 'rust/horosa-contract/src/kinds/' + TYPE_DIR[r.type] + '/' + (r.kind === 'liureng-gods' ? 'liureng' : r.kind) + '.rs'
  });
}

// G1：kind 全覆盖（has_legacy vs 底账 vs 金标 SUMMARY）
const regKinds = REG.map(function (r) { return r.kind; });
const regSet = new Set(regKinds);
const hSet = new Set(hasLegacy);
for (const k of hasLegacy) if (!regSet.has(k)) gateErrors.push('G1 新增 kind 未登记（has_legacy 有、底账无）: ' + k);
for (const k of regKinds) if (!hSet.has(k)) gateErrors.push('G1 登记但 has_legacy 无: ' + k);
const goldenKinds = Object.keys(goldenCases);
for (const k of goldenKinds) if (!regSet.has(k)) gateErrors.push('G1 金标出现未登记 kind: ' + k);
for (const k of regKinds) if (k !== 'lingqijing' && !goldenCases[k]) gateErrors.push('G1 登记 kind 无金标: ' + k);
if (regKinds.length !== 40) gateErrors.push('G1 kind 数不是 40: ' + regKinds.length);
const typeCount = { A: 0, B: 0, C: 0, D: 0 };
for (const r of REG) typeCount[r.type]++;
const expectTypes = { A: 5, B: 17, C: 17, D: 1 };
if (JSON.stringify(typeCount) !== JSON.stringify(expectTypes)) gateErrors.push('G5 类型分布漂移: ' + JSON.stringify(typeCount));

// G3：行数漂移 > 20%（基线存在时）
let baseline = null;
if (exists('.artifacts/technique-modules.json')) {
  try { baseline = JSON.parse(readText('.artifacts/technique-modules.json')).baseline || null; } catch (e) { baseline = null; }
}
const liveLines = {};
for (const mod of Object.keys(moduleInfo)) liveLines[moduleInfo[mod].moduleFile] = moduleInfo[mod].moduleLines;
if (baseline && baseline.moduleLines) {
  for (const f of Object.keys(baseline.moduleLines)) {
    const base = baseline.moduleLines[f];
    if (!(f in liveLines)) { gateErrors.push('G2/G3 基线文件消失: ' + f); continue; }
    const live = liveLines[f];
    const drift = base ? Math.abs(live - base) / base : 0;
    if (drift > 0.20) gateErrors.push('G3 行数漂移>20%: ' + f + ' base=' + base + ' live=' + live + ' drift=' + (drift * 100).toFixed(1) + '%');
  }
  for (const f of Object.keys(liveLines)) if (!(f in baseline.moduleLines)) gateWarns.push('G3 基线新增文件（未记录）: ' + f);
}

// 多技法大文件切割边界（表 2 数据源）
const multi = [];
for (const mod of Object.keys(moduleInfo)) {
  const info = moduleInfo[mod];
  if (byModule[mod].length < 2) continue;
  multi.push({
    moduleFile: info.moduleFile,
    moduleLines: info.moduleLines,
    kinds: info.kinds,
    entryFn: Array.from(new Set(byModule[mod].map(function (r) { return r.fn; }))).join(','),
    arms: info.arms,
    sections: info.sections.filter(function (s) { return s.label !== 'common'; }).map(function (s) {
      return { kind: s.label, start: s.start, end: s.end === 999999 ? info.moduleLines : s.end, lines: (s.end === 999999 ? info.moduleLines : s.end) - s.start + 1 };
    }),
    commonPrefixLines: (info.sections.find(function (s) { return s.label === 'common'; }) || { end: 0 }).end,
    sharedHelpers: info.shared,
    testStart: info.testStart || 0,
    dataAnchors: info.dataAnchors,
    splitTargets: byModule[mod].map(function (r) { return r.kind + ' -> ' + 'rust/horosa-contract/src/kinds/' + TYPE_DIR[r.type] + '/' + (r.kind === 'liureng-gods' ? 'liureng' : r.kind) + '.rs'; })
  });
}

const totalGoldens = rows.reduce(function (a, r) { return a + r.goldenCases; }, 0);
const payload = {
  schema: 'horosa.technique-modules/1',
  generatedAt: new Date().toISOString(),
  tool: 'scripts/audit/technique-modules.mjs',
  definitions: {
    type: 'A=Java 原生 / B=Python 厂商引擎 / C=Python 核心包 / D=纯前端 JS（docs/architecture/2026-10-23-type-migration-plan.md §1）',
    moduleFile: 'kind 的分派实现文件；同一文件多 kind 见 multiKindModules',
    entryLine: '该 kind 在 moduleFile 内的实现入口函数行号（分组模块为该 kind 的私有实现函数行号）',
    dispatchFn: 'lib.rs calculate_legacy_at 指向的函数（legacy/legacy_at = 分组入口，kind 在模块内部再分派）',
    sharedFiles: '该 kind 依赖的跨技法共享件（文件:函数）；goldens.rs 为金标比对辅助',
    hasDedicatedTest: 'rust/horosa-contract/src 或 rust/horosa-qimen/src 内是否存在 #[test] fn <kind>_golden（testFile 给文件:行）',
    splitTarget: '按类型迁移纲领 §3 的目标一技法一文件路径'
  },
  referenceBase: REF_BASE,
  baseline: { moduleLines: liveLines },
  totals: {
    kinds: rows.length,
    types: typeCount,
    goldenCases: totalGoldens,
    goldenKinds: goldenKinds.length,
    moduleFiles: Object.keys(moduleInfo).length,
    multiKindModules: multi.length,
    kindsWithDedicatedTest: rows.filter(function (r) { return r.hasDedicatedTest; }).length
  },
  gates: { errors: gateErrors, warnings: gateWarns },
  multiKindModules: multi,
  kinds: rows
};

const typesStr = '{A:' + typeCount.A + ',B:' + typeCount.B + ',C:' + typeCount.C + ',D:' + typeCount.D + '}';
const check = process.argv.indexOf('--check') >= 0;
if (!check) {
  fs.mkdirSync(path.join(ROOT, '.artifacts'), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(payload, null, 1) + '\n');
}
console.log('G1 fused kinds: has_legacy=' + hasLegacy.length + ' registry=' + rows.length + ' goldens=' + goldenKinds.length + (gateErrors.filter(function (e) { return e.indexOf('G1') === 0; }).length ? ' FAIL' : ' PASS'));
console.log('G2 module files: ' + Object.keys(moduleInfo).length + ' (exists=' + Object.keys(moduleInfo).filter(function (m) { return exists(moduleInfo[m].moduleFile); }).length + ')' + (gateErrors.filter(function (e) { return e.indexOf('G2') === 0; }).length ? ' FAIL' : ' PASS'));
console.log('G3 line drift: ' + (baseline ? 'baseline=' + Object.keys(baseline.moduleLines).length + ' files' : 'no baseline (first run)') + (gateErrors.filter(function (e) { return e.indexOf('G3') === 0; }).length ? ' FAIL' : ' PASS'));
console.log('G4 entry anchors: ' + rows.filter(function (r) { return r.entryLine > 0; }).length + '/' + rows.length + (gateErrors.filter(function (e) { return e.indexOf('G4') === 0; }).length ? ' FAIL' : ' PASS'));
console.log('kinds=' + rows.length + ' types=' + typesStr + ' goldens=' + totalGoldens + ' modules=' + Object.keys(moduleInfo).length + ' multi=' + multi.length + ' dedicatedTests=' + payload.totals.kindsWithDedicatedTest);
for (const e of gateErrors) console.log('ERROR ' + e);
for (const w of gateWarns) console.log('WARN ' + w);
if (gateErrors.length) { console.log('CHECK FAILED (' + gateErrors.length + ')'); process.exit(1); }
console.log(check ? 'CHECK PASS' : 'wrote ' + OUT);
