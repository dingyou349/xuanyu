/**
 * 移植 `chart_obj` 第 23 键 `su28Virtual`（Python `getVirtualFixedStarSu28@3138`
 * → `guostarsect/guo74.py::Guo74.virtualSu28()`）。
 *
 * 生成：
 *   1. `rust/kinperchart/src/su28_virtual.rs`（源模板：`assets/su28_virtual.rs.txt`）
 *   2. `rust/kinperchart/src/lib.rs` 注册 `pub mod su28_virtual;`
 *   3. `rust/kinperchart/src/chart_obj.rs` 接线（插键 + 从 missing 清单移除）
 *   4. `rust/kinperchart/tests/chart_obj_keys.rs` 追加 19 例金标比对
 */
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);

const moduleSource = readFileSync(
  new URL('./assets/su28_virtual.rs.txt', import.meta.url),
  'utf8',
);

const modulePath = new URL('rust/kinperchart/src/su28_virtual.rs', root);
writeFileSync(modulePath, moduleSource, 'utf8');
console.log('[write] rust/kinperchart/src/su28_virtual.rs');

// 1) lib.rs：注册模块
{
  const p = new URL('rust/kinperchart/src/lib.rs', root);
  let t = readFileSync(p, 'utf8');
  if (!t.includes('pub mod su28_virtual;')) {
    const anchor = 'pub mod su28;\n';
    if (!t.includes(anchor)) throw new Error('[miss] pub mod su28;');
    t = t.replace(anchor, anchor + 'pub mod su28_virtual;\n');
  }
  writeFileSync(p, t, 'utf8');
  console.log('[patch] lib.rs mod');
}

// 2) chart_obj.rs：接线 + 移除 missing 项 + ready 加名
{
  const p = new URL('rust/kinperchart/src/chart_obj.rs', root);
  let t = readFileSync(p, 'utf8');
  const anchor = '    out.insert("su28Adjust".into(), fixed_star_su28);\n';
  if (!t.includes(anchor)) throw new Error('[miss] su28Adjust anchor');
  if (!t.includes('crate::su28_virtual::su28_virtual')) {
    t = t.replace(
      anchor,
      anchor +
        '    // `su28Virtual`（`getVirtualFixedStarSu28@3138` → `guo74.virtualSu28()`）。\n' +
        '    out.insert("su28Virtual".into(), crate::su28_virtual::su28_virtual(base)?);\n',
    );
  }
  t = t.replace('        "su28Virtual（getVirtualFixedStarSu28@3138）",\n', '');
  t = t.replace(
    '"signsRA", "dayofweek", "dayerStar", "signsRaDoubingSu28", "su28Adjust",',
    '"signsRA", "dayofweek", "dayerStar", "signsRaDoubingSu28", "su28Adjust", "su28Virtual",',
  );
  writeFileSync(p, t, 'utf8');
  console.log('[patch] chart_obj.rs');
}

// 3) tests/chart_obj_keys.rs：追加金标比对
{
  const p = new URL('rust/kinperchart/tests/chart_obj_keys.rs', root);
  let t = readFileSync(p, 'utf8');
  if (!t.includes('fn su28_virtual_matches_golden')) {
    t += `
/// \`su28Virtual\`：28 条逐字段（\`id/type/lon/lat/ra/decl/sign/signlon/name/wuxing/animal\`
/// + 5 个恒 0 字段）。
#[test]
fn su28_virtual_matches_golden() {
    let mut checked = 0;
    for case in golden_cases().iter().filter(|c| c["status"] == 200) {
        let id = case["id"].as_str().unwrap_or("?");
        let pc = PerChart::new(&args_of(case)).expect("new");
        let mine = kinperchart::su28_virtual::su28_virtual(&pc).expect("su28Virtual");
        let golden = &case["response"]["result"]["chart"]["su28Virtual"];
        assert_eq!(mine.as_array().map(|a| a.len()), Some(28), "{id}: su28Virtual 必须 28 条");
        assert!(same(&mine, golden), "{id}: su28Virtual 不一致\\n  实际={}\\n  金标={}", mine, golden);
        checked += 1;
    }
    println!("astrology: su28Virtual {checked}/19 逐字段一致");
}
`;
  }
  writeFileSync(p, t, 'utf8');
  console.log('[patch] tests/chart_obj_keys.rs');
}
