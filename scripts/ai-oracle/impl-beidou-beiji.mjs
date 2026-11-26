/** beidou / beiji 两键实现（同 builder：Swiss 位 + flatlib RA + fixstar_mag）+ chart_obj 接入 + 测试。 */
import { readFileSync, writeFileSync } from 'node:fs';

const src = new URL('../../rust/kinperchart/src/', import.meta.url);
const tests = new URL('../../rust/kinperchart/tests/', import.meta.url);

// ── fixed_stars.rs：追加 beidou_beiji ──
{
  const p = new URL('fixed_stars.rs', src);
  let t = readFileSync(p, 'utf8');
  if (!t.includes('pub fn beidou_beiji')) {
    const anchor = '#[cfg(test)]\nmod tests {';
    const block = [
      '/// `getBeiDou@3416` / `getBeiJi@3425`：北斗七星与极星七项。',
      '///',
      '/// 字段集（金标实测 13 键）：`id,type,lon,lat,ra,decl,sign,signlon,azimuth,altitudeTrue,',
      '/// altitudeAppa,mag,name`。其中：',
      '/// - `name` = `STAR_NAMES` 中文名（`const.py:357-371`）；',
      '/// - `mag` = `[fixstar_mag 星等, fixstar_mag 解析名]`（如 `[1.79,"Dubhe,alUMa"]`）；',
      '/// - `ra` 走 flatlib 复刻（与 `fixedStars/fixedStarSu28` 同源），`decl` 等走 Swiss（UT）——',
      '///   函数内不对称，禁止统一（依据见 `flatlib_ra` 注释）。',
      '/// - 旧核心行为：`getBeiJi` 逐项 try/except 取 `stars.content[id]`，**`Polaris` 取不到即跳过**',
      '///   （金标 `beiji[0].id == "Edasich"` 即此因），故这里同样对取星失败者 continue，不补值。',
      'pub fn beidou_beiji(base: &PerChart) -> Result<(Value, Value), String> {',
      '    let chart = base.chart();',
      '    let q = base.params();',
      '    let jd = chart["chart"]["date"]["jd"].as_f64().ok_or("beidou: 缺儒略日")?;',
      '    let lat = chart["chart"]["geo"]["lat"].as_f64().unwrap_or(0.0);',
      '    let lon = chart["chart"]["geo"]["lon"].as_f64().unwrap_or(0.0);',
      '    let flags = horosa_lib::ephemeris::SWIEPH | horosa_lib::ephemeris::SPEED;',
      '    let south = truthy(q.get("southchart")) && lat < 0.0;',
      '    let session = horosa_lib::ephemeris::EphemerisSession::new(None)',
      '        .map_err(|e| format!("beidou: 星历会话 {e}"))?;',
      '    let one = |id: &str| -> Option<Value> {',
      '        let mut pos = session.fixed_star(jd, id, flags).ok()?;',
      '        pos[0] = norm(pos[0] + if south { 180.0 } else { 0.0 });',
      '        let eq = session',
      '            .fixed_star(jd, id, flags | horosa_lib::ephemeris::EQUATORIAL)',
      '            .ok()?;',
      '        let hor = session.horizontal(jd, lon, lat, 150.0, pos[0], pos[1]);',
      '        let (sign, signlon) = horosa_lib::astro_engine::get_sign_name(pos[0]);',
      '        let (mag, resolved) = session.fixstar_mag(id).unwrap_or((0.0, id.to_string()));',
      '        let name = crate::stars::BEIDOU_BEIJI_NAME',
      '            .iter()',
      '            .find(|(k, _)| *k == id)',
      '            .map(|(_, v)| *v)',
      '            .unwrap_or(id);',
      '        Some(json!({',
      '            "id": id,',
      '            "type": "Fixed Star",',
      '            "lon": pos[0],',
      '            "lat": pos[1],',
      '            "ra": flatlib_ra(pos[0], pos[1]),',
      '            "decl": eq[1],',
      '            "sign": sign,',
      '            "signlon": signlon,',
      '            "azimuth": hor[0],',
      '            "altitudeTrue": hor[1],',
      '            "altitudeAppa": hor[2],',
      '            "mag": [mag, resolved],',
      '            "name": name,',
      '        }))',
      '    };',
      '    let beidou: Vec<Value> = crate::stars::BEIDOU_7.iter().filter_map(|id| one(id)).collect();',
      '    let beiji: Vec<Value> = crate::stars::BEIJI_7.iter().filter_map(|id| one(id)).collect();',
      '    Ok((json!(beidou), json!(beiji)))',
      '}',
      '',
      anchor,
    ].join('\n');
    if (!t.includes(anchor)) {
      console.error('[miss] fixed_stars test anchor');
      process.exit(1);
    }
    t = t.replace(anchor, block);
    writeFileSync(p, t);
    console.log('[ok] beidou_beiji added');
  }
}

// ── stars.rs：追加中文名表 ──
{
  const p = new URL('stars.rs', src);
  let t = readFileSync(p, 'utf8');
  if (!t.includes('BEIDOU_BEIJI_NAME')) {
    const anchor = '/// 便于后续实现的 `FixedStar` 视图';
    const block = [
      '/// 北斗/极星中文名（`const.py:357-371`，与 `STAR_NAMES` 同源）。',
      'pub const BEIDOU_BEIJI_NAME: [(&str, &str); 14] = [',
      '    ("Dubhe", "天枢，大熊座α"),',
      '    ("Merak", "天璇，大熊座β"),',
      '    ("Phecda", "天玑，大熊座γ"),',
      '    ("Megrez", "天权，大熊座δ"),',
      '    ("Alioth", "玉衡，大熊座ε"),',
      '    ("Mizar", "开阳，大熊座ζ"),',
      '    ("Alkaid", "摇光，大熊座η"),',
      '    ("Polaris", "勾陈一"),',
      '    (",zeUMi", "勾陈四"),',
      '    ("Edasich", "左枢"),',
      '    ("Thuban", "右枢"),',
      '    ("Ketu", "天龙座κ"),',
      '    ("Alrai", "少卫增八"),',
      '    ("Kochab", "帝星，北极二"),',
      '];',
      '',
      anchor,
    ].join('\n');
    if (!t.includes(anchor)) {
      console.error('[miss] stars anchor');
      process.exit(1);
    }
    t = t.replace(anchor, block);
    writeFileSync(p, t);
    console.log('[ok] names table added');
  }
}

// ── chart_obj.rs：接入两键 ──
{
  const p = new URL('chart_obj.rs', src);
  let t = readFileSync(p, 'utf8');
  if (!t.includes('beidou_beiji')) {
    const anchor = '    out.insert("signsRA".into(), signs_ra());';
    const block = [
      '    let (beidou, beiji) = crate::fixed_stars::beidou_beiji(base)?;',
      '    out.insert("beidou".into(), beidou);',
      '    out.insert("beiji".into(), beiji);',
      anchor,
    ].join('\n');
    if (!t.includes(anchor)) {
      console.error('[miss] chart_obj anchor');
      process.exit(1);
    }
    t = t.replace(anchor, block);
    t = t.replace('        "beidou（getBeiDou@3416）",\n', '');
    t = t.replace('        "beiji（getBeiJi@3425）",\n', '');
    t = t.replace('"stars", "fixedStars", "fixedStarSu28",', '"stars", "fixedStars", "fixedStarSu28", "beidou", "beiji",');
    writeFileSync(p, t);
    console.log('[ok] chart_obj wired beidou/beiji');
  }
}

// ── 测试 ──
{
  const p = new URL('chart_obj_keys.rs', tests);
  let t = readFileSync(p, 'utf8');
  if (!t.includes('fn beidou_beiji_match_golden')) {
    const block = [
      '',
      '#[test]',
      'fn beidou_beiji_match_golden() {',
      '    let mut n = 0;',
      '    for case in golden_cases().iter().filter(|c| c["status"] == 200) {',
      '        let id = case["id"].as_str().unwrap_or("?");',
      '        let pc = PerChart::new(&args_of(case)).expect("new");',
      '        let (beidou, beiji) = kinperchart::fixed_stars::beidou_beiji(&pc).expect("build");',
      '        let g = &case["response"]["result"]["chart"];',
      '        assert!(same(&beidou, &g["beidou"]), "{id}: beidou\\n  实际={}\\n  金标={}", beidou, g["beidou"]);',
      '        assert!(same(&beiji, &g["beiji"]), "{id}: beiji\\n  实际={}\\n  金标={}", beiji, g["beiji"]);',
      '        n += 1;',
      '    }',
      '    println!("astrology: beidou+beiji {n}/19 逐字段一致");',
      '}',
      '',
    ].join('\n');
    t = t.trimEnd() + '\n' + block;
    writeFileSync(p, t);
    console.log('[ok] tests added');
  }
}
