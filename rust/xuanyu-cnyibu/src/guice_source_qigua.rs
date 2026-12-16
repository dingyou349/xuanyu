//! 皇极轨策·真正原版14个起卦源函数：十二起例、数卦除八、动爻除六、字占档与统一起卦。
use crate::guice_source_engine::{gn, num, number, positive, s, yao, zhi, GUA};
use serde_json::{json, Value};
fn step(label: &str, detail: String, value: Value) -> Value {
    json!({"label":label,"detail":detail,"value":value})
}
fn mk(up: Value, lo: Value, dy: Value, steps: Vec<Value>, extra: Value) -> Value {
    if up.is_null() || lo.is_null() || dy.is_null() {
        return Value::Null;
    }
    let mut base = json!({"up":up["gua"],"lo":lo["gua"],"upNum":up["num"],"loNum":lo["num"],"dongYao":dy,"steps":steps});
    for (k, v) in extra.as_object().unwrap() {
        base[k] = v.clone()
    }
    base
}
#[allow(dead_code)]
fn basic_upper_lower(a: i64, b: i64, dy: i64, steps: Vec<Value>, extra: Value) -> Value {
    mk(gn(a), gn(b), yao(dy), steps, extra)
}
fn by_time(p: &Value) -> Value {
    let y = zhi(&p["yearZhi"]);
    let h = zhi(&p["hourZhi"]);
    let (Some(y), Some(h)) = (y.as_i64(), h.as_i64()) else {
        return Value::Null;
    };
    let m = number(&p["lunarMonth"]);
    let d = number(&p["lunarDay"]);
    if !(1. ..=12.).contains(&m) || !(1. ..=30.).contains(&d) {
        return Value::Null;
    }
    let (s1, s2) = (y as f64 + m + d, y as f64 + m + d + h as f64);
    let (up, lo, dy) = (gn(s1 as i64), gn(s2 as i64), yao(s2 as i64));
    let fmt = |v: f64| {
        if v.fract() == 0. {
            format!("{}", v as i64)
        } else {
            v.to_string()
        }
    };
    mk(
        up.clone(),
        lo.clone(),
        dy.clone(),
        vec![
            step(
                "上卦",
                format!("年{y} + 月{} + 日{} = {}，÷8 余", fmt(m), fmt(d), fmt(s1)),
                up["gua"].clone(),
            ),
            step(
                "下卦",
                format!("{} + 时{h} = {}，÷8 余", fmt(s1), fmt(s2)),
                lo["gua"].clone(),
            ),
            step(
                "动爻",
                format!("{} ÷6 余", fmt(s2)),
                json!(format!("{} 爻动", dy)),
            ),
        ],
        json!({"fa":"time"}),
    )
}
fn num_with_hour(n: &Value, p: &Value, fa: &str, label: &str) -> Value {
    let v = positive(n);
    let h = zhi(&p["hourZhi"]).as_i64().unwrap_or(0);
    if v == 0 || h == 0 {
        return Value::Null;
    }
    let total = v + h;
    let (u, l, y) = (gn(v), gn(h), yao(total));
    mk(
        u.clone(),
        l.clone(),
        y.clone(),
        vec![
            step("上卦", format!("{label} {v} ÷8 余"), u["gua"].clone()),
            step("下卦", format!("时数 {h} ÷8 余"), l["gua"].clone()),
            step(
                "动爻",
                format!("{v} + 时{h} = {total}，÷6 余"),
                json!(format!("{} 爻动", y)),
            ),
        ],
        json!({"fa":fa}),
    )
}
fn by_baoshu(p: &Value) -> Value {
    let mut nums = Vec::new();
    if let Some(a) = p["nums"].as_array() {
        for n in a {
            let v = positive(n);
            if v != 0 {
                nums.push(v)
            }
        }
    } else {
        let n = positive(&p["nums"]);
        if n != 0 {
            nums.push(n)
        }
    }
    let h = zhi(&p["hourZhi"]).as_i64().unwrap_or(0);
    if nums.is_empty() || h == 0 {
        return Value::Null;
    }
    let a = nums[0];
    if nums.len() == 1 {
        let total = a + h;
        let (u, l, y) = (gn(a), gn(h), yao(total));
        return mk(
            u.clone(),
            l.clone(),
            y.clone(),
            vec![
                step("上卦", format!("所报之数 {a} ÷8 余"), u["gua"].clone()),
                step("下卦", format!("时数 {h} ÷8 余"), l["gua"].clone()),
                step(
                    "动爻",
                    format!("{a} + 时{h} = {total}，÷6 余"),
                    json!(format!("{} 爻动", y)),
                ),
            ],
            json!({"fa":"baoshu","danShu":true}),
        );
    }
    let b = nums[1];
    let total = a + b + h;
    let (u, l, y) = (gn(a), gn(b), yao(total));
    mk(
        u.clone(),
        l.clone(),
        y.clone(),
        vec![
            step("上卦", format!("先数 {a} ÷8 余"), u["gua"].clone()),
            step("下卦", format!("后数 {b} ÷8 余"), l["gua"].clone()),
            step(
                "动爻",
                format!("{a} + {b} + 时{h} = {total}，÷6 余"),
                json!(format!("{} 爻动", y)),
            ),
        ],
        json!({"fa":"baoshu","danShu":false}),
    )
}
fn zi_split(v: &Value) -> Value {
    let n = num(v);
    match n {
        1 => json!({"up":0,"lo":0,"special":"yizi"}),
        2 => json!({"up":1,"lo":1,"note":"两仪平分"}),
        3 => json!({"up":1,"lo":2,"note":"三才"}),
        4 => json!({"up":2,"lo":2,"note":"四象平分"}),
        5 => json!({"up":2,"lo":3,"note":"五行"}),
        6 => json!({"up":3,"lo":3,"note":"六爻平分"}),
        7 => json!({"up":3,"lo":4,"note":"齐七政"}),
        8 => json!({"up":4,"lo":4,"note":"八卦定位平分"}),
        9 => json!({"up":4,"lo":5,"note":"九畴"}),
        10 => json!({"up":5,"lo":5,"note":"成数平分"}),
        11..=100 => {
            json!({"up":n/2,"lo":n-n/2,"note":"十一字以上至百字：不用平仄，止用字数；均平则半上半下"})
        }
        _ => Value::Null,
    }
}
fn by_zi(p: &Value) -> Value {
    let txt = s(&p["text"])
        .chars()
        .filter(|c| !c.is_whitespace())
        .collect::<String>();
    let n = txt.encode_utf16().count() as i64;
    if n == 0 {
        return Value::Null;
    }
    if n == 1 {
        if s(&p["shu"]) == "cao" {
            return json!({"error":"草书混沌未判，一字不可得卦"});
        }
        let l = positive(&p["tones"]["leftStrokes"]);
        let r = positive(&p["tones"]["rightStrokes"]);
        if l == 0 || r == 0 {
            return json!({"error":"一字须取其字画：左为阳画（上卦）、右为阴画（下卦）"});
        }
        let tot = l + r;
        let h = zhi(&p["hourZhi"]).as_i64();
        let dy = yao(tot + h.unwrap_or(0));
        let (u, d) = (gn(l), gn(r));
        return mk(
            u.clone(),
            d.clone(),
            dy.clone(),
            vec![
                step("上卦", format!("左之阳画 {l} ÷8 余"), u["gua"].clone()),
                step("下卦", format!("右之阴画 {r} ÷8 余"), d["gua"].clone()),
                step(
                    "动爻",
                    format!(
                        "合二卦之数 {} ÷6 余",
                        if let Some(h) = h {
                            format!("{tot}+时{h}")
                        } else {
                            format!("{tot}")
                        }
                    ),
                    json!(format!("{} 爻动", dy)),
                ),
            ],
            json!({"fa":"zizhan","dang":1,"note":"一字：太极未判，取字画左右"}),
        );
    }
    let sp = zi_split(&json!(n));
    if sp.is_null() {
        return json!({"error":"字过百者，本法不载"});
    }
    let (np, nq) = (sp["up"].as_i64().unwrap(), sp["lo"].as_i64().unwrap());
    let ping = (4..=10).contains(&n);
    let (upsum, losum, how);
    if ping {
        let Some(tones) = p["tones"].as_array() else {
            return json!({"error":format!("四字以上至十字须以平仄声调取数（平1 上2 去3 入4），当出 {n} 个声调")});
        };
        if tones.len() != n as usize {
            return json!({"error":format!("四字以上至十字须以平仄声调取数（平1 上2 去3 入4），当出 {n} 个声调")});
        }
        let nums: Vec<i64> = tones
            .iter()
            .map(|v| match s(v) {
                "平" => 1,
                "上" => 2,
                "去" => 3,
                "入" => 4,
                _ => 0,
            })
            .collect();
        if nums.contains(&0) {
            return json!({"error":"声调只取 平／上／去／入"});
        }
        upsum = nums[..np as usize].iter().sum::<i64>();
        losum = nums[np as usize..].iter().sum::<i64>();
        how = "以平仄声调取数";
    } else {
        upsum = np;
        losum = nq;
        how = if n <= 3 {
            "以字数取数"
        } else {
            "不用平仄，止用字数"
        };
    }
    let h = zhi(&p["hourZhi"]).as_i64();
    let total = upsum + losum;
    let dy = yao(total + h.unwrap_or(0));
    let (u, l) = (gn(upsum), gn(losum));
    let note = s(&sp["note"]);
    let detail = format!(
        "{n} 字 —— {note}{}",
        if np == nq {
            ""
        } else {
            "（少一字为上卦、多一字为下卦）"
        }
    );
    mk(
        u.clone(),
        l.clone(),
        dy.clone(),
        vec![
            step("分字", detail, json!(format!("上 {np} 字／下 {nq} 字"))),
            step("上卦", format!("{how}：上 {upsum} ÷8 余"), u["gua"].clone()),
            step("下卦", format!("{how}：下 {losum} ÷8 余"), l["gua"].clone()),
            step(
                "动爻",
                format!(
                    "合二卦之总数 {} ÷6 余",
                    if let Some(h) = h {
                        format!("{total}+时{h}")
                    } else {
                        format!("{total}")
                    }
                ),
                json!(format!("{} 爻动", dy)),
            ),
        ],
        json!({"fa":"zizhan","dang":n,"note":sp["note"]}),
    )
}
fn by_zhangchi(p: &Value) -> Value {
    let z = positive(&p["zhang"]);
    let c = positive(&p["chi"]);
    if z == 0 || c == 0 {
        return Value::Null;
    }
    let total = z + c;
    let (u, l, dy) = (gn(z), gn(c), yao(total));
    mk(
        u.clone(),
        l.clone(),
        dy.clone(),
        vec![
            step("上卦", format!("丈数 {z} ÷8 余"), u["gua"].clone()),
            step("下卦", format!("尺数 {c} ÷8 余"), l["gua"].clone()),
            step(
                "动爻",
                format!("丈{z} + 尺{c} = {total}，÷6 余（本法不加时；寸数不用）"),
                json!(format!("{} 爻动", dy)),
            ),
        ],
        json!({"fa":"zhangchi"}),
    )
}
fn by_chicun(p: &Value) -> Value {
    let c = positive(&p["chi"]);
    let u = positive(&p["cun"]);
    let h = zhi(&p["hourZhi"]).as_i64().unwrap_or(0);
    if c == 0 || u == 0 || h == 0 {
        return Value::Null;
    }
    let total = c + u + h;
    let (up, lo, dy) = (gn(c), gn(u), yao(total));
    mk(
        up.clone(),
        lo.clone(),
        dy.clone(),
        vec![
            step("上卦", format!("尺数 {c} ÷8 余"), up["gua"].clone()),
            step("下卦", format!("寸数 {u} ÷8 余"), lo["gua"].clone()),
            step(
                "动爻",
                format!("尺{c} + 寸{u} + 时{h} = {total}，÷6 余（本法加时；分数不用）"),
                json!(format!("{} 爻动", dy)),
            ),
        ],
        json!({"fa":"chicun"}),
    )
}
fn by_wufang(p: &Value) -> Value {
    let w = positive(&p["wuGuaNum"]);
    let f = positive(&p["fangGuaNum"]);
    let h = zhi(&p["hourZhi"]).as_i64().unwrap_or(0);
    if !(1..=8).contains(&w) || !(1..=8).contains(&f) || h == 0 {
        return Value::Null;
    }
    let (u, l, dy) = (
        json!({"num":w,"gua":GUA[w as usize-1]}),
        json!({"num":f,"gua":GUA[f as usize-1]}),
        yao(w + f + h),
    );
    let fa = if p["fa"].is_null() {
        "duanfa"
    } else {
        s(&p["fa"])
    };
    mk(
        u.clone(),
        l.clone(),
        dy.clone(),
        vec![
            step(
                "上卦",
                format!("物之卦 {}（{w}）", s(&u["gua"])),
                u["gua"].clone(),
            ),
            step(
                "下卦",
                format!("所来方位之卦 {}（{f}）", s(&l["gua"])),
                l["gua"].clone(),
            ),
            step(
                "动爻",
                format!("物{w} + 方{f} + 时{h} = {}，÷6 余", w + f + h),
                json!(format!("{} 爻动", dy)),
            ),
        ],
        json!({"fa":fa}),
    )
}
fn by_jingwu(p: &Value) -> Value {
    let kind = s(&p["kind"]);
    if matches!(kind, "群物之动" | "江河山石") {
        return json!({"error":format!("{kind}：本法不可起卦（无初创之时可稽）")});
    }
    let mut r = by_time(p);
    if !r.is_null() {
        r["fa"] = json!("jingwu");
        r["note"] = json!(format!(
            "以{}之时起卦",
            if kind.is_empty() { "初创" } else { kind }
        ));
    }
    r
}
fn qi_fa(fa: &str, p: &Value) -> Value {
    match fa {
        "time" => by_time(p),
        "baoshu" => by_baoshu(p),
        "wushu" => num_with_hour(&p["wuShu"], p, "wushu", "物数"),
        "shengyin" => num_with_hour(&p["shengShu"], p, "shengyin", "声数"),
        "zizhan" => by_zi(p),
        "zhangchi" => by_zhangchi(p),
        "chicun" => by_chicun(p),
        "dongwu" | "duanfa" => {
            let mut input = p.clone();
            input["fa"] = json!(fa);
            by_wufang(&input)
        }
        "jingwu" => by_jingwu(p),
        "weiren" | "ziji" => {
            let wr = if p["shu2"].is_null() {
                &p["shu"]
            } else {
                &p["shu2"]
            };
            let mut out = num_with_hour(wr, p, "wushu", "物数");
            if !out.is_null() {
                out["fa"] = json!(fa);
                if let Some(v) = p.get("qu") {
                    out["qu"] = v.clone()
                }
                out["note"] = json!("语多则只用初听一句或末后一句");
            }
            out
        }
        _ => Value::Null,
    }
}
pub fn compute(method: &str, args: &[Value]) -> Result<Value, String> {
    let nil = Value::Null;
    let x = args.first().unwrap_or(&nil);
    let p = args.get(1).unwrap_or(&nil);
    Ok(match method {
        "guaByNumber" => gn(positive(x)),
        "yaoByNumber" => yao(positive(x)),
        "zhiNum" => zhi(x),
        "qiGuaByTime" => by_time(x),
        "qiGuaByBaoShu" => by_baoshu(x),
        "qiGuaByWuShu" => num_with_hour(&x["wuShu"], x, "wushu", "物数"),
        "qiGuaByShengYin" => num_with_hour(&x["shengShu"], x, "shengyin", "声数"),
        "ziZhanSplit" => zi_split(x),
        "qiGuaByZi" => by_zi(x),
        "qiGuaByZhangChi" => by_zhangchi(x),
        "qiGuaByChiCun" => by_chicun(x),
        "qiGuaByWuFang" => by_wufang(x),
        "qiGuaByJingWu" => by_jingwu(x),
        "qiGua" => qi_fa(s(x), p),
        _ => return Err("unknown Windows Guice original qi method".into()),
    })
}
