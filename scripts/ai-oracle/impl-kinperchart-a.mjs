/**
 * task A：对象级定位 + 真 reinit（就地重算）。
 * 以精确文本插入/替换 rust/kinperchart/src/lib.rs（可重入）。
 * 说明：全部使用单引号 JS 字符串，避免 Rust 文档注释里的反引号与模板字面量冲突。
 */
import { readFileSync, writeFileSync } from 'node:fs';

const path = new URL('../../rust/kinperchart/src/lib.rs', import.meta.url);
let text = readFileSync(path, 'utf8');

const lines = (arr) => arr.join('\n');

// ── 1) struct 增加 org_angles / other_angles 字段 ──
const structAnchor = lines(['    jd: f64,', '    lat: f64,', '    lon: f64,', '    relocated: bool,', '}']);
const structReplacement = lines([
  '    jd: f64,',
  '    lat: f64,',
  '    lon: f64,',
  '    relocated: bool,',
  '    /// 构造时的四轴深拷贝（Python chart.angles 副本；synastry 的 orgAngles 来源）。',
  '    org_angles: Value,',
  '    /// Python chart.otherAngles（ChartSynastry 赋值；未赋值时 None，不输出该键）。',
  '    other_angles: Option<Value>,',
  '}',
]);
if (!text.includes('org_angles: Value,')) {
  if (!text.includes(structAnchor)) {
    console.error('[miss] struct anchor');
    process.exit(1);
  }
  text = text.replace(structAnchor, structReplacement);
}

// ── 2) new() 里初始化这两个字段 ──
const newAnchor = '        Ok(PerChart { params: params.clone(), chart, jd, lat, lon, relocated: false })';
const newReplacement = lines([
  '        let angles_snapshot = angles_of(&chart);',
  '        Ok(PerChart {',
  '            params: params.clone(),',
  '            chart,',
  '            jd,',
  '            lat,',
  '            lon,',
  '            relocated: false,',
  '            org_angles: angles_snapshot,',
  '            other_angles: None,',
  '        })',
]);
if (!text.includes('org_angles: angles_snapshot')) {
  if (!text.includes(newAnchor)) {
    console.error('[miss] new anchor');
    process.exit(1);
  }
  text = text.replace(newAnchor, newReplacement);
}

// ── 3) 用对象级 API + 真 reinit 替换旧的 reinit 段 ──
const oldStart = text.indexOf('    /// Python `reinit`：在派生/relocate 改变星体黄经后重算尊贵、宫位归属等派生缓存。');
const oldEnd = text.indexOf('    /// 是否已 relocate（Python `params.relocation` 标志的来源）。');
if (oldStart < 0 || oldEnd <= oldStart) {
  console.error('[miss] old reinit block', oldStart, oldEnd);
  process.exit(1);
}
const apiBlock = lines([
  '    /// chart.objects（Python PerChart.chart.objects）。',
  '    pub fn objects(&self) -> &[Value] {',
  '        self.chart["chart"]["objects"].as_array().map(|v| v.as_slice()).unwrap_or(&[])',
  '    }',
  '',
  '    /// 逐对象改黄经（flatlib/object.py:86-93 relocate 语义）：只改 lon/sign/signlon，',
  '    /// 不重排数组（synastry 的 orgAngles 依赖排序前的副本）。',
  '    pub fn relocate_object(&mut self, id: &str, lon: f64) {',
  '        if let Some(list) = self.chart["chart"]["objects"].as_array_mut() {',
  '            if let Some(obj) = list.iter_mut().find(|o| o["id"].as_str() == Some(id)) {',
  '                relocate_in_place(obj, lon);',
  '            }',
  '        }',
  '    }',
  '',
  '    /// 逐轴点改黄经（移动端盘把 Asc/Desc/MC/IC 与星体同存于 chart.objects）。',
  '    pub fn relocate_angle(&mut self, id: &str, lon: f64) {',
  '        if !["Asc", "Desc", "MC", "IC"].contains(&id) {',
  '            return;',
  '        }',
  '        self.relocate_object(id, lon);',
  '    }',
  '',
  '    /// 逐宫头改黄经（chart.houses[i]）：同样只改 lon/sign/signlon。',
  '    pub fn relocate_house(&mut self, id: &str, lon: f64) {',
  '        if let Some(list) = self.chart["chart"]["houses"].as_array_mut() {',
  '            if let Some(house) = list.iter_mut().find(|h| h["id"].as_str() == Some(id)) {',
  '                relocate_in_place(house, lon);',
  '            }',
  '        }',
  '    }',
  '',
  '    /// 宫位大小（Python house.size 的 setter 语义，不改其它字段）。',
  '    pub fn set_house_size(&mut self, id: &str, size: f64) {',
  '        if let Some(list) = self.chart["chart"]["houses"].as_array_mut() {',
  '            if let Some(house) = list.iter_mut().find(|h| h["id"].as_str() == Some(id)) {',
  '                house["size"] = json!(size);',
  '            }',
  '        }',
  '    }',
  '',
  '    /// synastry 的 orgAngles：构造时四轴 [Asc, MC, Desc, IC] 的深拷贝。',
  '    pub fn org_angles(&self) -> Value {',
  '        self.org_angles.clone()',
  '    }',
  '',
  '    /// Python chart.otherAngles = angles（ChartSynastry 用于画双轮盘）。',
  '    /// 仅在显式赋值后存在；partial_chart_obj() 赋值后会带出该键。',
  '    pub fn set_other_angles(&mut self, angles: Value) {',
  '        self.other_angles = Some(angles);',
  '    }',
  '',
  '    /// 读取已赋值的 chart.otherAngles（未赋值 -> None）。',
  '    pub fn other_angles(&self) -> Option<&Value> {',
  '        self.other_angles.as_ref()',
  '    }',
  '',
  '    /// Python PerChart.reinit（:1311 -> setupPlanets）：以当前对象 lon 就地重算派生，',
  '    /// 不按初始 params 重建（因此 relocate 的结果不会被丢弃）。',
  '    ///',
  '    /// 重算内容（对应 Python setupPlanets）：',
  '    /// - 每个 object/角点：sign/signlon（由当前 lon 推出）、house（按当前宫头弧长）、',
  '    ///   antisciaPoint/cantisciaPoint（astro_engine::calc_antiscia 同源）；',
  '    /// - 每个 house：planets（当前盘落该宫的 Planet 类对象，按 objects 顺序）。',
  '    pub fn reinit(&mut self) -> Result<(), String> {',
  '        let houses = self.chart["chart"]["houses"].as_array().cloned().unwrap_or_default();',
  '        let cusps: Vec<f64> = houses.iter().filter_map(|h| h["lon"].as_f64()).collect();',
  '        if let Some(objects) = self.chart["chart"]["objects"].as_array_mut() {',
  '            for obj in objects.iter_mut() {',
  '                let Some(lon) = obj["lon"].as_f64() else { continue };',
  '                relocate_in_place(obj, lon);',
  '                let (anti, canti) = horosa_lib::astro_engine::calc_antiscia(norm360(lon));',
  '                obj["antisciaPoint"] = anti;',
  '                obj["cantisciaPoint"] = canti;',
  '                if !cusps.is_empty() {',
  '                    obj["house"] = json!(house_by_lon(&cusps, lon));',
  '                }',
  '            }',
  '        }',
  '        // 宫位 planets 重排（Python setupPlanets 在 ruleHouses 循环里追加）。',
  '        let planet_houses: Vec<(String, String)> = self.chart["chart"]["objects"]',
  '            .as_array()',
  '            .map(|list| {',
  '                list.iter()',
  '                    .filter(|o| o["type"].as_str() == Some("Planet"))',
  '                    .filter_map(|o| {',
  '                        Some((o["id"].as_str()?.to_string(), o["house"].as_str()?.to_string()))',
  '                    })',
  '                    .collect()',
  '            })',
  '            .unwrap_or_default();',
  '        if let Some(houses) = self.chart["chart"]["houses"].as_array_mut() {',
  '            for house in houses.iter_mut() {',
  '                let Some(id) = house["id"].as_str().map(str::to_string) else { continue };',
  '                let planets: Vec<String> = planet_houses',
  '                    .iter()',
  '                    .filter(|(_, hid)| *hid == id)',
  '                    .map(|(pid, _)| pid.clone())',
  '                    .collect();',
  '                house["planets"] = json!(planets);',
  '            }',
  '        }',
  '        Ok(())',
  '    }',
  '',
]);
text = text.slice(0, oldStart) + apiBlock + text.slice(oldEnd);

// ── 4) partial_chart_obj 带出 otherAngles（仅赋值后） ──
const partialAnchor = lines([
  '        out.insert("isDiurnal".into(), self.chart["isDiurnal"].clone());',
  '        Value::Object(out)',
]);
const partialReplacement = lines([
  '        out.insert("isDiurnal".into(), self.chart["isDiurnal"].clone());',
  '        // Python chart.otherAngles：仅 ChartSynastry 显式赋值后才存在（普通盘不输出该键）。',
  '        if let Some(angles) = &self.other_angles {',
  '            out.insert("otherAngles".into(), angles.clone());',
  '        }',
  '        Value::Object(out)',
]);
if (text.includes(partialAnchor) && !text.includes('out.insert("otherAngles"')) {
  text = text.replace(partialAnchor, partialReplacement);
}

// ── 5) 文件末尾补自由函数 ──
const helpers = lines([
  '',
  '/// 角度归一（Python angle.norm）。',
  'fn norm360(v: f64) -> f64 {',
  '    v.rem_euclid(360.0)',
  '}',
  '',
  '/// flatlib/object.py:89-93 relocate：原地改 lon 并重算 signlon/sign（不动数组顺序）。',
  'fn relocate_in_place(item: &mut Value, lon: f64) {',
  '    let n = norm360(lon);',
  '    item["lon"] = json!(n);',
  '    item["signlon"] = json!(n % 30.0);',
  '    let idx = ((n / 30.0).floor() as usize).min(11);',
  '    item["sign"] = json!(dignities::SIGN_LIST[idx]);',
  '}',
  '',
  '/// 按宫头弧长判落宫（Chart.houses.getHouseByLon 等价实现；整宫制/不等宫均适用）。',
  'fn house_by_lon(cusps: &[f64], lon: f64) -> String {',
  '    let n = cusps.len();',
  '    let l = norm360(lon);',
  '    for i in 0..n {',
  '        let a = norm360(cusps[i]);',
  '        let b = norm360(cusps[(i + 1) % n]);',
  '        if norm360(l - a) < norm360(b - a) {',
  '            return format!("House{}", i + 1);',
  '        }',
  '    }',
  '    "House12".to_string()',
  '}',
  '',
  '/// 构造时的四轴快照（Python LIST_ANGLES = [Asc, MC, Desc, IC] 顺序，深拷贝）。',
  'fn angles_of(chart: &Value) -> Value {',
  '    const LIST_ANGLES: [&str; 4] = ["Asc", "MC", "Desc", "IC"];',
  '    let objects = chart["chart"]["objects"].as_array();',
  '    let list: Vec<Value> = LIST_ANGLES',
  '        .iter()',
  '        .filter_map(|id| {',
  '            objects.and_then(|objs| objs.iter().find(|o| o["id"].as_str() == Some(id)).cloned())',
  '        })',
  '        .collect();',
  '    Value::Array(list)',
  '}',
  '',
]);
if (!text.includes('fn relocate_in_place')) {
  text = text.trimEnd() + '\n' + helpers;
}

writeFileSync(path, text);
console.log('[ok] A 已写入 lib.rs');
