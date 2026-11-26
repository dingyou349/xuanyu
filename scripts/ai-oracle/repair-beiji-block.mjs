/** 修复被 PowerShell 弄坏的 beiji collect 段（含 Polaris 跳过）。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/src/fixed_stars.rs', import.meta.url);
const lines = readFileSync(p, 'utf8').split('\n');

// 找到包含 "旧核心 `getBeiJi@3425`" 的那一行（可能被合并成一整行），把它到 "let beiji: Vec<Value>" 段落重写。
const start = lines.findIndex((l) => l.includes('旧核心 `getBeiJi@3425`'));
if (start < 0) {
  console.error('[miss] start');
  process.exit(1);
}
// 向后找到 `.collect();` 结束（最多 10 行）
let end = start;
while (end < lines.length && !lines[end].includes('.collect();')) {
  end += 1;
}
if (end >= lines.length) {
  console.error('[miss] end');
  process.exit(1);
}

const block = [
  '    // 旧核心 `getBeiJi@3425` 对 `stars.content[id]` 逐项 try/except，**Polaris 取不到即跳过**',
  '    // （金标 `beiji[0].id == "Edasich"` 即证据）→ 主动降级到旧行为，勿因 Swiss 能取到就补上。',
  '    let beiji: Vec<Value> = crate::stars::BEIJI_7',
  '        .iter()',
  '        .filter(|id| **id != "Polaris")',
  '        .filter_map(|id| one(id))',
  '        .collect();',
];

const next = [...lines.slice(0, start), ...block, ...lines.slice(end + 1)];
writeFileSync(p, next.join('\n'));
console.log('[ok] beiji block repaired', start + 1, '..', end + 1);
