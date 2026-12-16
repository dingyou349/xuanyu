//! 皇极轨策：原版「断法、三要十应、时方、全盘、十设置」真实 Rust。
use serde_json::{json, Map, Value};
use std::sync::OnceLock;
static TABLES: OnceLock<Value> = OnceLock::new();
fn d() -> &'static Value {
    TABLES
        .get_or_init(|| {
            serde_json::from_str(include_str!(
                "../test-data/guice-full-remainder-original-source-constants.json"
            ))
            .expect("original Guice interpretation source constants")
        })
        .get("data")
        .unwrap()
}
fn s(v: &Value) -> &str {
    v.as_str().unwrap_or("")
}
fn boolval(v: &Value) -> bool {
    match v {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::Number(n) => n.as_f64().unwrap_or(0.) != 0.,
        Value::String(t) => !t.is_empty(),
        _ => true,
    }
}
fn strval(v: &Value) -> String {
    if v.is_null() {
        "".into()
    } else if let Some(v) = v.as_str() {
        v.into()
    } else {
        v.to_string()
    }
}
fn tri(v: &Value) -> bool {
    d()["guas"]
        .as_array()
        .unwrap()
        .iter()
        .any(|x| x["name"] == *v)
}
fn elem(v: &Value) -> Value {
    d()["guas"]
        .as_array()
        .unwrap()
        .iter()
        .find(|x| x["name"] == *v)
        .map(|x| x["elem"].clone())
        .unwrap_or(Value::Null)
}
fn has_cycle(map: &Value, from: &Value, to: &Value) -> bool {
    map[s(from)] == *to && !from.is_null()
}
fn gua_method(method: &str, args: Vec<Value>) -> Value {
    crate::jieqi_cnyibu_original::calculate(&json!({"family":"guice","method":method,"args":args}))
        .unwrap_or(Value::Null)
}
fn whole(up: &Value, lo: &Value, dy: &Value) -> Value {
    gua_method("guaBianAll", vec![up.clone(), lo.clone(), dy.clone()])
}
fn huyong(up: &Value, lo: &Value, dy: &Value) -> Value {
    let all = whole(up, lo, dy);
    if all.is_null() {
        Value::Null
    } else {
        all["hu"].clone()
    }
}
fn ty(ti: &Value, yong: &Value) -> Value {
    let t = elem(ti);
    let y = elem(yong);
    if t.is_null() || y.is_null() {
        return Value::Null;
    }
    let key = if t == y {
        "比和"
    } else if has_cycle(&d()["WUXING_SHENG"], &y, &t) {
        "用生体"
    } else if has_cycle(&d()["WUXING_KE"], &t, &y) {
        "体克用"
    } else if has_cycle(&d()["WUXING_SHENG"], &t, &y) {
        "体生用"
    } else if has_cycle(&d()["WUXING_KE"], &y, &t) {
        "用克体"
    } else {
        "比和"
    };
    let mut o = d()["TIYONG_SHENGKE"][key]
        .as_object()
        .cloned()
        .unwrap_or_default();
    for (k, v) in json!({"tiGua":ti,"yongGua":yong,"tiElem":t,"yongElem":y,"key":key})
        .as_object()
        .unwrap()
    {
        o.insert(k.clone(), v.clone());
    }
    Value::Object(o)
}
fn guaqi(g: &Value, m: &Value) -> Value {
    if !tri(g) || !boolval(m) {
        return Value::Null;
    }
    let z = s(m);
    let season = if ["辰", "戌", "丑", "未"].contains(&z) {
        "四季"
    } else if ["寅", "卯"].contains(&z) {
        "春"
    } else if ["巳", "午"].contains(&z) {
        "夏"
    } else if ["申", "酉"].contains(&z) {
        "秋"
    } else if ["亥", "子"].contains(&z) {
        "冬"
    } else {
        ""
    };
    if season.is_empty() {
        return json!({"gua":g,"monthZhi":m,"qi":"平","jie":null});
    }
    let includes = |section: &str| {
        d()[section][season]
            .as_array()
            .is_some_and(|v| v.iter().any(|x| x == g))
    };
    let qi = if includes("GUA_QI_WANG") {
        "旺"
    } else if includes("GUA_QI_SHUAI") {
        "衰"
    } else {
        "平"
    };
    json!({"gua":g,"monthZhi":m,"jie":season,"qi":qi})
}
fn overlay(row: &mut Map<String, Value>, v: &Value) {
    if let Some(m) = v.as_object() {
        for (k, v) in m {
            row.insert(k.clone(), v.clone());
        }
    }
}
fn qing(up: &Value, lo: &Value, dy: &Value) -> Value {
    let h = huyong(up, lo, dy);
    let all = whole(up, lo, dy);
    if h.is_null() || all.is_null() {
        return Value::Null;
    }
    let ti = &h["tiGua"];
    let bianti = if s(&h["tiZai"]) == "up" {
        &all["bian"]["up"]
    } else {
        &all["bian"]["lo"]
    };
    let names = [&h["yongGua"], &h["yongHu"], bianti];
    let mut rows = Vec::new();
    for (i, name) in names.iter().enumerate() {
        let mut o = d()["TIYONG_QINGZHONG"][i].as_object().cloned().unwrap();
        o.insert("gua".into(), (*name).clone());
        overlay(&mut o, &ty(ti, name));
        rows.push(Value::Object(o));
    }
    let key = s(&rows[2]["key"]);
    let final_msg = if key == "用克体" {
        "变卦克体 —— 未后不吉"
    } else if key == "用生体" || key == "比和" {
        "变生体或比和 —— 临终吉利"
    } else {
        "变卦无克无生 —— 终无大碍"
    };
    json!({"tiGua":ti,"rows":rows,"zhongYing":final_msg})
}
fn siwei(v: &Value) -> Value {
    let Some(arr) = v.as_array().filter(|a| a.len() == 4) else {
        return Value::Null;
    };
    let mut out = Vec::new();
    for i in 0..4 {
        for j in i + 1..4 {
            let a = &arr[i];
            let b = &arr[j];
            if !boolval(&a["gua"]) || !boolval(&b["gua"]) {
                continue;
            }
            let ea = elem(&a["gua"]);
            let eb = elem(&b["gua"]);
            let rel = if ea == eb {
                "比和".to_string()
            } else if has_cycle(&d()["WUXING_SHENG"], &ea, &eb) {
                format!("{}生{}", s(&a["wei"]), s(&b["wei"]))
            } else if has_cycle(&d()["WUXING_SHENG"], &eb, &ea) {
                format!("{}生{}", s(&b["wei"]), s(&a["wei"]))
            } else if has_cycle(&d()["WUXING_KE"], &ea, &eb) {
                format!("{}克{}", s(&a["wei"]), s(&b["wei"]))
            } else if has_cycle(&d()["WUXING_KE"], &eb, &ea) {
                format!("{}克{}", s(&b["wei"]), s(&a["wei"]))
            } else {
                "无涉".to_string()
            };
            out.push(json!({"a":a["wei"],"b":b["wei"],"aGua":a["gua"],"bGua":b["gua"],"aElem":ea,"bElem":eb,"rel":rel}));
        }
    }
    json!(out)
}
fn empty(v: &Value) -> Value {
    let Some(arr) = v.as_array() else {
        return Value::Null;
    };
    let xs = arr
        .iter()
        .filter(|x| boolval(&x["empty"]))
        .collect::<Vec<_>>();
    let rows = xs
        .iter()
        .map(|x| {
            let xiang = d()["SIWEI_XIANG"]
                .as_array()
                .unwrap()
                .iter()
                .find(|row| row["wei"] == x["wei"]);
            json!({"wei":x["wei"],"borrowed":x.get("borrowed").cloned().unwrap_or(Value::Null),
   "xiang":xiang.map(|x|x["xiang"].clone()).unwrap_or(json!("")),
   "ren":xiang.map(|x|x["ren"].clone()).unwrap_or(json!(""))})
        })
        .collect::<Vec<_>>();
    let count = xs.len();
    json!({"count":count,"items":rows,"quan":if count==0{"四位皆实，数全".to_string()}
  else if count==4{"四位皆空".to_string()}else{format!("{count} 位空缺")}})
}
fn zhu(up: &Value, lo: &Value, dy: &Value) -> Value {
    let h = huyong(up, lo, dy);
    let all = whole(up, lo, dy);
    if h.is_null() || all.is_null() {
        return Value::Null;
    }
    let bian_ti = if s(&h["tiZai"]) == "up" {
        &all["bian"]["up"]
    } else {
        &all["bian"]["lo"]
    };
    let bian_yong = if s(&h["tiZai"]) == "up" {
        &all["bian"]["lo"]
    } else {
        &all["bian"]["up"]
    };
    let grs = [
        ("本之体", &h["tiGua"]),
        ("体互", &h["tiHu"]),
        ("变之体", bian_ti),
    ];
    let gro = [
        ("本之用", &h["yongGua"]),
        ("用互", &h["yongHu"]),
        ("变之用", bian_yong),
    ];
    let join = |items: &[(&str, &Value)]| -> (Vec<Value>, i64) {
        let mut sum = 0;
        let vec = items
            .iter()
            .map(|(label, g)| {
                let index = crate::guice_source_engine::GUA
                    .iter()
                    .position(|x| *x == s(g))
                    .map(|v| v + 1);
                let num = index.map(|v| v as i64).unwrap_or(0);
                sum += num;
                if index.is_some() {
                    json!({"label":label,"gua":g,"num":num})
                } else {
                    json!({"label":label,"gua":g})
                }
            })
            .collect::<Vec<_>>();
        (vec, sum)
    };
    let (a, x) = join(&grs);
    let (b, y) = join(&gro);
    json!({"zhu":a,"zhuSuan":x,"ke":b,"keSuan":y,
  "sheng":if x>y{"主算胜"}else if y>x{"客算胜"}else{"主客相当"},
  "ze":"多算胜、少算负"})
}
fn duan(p: &Value) -> Value {
    let up = &p["up"];
    let lo = &p["lo"];
    let dy = &p["dongYao"];
    if !tri(up) || !tri(lo) {
        return Value::Null;
    }
    let h = huyong(up, lo, dy);
    if h.is_null() {
        return Value::Null;
    }
    let have = p.get("siwei").filter(|x| boolval(x));
    json!({"tiYong":ty(&h["tiGua"],&h["yongGua"]),
  "qingZhong":qing(up,lo,dy),
  "guaQi":{"ti":guaqi(&h["tiGua"],&p["monthZhi"]),"yong":guaqi(&h["yongGua"],&p["monthZhi"])},
  "zhuKe":zhu(up,lo,dy),
  "siweiShengKe":have.map(|x|siwei(x)).unwrap_or(Value::Null),
  "kongQue":have.map(|x|empty(x)).unwrap_or(Value::Null),
  "zhenShengZhenKe":d()["ZHEN_SHENG_ZHEN_KE"],"zhenZe":d()["ZHEN_SHENG_ZHEN_KE_ZE"],
  "dongJing":d()["DONG_JING_ZE"]})
}
fn auto(up: &Value, lo: &Value, dy: &Value) -> Value {
    let h = huyong(up, lo, dy);
    let all = whole(up, lo, dy);
    if h.is_null() || all.is_null() {
        return Value::Null;
    }
    let other = if s(&h["tiZai"]) == "up" {
        &all["bian"]["lo"]
    } else {
        &all["bian"]["up"]
    };
    let mk = |g: &Value| {
        let mut m = ty(&h["tiGua"], g).as_object().cloned().unwrap_or_default();
        m.insert("gua".into(), g.clone());
        Value::Object(m)
    };
    json!({"zheng":mk(&h["yongGua"]),"hu":mk(&h["yongHu"]),"bian":mk(other),"tiGua":h["tiGua"]})
}
fn shiying(p: &Value) -> Value {
    let set = if d()["SHIYING_SETS"].get(s(&p["set"])).is_some() {
        s(&p["set"])
    } else {
        "xinyifawei"
    };
    let template = &d()["SHIYING_SETS"][set];
    let auto = auto(&p["up"], &p["lo"], &p["dongYao"]);
    let inps = &p["inputs"];
    let rows = template["items"]
        .as_array()
        .unwrap()
        .iter()
        .map(|row| {
            let mut o = row.as_object().unwrap().clone();
            let k = s(&row["key"]);
            if boolval(&row["auto"]) && !auto.is_null() {
                let v = &auto[k];
                if !v.is_null() {
                    o.insert("gua".into(), v["gua"].clone());
                    o.insert("key2".into(), v["key"].clone());
                    o.insert("duan".into(), v["duan"].clone());
                    o.insert("from".into(), json!("卦自出"));
                } else {
                    o.insert("from".into(), json!("卦自出"));
                    o.insert("missing".into(), json!(true));
                }
            } else if boolval(&inps[k]) {
                o.insert("value".into(), inps[k].clone());
                o.insert("from".into(), json!("所录"));
            } else {
                o.insert("from".into(), json!("所录"));
                o.insert("missing".into(), json!(true));
                o.insert(
                    "note".into(),
                    json!("未录 —— 此应须据所见所闻而录，机不能代"),
                );
            }
            Value::Object(o)
        })
        .collect::<Vec<_>>();
    let count = rows.iter().filter(|r| !boolval(&r["missing"])).count();
    json!({"set":p.get("set").filter(|x|!x.is_null()).unwrap_or(&json!("xinyifawei")),
  "label":template["label"],"note":template.get("note").cloned().unwrap_or(json!("")),
  "tiGua":if auto.is_null(){Value::Null}else{auto["tiGua"].clone()},
  "items":rows,"recorded":count,"total":template["items"].as_array().unwrap().len()})
}
fn fang(ti: &Value, key: &Value) -> Value {
    let f = d()["FANG_WEI"]
        .as_array()
        .unwrap()
        .iter()
        .find(|x| x["key"] == *key);
    let Some(f) = f else { return Value::Null };
    if !boolval(ti) {
        return Value::Null;
    }
    let r = ty(ti, &f["gua"]);
    if r.is_null() {
        return Value::Null;
    }
    json!({"fang":f["label"],"gua":f["gua"],"ti":ti,"key":r["key"],"duan":r["duan"],"ji":r["ji"]})
}
fn shifang(p: &Value) -> Value {
    if s(&p["shuXi"]) == "meihua" {
        return Value::Null;
    }
    let valid = d()["FANG_WEI"]
        .as_array()
        .unwrap()
        .iter()
        .any(|x| x["key"] == p["fangKey"]);
    json!({"ying":fang(&p["tiGua"],&p["fangKey"]),"fangMissing":!valid,
  "shenSha":if boolval(&p["shenSha"]){
    json!({"names":d()["SHI_FANG_SHEN_SHA_NAMES"],"missing":true,
      "note":"古籍只出其名目与一则占例，其表载于另一辑本 —— 取法无从复原，本轮标缺不臆补"})
  }else{Value::Null}})
}
fn defaults() -> Value {
    d()["DEFAULT_GUICE_SETTINGS"].clone()
}
fn settings(raw: &Value) -> Value {
    let mut out = defaults();
    if let Some(m) = raw.as_object() {
        for (k, v) in m {
            out[k] = v.clone();
        }
    }
    let valid = |k: &str, v: &Value| -> bool {
        d()["GUICE_PRESETS"].get(s(v)).is_some() || k == "school" && s(v) == "custom"
    };
    if !valid("school", &out["school"]) {
        out["school"] = json!("default")
    }
    if !d()["QIGUA_FA_INPUTS"].get(s(&out["qiguaFa"])).is_some() {
        out["qiguaFa"] = json!("time")
    }
    if !["ce", "gui"].contains(&s(&out["yanshuFa"])) {
        out["yanshuFa"] = json!("ce")
    }
    if !["xiantian", "houtian", "jiuchou"].contains(&s(&out["qiguaShu"])) {
        out["qiguaShu"] = json!("xiantian")
    }
    if !["ganrou", "wuGen", "wuKun"].contains(&s(&out["jiGongMode"])) {
        out["jiGongMode"] = json!("ganrou")
    }
    if !["zhouyi", "meihua"].contains(&s(&out["shuXi"])) {
        out["shuXi"] = json!("zhouyi")
    }
    if !["xinyifawei", "dading"].contains(&s(&out["dadingTable"])) {
        out["dadingTable"] = json!("xinyifawei")
    }
    if d()["SHIYING_SETS"].get(s(&out["shiyingSet"])).is_none() {
        out["shiyingSet"] = json!("xinyifawei")
    }
    out.as_object_mut().unwrap().remove("addHour");
    if s(&out["shuXi"]) == "meihua" {
        out["shenSha"] = json!(false);
        out["shiFang"] = json!(false);
    }
    out
}
fn preset(k: &Value, current: &Value) -> Value {
    let name = if d()["GUICE_PRESETS"].get(s(k)).is_some() {
        s(k)
    } else {
        "default"
    };
    let mut out = defaults();
    overlay(
        out.as_object_mut().unwrap(),
        &d()["GUICE_PRESETS"][name]["overrides"],
    );
    out["school"] = json!(strval(k));
    if let Some(method) = current.get("qiguaFa") {
        out["qiguaFa"] = method.clone();
    }
    out
}
fn same_as_preset(settings: &Value, school: &Value) -> bool {
    let expected = preset(school, &Value::Null);
    d()["DEFAULT_GUICE_SETTINGS"]
        .as_object()
        .unwrap()
        .keys()
        .filter(|key| !matches!(key.as_str(), "school" | "qiguaFa"))
        .all(|key| settings[key] == expected[key])
}
fn setoption(p: &Value, k: &Value, v: &Value) -> Value {
    let mut out = settings(p);
    out[s(k)] = v.clone();
    if s(k) == "shuXi" && s(v) == "meihua" {
        out["shenSha"] = json!(false);
        out["shiFang"] = json!(false);
    }
    if out["school"] != "custom" && boolval(&out["school"]) && !same_as_preset(&out, &out["school"])
    {
        out["schoolBase"] = out["school"].clone();
        out["school"] = json!("custom");
    }
    if out["school"] == "custom" {
        let base = &out["schoolBase"];
        if d()["GUICE_PRESETS"].get(s(base)).is_some() && same_as_preset(&out, base) {
            out["school"] = base.clone();
            out.as_object_mut().unwrap().remove("schoolBase");
        }
    }
    out
}
fn needs(v: &Value) -> Value {
    let ss = settings(v);
    let mei = s(&ss["shuXi"]) == "meihua";
    let z = s(&ss["qiguaFa"]) == "zhangchi";
    json!({"jiGong":s(&ss["qiguaShu"])=="houtian","shenSha":!mei,"shiFang":!mei,"addHour":!z,
  "dading":s(&ss["qiguaShu"])=="jiuchou"||s(&ss["school"])=="dading",
  "disabled":{"shenSha":if mei{json!("梅花不用神煞")}else{Value::Null},
    "shiFang":if mei{json!("梅花不用时方")}else{Value::Null},
    "addHour":if z{json!("丈尺占本不加时")}else{Value::Null}}})
}
fn optionskey(v: &Value) -> Value {
    let st = settings(v);
    let txt = [
        "school",
        "qiguaFa",
        "yanshuFa",
        "jiGongMode",
        "qiguaShu",
        "shenSha",
        "shiFang",
        "shuXi",
        "dadingTable",
        "shiyingSet",
    ]
    .iter()
    .map(|k| match &st[*k] {
        Value::Bool(b) => b.to_string(),
        x => strval(x),
    })
    .collect::<Vec<_>>()
    .join(",");
    json!(txt)
}
fn qigua_inputs(v: &Value) -> Value {
    d()["QIGUA_FA_INPUTS"]
        .get(s(v))
        .cloned()
        .unwrap_or(json!([]))
}
fn gua64name(v: &Value) -> Value {
    let Some(_arr) = v.as_array().filter(|a| a.len() == 6) else {
        return Value::Null;
    };
    d()["Gua64"]
        .as_array()
        .unwrap()
        .iter()
        .find(|x| x["value"] == *v)
        .map(|x| x["name"].clone())
        .unwrap_or(Value::Null)
}
fn pan(p: &Value) -> Value {
    let cfg = settings(&p["settings"]);
    let gua = &p["gua"];
    let up = &gua["up"];
    let lo = &gua["lo"];
    let dy = &gua["dongYao"];
    if !boolval(up) || !boolval(lo) || !boolval(dy) {
        return Value::Null;
    }
    let ctx = if p["ctx"].is_null() {
        json!({})
    } else {
        p["ctx"].clone()
    };
    let inp = if p["shiyingInputs"].is_null() {
        json!({})
    } else {
        p["shiyingInputs"].clone()
    };
    let yan = crate::guice_source_engine::compute(
        "yanshu",
        "yanShu",
        &[up.clone(), lo.clone(), dy.clone(), {
            let mut v = cfg.clone();
            v["dayGan"] = ctx["dayGan"].clone();
            v
        }],
    )
    .unwrap_or(Value::Null);
    if yan.is_null() {
        return Value::Null;
    }
    let bian = whole(up, lo, dy);
    let df = duan(
        &json!({"up":up,"lo":lo,"dongYao":dy,"monthZhi":ctx["monthZhi"],"siwei":yan["siwei"]}),
    );
    let ying = shiying(&json!({"up":up,"lo":lo,"dongYao":dy,"set":cfg["shiyingSet"],"inputs":inp}));
    let history =
        crate::guice_xiaoliuren_source::calculate(&json!({"family":"guice-lishi","method":"lishi",
  "args":[{"year":ctx["year"],"monthZhi":ctx["monthZhi"]}]}))
        .unwrap_or(Value::Null);
    let sf = if boolval(&cfg["shiFang"]) {
        shifang(&json!({"tiGua":df["tiYong"]["tiGua"],
  "fangKey":ctx["fangKey"],"shuXi":cfg["shuXi"],"shenSha":cfg["shenSha"]}))
    } else {
        Value::Null
    };
    let can_dading = s(&cfg["qiguaShu"]) == "jiuchou" || s(&cfg["school"]) == "dading";
    let dg = if can_dading && ctx["pillars"].as_array().is_some_and(|r| r.len() == 4) {
        crate::guice_source_engine::compute(
            "dading",
            "calcDading",
            &[json!({"pillars":ctx["pillars"],
   "up":up,"lo":lo,"dadingTable":cfg["dadingTable"]})],
        )
        .unwrap_or(Value::Null)
    } else {
        Value::Null
    };
    let mut g = Map::new();
    for k in ["up", "lo", "dongYao"] {
        g.insert(k.into(), gua[k].clone());
    }
    g.insert("fa".into(), gua.get("fa").cloned().unwrap_or(Value::Null));
    g.insert(
        "steps".into(),
        gua.get("steps").cloned().unwrap_or(json!([])),
    );
    g.insert("name".into(), gua64name(&bian["ben"]["lines"]));
    json!({"module":"guice","gua":Value::Object(g),
  "bianName":gua64name(&bian["bian"]["lines"]),
  "yan":yan,"bian":bian,"duan":df,"ying":ying,"lishi":history,
  "dading":dg,"shiFang":sf,"settings":cfg,"ctx":ctx,
  "askEvent":if boolval(&ctx["askEvent"]){ctx["askEvent"].clone()}else{json!("")}})
}
pub fn calculate(p: &Value) -> Result<Value, String> {
    let family = p["family"].as_str().ok_or("Guice source family missing")?;
    let method = p["method"].as_str().ok_or("Guice source method missing")?;
    let args = p["args"].as_array().ok_or("Guice source args must array")?;
    let null = Value::Null;
    let a = args.first().unwrap_or(&null);
    let b = args.get(1).unwrap_or(&null);
    let cc = args.get(2).unwrap_or(&null);
    if args.len() > 4 {
        return Err("Guice source original args excessive".into());
    }
    Ok(match (family, method) {
        ("duanfa", "tiYongShengKe") => ty(a, b),
        ("duanfa", "guaQi") => guaqi(a, b),
        ("duanfa", "qingZhongCiXu") => qing(a, b, cc),
        ("duanfa", "siweiShengKe") => siwei(a),
        ("duanfa", "shuQuanKongQue") => empty(a),
        ("duanfa", "zhuKeSuan") => zhu(a, b, cc),
        ("duanfa", "duanfa") => duan(a),
        ("shiying", "autoYing") => auto(a, b, cc),
        ("shiying", "shiYing") => shiying(a),
        ("shifang", "fangYing") => fang(a, b),
        ("shifang", "shiFang") => shifang(a),
        ("pan", "buildGuicePan") => pan(a),
        ("settings", "schoolNeeds") => needs(a),
        ("settings", "applyPreset") => preset(a, b),
        ("settings", "setOption") => setoption(a, b, cc),
        ("settings", "normalizeGuiceSettings") => settings(a),
        ("settings", "getGuiceOptionsKey") => optionskey(a),
        ("settings", "qiguaFaInputs") => qigua_inputs(a),
        ("snapshot", "buildGuiceSnapshotText") => crate::guice_full_snapshot::snapshot(a, b),
        _ => return Err("original Guice full method not ported".into()),
    })
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn every_original_guice_interpretation_pan_and_settings_full_js_oracle() {
        let oracle: Value = serde_json::from_str(include_str!(
            "../test-data/guice-full-remainder-original-source-oracle.json"
        ))
        .unwrap();
        let cases = oracle["cases"].as_array().unwrap();
        let current: Value =
            serde_json::from_str(include_str!("../test-data/guice-school-presets-v315.json"))
                .unwrap();
        let mut school_bases = std::collections::BTreeMap::new();
        for (school, indices) in current["addedSchoolBase"].as_object().unwrap() {
            for i in indices.as_array().unwrap() {
                assert!(school_bases
                    .insert(i.as_u64().unwrap() as usize, school)
                    .is_none());
            }
        }
        assert_eq!(
            school_bases.len(),
            current["updated"].as_u64().unwrap() as usize
        );
        assert_eq!(cases.len(), 6749);
        let mut methods = std::collections::HashSet::new();
        for (i, row) in cases.iter().enumerate() {
            let (f, m) = (s(&row["family"]), s(&row["method"]));
            methods.insert(format!("{f}/{m}"));
            let got = calculate(&json!({"family":f,"method":m,"args":row["args"]}))
                .unwrap_or_else(|e| panic!("source {f}/{m} #{i}: {e}"));
            let mut expected = row["expected"].clone();
            if let Some(school) = school_bases.remove(&i) {
                assert_eq!((f, m), ("settings", "setOption"));
                assert!(expected.get("schoolBase").is_none());
                expected["schoolBase"] = json!(school);
            }
            assert_eq!(
                got, expected,
                "real Windows Guice goldens at {f}/{m} case {i} args={}",
                row["args"]
            );
        }
        assert!(school_bases.is_empty());
        assert_eq!(methods.len(), 19);
        for scenario in current["transitions"].as_array().unwrap() {
            let mut settings = scenario["start"].clone();
            let edits = scenario["edits"].as_array().unwrap();
            let states = scenario["states"].as_array().unwrap();
            assert_eq!(edits.len(), states.len());
            for (edit, expected) in edits.iter().zip(states) {
                settings = calculate(&json!({
                    "family": "settings",
                    "method": "setOption",
                    "args": [settings, edit[0], edit[1]]
                }))
                .unwrap();
                assert_eq!(&settings, expected, "{}", scenario["id"]);
            }
        }
    }
    #[test]
    fn real_full_pan_rpc_and_reject_unknown_operations() {
        let p = json!({"family":"pan","method":"buildGuicePan","args":[{
   "gua":{"up":"乾","lo":"坤","dongYao":2,"fa":"time"},
   "ctx":{"monthZhi":"子","year":2026,"pillars":["丙申","丙申","癸亥","己未"],"askEvent":"问事业"},
   "settings":{"school":"dading","qiguaShu":"jiuchou"}}]});
        let r =
            crate::universal_backend_rpc("cnyibu/guice-full-pan-native".into(), Some(p.clone()))
                .unwrap();
        assert_eq!(r["ResultCode"], 0);
        assert_eq!(r["Result"], calculate(&p).unwrap());
        assert_eq!(r["completeModuleAvailable"], false);
        assert!(calculate(&json!({"family":"pan","method":"missing","args":[]})).is_err())
    }
}
