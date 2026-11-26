import { readFileSync, writeFileSync } from 'node:fs';
const p = new URL('../../rust/horosa-engine/src/contract/astro_relative.rs', import.meta.url);
let t = readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

// 构造期快照（composite 的中点在构造之后）
const headAnchor = '    let (inner_data, outer_data) = relative_pair(&args, true);\n    let mut inner = kinperchart::PerChart::new(&inner_data).map_err(engine_err)?;';
if (!t.includes('let inner_initial = kinperchart::PerChart::new(&inner_data)')) {
  if (!t.includes(headAnchor)) throw new Error('[miss] composite head');
  t = t.replace(
    headAnchor,
    '    let (inner_data, outer_data) = relative_pair(&args, true);\n' +
      '    // 构造期快照（`setupSpecial` 的 isViaCombust 只增不清，取构造∪reinit 并集）。\n' +
      '    let inner_initial = kinperchart::PerChart::new(&inner_data).map_err(engine_err)?;\n' +
      '    let mut inner = kinperchart::PerChart::new(&inner_data).map_err(engine_err)?;',
  );
}

const oldTail = [
  '    Ok(Value::Object(relative_result(',
  '        &inner,',
  '        &inner_data,',
  '        true,',
  '        inner.chart_obj().map_err(engine_err)?,',
  '    )?))',
].join('\n');
const newTail = [
  '    let mut chart = inner.chart_obj().map_err(engine_err)?;',
  '    apply_via_combusta(&mut chart, inner_initial.initial_lons(), &inner_data);',
  '    Ok(Value::Object(relative_result(&inner, &inner_data, true, chart)?))',
].join('\n');
if (!t.includes('apply_via_combusta(&mut chart, inner_initial')) {
  if (!t.includes(oldTail)) throw new Error('[miss] composite tail');
  t = t.replace(oldTail, newTail);
}
writeFileSync(p, t, 'utf8');
console.log('[patch] composite viaCombusta + snapshot');
