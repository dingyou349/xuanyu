//! India service coordinator; layers retain their original display/D1 bases.
use xuanyu_ephe::{chart_parameters, runtime_clock};
use crate::{india_basics, india_dasha, india_kernel,
    india_strengths, india_varga, india_virtual_points, india_kp_muhurta, india_natal,
    india_graha_dasha};
use serde_json::{json, Map, Value};
use std::collections::{BTreeMap, VecDeque};
use std::sync::{Mutex, OnceLock};

struct BoundedLru<V> {
    cap: usize,
    entries: VecDeque<(String, V)>,
}

impl<V: Clone> BoundedLru<V> {
    fn new(cap: usize) -> Self {
        Self { cap, entries: VecDeque::with_capacity(cap) }
    }

    fn get(&mut self, key: &str) -> Option<V> {
        let pos = self.entries.iter().position(|(k, _)| k == key)?;
        let (k, v) = self.entries.remove(pos)?;
        let out = v.clone();
        self.entries.push_back((k, v));
        Some(out)
    }

    fn insert(&mut self, key: String, value: V) {
        if let Some(pos) = self.entries.iter().position(|(k, _)| k == &key) {
            self.entries.remove(pos);
        }
        if self.entries.len() >= self.cap {
            self.entries.pop_front();
        }
        self.entries.push_back((key, value));
    }
}

fn canonical_json_value(value: &Value) -> Value {
    match value {
        Value::Object(map) => {
            let mut sorted = BTreeMap::new();
            for (k, v) in map {
                sorted.insert(k.clone(), canonical_json_value(v));
            }
            let mut out = Map::with_capacity(sorted.len());
            for (k, v) in sorted {
                out.insert(k, v);
            }
            Value::Object(out)
        }
        Value::Array(arr) => Value::Array(arr.iter().map(canonical_json_value).collect()),
        other => other.clone(),
    }
}

fn filtered_canonical_key(data: &Value, exclude: &[&str]) -> String {
    let mut sorted = BTreeMap::new();
    if let Some(map) = data.as_object() {
        for (k, v) in map {
            if !exclude.contains(&k.as_str()) {
                sorted.insert(k.clone(), canonical_json_value(v));
            }
        }
    }
    let mut out = Map::with_capacity(sorted.len());
    for (k, v) in sorted {
        out.insert(k, v);
    }
    serde_json::to_string(&Value::Object(out)).unwrap_or_default()
}

fn d1_kernel_cached(data: &Value) -> Result<Value, String> {
    const EXCLUDE: &[&str] = &[
        "chartnum", "vargaSet", "vargaVariant", "tripataki",
        "transitDate", "tajakaYear", "prashnaDate", "prashnaTime",
        "varshaLat", "varshaLon", "dashaVariants", "dashaSystem",
        "dashaStart", "dashaYearLength", "dashaStartMode",
    ];
    static CACHE: OnceLock<Mutex<BoundedLru<Value>>> = OnceLock::new();
    let key = filtered_canonical_key(data, EXCLUDE);
    let cache = CACHE.get_or_init(|| Mutex::new(BoundedLru::new(16)));
    if let Ok(mut guard) = cache.lock() {
        if let Some(hit) = guard.get(&key) {
            return Ok(hit);
        }
    }
    let computed = india_kernel::compute_india_kernel(data)?;
    if let Ok(mut guard) = cache.lock() {
        guard.insert(key, computed.clone());
    }
    Ok(computed)
}

fn transit_context_cached(data: &Value, now_local: &str) -> Option<crate::india_transit::TransitContext> {
    const EXCLUDE: &[&str] = &[
        "chartnum", "vargaSet", "vargaVariant", "tripataki",
        "tajakaYear", "prashnaDate", "prashnaTime",
        "varshaLat", "varshaLon", "date", "time",
    ];
    static CACHE: OnceLock<Mutex<BoundedLru<Option<crate::india_transit::TransitContext>>>> = OnceLock::new();
    let day = now_local.get(..10).unwrap_or(now_local);
    let key = format!("{}|{}", filtered_canonical_key(data, EXCLUDE), day);
    let cache = CACHE.get_or_init(|| Mutex::new(BoundedLru::new(16)));
    if let Ok(mut guard) = cache.lock() {
        if let Some(hit) = guard.get(&key) {
            return hit;
        }
    }
    let computed = crate::india_transit::compute_transit_context(data, now_local);
    if let Ok(mut guard) = cache.lock() {
        guard.insert(key, computed.clone());
    }
    computed
}

#[derive(Clone)]
enum CachedTajaka {
    None,
    Ok(Value),
    Err(String),
}

fn tajaka_cached(data: &Value, d1: &Value, jyotish: &Value, now_local: &str) -> CachedTajaka {
    const EXCLUDE: &[&str] = &[
        "chartnum", "vargaSet", "vargaVariant", "tripataki",
        "transitDate", "prashnaDate", "prashnaTime",
    ];
    static CACHE: OnceLock<Mutex<BoundedLru<CachedTajaka>>> = OnceLock::new();
    let now_year = now_local.split('-').next().unwrap_or("");
    let mudda = crate::india_annual::natal_mudda_inputs(jyotish);
    let key = format!(
        "{}|{}|{}",
        filtered_canonical_key(data, EXCLUDE),
        now_year,
        serde_json::to_string(&mudda).unwrap_or_default()
    );
    let cache = CACHE.get_or_init(|| Mutex::new(BoundedLru::new(16)));
    if let Ok(mut guard) = cache.lock() {
        if let Some(hit) = guard.get(&key) {
            return hit;
        }
    }
    let computed = match crate::india_annual::compute_india_annual_basis(data, d1, jyotish, now_local) {
        None => CachedTajaka::None,
        Some(basis) => match crate::india_tajaka_pure::compute_india_tajaka_pure("build_tajaka", &basis["inputs"]) {
            Ok(mut tajaka) => {
                if let Some(meta) = basis["meta"].as_object() {
                    for (k, v) in meta {
                        tajaka[k] = v.clone();
                    }
                }
                CachedTajaka::Ok(tajaka)
            }
            Err(err) => CachedTajaka::Err(format!("Native Tajaka assembly failed: {err}")),
        },
    };
    if let Ok(mut guard) = cache.lock() {
        guard.insert(key, computed.clone());
    }
    computed
}

const SOURCE_BLOCKS: [&str; 36] = [
    "panchanga", "nakshatras", "yogas", "dasha", "rasiDasha", "grahaDrishti",
    "nodeRasiDrishti", "ashtakavarga", "shadbalaBphs", "strengths",
    "jaimini", "arudha", "kp", "prasna", "muhurta", "transit", "upagraha",
    "supplementaryLagnas", "remedies", "functionalNature", "bhavaBala",
    "extendedDashas", "grahaYuddha", "kartari", "sudarshana", "grahaMaitri",
    "outerPlanets", "compatibility", "nadi", "shashtiamsa", "vargaVariants",
    "ayurdaya", "ayurdayaFinal", "sensitivePoints", "yogaTable", "extraTables",
];

pub fn compute_india_chart(params: &Value) -> Result<Value, String> {
    compute_india_chart_from_utc(params, runtime_clock::utc_now()?.naive_utc())
}

pub fn compute_india_chart_from_utc(params: &Value, now_utc: chrono::NaiveDateTime) -> Result<Value, String> {
    let data = chart_parameters::flatten_options(params)?;
    let (hours, _) = chart_parameters::zone(data.get("zone"))?;
    let minutes = (hours * 60.0).round_ties_even() as i64;
    let now = now_utc + chrono::Duration::minutes(minutes);
    compute_india_chart_at(params, &now.format("%Y-%m-%d %H:%M:%S%.6f").to_string())
}

/// 与 [`compute_india_chart`] 完全相同，只是把「当前时刻」显式传入。
///
/// 旧 BFF 的 `/india/chart` 结果里 `jyotish.gochara.*.transitDate` 等字段随运行日变化；
/// 回放金标（`rust/server-rs/tests/bff_goldens.rs` 以 `generatedAt` 的 +08:00 日期为 today）
/// 与契约层 `calculate_legacy_at(v, today)` 需要可注入口径。本函数只做可见性/入口透传，
/// 计算逻辑仍在 [`compute_india_chart_at`]，未改一行。
pub fn compute_india_chart_with_now(params: &Value, now_local: &str) -> Result<Value, String> {
    compute_india_chart_at(params, now_local)
}

fn normalized_request(params: &Value) -> Result<Value, String> {
    let mut data = chart_parameters::flatten_options(params)?;
    let object = data.as_object_mut().ok_or("India parameters must be an object")?;
    for (field, alias) in [("lat", "latitude"), ("lon", "longitude")] {
        if !object.contains_key(field) {
            if let Some(value) = object.get(alias).cloned() { object.insert(field.into(), value); }
        }
    }
    object.insert("tradition".into(), json!(false));
    object.insert("predictive".into(), json!(false));
    object.insert("zodiacal".into(), json!(1));
    let house = object.get("indiaHsys").or_else(|| object.get("hsys")).cloned().unwrap_or(json!(0));
    let ayanamsa = object.get("indiaAyanamsa").or_else(|| object.get("ayanamsa"))
        .or_else(|| object.get("siderealMode")).cloned().unwrap_or(json!("lahiri"));
    object.insert("hsys".into(), house);
    object.insert("siderealMode".into(), ayanamsa);
    Ok(data)
}

fn source_integer(value: &Value) -> bool {
    match value {
        Value::Bool(_) => true,
        Value::Number(n) => n.as_f64().map(f64::is_finite).unwrap_or(false),
        Value::String(s) => india_varga::normalize_python_numeric_string(s).map(|s| {
            let digits = s.strip_prefix(['-', '+']).unwrap_or(&s);
            !digits.is_empty() && digits.len() <= 4300 && digits.bytes().all(|c| c.is_ascii_digit())
        }).unwrap_or(false),
        _ => false,
    }
}

/// Match IndiaAstroSrv's opt-in, de-duplicated, capped service batch.
pub fn parse_varga_set(raw: &Value) -> Vec<i64> {
    let parts = match raw {
        Value::String(text) => text.replace('，', ",").split(',').map(|part| json!(part)).collect(),
        Value::Array(parts) => parts.clone(),
        _ => return Vec::new(),
    };
    let mut selected = Vec::new();
    for part in parts {
        if !source_integer(&part) { continue; }
        let chartnum = india_varga::normalize_chartnum(&part);
        if !selected.contains(&chartnum) { selected.push(chartnum); }
        if selected.len() == 16 { break; }
    }
    selected
}

fn chart_object<'a>(response: &'a Value, id: &str) -> Option<&'a Value> {
    response["chart"]["objects"].as_array()?.iter().find(|object| object["id"] == id)
}

fn prasna_table() -> Value {
    static TABLE: OnceLock<Value> = OnceLock::new();
    TABLE
        .get_or_init(|| {
            let raw = india_kp_muhurta::kp_249_table();
            let rows: Vec<Value> = raw.as_array().expect("Computed original KP table").iter().map(|seg| {
                let sign = seg["signNo"].as_i64().expect("Computed KP sign");
                json!({"index":seg["index"],"sign":crate::india_primitives::sign_at(sign-1),
                    "startLon":crate::india_primitives::round_decimal(seg["startLon"].as_f64().unwrap(),3),
                    "endLon":crate::india_primitives::round_decimal(seg["endLon"].as_f64().unwrap(),3),
                    "nakName":seg["nakName"],"starLord":seg["starLord"],"subLord":seg["subLord"],
                    "signLord":india_kp_muhurta::sign_lord(sign)})
            }).collect();
            json!({"available":true,"count":rows.len(),"table":rows,
                "note":"问数 1-249 → 问时上升落该 KP 子段;子主链=座主→星主(宿主)→子主(Sub 主)。完整问时盘需另定问时刻重排九曜+显著星,本最小版只给上升定位。"})
        })
        .clone()
}

fn natal_transit_basis(d1:&Value)->Value {
    let moon=chart_object(d1,"Moon");
    let saturn=chart_object(d1,"Saturn");
    let house=moon.and_then(|m|m["house"].as_str()).and_then(|h|h.strip_prefix("House"))
        .and_then(|h|h.parse::<i64>().ok());
    json!({"sadeSatiNatalBasis":{"moonSign":moon.map(|m|m["sign"].clone()),
        "saturnSign":saturn.map(|m|m["sign"].clone()),"moonHouse":house,
        "note":"natal_basis_only_current_transit_requires_transit_chart"}})
}

fn compute_block_group_strengths(
    display: &Value,
    d1: &Value,
    data: &Value,
) -> Vec<(&'static str, Result<Value, String>)> {
    let strengths = india_strengths::compute_india_strengths(display, data, d1);
    ["shadbalaBphs", "strengths", "bhavaBala"]
        .into_iter()
        .map(|name| {
            let computed = if let Ok(blocks) = &strengths {
                Ok(blocks[name].clone())
            } else {
                india_strengths::compute_india_strength_method(name, display, data, d1)
            };
            (name, computed)
        })
        .collect()
}

fn compute_block_group_dashas(
    display: &Value,
    d1: &Value,
    data: &Value,
    dasha_params: &Value,
    seed_lon: Option<f64>,
    now_local: &str,
) -> Result<Vec<(&'static str, Result<Value, String>)>, String> {
    let dashas = india_dasha::compute_nakshatra_dashas(
        d1["params"]["birth"].as_str(),
        seed_lon,
        dasha_params,
        now_local,
    )?;
    let mut all_dashas = Map::new();
    for name in [
        "vimshottari", "yogini", "ashtottari", "naisargika", "tribhagi",
        "mula", "sudarshanaChakra", "taraDasha", "akkg",
    ] {
        let value = match name {
            "naisargika" | "mula" | "sudarshanaChakra" | "taraDasha" | "akkg" => {
                india_graha_dasha::compute_india_graha_dasha_method(
                    name, display, data, Some(d1), now_local,
                )
                .unwrap_or(Value::Null)
            }
            _ => dashas.get(name).cloned().unwrap_or(Value::Null),
        };
        all_dashas.insert(name.into(), value);
    }
    let rasi = crate::india_rasi_dasha::compute_india_rasi_dashas(display, data, Some(d1));
    let extended =
        crate::india_extended_dasha::compute_india_extended_dashas(display, data, Some(d1), seed_lon);
    Ok(vec![
        ("dasha", Ok(Value::Object(all_dashas))),
        ("rasiDasha", rasi),
        ("extendedDashas", extended),
    ])
}

fn compute_block_group_basics(
    display: &Value,
    d1: &Value,
    data: &Value,
    gulika: Option<f64>,
) -> Vec<(&'static str, Result<Value, String>)> {
    let mut out = Vec::with_capacity(13);
    for name in [
        "panchanga", "nakshatras", "grahaDrishti", "nodeRasiDrishti",
        "ashtakavarga", "jaimini", "arudha", "grahaYuddha", "grahaMaitri",
    ] {
        out.push((name, india_basics::compute_india_basic_method(name, display, data, Some(d1))));
    }
    for name in ["kp", "muhurta"] {
        out.push((name, india_kp_muhurta::compute_india_kp_muhurta_method(name, display, data, Some(d1))));
    }
    out.push(("vargaVariants", Ok(india_varga::varga_variants(&d1["chart"]["objects"], &data["vargaVariant"]))));
    out.push(("extraTables", crate::india_extra_tables_v314::compute_extra_tables(d1, gulika)));
    out
}

fn compute_block_group_natal(
    display: &Value,
    d1: &Value,
    data: &Value,
) -> Vec<(&'static str, Result<Value, String>)> {
    let mut out = Vec::with_capacity(13);
    for name in [
        "remedies", "functionalNature", "kartari", "sudarshana", "outerPlanets",
        "compatibility", "shashtiamsa", "sensitivePoints", "nadi",
    ] {
        out.push((name, india_natal::compute_india_natal_method(name, display, data, Some(d1))));
    }
    out.push(("yogas", crate::india_yogas::compute_india_yogas(display)));
    out.push(("yogaTable", crate::india_yoga_rule_table_v314::compute_yoga_table(display, d1)));
    for name in ["ayurdaya", "ayurdayaFinal"] {
        out.push((name, crate::india_ayurdaya::compute_india_ayurdaya_method(name, display, data, Some(d1))));
    }
    out
}

fn compute_jyotish(display: &Value, d1: &Value, data: &Value, chartnum: i64,
                   now_local: &str) -> Result<Value, String> {
    let virtuals = india_virtual_points::compute_india_virtual_points(display, data, Some(d1))?;
    let seed = india_virtual_points::resolve_dasha_seed(d1, data, &virtuals)?;
    let mut dasha_params = data.clone();
    // Eligibility is derived from the actual natal D1, including on vargas.
    dasha_params["_dashaContext"] = json!({
        "lagnaSign":chart_object(d1, "Asc").and_then(|p| india_virtual_points::sign_index(p["sign"].as_str())),
        "rahuSign":chart_object(d1, "North Node").and_then(|p| india_virtual_points::sign_index(p["sign"].as_str()))
    });
    let gulika = virtuals["upagraha"]["timeBased"]
        .as_array()
        .and_then(|rows| rows.iter().find(|row| row["key"] == "Gulika"))
        .and_then(|row| row["lon"].as_f64());

    #[cfg(not(target_arch = "wasm32"))]
    let (g_strengths, g_dashas, g_basics, g_natal) = std::thread::scope(|s| {
        let h_strengths = s.spawn(|| compute_block_group_strengths(display, d1, data));
        let h_dashas = s.spawn(|| compute_block_group_dashas(display, d1, data, &dasha_params, seed.longitude, now_local));
        let h_basics = s.spawn(|| compute_block_group_basics(display, d1, data, gulika));
        let natal = compute_block_group_natal(display, d1, data);
        (
            h_strengths.join().expect("strengths thread panicked"),
            h_dashas.join().expect("dashas thread panicked"),
            h_basics.join().expect("basics thread panicked"),
            natal,
        )
    });
    #[cfg(target_arch = "wasm32")]
    let (g_strengths, g_dashas, g_basics, g_natal) = (
        compute_block_group_strengths(display, d1, data),
        compute_block_group_dashas(display, d1, data, &dasha_params, seed.longitude, now_local),
        compute_block_group_basics(display, d1, data, gulika),
        compute_block_group_natal(display, d1, data),
    );

    let g_dashas = g_dashas?;
    let mut computed_map: std::collections::HashMap<&'static str, Result<Value, String>> =
        std::collections::HashMap::with_capacity(SOURCE_BLOCKS.len());
    for (k, v) in g_strengths.into_iter().chain(g_dashas).chain(g_basics).chain(g_natal) {
        computed_map.insert(k, v);
    }

    let mut result = Map::new();
    result.insert("engine".into(), json!({"name":"Horosa JyotishEngine", "version":"0.1.0",
        "ephemeris":"Horosa Swiss Ephemeris / IndiaChartKernel", "source":"chart_json_only", "chartnum":chartnum}));
    let mut errors = Vec::new();
    for name in SOURCE_BLOCKS {
        let computed = match name {
            "upagraha" | "supplementaryLagnas" => Ok(virtuals[name].clone()),
            "prasna" => Ok(prasna_table()),
            "transit" => Ok(natal_transit_basis(d1)),
            _ => computed_map
                .remove(name)
                .unwrap_or_else(|| Err(format!("India native block pending source migration: {name}"))),
        };
        match computed {
            Ok(value) => { result.insert(name.into(), value); }
            Err(_) => { result.insert(name.into(), Value::Null); errors.push(name); }
        }
    }
    if !errors.is_empty() { result.insert("partialErrors".into(), json!(errors)); }
    Ok(Value::Object(result))
}

fn append_transit_analysis(data:&Value,d1:&Value,jyotish:&mut Value,now_local:&str) {
    let context = transit_context_cached(data, now_local);
    // webindiasrv._transit_context records the failed service block once.
    if context.is_none() {
        if let Some(block) = jyotish.as_object_mut() {
            let errors = block.entry("partialErrors").or_insert_with(|| json!([]));
            if let Some(errors) = errors.as_array_mut() {
                if !errors.iter().any(|error| error == "transitContext") {
                    errors.push(json!("transitContext"));
                }
            }
        }
    }
    let extras=crate::india_transit::compute_india_transit_service_with_context(data,d1,jyotish,context.as_ref());
    if let Some(mut gochara)=extras["gochara"].as_object().filter(|m|!m.is_empty()).cloned() {
        if let Some(link) = dasha_link_at(jyotish, &Value::Object(gochara.clone()), context.as_ref().map(|ctx| &ctx.date), now_local) {
            gochara.insert("dashaLink".into(),link);
        }
        jyotish["gochara"]=Value::Object(gochara);
    }
    if let Some(context)=&context {
        if let Some(kc)=jyotish.get_mut("rasiDasha").and_then(|r|r.get_mut("kalachakra"))
            .filter(|kc|kc["available"]==true) {
            if let Some(signs)=context.signs.as_object().filter(|m|!m.is_empty()) {
                let (deha,jeeva)=(kc["deha"].clone(),kc["jeeva"].clone());
                let mut hits=Vec::new();
                for (pid,sign) in signs {
                    if ["Mars","Sun","Saturn","North Node"].contains(&pid.as_str())&&*sign==deha {
                        hits.push(json!({"planet":pid,"on":"deha","nature":"malefic"}));
                    } else if ["Jupiter","Venus"].contains(&pid.as_str())&&*sign==jeeva {
                        hits.push(json!({"planet":pid,"on":"jeeva","nature":"benefic"}));
                    }
                }
                kc["dehachanchala"]=json!({"deha":deha,"jeeva":jeeva,"transitDate":context.date,"hits":hits,
                    "note":"恶星过 Deha=事故/健康险;吉星过 Jiva=振奋(吉星取木/金简化口径)"});
            }
        }
    }
    if let Some(sbc)=extras["sarvatobhadra"].as_object().filter(|m|!m.is_empty()) {
        jyotish["sarvatobhadra"]=Value::Object(sbc.clone());
    }
}

fn dasha_link_at(jyotish: &Value, gochara: &Value, transit_date: Option<&Value>, now_local: &str) -> Option<Value> {
    let date = transit_date.and_then(Value::as_str).unwrap_or("");
    let when = if let Ok((year, month, day)) = xuanyu_ephe::civil_calendar::parse_date(date, 1) {
        if year < 1 { return None; }
        india_dasha::source_birth(Some(&format!("{year:04}-{month:02}-{day:02} 12:00:00")))?
    } else { chrono::NaiveDateTime::parse_from_str(now_local, "%Y-%m-%d %H:%M:%S%.f").ok()? };
    let within = |item: &&Value| -> bool {
        item["startIso"].as_str().and_then(india_dasha::parse_local_iso)
            .zip(item["endIso"].as_str().and_then(india_dasha::parse_local_iso))
            .is_some_and(|(start, end)| start <= when && when < end)
    };
    let vim = &jyotish["dasha"]["vimshottari"];
    let active = vim["mahadashas"].as_array()?.iter().find(within)?;
    let row_for = |id: &Value| gochara["fromMoon"].as_array()
        .and_then(|rows| rows.iter().find(|row| row["planet"] == *id)).cloned().unwrap_or(Value::Null);
    let mut link = json!({"system":"vimshottari", "systemLabel":"Vimshottari", "mahaLord":active["lord"],
        "transitFromMoon":row_for(&active["lord"]["id"]), "atDate":when.format("%Y-%m-%d").to_string(),
        "note":"过运日所在 Vimshottari 大/中运主的过运状态合参(激活性判读;与大运标签所选体系无关)"});
    let computed;
    let antars = if let Some(rows) = active["antardashas"].as_array().filter(|rows| !rows.is_empty()) { rows } else {
        computed = india_dasha::vimshottari_antars(active, vim["yearLengthDays"].as_f64().unwrap_or(365.25))?;
        computed.as_array()?
    };
    if let Some(sub) = antars.iter().find(within) {
        link["antarLord"] = sub["lord"].clone();
        link["antarTransitFromMoon"] = row_for(&sub["lord"]["id"]);
    }
    Some(link)
}

#[cfg(test)]
mod v312_tests {
    use super::*;
    #[test]
    fn invalid_raw_timezone_is_rejected_before_clock_arithmetic() {
        assert!(compute_india_chart(&json!({"zone": 1e300})).is_err());
        assert!(compute_india_chart(&json!({"zone": "-999:00"})).is_err());
    }
    fn assert_json(actual: &Value, expected: &Value) {
        if actual.is_number() && expected.is_number() { assert_eq!(actual.as_f64(), expected.as_f64()); }
        else if let (Some(a), Some(b)) = (actual.as_object(), expected.as_object()) {
            assert_eq!(a.len(), b.len());
            for (key, value) in b { assert_json(&actual[key], value); }
        } else if let (Some(a), Some(b)) = (actual.as_array(), expected.as_array()) {
            assert_eq!(a.len(), b.len());
            for (a, b) in a.iter().zip(b) { assert_json(a, b); }
        } else { assert_eq!(actual, expected); }
    }

    #[test]
    fn transit_link_uses_the_requested_date_and_exact_vimshottari_periods() {
        let fixture: Value = serde_json::from_str(include_str!("../test-data/india-v312-dasha-link.json")).unwrap();
        let expected = &fixture["gochara"]["dashaLink"];
        let date = json!(expected["atDate"].as_str().unwrap().replace('-', "/"));
        let actual = dasha_link_at(&fixture["jyotish"], &fixture["gochara"], Some(&date), "2035-01-01 00:00:00").unwrap();
        assert_json(&actual, expected);
        let mut top_only = fixture["jyotish"].clone();
        for row in top_only["dasha"]["vimshottari"]["mahadashas"].as_array_mut().unwrap() {
            row.as_object_mut().unwrap().remove("antardashas");
        }
        assert_json(&dasha_link_at(&top_only, &fixture["gochara"], Some(&date), "2035-01-01 00:00:00").unwrap(), &actual);
        assert!(dasha_link_at(&top_only, &fixture["gochara"], Some(&json!("-0001/01/01")), "2035-01-01 00:00:00").is_none());
    }
}

pub fn compute_india_chart_at(params: &Value, now_local: &str) -> Result<Value, String> {
    let data = normalized_request(params)?;
    let chartnum = india_varga::normalize_chartnum(&data["chartnum"]);
    let variants = india_varga::normalize_varga_variants(&data["vargaVariant"]);
    let d1 = d1_kernel_cached(&data)?;
    let mut display = d1.clone();
    if chartnum != 1 {
        india_kernel::apply_india_varga(&mut display, chartnum, variants.get(&chartnum).map(String::as_str))?;
    }
    let mut jyotish = compute_jyotish(&display, &d1, &data, chartnum, now_local)?;
    if chartnum == 1 { india_kernel::apply_india_varga(&mut display, 1, None)?; }
    let selected = parse_varga_set(&data["vargaSet"]);
    if !selected.is_empty() {
        let base = if chartnum == 1 { &display } else { &d1 };
        let others: Vec<i64> = selected.iter().copied().filter(|&n| n != chartnum).collect();
        #[cfg(not(target_arch = "wasm32"))]
        let computed_others: Result<std::collections::HashMap<i64, Value>, String> = if others.len() > 1 {
            std::thread::scope(|s| {
                let handles: Vec<_> = others
                    .iter()
                    .map(|&number| {
                        let variants_ref = &variants;
                        let data_ref = &data;
                        s.spawn(move || -> Result<(i64, Value), String> {
                            let mut vchart = base.clone();
                            if number != 1 {
                                india_kernel::apply_india_varga(
                                    &mut vchart,
                                    number,
                                    variants_ref.get(&number).map(String::as_str),
                                )?;
                            }
                            let val = compute_jyotish(&vchart, base, data_ref, number, now_local)?;
                            Ok((number, val))
                        })
                    })
                    .collect();
                let mut map = std::collections::HashMap::with_capacity(handles.len());
                for handle in handles {
                    let (number, val) = handle.join().expect("varga worker thread panicked")?;
                    map.insert(number, val);
                }
                Ok(map)
            })
        } else {
            let mut map = std::collections::HashMap::with_capacity(others.len());
            for number in others {
                let mut vchart = base.clone();
                if number != 1 {
                    india_kernel::apply_india_varga(&mut vchart, number, variants.get(&number).map(String::as_str))?;
                }
                map.insert(number, compute_jyotish(&vchart, base, &data, number, now_local)?);
            }
            Ok(map)
        };
        #[cfg(target_arch = "wasm32")]
        let computed_others: Result<std::collections::HashMap<i64, Value>, String> = {
            let mut map = std::collections::HashMap::with_capacity(others.len());
            for number in others {
                let mut vchart = base.clone();
                if number != 1 {
                    india_kernel::apply_india_varga(&mut vchart, number, variants.get(&number).map(String::as_str))?;
                }
                map.insert(number, compute_jyotish(&vchart, base, &data, number, now_local)?);
            }
            Ok(map)
        };
        let mut computed_others = computed_others?;
        let mut by_varga = Map::new();
        for number in selected {
            let value = if number == chartnum {
                // Clone before insertion, preserving the source's cycle guard.
                jyotish.clone()
            } else {
                computed_others.remove(&number).unwrap_or(Value::Null)
            };
            by_varga.insert(number.to_string(), value);
        }
        jyotish["jyotishByVarga"] = Value::Object(by_varga);
    }
    append_transit_analysis(&data,&d1,&mut jyotish,now_local);
    // The source stores a shallow main-varga copy. Its later Kalachakra mutation
    // is therefore visible in that child, while newly inserted service keys are not.
    if let Some(deha)=jyotish["rasiDasha"]["kalachakra"].get("dehachanchala").cloned() {
        if let Some(child)=jyotish.get_mut("jyotishByVarga").and_then(|v|v.get_mut(chartnum.to_string()))
            .and_then(|v|v.get_mut("rasiDasha")).and_then(|v|v.get_mut("kalachakra")) {
            child["dehachanchala"]=deha;
        }
    }
    // StarQue service composes annual Tajaka *after* natal Jyotish and the
    // shared transit context. The annual kernel/return solver are native Swiss,
    // and build_tajaka is the independently source-tested Rust rule port.
    match tajaka_cached(&data, &d1, &jyotish, now_local) {
        CachedTajaka::Ok(tajaka) => {
            jyotish["tajaka"] = tajaka;
        }
        CachedTajaka::Err(err) => {
            jyotish["tajakaError"] = json!(err);
        }
        CachedTajaka::None => {}
    }
    // Tripataki is expensive and must remain opt-in, as on the source service.
    if data["tripataki"] == true || data["tripataki"].as_i64().unwrap_or(0) != 0 {
        if let Some(tripataki) = crate::india_annual::compute_india_tripataki(
            &data, &d1, now_local
        ) {
            jyotish["tripataki"] = tripataki;
        }
    }
    // Windows source adds Prashna only when the question-time opt-in
    // is explicitly frozen. Natal is the selected perchart, not question D1.
    if let Some(prashna)=crate::india_prashna::compute_india_prashna(
        &data,&display,now_local
    ){
        jyotish["prashna"]=prashna;
    }
    display["jyotish"] = jyotish;
    Ok(display)
}
