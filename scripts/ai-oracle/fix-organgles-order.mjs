/** 修 orgAngles 顺序为 Python chart.angles.content 插入序 [Asc, IC, Desc, MC]。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/src/lib.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
const oldLine = "    const LIST_ANGLES: [&str; 4] = [\"Asc\", \"MC\", \"Desc\", \"IC\"];";
const newLine = "    // Python `chart.angles.content` 的插入序（金标 `inner.orgAngles` 实测）：Asc, IC, Desc, MC。\n    const LIST_ANGLES: [&str; 4] = [\"Asc\", \"IC\", \"Desc\", \"MC\"];";
if (t.includes(oldLine)) {
  t = t.replace(oldLine, newLine);
  writeFileSync(p, t);
  console.log('[ok] orgAngles order fixed');
} else if (t.includes(newLine)) {
  console.log('[skip] already fixed');
} else {
  console.error('[miss] LIST_ANGLES line not found');
  process.exit(1);
}
