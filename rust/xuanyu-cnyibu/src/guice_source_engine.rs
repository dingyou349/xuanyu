//! 皇极轨策·原版真实 JS 演数及大定四柱全链移植。所有古籍数据在独立静态源文件，不能以 oracle 答案代替算法。
use serde_json::{json, Map, Value};
use std::sync::OnceLock;
static ORIGINAL: OnceLock<Value> = OnceLock::new();
pub(crate) const GUA: [&str; 8] = ["乾", "兑", "离", "震", "巽", "坎", "艮", "坤"];
fn source() -> &'static Value {
    ORIGINAL.get_or_init(|| {
        serde_json::from_str(include_str!(
            "../test-data/guice-qi-yanshu-dading-source-constants.json"
        ))
        .expect("Guice Windows original source constants")
    })
}
fn c() -> &'static Value {
    &source()["constants"]
}
pub(crate) fn s(v: &Value) -> &str {
    v.as_str().unwrap_or("")
}
pub(crate) fn number(v: &Value) -> f64 {
    match v {
        Value::Null => 0.,
        Value::Bool(b) => {
            if *b {
                1.
            } else {
                0.
            }
        }
        Value::Number(n) => n.as_f64().unwrap_or(0.),
        Value::String(x) => {
            if x.trim().is_empty() {
                0.
            } else {
                x.trim().parse::<f64>().unwrap_or(0.)
            }
        }
        _ => 0.,
    }
}
pub(crate) fn num(v: &Value) -> i64 {
    let n = number(v);
    if n.is_finite() {
        n.trunc().clamp(-(i64::MAX as f64), i64::MAX as f64) as i64
    } else {
        0
    }
}
pub(crate) fn positive(v: &Value) -> i64 {
    num(v).saturating_abs()
}
pub(crate) fn gn(n: i64) -> Value {
    if n == 0 {
        Value::Null
    } else {
        let d = (n.saturating_abs() - 1) % 8;
        json!({"num":d+1,"gua":GUA[d as usize]})
    }
}
pub(crate) fn yao(n: i64) -> Value {
    if n == 0 {
        Value::Null
    } else {
        json!((n.saturating_abs() - 1) % 6 + 1)
    }
}
pub(crate) fn zhi(v: &Value) -> Value {
    const Z: &str = "子丑寅卯辰巳午未申酉戌亥";
    Z.chars()
        .position(|x| Some(x) == s(v).chars().next().filter(|_| s(v).chars().count() == 1))
        .map_or(Value::Null, |i| json!(i + 1))
}
fn tri_index(v: &Value) -> Option<usize> {
    GUA.iter().position(|x| *x == s(v))
}
fn gong(v: &Value, mode: &str, gan: &Value) -> Value {
    let n = if v.is_i64() {
        v.as_i64().unwrap()
    } else {
        return Value::Null;
    };
    if n != 5 && n != 10 {
        return Value::Null;
    }
    let wu_gen = match mode {
        "wuGen" => true,
        "wuKun" => false,
        _ => s(gan).is_empty() || "甲丙戊庚壬".contains(s(gan)),
    };
    json!(if (n == 5) == wu_gen { "艮" } else { "坤" })
}
fn split(v: &Value) -> Value {
    let raw = number(v);
    let raw = if raw.is_finite() { raw } else { 0. };
    let kept = (raw.trunc().abs() % 10000.) as i64;
    let native_raw = if raw.fract() == 0. {
        json!(raw as i64)
    } else {
        json!(raw)
    };
    json!({"raw":native_raw,"kept":kept,"qian":kept/1000%10,
  "bai":kept/100%10,"shi":kept/10%10,"ling":kept%10})
}
fn digit(v: &Value, system: &str, opts: &Value) -> Value {
    let d = number(v);
    if !d.is_finite() || !(0.0..=10.0).contains(&d) {
        return Value::Null;
    }
    let n = if d == 0. { 10. } else { d };
    let native_n = if n.fract() == 0. {
        json!(n as i64)
    } else {
        json!(n)
    };
    let k = if n.fract() == 0. {
        (n as i64).to_string()
    } else {
        n.to_string()
    };
    let k = k.as_str();
    let c = &c()["engine"];
    if system == "jiuchou" {
        let g = &c["JIUCHOU_BY_DIGIT"][k];
        if g.is_null() {
            return Value::Null;
        }
        let text = s(g);
        let borrowed = if c["JIUCHOU_BORROWED"].get(k).is_some() {
            json!(format!("{n}借{text}").replace(".0", ""))
        } else {
            Value::Null
        };
        return json!({"digit":native_n,"gua":g,"guaBorrow":borrowed,"system":system});
    }
    if system == "houtian" {
        let found = c["HOUTIAN_NUM"].as_object().and_then(|m| {
            m.iter()
                .find(|(_, v)| number(v) == n)
                .map(|(k, _)| k.to_owned())
        });
        if let Some(g) = found {
            return json!({"digit":native_n,"gua":g,"guaBorrow":null,"system":system});
        }
        let g = gong(
            &json!(n as i64),
            opts["jiGongMode"].as_str().unwrap_or("ganrou"),
            &opts["dayGan"],
        );
        if g.is_null() {
            return Value::Null;
        }
        return json!({"digit":native_n,"gua":g,"guaBorrow":format!("{}寄{}",n as i64,s(&g)),"system":system,"jiGong":true});
    }
    let e = &c["WUXING_SHENGCHENG"][k];
    if e.is_null() {
        return Value::Null;
    }
    json!({"digit":native_n,"gua":e["gua"],"wuxing":e["wuxing"],"guaBorrow":null,"system":system})
}
fn borrow(v: &Value) -> Value {
    let mut out = Map::new();
    for (wei, key, borrow_key, borrow_wei) in [
        ("千", "qian", "shi", "十"),
        ("百", "bai", "ling", "零"),
        ("十", "shi", "qian", "千"),
        ("零", "ling", "bai", "百"),
    ] {
        let x = &v[key];
        let empty = x == 0;
        let bv = &v[borrow_key];
        out.insert(
            wei.into(),
            if !empty {
                json!({"value":x,"empty":false,"borrowed":null})
            } else if bv != &json!(0) {
                json!({"value":bv,"empty":true,"borrowed":format!("无{wei}借{borrow_wei}")})
            } else {
                json!({"value":0,"empty":true,"borrowed":null})
            },
        );
    }
    Value::Object(out)
}
fn yhys(v: &Value) -> Value {
    let n = positive(v);
    json!({"yuan":n/129600,"hui":n/10800%12,"nian":n})
}
#[allow(dead_code)]
fn mode(v: &Value) -> &str {
    if s(v) == "gui" {
        "gui"
    } else {
        "ce"
    }
}
fn body(up: &Value, lo: &Value, md: &str) -> Value {
    let (a, b) = (tri_index(up), tri_index(lo));
    let (Some(a), Some(b)) = (a, b) else {
        return Value::Null;
    };
    let bits: [[i64; 3]; 8] = [
        [1, 1, 1],
        [1, 1, 0],
        [1, 0, 1],
        [1, 0, 0],
        [0, 1, 1],
        [0, 1, 0],
        [0, 0, 1],
        [0, 0, 0],
    ];
    let (yin, yang) = if md == "gui" { (112, 128) } else { (24, 36) };
    let sum = |i: usize| {
        bits[i]
            .iter()
            .map(|v| if *v == 1 { yang } else { yin })
            .sum::<i64>()
    };
    json!(sum(a) + sum(b))
}
fn move_no(up: &Value, lo: &Value, dy: &Value, md: &str) -> Value {
    let f = number(dy);
    if f.fract() != 0. || f < 1. || f > 6. {
        return Value::Null;
    }
    let f = f as i64;
    let b = body(up, lo, md);
    let Some(b) = b.as_i64() else {
        return Value::Null;
    };
    let c = &c()["engine"];
    let keys = if md == "gui" {
        "HOUTIAN_NUM"
    } else {
        "XIANTIAN_NUM"
    };
    let Some(g) = c[keys][s(up)].as_i64() else {
        return Value::Null;
    };
    let Some(h) = c[keys][s(lo)].as_i64() else {
        return Value::Null;
    };
    let bottom = f < 4;
    let val = if bottom {
        (h * 10 + f) * b + b + f + g + h
    } else {
        f * 10 * b + g * b + b + f + g + h
    };
    let (yong, ti) = (if bottom { lo } else { up }, if bottom { up } else { lo });
    let formula = if bottom {
        format!("用{h}×10×身{b} + 爻{f}×身{b} + 身{b} + 体{g} + 用{h} + 爻{f}")
    } else {
        format!("爻{f}×10×身{b} + 用{g}×身{b} + 身{b} + 体{h} + 用{g} + 爻{f}")
    };
    json!({"up":up,"lo":lo,"dongYao":f,"mode":md,"body":b,"value":val,
 "yongGua":yong,"tiGua":ti,"yongNum":c[keys][s(yong)],"tiNum":c[keys][s(ti)],
 "xiaDong":bottom,"formula":formula})
}
fn four(whole: &Value, system: &str, opts: &Value) -> Value {
    let bor = borrow(whole);
    let mut rows = Vec::new();
    for wei in ["千", "百", "十", "零"] {
        let mut row = bor[wei].as_object().cloned().unwrap_or_default();
        row.insert("wei".into(), json!(wei));
        if let Some(m) = digit(&bor[wei]["value"], system, opts).as_object() {
            for (k, v) in m {
                row.insert(k.clone(), v.clone());
            }
        }
        rows.push(Value::Object(row));
    }
    json!(rows)
}
fn yan_shu(up: &Value, lo: &Value, dy: &Value, opts: &Value) -> Value {
    let md = if s(&opts["yanshuFa"]) == "gui" {
        "gui"
    } else {
        "ce"
    };
    let mut movement = move_no(up, lo, dy, md);
    if movement.is_null() {
        return Value::Null;
    }
    let parts = split(&movement["value"]);
    let system = match s(&opts["qiguaShu"]) {
        "houtian" => "houtian",
        "jiuchou" => "jiuchou",
        _ => "xiantian",
    };
    let row = four(&parts, system, opts);
    let m = movement.as_object_mut().unwrap();
    m.insert("parts".into(), parts);
    m.insert("siwei".into(), row);
    m.insert("system".into(), json!(system));
    movement
}
fn build_table(mode: &str) -> Value {
    let mut rows = Vec::with_capacity(384);
    for u in GUA {
        for l in GUA {
            for f in 1..=6 {
                let r = move_no(&json!(u), &json!(l), &json!(f), mode);
                if !r.is_null() {
                    rows.push(
                        json!({"up":u,"lo":l,"dongYao":f,"body":r["body"],"value":r["value"]}),
                    );
                }
            }
        }
    }
    json!(rows)
}
fn gua_ce(up: &Value, lo: &Value) -> Value {
    let a = &c()["dading"]["DADING_GUA_CE"][s(up)];
    let b = &c()["dading"]["DADING_GUA_CE"][s(lo)];
    let (Some(x), Some(y)) = (a.as_i64(), b.as_i64()) else {
        return Value::Null;
    };
    json!({"up":up,"lo":lo,"upCe":x,"loCe":y,"value":x+y})
}
fn jiazi(pillars: &Value, table: &Value) -> Value {
    let Some(cols) = pillars.as_array().filter(|a| a.len() == 4) else {
        return Value::Null;
    };
    let tab = if c()["dading"]["LIUSHIJIAZI_DINGSHU"].get(s(table)).is_some() {
        s(table)
    } else {
        "xinyifawei"
    };
    let nums = &c()["dading"]["LIUSHIJIAZI_DINGSHU"][tab]["table"];
    let mut rows = Vec::new();
    let mut sum = 0i64;
    for col in cols {
        let v = &nums[s(col)];
        let Some(n) = v.as_i64() else {
            return Value::Null;
        };
        rows.push(json!({"gz":col,"num":n}));
        sum += n;
    }
    json!({"table":table,"items":rows,"value":sum})
}
fn yy(pillars: &Value) -> Value {
    let Some(cols) = pillars.as_array().filter(|a| a.len() == 4) else {
        return Value::Null;
    };
    let mut rows = Vec::new();
    let mut lao = 0;
    let mut shao = 0;
    for gz in cols {
        let z = s(gz)
            .chars()
            .nth(1)
            .map(|x| x.to_string())
            .unwrap_or_default();
        let kinds = &c()["dading"]["YINYANG_CE"];
        let found = kinds.as_object().and_then(|x| {
            x.iter()
                .find(|(_, values)| {
                    values
                        .as_array()
                        .is_some_and(|v| v.iter().any(|w| s(w) == z))
                })
                .map(|(n, _)| n.clone())
        });
        let Some(kind) = found else {
            return Value::Null;
        };
        if kind.starts_with("老") {
            lao += 1
        } else {
            shao += 1
        }
        rows.push(json!({"gz":gz,"zhi":z,"kind":kind}));
    }
    let sheng = if lao > shao {
        "老胜"
    } else if shao > lao {
        "少胜"
    } else {
        "相等"
    };
    json!({"items":rows,"lao":lao,"shao":shao,"sheng":sheng,
  "value":c()["dading"]["YINYANG_CE_JIA"][sheng],
  "note":if sheng=="相等"{"老少相等，从阳"}else{""}})
}
fn ke(v: &Value) -> Value {
    let items = &c()["dading"]["KE_SUI_SHU"];
    let found = items.as_array().and_then(|a| {
        a.iter().find(|x| {
            x["gan"]
                .as_array()
                .is_some_and(|a| a.iter().any(|g| g == v))
        })
    });
    let Some(x) = found else { return Value::Null };
    json!({"yearGan":v,"gua":x["gua"],"value":x["num"]})
}
fn calc_dading(input: &Value) -> Value {
    let pillars = &input["pillars"];
    let up = &input["up"];
    let lo = &input["lo"];
    let tbl = if s(&input["dadingTable"]).is_empty() {
        json!("xinyifawei")
    } else {
        input["dadingTable"].clone()
    };
    let ce = gua_ce(up, lo);
    let ds = jiazi(pillars, &tbl);
    let yang = yy(pillars);
    let year = s(pillars.get(0).unwrap_or(&Value::Null))
        .chars()
        .next()
        .map(|x| json!(x.to_string()))
        .unwrap_or(Value::Null);
    let ks = ke(&year);
    if [&ce, &ds, &yang, &ks].iter().any(|x| x.is_null()) {
        return Value::Null;
    }
    let value = ce["value"].as_i64().unwrap()
        + ds["value"].as_i64().unwrap()
        + yang["value"].as_i64().unwrap()
        - ks["value"].as_i64().unwrap();
    let parts = split(&json!(value));
    let four = four(&parts, "jiuchou", &json!({}));
    let mut steps = Vec::new();
    let val = |o: &Value| o["value"].as_i64().unwrap();
    steps.push(json!({"label":"卦策数","detail":format!("{} {} + {} {}（单卦之策 = 120 + 先天数×6）",s(up),ce["upCe"],s(lo),ce["loCe"]),"value":ce["value"]}));
    steps.push(json!({"label":"六十甲子天地立成定数",
  "detail":ds["items"].as_array().unwrap().iter().map(|x|format!("{} {}",s(&x["gz"]),x["num"])).collect::<Vec<_>>().join(" + "),
  "value":ds["value"]}));
    let yyitems = yang["items"].as_array().unwrap();
    let ynote = if s(&yang["note"]).is_empty() {
        String::new()
    } else {
        format!("（{}）", s(&yang["note"]))
    };
    steps.push(json!({"label":"四柱阴阳加策",
   "detail":format!("{} → 老{} 少{} → {}{}",yyitems.iter().map(|x|format!("{}{}",s(&x["zhi"]),s(&x["kind"]))).collect::<Vec<_>>().join("·"),
     yang["lao"],yang["shao"],s(&yang["sheng"]),ynote),"value":format!("+{}",val(&yang))}));
    let ks_gua = ks["gua"]
        .as_array()
        .unwrap()
        .iter()
        .map(s)
        .collect::<String>();
    steps.push(json!({"label":"却将克岁数除之",
   "detail":format!("年干 {} → 除 {} {}",s(&ks["yearGan"]),ks_gua,val(&ks)),"value":format!("−{}",val(&ks))}));
    steps.push(json!({"label":"合","detail":format!("{} + {} + {} − {}",val(&ce),val(&ds),val(&yang),val(&ks)),"value":value}));
    let sy = four
        .as_array()
        .unwrap()
        .iter()
        .map(|x| s(&x["gua"]))
        .collect::<String>();
    steps.push(json!({"label":"九畴配卦",
  "detail":format!("千{} 百{} 十{} 零{}（七借巽、十借艮；空位隔位相借）",
     parts["qian"],parts["bai"],parts["shi"],parts["ling"]),"value":sy}));
    json!({"pillars":pillars,"up":up,"lo":lo,"value":value,"parts":parts,"siwei":four,
  "guaCe":ce,"dingShu":ds,"yinYang":yang,"keSui":ks,"steps":steps})
}
pub fn compute(family: &str, method: &str, args: &[Value]) -> Result<Value, String> {
    let null = Value::Null;
    let a = args.first().unwrap_or(&null);
    let b = args.get(1).unwrap_or(&null);
    let d = args.get(2).unwrap_or(&null);
    let o = args.get(3).unwrap_or(&null);
    let default_dading_table=json!("xinyifawei");
    Ok(match (family, method) {
        ("yanshu", "bodyNumber") => body(a, b, if d.is_null() { "ce" } else { s(d) }),
        ("yanshu", "moveNumber") => move_no(a, b, d, if o.is_null() { "ce" } else { s(o) }),
        ("yanshu", "splitYuanHuiYunShi") => split(a),
        ("yanshu", "jiGongOf") => gong(a, if b.is_null() { "ganrou" } else { s(b) }, d),
        ("yanshu", "digitToGua") => digit(a, if b.is_null() { "xiantian" } else { s(b) }, d),
        ("yanshu", "borrowEmptyDigits") => borrow(a),
        ("yanshu", "yuanHuiYunShiOf") => yhys(a),
        ("yanshu", "yanShu") => yan_shu(a, b, d, o),
        ("yanshu", "buildGuiceTable") => build_table(if a.is_null() { "ce" } else { s(a) }),
        ("dading", "guaCeShu") => gua_ce(a, b),
        ("dading", "jiaziDingShu") => jiazi(a, if b.is_null() { &default_dading_table } else { b }),
        ("dading", "yinYangJiaCe") => yy(a),
        ("dading", "keSuiShu") => ke(a),
        ("dading", "calcDading") => calc_dading(a),
        ("qigua", _) => crate::guice_source_qigua::compute(method, args)?,
        _ => return Err("Original guice operation not implemented".into()),
    })
}
pub fn calculate(p: &Value) -> Result<Value, String> {
    let f = p["family"]
        .as_str()
        .ok_or("original Guice family missing")?;
    let m = p["method"]
        .as_str()
        .ok_or("original Guice method missing")?;
    let args = p["args"]
        .as_array()
        .ok_or("original Guice args must be array")?;
    if args.len() > 5 {
        return Err("too many source algorithm arguments".into());
    }
    compute(f, m, args)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn twenty_eight_original_guice_algorithms_6585_exact_js_goldens() {
        let data: Value = serde_json::from_str(include_str!(
            "../test-data/guice-qi-yanshu-dading-original-oracle.json"
        ))
        .unwrap();
        let rows = data["cases"].as_array().unwrap();
        assert_eq!(rows.len(), 6585);
        let mut unique = std::collections::HashSet::new();
        for (i, x) in rows.iter().enumerate() {
            let f = s(&x["family"]);
            let m = s(&x["method"]);
            unique.insert(format!("{f}/{m}"));
            let got = calculate(&json!({"family":f,"method":m,"args":x["args"]}))
                .unwrap_or_else(|e| panic!("Original {i} {f}.{m}: {e}"));
            assert_eq!(
                got, x["expected"],
                "Original Windows JS exact golden {i} {f}.{m}: inputs {}",
                x["args"]
            );
        }
        assert_eq!(unique.len(), 28);
    }
    #[test]
    fn guice_native_rpc_exposes_real_algorithms_but_never_claims_full_original_parity() {
        for p in [
            json!({"family":"qigua","method":"qiGua","args":["time",{"yearZhi":"甲","lunarMonth":3,"lunarDay":8,"hourZhi":"子"}]}),
            json!({"family":"yanshu","method":"yanShu","args":["乾","坤",2,{"yanshuFa":"gui","qiguaShu":"houtian"}]}),
            json!({"family":"dading","method":"calcDading","args":[{"pillars":["丙申","丙申","癸亥","己未"],"up":"乾","lo":"坤"}]}),
        ] {
            let r = crate::universal_backend_rpc(
                "cnyibu/guice-complete-native".into(),
                Some(p.clone()),
            )
            .unwrap();
            assert_eq!(r["ResultCode"], 0);
            assert_eq!(r["completeModuleAvailable"], false);
            assert_eq!(r["Result"], calculate(&p).unwrap());
        }
        assert!(calculate(&json!({"family":"dading","method":"unimplemented","args":[]})).is_err());
    }
}
