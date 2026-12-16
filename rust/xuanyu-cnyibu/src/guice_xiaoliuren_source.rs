//! Actual Rust computation of original Guice 60-year cycles/历史 and XiaoLiuRen
//! three-stage analysis, exact source constants held apart from source output oracles.
use serde_json::{json, Value};
use std::sync::OnceLock;
static DATA: OnceLock<Value> = OnceLock::new();
fn data() -> &'static Value {
    DATA.get_or_init(|| {
        serde_json::from_str(include_str!(
            "../test-data/guice-xiaoliuren-original-source-constants.json"
        ))
        .expect("original source static constants")
    })
}
fn gc() -> &'static Value {
    &data()["constants"]["guice"]
}
fn xc() -> &'static Value {
    &data()["constants"]["xiaoliuren"]
}
fn s(v: &Value) -> &str {
    v.as_str().unwrap_or("")
}
#[allow(dead_code)]
fn strval(v: &Value) -> String {
    if let Some(v) = v.as_str() {
        v.into()
    } else if let Some(n) = v.as_i64() {
        n.to_string()
    } else if v.is_null() {
        String::new()
    } else {
        v.to_string()
    }
}
fn valid_year(v: &Value) -> Option<i64> {
    if v.is_null() || v.is_boolean() || v.as_str() == Some("") {
        return None;
    }
    let n = if let Some(n) = v.as_f64() {
        n
    } else {
        v.as_str()?.trim().parse::<f64>().ok()?
    };
    if n.is_finite() && (n.trunc().abs() < i64::MAX as f64) {
        Some(n.trunc() as i64)
    } else {
        None
    }
}
fn guice_annual_year(year: &Value) -> Value {
    let Some(y) = valid_year(year) else {
        return Value::Null;
    };
    let c = gc();
    let start = c["ZHINIAN_START"].as_i64().unwrap();
    let index = (y - start).rem_euclid(60) as usize;
    let hua = start + (y - start).div_euclid(60) * 60;
    let shi = c["YUN_SHI_CENGJI"]
        .as_array()
        .and_then(|rows| {
            rows.iter().find(|v| {
                s(&v["ceng"]) == "世卦"
                    && y >= v["from"].as_i64().unwrap_or(i64::MAX)
                    && y <= v["to"].as_i64().unwrap_or(i64::MIN)
            })
        })
        .cloned()
        .unwrap_or(Value::Null);
    json!({"year":y,"gua":c["ZHINIAN_SEQ"][index],"index":index,
  "huajia":{"start":hua},"shiGua":shi})
}
fn guice_annual_table(v: Option<&Value>) -> Value {
    let c = gc();
    let start = c["ZHINIAN_START"].as_i64().unwrap();
    let y = v.and_then(valid_year).unwrap_or(start);
    let base = start + (y - start).div_euclid(60) * 60;
    json!(c["ZHINIAN_SEQ"]
        .as_array()
        .unwrap()
        .iter()
        .enumerate()
        .map(|(i, g)| json!({"year":base+i as i64,"gua":g}))
        .collect::<Vec<_>>())
}
fn bi_gua(v: &Value) -> Value {
    gc()["SHIER_BIGUA"]
        .as_array()
        .unwrap()
        .iter()
        .find(|b| b["zhi"] == *v)
        .cloned()
        .unwrap_or(Value::Null)
}
fn guice(method: &str, a: &[Value]) -> Result<Value, String> {
    let v = a.first().unwrap_or(&Value::Null);
    Ok(match method {
        "zhiNianGua" => guice_annual_year(v),
        "zhiNianTable" => guice_annual_table(a.first()),
        "biGuaOf" => bi_gua(v),
        "biGuaTable" => gc()["SHIER_BIGUA"].clone(),
        "yuanHuiYunShi" => gc()["YUAN_HUI_YUN_SHI"].clone(),
        "lishi" => {
            let y = &v["year"];
            let m = &v["monthZhi"];
            json!({"zhiNian":if !(y.is_null()||y==0||y==""){guice_annual_year(y)}else{Value::Null},
    "biGua":if !(m.is_null()||m==""){bi_gua(m)}else{Value::Null},
    "cengji":gc()["YUN_SHI_CENGJI"].clone(),"yhys":gc()["YUAN_HUI_YUN_SHI"].clone()})
        }
        _ => return Err("original Guice history method unsupported".into()),
    })
}
fn relation(a: &Value, b: &Value) -> Value {
    let (a, b) = (s(a), s(b));
    if a.is_empty() || b.is_empty() {
        return Value::Null;
    }
    if a == b {
        return json!("比和");
    }
    let c = xc();
    if s(&c["WUXING_SHENG"][a]) == b {
        return json!("生");
    }
    if s(&c["WUXING_KE"][a]) == b {
        return json!("克");
    }
    if s(&c["WUXING_SHENG"][b]) == a {
        return json!("被生");
    }
    if s(&c["WUXING_KE"][b]) == a {
        return json!("被克");
    }
    Value::Null
}
fn te_li(v: &Value) -> Value {
    let Some(list) = v.as_array() else {
        return json!([]);
    };
    let count = |str_: &str| list.iter().filter(|n| s(n) == str_).count();
    let mut ans = Vec::new();
    let cases = [("留连", "两留连"), ("赤口", "两赤口")];
    for (name, key) in cases {
        if count(name) >= 2 {
            ans.push(json!({"key":key,"text":xc()["TE_LI"][key]}))
        }
    }
    if count("空亡") > 0 {
        ans.push(json!({"key":"空亡","text":xc()["TE_LI"]["空亡"]}))
    }
    json!(ans)
}
fn analyze(v: &Value) -> Value {
    let Some(chuan) = v["chuan"].as_array().filter(|l| l.len() == 3) else {
        return Value::Null;
    };
    let school = s(&v["school"]);
    let c = xc();
    let mut stages = Vec::new();
    for (i, name) in chuan.iter().enumerate() {
        let id = s(name);
        let info = c["DAO_NINE"].get(id).cloned().unwrap_or(Value::Null);
        let yi = c["DAO_YI"].get(id).cloned().unwrap_or(Value::Null);
        stages.push(json!({"pos":i+1,"role":c["STAGE_ROLES"][i],
    "name":name,"info":info,"yi":yi,"tongShenTongYi":school!="dao"&&!yi.is_null()}));
    }
    let mut pairs = Vec::new();
    let mut bai_jie = Vec::new();
    let w = |v: &Value| {
        c["DAO_NINE"]
            .get(s(v))
            .map(|row| row["wuxing"].clone())
            .unwrap_or(Value::Null)
    };
    for (ia, ib) in [(0usize, 1usize), (1, 2)] {
        if school != "dao" {
            break;
        }
        let (a, b) = (&chuan[ia], &chuan[ib]);
        let ea = w(a);
        let eb = w(b);
        let rel = relation(&ea, &eb);
        let mut pair = json!({"a":{"pos":ia+1,"name":a,"wuxing":ea},
    "b":{"pos":ib+1,"name":b,"wuxing":eb},
    "rel":rel,"duan":null,"note":null});
        let na = s(a);
        let nb = s(b);
        let e1 = s(&ea);
        let e2 = s(&eb);
        let ir = ia + 1;
        let jr = ib + 1;
        let rt = match s(&rel) {
            "被生" => {
                pair["duan"] = c["SHENG_WO_DUAN"].clone();
                format!("{nb}{e2}生{na}{e1}({jr}生{ir})")
            }
            "克" => {
                let jhan = ["一", "二", "三"][ib];
                let ihan = ["一", "二", "三"][ia];
                pair["duan"] = json!(format!(
                    "{};第{}阶段为第{}阶段之财",
                    s(&c["WO_KE_DUAN"]),
                    jhan,
                    ihan
                ));
                format!("{na}{e1}克{nb}{e2}({ir}克{jr})")
            }
            "生" => format!("{na}{e1}生{nb}{e2}({ir}生{jr})"),
            "被克" => format!("{nb}{e2}克{na}{e1}({jr}克{ir})"),
            _ => format!("{na}{e1}与{nb}{e2}比和"),
        };
        if !matches!(s(&rel), "被生" | "克") {
            pair["note"] = json!("文档未系断语,仅列生克关系")
        }
        pair["relText"] = json!(rt);
        if s(&rel) == "克" {
            bai_jie.push(json!({"victim":b,"aggressor":a,"bai":c["BAI_JIE"][na]}))
        }
        if s(&rel) == "被克" {
            bai_jie.push(json!({"victim":a,"aggressor":b,"bai":c["BAI_JIE"][nb]}))
        }
        pairs.push(pair);
    }
    let first = &chuan[0];
    let third = &chuan[2];
    let across = json!({"a":{"pos":1,"name":first,"wuxing":w(first)},
  "b":{"pos":3,"name":third,"wuxing":w(third)},
  "rel":if school=="dao"{relation(&w(first),&w(third))}else{Value::Null},
  "note":c["ACROSS_NOTE"]});
    json!({"school":v["school"],"chuan":chuan,"stages":stages,
  "pairs":pairs,"across":across,"teLi":te_li(&json!(chuan)),
  "baiJie":bai_jie,"tongShenNote":if school=="dao"{Value::Null}else{c["TONG_SHEN_NOTE"].clone()}})
}
fn xiaoliuren(method: &str, a: &[Value]) -> Result<Value, String> {
    let v = a.first().unwrap_or(&Value::Null);
    Ok(match method {
        "teLi" => te_li(v),
        "analyze" => analyze(v),
        "qiKe" => {
            let src = crate::jieqi_cnyibu_original::calculate(
                &json!({"family":"xiaoliuren","method":"sanChuan","args":[v]}),
            )?;
            if src.is_null() {
                Value::Null
            } else {
                let mut out = src.as_object().cloned().unwrap();
                out.insert("analysis".into(), analyze(&src));
                Value::Object(out)
            }
        }
        _ => return Err("original XiaoLiuRen interpretive method unsupported".into()),
    })
}
pub fn calculate(p: &Value) -> Result<Value, String> {
    let family = p["family"].as_str().ok_or("original family missing")?;
    let method = p["method"].as_str().ok_or("original method missing")?;
    let args = p["args"].as_array().ok_or("original arguments missing")?;
    if args.len() > 3 {
        return Err("too many original arguments".into());
    }
    match family {
        "guice-lishi" => guice(method, args),
        "xiaoliuren" => xiaoliuren(method, args),
        _ => Err("original other-divination source not implemented".into()),
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn full_original_guice_history_and_xiaoliuren_interpretation() {
        let o: Value = serde_json::from_str(include_str!(
            "../test-data/guice-xiaoliuren-original-source-oracle.json"
        ))
        .unwrap();
        let cases = o["cases"].as_array().unwrap();
        assert_eq!(cases.len(), 2697);
        let mut names = std::collections::HashSet::new();
        for (i, r) in cases.iter().enumerate() {
            let f = r["family"].as_str().unwrap();
            let m = r["method"].as_str().unwrap();
            names.insert(format!("{f}/{m}"));
            let got = calculate(&json!({"family":f,"method":m,"args":r["args"]}))
                .unwrap_or_else(|e| panic!("{i} {f}.{m}: {e}"));
            assert_eq!(
                got, r["expected"],
                "Original Starque source {i} {f}/{m}; args={}",
                r["args"]
            );
        }
        assert_eq!(names.len(), 9);
    }
    #[test]
    fn public_rpc_and_fails_closed_without_fabricated_full_module() {
        for p in [
            json!({"family":"guice-lishi","method":"zhiNianGua","args":[2026]}),
            json!({"family":"xiaoliuren","method":"qiKe","args":[{"m":5,"d":6,"h":7,"school":"dao"}]}),
        ] {
            let response = crate::universal_backend_rpc(
                "cnyibu/interpretation-history".into(),
                Some(p.clone()),
            )
            .unwrap();
            assert_eq!(response["ResultCode"], 0);
            assert_eq!(response["completeModuleAvailable"], false);
            assert_eq!(response["Result"], calculate(&p).unwrap());
        }
        assert!(
            calculate(&json!({"family":"xiaoliuren","method":"unimplemented","args":[]})).is_err()
        )
    }
}
