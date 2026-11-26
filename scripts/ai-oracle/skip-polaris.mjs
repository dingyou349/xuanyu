/** 旧核心行为：LIST_BEIJI 的 Polaris 在 stars.content 取不到 → 静默跳过（勿补）。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/src/fixed_stars.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
const anchor = '    let one = |id: &str| -> Option<Value> {';
if (!t.includes('Polaris 在旧核心取不到')) {
  if (!t.includes(anchor)) {
    console.error('[miss] one closure anchor');
    process.exit(1);
  }
  t = t.replace(
    anchor,
    '    // 旧核心行为：`getBeiJi@3425` 对 `stars.content[id]` 是 try/except 逐项取，\n' +
      '    // **Polaris 在旧核心的 content 里取不到 → 静默跳过**（金标 `beiji[0].id == "Edasich"` 即证据）。\n' +
      '    // 我们 Swiss 能取到 Polaris，但必须**主动降级到旧行为**，否则永远多一键/一项。\n' +
      '    // 与 `fixedStars` 67 不去重、`beiji` 跳过、`gender` 恒男同属「旧核心行为，勿修」。\n' +
      '    let one = |id: &str| -> Option<Value> {\n' +
      '        if id == "Polaris" {\n' +
      '            return None;\n' +
      '        }',
  );
  writeFileSync(p, t);
  console.log('[ok] Polaris skip added');
} else {
  console.log('[skip] already');
}
