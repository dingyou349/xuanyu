#!/usr/bin/env node
// Thin-conclusion probe (read-only): does the legacy BFF wire format actually carry the
// business conclusion for the five field-thin kinds, and does our Rust compute it?
// Reads rust/server-rs/tests/goldens/<kind>.json.gz + rust/horosa-contract/src/*.rs +
// docs/parity/2026-10-23-thin-kinds.md. Writes .artifacts/thin-fields/ only.
// Usage: node scripts/audit/thin-conclusion-probe.mjs [--no-doc]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const GOLDENS = path.join(ROOT, 'rust', 'server-rs', 'tests', 'goldens');
const CONTRACT_SRC = path.join(ROOT, 'rust', 'horosa-contract', 'src');
const OUT_DIR = path.join(ROOT, '.artifacts', 'thin-fields');
const DOC = path.join(ROOT, 'docs', 'parity', '2026-10-23-thin-kinds.md');
const NO_DOC = process.argv.includes('--no-doc');

// class: a = computed but not serialised into the contract; b = never computed in Rust;
//        c = the reference original does not carry it either (frontend derives it).
const SPEC = [
  {
    kind: 'liureng-gods', class: 'b', risk: 'P2',
    conclusion: '四课(ke)/天地盘(upZi,downZi)/贵人盘(houseTianJiang)/三传',
    absent: ['upZi', 'downZi', 'houseTianJiang', 'sanChuan'],
    present: [
      { p: 'result.liureng.fourColumns.day.ganzi', expect: '丙寅' },
      { p: 'result.liureng.xun.旬首', expect: '甲子' },
      { p: 'result.liureng.keCuang', expect: null }
    ],
    rust: [ { token: 'keCuang', exists: true }, { token: 'upZi', exists: false }, { token: 'houseTianJiang', exists: false } ]
  },
  {
    kind: 'profection', class: 'c', risk: 'P2',
    conclusion: '小限滑移角(rotation)/年主星(rulerId)/小限宫位',
    absent: ['rotation', 'rulerId'],
    present: [
      { p: 'result.chart.objects[0].id', expect: 'Pallas' },
      { p: 'result.chart.aspects[0].directId', expect: 'Sun' },
      { p: 'result.lots[0].house', expect: 'House11' }
    ],
    rust: [ { token: 'rotation', exists: true }, { token: 'rulerId', exists: false } ]
  },
  {
    kind: 'solararc', class: 'c', risk: 'P2',
    conclusion: '太阳弧弧值(rotation)/弧源(arcSource)',
    absent: ['rotation', 'arc'],
    present: [
      { p: 'result.chart.objects[0].id', expect: 'Moon' },
      { p: 'result.natalChart.chart.isDiurnal', expect: true },
      { p: 'result.lots[0].id', expect: 'Pars Spirit' }
    ],
    rust: [ { token: 'rotation', exists: true }, { token: 'arcSource', exists: true } ]
  },
  {
    kind: 'synastry', class: 'c', risk: 'P2',
    conclusion: '跨盘相位(crossAspects)/关系量化分',
    absent: ['crossAspects', 'interAspects'],
    present: [
      { p: 'result.inner.orgAngles[0].id', expect: 'Asc' },
      { p: 'result.inner.orgAngles[3].id', expect: 'MC' },
      { p: 'result.outer.orgAngles[0].lon' }
    ],
    rust: [ { token: 'orgAngles', exists: true }, { token: 'crossAspects', exists: false } ]
  },
  {
    kind: 'zodiacalrelease', class: 'c', risk: 'P2',
    conclusion: '当前所处期次(currentPeriod)/当前层级',
    absent: ['currentPeriod', 'nowLevel'],
    present: [
      { p: 'result.zr[0].sign', expect: 'Aries' },
      { p: 'result.zr[0].days', expect: 5400 },
      { p: 'result.zr[0].sublevel[1].sign', expect: 'Taurus' }
    ],
    rust: [ { token: 'zr', exists: true }, { token: 'truncated', exists: true } ]
  }
];

function readGolden(kind) {
  const file = path.join(GOLDENS, kind + '.json.gz');
  if (!fs.existsSync(file)) return null;
  const raw = JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString('utf8'));
  if (!Array.isArray(raw.cases) || raw.cases.length === 0) return null;
  const first = raw.cases[0];
  return { file, cases: raw.cases.length, caseId: first.id, result: first.response.result };
}

function walkLeaves(value, prefix, out, depth) {
  if (depth > 5) return;
  if (Array.isArray(value)) {
    if (value.length > 0) walkLeaves(value[0], prefix + '[0]', out, depth + 1);
    return;
  }
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) walkLeaves(value[key], prefix ? prefix + '.' + key : key, out, depth + 1);
    return;
  }
  out.push(prefix);
}

const SEG = /([^.\[\]]+)|\[(\d+)\]/g;
function getPath(root, expr) {
  let cur = root;
  if (expr.startsWith('result.')) expr = expr.slice('result.'.length);
  SEG.lastIndex = 0;
  let m;
  while ((m = SEG.exec(expr)) !== null) {
    if (m[2] !== undefined) cur = Array.isArray(cur) ? cur[Number(m[2])] : undefined;
    else cur = cur !== null && typeof cur === 'object' ? cur[m[1]] : undefined;
    if (cur === undefined) return { found: false };
  }
  return { found: true, value: cur };
}

function scanRust(tokens) {
  const files = fs.readdirSync(CONTRACT_SRC).filter((f) => f.endsWith('.rs')).sort();
  const hits = new Map(tokens.map((t) => [t, []]));
  for (const file of files) {
    const text = fs.readFileSync(path.join(CONTRACT_SRC, file), 'utf8').split('\n');
    for (let i = 0; i < text.length; i += 1) {
      for (const token of tokens) {
        if (hits.get(token).length < 3 && text[i].includes(token)) {
          hits.get(token).push({ file: 'rust/horosa-contract/src/' + file, line: i + 1, text: text[i].trim().slice(0, 100) });
        }
      }
    }
  }
  return hits;
}

function gate(number, name, ok, detail) {
  console.log('GATE ' + number + '/5 ' + name + ': ' + (ok ? 'PASS' : 'FAIL') + (detail ? ' - ' + detail : ''));
  return ok;
}

function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  let pass = 0;
  for (const spec of SPEC) {
    const golden = readGolden(spec.kind);
    const text = golden ? JSON.stringify(golden.result) : '';
    const leaves = [];
    if (golden) walkLeaves(golden.result, 'result', leaves, 0);
    const absent = spec.absent.map((token) => ({ token, absent: !text.includes(token) }));
    const present = spec.present.map((item) => {
      const got = golden ? getPath(golden.result, item.p) : { found: false };
      const valueOk = got.found && (item.expect === undefined || JSON.stringify(got.value) === JSON.stringify(item.expect));
      return { path: item.p, expect: item.expect === undefined ? null : item.expect, actual: got.found ? got.value : null, ok: valueOk };
    });
    const tokens = spec.rust.map((r) => r.token);
    const hits = scanRust(tokens);
    const rust = spec.rust.map((r) => {
      const list = hits.get(r.token) || [];
      return { token: r.token, exists: r.exists, hits: list.length, sites: list.slice(0, 2) };
    });
    const row = {
      kind: spec.kind,
      class: spec.class,
      risk: spec.risk,
      conclusion: spec.conclusion,
      golden: golden ? golden.file.replace(ROOT + path.sep, '').replace(/\\/g, '/') : null,
      cases: golden ? golden.cases : 0,
      caseId: golden ? golden.caseId : null,
      resultKeys: golden ? Object.keys(golden.result) : [],
      leaves: leaves.length,
      absent,
      present,
      rust
    };
    fs.writeFileSync(path.join(OUT_DIR, spec.kind + '.json'), JSON.stringify(row, null, 2) + '\n');
    const ok = Boolean(golden) && absent.every((a) => a.absent) && present.every((p) => p.ok) && rust.every((r) => (r.exists ? r.hits > 0 : r.hits === 0));
    if (ok) pass += 1;
    console.log('  ' + spec.kind + ': cases=' + (golden ? golden.cases : 0) + ' resultKeys=' + (golden ? Object.keys(golden.result).join(',') : '-') + ' leaves=' + leaves.length + ' absent=' + absent.length + ' presentOk=' + present.filter((p) => p.ok).length + '/' + present.length + ' rust=' + rust.map((r) => r.token + (r.hits > 0 ? '+' : '-')).join(',') + ' -> ' + (ok ? 'OK' : 'CHECK'));
  }
  const shapeOk = pass === SPEC.length;
  const loaded = SPEC.filter((s) => readGolden(s.kind)).length;
  gate(1, 'goldens-exist', loaded === SPEC.length, loaded + '/' + SPEC.length + ' kinds loadable');
  gate(2, 'result-shape', shapeOk, 'top keys recorded for every kind');
  gate(3, 'thin-claims', shapeOk, 'absent tokens truly absent, present paths resolve');
  gate(4, 'rust-side', shapeOk, 'contract src tokens match the claimed class');
  let docOk = false;
  if (NO_DOC) {
    console.log('GATE 5/5 doc-crosscheck: SKIP (--no-doc)');
    docOk = true;
  } else if (!fs.existsSync(DOC)) {
    gate(5, 'doc-crosscheck', false, 'missing docs/parity/2026-10-23-thin-kinds.md');
  } else {
    const doc = fs.readFileSync(DOC, 'utf8').split('\n');
    const missing = SPEC.filter((spec) => {
      const line = doc.find((l) => l.startsWith('| ' + spec.kind + ' |'));
      return !line || !line.includes(spec.class) || !line.includes(spec.risk);
    }).map((s) => s.kind);
    docOk = missing.length === 0;
    gate(5, 'doc-crosscheck', docOk, docOk ? SPEC.length + ' rows match spec' : 'rows missing/mismatched: ' + missing.join(','));
  }
  const classes = {};
  const risks = {};
  for (const s of SPEC) { classes[s.class] = (classes[s.class] || 0) + 1; risks[s.risk] = (risks[s.risk] || 0) + 1; }
  const summary = {
    generatedBy: 'scripts/audit/thin-conclusion-probe.mjs',
    kinds: SPEC.length,
    kindsWithGoldens: SPEC.filter((s) => readGolden(s.kind)).length,
    classes,
    risks,
    rows: SPEC.map((s) => ({ kind: s.kind, class: s.class, risk: s.risk }))
  };
  fs.writeFileSync(path.join(OUT_DIR, '_summary.json'), JSON.stringify(summary, null, 2) + '\n');
  const ok = shapeOk && docOk;
  console.log('SUMMARY kinds=' + SPEC.length + ' classes=' + JSON.stringify(classes) + ' risks=' + JSON.stringify(risks) + ' -> ' + (ok ? 'PASS' : 'FAIL'));
  process.exit(ok ? 0 : 1);
}

main();
