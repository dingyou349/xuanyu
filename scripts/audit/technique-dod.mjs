#!/usr/bin/env node
// scripts/audit/technique-dod.mjs — 40 kind 阶段验收看板自检（零依赖）。
// 真值源：rust/xtask/src/main.rs 的 KINDS_A..D、rust/horosa-contract/src/lib.rs 的
// calculate_legacy_at、rust/server-rs/tests/goldens/*.json.gz、scripts/conclusion-assertions/
// 的 expected.json / expected-all.json、scripts/parity/lingqi-ref.mjs 的 PINNED_SHA256。
// 用法：node scripts/audit/technique-dod.mjs            打印看板 + 写 .artifacts/technique-dod.json
//       node scripts/audit/technique-dod.mjs --write    另生成 docs/parity/2026-10-23-technique-dod-board.md
//       node scripts/audit/technique-dod.mjs --check    7 条 frozen 门 + 文档一致性，不一致 exit 1
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const BT = String.fromCharCode(96);
const cs = (s) => BT + s + BT;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const R = (p) => path.join(ROOT, p);
const read = (p) => fs.readFileSync(R(p), 'utf8');
const readLines = (p) => read(p).split('\n');

const XTASK = 'rust/xtask/src/main.rs';
const LIB = 'rust/horosa-contract/src/lib.rs';
const GOLDEN_DIR = 'rust/server-rs/tests/goldens';
const BFF_TEST = 'rust/server-rs/tests/bff_goldens.rs';
const EXPECTED = 'scripts/conclusion-assertions/expected.json';
const EXPECTED_ALL = 'scripts/conclusion-assertions/expected-all.json';
const LINGQI_REF = 'scripts/parity/lingqi-ref.mjs';
const LINGQI_ORACLE = 'web/src-tauri/test-data/lingqi-original-oracle.json';
const DOC = 'docs/parity/2026-10-23-technique-dod-board.md';
const JSON_OUT = '.artifacts/technique-dod.json';
const BUCKET = { A: 'a-java-native', B: 'b-vendor-python', C: 'c-python-core', D: 'd-frontend-js' };
const EXPECTED_TYPES = { A: 5, B: 17, C: 17, D: 1 };
// 2026-10-23 补齐：analysis / jinkou 的专属金标测试已落地（analysis.rs 的 analysis_golden、
// jinkou.rs 的 jinkou_golden），40 kind 全部有专属测试证据；此表保留为空表以便未来登记。
const EXPECTED_NO_TEST = {};

// 专属测试证据：kind -> [文件, 测试函数名]；行号实时解析，不钉死（防并发改动误报）。
const TEST_EVIDENCE = {
  'bazi': ['rust/astrostudycn/tests/goldens.rs', 'bazi_goldens'],
  'ziwei': ['rust/astrostudycn/tests/goldens.rs', 'ziwei_goldens'],
  // 2026-10-23 拆桶：A 类五个 kind 的实现与专属测试都搬进 kinds/a-java-native/。
  'liureng-gods': ['rust/horosa-contract/src/kinds/a-java-native/liureng-gods.rs', 'fill_xun_matches_reference_cases'],
  'nongli': ['rust/horosa-contract/src/kinds/a-java-native/nongli.rs', 'nongli_golden'],
  'calendar': ['rust/horosa-contract/src/kinds/a-java-native/calendar.rs', 'calendar_golden'],
  'analysis': ['rust/horosa-contract/src/kinds/c-python-core/analysis.rs', 'analysis_golden'],
  'jinkou': ['rust/horosa-contract/src/kinds/b-vendor-python/jinkou.rs', 'jinkou_golden'],
  'qimen': ['rust/horosa-engine/tests/qimen_core_golden.rs', 'rust_bff_reproduces_original_qimen_golden_contract'],
  // 原指向 rust/horosa-engine/tests/taiyi_oracle.rs::find_cal_144 —— 该文件在 88e79578
  // （finish section removal）中随 horosa-engine 旧测试一并删除，此表未同步，导致本脚本
  // 抛 ENOENT 直接退出（m0.sh 会在此中断）。改指现存专属测试；taiyi 的金标覆盖不受影响
  // （goldens/taiyi.json.gz 76 例 + 结论断言 5 条）。
  'taiyi': ['rust/horosa-contract/src/domains/divination/taiyi.rs', 'test_taiyi_contract_structure'],
  'wangji': ['rust/horosa-contract/src/kinds/b-vendor-python/wangji.rs', 'wangji_golden'],
  'wuzhao': ['rust/kinwuzhao/tests/stage_all.rs', 'all_valid_source_results'],
  'taixuan': ['rust/horosa-contract/src/kinds/b-vendor-python/taixuan.rs', 'taixuan_golden'],
  'jingjue': ['rust/horosa-contract/src/kinds/b-vendor-python/jingjue.rs', 'jingjue_golden'],
  'shenyishu': ['rust/horosa-contract/src/kinds/b-vendor-python/shenyishu.rs', 'shenyishu_golden'],
  'geomancy': ['rust/horosa-contract/src/kinds/b-vendor-python/geomancy.rs', 'geomancy_goldens'],
  'shaozi': ['rust/horosa-contract/src/kinds/b-vendor-python/shaozi.rs', 'shaozi_golden'],
  'tieban': ['rust/kintieban/src/lib.rs', 'b01_calculate_matches_golden_constants'],
  'fendjing': ['rust/horosa-contract/src/kinds/b-vendor-python/fendjing.rs', 'fendjing_golden'],
  'beiji': ['rust/horosa-contract/src/kinds/b-vendor-python/beiji.rs', 'beiji_golden'],
  'nanji': ['rust/horosa-contract/src/kinds/b-vendor-python/nanji.rs', 'nanji_golden'],
  'chunzi': ['rust/horosa-contract/src/kinds/b-vendor-python/chunzi.rs', 'chunzi_golden'],
  'xianqin': ['rust/horosa-contract/src/kinds/b-vendor-python/xianqin.rs', 'xianqin_golden'],
  'qizhengkin': ['rust/horosa-contract/src/kinds/b-vendor-python/qizhengkin.rs', 'golden_matches_original_bff'],
  'astrology': ['rust/horosa-contract/src/kinds/c-python-core/astrology.rs', 'astrology_golden'],
  'synastry': ['rust/horosa-contract/src/kinds/c-python-core/synastry.rs', 'synastry_golden'],
  'composite': ['rust/horosa-contract/src/kinds/c-python-core/composite.rs', 'composite_golden'],
  'india': ['rust/horosa-contract/src/kinds/c-python-core/india.rs', 'india_golden'],
  'solarreturn': ['rust/horosa-contract/src/kinds/c-python-core/solarreturn.rs', 'solarreturn_golden'],
  'lunarreturn': ['rust/horosa-contract/src/kinds/c-python-core/lunarreturn.rs', 'lunarreturn_golden'],
  'harmonic': ['rust/horosa-western/src/astro_original_derived_goldens.rs', 'actual_original_harmonic_9_planets_and_whole_from_asc'],
  'draconic': ['rust/horosa-western/src/astro_original_derived_goldens.rs', 'actual_original_draconic_true_node_and_13_positions'],
  'relocation': ['rust/horosa-western/src/astro_original_derived_goldens.rs', 'real_original_beijing_to_shanghai_relocation_retains_ut_and_planets'],
  'germany': ['rust/horosa-contract/src/kinds/c-python-core/germany.rs', 'germany_golden'],
  'secondary': ['rust/horosa-service/tests/predict_native_secondary_source.rs', 'secondary_source_kernels_share_tauri_envelope'],
  'profection': ['rust/horosa-contract/src/kinds/c-python-core/profection.rs', 'profection_golden'],
  'solararc': ['rust/horosa-contract/src/kinds/c-python-core/solararc.rs', 'solararc_golden'],
  'planetaryarc': ['rust/horosa-contract/src/kinds/c-python-core/planetaryarc.rs', 'planetaryarc_golden'],
  'zodiacalrelease': ['rust/horosa-contract/src/kinds/c-python-core/zodiacalrelease.rs', 'zodiacalrelease_golden'],
  'chart3d': ['rust/horosa-western/src/chart3d_state.rs', 'geo_chart3d_is_real_ephemeris_and_honors_options'],
  'lingqijing': ['rust/horosa-core-abi/tests/abi_goldens.rs', 'lingqijing_is_implemented_and_matches_library'],
};

function parseTypeTables() {
  const txt = read(XTASK);
  const out = {};
  const re = /const KINDS_([A-D]): &\[&str\] = &\[([\s\S]*?)\];/g;
  let m;
  while ((m = re.exec(txt))) out[m[1]] = [...m[2].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
  if (Object.keys(out).length !== 4) throw new Error('xtask KINDS_A..D 解析失败');
  return out;
}

function fnLineOf(file, fnName) {
  const lines = readLines(file);
  const esc = fnName.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
  const re = new RegExp('^([ \\t]*)(?:pub(?:\\([a-z]+\\))?[ \\t]+)?(?:async[ \\t]+)?(?:const[ \\t]+)?fn[ \\t]+' + esc + '[ \\t]*\\(');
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

function parseDispatch() {
  const lines = readLines(LIB);
  const start = lines.findIndex((l) => l.includes('fn calculate_legacy_at'));
  if (start < 0) throw new Error('lib.rs 找不到 calculate_legacy_at');
  let end = start + 1;
  while (end < lines.length && !/^\}/.test(lines[end])) end += 1;
  let bodyStart = start + 1;
  while (bodyStart < end && !lines[bodyStart].includes('match v.module.kind')) bodyStart += 1;
  bodyStart += 1; // 跳过 match 行
  const body = lines.slice(bodyStart, end).filter((l) => !/^[ \t]*\/\//.test(l)).join('\n');

  // Rust match 臂以逗号或「块体 + 下一个标签」结束：块体结尾可能没有逗号，
  // 所以既在 depth 0 的逗号切分，也在 depth 0 遇到下一个引号标签或 other 关键字时切分。
  const arms = [];
  let cur = '';
  let depth = 0;
  let inStr = false;
  let seenArrow = false;
  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i];
    if (inStr) {
      cur += ch;
      if (ch === '"' && body[i - 1] !== String.fromCharCode(92)) inStr = false;
      continue;
    }
    if (depth === 0 && seenArrow) {
      const startsOther = body.startsWith('other', i) && /\s/.test(body[i - 1] || ' ') &&
        !/[A-Za-z0-9_]/.test(body[i - 1] || ' ');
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
    if (segs.length >= 3) return { file: 'rust/' + crate + '/src/' + segs[1] + '.rs', fn: segs[2] };
    return { file: 'rust/' + crate + '/src/lib.rs', fn: segs[1] };
  }
  if (segs[0] === 'kinds') {
    // 2026-10-23 拆桶后分派目标形如 kinds::a_java_native::bazi::bazi：
    // segs = [kinds, a_java_native, bazi, bazi] → 文件 kinds/a-java-native/bazi.rs、函数 bazi。
    const bucket = segs[1].replace(/_/g, '-');
    const file = 'rust/horosa-contract/src/kinds/' + bucket + '/' + segs[2].replace(/_/g, '-') + '.rs';
    return { file, fn: segs[3] || segs[2] };
  }
  return { file: 'rust/horosa-contract/src/' + segs[0] + '.rs', fn: segs[1] };
}

function readGoldens() {
  const dir = R(GOLDEN_DIR);
  const out = { kinds: {}, catalog: null, summary: null, totalCases: 0, summaryTotal: 0 };
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.json.gz')) continue;
    const buf = fs.readFileSync(path.join(dir, f));
    const json = JSON.parse(zlib.gunzipSync(buf).toString('utf8'));
    if (f === 'modules-catalog.json.gz') { out.catalog = Array.isArray(json) ? json.length : null; continue; }
    const kind = json.kind || f.replace('.json.gz', '');
    const cases = Array.isArray(json.cases) ? json.cases : [];
    out.kinds[kind] = {
      cases: cases.length,
      gzBytes: buf.length,
      firstCaseId: cases[0] ? cases[0].id : null,
      generatedAt: json.generatedAt || null,
    };
    out.totalCases += cases.length;
  }
  out.summary = JSON.parse(fs.readFileSync(path.join(dir, 'SUMMARY.json'), 'utf8'));
  out.summaryTotal = (out.summary.kinds || []).reduce((a, k) => a + (k.cases || 0), 0);
  return out;
}

function readAssertions() {
  const exp = JSON.parse(read(EXPECTED));
  const all = JSON.parse(read(EXPECTED_ALL));
  const kindRows = {};
  for (const k of exp.kinds) kindRows[k.kind] = k.assertions.length;
  const caseRows = {};
  for (const k of all.kinds) caseRows[k.kind] = k.cases.reduce((a, c) => a + (c.values ? c.values.length : 0), 0);
  return {
    kindRows,
    caseRows,
    lingqijingRows: exp.lingqijing.assertions.length,
    kindTotal: Object.values(kindRows).reduce((a, b) => a + b, 0),
    caseRowsTotal: all.totals.rows,
    expectedTotals: all.totals,
  };
}

function readDPins() {
  const txt = read(LINGQI_REF);
  const m = txt.match(/PINNED_SHA256\s*=\s*\{([\s\S]*?)\};/);
  if (!m) return [];
  return [...m[1].matchAll(/'([^']+)':\s*'([0-9a-f]{64})'/g)].map((x) => ({ file: x[1], sha: x[2] }));
}

function build() {
  const types = parseTypeTables();
  const dispatch = parseDispatch();
  const goldens = readGoldens();
  const assertions = readAssertions();
  const pins = readDPins();
  const kindsDirExists = fs.existsSync(R('rust/horosa-contract/src/kinds'));
  if (process.argv.includes('--debug')) console.log('DISPATCH ' + JSON.stringify(Object.fromEntries(Object.entries(dispatch).map(([k, v]) => [k, v.segs.join('|')])), null, 0));
  const bff = read(BFF_TEST);
  const xtask = read(XTASK);

  const kinds = [];
  for (const t of ['A', 'B', 'C', 'D']) {
    for (const kind of types[t]) {
      const arm = dispatch[kind];
      const loc = arm ? resolveLocation(arm.segs) : null;
      const aimpl = loc ? fnLineOf(loc.file, loc.fn) : null;
      const g = goldens.kinds[kind] || null;
      const ev = TEST_EVIDENCE[kind];
      let test = null;
      if (ev) {
        const hit = fnLineOf(ev[0], ev[1]);
        test = hit ? { file: ev[0], fn: ev[1], line: hit.line, attr: hit.attr } : { file: ev[0], fn: ev[1], line: null, attr: null };
      }
      const gaps = [];
      if (!fs.existsSync(R('rust/horosa-contract/src/kinds/' + BUCKET[t] + '/' + kind + '.rs'))) gaps.push('未拆分');
      if (!test) gaps.push('无专属测试');
      if (!g) gaps.push('无金标');
      kinds.push({
        kind,
        type: t,
        bucket: BUCKET[t],
        targetPath: 'rust/horosa-contract/src/kinds/' + BUCKET[t] + '/' + kind + '.rs',
        dispatch: loc && aimpl ? { call: arm.target, file: loc.file, line: aimpl.line } : null,
        impl: loc && aimpl ? { file: loc.file, fn: loc.fn, line: aimpl.line } : null,
        goldens: g,
        gate: g ? 'PASS' : 'BLOCKED',
        test,
        assertions: {
          kindRows: kind === 'lingqijing' ? assertions.lingqijingRows : (assertions.kindRows[kind] || 0),
          caseRows: assertions.caseRows[kind] || 0,
        },
        dPin: t === 'D' ? pins : null,
        gaps,
      });
    }
  }

  const counts = {
    kinds: kinds.length,
    types: Object.fromEntries(['A', 'B', 'C', 'D'].map((t) => [t, types[t].length])),
    split: kinds.filter((k) => fs.existsSync(R(k.targetPath))).length,
    goldenKinds: kinds.filter((k) => k.goldens).length,
    goldenCases: goldens.totalCases,
    dedicatedTests: kinds.filter((k) => k.test && k.test.line).length,
    missingTests: kinds.filter((k) => !k.test).map((k) => k.kind),
    gatePass: kinds.filter((k) => k.gate === 'PASS').length,
    gateBlocked: kinds.filter((k) => k.gate !== 'PASS').map((k) => k.kind),
    kindAssertRows: assertions.kindTotal,
    lingqijingRows: assertions.lingqijingRows,
    caseAssertRows: assertions.caseRowsTotal,
  };

  const gates = [];
  const gate = (id, name, ok, detail) => gates.push({ id, name, ok: !!ok, detail });
  gate('G1', '40 kind 且类型分布 A5/B17/C17/D1',
    counts.kinds === 40 && ['A', 'B', 'C', 'D'].every((t) => counts.types[t] === EXPECTED_TYPES[t]) && new Set(kinds.map((k) => k.kind)).size === 40,
    'kinds=' + counts.kinds + ' types=' + JSON.stringify(counts.types));
  gate('G2', '40/40 在 calculate_legacy_at 定位到 文件:fn',
    kinds.every((k) => k.impl && k.impl.line) && counts.kinds === 40,
    'located=' + kinds.filter((k) => k.impl).length + '/40');
  gate('G3', '金标 39 kind / 1168 例，与 SUMMARY、xtask GOLDEN_TOTAL 三方一致',
    counts.goldenKinds === 39 && goldens.totalCases === 1168 && goldens.summaryTotal === goldens.totalCases &&
      /GOLDEN_TOTAL: u64 = 1168;/.test(xtask) && goldens.catalog === 39,
    'goldenKinds=' + counts.goldenKinds + ' cases=' + goldens.totalCases + ' summary=' + goldens.summaryTotal + ' catalog=' + goldens.catalog);
  gate('G4', '单技法门禁：xtask 有 --kinds/--type；PASS=39，仅 lingqijing BLOCKED 且白名单登记',
    /--kinds/.test(xtask) && /--type/.test(xtask) && counts.gatePass === 39 && counts.gateBlocked.length === 1 &&
      counts.gateBlocked[0] === 'lingqijing' && /"lingqijing"/.test(bff) && /EXPECTED_WITHOUT_BFF_GOLDEN/.test(bff),
    'pass=' + counts.gatePass + ' blocked=' + counts.gateBlocked.join(','));
  const noTestOk = counts.missingTests.length === 0;
  gate('G5', '专属测试 40/40（analysis / jinkou 已补，证据 file:line 实时复核）',
    counts.dedicatedTests === 40 && noTestOk && kinds.every((k) => !k.test || (k.test.line && /#\[(tokio::)?test\]/.test(k.test.attr || ''))),
    'pass=' + counts.dedicatedTests + ' missing=' + counts.missingTests.slice().sort().join(','));
  gate('G6', '结论断言：kind 级 39（182 行）+ lingqijing 6 行，例级 5500 行 / 1168 例',
    Object.keys(assertions.kindRows).length === 39 && assertions.kindTotal === 182 && assertions.lingqijingRows === 6 &&
      assertions.caseRowsTotal === 5500 && assertions.expectedTotals.cases === 1168,
    'kindRows=' + assertions.kindTotal + ' lingqijing=' + assertions.lingqijingRows + ' caseRows=' + assertions.caseRowsTotal);
  const oracle = JSON.parse(read(LINGQI_ORACLE));
  const pinOk = pins.length === 2 && pins.every((p) => /^[0-9a-f]{64}$/.test(p.sha)) &&
    pins.some((p) => p.file === 'core/lingqiCast.js' && p.sha === oracle.sourceAlgorithmSha256) &&
    pins.some((p) => p.file === 'data/lingqiJing.js' && p.sha === oracle.sourceCorpusSha256);
  gate('G7', 'D 类参考 sha 钉死 2 个 64-hex，且与 lingqi oracle 的 source*Sha256 一致', pinOk, 'pins=' + pins.length + ' oracleMatch=' + pinOk);

  return {
    schema: 'horosa.technique-dod/1',
    generatedAt: new Date().toISOString(),
    sources: {
      types: XTASK,
      dispatch: LIB,
      goldens: GOLDEN_DIR + '/SUMMARY.json',
      assertions: [EXPECTED, EXPECTED_ALL],
      dpin: LINGQI_REF,
      oracle: LINGQI_ORACLE,
      bffTest: BFF_TEST,
    },
    counts,
    gates,
    kinds,
    totals: {
      kinds: counts.kinds,
      buckets: BUCKET,
      split: counts.split,
      goldenCases: counts.goldenCases,
      kindAssertRows: counts.kindAssertRows,
      lingqijingAssertRows: counts.lingqijingRows,
      caseAssertRows: counts.caseAssertRows,
    },
    notes: EXPECTED_NO_TEST,
  };
}

function pad(s, n) {
  const w = [...String(s)].reduce((a, ch) => a + (ch.charCodeAt(0) > 127 ? 2 : 1), 0);
  return String(s) + ' '.repeat(Math.max(1, n - w));
}

function renderDoc(model) {
  const L = [];
  const byType = { A: [], B: [], C: [], D: [] };
  for (const k of model.kinds) byType[k.type].push(k);
  const c = model.counts;
  const fence = BT + BT + BT;
  L.push('# 40 kind 阶段验收看板（机器化自检）');
  L.push('');
  L.push('本文由 ' + cs('node scripts/audit/technique-dod.mjs --write') + ' 生成，数字全部来自脚本对真值源的实测；手改无效（' + cs('--check') + ' 判 FAIL）。');
  L.push('');
  L.push('## 0. 口径（每条写死真值源）');
  L.push('');
  L.push('1. **type / bucket**：' + cs(XTASK) + ' 的 ' + cs('KINDS_A..D') + '；bucket 目录名取 ' + cs('docs/architecture/2026-10-23-type-migration-plan.md:43-58') + '（A 对应 a-java-native 等）。');
  L.push('2. **当前实现位置**：解析 ' + cs(LIB) + ' 的 ' + cs('calculate_legacy_at') + ' 分派表后映射到目标 crate 文件并定位 fn 行，不抄记忆值。');
  L.push('3. **目标模块路径**：' + cs('rust/horosa-contract/src/kinds/<bucket>/<kind>.rs') + '，存在性由脚本 stat 判定（本轮 ' + c.split + '/40 已拆分）。');
  L.push('4. **金标例数**：' + cs(GOLDEN_DIR + '/<kind>.json.gz') + ' 的 cases.length，与 SUMMARY.json 合计 1168 交叉校验；lingqijing 无 BFF 金标记 N/A（走 ' + cs(LINGQI_ORACLE) + '）。');
  L.push('5. **单技法门禁**：PASS 当且仅当该 kind 有金标文件（' + cs('HOROSA_GOLDEN_KINDS') + ' 过滤需要它，见 ' + cs(BFF_TEST + ':188-199') + '）；参数本身已存在（' + cs(XTASK + ':219-265') + '），lingqijing 被 ' + cs(':193-196') + ' 的前置 assert 挡住故记 BLOCKED（--type D 同因不可用）。');
  L.push('6. **专属测试**：按冻结表解析 file:fn 并校验上文含 #[test]/#[tokio::test]；解析不到即 MISSING，不猜。');
  L.push('7. **结论断言行数**：kind 级取 ' + cs(EXPECTED) + '（39 kind 共 182 行，lingqijing 6 行）；例级取 ' + cs(EXPECTED_ALL) + ' 的 totals.rows=5500。');
  L.push('8. **D 类 sha 钉死**：' + cs(LINGQI_REF + ':31-34') + ' 的 PINNED_SHA256，并与 ' + cs(LINGQI_ORACLE) + ' 的 sourceAlgorithmSha256 / sourceCorpusSha256 互校。');
  L.push('');
  L.push('## 1. 主表（40 kind）');
  L.push('');
  L.push('| ' + pad('kind', 14) + '| ' + pad('type', 5) + '| ' + pad('现位置 file:fn@line', 50) + '| ' + pad('目标 kinds/<bucket>/', 26) + '| ' + pad('金标', 7) + '| ' + pad('门禁', 8) + '| ' + pad('专属测试', 36) + '| ' + pad('断言 kind/例', 12) + '| 缺口 |');
  L.push('|' + '---|'.repeat(9));
  for (const k of model.kinds) {
    const impl = k.impl ? k.impl.file.replace('rust/horosa-contract/src/', 'hc/').replace('rust/', '') + ':' + k.impl.fn + '@' + k.impl.line : 'MISSING';
    const gold = k.goldens ? String(k.goldens.cases) : 'N/A';
    const test = k.test && k.test.line ? k.test.file.replace('rust/', '') + ':' + k.test.line : 'MISSING';
    const gap = k.gaps.length ? k.gaps.join('+') : '—';
    L.push('| ' + pad(k.kind, 14) + '| ' + pad(k.type, 5) + '| ' + pad(impl, 50) + '| ' + pad(k.targetPath.replace('rust/horosa-contract/src/kinds/', ''), 26) + '| ' + pad(gold, 7) + '| ' + pad(k.gate, 8) + '| ' + pad(test, 36) + '| ' + pad(k.assertions.kindRows + '/' + k.assertions.caseRows, 12) + '| ' + gap + ' |');
  }
  L.push('');
  L.push('合计：kinds=' + c.kinds + '，金标 kind=' + c.goldenKinds + '，金标例=' + c.goldenCases + '，门禁 PASS=' + c.gatePass + '，专属测试=' + c.dedicatedTests + '，kind 级断言行=' + c.kindAssertRows + '，例级断言行=' + c.caseAssertRows + '。');
  L.push('');
  L.push('## 2. 按类型小结');
  L.push('');
  L.push('| type | bucket | 技法数 | 已拆分 | 有专属测试 | 金标例数 | kind 级断言 | 门禁可用 | 仍缺 |');
  L.push('|---|---|---|---|---|---|---|---|---|');
  for (const t of ['A', 'B', 'C', 'D']) {
    const ks = byType[t];
    const cases = ks.reduce((a, k) => a + (k.goldens ? k.goldens.cases : 0), 0);
    const rows = ks.reduce((a, k) => a + k.assertions.kindRows, 0);
    const gateOk = ks.filter((k) => k.gate === 'PASS').length;
    const split = ks.filter((k) => !k.gaps.includes('未拆分')).length;
    const lack = [];
    const noTest = ks.filter((k) => !k.test).map((k) => k.kind);
    if (noTest.length) lack.push('无专属测试：' + noTest.join(','));
    const noGolden = ks.filter((k) => !k.goldens).map((k) => k.kind);
    if (noGolden.length) lack.push('无金标：' + noGolden.join(','));
    L.push('| ' + t + ' | ' + BUCKET[t] + ' | ' + ks.length + ' | ' + split + ' | ' + ks.filter((k) => k.test).length + ' | ' + cases + ' | ' + rows + ' | ' + gateOk + '/' + ks.length + ' | ' + (lack.length ? lack.join('；') : '—') + ' |');
  }
  L.push('');
  L.push('## 3. frozen 自检（7 条）');
  L.push('');
  L.push('| 门 | 断言 | 结果 | 实测 |');
  L.push('|---|---|---|---|');
  for (const g of model.gates) L.push('| ' + g.id + ' | ' + g.name + ' | ' + (g.ok ? 'PASS' : 'FAIL') + ' | ' + g.detail + ' |');
  L.push('');
  L.push('## 4. 下一步工单候选（按性价比排序，每条带验收命令）');
  L.push('');
  L.push('1. **A/B/C 类拆分**（' + c.split + '/40 → 40/40）：按 ' + cs('type-migration-plan.md:43-58') + ' 建 ' + cs('kinds/<bucket>/<kind>.rs') + '；验收 ' + cs('node scripts/audit/technique-dod.mjs --check') + ' 且主表「未拆分」缺口清零。');
  L.push('2. **D 类门禁修复**：' + cs(BFF_TEST + ':188-199') + ' 的过滤前置 assert 对无金标 kind 放行（或补 lingqijing 金标）；验收 ' + cs('cargo xtask verify-goldens --type D') + ' 不再 panic。');
  L.push('3. **analysis / jinkou 补专属测试**：这两个 kind 实测只有 bff_goldens 通用回放；补完后 G5 的 missing 应为空。');
  L.push('4. **断言面同步**：金标扩例后同步 ' + cs('npm run -s check:conclusion') + '，保证 G6 的 5500/1168 不漂移。');
  L.push('5. **D 类 sha 对拍入门禁**：pin 已与 oracle 一致，建议把 G7 的对拍并入 CI（当前只在本脚本内）。');
  L.push('');
  L.push('## 5. 复跑与产物');
  L.push('');
  L.push(fence);
  L.push('node scripts/audit/technique-dod.mjs           # 打印看板 + 写 ' + JSON_OUT);
  L.push('node scripts/audit/technique-dod.mjs --write   # 另生成本文');
  L.push('node scripts/audit/technique-dod.mjs --check   # 7 门 + 文档一致性，不一致 exit 1');
  L.push(fence);
  L.push('');
  L.push('产物：' + cs(JSON_OUT) + '（schema ' + cs('horosa.technique-dod/1') + '）、' + cs(DOC) + '（本文）。');
  return L.join('\n') + '\n';
}

function main() {
  const argv = process.argv.slice(2);
  const model = build();
  fs.mkdirSync(R('.artifacts'), { recursive: true });
  fs.writeFileSync(R(JSON_OUT), JSON.stringify(model, null, 2) + '\n');
  if (argv.includes('--write')) {
    fs.writeFileSync(R(DOC), renderDoc(model));
    console.log('wrote ' + DOC);
  }
  const head = model.kinds.slice(0, 3).map((k) => k.kind + ' type=' + k.type +
    ' impl=' + (k.impl ? k.impl.file + ':' + k.impl.fn + '@' + k.impl.line : 'MISSING') +
    ' golden=' + (k.goldens ? k.goldens.cases : 'N/A') + ' gate=' + k.gate +
    ' test=' + (k.test && k.test.line ? k.test.file + ':' + k.test.line : 'MISSING')).join('\n');
  console.log(head);
  console.log('missingImpl=' + model.kinds.filter((k) => !k.impl).map((k) => k.kind).join(',') + ' | missingTest=' + model.kinds.filter((k) => !k.test || !k.test.line).map((k) => k.kind).join(','));
  console.log('kinds=' + model.counts.kinds + ' types=' + JSON.stringify(model.counts.types) +
    ' split=' + model.counts.split + '/40 goldens=' + model.counts.goldenKinds + '/' + model.counts.goldenCases +
    ' cases gatePass=' + model.counts.gatePass + ' tests=' + model.counts.dedicatedTests +
    ' assertRows=' + model.counts.kindAssertRows + '+lingqi' + model.counts.lingqijingRows + '/' + model.counts.caseAssertRows);
  for (const g of model.gates) console.log(g.id + ' ' + (g.ok ? 'PASS' : 'FAIL') + ' ' + g.name + ' [' + g.detail + ']');
  if (argv.includes('--check')) {
    const docExists = fs.existsSync(R(DOC));
    const doc = docExists ? read(DOC) : '';
    const docLines = docExists ? doc.split('\n').length - (doc.endsWith('\n') ? 1 : 0) : 0;
    const rows = (doc.match(/^\|\s*[a-z0-9-]+\s*\|\s*[A-D]\s*\|/gm) || []).length;
    const failed = model.gates.filter((g) => !g.ok);
    const checks = [
      ['frozen 7 门全 PASS', failed.length === 0],
      ['DOC 存在', docExists],
      ['DOC 行数 <= 200', docLines > 0 && docLines <= 200],
      ['DOC 主表 40 行', rows === 40],
      ['DOC 合计行与 JSON 一致', doc.includes('合计：kinds=' + model.counts.kinds + '，金标 kind=' + model.counts.goldenKinds +
        '，金标例=' + model.counts.goldenCases + '，门禁 PASS=' + model.counts.gatePass)],
    ];
    let bad = 0;
    for (const item of checks) {
      if (!item[1]) bad += 1;
      console.log((item[1] ? 'CHECK PASS ' : 'CHECK FAIL ') + item[0]);
    }
    console.log('docLines=' + docLines + ' rows=' + rows);
    if (bad) process.exit(1);
    console.log('CHECK PASS all');
    return;
  }
  if (model.gates.some((g) => !g.ok)) process.exit(1);
}

main();
