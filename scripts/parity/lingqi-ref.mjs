#!/usr/bin/env node
// 灵棋经参考实现对拍脚本（只读）。
// 真值来源：参考工程 Horosa-Web 的 astrostudyui/src/components/lingqi/（core/lingqiCast.js、
// data/lingqiJing.js、data/lingqiT2S.js、lingqiSnapshot.js）。本脚本只 import、不改参考工程，
// 也不安装任何包：node-forge 由同目录 lingqi-ref-forge.mjs（node:crypto 实现 sha256）顶替。
// 产出：
//   .artifacts/lingqi-ref/cases.json        全部对拍用例（参考 JS 计算的期望值）+ 参考源文件 sha256
//   web/src-tauri/test-data/lingqi-original-oracle.json（仅 --merge-oracle，追加 parityCases /
//   snapshotCases 两节，且写入前逐节复算既有 seeded/structural/time/wu/verse 必须完全一致）
// 用法：
//   node scripts/parity/lingqi-ref.mjs                 # 生成 artifacts 用例并校验 oracle 可复现
//   node scripts/parity/lingqi-ref.mjs --merge-oracle  # 校验通过后把新用例并入 oracle
//   LINGQI_REF_DIR=<dir> 覆盖参考工程 lingqi 目录（默认见 REF_DIR_DEFAULT）。
// 口径：所有随机面都必须由参考 JS 现算，禁止手抄期望值；脚本末尾打印 cases.json 的 sha256。

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ORACLE_PATH = path.join(ROOT, 'web/src-tauri/test-data/lingqi-original-oracle.json');
const OUT_DIR = path.join(ROOT, '.artifacts/lingqi-ref');
const OUT_JSON = path.join(OUT_DIR, 'cases.json');
const REF_DIR_DEFAULT = 'C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src/components/lingqi';
const REF_DIR = path.resolve(process.env.LINGQI_REF_DIR || REF_DIR_DEFAULT).replace(/\\/g, '/');
const FORGE_SHIM = new URL('./lingqi-ref-forge.mjs', import.meta.url).href;

// 参考源指纹（docs/parity/2026-10-10-lingqi-tarot-source-golden.md）；漂移即失败，防静默换源。
const PINNED_SHA256 = {
  'core/lingqiCast.js': '25f50600433ebd32b1295262e85cdb0bfc07c062f0b463cbb915ba481b1fae6d',
  'data/lingqiJing.js': '738d8255a64805ea42964d4f5c28a357650fa0f8be9a126e43790e086c3d5e43',
};

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const sha256Text = (s) => sha256(Buffer.from(s, 'utf8'));

// ── 只读 import：参考工程没有 package.json type:module，且 import 常省略 .js 扩展名 ──
function installHooks() {
  const refUrl = pathToFileURL(REF_DIR + '/').href;
  registerHooks({
    resolve(spec, ctx, next) {
      if (spec === 'node-forge') { return { url: FORGE_SHIM, shortCircuit: true }; }
      if (spec.startsWith('.') && !/\.(m|c)?js$/.test(spec) && ctx.parentURL && ctx.parentURL.startsWith(refUrl)) {
        const candidate = new URL(spec + '.js', ctx.parentURL).href;
        if (fs.existsSync(fileURLToPath(candidate))) { return { url: candidate, shortCircuit: true }; }
      }
      return next(spec, ctx);
    },
    load(url, ctx, next) {
      if (url.startsWith(refUrl) && url.endsWith('.js')) {
        return { format: 'module', source: fs.readFileSync(fileURLToPath(url), 'utf8'), shortCircuit: true };
      }
      return next(url, ctx);
    },
  });
}

async function loadReference() {
  if (!fs.existsSync(path.join(REF_DIR, 'core/lingqiCast.js'))) {
    throw new Error('参考工程目录不存在: ' + REF_DIR + '（可用 LINGQI_REF_DIR 覆盖）');
  }
  installHooks();
  const cast = await import(pathToFileURL(REF_DIR + '/core/lingqiCast.js').href);
  const jing = await import(pathToFileURL(REF_DIR + '/data/lingqiJing.js').href);
  const snap = await import(pathToFileURL(REF_DIR + '/lingqiSnapshot.js').href);
  const hashes = {
    'core/lingqiCast.js': sha256(fs.readFileSync(path.join(REF_DIR, 'core/lingqiCast.js'))),
    'data/lingqiJing.js': sha256(fs.readFileSync(path.join(REF_DIR, 'data/lingqiJing.js'))),
    'data/lingqiT2S.js': sha256(fs.readFileSync(path.join(REF_DIR, 'data/lingqiT2S.js'))),
    'lingqiSnapshot.js': sha256(fs.readFileSync(path.join(REF_DIR, 'lingqiSnapshot.js'))),
  };
  for (const [rel, want] of Object.entries(PINNED_SHA256)) {
    if (hashes[rel] !== want) {
      throw new Error('参考源指纹漂移: ' + rel + '\n  期望 ' + want + '\n  实测 ' + hashes[rel]);
    }
  }
  return { cast, jing, snap, hashes };
}

// moment 风格占时桩：computeTimeSeed 只读 value.format('YYYY'|'MM'|'DD'|'HH'|'mm')。
function momentLike(date, time) {
  const [y, mo, da] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  const p2 = (n) => String(n).padStart(2, '0');
  return {
    date: { value: { format: (f) => ({ YYYY: String(y), MM: p2(mo), DD: p2(da) })[f] } },
    time: { value: { format: (f) => ({ HH: p2(h), mm: p2(mi) })[f] } },
  };
}

// ── 固定用例表（顺序稳定，禁止依赖当前时间/随机） ──
const SEED_SPECIAL = ['', '0', '1', '7', '42', '123456789', '4294967295', 'seed-甲子-1', 't-460617882', 't-192810223', 'rnd-4294967295', 'starque-lingqi-0'];
const SEED_STARQUE = Array.from({ length: 120 }, (_, i) => 'starque-lingqi-' + i);
// 旧 oracle seededCases 的 126 个 seed（顺序即 scripts/import-lingqi-original.mjs 的历史顺序，复算须逐位一致）
const SEEDS_ORACLE = ['', '42', '0', 'seed-甲子-1', 't-192810223', 'rnd-4294967295', ...SEED_STARQUE];
const COUNTS_MATRIX = [
  [0, 0, 0], [0, 4, 0], [1, 0, 3], [1, 1, 1], [1, 1, 2], [1, 2, 3],
  [2, 1, 0], [2, 2, 2], [3, 1, 4], [3, 2, 1], [4, 0, 4], [4, 4, 4],
];
const PARITY_SEEDS = ['', '42', 'seed-甲子-1', 't-460617882', 'rnd-4294967295', 'starque-lingqi-7'];
const TIME_INPUTS = [
  { date: '2026-08-10', time: '15:29:11' }, { date: '1969-07-20', time: '20:17:00' },
  { date: '2000-02-29', time: '00:00:00' }, { date: '1987-09-04', time: '23:48:51' },
  { date: '2024-12-31', time: '23:59:59' }, { date: '2026-10-10', time: '06:07:33' },
];
const WU_INPUTS = [
  null, {}, { dayGanZi: '戊午' }, { dayGanZi: '甲午' },
  { bazi: { day: { stem: { cell: '戊' } } } }, { bazi: { day: { stem: { cell: '甲' } } } },
];
const SNAPSHOT_SPECS = [
  { name: 'plain-career-wu', counts: [1, 1, 1], opts: { question: '测', category: 'career', wuDay: true, timeLines: ['占时:2026-08-10 15:29'] } },
  { name: 'pure-yin-no-question', counts: [0, 0, 0], opts: {} },
  { name: 'all-sun', counts: [4, 4, 4], opts: { category: 'general' } },
  { name: 'zhu-all-off', counts: [1, 2, 3], opts: { zhuVisible: { yan: false, he: false, chen: false, liu: false } } },
  { name: 'ke-off', counts: [2, 2, 2], opts: { zhuVisible: { ke: false } } },
  { name: 'shi-off', counts: [3, 2, 1], opts: { zhuVisible: { shi: false } } },
  { name: 'wealth', counts: [4, 0, 4], opts: { category: 'wealth' } },
  { name: 'home', counts: [1, 3, 1], opts: { category: 'home' } },
  { name: 'marriage', counts: [2, 1, 0], opts: { category: 'marriage' } },
  { name: 'health', counts: [1, 1, 2], opts: { category: 'health' } },
  { name: 'lawsuit', counts: [3, 1, 4], opts: { category: 'lawsuit' } },
  { name: 'travel', counts: [0, 4, 0], opts: { category: 'travel', question: '出行' } },
];

// ── 参考侧计算 ──
function buildAll(ref) {
  const { cast, jing, snap } = ref;
  const guaOf = (c) => jing.findLingqiGua(c[0], c[1], c[2]);
  const seededCases = SEEDS_ORACLE.map((seed) => {
    const r = cast.castLingqi(seed);
    return { seed, expected: { counts: r.counts, faces: r.faces } };
  });
  // 125 条按参考 LINGQI_GUA 顺序（id1..124 + 纯阴 125 末位），与历史生成器逐位对齐。
  const structuralCases = jing.LINGQI_GUA.map((g) => ({
    counts: g.counts,
    expected: cast.sanCaiOf(g.counts),
    expectedGuaId: g.id,
    expectedGuaName: g.name,
    expectedGuaYao: g.yao,
  }));
  const countsTextCases = jing.LINGQI_GUA.map((g) => ({ counts: g.counts, expected: snap.lingqiCountsText(g.counts) }));
  const ordinalCases = [];
  for (let id = 1; id <= 125; id += 1) {
    ordinalCases.push({ id, expected: jing.lingqiOrdinalCn(id) });
  }
  // 125 卦全字段对拍（快照消费的正是这批字段：卦题/象/格局/小注/繇辞/四家注/课断/断诗）。
  const corpusParityCases = jing.LINGQI_GUA.map((g) => ({
    counts: g.counts,
    expected: {
      index: g.id, name: g.name, xiang: g.xiang, attr: g.attr, note: g.note, yaoci: g.yao,
      yanzhu: g.zhu.yan, hezhu: g.zhu.he, chenjie: g.zhu.chen, liuzhu: g.zhu.liu,
      keduan: g.ke, duanshi: g.shi, shiEx: g.shiEx,
    },
    expectedSanCai: cast.sanCaiOf(g.counts),
  }));
  const timeCases = TIME_INPUTS.map((t) => {
    const fields = momentLike(t.date, t.time);
    const expectSeed = 't-' + cast.computeTimeSeed(fields);
    return {
      date: t.date, time: t.time,
      expectedSeed: expectSeed,
      expectedResolved: cast.resolveLingqiSeed('time_seed', null, fields),
    };
  });
  const wuCases = WU_INPUTS.map((input) => ({ input, expected: cast.isWuDay(input) }));
  const verseCases = [];
  for (const g of jing.LINGQI_GUA) {
    verseCases.push({ id: g.id, field: 'shi', text: g.shi, expected: cast.splitVerse(g.shi) });
    if (g.shiEx) { verseCases.push({ id: g.id, field: 'shiEx', text: g.shiEx, expected: cast.splitVerse(g.shiEx) }); }
  }
  const parityCases = [];
  for (const counts of COUNTS_MATRIX) {
    const faces = cast.facesFromCounts(counts);
    const g = guaOf(counts);
    for (const seed of PARITY_SEEDS) {
      parityCases.push({
        counts, seed, expected: { counts, faces, index: g.id, name: g.name },
      });
    }
  }
  const snapshotCases = SNAPSHOT_SPECS.map((spec) => {
    const text = snap.buildLingqiSnapshotText({ counts: spec.counts, ...spec.opts });
    const g = guaOf(spec.counts);
    return {
      name: spec.name,
      counts: spec.counts,
      options: spec.opts,
      expectedText: text,
      expectedCountsText: snap.lingqiCountsText(spec.counts),
      expectedGua: {
        index: g.id, name: g.name, xiang: g.xiang, attr: g.attr, note: g.note, yaoci: g.yao,
        yanzhu: g.zhu.yan, hezhu: g.zhu.he, chenjie: g.zhu.chen, liuzhu: g.zhu.liu,
        keduan: g.ke, duanshi: g.shi, shiEx: g.shiEx,
      },
      expectedSanCai: cast.sanCaiOf(spec.counts),
    };
  });
  // snapshot 的无头重算入口必须与直调文案一致（齿轮三态归一）。
  const forCaseChecks = SNAPSHOT_SPECS.map((spec) => {
    const text = snap.buildLingqiSnapshotForCase({ counts: spec.counts, options: spec.opts }, {});
    return { name: spec.name, match: text === snap.buildLingqiSnapshotText({ counts: spec.counts, ...spec.opts }) };
  });
  return {
    seededCases, structuralCases, countsTextCases, ordinalCases, corpusParityCases,
    timeCases, wuCases, verseCases, parityCases, snapshotCases, forCaseChecks,
  };
}

// ── 与既有 oracle 对账（复算全部既有节，禁止只信文件） ──
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function diffPath(a, b, p = '') {
  if (eq(a, b)) { return null; }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of keys) {
      const sub = diffPath(a[k], b[k], p + '/' + k);
      if (sub) { return sub; }
    }
  }
  return p + ' | 期望 ' + JSON.stringify(b) + ' 实测 ' + JSON.stringify(a);
}
function checkOracle(oracle, built) {
  const problems = [];
  const sections = ['seededCases', 'structuralCases', 'timeCases', 'wuCases', 'verseCases']
    .concat(['corpusParityCases', 'parityCases'].filter((k) => Array.isArray(oracle[k])));
  for (const key of sections) {
    const want = oracle[key];
    if (!Array.isArray(want)) { problems.push('oracle 缺 ' + key); continue; }
    if (want.length !== built[key].length) {
      problems.push(key + ' 长度不符: oracle ' + want.length + ' vs 参考复算 ' + built[key].length);
      continue;
    }
    for (let i = 0; i < want.length; i += 1) {
      const d = diffPath(want[i], built[key][i]);
      if (d) { problems.push(key + '[' + i + '] ' + d); break; }
    }
  }
  if (Array.isArray(oracle.snapshotCases)) {
    // 逐条只比 oracle 已有键：允许旧 oracle 缺 expectedText，但不允许已有键取值漂移。
    const merged = built.snapshotCases.map((c) => ({
      name: c.name, counts: c.counts, options: c.options,
      expectedText: c.expectedText,
      expectedCountsText: c.expectedCountsText,
      expectedGua: c.expectedGua, expectedSanCai: c.expectedSanCai,
    }));
    if (oracle.snapshotCases.length !== merged.length) {
      problems.push('snapshotCases 长度不符: oracle ' + oracle.snapshotCases.length + ' vs 参考复算 ' + merged.length);
    } else {
      for (let i = 0; i < merged.length; i += 1) {
        for (const [k, v] of Object.entries(oracle.snapshotCases[i])) {
          if (!eq(v, merged[i][k])) { problems.push('snapshotCases[' + i + '].' + k + ' 与参考复算不一致'); }
        }
      }
    }
  }
  if (oracle.sourceCorpusSha256 !== PINNED_SHA256['data/lingqiJing.js']) { problems.push('oracle.sourceCorpusSha256 与参考 lingqiJing.js 不一致'); }
  if (oracle.sourceAlgorithmSha256 !== PINNED_SHA256['core/lingqiCast.js']) { problems.push('oracle.sourceAlgorithmSha256 与参考 lingqiCast.js 不一致'); }
  return problems;
}

function summarize(built) {
  return Object.fromEntries(Object.entries(built).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, v.length]));
}

async function main() {
  const merge = process.argv.includes('--merge-oracle');
  const ref = await loadReference();
  const built = buildAll(ref);
  const badForCase = built.forCaseChecks.filter((c) => !c.match);
  if (badForCase.length) { throw new Error('buildLingqiSnapshotForCase 与直调文案不一致: ' + badForCase.map((c) => c.name).join(',')); }
  const oracle = JSON.parse(fs.readFileSync(ORACLE_PATH, 'utf8'));
  const problems = checkOracle(oracle, built);
  if (problems.length) {
    console.error('oracle 与参考 JS 复算不一致（' + problems.length + ' 处）:');
    problems.slice(0, 20).forEach((p) => console.error('  - ' + p));
    process.exit(1);
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const payload = {
    provenance: 'Original Horosa-Web / astrostudyui/src/components/lingqi（外部参考工程，只读 import）',
    generatedBy: 'scripts/parity/lingqi-ref.mjs',
    referenceSha256: ref.hashes,
    pinnedSha256: PINNED_SHA256,
    tables: summarize(built),
    ...built,
  };
  const json = JSON.stringify(payload, null, 1);
  fs.writeFileSync(OUT_JSON, json + '\n', 'utf8');

  if (merge) {
    const next = {
      provenance: oracle.provenance,
      sourceCorpusSha256: oracle.sourceCorpusSha256,
      sourceAlgorithmSha256: oracle.sourceAlgorithmSha256,
      seededCases: oracle.seededCases,
      structuralCases: oracle.structuralCases,
      timeCases: oracle.timeCases,
      wuCases: oracle.wuCases,
      verseCases: oracle.verseCases,
      corpusParityCases: built.corpusParityCases,
      parityCases: built.parityCases,
      snapshotCases: built.snapshotCases.map((c) => ({
        name: c.name, counts: c.counts, options: c.options,
        expectedText: c.expectedText,
        expectedCountsText: c.expectedCountsText,
        expectedGua: c.expectedGua, expectedSanCai: c.expectedSanCai,
      })),
    };
    fs.writeFileSync(ORACLE_PATH, JSON.stringify(next, null, 2) + '\n', 'utf8');
  }
  console.log('参考源 sha256:', JSON.stringify(ref.hashes));
  console.log('用例规模:', JSON.stringify(payload.tables));
  console.log('oracle 复算:', 'seeded/structural/time/wu/verse 全节一致' + (merge ? '（已并入 parityCases+snapshotCases）' : ''));
  console.log('cases.json sha256:', sha256Text(json + '\n'));
  console.log('输出:', path.relative(ROOT, OUT_JSON).replace(/\\/g, '/'));
  // 供 scripts/parity/d-run.mjs 聚合解析（阶段 D 统一 RESULT 行格式）。
  console.log('RESULT lingqijing PASS 全节一致(5节)');
}

main().catch((e) => { console.error('FAILED:', e && e.stack ? e.stack : e); process.exit(1); });
