//! Ports of original Starque JS source of JieqiChartsMain (nine methods),
//! Guice GuaBian (ten methods) and XiaoLiuRen sanChuan (one method).
//! Original full function output fixtures are produced only by executing
//! unmodified Windows JS source bodies, not by reusing Rust results.
use serde_json::{json, Value};
fn v<'a>(a: &'a [Value], i: usize) -> &'a Value {
    a.get(i).unwrap_or(&Value::Null)
}
fn s(v: &Value) -> &str {
    v.as_str().unwrap_or("")
}
fn txt(v: &Value) -> String {
    match v {
        Value::Null => String::new(),
        Value::String(t) => t.clone(),
        Value::Number(n) => n.to_string(),
        Value::Bool(b) => b.to_string(),
        _ => "[object Object]".into(),
    }
}
fn truth(v: &Value) -> bool {
    match v {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::String(s) => !s.is_empty(),
        Value::Number(n) => n.as_f64().unwrap_or(0.) != 0.,
        _ => true,
    }
}
fn fallback(v: &Value) -> String {
    if truth(v) {
        txt(v)
    } else {
        String::new()
    }
}
fn four_column(v: &Value) -> Value {
    let v = if truth(v) { v } else { &Value::Null };
    json!({"ganzi":fallback(&v["ganzi"]),"naying":fallback(&v["naying"])})
}
fn normalize_gz(v: &Value) -> String {
    let raw = fallback(v);
    raw.trim().chars().take(2).collect()
}
fn simple_four(v: &Value) -> Value {
    if !truth(v) {
        return Value::Null;
    }
    let y = ["yearGanZi", "yearJieqi", "year"]
        .iter()
        .map(|k| &v[*k])
        .find(|x| truth(x))
        .unwrap_or(&Value::Null);
    let t = if truth(&v["time"]) {
        &v["time"]
    } else {
        &v["timeGanZi"]
    };
    json!({"year":{"ganzi":normalize_gz(y),"naying":""},
 "month":{"ganzi":normalize_gz(&v["monthGanZi"]),"naying":""},
 "day":{"ganzi":normalize_gz(&v["dayGanZi"]),"naying":""},
 "time":{"ganzi":normalize_gz(t),"naying":""}})
}
fn first_four(item: &Value) -> Value {
    if !truth(item) {
        return Value::Null;
    }
    if truth(&item["bazi"]) && truth(&item["bazi"]["fourColumns"]) {
        return item["bazi"]["fourColumns"].clone();
    }
    if truth(&item["fourColumns"]) {
        return item["fourColumns"].clone();
    }
    if truth(&item["bazi"]) {
        return simple_four(&item["bazi"]);
    }
    if truth(&item["nongli"]) {
        return simple_four(&item["nongli"]);
    }
    Value::Null
}
fn compact(v: &Value) -> Value {
    if !truth(v) {
        return Value::Null;
    }
    json!({"year":four_column(&v["year"]),"month":four_column(&v["month"]),
 "day":four_column(&v["day"]),"time":four_column(&v["time"])})
}
fn merge_rows(base: &Value, patch: &Value) -> Value {
    let a = base.as_array().cloned().unwrap_or_default();
    let b = patch.as_array().cloned().unwrap_or_default();
    if a.is_empty() {
        return json!(b);
    }
    if b.is_empty() {
        return json!(a);
    }
    let mut patches = std::collections::HashMap::<String, Value>::new();
    for row in b {
        let key = fallback(&row["jieqi"]);
        if !key.is_empty() {
            patches.insert(key, row);
        }
    }
    let out: Vec<Value> = a
        .into_iter()
        .map(|row| {
            let key = fallback(&row["jieqi"]);
            let Some(next) = patches.get(&key).filter(|_| !key.is_empty()) else {
                return row;
            };
            let mut o = row.as_object().cloned().unwrap_or_default();
            for prop in ["ord", "jie", "ad"] {
                if next.get(prop).is_some() {
                    o.insert(prop.into(), next[prop].clone());
                }
            }
            let time = if truth(&next["time"]) {
                next["time"].clone()
            } else {
                row["time"].clone()
            };
            let bazi = if truth(&next["bazi"]) {
                next["bazi"].clone()
            } else if truth(&row["bazi"]) {
                row["bazi"].clone()
            } else {
                Value::Null
            };
            o.insert("time".into(), time);
            o.insert("bazi".into(), bazi);
            Value::Object(o)
        })
        .collect();
    json!(out)
}
fn find_row(rows: &Value, title: &str) -> Value {
    if title.is_empty() {
        return Value::Null;
    }
    rows.as_array()
        .and_then(|r| r.iter().find(|v| s(&v["jieqi"]) == title))
        .cloned()
        .unwrap_or(Value::Null)
}
fn parse_tab(tab: &str, rows: &Value) -> Value {
    if tab.is_empty() {
        return Value::Null;
    }
    let Some(list) = rows.as_array() else {
        return Value::Null;
    };
    if list.iter().any(|x| s(x) == tab) {
        return json!({"title":tab,"type":"astro"});
    }
    for title in list.iter().filter_map(Value::as_str) {
        if tab == format!("宿盘{title}") {
            return json!({"title":title,"type":"suzhan"});
        }
        if tab == format!("3D盘{title}") {
            return json!({"title":title,"type":"astro3d"});
        }
    }
    Value::Null
}
fn jieqi(method: &str, args: &[Value]) -> Result<Value, String> {
    let x = v(args, 0);
    Ok(match method {
        "splitBirthToDateTime" => {
            let data = fallback(x).trim().to_string();
            let parts: Vec<&str> = data.split(' ').collect();
            json!({"date":parts.first().copied().unwrap_or(""),"time":parts.get(1).copied().filter(|x|!x.is_empty()).unwrap_or("00:00:00")})
        }
        "normalizeGanZi" => json!(normalize_gz(x)),
        "toSimpleFourColumns" => simple_four(x),
        "getJieqiFourColumns" => first_four(x),
        "normalizeFourColumnPart" => four_column(x),
        "compactFourColumns" => compact(x),
        "mergeJieqiRows" => merge_rows(x, v(args, 1)),
        "findJieqiRow" => find_row(x, s(v(args, 1))),
        "parseJieQiTab" => parse_tab(s(x), v(args, 1)),
        _ => return Err("unknown original Jieqi function".into()),
    })
}
// Original GuaConst.js Gua8 table, bottom-first yin(0)/yang(1).
const TRI: [(&str, [i64; 3]); 8] = [
    ("乾", [1, 1, 1]),
    ("兑", [1, 1, 0]),
    ("离", [1, 0, 1]),
    ("震", [1, 0, 0]),
    ("巽", [0, 1, 1]),
    ("坎", [0, 1, 0]),
    ("艮", [0, 0, 1]),
    ("坤", [0, 0, 0]),
];
fn tri_name(bits: &[Value]) -> Option<&'static str> {
    let vv: Vec<i64> = bits.iter().map(|v| if truth(v) { 1 } else { 0 }).collect();
    if vv.len() != 3 {
        return None;
    }
    TRI.iter().find(|(_, b)| b.as_slice() == vv).map(|x| x.0)
}
fn bits(up: &str, lo: &str) -> Value {
    let u = TRI.iter().find(|(n, _)| *n == up);
    let l = TRI.iter().find(|(n, _)| *n == lo);
    match (u, l) {
        (Some((_, u)), Some((_, l))) => {
            json!(l.iter().chain(u.iter()).copied().collect::<Vec<_>>())
        }
        _ => Value::Null,
    }
}
fn halves(x: &Value) -> Value {
    let Some(a) = x.as_array().filter(|a| a.len() == 6) else {
        return Value::Null;
    };
    json!({"lo":tri_name(&a[..3]),"up":tri_name(&a[3..6])})
}
fn dong(x: &Value) -> Option<usize> {
    x.as_i64()
        .filter(|x| (1..=6).contains(x))
        .map(|x| x as usize)
}
fn flip(x: &Value, dy: &Value) -> Value {
    let Some(lines) = x.as_array().filter(|a| a.len() == 6) else {
        return Value::Null;
    };
    let Some(d) = dong(dy) else {
        return Value::Null;
    };
    let mut out = lines.clone();
    out[d - 1] = json!(if truth(&out[d - 1]) { 0 } else { 1 });
    json!(out)
}
fn opposite(x: &Value) -> Value {
    let Some(lines) = x.as_array().filter(|a| a.len() == 6) else {
        return Value::Null;
    };
    json!(lines
        .iter()
        .map(|x| if truth(x) { 0 } else { 1 })
        .collect::<Vec<_>>())
}
fn reverse(x: &Value) -> Value {
    let Some(lines) = x.as_array().filter(|a| a.len() == 6) else {
        return Value::Null;
    };
    json!(lines.iter().rev().cloned().collect::<Vec<_>>())
}
fn guice_hu(lines: &Value, dy: &Value) -> Value {
    let Some(a) = lines.as_array().filter(|a| a.len() == 6) else {
        return Value::Null;
    };
    let rawlo = tri_name(&a[1..4]);
    let rawup = tri_name(&a[2..5]);
    let tr = halves(lines);
    let same = tr["lo"].as_str() == rawlo && tr["up"].as_str() == rawup;
    if !same {
        return json!({"xiaHu":rawlo,"shangHu":rawup,"fromBian":false});
    }
    let changed = flip(lines, dy);
    if changed.is_null() {
        return json!({"xiaHu":rawlo,"shangHu":rawup,"fromBian":false,
     "note":"互与本卦同（乾坤无互），然无动爻可变，仍出本互"});
    }
    let b = changed.as_array().unwrap();
    json!({"xiaHu":tri_name(&b[1..4]),"shangHu":tri_name(&b[2..5]),
  "fromBian":true,"note":"乾坤无互，互其变卦"})
}
fn ti_yong(lines: &Value, dy: &Value) -> Value {
    let tr = halves(lines);
    let Some(d) = dong(dy) else {
        return Value::Null;
    };
    if tr.is_null() {
        return Value::Null;
    }
    let lo = d <= 3;
    json!({"yongGua":if lo{tr["lo"].clone()}else{tr["up"].clone()},
   "tiGua":if lo{tr["up"].clone()}else{tr["lo"].clone()},
   "yongZai":if lo{"lo"}else{"up"},
   "tiZai":if lo{"up"}else{"lo"}})
}
fn hu_ty(lines: &Value, dy: &Value) -> Value {
    let hu = guice_hu(lines, dy);
    let ty = ti_yong(lines, dy);
    if hu.is_null() || ty.is_null() {
        return Value::Null;
    }
    let mut v = hu.as_object().cloned().unwrap();
    for (k, x) in ty.as_object().unwrap() {
        v.insert(k.clone(), x.clone());
    }
    let top = ty["tiZai"] == "up";
    v.insert(
        "tiHu".into(),
        if top {
            hu["shangHu"].clone()
        } else {
            hu["xiaHu"].clone()
        },
    );
    v.insert(
        "yongHu".into(),
        if top {
            hu["xiaHu"].clone()
        } else {
            hu["shangHu"].clone()
        },
    );
    Value::Object(v)
}
fn guice_all(up: &str, lo: &str, dy: &Value) -> Value {
    let l = bits(up, lo);
    if l.is_null() {
        return Value::Null;
    }
    let bl = flip(&l, dy);
    let bn = if bl.is_null() {
        Value::Null
    } else {
        let mut r = halves(&bl).as_object().cloned().unwrap_or_default();
        r.insert("lines".into(), bl.clone());
        Value::Object(r)
    };
    let cuo = opposite(&l);
    let zong = reverse(&l);
    let make = |arr: Value| -> Value {
        let mut m = halves(&arr).as_object().cloned().unwrap_or_default();
        m.insert("lines".into(), arr);
        Value::Object(m)
    };
    json!({"ben":{"up":up,"lo":lo,"lines":l},
    "hu":hu_ty(&l,dy),"bian":bn,"cuo":make(cuo),"zong":make(zong),"dongYao":dy})
}
fn guice(method: &str, a: &[Value]) -> Result<Value, String> {
    let x = v(a, 0);
    let y = v(a, 1);
    Ok(match method {
        "triOf" => json!(x.as_array().and_then(|a| tri_name(a))),
        "trigramsOf" => halves(x),
        "linesOf" => bits(s(x), s(y)),
        "bianGua" => flip(x, y),
        "cuoGua" => opposite(x),
        "zongGua" => reverse(x),
        "huGua" => guice_hu(x, y),
        "tiYong" => ti_yong(x, y),
        "tiHuYongHu" => hu_ty(x, y),
        "guaBianAll" => guice_all(s(x), s(y), v(a, 2)),
        _ => return Err("unknown original Guice GuaBian method".into()),
    })
}
const MAIN: [&str; 6] = ["大安", "留连", "速喜", "赤口", "小吉", "空亡"];
const DAO: [&str; 9] = [
    "大安", "留连", "速喜", "赤口", "小吉", "空亡", "病符", "桃花", "天德",
];
fn numeric(v: &Value) -> Option<i64> {
    let x = if let Some(n) = v.as_f64() {
        n
    } else if v.is_null() {
        0.
    } else if let Some(b) = v.as_bool() {
        if b {
            1.
        } else {
            0.
        }
    } else {
        s(v).parse::<f64>().unwrap_or(f64::NAN)
    };
    if x.is_finite() && x.abs() < i64::MAX as f64 {
        Some(x.trunc() as i64)
    } else {
        None
    }
}
fn xiaoliuren(method: &str, a: &[Value]) -> Result<Value, String> {
    if method != "sanChuan" {
        return Err("unknown XiaoLiuRen source method".into());
    }
    let x = v(a, 0);
    let nums = [numeric(&x["m"]), numeric(&x["d"]), numeric(&x["h"])];
    if nums.iter().any(|v| v.is_none_or(|n| n < 1)) {
        return Ok(Value::Null);
    }
    let ns: Vec<i64> = nums.iter().map(|x| x.unwrap()).collect();
    let school = x["school"].as_str().unwrap_or("main");
    let ring = if school == "dao" {
        DAO.as_slice()
    } else {
        MAIN.as_slice()
    };
    let mut i = 0i64;
    let mut out = Vec::new();
    for num in &ns {
        i = (i + num - 1).rem_euclid(ring.len() as i64);
        out.push(ring[i as usize]);
    }
    Ok(json!({"school":school,"nums":ns,"chuan":out}))
}
pub fn calculate(p: &Value) -> Result<Value, String> {
    let family = p["family"].as_str().ok_or("source family missing")?;
    let method = p["method"].as_str().ok_or("source method missing")?;
    let args = p["args"]
        .as_array()
        .ok_or("source argument array missing")?;
    if args.len() > 6 {
        return Err("too many original source args".into());
    }
    match family {
        "jieqi" => jieqi(method, args),
        "guice" => guice(method, args),
        "xiaoliuren" => xiaoliuren(method, args),
        _ => Err("unknown source family".into()),
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn twenty_original_windows_functions_2341_exact_cases() {
        let o: Value = serde_json::from_str(include_str!(
            "../test-data/jieqi-cnyibu-original-source-oracle.json"
        ))
        .unwrap();
        let cases = o["cases"].as_array().unwrap();
        assert_eq!(cases.len(), 2341);
        let mut seen = std::collections::HashSet::new();
        for (i, c) in cases.iter().enumerate() {
            let f = c["family"].as_str().unwrap();
            let m = c["method"].as_str().unwrap();
            seen.insert((f, m));
            let got = calculate(&json!({"family":f,"method":m,"args":c["args"]}))
                .unwrap_or_else(|e| panic!("source function {i} {f}.{m}: {e}"));
            assert_eq!(
                got, c["expected"],
                "Original JS {i} {f}/{m}, params={} source={} native={}",
                c["args"], c["expected"], got
            );
        }
        assert_eq!(seen.len(), 20);
    }
    #[test]
    fn source_scope_rejects_nonimplemented_methods_and_exposes_rpc() {
        let inp = json!({"family":"guice","method":"guaBianAll","args":["乾","坤",1]});
        let rpc =
            crate::universal_backend_rpc("trad/source-multi".into(), Some(inp.clone())).unwrap();
        assert_eq!(rpc["ResultCode"], 0);
        assert_eq!(rpc["completeModuleAvailable"], false);
        assert_eq!(rpc["Result"], calculate(&inp).unwrap());
        for fam in ["guice", "jieqi", "xiaoliuren"] {
            assert!(calculate(&json!({"family":fam,"method":"not-original","args":[]})).is_err())
        }
    }
}
