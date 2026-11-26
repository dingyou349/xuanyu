/** 修正：beiji 按 `getBeiJi@3432 res.sort(key=takeDecl)`（按赤纬升序）；beidou 保持表序（无 sort）。 */
import { readFileSync, writeFileSync } from 'node:fs';

const src = new URL('../../rust/kinperchart/src/fixed_stars.rs', import.meta.url);
{
  let t = readFileSync(src, 'utf8');
  const oldBlock = `    // **纠正（金标实测）**：\`beiji\` 是 **7 项且含 Polaris（末位）**：
    //   \`Edasich,Thuban,Ketu,Kochab,Alrai,,zeUMi,Polaris\`
    //   ⇒ 之前"跳过 Polaris"的推断是错的（\`beiji[0]=Edasich\` 是**排序**结果，不是跳过）。
    //   排序键待定（非 lon 升序：Polaris lon 88.4 若按 lon 会在首位），下一轮用金标反推排序键。
    let beiji: Vec<Value> = crate::stars::BEIJI_7.iter().filter_map(|id| one(id)).collect();`;
  const newBlock = `    // \`getBeiJi@3425-3433\`：先按 \`const.LIST_BEIJI\`（\`const.py:395\`，7 项含 Polaris）逐项取，
    // 末尾 **\`res.sort(key=takeDecl)\` 按赤纬升序** → 金标顺序 \`Edasich,Thuban,Ketu,Kochab,Alrai,,zeUMi,Polaris\`
    // （Polaris decl≈89.2 最大故在末位；这也解释为何既非表序也非 lon/ra 序）。
    // 与 \`getBeiDou@3416\` 对比：beidou **无 sort**，输出即 \`LIST_BEIDOU\` 表序。
    let mut beiji: Vec<Value> = crate::stars::BEIJI_7.iter().filter_map(|id| one(id)).collect();
    beiji.sort_by(|a, b| {
        a["decl"].as_f64().unwrap_or(0.0).total_cmp(&b["decl"].as_f64().unwrap_or(0.0))
    });`;
  if (!t.includes(oldBlock)) {
    console.error('[miss] block');
    process.exit(1);
  }
  t = t.replace(oldBlock, newBlock);
  writeFileSync(src, t);
  console.log('[ok] beiji sorted by decl');
}

{
  const p = new URL('../../rust/kinperchart/tests/chart_obj_keys.rs', import.meta.url);
  let t = readFileSync(p, 'utf8');
  t = t.replace(/#\[ignore = "beidou\/beiji:[^"]*"\]\n/, '');
  writeFileSync(p, t);
  console.log('[ok] beidou test un-ignored');
}
