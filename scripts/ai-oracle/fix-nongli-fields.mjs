import { readFileSync, writeFileSync } from 'node:fs';
const p = new URL('../../rust/horosa-engine/src/contract/astro_relative.rs', import.meta.url);
let t = readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const old = '    let nongli = astrostudycn::shared_bazi::java_nongli(&args, &bazi_core).map_err(engine_err)?;';
const neu = [
  '    let mut nongli = astrostudycn::shared_bazi::java_nongli(&args, &bazi_core).map_err(engine_err)?;',
  '    // Java `OnlyFourColumns.getNongli()` 比 Python `NongLi.toMap()` 多 `bazi`（四柱富化）与',
  '    // `direct`（童限 Direction）；二者在 `compute_java_bazi` 的 core 里现成，直接补入。',
  '    if let Some(map) = nongli.as_object_mut() {',
  '        if let Some(four) = bazi_core.pointer("/bazi/fourColumns") {',
  '            map.insert("bazi".into(), four.clone());',
  '        }',
  '        if let Some(direct) = bazi_core.pointer("/bazi/direction") {',
  '            map.insert("direct".into(), direct.clone());',
  '        }',
  '    }',
].join('\n');
if (!t.includes('nongli 比 Python')) {
  if (!t.includes(old)) throw new Error('[miss] nongli line');
  t = t.replace(old, neu);
}
writeFileSync(p, t, 'utf8');
console.log('[patch] nongli bazi/direct augment');
