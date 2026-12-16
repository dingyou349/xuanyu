//! 飞宫小奇门 AI 完整结构化快照：原版 7 section/原版静态源资料逐字相等。
use serde_json::{json, Value};
fn st(v: &Value) -> String {
    if let Some(s) = v.as_str() {
        s.into()
    } else if v.is_null() {
        "null".into()
    } else {
        v.to_string()
    }
}
fn s(v: &Value) -> &str {
    v.as_str().unwrap_or("")
}
fn tru(v: &Value) -> bool {
    match v {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::String(s) => !s.is_empty(),
        Value::Number(n) => n.as_i64() != Some(0),
        _ => true,
    }
}
fn nz(v: &Value) -> String {
    if tru(v) {
        st(v)
    } else {
        "—".into()
    }
}
fn c() -> Value {
    serde_json::from_str::<Value>(include_str!(
        "../test-data/feigong-original-source-constants.json"
    ))
    .unwrap()["data"]
        .clone()
}
fn calc(f: &str, m: &str, args: Vec<Value>) -> Value {
    crate::feigong_original_native::compute(&json!({"family":f,"method":m,"args":args}))
        .unwrap_or(Value::Null)
}
fn gongval(v: &Value, g: &Value) -> Value {
    v.get(st(g)).cloned().unwrap_or(Value::Null)
}
fn seq(v: &Value) -> Vec<Value> {
    v.as_array().cloned().unwrap_or_default()
}
fn join(v: &Value, sep: &str) -> String {
    seq(v).iter().map(st).collect::<Vec<_>>().join(sep)
}
fn opt(v: &Value) -> String {
    if tru(v) {
        st(v)
    } else {
        String::new()
    }
}
pub fn compute(ju: &Value, opts: &Value) -> Value {
    if !tru(ju) {
        return json!("");
    }
    let c = c();
    let mut out = vec![];
    let ask = &opts["askEvent"];
    out.push("[问事]".into());
    out.push(if tru(ask) {
        format!("所问:{}", st(ask))
    } else {
        "(未录问事)".into()
    });
    out.push(String::new());
    out.push("[起局]".into());
    for x in seq(&opts["timeLines"]) {
        out.push(st(&x))
    }
    out.push(format!(
        "起支:{};建星起于{};青龙(甲)落 {} 宫",
        st(&ju["qiZhi"]),
        st(&ju["jianZhi"]),
        st(&ju["longGong"])
    ));
    out.push(String::new());
    out.push("[干支]".into());
    let all = seq(&c["GAN"])
        .iter()
        .map(|g| {
            format!("{}{}", st(g), {
                let x = &ju["tianGan"]["ganGong"][s(g)];
                if x.is_null() {
                    "中".into()
                } else {
                    st(x)
                }
            })
        })
        .collect::<Vec<_>>()
        .join(" ");
    out.push(format!("甲乘龙飞九宫:{all}"));
    out.push(format!(
        "中宫双干:{}(五十居中)",
        join(&ju["tianGan"]["zhongGong"], "")
    ));
    let m = seq(&c["BA_MEN"])
        .iter()
        .map(|key| format!("{}{}", st(key), st(&ju["baMen"]["menGong"][s(key)])))
        .collect::<Vec<_>>()
        .join(" ");
    out.push(format!(
        "八门:休门起 {} 宫;{m}",
        st(&ju["baMen"]["xiuMenGong"])
    ));
    out.push(String::new());
    out.push("[命宫]".into());
    let mut saved = Value::Null;
    if tru(&opts["mingAge"]) {
        let mg = calc(
            "ju",
            "mingGong",
            vec![json!({"age":opts["mingAge"],"gender":
   if tru(&opts["mingGender"]){opts["mingGender"].clone()}else{json!("male")},"ju":ju})],
        );
        saved = mg.clone();
        if !mg["gong"].is_null() {
            let name = gongval(&c["GONG_GUA"], &mg["gong"]);
            let addon = if tru(&mg["zhiWu"]) && tru(&mg["via"]) {
                format!(",值五宫看{}", join(&mg["via"], "转"))
            } else {
                String::new()
            };
            out.push(format!(
                "年龄 {}({}):调整数 {},命宫 {}({}){}",
                st(&opts["mingAge"]),
                if s(&opts["mingGender"]) == "female" {
                    "女"
                } else {
                    "男"
                },
                st(&mg["adjusted"]),
                st(&mg["gong"]),
                if name.is_null() { "中" } else { s(&name) },
                addon
            ));
        } else {
            let flags = join(&mg["flags"], ";");
            out.push(format!(
                "年龄 {}:{}",
                st(&opts["mingAge"]),
                if flags.is_empty() {
                    "不可定宫"
                } else {
                    &flags
                }
            ));
        }
        if !mg["gong"].is_null() {
            for note in seq(&mg["flags"]) {
                out.push(format!("注:{}", st(&note)))
            }
        }
    } else {
        out.push("(未录年龄,不定命宫)".into())
    }
    out.push(String::new());
    out.push("[宫位]".into());
    let zk = calc("duan", "zhuKe", vec![ju.clone()]);
    if !zk.is_null() && (!zk["zhuGong"].is_null() || !zk["keGong"].is_null()) {
        out.push(format!(
            "主(日干{})落 {} 宫;客(日支{})落 {} 宫",
            nz(&ju["dayGan"]),
            nz(&zk["zhuGong"]),
            nz(&ju["dayZhi"]),
            nz(&zk["keGong"])
        ));
        if tru(&zk["text"]) {
            out.push(st(&zk["text"]))
        }
    } else {
        out.push("(未录日干支,主客不定)".into())
    }
    for g in seq(&c["FANG_WEI_RING"]) {
        let gd = calc("duan", "gongDuan", vec![ju.clone(), g.clone()]);
        if gd.is_null() {
            continue;
        }
        let zs = seq(&gd["zhis"])
            .iter()
            .map(|z| format!("{}·{}·{}", st(&z["zhi"]), st(&z["shen"]), st(&z["xing"])))
            .collect::<Vec<_>>()
            .join(" ");
        let gan = join(&gd["gan"], "");
        out.push(format!(
            "{}{}宫 门{} 干{} | {}",
            st(&g),
            st(&gd["gua"]),
            nz(&gd["men"]),
            if gan.is_empty() { "—" } else { &gan },
            zs
        ));
    }
    out.push(String::new());
    out.push("[运气]".into());
    if !zk.is_null() && !zk["zhuGong"].is_null() && !zk["keGong"].is_null() {
        for (prefix, key) in [("主", "zhuGong"), ("客", "keGong")] {
            let gd = calc("duan", "gongDuan", vec![ju.clone(), zk[key].clone()]);
            if tru(&gd["men"]) {
                let men = &gd["men"];
                let txt = calc("duan", "menDuan", vec![men.clone()]);
                out.push(format!(
                    "{prefix}宫{} 得{}门({}):{}",
                    st(&zk[key]),
                    st(men),
                    nz(&c["BA_MEN_JI_XIONG"][s(men)]),
                    opt(&txt["ti"])
                ));
            }
        }
    } else {
        out.push("—".into())
    }
    if tru(&ju["dayZhi"]) {
        let sex = if tru(&opts["mingGender"]) {
            opts["mingGender"].clone()
        } else {
            json!("male")
        };
        let ln = calc(
            "ju",
            "liuNian",
            vec![json!({"dayZhi":ju["dayZhi"],"gender":sex,
    "maxAge":12,"ju":ju})],
        );
        if !seq(&ln).is_empty() {
            let years = seq(&ln)
                .iter()
                .map(|r| {
                    format!(
                        "{}岁{}({}宫·{}·{}·{}门)",
                        st(&r["age"]),
                        st(&r["zhi"]),
                        st(&r["gong"]),
                        st(&r["shen"]),
                        st(&r["xing"]),
                        st(&r["men"])
                    )
                })
                .collect::<Vec<_>>()
                .join(" ");
            out.push(format!(
                "流年(日支{}起·{}):{years}",
                st(&ju["dayZhi"]),
                if s(&opts["mingGender"]) == "female" {
                    "女逆"
                } else {
                    "男顺"
                }
            ));
        }
    }
    let lm = opts["liuYueMonth"].as_i64().filter(|x| *x > 0).unwrap_or(1);
    let month = calc("ju", "liuYue", vec![json!({"ju":ju,"monthNum":lm})]);
    if !month.is_null() {
        let mut append = String::new();
        if !saved["gong"].is_null() {
            let zhiwx = calc("duan", "wuXingOf", vec![month["zhi"].clone()]);
            let minggua = gongval(&c["GONG_GUA"], &saved["gong"]);
            let guawx = calc("duan", "wuXingOf", vec![minggua]);
            let relation = calc("duan", "shengKeRel", vec![zhiwx, guawx]);
            if tru(&relation) {
                let sun = calc(
                    "duan",
                    "xingShenSunYi",
                    vec![
                        c["YUAN_SHEN_JI_XIONG"][s(&month["shen"])].clone(),
                        relation.clone(),
                    ],
                );
                append = format!(
                    ";月对命宫:{}{}",
                    st(&relation),
                    if tru(&sun) {
                        format!("({})", st(&sun))
                    } else {
                        String::new()
                    }
                )
            }
        }
        let monthname = [
            "正", "二", "三", "四", "五", "六", "七", "八", "九", "十", "十一", "十二",
        ];
        out.push(format!(
            "流月({}月建{}):{}宫·{}·{}·{}门{}",
            monthname[(lm - 1) as usize],
            st(&month["zhi"]),
            st(&month["gong"]),
            st(&month["shen"]),
            st(&month["xing"]),
            st(&month["men"]),
            append
        ));
    }
    out.push(String::new());
    out.push("[应期]".into());
    out.push(format!(
        "建星:{} 起建,建除十二神随支顺布(以天星所临断应期缓急)。",
        st(&ju["jianZhi"])
    ));
    if tru(&ju["dayZhi"]) {
        let z = &ju["dayZhi"];
        let sh = &ju["yuanShen"][s(z)];
        let xi = &ju["tianXing"][s(z)];
        if tru(sh) {
            let sd = calc("duan", "shenDuan", vec![sh.clone()]);
            out.push(format!(
                "日支{} 原神{}({}):{}",
                st(z),
                st(sh),
                opt(&c["YUAN_SHEN_JI_XIONG"][s(sh)]),
                opt(&sd["text"])
            ));
        }
        if tru(xi) {
            let xd = calc(
                "duan",
                "xingDuan",
                vec![xi.clone(), opts["koujing"].clone()],
            );
            out.push(format!(
                "日支{} 临 {}{}:{}",
                st(z),
                st(xi),
                if tru(&xd["alias"]) {
                    format!("({})", st(&xd["alias"]))
                } else {
                    String::new()
                },
                opt(&xd["text"])
            ));
        }
    }
    let ying = calc("duan", "yingQi", vec![ju.clone()]);
    if !ying.is_null() {
        out.push(format!(
            "中宫{} → {}{};{}",
            join(&ying["zhongGong"], ""),
            st(&ying["shi"]),
            if tru(&ying["yiMa"]) {
                "(驿马·动)"
            } else if tru(&ying["dingShi"]) {
                "(定时·合)"
            } else {
                ""
            },
            st(&ying["note"])
        ));
    }
    if tru(ask) {
        let sx = calc(
            "duan",
            "shiXiangKey",
            vec![ask.clone(), json!({"heKuiKoujing":opts["koujing"]})],
        );
        if !sx.is_null() {
            out.push(format!("事项:{}", st(&sx["hint"])))
        }
    }
    json!(out.join("\n").trim().to_owned())
}
