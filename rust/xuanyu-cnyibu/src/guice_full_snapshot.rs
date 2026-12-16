//! 皇极轨策 AI 快照：逐段逐表复刻星阙原版 guiceSnapshot.js，且只消费原生排盘。
use serde_json::{json, Value};
fn s(v: &Value) -> String {
    match v {
        Value::Null => String::new(),
        Value::String(x) => x.clone(),
        _ => v.to_string(),
    }
}
fn field(v: &Value) -> String {
    let x = s(v);
    if x.is_empty() {
        "—".into()
    } else {
        x
    }
}
fn txt(v: &Value) -> String {
    if v.is_null() {
        "undefined".into()
    } else {
        s(v)
    }
}
fn bool_(v: &Value) -> bool {
    match v {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::String(s) => !s.is_empty(),
        Value::Number(n) => n.as_i64() != Some(0),
        _ => true,
    }
}
fn rows(head: &[&str], rows: Vec<Vec<String>>) -> Vec<String> {
    let mut out = Vec::with_capacity(rows.len() + 2);
    out.push(format!("| {} |", head.join(" | ")));
    out.push(format!(
        "| {} |",
        head.iter().map(|_| "---").collect::<Vec<_>>().join(" | ")
    ));
    for row in rows {
        out.push(format!(
            "| {} |",
            row.iter()
                .map(|x| if x.is_empty() { "—" } else { x })
                .collect::<Vec<_>>()
                .join(" | ")
        ))
    }
    out
}
fn table(heading: &str, heads: &[&str], data: Vec<Vec<String>>) -> String {
    format!("[{heading}]\n{}", rows(heads, data).join("\n"))
}
fn entry(label: &str, x: String) -> Vec<String> {
    vec![label.into(), x]
}
fn val(v: &Value, key: &str) -> String {
    s(&v[key])
}
fn elems(v: &Value) -> Vec<Value> {
    v.as_array().cloned().unwrap_or_default()
}
fn school_label(v: &Value) -> String {
    match v.as_str().unwrap_or("") {
        "default" => "通用（周易数）".into(),
        "meihua" => "梅花".into(),
        "zhouyishu" => "周易数".into(),
        "dading" => "大定".into(),
        "custom" => "自定义".into(),
        k => k.into(),
    }
}
pub fn snapshot(p: &Value, opt: &Value) -> Value {
    if p.is_null() || p["gua"].is_null() {
        return json!("");
    }
    let (gua, yan, bian, duan, ying, hist, dd, setting) = (
        &p["gua"],
        &p["yan"],
        &p["bian"],
        &p["duan"],
        &p["ying"],
        &p["lishi"],
        &p["dading"],
        &p["settings"],
    );
    let fang = &p["shiFang"];
    let default_name = format!("{}上{}下", val(gua, "up"), val(gua, "lo"));
    let gua_name = if bool_(&gua["name"]) {
        s(&gua["name"])
    } else {
        default_name
    };
    let ben = format!("{gua_name}　{} 爻动", txt(&gua["dongYao"]));
    let (ti, yong) = (&duan["tiYong"]["tiGua"], &duan["tiYong"]["yongGua"]);
    let ty = if bool_(&duan["tiYong"]) {
        format!(
            "体 {}／用 {} —— {}：{}",
            s(ti),
            s(yong),
            val(&duan["tiYong"], "key"),
            val(&duan["tiYong"], "duan")
        )
    } else {
        "—".into()
    };
    let school = school_label(&setting["school"]);
    let mut out = Vec::new();
    out.push(table(
        "占事直断",
        &["项", "值"],
        vec![
            entry(
                "占事",
                if bool_(&p["askEvent"]) {
                    s(&p["askEvent"])
                } else {
                    "（未录）".into()
                },
            ),
            entry("起卦法", field(&gua["fa"])),
            entry("本卦", ben),
            entry("变卦", field(&p["bianName"])),
            entry("体用", ty),
            entry(
                "演数",
                format!(
                    "{} {}",
                    if val(setting, "yanshuFa") == "gui" {
                        "轨数"
                    } else {
                        "策数"
                    },
                    txt(&yan["value"])
                ),
            ),
            entry("流派", school),
        ],
    ));
    if gua["steps"].as_array().is_some_and(|x| !x.is_empty()) {
        let mut rs = Vec::new();
        for l in elems(&opt["timeLines"]) {
            rs.push(s(&l))
        }
        rs.extend(rows(
            &["步骤", "依据", "所得"],
            elems(&gua["steps"])
                .iter()
                .map(|l| vec![val(l, "label"), field(&l["detail"]), field(&l["value"])])
                .collect(),
        ));
        out.push(format!("[起卦]\n{}", rs.join("\n")));
    }
    out.push(table(
        "演数",
        &["项", "值"],
        vec![
            entry("身数", txt(&yan["body"])),
            entry("算式", txt(&yan["formula"])),
            entry("所得", txt(&yan["value"])),
            entry(
                "除万取四位",
                format!(
                    "千{} 百{} 十{} 零{}",
                    txt(&yan["parts"]["qian"]),
                    txt(&yan["parts"]["bai"]),
                    txt(&yan["parts"]["shi"]),
                    txt(&yan["parts"]["ling"])
                ),
            ),
        ],
    ));
    out.push(table(
        "四位",
        &["位", "数", "卦", "取象", "借"],
        elems(&yan["siwei"])
            .iter()
            .map(|x| {
                let borrow = ["borrowed", "guaBorrow"]
                    .iter()
                    .filter_map(|k| if bool_(&x[*k]) { Some(s(&x[*k])) } else { None })
                    .collect::<Vec<_>>()
                    .join("／");
                vec![
                    val(x, "wei"),
                    txt(&x["value"]),
                    field(&x["gua"]),
                    if bool_(&x["wuxing"]) {
                        s(&x["wuxing"])
                    } else {
                        String::new()
                    },
                    borrow,
                ]
            })
            .collect(),
    ));
    if bool_(&bian["hu"]) {
        let mut m = vec![
            entry(
                "本卦",
                if bool_(&gua["name"]) {
                    s(&gua["name"])
                } else {
                    format!("{}／{}", val(gua, "up"), val(gua, "lo"))
                },
            ),
            entry("体卦", field(&bian["hu"]["tiGua"])),
            entry("用卦", field(&bian["hu"]["yongGua"])),
            entry("体互", field(&bian["hu"]["tiHu"])),
            entry("用互", field(&bian["hu"]["yongHu"])),
        ];
        if bool_(&bian["hu"]["fromBian"]) {
            m.push(entry("互之所出", "乾坤无互，互其变卦".into()))
        }
        m.push(entry(
            "变卦",
            if bool_(&p["bianName"]) {
                s(&p["bianName"])
            } else {
                format!("{}／{}", val(&bian["bian"], "up"), val(&bian["bian"], "lo"))
            },
        ));
        m.push(entry(
            "错卦",
            format!("{}／{}", val(&bian["cuo"], "up"), val(&bian["cuo"], "lo")),
        ));
        m.push(entry(
            "综卦",
            format!("{}／{}", val(&bian["zong"], "up"), val(&bian["zong"], "lo")),
        ));
        out.push(table("卦变", &["项", "卦"], m));
    }
    if bool_(duan) {
        let mut r = Vec::new();
        for x in elems(&duan["qingZhong"]["rows"]) {
            r.push(vec![
                format!("{}（{}）", val(&x, "label"), val(&x, "ying")),
                field(&x["gua"]),
                field(&x["key"]),
                field(&x["duan"]),
            ]);
        }
        if bool_(&duan["qingZhong"]) {
            r.push(vec![
                "终应".into(),
                "—".into(),
                "—".into(),
                field(&duan["qingZhong"]["zhongYing"]),
            ])
        }
        for (label, row) in [
            ("体卦之气", &duan["guaQi"]["ti"]),
            ("用卦之气", &duan["guaQi"]["yong"]),
        ] {
            if bool_(row) {
                r.push(vec![
                    label.into(),
                    field(&row["gua"]),
                    field(&row["qi"]),
                    val(row, "jie"),
                ]);
            }
        }
        if bool_(&duan["zhuKe"]) {
            let z = &duan["zhuKe"];
            r.push(vec![
                "主算／客算".into(),
                format!("{}／{}", txt(&z["zhuSuan"]), txt(&z["keSuan"])),
                val(z, "sheng"),
                val(z, "ze"),
            ]);
        }
        if bool_(&duan["kongQue"]) {
            let k = &duan["kongQue"];
            let items = elems(&k["items"])
                .iter()
                .map(|it| format!("{}({})", val(it, "wei"), val(it, "xiang")))
                .collect::<Vec<_>>()
                .join("、");
            r.push(vec!["数全空缺".into(), "—".into(), val(k, "quan"), items]);
        }
        out.push(table("断法", &["项", "卦", "判", "说"], r));
    }
    if bool_(fang) {
        let v = if bool_(&fang["ying"]) {
            format!(
                "{}（{}）对体卦 {}：{} —— {}",
                val(&fang["ying"], "fang"),
                val(&fang["ying"], "gua"),
                val(&fang["ying"], "ti"),
                val(&fang["ying"], "key"),
                val(&fang["ying"], "duan")
            )
        } else {
            "（未录占者所坐立之方 —— 古籍以体为主、看来占之人所在之方，非机可代）".into()
        };
        let mut rs = vec![
            entry(
                "所参之路",
                if val(setting, "shuXi") == "meihua" {
                    "梅花（不用时方）".into()
                } else {
                    "周易数（参时方）".into()
                },
            ),
            entry("方应", v),
        ];
        if bool_(&fang["shenSha"]) {
            rs.push(entry(
                "时方神煞",
                format!(
                    "{}（{}）",
                    elems(&fang["shenSha"]["names"])
                        .iter()
                        .map(s)
                        .collect::<Vec<_>>()
                        .join("、"),
                    val(&fang["shenSha"], "note")
                ),
            ));
        }
        out.push(table("时方", &["项", "值"], rs));
    }
    if bool_(ying) {
        out.push(table(
            "三要十应",
            &["应", "所出", "值", "断"],
            elems(&ying["items"])
                .iter()
                .map(|x| {
                    vec![
                        val(x, "label"),
                        val(x, "from"),
                        if bool_(&x["missing"]) {
                            "（未录）".into()
                        } else if bool_(&x["gua"]) {
                            s(&x["gua"])
                        } else {
                            field(&x["value"])
                        },
                        if bool_(&x["duan"]) {
                            s(&x["duan"])
                        } else if bool_(&x["missing"]) {
                            val(x, "note")
                        } else {
                            String::new()
                        },
                    ]
                })
                .collect(),
        ));
    }
    if bool_(&hist["zhiNian"]) || bool_(&hist["biGua"]) {
        let mut rs = Vec::new();
        if bool_(&hist["zhiNian"]) {
            let z = &hist["zhiNian"];
            rs.push(entry(
                "值年卦",
                format!("{} 年 {}", txt(&z["year"]), txt(&z["gua"])),
            ));
            if bool_(&z["shiGua"]) {
                rs.push(entry(
                    "世卦",
                    format!(
                        "{}（{}–{}）",
                        txt(&z["shiGua"]["gua"]),
                        txt(&z["shiGua"]["from"]),
                        txt(&z["shiGua"]["to"])
                    ),
                ))
            }
        }
        if bool_(&hist["biGua"]) {
            let z = &hist["biGua"];
            rs.push(entry(
                "月建辟卦",
                format!(
                    "{}月 {}（{}）",
                    txt(&z["zhi"]),
                    txt(&z["gua"]),
                    txt(&z["xiao"])
                ),
            ));
        }
        rs.push(entry(
            "元会运世",
            "1元 = 12会 = 360运 = 4320世 = 129600年".into(),
        ));
        out.push(table("元会运世", &["项", "值"], rs));
    }
    if bool_(dd) {
        out.push(table(
            "大定起数",
            &["步骤", "算式", "得数"],
            elems(&dd["steps"])
                .iter()
                .map(|x| vec![val(x, "label"), field(&x["detail"]), field(&x["value"])])
                .collect(),
        ));
    }
    json!(out.join("\n\n"))
}
