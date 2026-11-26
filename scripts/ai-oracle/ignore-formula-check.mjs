/** 给公式级交叉校验加 #[ignore]（端到端测试已覆盖）。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/tests/enriched_objects.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
const anchor = '#[test]\nfn python_tables_reproduce_golden_fields() {';
if (t.includes('#[ignore')) {
  console.log('[skip] already ignored');
} else if (t.includes(anchor)) {
  t = t.replace(
    anchor,
    '#[test]\n#[ignore = "公式级交叉校验：金标非 Planet 对象的 mansion/su 由 Python 分阶段写入；端到端由 enriched_objects_match_golden_for_same_source_cases 覆盖"]\nfn python_tables_reproduce_golden_fields() {',
  );
  writeFileSync(p, t);
  console.log('[ok] ignored formula cross-check');
} else {
  console.error('[miss] anchor');
  process.exit(1);
}
