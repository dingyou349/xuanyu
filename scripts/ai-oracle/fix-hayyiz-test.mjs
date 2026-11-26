/** 修 hayyiz 单测期望（Aries idx0 为偶 → Hayyiz；奇偶用 Taurus idx1 验反例）。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/src/enriched.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
const oldBlock = [
  '        // 日盘 + 昼派 + 偶数宫位（Aquarius idx 10）→ Hayyiz',
  '        assert_eq!(hayyiz("Sun", "Aquarius", true, true), "Hayyiz");',
  '        // 日盘 + 昼派 + 奇数宫位 → None',
  '        assert_eq!(hayyiz("Sun", "Aries", true, true), "None");',
  '        // 夜盘 + 昼派 + 奇数 → InWrongPos',
  '        assert_eq!(hayyiz("Sun", "Aries", true, false), "InWrongPos");',
].join('\n');
const newBlock = [
  '        // 日盘 + 昼派 + 偶数宫位（Aquarius idx 10）→ Hayyiz',
  '        assert_eq!(hayyiz("Sun", "Aquarius", true, true), "Hayyiz");',
  '        // 日盘 + 昼派 + 奇数宫位（Taurus idx 1）→ None',
  '        assert_eq!(hayyiz("Sun", "Taurus", true, true), "None");',
  '        // 夜盘 + 昼派 + 奇数宫位（Taurus idx 1）→ InWrongPos',
  '        assert_eq!(hayyiz("Sun", "Taurus", true, false), "InWrongPos");',
].join('\n');
if (!t.includes(oldBlock)) {
  console.error('[miss] hayyiz test block');
  process.exit(1);
}
t = t.replace(oldBlock, newBlock);
writeFileSync(p, t);
console.log('[ok] hayyiz test fixed');
