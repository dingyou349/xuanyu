/** LIST_ANGLES 顺序修正：[Asc, MC, Desc, IC]（金标 stars 末两组顺序证据）。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/src/fixed_stars.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
const oldLine = 'const ANGLES: [&str; 4] = ["Asc", "Desc", "MC", "IC"];';
const newLine = '// `const.LIST_ANGLES` = [Asc, MC, Desc, IC]（金标 `stars` 末两组顺序为 MC,Desc 即此序）。\nconst ANGLES: [&str; 4] = ["Asc", "MC", "Desc", "IC"];';
if (t.includes(newLine)) {
  console.log('[skip] already fixed');
} else if (t.includes(oldLine)) {
  t = t.replace(oldLine, newLine);
  writeFileSync(p, t);
  console.log('[ok] ANGLES order fixed');
} else {
  console.error('[miss] ANGLES line');
  process.exit(1);
}
