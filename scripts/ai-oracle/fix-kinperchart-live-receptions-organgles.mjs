/** 修 lead 指定的两处：receptions 现算 + org_angles 用 Python 序列化器。 */
import { readFileSync, writeFileSync } from 'node:fs';

const base = new URL('../../rust/kinperchart/src/', import.meta.url);
const lines = (a) => a.join('\n');

// ── 1) aspects.rs：追加 pub is_aspecting ──
{
  const p = new URL('aspects.rs', base);
  let t = readFileSync(p, 'utf8');
  if (!t.includes('pub fn is_aspecting')) {
    const anchor = '/// `perchart.getAspects()`（`normalAsp`）。';
    const add = lines([
      '/// flatlib `aspects.isAspecting(obj1, obj2, aspList)`：',
      '/// `_aspectDict(obj1, obj2)` 命中且 `orb < obj1.orb()`（**只比 obj1 的轨**；`receives()` 里 obj1 = 受益星）。',
      'pub fn is_aspecting(obj1: &Obj, obj2: &Obj, asp_list: &[f64]) -> bool {',
      '    match aspect_dict(obj1, obj2, asp_list) {',
      '        Some((_, orb, _)) => orb < obj1.orb(),',
      '        None => false,',
      '    }',
      '}',
      '',
      anchor,
    ]);
    if (!t.includes(anchor)) {
      console.error('[miss] aspects anchor');
      process.exit(1);
    }
    t = t.replace(anchor, add);
    writeFileSync(p, t);
    console.log('[ok] aspects::is_aspecting');
  }
}

// ── 2) dignities.rs：追加 take_planet_dignity ──
{
  const p = new URL('dignities.rs', base);
  let t = readFileSync(p, 'utf8');
  if (!t.includes('pub fn take_planet_dignity')) {
    const anchor = '#[cfg(test)]\nmod tests {';
    const add = lines([
      '/// `astrostudy/perchart.py:2064-2085 PerChart.takePlanetDignity(planetId, dignities)`：',
      '/// 该体在自身宫位/度数上拥有的尊严名，**顺序固定** ruler → exalt → dayTrip → nightTrip',
      '/// → partTrip → term → face → fall → exile（供 `beneficiaryDignity` / `selfDignity` 复现）。',
      'pub fn take_planet_dignity(planet_id: &str, info: &[(&\'static str, Option<&\'static str>)]) -> Vec<&\'static str> {',
      '    let mut res = Vec::new();',
      '    for key in ["ruler", "exalt", "dayTrip", "nightTrip", "partTrip", "term", "face", "fall", "exile"] {',
      '        if info',
      '            .iter()',
      '            .any(|(dign, owner)| *dign == key && *owner == Some(planet_id))',
      '        {',
      '            res.push(key);',
      '        }',
      '    }',
      '    res',
      '}',
      '',
      anchor,
    ]);
    if (!t.includes(anchor)) {
      console.error('[miss] dignities anchor');
      process.exit(1);
    }
    t = t.replace(anchor, add);
    writeFileSync(p, t);
    console.log('[ok] dignities::take_planet_dignity');
  }
}

// ── 3) lib.rs：模块声明 / org_angles 序列化 / receptions 现算 ──
{
  const p = new URL('lib.rs', base);
  let t = readFileSync(p, 'utf8');

  if (!t.includes('pub mod chinese;')) {
    t = t.replace('pub mod aspects;', 'pub mod aspects;\npub mod chinese;');
  }

  // 3a) 构造时把四轴快照用 Python 序列化器处理
  const snapAnchor = '        let angles_snapshot = angles_of(&chart);';
  if (t.includes(snapAnchor) && !t.includes('angles_of(&chart)\n            .as_array()')) {
    t = t.replace(
      snapAnchor,
      lines([
        '        let angles_snapshot = chinese::serialize_angles(&angles_of(&chart));',
      ]),
    );
  }

  // 3b) receptions 现算：替换 section("receptions") 实现
  const oldReceptions = lines([
    '    /// Python `getReceptions()` —— 形状 `{normal:[...], abnormal:[...]}`，实现同',
    '    /// `web/src-tauri/src/western_original_receptions.rs`（Windows PerChart 逐字移植，',
    '    /// `astro_engine.rs:803` 已把它接进本命盘）→ 这里直传，astrology 金标逐字段实测相等。',
    '    pub fn receptions(&self) -> Result<Value, String> {',
    '        self.section("receptions")',
    '    }',
  ]);
  const newReceptions = lines([
    '    /// Python `PerChart.getReceptions()` @2202-2241（**现算**，不读构造期缓存）：',
    '    ///',
    '    /// 对 `planets = 七政 +（非传统盘）三王` 的两两组合 `(supplier=A, beneficiary=B)`：',
    '    /// `rec = inDignities(B.sign, B.signlon, A)`（仅当 `aspects.isAspecting(B, A, MAJOR_ASPECTS)`）；',
    '    /// 过滤 `exile/fall` 得 `list`；`dig = takePlanetDignity(B, getInfo(B))`；',
    '    /// 收录条件 `("exalt" ∈ list || "ruler" ∈ list) || (len(list) > 1 && strongRecption == false)`；',
    '    /// `dig` 含 `exile/fall` → `abnormal`，否则 `normal`。输出 `{normal, abnormal}`。',
    '    ///',
    '    /// 之所以必须现算：`relocate_object/angle/house` 改黄经后，构造期缓存的 receptions 会过期',
    '    /// （Lead 实测 synastry b01 长度 3≠6 即此因）。',
    '    pub fn receptions(&self) -> Result<Value, String> {',
    '        let objs = aspects::objects_of(&self.chart);',
    '        if objs.is_empty() {',
    '            return Err("PerChart::receptions: 本命盘无星体列表".into());',
    '        }',
    '        let tradition = self.params.get("tradition").and_then(Value::as_bool).unwrap_or(false);',
    '        let strong_reception = self',
    '            .params',
    '            .get("strongRecption")',
    '            .and_then(Value::as_bool)',
    '            .unwrap_or(false);',
    '        let mut planets: Vec<&str> = vec!["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];',
    '        if !tradition {',
    '            planets.extend(["Uranus", "Neptune", "Pluto"]);',
    '        }',
    '        let find = |id: &str| objs.iter().find(|o| o.id == id);',
    '        let mut normal: Vec<Value> = Vec::new();',
    '        let mut abnormal: Vec<Value> = Vec::new();',
    '        for supplier in &planets {',
    '            for beneficiary in &planets {',
    '                if supplier == beneficiary {',
    '                    continue;',
    '                }',
    '                let (Some(a), Some(b)) = (find(supplier), find(beneficiary)) else { continue };',
    '                // dynchart.receives(A, B)：B 是否成相于 A（只比 B 的轨），且 A 的尊严落在 B 的宫位/度数上。',
    '                let rec = if aspects::is_aspecting(b, a, &aspects::MAJOR_ASPECTS) {',
    '                    dignities::in_dignities(&b.sign, b.signlon, supplier)',
    '                } else {',
    '                    Vec::new()',
    '                };',
    '                if rec.is_empty() {',
    '                    continue;',
    '                }',
    '                let list: Vec<&\'static str> = rec',
    '                    .iter()',
    '                    .copied()',
    '                    .filter(|d| *d != "exile" && *d != "fall")',
    '                    .collect();',
    '                let info = dignities::get_info(&b.sign, b.signlon);',
    '                let dig = dignities::take_planet_dignity(beneficiary, &info);',
    '                let has_good = list.contains(&"exalt") || list.contains(&"ruler");',
    '                if !(has_good || (list.len() > 1 && !strong_reception)) {',
    '                    continue;',
    '                }',
    '                let item = json!({',
    '                    "beneficiary": beneficiary,',
    '                    "supplier": supplier,',
    '                    "beneficiaryDignity": dig,',
    '                    "supplierRulerShip": rec,',
    '                });',
    '                if dig.contains(&"exile") || dig.contains(&"fall") {',
    '                    abnormal.push(item);',
    '                } else {',
    '                    normal.push(item);',
    '                }',
    '            }',
    '        }',
    '        Ok(json!({ "normal": normal, "abnormal": abnormal }))',
    '    }',
  ]);
  if (!t.includes(oldReceptions)) {
    console.error('[miss] receptions block');
    process.exit(1);
  }
  t = t.replace(oldReceptions, newReceptions);
  writeFileSync(p, t);
  console.log('[ok] lib.rs patched');
}
