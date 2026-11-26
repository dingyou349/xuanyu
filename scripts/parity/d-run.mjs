#!/usr/bin/env node
// 阶段 D 对拍聚合入口：6 个前端自算技法 + 奇门(lingqijing)，一族一进程，汇总表 + 退出码。
// 各族脚本内部已钉死参考 JS sha256（漂移 exit 1）、现算真值、与我方 web/src/platform 副本逐例比对。
// 参考工程在仓库外（ENV DPHASE_REF 可覆盖，默认见每一族脚本）：缺失时各族打印 SKIP 并 exit 2，
// 本脚本如实记为 SKIP —— SKIP 不是绿（不进 PASS 计数），但为不阻塞无参考机的 CI，整体仍 exit 0。
// 用法: node scripts/parity/d-run.mjs            退出码: 0 无 FAIL / 1 任一族 FAIL
// 复跑单族: node scripts/parity/<tech>-ref.mjs   （0 PASS / 1 FAIL / 2 SKIP）
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { ROOT } from './d-ref-shared.mjs';

const FAMILIES = [
  { family: 'liuyao', script: 'scripts/parity/liuyao-ref.mjs' },
  { family: 'zeri', script: 'scripts/parity/zeri-ref.mjs' },
  { family: 'sanshi', script: 'scripts/parity/sanshi-ref.mjs' },
  { family: 'yizhangjing', script: 'scripts/parity/yizhangjing-ref.mjs' },
  { family: 'suzhan', script: 'scripts/parity/suzhan-ref.mjs' },
  { family: 'fengshui', script: 'scripts/parity/fengshui-ref.mjs' },
  { family: 'lingqijing', script: 'scripts/parity/lingqi-ref.mjs' },
];
const RESULT_RE = /^RESULT\s+(\S+)\s+(PASS|FAIL|SKIP)(?:\s+(.*))?$/m;

const rows = [];
for (const item of FAMILIES) {
  const started = Date.now();
  const run = spawnSync(process.execPath, [path.join(ROOT, item.script)], {
    cwd: ROOT, encoding: 'utf8', timeout: 600000, maxBuffer: 32 * 1024 * 1024,
  });
  const stdout = run.stdout || '';
  const stderr = run.stderr || '';
  const hit = RESULT_RE.exec(stdout);
  let status = hit ? hit[2] : (run.status === 0 ? 'PASS' : run.status === 2 ? 'SKIP' : 'FAIL');
  const detail = (hit && hit[3]) ? hit[3].trim()
    : (run.status === 2 ? '参考工程缺失（SKIP 非绿）'
      : (run.status === 0 ? '未打印 RESULT 行，按退出码判定' : `exit=${run.status}`));
  if (run.error) status = 'FAIL';
  rows.push({
    family: item.family, status, detail,
    exit: run.error ? 'spawn-error' : String(run.status),
    ms: Date.now() - started,
    tail: (stderr.trim().split('\n').filter(Boolean).slice(-2).join(' | ') || '').slice(0, 160),
  });
}

const pass = rows.filter((r) => r.status === 'PASS').length;
const fail = rows.filter((r) => r.status === 'FAIL').length;
const skip = rows.filter((r) => r.status === 'SKIP').length;

console.log('');
console.log('阶段 D 对拍汇总（每族独立进程，真值现算，参考 sha256 已钉死）');
console.log('family        status  cases             exit  耗时');
for (const r of rows) {
  console.log(`${r.family.padEnd(13)} ${r.status.padEnd(7)} ${r.detail.padEnd(17)} ${String(r.exit).padEnd(5)} ${r.ms}ms`);
  if (r.status !== 'PASS' && r.tail) console.log(`  └ ${r.family} stderr: ${r.tail}`);
}
console.log('');
console.log(`合计：${rows.length} 族 | PASS ${pass} | FAIL ${fail} | SKIP ${skip}`);
if (skip > 0) console.log('注意：SKIP 表示参考工程不在本机（ENV DPHASE_REF 可指向），不计入 PASS —— 未验证，非绿。');
if (fail > 0) {
  console.log('结论：对拍不通过（存在 FAIL）—— 参考实现与我方副本已分叉，或参考源 sha 漂移。');
  process.exit(1);
}
console.log('结论：无 FAIL。' + (skip > 0 ? '仍有 SKIP 项未在本机验证。' : '全部技法与我方实现逐例一致。'));
process.exit(0);
