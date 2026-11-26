/** Test A 限定 Planet（12 键公式校验）；角点仍用序列化器校验。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/tests/enriched_objects.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
const anchor = '            // 行星：12 个富化键里与「本函数公式」相关的部分 + su/mansion/antiscia';
const guarded = [
  '            // 行星：12 个富化键里与「本函数公式」相关的部分 + su/mansion/antiscia',
  '            // 注：金标里非 Planet 对象（角点/中点/阿拉伯点）的 mansion/su 由 Python 在不同阶段写入，',
  '            // 未必等于「由其最终 lon 直接查表」；这些对象由下方 Test B（端到端）覆盖。',
  '            if g["type"].as_str() != Some("Planet") {',
  '                n += 1;',
  '                continue;',
  '            }',
].join('\n');
if (!t.includes(anchor)) {
  console.error('[miss] anchor');
  process.exit(1);
}
t = t.replace(anchor, guarded);
writeFileSync(p, t);
console.log('[ok] test A scoped to Planet');
