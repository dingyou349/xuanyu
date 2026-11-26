#!/usr/bin/env node
// verify-all.mjs — 一条命令跑完全部本地验证（总编排）。
//
// 定位：scripts/ci/m0.sh 是 CI 的「硬门」（少而重、全绿才放行）；本脚本是本地
// 总览（全而杂、SKIP 必须显式说清为什么）。它只做编排，不改任何既有门禁
// 脚本的内部逻辑：逐条 spawn 子进程，记录 {name, status, seconds, cmd, tail}，
// 最后打印一张表 + 总耗时。
//
// 用法：
//   node scripts/ci/verify-all.mjs                    # 默认档（几分钟；慢门 SKIP）
//   node scripts/ci/verify-all.mjs --slow             # 加跑 cargo 金标/结论断言（约 +10min）
//   node scripts/ci/verify-all.mjs --only=technique-dod,renderer-dod
//   node scripts/ci/verify-all.mjs --json=.artifacts/verify-all.json
//   node scripts/ci/verify-all.mjs --help             # 列出门禁
//
// 退出码：0 = 无 FAIL（含「全 SKIP」）；1 = 至少一条 FAIL；2 = 用法/参数错误。
// SKIP 不是绿：SKIP 表示「这条在这台机器上没验证」，不等于通过。
//
// 排序原则：快 → 慢；无外部依赖 → 有外部依赖（仓外参考工程 / 起栈）。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');

// ── 参数 ────────────────────────────────────────────────────────────────────
function parseArgs(argv) {
  const out = { slow: false, only: null, json: null, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--slow') out.slow = true;
    else if (a === '--help' || a === '-h') out.help = true;
    else if (a.startsWith('--only=')) out.only = splitList(a.slice(7));
    else if (a === '--only') { out.only = splitList(argv[i + 1] || ''); i += 1; }
    else if (a.startsWith('--json=')) out.json = a.slice(7);
    else if (a === '--json') { out.json = argv[i + 1] || ''; i += 1; }
    else {
      console.error('verify-all: 未知参数 ' + a);
      console.error('用法: node scripts/ci/verify-all.mjs [--slow] [--only=<name,...>] [--json=<path>]');
      process.exit(2);
    }
  }
  if (out.only && out.only.length === 0) { console.error('verify-all: --only 需要一个门禁名'); process.exit(2); }
  return out;
}

function splitList(raw) {
  return String(raw).split(',').map((s) => s.trim()).filter(Boolean);
}

const ARGS = parseArgs(process.argv.slice(2));
const NODE = process.execPath;

// ── 终端宽度/表格（CJK 全角按 2 列，否则中文列会错位） ──────────────────────
function dw(s) {
  let w = 0;
  for (const ch of String(s)) {
    const c = ch.codePointAt(0);
    const wide = c >= 0x1100 && (
      c <= 0x115f || c === 0x2329 || c === 0x232a ||
      (c >= 0x2e80 && c <= 0xa4cf) || (c >= 0xac00 && c <= 0xd7a3) ||
      (c >= 0xf900 && c <= 0xfaff) || (c >= 0xfe30 && c <= 0xfe6f) ||
      (c >= 0xff00 && c <= 0xff60) || (c >= 0xffe0 && c <= 0xffe6) ||
      (c >= 0x1f300 && c <= 0x1f64f) || (c >= 0x1f900 && c <= 0x1f9ff) ||
      (c >= 0x20000 && c <= 0x3fffd));
    w += wide ? 2 : 1;
  }
  return w;
}

function pad(s, width) {
  const text = String(s);
  const gap = width - dw(text);
  return gap > 0 ? text + ' '.repeat(gap) : text;
}

function clip(s, width) {
  const text = String(s).replace(/\s+/g, ' ').trim();
  if (dw(text) <= width) return text;
  let acc = '';
  for (const ch of text) {
    if (dw(acc + ch) > width - 1) break;
    acc += ch;
  }
  return acc + '…';
}

function tailOf(stdout, stderr, lines = 12) {
  const merged = (stdout || '') + (stderr || '');
  const rows = merged.replace(/\r\n/g, '\n').split('\n').filter((l) => l.trim().length > 0);
  return rows.slice(-lines).join('\n');
}

function firstMatch(text, re) {
  const m = (text || '').match(re);
  return m && m[1] ? m[1].trim() : null;
}

// ── cargo 探测：本机 cargo 不在 PATH（在 ~/.cargo/bin） ─────────────────────
let CARGO_CACHE;
function cargoBin() {
  if (CARGO_CACHE !== undefined) return CARGO_CACHE;
  if (process.env.CARGO) { CARGO_CACHE = process.env.CARGO; return CARGO_CACHE; }
  const probe = spawnSync('cargo', ['--version'], { encoding: 'utf8', windowsHide: true });
  if (probe.status === 0) { CARGO_CACHE = 'cargo'; return CARGO_CACHE; }
  const exe = process.platform === 'win32' ? 'cargo.exe' : 'cargo';
  const dirs = [path.join(os.homedir(), '.cargo', 'bin'), '/usr/local/cargo/bin'];
  for (const dir of dirs) {
    const p = path.join(dir, exe);
    if (fs.existsSync(p)) { CARGO_CACHE = p; return CARGO_CACHE; }
  }
  CARGO_CACHE = '';
  return CARGO_CACHE;
}

// ── 副作用护栏 ──────────────────────────────────────────────────────────────
// 有两条门禁的 --check 仍然会重写自己的 .artifacts 产物（内部逻辑如此，本脚本不改它），
// 而 alignment-scorecard 会把 technique-dod / renderer-dod 产物的 generatedAt 原文
// 渲染进记分卡再逐字符比对 —— 谁先跑谁把对方弄红。做法：跑前快照、跑后按字节（含
// mtime）还原，让「--check」对外真的只读，顺序不再互相污染。
const SIDE_EFFECTS = {
  'technique-dod': ['.artifacts/technique-dod.json'],
  'renderer-dod': ['.artifacts/renderer-dod.json'],
};

function snapshot(rels) {
  return rels.map((rel) => {
    const abs = path.join(ROOT, rel);
    try {
      const st = fs.statSync(abs);
      return { rel, abs, buf: fs.readFileSync(abs), atime: st.atime, mtime: st.mtime, existed: true };
    } catch {
      return { rel, abs, buf: null, existed: false };
    }
  });
}

function restore(snaps) {
  const touched = [];
  for (const s of snaps) {
    if (!s.existed) { if (fs.existsSync(s.abs)) { fs.rmSync(s.abs); touched.push(s.rel + '(removed)'); } continue; }
    fs.writeFileSync(s.abs, s.buf);
    fs.utimesSync(s.abs, s.atime, s.mtime);
    touched.push(s.rel);
  }
  return touched;
}

// ── 门禁清单（顺序即汇报顺序） ──────────────────────────────────────────────
// kind: static（纯静态）/ external（仓外东西：参考工程、JDK+mvn、运行中的栈）
// timeoutMs：宁可超时判 FAIL，也不要把「一条命令」挂死在这里。
const GATES = [
  {
    name: 'contract', kind: 'static', timeoutMs: 120000,
    desc: '维护中的 API 契约结构与冻结台账一致',
    cmd: [NODE, 'scripts/contract/validate-contract.mjs'],
  },
  {
    name: 'gen-ts-client', kind: 'static', timeoutMs: 120000,
    desc: '契约 → web/src/api/api.v1.ts 生成物未漂移',
    cmd: [NODE, 'scripts/contract/gen-ts-client.mjs', '--check'],
  },
  {
    name: 'public-web-release', kind: 'static', timeoutMs: 60000,
    desc: '公网构建声明版本、独立资源和发布文件校验',
    cmd: [NODE, '--test', 'scripts/tests/public-web-release.test.mjs'],
  },
  {
    name: 'gen-tokens', kind: 'static', timeoutMs: 60000,
    desc: 'shared/design/tokens.ts → tokens.css 语义色未漂移',
    cmd: [NODE, 'scripts/audit/gen-tokens.mjs', '--check'],
  },
  {
    name: 'gen-tokens-tests', kind: 'static', timeoutMs: 60000,
    desc: '令牌生成器保留手写变量并拒绝冲突',
    cmd: [NODE, '--test', 'scripts/tests/gen-tokens.test.mjs'],
  },
  {
    name: 'test-health-tests', kind: 'static', timeoutMs: 60000,
    desc: '测试健康报告保留失败状态并拒绝覆盖已有摘要',
    cmd: [NODE, '--test', 'scripts/tests/test-health.test.mjs'],
  },
  {
    name: 'test-maintenance', kind: 'static', timeoutMs: 60000,
    desc: '测试盘点、运行范围与历史复核逻辑',
    cmd: [NODE, '--test', 'scripts/tests/test-maintenance-discovery.test.mjs',
      'scripts/tests/test-maintenance-ledger.test.mjs', 'scripts/tests/test-maintenance-runner.test.mjs',
      'scripts/tests/test-maintenance-cli.test.mjs', 'scripts/tests/test-maintenance-legacy.test.mjs'],
  },
  {
    name: 'schema-parity', kind: 'static', timeoutMs: 180000,
    desc: '数据库结构基线 ↔ Postgres 迁移逐字段一致',
    cmd: [NODE, 'scripts/audit/schema-parity.mjs', '--check'],
  },
  {
    name: 'technique-dod', kind: 'static', timeoutMs: 180000,
    desc: '技法 DoD 看板 7 条 frozen 门 + 文档未手改',
    cmd: [NODE, 'scripts/audit/technique-dod.mjs', '--check'],
  },
  {
    name: 'renderer-dod', kind: 'static', timeoutMs: 180000,
    desc: '渲染层 DoD 看板 8 条 frozen 门（参考树缺失时脚本自己 SKIP）',
    cmd: [NODE, 'scripts/audit/renderer-dod.mjs', '--check'],
    skipWhen: (stdout) => (/SKIPPED（参考工程不存在/.test(stdout)
      ? '参考工程不在本机（SKIP 非绿）；用 RENDERER_DOD_REF_ROOT 指向参考 astrostudyui/src'
      : null),
  },
  {
    name: 'alignment-scorecard', kind: 'static', timeoutMs: 180000,
    desc: '对齐记分卡 40 kind × 9 面逐字符重渲染一致',
    cmd: [NODE, 'scripts/audit/alignment-scorecard.mjs', '--check'],
  },
  {
    name: 'ui-unification', kind: 'static', timeoutMs: 120000,
    desc: '前端 UI 统一化棘轮：原生交互元素/退役库 import/退役类/死主题分支只降不升',
    cmd: [NODE, 'scripts/audit/ui-unification.mjs', '--check'],
  },
  {
    name: 'ui-sharing', kind: 'static', timeoutMs: 60000,
    desc: '共享前端依赖方向、增量 UI 候选与公共断点',
    cmd: [NODE, 'scripts/audit/check-ui-sharing.mjs'],
  },
  {
    name: 'd-run', kind: 'external', timeoutMs: 240000,
    desc: '纯 JS 技法 vs 仓外参考 JS（DPHASE_REF）逐例判定',
    cmd: [NODE, 'scripts/parity/d-run.mjs'],
    skipWhen: (stdout) => {
      const m = (stdout || '').match(/PASS (\d+) \| FAIL (\d+) \| SKIP (\d+)/);
      if (!m) return null;
      return Number(m[3]) > 0
        ? '有 ' + m[3] + ' 族参考工程缺失（SKIP 非绿）；设 DPHASE_REF 指向参考 astrostudyui/src'
        : null;
    },
  },
  {
    name: 'cloud-smoke', kind: 'external', timeoutMs: 600000,
    desc: '云边缘 operation 端到端冒烟（41 op 四类断言 + 404/405 + 端口释放）',
    cmd: [NODE, 'scripts/e2e/cloud-smoke.mjs'],
    precheck: async () => {
      const rel = 'scripts/e2e/cloud-smoke.mjs';
      const abs = path.join(ROOT, rel);
      if (!fs.existsSync(abs)) return '缺少 scripts/e2e/cloud-smoke.mjs（task-96 交付物）；SKIP 非绿';
      // 文件存在但语法不闭合 = 还在写（半成品），此时跑它只会得到 SyntaxError，判 SKIP 并点名。
      const chk = spawnSync(NODE, ['--check', abs], { encoding: 'utf8', windowsHide: true });
      if (chk.status === 0) return null;
      const firstErr = (chk.stderr || '').split('\n').find((l) => /SyntaxError|Error:/.test(l)) || 'node --check 失败';
      return '脚本语法不闭合（半成品，非 SKIP 绿）：' + firstErr.trim() + '；SKIP 非绿';
    },
  },
  {
    name: 'verify-goldens', kind: 'slow', slow: true, timeoutMs: 1800000, retryOnceOn: /LNK1104/,
    desc: '1,168 例 BFF 金标回放（cargo xtask verify-goldens，约 6min）',
    cmd: () => [cargoBin(), 'run', '-p', 'xtask', '--offline', '--', 'verify-goldens'],
    precheck: async () => (cargoBin() ? null : 'cargo 不在 PATH / ~/.cargo/bin（SKIP 非绿）'),
  },
  {
    name: 'conclusion-assertions', kind: 'slow', slow: true, timeoutMs: 1800000, retryOnceOn: /LNK1104/,
    desc: '结论级断言（1,168 例 × 冻结字段期望，约 3.5min）',
    cmd: () => [cargoBin(), 'test', '--offline', '--manifest-path', 'rust/server-rs/Cargo.toml',
      '--test', 'conclusion_assertions'],
    precheck: async () => (cargoBin() ? null : 'cargo 不在 PATH / ~/.cargo/bin（SKIP 非绿）'),
  },
];

// ── 单条执行 ────────────────────────────────────────────────────────────────
async function execGate(gate) {
  const started = Date.now();
  const cmdArr = typeof gate.cmd === 'function' ? gate.cmd() : gate.cmd;
  const printable = cmdArr.join(' ');
  const row = (status, note, extra) => Object.assign(
    { name: gate.name, status, seconds: (Date.now() - started) / 1000, cmd: printable, desc: gate.desc, note, tail: '' },
    extra || {},
  );

  if (gate.slow && !ARGS.slow) {
    const mins = gate.name === 'verify-goldens' ? '6' : '3.5';
    return row('SKIP', '默认档不跑（慢门）；加 --slow 运行，约 ' + mins + ' 分钟');
  }
  if (gate.precheck) {
    const reason = await gate.precheck();
    if (reason) return row('SKIP', reason);
  }
  if (!cmdArr[0]) return row('SKIP', '解释器缺失（SKIP 非绿）');

  const guard = SIDE_EFFECTS[gate.name] ? snapshot(SIDE_EFFECTS[gate.name]) : null;
  const spawnOnce = () => spawnSync(cmdArr[0], cmdArr.slice(1), {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: gate.timeoutMs,
    maxBuffer: 64 * 1024 * 1024,
    windowsHide: true,
    env: Object.assign({}, process.env, { NO_COLOR: '1', FORCE_COLOR: '0', CI: '1' }),
  });
  let res = spawnOnce();
  let retried = false;
  // LNK1104：cargo 并行链接多个二进制时抢 %TEMP% 的临时文件，属瞬时环境问题，重跑一次即可。
  if (gate.retryOnceOn && res.status !== 0 && gate.retryOnceOn.test((res.stdout || '') + (res.stderr || ''))) {
    retried = true;
    res = spawnOnce();
  }
  if (guard) restore(guard);
  const seconds = (Date.now() - started) / 1000;
  const stdout = res.stdout || '';
  const stderr = res.stderr || '';
  const tail = tailOf(stdout, stderr);
  const code = res.status;

  if (res.error && res.error.code === 'ETIMEDOUT') {
    return row('FAIL', '超时 ' + Math.round(gate.timeoutMs / 1000) + 's 被杀', { tail });
  }
  if (res.error) return row('FAIL', 'spawn 失败：' + res.error.message, { tail });

  // 脚本自身的 SKIP 约定
  if (gate.skipWhen) {
    const why = gate.skipWhen(stdout, stderr);
    if (why) return row('SKIP', why, { tail });
  }
  if (gate.skipOnExit && Object.prototype.hasOwnProperty.call(gate.skipOnExit, code)) {
    const why = gate.skipOnExit[code];
    if (why) return row('SKIP', why, { tail });
  }
  if (code === 0) {
    const ok = firstMatch(stdout, /^(OK .*|结论：.*|verify-goldens: .*)$/m);
    return row('PASS', (retried ? '（LNK1104 重试 1 次后通过）' : '') + (ok || ''), { tail });
  }

  // 门禁自己的 FAIL 文案有时走 stderr（例：alignment-scorecard 用 console.error），两边都看
  const reason = firstMatch(stdout + '\n' + stderr, /^FAIL (.{0,90})$/m)
    || firstMatch(stderr, /^\s*\^?\s*(?:SyntaxError|Error): (.{0,90})$/m)
    || firstMatch(stderr, /(?:CHECK FAIL|Error|error)[:：]\s*(.{0,90})/m)
    || ('exit ' + code);
  return row('FAIL', clip(reason, 100), { tail });
}

function printHelp() {
  console.log('用法: node scripts/ci/verify-all.mjs [--slow] [--only=<name,...>] [--json=<path>]');
  console.log('');
  console.log('门禁（按执行顺序）:');
  for (const g of GATES) console.log('  ' + pad(g.name, 22) + pad(g.kind, 10) + g.desc);
  console.log('');
  console.log('SKIP 不是绿：SKIP = 这台机器上没验证，不等于通过。');
}

function printTable(rows) {
  const W = { num: 3, name: 20, status: 6, sec: 6 };
  const bar = '├────┼──────────────────────┼────────┼────────┼';
  console.log('┌────┬──────────────────────┬────────┬────────┬');
  console.log('│ ' + pad('#', W.num) + ' │ ' + pad('gate', W.name) + ' │ ' + pad('status', W.status)
    + ' │ ' + pad('秒', W.sec) + ' │ 备注 / SKIP 原因');
  console.log(bar);
  rows.forEach((r, i) => {
    const why = r.status === 'PASS' ? (r.desc || '') : r.note;
    console.log('│ ' + pad(String(i + 1), W.num) + ' │ ' + pad(r.name, W.name) + ' │ '
      + pad(r.status, W.status) + ' │ ' + pad(r.seconds.toFixed(1), W.sec) + ' │ ' + clip(why, 78));
  });
  console.log('└────┴──────────────────────┴────────┴────────┴');
}

async function main() {
  if (ARGS.help) { printHelp(); return 0; }

  let gates = GATES;
  if (ARGS.only) {
    const known = GATES.map((g) => g.name);
    const unknown = ARGS.only.filter((n) => n !== 'slow' && !known.includes(n));
    if (unknown.length) {
      console.error('verify-all: 未知门禁 ' + unknown.join(', '));
      console.error('可选: ' + known.concat('slow').join(', '));
      return 2;
    }
    if (ARGS.only.includes('slow')) { ARGS.slow = true; gates = GATES.filter((g) => g.slow); }
    else gates = GATES.filter((g) => ARGS.only.includes(g.name));
  }

  const startedAt = new Date();
  console.log('verify-all · ' + ROOT);
  console.log('模式: ' + (ARGS.slow ? '全量（--slow）' : '默认（慢门 SKIP）')
    + (ARGS.only ? ' · only=' + ARGS.only.join(',') : '')
    + ' · node ' + process.version);
  console.log('');

  const rows = [];
  for (const gate of gates) {
    process.stdout.write('  → ' + pad(gate.name, 22) + '… ');
    const row = await execGate(gate);
    rows.push(row);
    console.log(row.status + '  ' + row.seconds.toFixed(1) + 's');
  }

  const total = rows.reduce((s, r) => s + r.seconds, 0);
  const count = (st) => rows.filter((r) => r.status === st).length;
  const summary = { pass: count('PASS'), skip: count('SKIP'), fail: count('FAIL') };

  console.log('');
  printTable(rows);
  console.log('合计 ' + rows.length + ' 条 · PASS ' + summary.pass + ' / SKIP ' + summary.skip
    + ' / FAIL ' + summary.fail + ' · 总耗时 ' + total.toFixed(1) + 's');
  console.log('SKIP 不是绿：SKIP = 这条在这台机器上没验证（外部栈 / 参考工程 / 慢门未开），不等于通过。');

  const fails = rows.filter((r) => r.status === 'FAIL');
  if (fails.length) {
    console.log('');
    console.log('── FAIL 明细（tail） ' + '-'.repeat(52));
    for (const f of fails) {
      console.log('');
      console.log('▶ ' + f.name + ' · ' + f.seconds.toFixed(1) + 's · ' + f.cmd);
      console.log('  ' + (f.note || ''));
      console.log((f.tail || '（无输出）').split('\n').map((l) => '  ' + l).join('\n'));
    }
  }

  if (ARGS.json) {
    const outPath = path.isAbsolute(ARGS.json) ? ARGS.json : path.join(ROOT, ARGS.json);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    const report = {
      tool: 'verify-all',
      node: process.version,
      slow: ARGS.slow,
      only: ARGS.only,
      startedAt: startedAt.toISOString(),
      finishedAt: new Date().toISOString(),
      durationSeconds: Number(total.toFixed(3)),
      exitCode: fails.length ? 1 : 0,
      summary,
      gates: rows,
    };
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
    console.log('');
    console.log('报告写入 ' + path.relative(ROOT, outPath));
  }

  return fails.length ? 1 : 0;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  main().then((code) => process.exit(code)).catch((err) => {
    console.error('verify-all: 未捕获异常 ' + (err && err.stack ? err.stack : err));
    process.exit(2);
  });
}

export { GATES, clip, dw, pad, parseArgs };
