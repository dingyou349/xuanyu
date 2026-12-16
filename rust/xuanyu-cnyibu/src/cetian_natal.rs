//! 星阙策天十八飞星: original source 16 independent natal computations.
//! This does NOT replace true Swiss lunar/solar calendar computation or complete UI.
use serde_json::{json, Map, Value};
use std::{collections::HashSet, sync::OnceLock};
const METHODS: [&str; 16] = [
    "_get_hour_branch",
    "_get_year_stem",
    "_get_year_branch",
    "_get_ming_gong_branch",
    "_get_shen_gong_branch",
    "_get_ming_gong_stem",
    "_get_wu_xing_ju",
    "_get_ziwei_branch",
    "_place_cetian_main_stars",
    "_place_cetian_aux_stars",
    "_compute_cetian_sihua",
    "_compute_sanhe_groups",
    "_compute_star_flights",
    "_detect_patterns",
    "_compute_cetian_feixing",
    "_build_cetian_palaces",
];
fn t() -> &'static Value {
    static TABLE: OnceLock<Value> = OnceLock::new();
    TABLE.get_or_init(|| {
        serde_json::from_str(include_str!(
            "../resources/cetian-natal-original-source-tables.json"
        ))
        .expect("original Cetian natal source constants are valid")
    })
}
fn ix(v: i64) -> usize {
    v.rem_euclid(12) as usize
}
fn n(p: &Value, k: &str, lo: i64, hi: i64) -> Result<i64, String> {
    let v = p
        .get(k)
        .and_then(Value::as_i64)
        .ok_or_else(|| format!("{k} must be integral"))?;
    if v < lo || v > hi {
        return Err(format!("{k} must be within {lo}..{hi}"));
    }
    Ok(v)
}
fn br(p: &Value, k: &str) -> Result<i64, String> {
    n(p, k, 0, 11)
}
fn stem(p: &Value, k: &str) -> Result<i64, String> {
    n(p, k, 0, 9)
}
fn name(k: &str) -> Result<&'static str, String> {
    if METHODS.contains(&k) {
        Ok("ok")
    } else {
        Err(format!("Unknown original Cetian natal method: {k}"))
    }
}
fn text(v: &Value) -> &str {
    v.as_str().unwrap_or("")
}
fn strs(v: &Value) -> Vec<String> {
    v.as_array()
        .map(|a| {
            a.iter()
                .filter_map(Value::as_str)
                .map(str::to_string)
                .collect()
        })
        .unwrap_or_default()
}
fn house_map(v: &Value) -> Result<Vec<Vec<String>>, String> {
    let obj = v.as_object().ok_or("12 branch map required")?;
    if obj.len() != 12 {
        return Err("Original star houses require exactly 12 branches".into());
    }
    let mut out = vec![Vec::new(); 12];
    for (i, item) in out.iter_mut().enumerate() {
        let a = obj
            .get(&i.to_string())
            .and_then(Value::as_array)
            .ok_or_else(|| format!("Missing original branch {i}"))?;
        for x in a {
            item.push(x.as_str().ok_or("star name must be string")?.to_string());
        }
    }
    Ok(out)
}
fn houses_json(v: &[Vec<String>]) -> Value {
    let map: Map<String, Value> = v
        .iter()
        .enumerate()
        .map(|(i, a)| (i.to_string(), json!(a)))
        .collect();
    Value::Object(map)
}
fn source_sihua(idx: i64) -> Result<Value, String> {
    let v = &t()["CETIAN_SIHUA_TABLE"][idx as usize];
    let mut out = Map::new();
    for (i, name) in ["祿", "權", "科", "忌"].iter().enumerate() {
        out.insert(text(&v[i]).to_string(), json!(name));
    }
    Ok(json!(out))
}
fn source_main(ziwei: i64, reverse: bool) -> Vec<Vec<String>> {
    let mut out = vec![Vec::new(); 12];
    // Original CETIAN_MAIN_OFFSETS, one planet per offset, order is immaterial here.
    for (star, v) in t()["CETIAN_MAIN_OFFSETS"].as_object().unwrap() {
        let i = v.as_i64().unwrap();
        let idx = ix(ziwei + if reverse { -i } else { i });
        out[idx].push(star.to_string());
    }
    out
}
fn source_aux(year: i64, month: i64) -> Vec<Vec<String>> {
    let mut out = vec![Vec::new(); 12];
    let zhang = ix(1 - month) as i64;
    for (where_, star) in [
        (zhang, "天杖"),
        (zhang - 1, "天異"),
        (zhang - 2, "毛頭"),
        (zhang - 3, "天刃"),
        (8 + month, "天刑"),
        (month, "天姚"),
        (13 - year, "天哭"),
    ] {
        out[ix(where_)].push(star.to_string());
    }
    out
}
fn source_flights(stars: &[Vec<String>], aux: &[Vec<String>]) -> Value {
    let mut result = Map::new();
    for branch_idx in 0..12 {
        for star in stars[branch_idx].iter().chain(aux[branch_idx].iter()) {
            if let Some(rule) = t()["CETIAN_FLYING_RULES"].get(star) {
                let offset = rule["fly_to_offset"].as_i64().unwrap();
                result.insert(
                    star.clone(),
                    json!({
     "from_branch":branch_idx,"to_branch":ix(branch_idx as i64+offset),
     "nature":rule["nature"]}),
                );
            }
        }
    }
    Value::Object(result)
}
fn source_patterns(stars: &[Vec<String>], aux: &[Vec<String>], mg: i64) -> Value {
    let mut active = Vec::new();
    let combined: Vec<HashSet<String>> = stars
        .iter()
        .zip(aux)
        .map(|(a, b)| a.iter().chain(b.iter()).cloned().collect())
        .collect();
    let orders = strs(&t()["CETIAN_PATTERNS_SOURCE_ORDER"]);
    for title in orders {
        let row = &t()["CETIAN_PATTERNS"][&title];
        let required = strs(&row["stars"]);
        let condition = text(&row["condition"]);
        let mut found = false;
        if condition.contains("同宮") {
            for b in 0..12 {
                if required.iter().all(|s| combined[b].contains(s)) {
                    active.push(json!({"name":title,"stars":row["stars"],"meaning":row["meaning"],"palace_branch":b}));
                    found = true;
                    break;
                }
            }
        }
        if condition.contains("對宮") && !found {
            for b in 0..12 {
                let opposite = (b + 6) % 12;
                if required
                    .iter()
                    .all(|s| combined[b].contains(s) || combined[opposite].contains(s))
                    && !required.iter().all(|s| combined[b].contains(s))
                {
                    active.push(json!({"name":title,"stars":row["stars"],"meaning":row["meaning"],"palace_branch":b}));
                    break;
                }
            }
        }
        if condition.contains("夾命") {
            let left = ix(mg - 1);
            let right = ix(mg + 1);
            if required
                .iter()
                .all(|s| combined[left].contains(s) || combined[right].contains(s))
            {
                active.push(json!({"name":title,"stars":row["stars"],"meaning":row["meaning"],"palace_branch":mg}));
            }
        }
    }
    json!(active)
}
fn source_palaces(p: &Value) -> Result<Value, String> {
    let mode = p["method"].as_str().unwrap_or("book");
    if !["book", "kentang"].contains(&mode) {
        return Err("Unsupported original Cetian mode".into());
    }
    let book = mode != "kentang";
    let mg = br(p, "ming_gong_branch")?;
    let sg = br(p, "shen_gong_branch")?;
    let ys = stem(p, "year_stem")?;
    let wu = n(p, "wu_xing_ju", 0, 6)?;
    let stars = house_map(&p["stars_by_branch"])?;
    let aux = house_map(&p["aux_by_branch"])?;
    let sihua = p["sihua"].as_object().ok_or("sihua object missing")?;
    let flights = p["star_flights"]
        .as_object()
        .ok_or("star_flights object missing")?;
    let patterns = p["active_patterns"]
        .as_array()
        .ok_or("active_patterns array missing")?;
    let shun = p["is_yang_male_or_yin_female"]
        .as_bool()
        .ok_or("is_yang_male_or_yin_female boolean missing")?;
    let yang = p["is_yang_year"].as_bool().unwrap_or(true);
    let daxian_mode = p["daxian_mode"].as_str().unwrap_or("yiyu");
    let brightness_school = p["brightness_school"].as_str().unwrap_or("yiyu");
    if !["legacy", "yiyu"].contains(&daxian_mode)
        || !["yiyu", "quanji"].contains(&brightness_school)
    {
        return Err("Invalid source options".into());
    }
    let name_table = if book {
        "PALACE_SEQUENCE_BOOK"
    } else {
        "PALACE_SEQUENCE_CLASSIC"
    };
    let mut palaces = Vec::new();
    let yin_stem = (2 * (ys % 5) + 2) % 10;
    let brightness = if brightness_school == "quanji" {
        "CETIAN_BRIGHTNESS_TABLE"
    } else {
        "CETIAN_BRIGHTNESS_TABLE_YIYU"
    };
    for idx in 0..12 {
        let branch = ix(mg - idx) as i64;
        let b = branch as usize;
        let stem = if book {
            0
        } else {
            (yin_stem + (branch - 2).rem_euclid(12)) % 10
        };
        let stem_name = if book {
            ""
        } else {
            text(&t()["HEAVENLY_STEMS"][stem as usize])
        };
        let names = stars[b].iter().chain(aux[b].iter());
        let mut current_brightness = Map::new();
        let mut current_sihua = Map::new();
        let mut current_flights = Map::new();
        for star in names {
            if book {
                let v = &t()[brightness][star][branch.to_string()];
                if v.as_str().is_some_and(|x| !x.is_empty()) {
                    current_brightness.insert(star.clone(), v.clone());
                }
            } else {
                if let Some(v) = t()["CETIAN_BRIGHTNESS_TABLE_CLASSIC"].get(star) {
                    let strength = v[b].as_i64().ok_or("Invalid source brightness")?;
                    if let Some(label) = t()["CETIAN_BRIGHTNESS_LABELS"].get(strength.to_string()) {
                        current_brightness.insert(star.clone(), label.clone());
                    }
                }
                if let Some(v) = sihua.get(star) {
                    current_sihua.insert(star.clone(), v.clone());
                }
                if let Some(v) = flights.get(star) {
                    let target = v["to_branch"]
                        .as_u64()
                        .ok_or("Star flight to_branch required")?;
                    if target > 11 {
                        return Err("Invalid star flight zodiac index".into());
                    }
                    current_flights.insert(
                        star.clone(),
                        t()["EARTHLY_BRANCHES"][target as usize].clone(),
                    );
                }
            }
        }
        let current_patterns: Vec<String> = if book {
            vec![]
        } else {
            patterns
                .iter()
                .filter(|v| v["palace_branch"].as_i64() == Some(branch))
                .filter_map(|v| v["name"].as_str().map(str::to_string))
                .collect()
        };
        let order = if book {
            if daxian_mode == "legacy" {
                if shun {
                    (branch - mg).rem_euclid(12)
                } else {
                    (sg - branch).rem_euclid(12)
                }
            } else {
                let start = if yang { mg } else { sg };
                if shun {
                    (branch - start).rem_euclid(12)
                } else {
                    (start - branch).rem_euclid(12)
                }
            }
        } else if shun {
            if idx > 0 {
                (12 - idx) % 12
            } else {
                0
            }
        } else {
            idx
        };
        let age = if book {
            1 + 10 * order
        } else {
            (if wu > 0 { wu } else { 2 }) + 10 * order
        };
        palaces.push(json!({
         "index":idx,"name":t()[name_table][idx as usize],"branch":branch,
         "branch_name":t()["EARTHLY_BRANCHES"][b],"stem":stem,"stem_name":stem_name,
         "stars":stars[b],"aux_stars":aux[b],"brightness":current_brightness,
         "sihua":current_sihua,"da_xian":format!("{age}~{}",age+9),"da_xian_start":age,
         "flying_stars":current_flights,"patterns":current_patterns
        }));
    }
    Ok(json!(palaces))
}
pub fn compute(method: &str, p: &Value) -> Result<Value, String> {
    name(method)?;
    match method {
        "_get_hour_branch" => {
            let hour = n(p, "hour", 0, 23)?;
            let minute = n(p, "minute", 0, 59)?;
            let mins = hour * 60 + minute;
            Ok(json!(if mins < 60 || mins >= 23 * 60 {
                0
            } else {
                (mins + 60) / 120
            }))
        }
        "_get_year_stem" => Ok(json!(
            (n(p, "lunar_year", -10000, 10000)? - 4).rem_euclid(10)
        )),
        "_get_year_branch" => Ok(json!(
            (n(p, "lunar_year", -10000, 10000)? - 4).rem_euclid(12)
        )),
        "_get_ming_gong_branch" => Ok(json!(ix(
            1 + n(p, "lunar_month", 1, 12)? - br(p, "hour_branch")?
        ))),
        "_get_shen_gong_branch" => Ok(json!(ix(1
            + n(p, "lunar_month", 1, 12)?
            + br(p, "hour_branch")?))),
        "_get_ming_gong_stem" => {
            let ys = stem(p, "year_stem")?;
            let mg = br(p, "ming_gong_branch")?;
            let yin = (2 * (ys % 5) + 2) % 10;
            Ok(json!((yin + (mg - 2).rem_euclid(12)) % 10))
        }
        "_get_wu_xing_ju" => {
            let mgst = stem(p, "ming_gong_stem")?;
            let mg = br(p, "ming_gong_branch")?;
            let idx = (6 * mgst - 5 * mg).rem_euclid(60) / 2;
            Ok(t()["NAYIN_WUXING_JU"][idx as usize].clone())
        }
        "_get_ziwei_branch" => {
            let day = n(p, "lunar_day", 1, 30)?;
            let wu = n(p, "wu_xing_ju", 2, 6)?;
            let (q, r) = (day / wu, day % wu);
            Ok(json!(ix(if r == 0 { q } else { q + 3 - r })))
        }
        "_place_cetian_main_stars" => {
            let b = br(p, "ziwei_branch")?;
            let rev = p["reverse"].as_bool().unwrap_or(true);
            Ok(houses_json(&source_main(b, rev)))
        }
        "_place_cetian_aux_stars" => {
            let b = br(p, "year_branch")?;
            let m = n(p, "lunar_month", 1, 12)?;
            br(p, "hour_branch")?; // Accepted by original signature but not used in original aux equations.
            Ok(houses_json(&source_aux(b, m)))
        }
        "_compute_cetian_sihua" => source_sihua(stem(p, "year_stem")?),
        "_compute_cetian_feixing" => source_sihua(stem(p, "palace_stem")?),
        "_compute_sanhe_groups" => {
            br(p, "ming_gong_branch")?; // original ignores parameter
            Ok(json!([[0, 4, 8], [1, 5, 9], [2, 6, 10], [3, 7, 11]]))
        }
        "_compute_star_flights" => {
            let stars = house_map(&p["stars_by_branch"])?;
            let aux = house_map(&p["aux_by_branch"])?;
            Ok(source_flights(&stars, &aux))
        }
        "_detect_patterns" => {
            let stars = house_map(&p["stars_by_branch"])?;
            let aux = house_map(&p["aux_by_branch"])?;
            Ok(source_patterns(&stars, &aux, br(p, "ming_gong_branch")?))
        }
        "_build_cetian_palaces" => source_palaces(p),
        _ => unreachable!(),
    }
}
/// Legacy lunar-input-only partial Cetian natal chart assembly. Kept for the
/// existing `mingother/cetian/lunar-core` contract and its 84 source-composed
/// goldens. New callers should use `crate::cetian_full_chart::compute`, which
/// adds the complete original chart envelope, itemized missing sections and
/// optional verified solar-term input. Astronomical lunar conversion is still
/// deliberately outside both RPCs; users MUST supply verified lunar Y/M/D/hour.
pub fn lunar_core(p: &Value) -> Result<Value, String> {
    let year = n(p, "lunar_year", 1500, 3000)?;
    let month = n(p, "lunar_month", 1, 12)?;
    let day = n(p, "lunar_day", 1, 30)?;
    let hb = br(p, "hour_branch")?;
    let gender = p["gender"]
        .as_str()
        .ok_or("Original natal gender required")?;
    if !["男", "女"].contains(&gender) {
        return Err("Original natal gender 男/女 required".into());
    }
    let method = p["method"].as_str().unwrap_or("book");
    if !["book", "kentang"].contains(&method) {
        return Err("Original source chart method book/kentang required".into());
    }
    let order = p["star_order"].as_str().unwrap_or("reverse");
    let shen_mode = p["shen_gong_mode"].as_str().unwrap_or("yizheng");
    let daxian = p["daxian_mode"].as_str().unwrap_or("yiyu");
    let brightness = p["brightness_school"].as_str().unwrap_or("yiyu");
    if !["forward", "reverse"].contains(&order)
        || !["yizheng", "literal"].contains(&shen_mode)
        || !["yiyu", "legacy"].contains(&daxian)
        || !["yiyu", "quanji"].contains(&brightness)
    {
        return Err("Original Cetian chart option outside source domain".into());
    }
    let ys = (year - 4).rem_euclid(10);
    let yb = (year - 4).rem_euclid(12);
    let book = method == "book";
    let (mg, sg, wu, zi) = if book {
        let tz = ix(1 - month) as i64;
        let ming = ix(tz + 3 - hb) as i64;
        let num = 2 * (day - 1);
        // Source: ceil/floor((day-1)/2.5) == ceil/floor(2*(day-1)/5)
        let offset = if shen_mode == "literal" {
            num / 5
        } else {
            (num + 4) / 5
        };
        let shen = ix(tz - offset) as i64;
        let zi = ix(7 + yb) as i64;
        (ming, shen, 0, zi)
    } else {
        let ming = ix(1 + month - hb) as i64;
        let shen = ix(1 + month + hb) as i64;
        let yin = (2 * (ys % 5) + 2) % 10;
        let mg_stem = (yin + (ming - 2).rem_euclid(12)) % 10;
        let wu = t()["NAYIN_WUXING_JU"][((6 * mg_stem - 5 * ming).rem_euclid(60) / 2) as usize]
            .as_i64()
            .ok_or("Original source bureau missing")?;
        let (q, r) = (day / wu, day % wu);
        let zi = ix(if r == 0 { q } else { q + 3 - r }) as i64;
        (ming, shen, wu, zi)
    };
    let eff_reverse = book || order == "reverse";
    let stars = source_main(zi, eff_reverse);
    let aux = source_aux(yb, month);
    let yin_yang = if ys % 2 == 0 { "陽" } else { "陰" };
    let shun = (ys % 2 == 0 && gender == "男") || (ys % 2 == 1 && gender == "女");
    let (sihua, flights, patterns) = if book {
        (json!({}), json!({}), json!([]))
    } else {
        (
            source_sihua(ys)?,
            source_flights(&stars, &aux),
            source_patterns(&stars, &aux, mg),
        )
    };
    let span = json!({"method":method,"ming_gong_branch":mg,"shen_gong_branch":sg,
  "year_stem":ys,"wu_xing_ju":wu,
  "stars_by_branch":houses_json(&stars),"aux_by_branch":houses_json(&aux),
  "sihua":sihua,"star_flights":flights,"active_patterns":patterns,
  "is_yang_male_or_yin_female":shun,"is_yang_year":ys%2==0,
  "daxian_mode":daxian,"brightness_school":brightness});
    let palaces = source_palaces(&span)?;
    Ok(
        json!({"lunar_year":year,"lunar_month":month,"lunar_day":day,
  "hour_branch":hb,"lunar_year_stem":ys,"lunar_year_branch":yb,
  "ming_gong_branch":mg,"shen_gong_branch":sg,"ziwei_branch":zi,
  "wu_xing_ju":wu,"yin_yang":yin_yang,"method":method,
  "star_order":if eff_reverse{"reverse"}else{"forward"},
  "shen_gong_mode":if book{shen_mode}else{"yizheng"},
  "daxian_mode":if book{daxian}else{"yiyu"},
  "brightness_school":if book{brightness}else{"yiyu"},
  "sihua":span["sihua"],"star_flight":span["star_flights"],
  "active_patterns":span["active_patterns"],
  "sanhe_groups":[[0,4,8],[1,5,9],[2,6,10],[3,7,11]],
  "palaces":palaces,"requiresVerifiedLunarBirthInput":true,
  "completeCetianAvailable":false}),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn real_source_16_natal_algorithms_1878_cases_all_fields() {
        let src: Value = serde_json::from_str(include_str!(
            "../test-data/cetian-natal-original-source-oracle.json"
        ))
        .unwrap();
        let cases = src["cases"].as_array().unwrap();
        assert_eq!(cases.len(), 1878);
        let mut methods = HashSet::<String>::new();
        for (i, case) in cases.iter().enumerate() {
            let method = case["method"].as_str().unwrap();
            methods.insert(method.into());
            let out =
                compute(method, &case["params"]).unwrap_or_else(|e| panic!("{i} {method}: {e}"));
            assert_eq!(
                out, case["expected"],
                "SOURCE golden case {i}, method {method}"
            );
        }
        assert_eq!(methods.len(), 16);
    }

    #[test]
    fn lunar_only_composition_84_actual_original_helper_outcomes() {
        let oracle: Value = serde_json::from_str(include_str!(
            "../test-data/cetian-lunar-input-source-functions-oracle.json"
        ))
        .unwrap();
        let cases = oracle["cases"].as_array().unwrap();
        assert_eq!(cases.len(), 84);
        for (i, case) in cases.iter().enumerate() {
            let result = lunar_core(&case["params"]).unwrap_or_else(|e| panic!("{i}: {e}"));
            assert_eq!(
                result, case["expected"],
                "Source-functions composed year index={i}"
            );
        }
        let mut req = cases[0]["params"].clone();
        let native =
            crate::universal_backend_rpc("mingother/cetian/lunar-core".into(), Some(req.clone()))
                .unwrap();
        assert_eq!(native["ResultCode"], 0);
        assert_eq!(native["Result"], cases[0]["expected"]);
        assert_eq!(native["completeCetianAvailable"], false);
        req["lunar_month"] = json!(13);
        assert!(lunar_core(&req).is_err());
        req["lunar_month"] = json!(3);
        req["gender"] = json!("unknown");
        assert!(lunar_core(&req).is_err());
    }
    #[test]
    fn sixteen_native_rpc_available_and_fail_closed() {
        let src: Value = serde_json::from_str(include_str!(
            "../test-data/cetian-natal-original-source-oracle.json"
        ))
        .unwrap();
        let mut seen = HashSet::<String>::new();
        for case in src["cases"].as_array().unwrap() {
            let method = case["method"].as_str().unwrap();
            if !seen.insert(method.to_string()) {
                continue;
            }
            let mut params = case["params"].clone();
            // Keep the original _build_cetian_palaces method=book/kentang unchanged.
            params["sourceMethod"] = json!(method);
            let result =
                crate::universal_backend_rpc("mingother/cetian/natal-core".into(), Some(params))
                    .unwrap();
            assert_eq!(result["ResultCode"], 0);
            assert_eq!(result["Result"], case["expected"]);
            assert_eq!(result["completeCetianAvailable"], false);
        }
        assert_eq!(seen.len(), 16);
        assert!(compute("fake", &json!({})).is_err());
        assert!(compute("_get_ziwei_branch", &json!({"lunar_day":30,"wu_xing_ju":0})).is_err());
        assert!(compute(
            "_build_cetian_palaces",
            &json!({"stars_by_branch":{"0":["紫微"]}})
        )
        .is_err());
    }
}
