/** 接线 enriched_objects + 修 antiscia 运算顺序 + 补 isViaCombust/isViaRepression。 */
import { readFileSync, writeFileSync } from 'node:fs';

const base = new URL('../../rust/kinperchart/src/', import.meta.url);
const lines = (a) => a.join('\n');

// ── 1) chinese.rs：精确 Python 位运算顺序 + burning way 键 ──
{
  const p = new URL('chinese.rs', base);
  let t = readFileSync(p, 'utf8');
  const oldAnti = lines([
    '    let (anti, canti) = horosa_lib::astro_engine::calc_antiscia(lon.rem_euclid(360.0));',
    '    out.insert("antisciaPoint".into(), anti);',
    '    out.insert("cantisciaPoint".into(), canti);',
  ]);
  const newAnti = lines([
    '    out.insert("antisciaPoint".into(), antiscia_point(lon));',
    '    out.insert("cantisciaPoint".into(), cantiscia_point(lon));',
  ]);
  if (t.includes(oldAnti)) {
    t = t.replace(oldAnti, newAnti);
  }
  // 追加 burning way 键（在 mansion 之前插入，顺序对齐金标可放宽；语义必须对）
  const mansionLine = '    out.insert("mansion".into(), mansion_of(lon));';
  if (t.includes(mansionLine) && !t.includes('isViaCombust')) {
    t = t.replace(
      mansionLine,
      lines([
        '    out.insert("mansion".into(), mansion_of(lon));',
        '    // flatlib `setupSpecial`（perchart.py:1364-1369）：燃烧之路四档，默认 standard = [195,225)；',
        '    // isViaRepression = [178,186)。仅在为真时置键（Python 亦只在命中时赋值）。',
        '    if (195.0..225.0).contains(&lon.rem_euclid(360.0)) {',
        '        out.insert("isViaCombust".into(), Value::Bool(true));',
        '    }',
        '    if (178.0..186.0).contains(&lon.rem_euclid(360.0)) {',
        '        out.insert("isViaRepression".into(), Value::Bool(true));',
        '    }',
      ]),
    );
  }
  // 追加 antiscia_point / cantiscia_point 精确实现（Python 原式）
  const fnAnchor = '#[cfg(test)]\nmod tests {';
  if (!t.includes('pub fn antiscia_point')) {
    const add = lines([
      '/// Python `flatlib/object.py:95-100 antiscia`：`relocate(360 - lon + 180)` →',
      '/// `angle.norm(x) = x % 360`。**按原式逐算子复现**（不合并为 `norm(180 - lon)`），',
      '/// 避免末位 1ULP drift（synastry 金标实测）。',
      'pub fn antiscia_point(lon: f64) -> Value {',
      '    let raw = 360.0 - lon + 180.0;',
      '    let n = raw % 360.0;',
      '    point_of(n)',
      '}',
      '',
      '/// Python `flatlib/object.py:102-107 cantiscia`：`relocate(360 - lon)`。',
      'pub fn cantiscia_point(lon: f64) -> Value {',
      '    let n = (360.0 - lon) % 360.0;',
      '    point_of(n)',
      '}',
      '',
      '/// `{sign, signlon, lon}` 三元组（`relocate()` 的 sign/signlon 语义）。',
      'pub fn point_of(lon: f64) -> Value {',
      '    let idx = (((lon / 30.0).floor() as i64).rem_euclid(12)) as usize;',
      '    json!({',
      '        "sign": crate::dignities::SIGN_LIST[idx],',
      '        "signlon": lon % 30.0,',
      '        "lon": lon,',
      '    })',
      '}',
      '',
      fnAnchor,
    ]);
    t = t.replace(fnAnchor, add);
  }
  writeFileSync(p, t);
  console.log('[ok] chinese.rs antiscia/burning-way');
}

// ── 2) lib.rs：模块声明 + enriched_objects() ──
{
  const p = new URL('lib.rs', base);
  let t = readFileSync(p, 'utf8');
  if (!t.includes('pub mod enriched;')) {
    t = t.replace('pub mod chinese;', 'pub mod chinese;\npub mod enriched;');
  }
  if (!t.includes('pub fn enriched_objects')) {
    const anchor = '    /// chart.objects（Python PerChart.chart.objects）。';
    const add = lines([
      '    /// 本命 objects 的 **33 键**（Python `setupPlanets` 富化段）：在引擎现有字段上补齐',
      '    /// `outOfBounds / oobDelta / degreeGender / degreeQuality / specialDegree / monomoiria /',
      '    /// ninthPart / darijan / stationState / meanSpeed / aboveHorizon / hayyiz`，',
      '    /// 并用 Python 表重算 `su`（28 宿 TERM_SU27）与 `mansion`（28 月站），',
      '    /// `antisciaPoint/cantisciaPoint` 按 Python 原式重算；角点走 16 键角度序列化器。',
      '    ///',
      '    /// 依据：`classical_tables.py:68-217`、`perchart.py:1371-1388/1552/3080-3118`、',
      '    /// `flatlib/props.py meanMotion/faction`、`flatlib/utils.py ascdiff/isAboveHorizon`。',
      '    ///',
      '    /// 顺序约束：**先富化、再旋转**（profection 金标 = 旋转后 lon + 本命派生值）。',
      '    pub fn enriched_objects(&self) -> Result<Value, String> {',
      '        let objects = self.chart["chart"]["objects"]',
      '            .as_array()',
      '            .cloned()',
      '            .ok_or_else(|| "PerChart::enriched_objects: 本命盘无星体列表".to_string())?;',
      '        let is_diurnal = self.chart["isDiurnal"].as_bool().unwrap_or(false);',
      '        let mc_ra = objects',
      '            .iter()',
      '            .find(|o| o["id"].as_str() == Some("MC"))',
      '            .and_then(|o| o["ra"].as_f64())',
      '            .unwrap_or(0.0);',
      '        let eps = horosa_lib::astro_engine::calc_obliquity(self.jd)',
      '            .map(|v| (v * 10000.0).round() / 10000.0)',
      '            .unwrap_or(23.4367);',
      '        let out: Vec<Value> = objects',
      '            .iter()',
      '            .map(|obj| enriched::enriched_object(obj, mc_ra, self.lat, eps, is_diurnal))',
      '            .collect();',
      '        Ok(Value::Array(out))',
      '    }',
      '',
      anchor,
    ]);
    if (!t.includes(anchor)) {
      console.error('[miss] lib anchor');
      process.exit(1);
    }
    t = t.replace(anchor, add);
  }
  writeFileSync(p, t);
  console.log('[ok] lib.rs enriched_objects');
}
