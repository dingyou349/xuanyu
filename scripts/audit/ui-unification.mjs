#!/usr/bin/env node
// scripts/audit/ui-unification.mjs — 前端 UI 统一化棘轮门禁（使用项目 TypeScript 解析器）。
//
// 目标形态（见 docs/parity/2026-10-26-ui-unification-board.md）：
//   组件 API  → web/src/components/ui/（shadcn + Base UI）及 components/shared/ + components/workbench/ 共享层
//   样式词汇  → .xy-* 规范类（web/src/styles/v2/components.css）
//   令牌      → --xy-* CSS 变量（web/src/styles/v2/tokens.css）
//   主题 id   → 运行时仅 ink / paper
//
// 本脚本只做一件事：把「还要收敛多少」变成可机检、只降不升的棘轮。它不重写任何代码，
// 只统计 web/src 下的四类债，并与 committed 基线逐文件比对：
//   1. 原生交互元素 <button>/<input>/<select>/<textarea>（应逐步迁到共享组件）
//   2. 退役组件库 import（design/components、components/ui/apple）
//   3. 退役 CSS 类定义（.btn-pill/.btn-icon/.btn-row-dual、components/*.css 的通用类）
//   4. 不可达 data-theme 分支（运行时只能出 ink/paper）
//
// 用法：
//   node scripts/audit/ui-unification.mjs                打印 + 写 .artifacts/ui-unification.json
//   node scripts/audit/ui-unification.mjs --write-baseline  重写基线 docs/parity/ui-unification-baseline.json
//   node scripts/audit/ui-unification.mjs --write         另生成看板 docs/parity/2026-10-26-ui-unification-board.md
//   node scripts/audit/ui-unification.mjs --check         5 条棘轮门 + 看板一致性，不一致 exit 1
//
// 棘轮语义：任何计数 > 基线即 FAIL；基线里没有的文件视为「新文件」，其原生交互元素必须为 0。
// 基线只降不升；收敛后重跑 --write-baseline 下调基线（并随批次提交）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const BT = String.fromCharCode(96);
const cs = (s) => BT + s + BT;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const R = (p) => path.join(ROOT, p);
const ts = createRequire(path.join(ROOT, 'web', 'package.json'))('typescript');
const read = (p) => fs.readFileSync(R(p), 'utf8');

const SRC = 'web/src';
const BASELINE = 'docs/parity/ui-unification-baseline.json';
const DOC = 'docs/parity/2026-10-26-ui-unification-board.md';
const JSON_OUT = '.artifacts/ui-unification.json';

// 运行时可达的主题 id：只有这两个。其余 data-theme 分支都是死代码。
const LIVE_THEMES = ['ink', 'paper'];
// 退役组件库：新代码不得 import。
const RETIRED_LIBS = ['design/components', 'components/ui/apple'];
// 兼容层也纳入检查，只有 shadcn 基础组件自身渲染的 DOM 不计入。
const SHADCN_PREFIX = 'components/ui/';
// 退役 CSS 类定义点（v1 代）：定义数只降不升。
const RETIRED_CLASS_TOKENS = ['btn-pill', 'btn-icon', 'btn-row-dual'];
const RETIRED_GENERIC_CLASSES = ['primary', 'quiet', 'wide', 'danger'];

const NATIVE_TAGS = ['button', 'input', 'select', 'textarea'];
// Base UI 的 render 属性只是为已有组件指定底层元素，不属于独立控件。
const RENDER_COMPONENTS = new Set([
  'PopoverTrigger', 'DrawerClose', 'DialogClose', 'RadioGroupItem',
  'Checkbox', 'Switch', 'ComboboxItem', 'DropdownMenuItem',
]);
function countNativeJsx(text, filename) {
  const counts = Object.fromEntries(NATIVE_TAGS.map((tag) => [tag, 0]));
  if (!/\.(?:tsx|jsx)$/.test(filename)) return counts;
  const source = ts.createSourceFile(filename, text, ts.ScriptTarget.Latest, true,
    filename.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.JSX);
  if (source.parseDiagnostics.length) throw new Error('Cannot parse ' + filename);
  function visit(node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(source);
      if (NATIVE_TAGS.includes(tag)) {
        let parent = node.parent;
        let isComposed = false;
        while (parent && !ts.isJsxElement(parent)) {
          if (ts.isJsxAttribute(parent) && parent.name.getText(source) === 'render') {
            const owner = parent.parent.parent;
            isComposed = !!owner.tagName && RENDER_COMPONENTS.has(owner.tagName.getText(source));
            break;
          }
          parent = parent.parent;
        }
        if (!isComposed) counts[tag]++;
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return counts;
}

function walk(dir, exts) {
  const out = [];
  const stack = [dir];
  while (stack.length) {
    const cur = stack.pop();
    let entries;
    try { entries = fs.readdirSync(cur, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      const abs = path.join(cur, e.name);
      if (e.isDirectory()) { if (e.name !== 'node_modules') stack.push(abs); continue; }
      if (exts.some((x) => e.name.endsWith(x))) out.push(abs);
    }
  }
  return out.sort();
}

const rel = (abs) => path.relative(R(SRC), abs).split(path.sep).join('/');

function countMatches(text, re) {
  const m = text.match(re);
  return m ? m.length : 0;
}

function scanTsx() {
  const files = walk(R(SRC), ['.tsx', '.ts', '.jsx']);
  const nativeByFile = {};
  const legacyImportFiles = { 'design/components': [], 'components/ui/apple': [] };
  const nativeTotals = Object.fromEntries(NATIVE_TAGS.map((t) => [t, 0]));
  for (const abs of files) {
    const text = read(path.relative(ROOT, abs));
    const p = rel(abs);
    const isKit = p.startsWith(SHADCN_PREFIX) && !p.slice(SHADCN_PREFIX.length).includes('/');
    const parsedCounts = isKit ? {} : countNativeJsx(text, p);
    const counts = {};
    let any = 0;
    for (const t of NATIVE_TAGS) {
      const n = parsedCounts[t] || 0;
      counts[t] = n;
      nativeTotals[t] += n;
      any += n;
    }
    if (any > 0) nativeByFile[p] = counts;
    for (const lib of RETIRED_LIBS) {
      if (new RegExp('from\\s+[\'"][^\'"]*' + lib + '[\'"]').test(text) ||
          new RegExp('from\\s+[\'"][^\'"]*' + lib + '/').test(text)) {
        legacyImportFiles[lib].push(p);
      }
    }
  }
  return { files: files.length, nativeByFile, nativeTotals, legacyImportFiles };
}

function scanCss() {
  const files = walk(R(SRC), ['.css']);
  const classDefs = Object.fromEntries(RETIRED_CLASS_TOKENS.map((t) => [t, 0]));
  let genericDefs = 0;
  const deadThemeValues = new Map();
  let deadThemeOccurrences = 0;
  for (const abs of files) {
    const text = read(path.relative(ROOT, abs));
    for (const t of RETIRED_CLASS_TOKENS) {
      classDefs[t] += countMatches(text, new RegExp('\\.' + t.replace(/-/g, '\\-') + '\\b', 'g'));
    }
    if (rel(abs).startsWith('styles/components/')) {
      genericDefs += countMatches(text, new RegExp('^\\.(' + RETIRED_GENERIC_CLASSES.join('|') + ')\\b', 'gm'));
    }
    for (const m of text.matchAll(/\[data-theme\s*=\s*['"]?([a-zA-Z0-9-]+)['"]?\]/g)) {
      const id = m[1];
      if (LIVE_THEMES.includes(id)) continue;
      deadThemeOccurrences += 1;
      deadThemeValues.set(id, (deadThemeValues.get(id) || 0) + 1);
    }
  }
  return {
    files: files.length,
    classDefs,
    genericDefs,
    deadThemeValues: Object.fromEntries([...deadThemeValues.entries()].sort()),
    deadThemeOccurrences,
  };
}

function loadBaseline() {
  if (!fs.existsSync(R(BASELINE))) return null;
  return JSON.parse(read(BASELINE));
}

function build() {
  const tsx = scanTsx();
  const css = scanCss();
  const baseline = loadBaseline();

  const metrics = {
    nativeTotals: tsx.nativeTotals,
    nativeFiles: Object.keys(tsx.nativeByFile).length,
    legacyImportCounts: {
      'design/components': tsx.legacyImportFiles['design/components'].length,
      'components/ui/apple': tsx.legacyImportFiles['components/ui/apple'].length,
    },
    legacyClassDefs: css.classDefs,
    legacyGenericDefs: css.genericDefs,
    deadThemeValues: css.deadThemeValues,
    deadThemeOccurrences: css.deadThemeOccurrences,
    scannedTsxFiles: tsx.files,
    scannedCssFiles: css.files,
  };

  const gates = [];
  const gate = (id, name, ok, detail) => gates.push({ id, name, ok: !!ok, detail });

  gate('G1', '棘轮基线存在（' + BASELINE + '）', !!baseline,
    baseline ? 'baseline loaded' : 'MISSING：先跑 --write-baseline 并提交');

  if (baseline) {
    // G2 原生交互元素：逐文件只降不升；不在基线里的新文件必须为 0。
    const over = [];
    for (const [file, counts] of Object.entries(tsx.nativeByFile)) {
      const base = baseline.nativeByFile[file];
      for (const t of NATIVE_TAGS) {
        const cur = counts[t] || 0;
        const lim = base ? (base[t] || 0) : 0;
        if (cur > lim) over.push(file + ':' + t + ' ' + cur + '>' + lim);
      }
    }
    const newFilesWithNative = Object.keys(tsx.nativeByFile).filter((f) => !baseline.nativeByFile[f]);
    gate('G2', '原生交互元素逐文件棘轮（新文件必须为 0）',
      over.length === 0 && newFilesWithNative.length === 0,
      'over=' + over.length + ' newFiles=' + newFilesWithNative.length +
      (over.length ? ' [' + over.slice(0, 6).join('; ') + ']' : '') +
      (newFilesWithNative.length ? ' [new:' + newFilesWithNative.slice(0, 6).join(',') + ']' : ''));

    // G3 退役组件库 import 文件数只降不升。
    const impOk = Object.entries(metrics.legacyImportCounts).every(
      ([lib, n]) => n <= (baseline.legacyImportCounts[lib] || 0));
    gate('G3', '退役组件库 import 文件数 ≤ 基线', impOk,
      JSON.stringify(metrics.legacyImportCounts) + ' vs ' + JSON.stringify(baseline.legacyImportCounts));

    // G4 退役 CSS 类定义数只降不升。
    const classOk = Object.entries(metrics.legacyClassDefs).every(
      ([k, n]) => n <= (baseline.legacyClassDefs[k] || 0)) &&
      metrics.legacyGenericDefs <= (baseline.legacyGenericDefs || 0);
    gate('G4', '退役 CSS 类定义数 ≤ 基线', classOk,
      JSON.stringify(metrics.legacyClassDefs) + ' generic=' + metrics.legacyGenericDefs +
      ' vs ' + JSON.stringify(baseline.legacyClassDefs) + ' generic=' + baseline.legacyGenericDefs);

    // G5 不可达 data-theme 分支只降不升（目标 0）。
    gate('G5', '不可达 data-theme 分支 ≤ 基线（目标 0）',
      metrics.deadThemeOccurrences <= (baseline.deadThemeOccurrences || 0),
      'dead=' + metrics.deadThemeOccurrences + ' vs ' + baseline.deadThemeOccurrences +
      ' values=' + JSON.stringify(metrics.deadThemeValues));
  }

  return {
    schema: 'xuanyu.ui-unification/1',
    generatedAt: new Date().toISOString(),
    sources: { src: SRC, baseline: BASELINE, doc: DOC },
    liveThemes: LIVE_THEMES,
    retiredLibs: RETIRED_LIBS,
    metrics,
    nativeByFile: tsx.nativeByFile,
    legacyImportFiles: tsx.legacyImportFiles,
    baseline,
    gates,
  };
}

function makeBaseline(model) {
  return {
    schema: 'xuanyu.ui-unification-baseline/1',
    generatedAt: new Date().toISOString(),
    note: '棘轮基线：任何计数 > 本文件即 FAIL；只降不升。收敛后重跑 --write-baseline 并随批次提交。',
    nativeTotals: model.metrics.nativeTotals,
    nativeByFile: model.nativeByFile,
    legacyImportCounts: model.metrics.legacyImportCounts,
    legacyClassDefs: model.metrics.legacyClassDefs,
    legacyGenericDefs: model.metrics.legacyGenericDefs,
    deadThemeOccurrences: model.metrics.deadThemeOccurrences,
    deadThemeValues: model.metrics.deadThemeValues,
  };
}

function pad(s, n) {
  const w = [...String(s)].reduce((a, ch) => a + (ch.charCodeAt(0) > 127 ? 2 : 1), 0);
  return String(s) + ' '.repeat(Math.max(1, n - w));
}

function renderDoc(model) {
  const L = [];
  const m = model.metrics;
  const b = model.baseline;
  const fence = BT + BT + BT;
  L.push('# 前端 UI 统一化棘轮看板');
  L.push('');
  L.push('本文由 ' + cs('node scripts/audit/ui-unification.mjs --write') + ' 生成，数字来自脚本对 ' + cs(SRC) + ' 的实测；手改无效（' + cs('--check') + ' 判 FAIL）。');
  L.push('');
  L.push('## 0. 口径');
  L.push('');
  L.push('1. **共享基础层**：shadcn 组件 = ' + cs('web/src/components/ui/') + '，共享层 = ' + cs('web/src/components/shared/') + ' + ' + cs('web/src/components/workbench/') + '；样式词汇 = ' + cs('.xy-*') + '（' + cs('web/src/styles/v2/components.css') + '）；令牌 = ' + cs('--xy-*') + '；运行时主题仅 ' + cs(LIVE_THEMES.join(' / ')) + '。');
  L.push('2. **原生交互元素**：' + NATIVE_TAGS.map((t) => cs('<' + t + '>')).join(' / ') + ' 在 ' + cs(SRC + '/**/*.{tsx,jsx}') + ' 的实际 JSX 逐文件计数，兼容层同样纳入；只豁免基础组件直属文件（' + cs(SHADCN_PREFIX + '*.{ts,tsx}') + '）和已由 Base UI 控件拥有的 render 元素。');
  L.push('3. **退役组件库**：' + RETIRED_LIBS.map(cs).join('、') + '；新代码禁止 import。');
  L.push('4. **退役 CSS 类**：' + RETIRED_CLASS_TOKENS.map((t) => cs('.' + t)).join('、') + ' 的定义数，以及 ' + cs('styles/components/*.css') + ' 里的通用类 ' + RETIRED_GENERIC_CLASSES.map((t) => cs('.' + t)).join('/') + '。');
  L.push('5. **不可达主题分支**：CSS 中 ' + cs('[data-theme=...]') + ' 取值不在 {' + LIVE_THEMES.join(',') + '} 的出现数（运行时不可达）。');
  L.push('6. **棘轮**：任何计数 > 基线即 FAIL；基线里没有的文件视为新文件，其原生交互元素必须为 0。基线只降不升。');
  L.push('');
  L.push('## 1. 现状 vs 基线');
  L.push('');
  L.push('| 指标 | 现状 | 基线 | 方向 |');
  L.push('|---|---|---|---|');
  const dir = (cur, base) => (base == null ? '—' : cur < base ? '↓ 已降 ' + (base - cur) : cur === base ? '= 持平' : '↑ 超基线');
  L.push('| 原生 <button> | ' + m.nativeTotals.button + ' | ' + (b ? b.nativeTotals.button : '—') + ' | ' + dir(m.nativeTotals.button, b && b.nativeTotals.button) + ' |');
  L.push('| 原生 <input> | ' + m.nativeTotals.input + ' | ' + (b ? b.nativeTotals.input : '—') + ' | ' + dir(m.nativeTotals.input, b && b.nativeTotals.input) + ' |');
  L.push('| 原生 <select> | ' + m.nativeTotals.select + ' | ' + (b ? b.nativeTotals.select : '—') + ' | ' + dir(m.nativeTotals.select, b && b.nativeTotals.select) + ' |');
  L.push('| 原生 <textarea> | ' + m.nativeTotals.textarea + ' | ' + (b ? b.nativeTotals.textarea : '—') + ' | ' + dir(m.nativeTotals.textarea, b && b.nativeTotals.textarea) + ' |');
  L.push('| 含原生元素的文件数 | ' + m.nativeFiles + ' | ' + (b ? Object.keys(b.nativeByFile).length : '—') + ' | — |');
  L.push('| 退役库 import 文件数 | ' + JSON.stringify(m.legacyImportCounts) + ' | ' + (b ? JSON.stringify(b.legacyImportCounts) : '—') + ' | — |');
  L.push('| 退役 CSS 类定义数 | ' + JSON.stringify(m.legacyClassDefs) + ' | ' + (b ? JSON.stringify(b.legacyClassDefs) : '—') + ' | — |');
  L.push('| components/*.css 通用类 | ' + m.legacyGenericDefs + ' | ' + (b ? b.legacyGenericDefs : '—') + ' | ' + dir(m.legacyGenericDefs, b && b.legacyGenericDefs) + ' |');
  L.push('| 不可达 data-theme 分支 | ' + m.deadThemeOccurrences + ' | ' + (b ? b.deadThemeOccurrences : '—') + ' | ' + dir(m.deadThemeOccurrences, b && b.deadThemeOccurrences) + ' |');
  L.push('');
  L.push('不可达主题取值分布：' + (Object.keys(m.deadThemeValues).length ? Object.entries(m.deadThemeValues).map(([k, v]) => cs(k) + '×' + v).join('、') : '（无）'));
  L.push('');
  L.push('## 2. 棘轮门');
  L.push('');
  L.push('| 门 | 断言 | 结果 | 实测 |');
  L.push('|---|---|---|---|');
  for (const g of model.gates) L.push('| ' + g.id + ' | ' + g.name + ' | ' + (g.ok ? 'PASS' : 'FAIL') + ' | ' + g.detail + ' |');
  L.push('');
  L.push('## 3. 原生元素最多的文件（Top 15）');
  L.push('');
  const top = Object.entries(model.nativeByFile)
    .map(([f, c]) => ({ f, n: NATIVE_TAGS.reduce((a, t) => a + (c[t] || 0), 0) }))
    .sort((x, y) => y.n - x.n).slice(0, 15);
  L.push('| 文件 | 原生元素数 |');
  L.push('|---|---|');
  for (const t of top) L.push('| ' + cs(t.f) + ' | ' + t.n + ' |');
  L.push('');
  L.push('## 4. 复跑与产物');
  L.push('');
  L.push(fence);
  L.push('node scripts/audit/ui-unification.mjs                  # 打印 + 写 ' + JSON_OUT);
  L.push('node scripts/audit/ui-unification.mjs --write-baseline # 重写基线 ' + BASELINE);
  L.push('node scripts/audit/ui-unification.mjs --write          # 另生成本文');
  L.push('node scripts/audit/ui-unification.mjs --check          # 5 门 + 看板一致性，不一致 exit 1');
  L.push(fence);
  L.push('');
  L.push('产物：' + cs(JSON_OUT) + '（schema ' + cs('xuanyu.ui-unification/1') + '）、' + cs(BASELINE) + '（棘轮基线）、' + cs(DOC) + '（本文）。');
  return L.join('\n') + '\n';
}

function main() {
  const argv = process.argv.slice(2);
  let model = build();
  fs.mkdirSync(R('.artifacts'), { recursive: true });

  if (argv.includes('--write-baseline')) {
    fs.writeFileSync(R(BASELINE), JSON.stringify(makeBaseline(model), null, 2) + '\n');
    console.log('wrote baseline ' + BASELINE);
    // 基线变了，重建模型，否则看板/JSON 会引用旧基线（--write 同跑时尤甚）。
    model = build();
  }
  fs.writeFileSync(R(JSON_OUT), JSON.stringify(model, null, 2) + '\n');

  if (argv.includes('--write')) {
    fs.writeFileSync(R(DOC), renderDoc(model));
    console.log('wrote ' + DOC);
  }

  const m = model.metrics;
  console.log('nativeTotals=' + JSON.stringify(m.nativeTotals) + ' files=' + m.nativeFiles);
  console.log('legacyImports=' + JSON.stringify(m.legacyImportCounts) +
    ' legacyClassDefs=' + JSON.stringify(m.legacyClassDefs) + ' generic=' + m.legacyGenericDefs);
  console.log('deadTheme=' + m.deadThemeOccurrences + ' ' + JSON.stringify(m.deadThemeValues));
  for (const g of model.gates) console.log(g.id + ' ' + (g.ok ? 'PASS' : 'FAIL') + ' ' + g.name + ' [' + g.detail + ']');

  if (argv.includes('--check')) {
    const docExists = fs.existsSync(R(DOC));
    const doc = docExists ? read(DOC) : '';
    const expected = renderDoc(model);
    const failed = model.gates.filter((g) => !g.ok);
    const checks = [
      ['棘轮门全 PASS', failed.length === 0],
      ['DOC 存在', docExists],
      ['DOC 与重生成逐字符一致', docExists && doc === expected],
    ];
    let bad = 0;
    for (const item of checks) {
      if (!item[1]) bad += 1;
      console.log((item[1] ? 'CHECK PASS ' : 'CHECK FAIL ') + item[0]);
    }
    if (bad) {
      if (docExists && doc !== expected) {
        const a = doc.split('\n'); const c = expected.split('\n');
        for (let i = 0; i < Math.max(a.length, c.length); i += 1) {
          if (a[i] !== c[i]) { console.log('first diff @line ' + (i + 1) + ':\n  on-disk: ' + a[i] + '\n  expect : ' + c[i]); break; }
        }
      }
      process.exit(1);
    }
    console.log('CHECK PASS all');
    return;
  }
  if (model.gates.some((g) => !g.ok)) process.exit(1);
}

main();
