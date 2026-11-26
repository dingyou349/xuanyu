#!/usr/bin/env node
// 金标覆盖底账（只读分析）：CATALOG 40 kinds × bff goldens × 旧 BFF 端点覆盖。
//
// 回答三个问题：
//   1) 契约 CATALOG 的每个 kind 有没有金标？各多少用例、HTTP 状态、deterministic 是否成立？
//   2) 每个 kind 的「结论字段」在哪（建议断言路径，逐个做存在性校验）？
//   3) .artifacts/endpoint-coverage.json 里 20 条 MISSING 端点归属哪个 kind / 是否真无契约？
//
// 金标由 scripts/generate-bff-goldens.py 离线录制（旧 Spring BFF /api/v1/charts/calculate），
// 运行时零 Java/Python；本脚本只解压读取，绝不改金标、不调后端、不编译 Rust。
//
// 用法：
//   node scripts/audit/golden-coverage.mjs            # 打印摘要 + 三张表
//   node scripts/audit/golden-coverage.mjs --write     # 另写 .artifacts/golden-coverage.json

import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CONTRACT_RS = join(ROOT, 'rust', 'horosa-contract', 'src', 'lib.rs');
const GOLDENS_RS = join(ROOT, 'rust', 'server-rs', 'tests', 'bff_goldens.rs');
const GOLDENS_DIR = join(ROOT, 'rust', 'server-rs', 'tests', 'goldens');
const COVERAGE_JSON = join(ROOT, '.artifacts', 'endpoint-coverage.json');
const OUT_JSON = join(ROOT, '.artifacts', 'golden-coverage.json');
const WRITE = process.argv.includes('--write');
const SKIP = new Set(['modules-catalog.json.gz']); // 目录快照，非 kind 金标

// ── 1) 契约 CATALOG ────────────────────────────────────────────────
const catalog = [];
{
  const text = readFileSync(CONTRACT_RS, 'utf8');
  const start = text.indexOf('static CATALOG: &[Module] = &[');
  if (start < 0) throw new Error('CATALOG not found in ' + CONTRACT_RS);
  const body = text.slice(start, text.indexOf('];', start));
  // 逐条 module(...)；zodiacalrelease 这条跨行（lib.rs:290-295），所以用 [\s\S]*? 而不是 .*
  for (const m of body.matchAll(/module\(([\s\S]*?)\)\s*,/g)) {
    const args = m[1].trim();
    const parts = args.split(',').map((x) => x.trim());
    const kind = (parts[0] ?? '').replace(/^"|"$/g, '');
    const py = parts[1] === 'true';
    const path = (parts[2] ?? '').replace(/^"|"$/g, '');
    if (!kind || !path) throw new Error('CATALOG 条目解析失败: ' + args.slice(0, 80));
    catalog.push({ kind, python: py, path, fields: parts.slice(3).join(',') || '-' });
  }
  if (catalog.length === 0) throw new Error('CATALOG parsed empty; 正则与源码形态不符');
}

// ── 2) bff_goldens::MIGRATED ───────────────────────────────────────
const migrated = new Set();
{
  const text = readFileSync(GOLDENS_RS, 'utf8');
  const start = text.indexOf('const MIGRATED: &[&str] = &[');
  const body = text.slice(start, text.indexOf('];', start));
  for (const m of body.matchAll(/"([\w-]+)"/g)) migrated.add(m[1]);
}

// ── 3) 金标文件（gunzip 后解析） ───────────────────────────────────
const summary = existsSync(join(GOLDENS_DIR, 'SUMMARY.json'))
  ? JSON.parse(readFileSync(join(GOLDENS_DIR, 'SUMMARY.json'), 'utf8'))
  : { kinds: [] };
const summaryByKind = new Map(summary.kinds.map((k) => [k.kind, k]));
const files = readdirSync(GOLDENS_DIR).filter((f) => f.endsWith('.json.gz') && !SKIP.has(f)).sort();
const goldens = new Map();
for (const f of files) {
  const doc = JSON.parse(gunzipSync(readFileSync(join(GOLDENS_DIR, f))).toString('utf8'));
  const cases = doc.cases ?? [];
  const statuses = {};
  const ids = new Set();
  let dupIds = 0;
  let kindMismatch = 0;
  const nonOk = [];
  for (const c of cases) {
    const st = String(c.status ?? 'none');
    statuses[st] = (statuses[st] ?? 0) + 1;
    if (ids.has(c.id)) dupIds++;
    ids.add(c.id);
    if ((c.request?.kind && c.request.kind !== doc.kind) || (c.response?.kind && c.response.kind !== doc.kind)) kindMismatch++;
    // 非 200 用例是「负例金标」：bff_goldens 要求同 status + 同 error code（见 bff_goldens.rs:1-13）
    if (c.status !== 200) nonOk.push({ id: c.id, status: c.status, code: c.response?.code ?? null, message: c.response?.message ?? null });
  }
  const first = cases[0] ?? {};
  goldens.set(doc.kind ?? f.replace('.json.gz', ''), {
    file: f,
    kind: doc.kind,
    coreFingerprint: doc.coreFingerprint ?? null,
    generatedAt: doc.generatedAt ?? null,
    deterministic: doc.deterministic,
    cases: cases.length,
    statuses,
    dupIds,
    kindMismatch,
    resultKeys: Object.keys(first.response?.result ?? {}),
    firstId: first.id ?? null,
    nonOk,
  });
}

// ── 4) 建议断言字段（人工挑选的「结论字段」，脚本只做存在性校验） ──
// 每行 [dot path, 说明]；路径按 result 为根，数组用数字段（objects.0.lon）。
const ASSERTIONS = {
  bazi: [['bazi.fourColumns.year.stem.cell', '年柱天干'], ['bazi.fourColumns.day.stem.cell', '日主'], ['bazi.nongli.dayGanZi', '农历日干支'], ['bazi.direction.1.age', '大运起运年龄']],
  ziwei: [['chart.lifeHouseIndex', '命宫索引'], ['chart.wuxingJuText', '五行局'], ['chart.lifeMaster', '命主'], ['chart.houses.0.name', '首宫名'], ['patterns.0.name', '格局名']],
  qimen: [['selected.干支', '四柱干支'], ['selected.排局', '局式'], ['selected.節氣', '节气'], ['selected.值符值使.值符星宮', '值符星/宫'], ['selected.值符值使.值使門宮', '值使门/宫']],
  taiyi: [['taiyiPalace', '太乙落宫'], ['taiyiNum', '太乙数'], ['homeCal', '主算'], ['awayCal', '客算'], ['kingbase', '君基'], ['hostGuestRule', '主客断语']],
  jinkou: [['difen', '地盘起'], ['yuejiang', '月将'], ['zhanshi', '占时'], ['plates.0.tian', '首课天盘'], ['plates.0.gui', '首课贵神']],
  wuzhao: [['mode', '起盘模式'], ['upperGanzhi', '上元干支'], ['positions.0.palace', '首兆宫位'], ['positions.0.beast', '首兆神兽'], ['solarTerm', '节气']],
  wangji: [['raw.正卦', '正卦'], ['raw.運卦', '运卦'], ['raw.世卦', '世卦'], ['raw.會', '会数'], ['raw.運', '运数'], ['raw.世', '世数']],
  tieban: [['pillars.0.ganzhi', '年柱'], ['tieban.methodLabel', '起法'], ['startAge', '起运'], ['dayunSteps', '大运步数']],
  beiji: [['beiji.keValue', '刻数'], ['beiji.keLabel', '刻名'], ['beiji.verseCount', '签数'], ['beiji.colIndex', '列索引']],
  taixuan: [['taixuan.guaNumber', '卦数'], ['taixuan.zhou', '周数'], ['taixuan.gua.name', '卦名'], ['taixuan.period', '时段']],
  jingjue: [['jingjue.key', '课数'], ['jingjue.divider', '除数'], ['jingjue.gua.name', '卦名'], ['jingjue.method', '起法']],
  shenyishu: [['shenyishu.total', '总数'], ['shenyishu.pillars.0.code', '年柱数'], ['shenyishu.digitGua.0.gua', '首位卦']],
  fendjing: [['fendjing', '分经对象'], ['dateStr', '日期'], ['sections.0.title', '断语节']],
  shaozi: [['shaozi', '邵子对象'], ['dateStr', '日期'], ['sections.0.title', '断语节']],
  nanji: [['nanji', '南极对象'], ['dateStr', '日期'], ['sections.0.title', '断语节']],
  chunzi: [['chunzi', '蠢子对象'], ['dateStr', '日期'], ['sections.0.title', '断语节']],
  xianqin: [['xianqin', '先亲对象'], ['dateStr', '日期'], ['sections.0.title', '断语节']],
  qizhengkin: [['qizheng', '七政对象'], ['title', '标题'], ['sections.0.title', '断语节']],
  geomancy: [['reading.judge.nameZh', '判官名'], ['reading.primaryHouse', '主宫'], ['reading.ascendantSign', '上升星座'], ['reading.figures16.0.nameZh', '首图'], ['figures.0.nameZh', '图阵首项']],
  'liureng-gods': [['liureng.gods.禄勋', '禄勋'], ['liureng.gods.日德', '日德'], ['liureng.xun.旬首', '旬首'], ['liureng.xun.旬空', '旬空']],
  india: [['chart.zodiacal', '黄道制'], ['chart.houses.0.id', '首宫'], ['lots.0.id', '首神煞'], ['lots.0.lon', '首神煞经度']],
  germany: [['midpoints.0.idA', '中点A'], ['midpoints.0.idB', '中点B'], ['midpoints.0.lon', '中点经度'], ['tnp.0.id', 'TNP首项'], ['aspects', '中点相位表']],
  analysis: [['patterns.0.label', '格局标签'], ['patterns.0.type', '格局类型'], ['distribution.elements', '元素分布'], ['temperament.temperaments', '气质分'], ['almutem.rows.0.point', 'almutem首行']],
  harmonic: [['harmonic', '谐波数'], ['positions.0.lon', '首位置经度'], ['chart.params', '内层参数']],
  draconic: [['nodeLon', '龙交点'], ['positions.0.lon', '首位置经度'], ['chart.params', '内层参数']],
  relocation: [['relocLat', '迁址纬度文本'], ['relocLon', '迁址经度文本'], ['chart.params.relocation', '迁址标记'], ['chart.params.natalLat', '本命纬度文本']],
  astrology: [['chart.zodiacal', '黄道制'], ['chart.hsys', '宫制'], ['chart.objects.0.id', '首星体'], ['chart.objects.0.lon', '首星体经度'], ['chart.houses.0.sign', '首宫星座'], ['lots.0.id', '首阿拉伯点']],
  secondary: [['target.jd', '目标儒略日'], ['ageDays', '年龄天数'], ['methods.0.method', '推运法'], ['methods.0.progressedDate.date', '推运日']],
  profection: [['date', '目标日'], ['chart.objects.0.lon', '流年盘首星'], ['lots.0.id', '首阿拉伯点']],
  solararc: [['date', '目标日'], ['chart.objects.0.lon', '流年盘首星'], ['lots.0.id', '首阿拉伯点']],
  solarreturn: [['date', '目标日'], ['pos.lat', '回归地纬度'], ['chart.objects.0.lon', '回归盘首星'], ['dirParams.lat', '方向参数纬度']],
  lunarreturn: [['date', '目标日'], ['chart.objects.0.lon', '回归盘首星'], ['dirChart', '方向盘对象']],
  planetaryarc: [['arcSource', '弧源'], ['date', '目标日'], ['chart.objects.0.lon', '流年盘首星'], ['natalChart', '本命盘']],
  synastry: [['inner.chart.objects.0.lon', '内盘首星'], ['outer.chart.objects.0.lon', '外盘首星'], ['inner.params', '内盘参数']],
  composite: [['chart.objects.0.lon', '组合盘首星'], ['params.birth', '出生参数'], ['params.hsys', '宫制参数']],
  zodiacalrelease: [['zr.0.sign', '首释放星座'], ['zr.0.days', '主段天数'], ['zr.0.sublevel.0.sign', '首子段星座'], ['zr.0.sublevel.10.truncated', '末段截断标记']],
  nongli: [['dayGanZi', '日干支'], ['monthGanZi', '月干支'], ['jiedelta', '节气偏移'], ['dayOfWeek', '星期'], ['direct.directAge', '童限']],
  calendar: [['days.0.year', '首日年干支'], ['days.0.month', '首日农历月'], ['days.0.dayInt', '首日初几'], ['prevDays.0.birth', '前序首日']],
  chart3d: [['bodies.0.id', '首天体'], ['bodies.0.lon', '首天体经度'], ['aspects.0.aspect', '首相位'], ['orbits', '轨道表']],
  lingqijing: [['Result', '灵棋结果']],
};

function getPath(obj, path) {
  let cur = obj;
  for (const seg of path.split('.')) {
    if (cur == null) return { ok: false, value: undefined };
    cur = cur[seg];
  }
  return { ok: cur !== undefined, value: cur };
}
function show(v) {
  if (v == null) return String(v);
  if (Array.isArray(v)) return '[' + v.length + ']';
  if (typeof v === 'object') return '{' + Object.keys(v).length + '}';
  const s = String(v);
  return s.length > 28 ? s.slice(0, 28) + '…' : s;
}

// ── 5) 与旧 BFF 端点覆盖表交叉 ─────────────────────────────────────
const coverage = existsSync(COVERAGE_JSON) ? JSON.parse(readFileSync(COVERAGE_JSON, 'utf8')) : null;
// MISSING 端点的归属判断：COVERAGE 的 kinds 为空（无契约命中），按语义人工归属到 kind 或「无 kind」。
// kind=null 表示旧后端有、但新契约没有对应 kind（真缺口或已废弃工具类）。
const MISSING_OWNER = {
  '/astroextra/returns': ['solarreturn/lunarreturn', '返照族；无独立 kind，由两个 return kind 承接'],
  '/astroextra/planetreturn': [null, '行星返照；CATALOG 无 kind'],
  '/calc/azimuth': [null, '通用坐标工具'],
  '/calc/cotrans': [null, '通用坐标转换'],
  '/calc/formula': [null, '通用公式求值'],
  '/calc/calculate': [null, '通用计算入口'],
  '/common/naying': ['bazi', '纳音；bazi.result.bazi.fourColumns.*.naying 已含'],
  '/common/pithy': [null, '断语库查询'],
  '/predict/persianchart': [null, '波斯占星；CATALOG 无 kind'],
  '/predict/givenyear': [null, '给定年推运；由 profection/solararc 承接但无同名 kind'],
  '/predict/pd': [null, '主限法；Rust 端点已存在（horosa-service/src/lib.rs:91）但无 CATALOG kind'],
  '/predict/pdchart': [null, '主限盘；同上'],
  '/predict/pd3d': [null, '主限 3D；同上'],
  '/predict/pdpoles': [null, '主限极点；同上'],
  '/gua/desc': [null, '卦辞；CATALOG 无 kind'],
  '/gua/meiyi': [null, '美易；CATALOG 无 kind'],
  '/jieqi/year': ['calendar/nongli', '节气年；两 kind 均含年干支/年节气'],
  '/liureng/runyear': ['liureng-gods', '六壬流年；liureng-gods 同源'],
  '/planetarium/state': ['chart3d', '星象厅 3D 状态；chart3d 同源'],
  '/qizheng/moira': ['qizhengkin', '七政四余 Moira 盘；qizhengkin 同源'],
};

// ── 6) 汇总 ────────────────────────────────────────────────────────
const catalogKinds = catalog.map((c) => c.kind);
const goldenKinds = [...goldens.keys()];
const noGolden = catalogKinds.filter((k) => !goldens.has(k));
const extraGolden = goldenKinds.filter((k) => !catalogKinds.includes(k));
const notMigrated = catalogKinds.filter((k) => !migrated.has(k));
const migratedNoFile = [...migrated].filter((k) => !goldens.has(k));
const fileNoMigrated = goldenKinds.filter((k) => !migrated.has(k));
const summaryNoFile = summary.kinds.map((k) => k.kind).filter((k) => !goldens.has(k));
const fileNoSummary = goldenKinds.filter((k) => !summaryByKind.has(k));

const cached = new Map();
function firstResult(kind) {
  if (cached.has(kind)) return cached.get(kind);
  const doc = JSON.parse(gunzipSync(readFileSync(join(GOLDENS_DIR, goldens.get(kind).file))).toString('utf8'));
  const result = doc.cases?.[0]?.response?.result ?? {};
  cached.set(kind, result);
  return result;
}

const rows = catalog.map((c) => {
  const g = goldens.get(c.kind);
  const s = summaryByKind.get(c.kind);
  const asserts = (ASSERTIONS[c.kind] ?? []).map(([path, label]) => {
    const hit = g ? getPath(firstResult(c.kind), path) : { ok: false };
    return { path, label, present: hit.ok, sample: hit.ok ? show(hit.value) : null };
  });
  return {
    kind: c.kind,
    path: c.path,
    python: c.python,
    fields: c.fields,
    migrated: migrated.has(c.kind),
    goldenFile: g?.file ?? null,
    cases: g?.cases ?? 0,
    summaryCases: s?.cases ?? null,
    casesMatchSummary: g && s ? g.cases === s.cases : null,
    statuses: g?.statuses ?? {},
    deterministic: g?.deterministic ?? null,
    deterministicAll: g ? g.statuses && Object.keys(g.statuses).every((k) => k === '200') : null,
    coreFingerprint: g?.coreFingerprint ?? null,
    generatedAt: g?.generatedAt ?? null,
    resultKeys: g?.resultKeys?.length ?? 0,
    nonOkCases: g?.nonOk ?? [],
    assertions: asserts,
    assertMissing: asserts.filter((a) => !a.present).map((a) => a.path),
  };
});

const coverageRows = coverage?.rows ?? [];
const goldenEndpoints = coverageRows.filter((r) => r.status === 'GOLDEN');
const missingEndpoints = coverageRows.filter((r) => r.status === 'MISSING').map((r) => {
  const own = MISSING_OWNER[r.path] ?? [null, '未建立映射'];
  return { path: r.path, controller: r.controller, ownerKind: own[0], basis: own[1] };
});
const unmappedMissing = Object.keys(MISSING_OWNER).filter((p) => !missingEndpoints.some((m) => m.path === p));
const kindsWithoutEndpointRow = catalogKinds.filter(
  (k) => !coverageRows.some((r) => (r.kinds ?? []).includes(k) || r.path === catalog.find((c) => c.kind === k)?.path),
);

const totalCases = rows.reduce((a, r) => a + r.cases, 0);
const result = {
  generatedAt: new Date().toISOString(),
  totals: {
    catalogKinds: catalogKinds.length,
    migratedKinds: migrated.size,
    goldenFiles: goldenKinds.length,
    goldenCases: totalCases,
    summaryCases: summary.kinds.reduce((a, k) => a + (k.cases ?? 0), 0),
    summaryKinds: summary.kinds.length,
    coverageEndpoints: coverage?.totals?.endpoints ?? null,
    coverageMissing: missingEndpoints.length,
    kindsWithNoGolden: noGolden.length,
    assertionPaths: rows.reduce((a, r) => a + r.assertions.length, 0),
    assertionMissing: rows.reduce((a, r) => a + r.assertMissing.length, 0),
    nonOkCases: rows.reduce((a, r) => a + r.nonOkCases.length, 0),
  },
  coreFingerprint: summary.coreFingerprint ?? null,
  reconciliations: { noGolden, extraGolden, notMigrated, migratedNoFile, fileNoMigrated, summaryNoFile, fileNoSummary, unmappedMissing, kindsWithoutEndpointRow },
  kinds: rows,
  goldenEndpoints: goldenEndpoints.map((r) => ({ path: r.path, controller: r.controller, kinds: r.kinds })),
  missingEndpoints,
  coverageCounts: coverage?.counts ?? null,
};

function printTables() {
  console.log('coreFingerprint:', result.coreFingerprint);
  console.log('totals:', JSON.stringify(result.totals));
  console.log('\n[1] 三表对账');
  console.log('  CATALOG kinds        :', catalogKinds.length);
  console.log('  MIGRATED             :', migrated.size);
  console.log('  金标文件             :', goldenKinds.length, '（用例 ' + totalCases + '）');
  console.log('  SUMMARY kinds/cases  :', summary.kinds.length, '/', result.totals.summaryCases);
  console.log('  无金标 kind          :', noGolden.length ? noGolden.join(', ') : '无');
  console.log('  金标不在 CATALOG     :', extraGolden.length ? extraGolden.join(', ') : '无');
  console.log('  MIGRATED 缺文件      :', migratedNoFile.length ? migratedNoFile.join(', ') : '无');
  console.log('  有文件未 MIGRATED    :', fileNoMigrated.length ? fileNoMigrated.join(', ') : '无');
  console.log('  SUMMARY 缺文件       :', summaryNoFile.length ? summaryNoFile.join(', ') : '无');
  console.log('  文件缺 SUMMARY       :', fileNoSummary.length ? fileNoSummary.join(', ') : '无');

  console.log('\n[2] 每 kind 金标 + 建议断言（present=字段实测存在）');
  for (const r of rows) {
    const st = Object.entries(r.statuses).map(([k, v]) => k + '×' + v).join(' ') || '—';
    console.log(
      '  ' + r.kind.padEnd(16),
      String(r.cases).padStart(3) + '例',
      (r.deterministic ? 'det' : 'NON-DET').padEnd(7),
      st.padEnd(8),
      r.migrated ? 'MIGRATED' : 'NOT-MIGRATED',
      r.nonOkCases.length ? '非200×' + r.nonOkCases.length : '',
    );
    for (const a of r.assertions) console.log('      ' + (a.present ? '✓' : '✗') + ' ' + a.path.padEnd(44) + ' = ' + (a.sample ?? '(缺)'));
  }
  console.log('  断言缺失合计:', result.totals.assertionMissing, '/', result.totals.assertionPaths);
  console.log('  非 200 用例:', result.totals.nonOkCases);
  for (const r of rows) for (const n of r.nonOkCases) console.log('    ' + r.kind.padEnd(14) + n.id.padEnd(12) + 'status=' + n.status + ' code=' + n.code);

  console.log('\n[3] 旧 BFF 端点侧（.artifacts/endpoint-coverage.json）');
  console.log('  counts:', JSON.stringify(result.coverageCounts));
  console.log('  GOLDEN 端点 ' + result.goldenEndpoints.length + ' 条:');
  for (const e of result.goldenEndpoints) console.log('    ' + e.path.padEnd(32) + ' ' + (e.kinds ?? []).join(','));
  console.log('  MISSING 端点 ' + missingEndpoints.length + ' 条（归属 kind / 依据）:');
  for (const m of missingEndpoints) console.log('    ' + m.path.padEnd(30) + (m.ownerKind ?? '（无 kind）').padEnd(24) + m.basis);
  console.log('  CATALOG path 在覆盖表中无任何行:', kindsWithoutEndpointRow.length ? kindsWithoutEndpointRow.join(', ') : '无');
}

printTables();

if (WRITE) {
  mkdirSync(join(ROOT, '.artifacts'), { recursive: true });
  writeFileSync(OUT_JSON, JSON.stringify(result, null, 2) + '\n', 'utf8');
  console.log('\nwrote', relative(ROOT, OUT_JSON));
}
