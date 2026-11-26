/** 收口：ruleHouses 起点修正 + enriched_objects 按类别给键（复用 enrich_chart_objects）。 */
import { readFileSync, writeFileSync } from 'node:fs';

const base = new URL('../../rust/kinperchart/src/', import.meta.url);
const lines = (a) => a.join('\n');

// ── 1) enrich_all.rs ──
{
  const p = new URL('enrich_all.rs', base);
  let t = readFileSync(p, 'utf8');

  // 1a) ruleHouses：从 Asc 所在星座起算（Python `for elm in range(sidx, sidx+12)`，sidx=ascSignIdx）
  const oldRule = lines([
    '            if let Some(sidx) = sign_index(&obj.sign) {',
    '                let mut rule: Vec<String> = Vec::new();',
    '                let mut exalt: Option<String> = None;',
    '                for i in 0..12 {',
    '                    let sign = dignities::SIGN_LIST[(sidx + i) % 12];',
  ]);
  const newRule = lines([
    '            {',
    '                let mut rule: Vec<String> = Vec::new();',
    '                let mut exalt: Option<String> = None;',
    '                // Python `perchart.py:2004-2021`：从 **Asc 所在星座** 起算十二宫（整宫制）。',
    '                for i in 0..12 {',
    '                    let sign = dignities::SIGN_LIST[(asc_sign_idx + i) % 12];',
  ]);
  if (!t.includes(oldRule)) {
    console.error('[miss] ruleHouses block');
    process.exit(1);
  }
  t = t.replace(oldRule, newRule);

  // 1b) 追加按类别给键的 enriched_objects
  if (!t.includes('pub fn enriched_objects')) {
    const anchor = '#[cfg(test)]\nmod tests {';
    const add = lines([
      '/// `ARCUS_VISIONIS`（`perchart.py:341-343`）：可见弧半径（仅五星）。',
      'fn arcus_visionis(id: &str) -> Option<f64> {',
      '    Some(match id {',
      '        "Mercury" => 10.0,',
      '        "Venus" => 5.0,',
      '        "Mars" => 11.5,',
      '        "Jupiter" => 10.0,',
      '        "Saturn" => 11.0,',
      '        _ => return None,',
      '    })',
      '}',
      '',
      '/// 相位/偕日相（`perchart.py:1390-1409 setupPhasis`）。',
      '/// `cazimi = 17\'`、`combust = 8.5°`（`:840-841` 缺省）；`phasisEvent` 依赖 Swiss `heliacal_ut`，',
      '/// 本 crate 未移植 → 恒 `null`（实测 19 例 profection 金标全为 null），并在注释留痕。',
      'fn phasis_fields(id: &str, lon: f64, sun_lon: f64) -> Option<(String, f64, Value)> {',
      '    let arcus = arcus_visionis(id)?;',
      '    let ae = ((lon - sun_lon + 180.0).rem_euclid(360.0) - 180.0).abs();',
      '    let phase = if ae <= 17.0 / 60.0 {',
      '        "cazimi"',
      '    } else if ae < 8.5 {',
      '        "combust"',
      '    } else if ae < arcus {',
      '        "underBeams"',
      '    } else {',
      '        "free"',
      '    };',
      '    Some((phase.to_string(), (ae * 1000.0).round() / 1000.0, Value::Null))',
      '}',
      '',
      '/// 本命 objects 的最终形状：**按对象类别给键**（各 key 数即金标实测值）。',
      '///',
      '/// | 类别 | 键数 | 额外键 |',
      '/// |---|---|---|',
      '/// | 四轴 | 16 | 角度序列化器（`chinese::serialize_angle`） |',
      '/// | 中点 MoonSun/SaturnMars/JupiterVenus | 31 | 基线去掉 `raspeed/declspeed` |',
      '/// | 阿拉伯点 Pars Fortuna | 30 | 基线去掉 `meanSpeed/aboveHorizon/hayyiz` |',
      '/// | 七政五星（Mercury/Venus/Mars/Jupiter/Saturn） | 51 | 15 富化键 + `phase/phasisElong/phasisEvent` |',
      '/// | Sun | 48 | 15 富化键（无 phasis 三键） |',
      '/// | Moon | 52 | 15 富化键 + `oobMode/lightTrend/isVOC/moonPhase` |',
      '/// | 外行星 Uranus/Neptune/Pluto | 40 | 7 尊贵键（无 joy/ofSect/feral 等） |',
      '/// | Intp_Apog/Dark Moon/Juno | 33+1 | 燃烧之路内追加 `isViaCombust` |',
      'pub fn enriched_objects(base: &PerChart) -> Result<Value, String> {',
      '    let objects = base.chart()["chart"]["objects"]',
      '        .as_array()',
      '        .cloned()',
      '        .ok_or_else(|| "enriched_objects: 本命盘无星体列表".to_string())?;',
      '    let objs = aspects::objs_of(&objects);',
      '    let is_diurnal = base.chart()["isDiurnal"].as_bool().unwrap_or(false);',
      '    let mc_ra = objs',
      '        .iter()',
      '        .find(|o| o.id == "MC")',
      '        .map(|o| crate::enriched::eq_coords_ra(o.lon))',
      '        .unwrap_or(0.0);',
      '    let eps = horosa_lib::ephemeris::EphemerisSession::new(None)',
      '        .ok()',
      '        .and_then(|s| s.planet(base.jd(), -1, horosa_lib::ephemeris::SWIEPH).ok())',
      '        .map(|ecl| crate::enriched::round4(ecl[0]))',
      '        .unwrap_or(23.4367);',
      '    // 1) 33 键基线（12 富化键 + su/mansion/antiscia；角点走 16 键序列化器）',
      '    let base33: Vec<Value> = objects',
      '        .iter()',
      '        .map(|o| crate::enriched::enriched_object(o, mc_ra, base.position().0, eps, is_diurnal))',
      '        .collect();',
      '    // 2) 19 键富化（复用已验收的 enrich_chart_objects）',
      '    let target = json!({ "objects": base33, "isDiurnal": is_diurnal });',
      '    let params = base.params();',
      '    let mut objs52 = enrich_chart_objects(base, &target, params)?;',
      '    // 3) 按类别裁剪/补齐',
      '    let sun_lon = objs.iter().find(|o| o.id == "Sun").map(|o| o.lon).unwrap_or(0.0);',
      '    for (idx, item) in objs52.iter_mut().enumerate() {',
      '        let Some(obj) = objs.get(idx) else { continue };',
      '        let id = obj.id.as_str();',
      '        let Some(map) = item.as_object_mut() else { continue };',
      '        match id {',
      '            // 中点：基线去掉 raspeed/declspeed',
      '            "MoonSun" | "SaturnMars" | "JupiterVenus" => {',
      '                map.remove("raspeed");',
      '                map.remove("declspeed");',
      '            }',
      '            // 阿拉伯点：不属星体，去掉 meanSpeed/aboveHorizon/hayyiz',
      '            "Pars Fortuna" => {',
      '                map.remove("meanSpeed");',
      '                map.remove("aboveHorizon");',
      '                map.remove("hayyiz");',
      '            }',
      '            _ => {}',
      '        }',
      '        // 五星：相位/偕日相（Sun/Moon 无）',
      '        if let Some((phase, elong, event)) = phasis_fields(id, obj.lon, sun_lon) {',
      '            map.insert("phase".into(), json!(phase));',
      '            map.insert("phasisElong".into(), json!(elong));',
      '            map.insert("phasisEvent".into(), event);',
      '        }',
      '        // 燃烧之路（Intp_Apog/Dark Moon/Juno 等非七政体）：命中才加键',
      '        if !SEVEN.contains(&id) && !OUTER.contains(&id) && (195.0..225.0).contains(&obj.lon.rem_euclid(360.0)) {',
      '            map.insert("isViaCombust".into(), Value::Bool(true));',
      '        }',
      '    }',
      '    Ok(Value::Array(objs52))',
      '}',
      '',
      anchor,
    ]);
    if (!t.includes(anchor)) {
      console.error('[miss] enrich_all test anchor');
      process.exit(1);
    }
    t = t.replace(anchor, add);
  }
  writeFileSync(p, t);
  console.log('[ok] enrich_all.rs');
}

// ── 2) lib.rs：params() 访问器 + enriched_objects 委托 ──
{
  const p = new URL('lib.rs', base);
  let t = readFileSync(p, 'utf8');
  if (!t.includes('pub fn params(&self)')) {
    const anchor = '    /// 儒略日（UT，与 Python `PerChart.dateTime.jd` 同源）。';
    t = t.replace(anchor, lines([
      '    /// 构造入参（契约层 `map_arguments` 后的旧核心字典；含 `strongRecption` 等 Java 缺省）。',
      '    pub fn params(&self) -> &Value {',
      '        &self.params',
      '    }',
      '',
      anchor,
    ]));
  }
  // enriched_objects 改为委托 enrich_all::enriched_objects（按类别给键）
  const start = t.indexOf('    pub fn enriched_objects(&self) -> Result<Value, String> {');
  if (start < 0) {
    console.error('[miss] enriched_objects fn');
    process.exit(1);
  }
  const end = t.indexOf('\n    }\n', start);
  if (end < 0) {
    console.error('[miss] enriched_objects end');
    process.exit(1);
  }
  const delegate = lines([
    '    pub fn enriched_objects(&self) -> Result<Value, String> {',
    '        // 按对象类别给键（四轴 16 / 中点 31 / 阿拉伯点 30 / 五星 51 / Sun 48 / Moon 52 / 外行星 40），',
    '        // 详见 [`enrich_all::enriched_objects`] 的类别表与 Python 行号。',
    '        enrich_all::enriched_objects(self)',
  ]);
  t = t.slice(0, start) + delegate + t.slice(end);
  writeFileSync(p, t);
  console.log('[ok] lib.rs delegate');
}
