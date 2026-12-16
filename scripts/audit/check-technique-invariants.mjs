#!/usr/bin/env node
// scripts/audit/check-technique-invariants.mjs — 40 kind 契约/分派/金标/测试/结论断言/D类SHA与前端降级卫生实时不变量校验（纯只读，不写产物）。
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const R = (p) => path.join(ROOT, p);
const exists = (p) => fs.existsSync(R(p));
const read = (p) => fs.readFileSync(R(p), 'utf8');
const readLines = (p) => read(p).split('\n');

const XTASK = 'rust/xtask/src/main.rs';
const LIB = 'rust/xuanyu-contract/src/lib.rs';
const GOLDEN_DIR = 'rust/server-rs/tests/goldens';
const BFF_TEST = 'rust/server-rs/tests/bff_goldens.rs';
const EXPECTED = 'scripts/conclusion-assertions/expected.json';
const EXPECTED_ALL = 'scripts/conclusion-assertions/expected-all.json';
const SPEC = 'scripts/conclusion-assertions/spec.json';
const LINGQI_REF = 'scripts/parity/lingqi-ref.mjs';
const LINGQI_ORACLE = 'web/src-tauri/test-data/lingqi-original-oracle.json';
const HOOK_REL = 'web/src/hooks/useTechniqueCalculation.ts';
const DECOR_REL = 'web/src/renderers/degradeCopy.ts';

const EXPECTED_TYPES = { A: 5, B: 17, C: 17, D: 1 };
const BUCKET = { A: 'a-java-native', B: 'b-vendor-python', C: 'c-python-core', D: 'd-frontend-js' };

// 专属测试证据：kind -> [文件, 测试函数名]；行号实时解析。
const TEST_EVIDENCE = {
  'bazi': ['rust/astrostudycn/tests/goldens.rs', 'bazi_goldens'],
  'ziwei': ['rust/astrostudycn/tests/goldens.rs', 'ziwei_goldens'],
  'liureng-gods': ['rust/xuanyu-contract/src/kinds/a-java-native/liureng-gods.rs', 'fill_xun_matches_reference_cases'],
  'nongli': ['rust/xuanyu-contract/src/kinds/a-java-native/nongli.rs', 'nongli_golden'],
  'calendar': ['rust/xuanyu-contract/src/kinds/a-java-native/calendar.rs', 'calendar_golden'],
  'analysis': ['rust/xuanyu-contract/src/kinds/c-python-core/analysis.rs', 'analysis_golden'],
  'jinkou': ['rust/xuanyu-contract/src/kinds/b-vendor-python/jinkou.rs', 'jinkou_golden'],
  'qimen': ['rust/xuanyu-qimen/src/qimen_core_contract.rs', 'gpan_uses_reference_day_boundary_in_every_mode'],
  'taiyi': ['rust/xuanyu-contract/src/kinds/b-vendor-python/taiyi.rs', 'test_taiyi_contract_structure'],
  'wangji': ['rust/xuanyu-contract/src/kinds/b-vendor-python/wangji.rs', 'wangji_golden'],
  'wuzhao': ['rust/kinwuzhao/tests/stage_all.rs', 'all_valid_source_results'],
  'taixuan': ['rust/xuanyu-contract/src/kinds/b-vendor-python/taixuan.rs', 'taixuan_golden'],
  'jingjue': ['rust/xuanyu-contract/src/kinds/b-vendor-python/jingjue.rs', 'jingjue_golden'],
  'shenyishu': ['rust/xuanyu-contract/src/kinds/b-vendor-python/shenyishu.rs', 'shenyishu_golden'],
  'geomancy': ['rust/xuanyu-contract/src/kinds/b-vendor-python/geomancy.rs', 'geomancy_goldens'],
  'shaozi': ['rust/xuanyu-contract/src/kinds/b-vendor-python/shaozi.rs', 'shaozi_golden'],
  'tieban': ['rust/kintieban/src/lib.rs', 'b01_calculate_matches_golden_constants'],
  'fendjing': ['rust/xuanyu-contract/src/kinds/b-vendor-python/fendjing.rs', 'fendjing_golden'],
  'beiji': ['rust/xuanyu-contract/src/kinds/b-vendor-python/beiji.rs', 'beiji_golden'],
  'nanji': ['rust/xuanyu-contract/src/kinds/b-vendor-python/nanji.rs', 'nanji_golden'],
  'chunzi': ['rust/xuanyu-contract/src/kinds/b-vendor-python/chunzi.rs', 'chunzi_golden'],
  'xianqin': ['rust/xuanyu-contract/src/kinds/b-vendor-python/xianqin.rs', 'xianqin_golden'],
  'qizhengkin': ['rust/xuanyu-contract/src/kinds/b-vendor-python/qizhengkin.rs', 'golden_matches_original_bff'],
  'astrology': ['rust/xuanyu-contract/src/kinds/c-python-core/astrology.rs', 'astrology_golden'],
  'synastry': ['rust/xuanyu-contract/src/kinds/c-python-core/synastry.rs', 'synastry_golden'],
  'composite': ['rust/xuanyu-contract/src/kinds/c-python-core/composite.rs', 'composite_golden'],
  'india': ['rust/xuanyu-contract/src/kinds/c-python-core/india.rs', 'india_golden'],
  'solarreturn': ['rust/xuanyu-contract/src/kinds/c-python-core/solarreturn.rs', 'solarreturn_golden'],
  'lunarreturn': ['rust/xuanyu-contract/src/kinds/c-python-core/lunarreturn.rs', 'lunarreturn_golden'],
  'harmonic': ['rust/xuanyu-western/src/astro_original_derived_goldens.rs', 'actual_original_harmonic_9_planets_and_whole_from_asc'],
  'draconic': ['rust/xuanyu-western/src/astro_original_derived_goldens.rs', 'actual_original_draconic_true_node_and_13_positions'],
  'relocation': ['rust/xuanyu-western/src/astro_original_derived_goldens.rs', 'real_original_beijing_to_shanghai_relocation_retains_ut_and_planets'],
  'germany': ['rust/xuanyu-contract/src/kinds/c-python-core/germany.rs', 'germany_golden'],
  'secondary': ['rust/xuanyu-service/tests/predict_native_secondary_source.rs', 'secondary_source_kernels_share_tauri_envelope'],
  'profection': ['rust/xuanyu-contract/src/kinds/c-python-core/profection.rs', 'profection_golden'],
  'solararc': ['rust/xuanyu-contract/src/kinds/c-python-core/solararc.rs', 'solararc_golden'],
  'planetaryarc': ['rust/xuanyu-contract/src/kinds/c-python-core/planetaryarc.rs', 'planetaryarc_golden'],
  'zodiacalrelease': ['rust/xuanyu-contract/src/kinds/c-python-core/zodiacalrelease.rs', 'zodiacalrelease_golden'],
  'chart3d': ['rust/xuanyu-western/src/chart3d_state.rs', 'geo_chart3d_is_real_ephemeris_and_honors_options'],
  'lingqijing': ['rust/xuanyu-core-abi/tests/abi_goldens.rs', 'lingqijing_is_implemented_and_matches_library'],
};

function walkFiles(dirAbs, extsRe, acc = []) {
  if (!fs.existsSync(dirAbs)) return acc;
  for (const e of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    const p = path.join(dirAbs, e.name);
    if (e.isDirectory()) walkFiles(p, extsRe, acc);
    else if (extsRe.test(e.name)) acc.push(p);
  }
  return acc;
}

function parseTypeTables(xtaskSrc) {
  const out = {};
  const re = /const KINDS_([A-D]): &\[&str\] = &\[([\s\S]*?)\];/g;
  let m;
  while ((m = re.exec(xtaskSrc))) out[m[1]] = [...m[2].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
  if (Object.keys(out).length !== 4) throw new Error('xtask KINDS_A..D 解析失败');
  return out;
}

function parseCatalog(libSrc) {
  const start = libSrc.indexOf('static CATALOG: &[Module] = &[');
  if (start < 0) throw new Error('lib.rs 找不到 CATALOG');
  const body = libSrc.slice(start, libSrc.indexOf('];', start));
  const out = [];
  const re = /module\(\s*"([a-z0-9-]+)"\s*,\s*(true|false)\s*,\s*"([^"]+)"/g;
  let m;
  while ((m = re.exec(body))) out.push({ kind: m[1], golden: m[2] === 'true', path: m[3] });
  return out;
}

function parseDispatch(libLines) {
  const start = libLines.findIndex((l) => l.includes('fn compute_legacy_at_uncached'));
  if (start < 0) throw new Error('lib.rs 找不到 compute_legacy_at_uncached');
  let end = start + 1;
  while (end < libLines.length && !/^\}/.test(libLines[end])) end += 1;
  let bodyStart = start + 1;
  while (bodyStart < end && !libLines[bodyStart].includes('match v.module.kind')) bodyStart += 1;
  bodyStart += 1;
  const body = libLines.slice(bodyStart, end).filter((l) => !/^[ \t]*\/\//.test(l)).join('\n');

  const arms = [];
  let cur = '';
  let depth = 0;
  let inStr = false;
  let seenArrow = false;
  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i];
    if (inStr) {
      cur += ch;
      if (ch === '"' && body[i - 1] !== '\\') inStr = false;
      continue;
    }
    if (depth === 0 && seenArrow) {
      const prev = body[i - 1] || ' ';
      const startsOther = body.startsWith('other', i) && /\s/.test(prev) && !/[A-Za-z0-9_]/.test(prev);
      if (ch === '"' || startsOther || ch === ',') {
        arms.push(cur);
        cur = '';
        seenArrow = false;
        if (ch === ',') continue;
      }
    }
    if (ch === '"') { inStr = true; cur += ch; continue; }
    if ('({['.includes(ch)) depth += 1;
    if (')}]'.includes(ch)) depth -= 1;
    if (ch === '=' && body[i + 1] === '>') seenArrow = true;
    cur += ch;
  }
  if (cur.trim()) arms.push(cur);

  const map = {};
  for (const raw of arms) {
    const idx = raw.indexOf('=>');
    if (idx < 0) continue;
    const label = raw.slice(0, idx);
    if (/other/.test(label)) continue;
    const target = raw.slice(idx + 2).replace(/\s+/g, ' ').trim();
    const kinds = [...label.matchAll(/"([^"]+)"/g)].map((x) => x[1]);
    if (!kinds.length) continue;
    const segs = target.replace(/[{}]/g, ' ').split('(')[0].trim().split('::');
    for (const k of kinds) map[k] = { target, segs };
  }
  return map;
}

function resolveLocation(segs) {
  if (!segs || segs.length < 2) return null;
  if (segs[0].startsWith('horosa_')) {
    const crate = segs[0].replace(/_/g, '-');
    if (segs.length >= 3) return { file: `rust/${crate}/src/${segs[1]}.rs`, fn: segs[2] };
    return { file: `rust/${crate}/src/lib.rs`, fn: segs[1] };
  }
  if (segs[0] === 'kinds') {
    const bucket = segs[1].replace(/_/g, '-');
    const file = `rust/xuanyu-contract/src/kinds/${bucket}/${segs[2].replace(/_/g, '-')}.rs`;
    return { file, fn: segs[3] || segs[2] };
  }
  return { file: `rust/xuanyu-contract/src/${segs[0]}.rs`, fn: segs[1] };
}

function fnLineOf(file, fnName) {
  if (!exists(file)) return null;
  const lines = readLines(file);
  const esc = fnName.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
  const re = new RegExp(`^([ \\t]*)(?:pub(?:\\([a-z]+\\))?[ \\t]+)?(?:async[ \\t]+)?(?:const[ \\t]+)?fn[ \\t]+${esc}[ \\t]*\\(`);
  for (let i = 0; i < lines.length; i += 1) {
    if (re.test(lines[i])) {
      let attr = '';
      for (let j = Math.max(0, i - 4); j < i; j += 1) {
        if (/^[ \t]*#\[(tokio::)?test\]/.test(lines[j])) attr = lines[j].trim();
      }
      return { line: i + 1, attr };
    }
  }
  return null;
}

function readGoldens() {
  const dir = R(GOLDEN_DIR);
  const kinds = {};
  let catalog = null;
  let totalCases = 0;
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.json.gz')) continue;
    const buf = fs.readFileSync(path.join(dir, f));
    const json = JSON.parse(zlib.gunzipSync(buf).toString('utf8'));
    if (f === 'modules-catalog.json.gz') { catalog = Array.isArray(json) ? json.length : null; continue; }
    const kind = json.kind || f.replace('.json.gz', '');
    const cases = Array.isArray(json.cases) ? json.cases : [];
    kinds[kind] = cases.length;
    totalCases += cases.length;
  }
  const summary = JSON.parse(fs.readFileSync(path.join(dir, 'SUMMARY.json'), 'utf8'));
  const summaryTotal = (summary.kinds || []).reduce((a, k) => a + (k.cases || 0), 0);
  return { kinds, catalog, totalCases, summaryTotal };
}

function main() {
  const xtask = read(XTASK);
  const libSrc = read(LIB);
  const libLines = libSrc.split('\n');
  const types = parseTypeTables(xtask);
  const catalog = parseCatalog(libSrc);
  const dispatch = parseDispatch(libLines);
  const goldens = readGoldens();
  const bff = read(BFF_TEST);
  const exp = JSON.parse(read(EXPECTED));
  const all = JSON.parse(read(EXPECTED_ALL));
  const spec = JSON.parse(read(SPEC));

  const allKinds = ['A', 'B', 'C', 'D'].flatMap((t) => types[t].map((k) => ({ kind: k, type: t })));
  const typeSet = new Set(allKinds.map((x) => x.kind));
  const catalogKinds = catalog.map((c) => c.kind);
  const catalogSet = new Set(catalogKinds);

  const gates = [];
  const gate = (id, name, ok, detail) => gates.push({ id, name, ok: !!ok, detail });

  // G1
  const typesOk = ['A', 'B', 'C', 'D'].every((t) => types[t].length === EXPECTED_TYPES[t]);
  const setMatch = typeSet.size === 40 && catalogSet.size === 40 && allKinds.every((x) => catalogSet.has(x.kind));
  gate('G1', 'xtask KINDS_A..D 与 CATALOG 40 kind 一致 (A5/B17/C17/D1)',
    allKinds.length === 40 && typesOk && catalog.length === 40 && setMatch,
    `xtask=${allKinds.length} catalog=${catalog.length} types=${JSON.stringify({ A: types.A.length, B: types.B.length, C: types.C.length, D: types.D.length })}`);

  // G2
  const missingDispatch = [];
  const missingSplit = [];
  const missingFn = [];
  for (const { kind, type } of allKinds) {
    const splitPath = `rust/xuanyu-contract/src/kinds/${BUCKET[type]}/${kind}.rs`;
    if (!exists(splitPath)) missingSplit.push(kind);
    const arm = dispatch[kind];
    const loc = arm ? resolveLocation(arm.segs) : null;
    if (!loc) { missingDispatch.push(kind); continue; }
    if (!fnLineOf(loc.file, loc.fn)) missingFn.push(`${kind}:${loc.file}:${loc.fn}`);
  }
  gate('G2', 'compute_legacy_at_uncached 40/40 分派与拆桶文件一致',
    missingDispatch.length === 0 && missingSplit.length === 0 && missingFn.length === 0,
    `dispatched=${40 - missingDispatch.length}/40 split=${40 - missingSplit.length}/40 impl=${40 - missingFn.length}/40`
      + (missingDispatch.length ? ` missingDispatch=${missingDispatch.join(',')}` : '')
      + (missingSplit.length ? ` missingSplit=${missingSplit.join(',')}` : '')
      + (missingFn.length ? ` missingFn=${missingFn.join(',')}` : ''));

  // G3
  const goldenKinds = Object.keys(goldens.kinds).length;
  gate('G3', '金标 39 kind / 1168 例三方一致',
    goldenKinds === 39 && goldens.catalog === 39 && goldens.totalCases === 1168 &&
      goldens.summaryTotal === 1168 && /GOLDEN_TOTAL: u64 = 1168;/.test(xtask),
    `goldenKinds=${goldenKinds} cases=${goldens.totalCases} summary=${goldens.summaryTotal} catalog=${goldens.catalog}`);

  // G4
  const gateBlocked = allKinds.map((x) => x.kind).filter((k) => !goldens.kinds[k]);
  gate('G4', '单技法门禁与 lingqijing 无金标白名单',
    /--kinds/.test(xtask) && /--type/.test(xtask) && gateBlocked.length === 1 &&
      gateBlocked[0] === 'lingqijing' && /"lingqijing"/.test(bff) && /EXPECTED_WITHOUT_BFF_GOLDEN/.test(bff),
    `pass=${40 - gateBlocked.length} blocked=${gateBlocked.join(',')}`);

  // G5
  const badTests = [];
  for (const { kind } of allKinds) {
    const ev = TEST_EVIDENCE[kind];
    if (!ev) { badTests.push(`${kind}:unlisted`); continue; }
    const hit = fnLineOf(ev[0], ev[1]);
    if (!hit || !/#\[(tokio::)?test\]/.test(hit.attr || '')) badTests.push(`${kind}:${ev[0]}:${ev[1]}`);
  }
  gate('G5', '40/40 专属 Rust 测试证据存在',
    badTests.length === 0,
    `verified=${40 - badTests.length}/40` + (badTests.length ? ` missing=${badTests.join(',')}` : ''));

  // G6
  const expRows = exp.kinds.reduce((a, k) => a + k.assertions.length, 0);
  const specKinds = Object.keys(spec);
  const specInCat = specKinds.every((k) => catalogSet.has(k));
  gate('G6', '结论断言与 spec.json 覆盖',
    exp.kinds.length === 39 && expRows === 182 && exp.lingqijing.assertions.length === 6 &&
      all.totals.rows === 5500 && all.totals.cases === 1168 && specKinds.length === 39 && specInCat,
    `expKinds=${exp.kinds.length} expRows=${expRows} lingqijing=${exp.lingqijing.assertions.length} allRows=${all.totals.rows} spec=${specKinds.length}`);

  // G7
  const refTxt = read(LINGQI_REF);
  const pinM = refTxt.match(/PINNED_SHA256\s*=\s*\{([\s\S]*?)\};/);
  const pins = pinM ? [...pinM[1].matchAll(/'([^']+)':\s*'([0-9a-f]{64})'/g)].map((x) => ({ file: x[1], sha: x[2] })) : [];
  const oracle = JSON.parse(read(LINGQI_ORACLE));
  const pinOk = pins.length === 2 &&
    pins.some((p) => p.file === 'core/lingqiCast.js' && p.sha === oracle.sourceAlgorithmSha256) &&
    pins.some((p) => p.file === 'data/lingqiJing.js' && p.sha === oracle.sourceCorpusSha256);
  gate('G7', 'D 类 lingqijing SHA-256 与 oracle 一致', pinOk, `pins=${pins.length} oracleMatch=${pinOk}`);

  // G8
  const dead = ['web/src/platform/calcBridge.ts', 'web/src/runtime/CalculationGateway.ts'].filter((p) => exists(p));
  const hookOk = exists(HOOK_REL) && /\/charts\/calculate/.test(read(HOOK_REL));
  const decor = exists(DECOR_REL) ? read(DECOR_REL) : '';
  const decorOk = ['notFetched', 'fetchFailed', 'notProvided'].every((n) => new RegExp(`export (function|const) ${n}\\b`).test(decor));
  const rendererFiles = walkFiles(R('web/src/renderers'), /\.(ts|tsx|js)$/);
  const bannedHits = ['未接线', '白名单缺口'].map((w) => ({
    w,
    n: rendererFiles.reduce((s, f) => s + ((fs.readFileSync(f, 'utf8').match(new RegExp(w, 'g')) || []).length), 0),
  })).filter((x) => x.n > 0);
  gate('G8', '前端渲染链路卫生（死桥已删/统一取数/降级三分法/无禁词）',
    dead.length === 0 && hookOk && decorOk && bannedHits.length === 0,
    `dead=${dead.length} hook=${hookOk} decor=${decorOk} banned=${bannedHits.length}`);

  let failed = 0;
  for (const g of gates) {
    if (!g.ok) failed += 1;
    console.log(`${g.ok ? 'PASS' : 'FAIL'} ${g.id} ${g.name} (${g.detail})`);
  }
  const summary = `${failed === 0 ? 'OK' : 'FAIL'} technique-invariants: ${failed === 0 ? `${gates.length}/${gates.length} gates passed` : `${failed}/${gates.length} gates failed`}`;
  console.log(summary);
  process.exit(failed === 0 ? 0 : 1);
}

main();
