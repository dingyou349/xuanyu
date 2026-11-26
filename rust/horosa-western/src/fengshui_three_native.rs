//! 独立三技法：八宅/大玄空单盘/三合十三水法。原版源码函数逐字段验收。
use serde_json::{json, Map, Value};
use std::sync::OnceLock;
static SRC: OnceLock<Value> = OnceLock::new();
fn raw() -> &'static Value {
    SRC.get_or_init(|| {
        serde_json::from_str(include_str!(
            "../resources/fengshui-three-techniques-original-constants.json"
        ))
        .unwrap()
    })
}
fn c() -> &'static Value {
    &raw()["data"]
}
fn st(v: &Value) -> &str {
    v.as_str().unwrap_or("")
}
fn n(v: &Value) -> i64 {
    v.as_i64().or_else(|| st(v).parse().ok()).unwrap_or(0)
}
fn idx(v: &Value, key: &str) -> Value {
    v.get(key).cloned().unwrap_or(Value::Null)
}
fn ix(v: &Value, k: &Value) -> Value {
    idx(
        v,
        &if let Some(s) = k.as_str() {
            s.to_string()
        } else {
            k.to_string()
        },
    )
}
fn arr(v: &Value) -> Vec<Value> {
    v.as_array().cloned().unwrap_or_default()
}
fn js(v: &Value) -> String {
    if let Some(s) = v.as_str() {
        s.into()
    } else {
        v.to_string()
    }
}
fn key(v: &Value) -> String {
    js(v)
}
fn truth(v: &Value) -> bool {
    match v {
        Value::Null => false,
        Value::String(s) => !s.is_empty(),
        Value::Bool(b) => *b,
        Value::Number(x) => x.as_i64() != Some(0),
        _ => true,
    }
}
fn pos(g: &Value) -> Option<usize> {
    arr(&c()["GUA_BIN"][st(g)]).len().eq(&3).then_some(0)
}
fn gong(g: &Value) -> Value {
    idx(&c()["HOUTIAN_POS"], st(g))
}
fn gua(g: &Value) -> Value {
    ix(&c()["GONG_GUA"], g)
}
fn star_dayou(input: &Value) -> Value {
    let Some(_) = pos(input) else {
        return Value::Null;
    };
    let mut cur = arr(&c()["GUA_BIN"][st(input)]);
    let mut map = Map::new();
    for (i, flip) in [2, 1, 0, 1, 2, 1, 0, 1].iter().enumerate() {
        cur[*flip] = json!(1 - n(&cur[*flip]));
        let target = cur.iter().map(js).collect::<String>();
        let dest = c()["GUA_BIN"]
            .as_object()
            .unwrap()
            .iter()
            .find(|(_, values)| arr(values).iter().map(js).collect::<String>() == target)
            .map(|(s, _)| s.clone())
            .unwrap();
        let palace = gong(&json!(dest));
        let mut value = c()["BAZ_STAR_SEQ"][i].clone();
        value["gua"] = json!(dest);
        value["gong"] = palace.clone();
        value["dir"] = ix(&c()["POS_NAME"], &palace);
        map.insert(key(&palace), value);
    }
    Value::Object(map)
}
fn relation(a: &Value, b: &Value) -> Value {
    if pos(a).is_none() || pos(b).is_none() {
        return Value::Null;
    }
    if a == b {
        return json!({"name":"伏位","jx":"good","rank":"小吉","desc":"同卦·本位安稳"});
    }
    let stars = star_dayou(a);
    let v = ix(&stars, &gong(b));
    if v.is_null() {
        return Value::Null;
    }
    json!({"name":v["name"],"jx":v["jx"],"rank":v["rank"],"desc":v["desc"]})
}
fn ming_number(year: i64, male: bool) -> i64 {
    let mut sum = year
        .to_string()
        .chars()
        .filter_map(|c| c.to_digit(10))
        .map(|x| x as i64)
        .sum::<i64>();
    while sum > 9 {
        sum = sum
            .to_string()
            .chars()
            .filter_map(|c| c.to_digit(10))
            .map(|x| x as i64)
            .sum();
    }
    let mut g = if male { 11 - sum } else { 4 + sum };
    if g == 10 {
        g = 1
    }
    if g > 9 {
        g -= 9
    }
    if g == 0 {
        g = 9
    }
    if g == 5 {
        g = if male { 2 } else { 8 }
    }
    g
}
fn map_vals_numeric(v: &Value) -> Vec<Value> {
    [1, 2, 3, 4, 6, 7, 8, 9]
        .iter()
        .filter_map(|x| v.get(x.to_string()).cloned())
        .collect()
}
fn bazhai(p: &Value) -> Value {
    let zuo = &p["zuoGua"];
    if pos(zuo).is_none() {
        return json!({"available":false});
    }
    let east = ["坎", "离", "震", "巽"].contains(&st(zuo));
    let zgroup = if east { "东四宅" } else { "西四宅" };
    let fam = if p["faMai"].is_null() {
        "zuoshan"
    } else {
        st(&p["faMai"])
    };
    let door = &p["doorGua"];
    let fuwei = if (fam == "menshang" || fam == "sanyuan") && pos(door).is_some() {
        door.clone()
    } else {
        zuo.clone()
    };
    let stars = star_dayou(&fuwei);
    let lun = p["lunMing"] != false;
    let mut mg = Value::Null;
    let mut mgroup = Value::Null;
    let mut matching = Value::Null;
    let mut ming_stars = Value::Null;
    if lun && truth(&p["ming"]["year"]) {
        mg = json!(ming_number(
            n(&p["ming"]["year"]),
            p["ming"]["isMale"] != false
        ));
        let ming_east = [1, 9, 3, 4].contains(&n(&mg));
        mgroup = json!(if ming_east { "东四命" } else { "西四命" });
        let m_gua = gua(&mg);
        if pos(&m_gua).is_some() {
            ming_stars = star_dayou(&m_gua)
        }
        matching = json!({"same":east==ming_east,
   "text":if east==ming_east{"宅命同组·相配为吉"}else{"宅命跨组·不利（宜用游年吉方布局补救）"}});
    }
    let mode = if p["mode"].is_null() {
        "zhai"
    } else {
        st(&p["mode"])
    };
    let base = if mode == "ming" && !ming_stars.is_null() {
        &ming_stars
    } else {
        &stars
    };
    let values = map_vals_numeric(base);
    let gd = values
        .iter()
        .filter(|x| x["jx"] == "good")
        .map(|x| format!("{}({})", st(&x["dir"]), st(&x["name"])))
        .collect::<Vec<_>>();
    let bd = values
        .iter()
        .filter(|x| x["jx"] == "bad")
        .map(|x| format!("{}({})", st(&x["dir"]), st(&x["name"])))
        .collect::<Vec<_>>();
    let liushi = values
        .iter()
        .map(|v| {
            json!({"gong":v["gong"],"dir":v["dir"],"gua":v["gua"],"star":v["name"],"jx":v["jx"],
  "advice":idx(&c()["BAZ_LIUSHI_ADVICE"],st(&v["name"]))})
        })
        .collect::<Vec<_>>();
    let ma = &p["mainGua"];
    let so = &p["stoveGua"];
    let mut sanyao = Value::Null;
    if pos(door).is_some() && pos(ma).is_some() && pos(so).is_some() {
        let dm = relation(door, ma);
        let ms = relation(ma, so);
        let ds = relation(door, so);
        let all = [&dm, &ms, &ds].iter().all(|x| x["jx"] == "good");
        let bad = [&dm, &ms, &ds]
            .iter()
            .any(|x| x["name"] == "绝命" || x["name"] == "五鬼");
        sanyao = json!({"doorGua":door,"mainGua":ma,"stoveGua":so,"menMain":dm,"mainStove":ms,"menStove":ds,
    "verdict":if all{json!({"text":"三吉宅·门主灶互见吉星→福寿财丁","jx":"good"})}
    else if bad{json!({"text":"门主灶犯绝命/五鬼→损丁破财病灾","jx":"bad"})}
    else{json!({"text":"吉凶相杂·宜调门主灶归吉方","jx":"neutral"})},
    "stoveRule":"灶座宜压凶方（绝命/五鬼）以镇煞、火门朝吉方（生气/天医）纳吉"});
    }
    let mut sanyuan = Value::Null;
    if fam == "sanyuan" {
        let yun = if truth(&p["yun"]) { n(&p["yun"]) } else { 9 };
        let m_gua = if pos(door).is_some() {
            door.clone()
        } else {
            Value::Null
        };
        let gp = if m_gua.is_null() {
            Value::Null
        } else {
            gong(&m_gua)
        };
        let next = yun % 9 + 1;
        let wang = !gp.is_null() && n(&gp) == yun;
        let sheng = !gp.is_null() && n(&gp) == next;
        let xing = if wang || sheng { "xing" } else { "ti" };
        let missing = gp.is_null();
        let (text, jx) = if missing {
            (
                "未设大门之卦——本档以门向定宅，请先在左栏设「门卦」".to_string(),
                "neutral",
            )
        } else if wang {
            (format!("门在{}宫得当运{}——宅气正兴", st(door), yun), "good")
        } else if sheng {
            (
                format!("门在{}宫得生气{}——宅气将兴", st(door), next),
                "good",
            )
        } else {
            (format!("门在{}宫非当运非生气——宅气已替", st(door)), "bad")
        };
        sanyuan = json!({"yun":yun,"menGua":m_gua,"menGong":gp,"wang":wang,"shengQi":sheng,"xingTi":xing,
   "needsMen":missing,"verdict":{"text":text,"jx":jx},
   "youNianRole":"本档游年只作断时日之用，不据以定宅吉凶",
   "fanZhuan":if missing{"（未设门卦，兴替未定）"}else if xing=="xing"{"宅运兴时：纵游年落鬼绝，亦「逢兴鬼绝更昌隆」"}
    else{"宅运替时：纵游年得生延，亦「遇替生延皆困迫」"},
   "note":"八宅因门坐向空，三元衰旺定真踪 —— 本档与「坐山起伏位」为两路口径，不可混算。"});
    }
    let palaces = values.clone();
    let favor = gd.first().cloned().unwrap_or("吉方".into());
    let main = if gd.len() > 1 {
        format!("{}/{}", gd[0], gd[1])
    } else if gd.len() == 1 {
        gd[0].clone()
    } else {
        "吉方".into()
    };
    let unfavor = bd.first().cloned().unwrap_or("凶方".into());
    let zhai = if truth(&p["zhaiType"]) {
        st(&p["zhaiType"])
    } else {
        "jing"
    };
    let ztype = c()["BAZ_ZHAI_TYPE"]
        .get(zhai)
        .cloned()
        .unwrap_or_else(|| c()["BAZ_ZHAI_TYPE"]["jing"].clone());
    json!({"available":true,"zuoGua":zuo,"zhaiGroup":zgroup,"faMai":fam,"fuweiGua":fuwei,
  "lunMing":lun,"sanyuan":sanyuan,"palaces":palaces,"mingGua":mg,"mingGroup":mgroup,
  "match":matching,"mode":mode,"doorMainStove":{"door":format!("宜开{}",favor),
  "main":format!("主卧宜{}",main),"stove":format!("灶宜坐凶（{}）向吉、火口朝{}",unfavor,favor)},
  "sanYao":sanyao,"liushi":liushi,
  "inputs":{"doorGua":if truth(door){door.clone()}else{json!("")},
    "mainGua":if truth(ma){ma.clone()}else{json!("")},"stoveGua":if truth(so){so.clone()}else{json!("")}},
  "zhaiType":zhai,"zhaiTypeInfo":ztype,
  "note":"大游年翻卦变爻法生成;门主灶三要(3.9)/九星配六事(3.10)/静动变化宅(3.8)"})
}
fn yuan(y: &Value, h: &Value) -> Value {
    match n(y) {
        1..=4 => json!("shang"),
        5 => json!(if h == "second" { "xia" } else { "shang" }),
        6..=9 => json!("xia"),
        _ => Value::Null,
    }
}
fn nature(s: &Value, y: &Value) -> Value {
    let t = &c()["DAXUANKONG_ZHENGLING"][st(y)];
    if t.is_null() {
        return Value::Null;
    }
    if arr(&t["zheng"]).contains(s) {
        return json!({"role":"zheng","roleName":"正神","yinYang":"阳","forward":true});
    }
    if arr(&t["ling"]).contains(s) {
        return json!({"role":"ling","roleName":"零神","yinYang":"阴","forward":false});
    }
    json!({"role":"unknown","roleName":"五黄（无正零之属）","yinYang":null,"forward":true,"unknown":true})
}
fn flying(center: i64, gong: i64, forward: bool) -> i64 {
    (center + (if forward { 1 } else { -1 }) * (gong - 5) - 1).rem_euclid(9) + 1
}
fn dax(p: &Value) -> Value {
    let shan = if p["zuoShan"].is_null() {
        "子"
    } else {
        st(&p["zuoShan"])
    };
    let ztype = if p["zhaiType"].is_null() {
        "yang"
    } else {
        st(&p["zhaiType"])
    };
    let table = if ztype == "yin" {
        "DAXUANKONG_AISTAR_YIN"
    } else {
        "DAXUANKONG_AISTAR_YANG"
    };
    let center = idx(&c()[table], shan);
    let yun = if p["yun"].is_null() { 9 } else { n(&p["yun"]) };
    let half = if p["wuYunHalf"].is_null() {
        "first"
    } else {
        st(&p["wuYunHalf"])
    };
    let yy = yuan(&json!(yun), &json!(half));
    if center.is_null() || yy.is_null() {
        return json!({"available":false});
    }
    let nat = nature(&center, &yy);
    let forward = nat["forward"] == true;
    let meta = idx(&c()["SHAN_24"], shan);
    let zuo = arr(&meta).first().cloned().unwrap_or(Value::Null);
    let xiang = if zuo.is_null() {
        Value::Null
    } else {
        ix(&c()["OPP_GONG"], &zuo)
    };
    let mut palaces = vec![];
    for g in [1, 2, 3, 4, 6, 7, 8, 9] {
        let star = flying(n(&center), g, forward);
        let nt = nature(&json!(star), &yy);
        let env = idx(&p["envs"], &g.to_string());
        let es = st(&env);
        let wet = ["kong", "lai", "qu"].contains(&es);
        let mut verdict = Value::Null;
        let mut jx = "neutral";
        if !es.is_empty() {
            if nt["role"] == "zheng" {
                if es == "man" {
                    verdict = json!("正神得满·合局");
                    jx = "good"
                } else if wet {
                    verdict = json!("正神临水空·山上龙神下水（反局）");
                    jx = "bad"
                }
            } else if nt["role"] == "ling" {
                if wet {
                    verdict = json!("零神得水空·合局（拨水入零堂）");
                    jx = "good"
                } else if es == "man" {
                    verdict = json!("零神临满实·水里龙神上山（反局）");
                    jx = "bad"
                }
            }
        }
        let mut warn = Value::Null;
        if star == 5 {
            if es == "qu" {
                warn = json!("五黄方出水·大忌");
                jx = "bad";
                if verdict.is_null() {
                    verdict = warn.clone()
                }
            } else if es == "lai" {
                warn = json!("五黄方来水聚水·可")
            } else {
                warn = json!("五黄方忌出水")
            }
        }
        let po = star == yun && es == "qu";
        if po {
            verdict = json!("水破令星·主损丁");
            jx = "bad"
        }
        let compass_dir = ix(&c()["POS_NAME"], &json!(g));
        let compass_dir = if compass_dir.is_null() {
            ix(&c()["GONG_NAME"], &json!(g))
        } else {
            compass_dir
        };
        let env_cn = ix(&c()["DAXUANKONG_ENV_CN"], &env);
        let env_cn = if env_cn.is_null() { json!("") } else { env_cn };
        palaces.push(json!({"gong":g,"gua":ix(&c()["GONG_GUA"],&json!(g)),
   "dir":compass_dir,
   "star":star,"role":nt["role"],"roleName":nt["roleName"],"yinYang":nt["yinYang"],
   "env":if env.is_null(){json!("")}else{env},"envCn":env_cn,
   "verdict":verdict,"jx":jx,"wuHuangWarn":warn,"poLing":po,"heShi":star+yun==10,
   "heSC":(star-yun).abs()==5,"isZuo":json!(g)==zuo,"isXiang":json!(g)==xiang}));
    }
    let filled = palaces
        .iter()
        .filter(|x| truth(&x["env"]))
        .collect::<Vec<_>>();
    let good = filled.iter().filter(|x| x["jx"] == "good").count();
    let bad = filled.iter().filter(|x| x["jx"] == "bad").count();
    let ju = if filled.is_empty() {
        json!({"key":"none","text":"未录八方环境——合局/反局须以形势实况判定","jx":"neutral"})
    } else if bad == 0 && good > 0 {
        json!({"key":"he","text":c()["DAXUANKONG_JU_TEXT"]["he"],"jx":"good"})
    } else if bad > good {
        json!({"key":"fan","text":format!("{}——{}",st(&c()["DAXUANKONG_JU_TEXT"]["fan"]),st(&c()["DAXUANKONG_JU_TEXT"]["fanWarn"])),"jx":"bad"})
    } else {
        json!({"key":"mixed","text":format!("合{}·反{}，吉凶参半，取用须以峦头轻重定夺",good,bad),"jx":"neutral"})
    };
    let zp = palaces
        .iter()
        .find(|p| p["isZuo"] == true)
        .cloned()
        .unwrap_or(Value::Null);
    let xp = palaces
        .iter()
        .find(|p| p["isXiang"] == true)
        .cloned()
        .unwrap_or(Value::Null);
    json!({"available":true,"isDaxuankong":true,"zuoShan":shan,"zuoGong":zuo,
  "zuoGua":if zuo.is_null(){Value::Null}else{ix(&c()["GONG_GUA"],&zuo)},
  "xiangGong":xiang,"xiangGua":if xiang.is_null(){Value::Null}else{ix(&c()["GONG_GUA"],&xiang)},
  "yun":yun,"yunRange":ix(&c()["YUN_YEARS"],&json!(yun)),
  "wuYunHalf":if yun==5{json!(half)}else{Value::Null},
  "yuan":yy,"yuanLabel":idx(&c()["DAXUANKONG_YUAN_LABEL"],st(&yy)),"zhaiType":ztype,
  "center":center,"centerNature":nat,"forward":forward,
  "zhengStars":c()["DAXUANKONG_ZHENGLING"][st(&yy)]["zheng"],
  "lingStars":c()["DAXUANKONG_ZHENGLING"][st(&yy)]["ling"],
  "palaces":palaces,"zuo":zp,"xiang":xp,"ju":ju,"goodN":good,"badN":bad,
  "wuHuangUnknown":truth(&nat["unknown"]),
  "wuHuangNote":if truth(&nat["unknown"]){c()["DAXUANKONG_WUHUANG_NOTE"].clone()}else{Value::Null},
  "year":if truth(&p["year"]){p["year"].clone()}else{Value::Null},
  "duanying":c()["DAXUANKONG_DUANYING"],"note":c()["DAXUANKONG_NOTE"]})
}
fn shuifa(ju: &Value, ring: &Value) -> Value {
    let Some(ring) = ring.as_array() else {
        return Value::Null;
    };
    if !truth(ju) || ring.is_empty() {
        return Value::Null;
    }
    let mut rows = vec![];
    for t in arr(&c()["SHUIFA_13_TPL"]) {
        let Some(item) = ring.iter().find(|r| r["stage"] == t["stage"]) else {
            continue;
        };
        let shan = st(&item["shuangshan"]).to_string();
        let gan = shan
            .chars()
            .take(shan.chars().count().saturating_sub(1))
            .collect::<String>();
        let zhi = st(&item["zhi"]);
        let mut desc = st(&t["tpl"])
            .replacen("{S}", &shan, 1)
            .replacen("{G}", &gan, 1)
            .replacen("{Z}", zhi, 1);
        if n(&t["no"]) == 3 {
            let sheng = ring.iter().find(|r| r["stage"] == "长生");
            desc = desc
                .replacen("{Z1}", sheng.map(|v| st(&v["zhi"])).unwrap_or(""), 1)
                .replacen("{Z2}", zhi, 1)
        }
        let mut out = t.clone();
        out["shuangshan"] = json!(shan);
        out["gan"] = json!(gan);
        out["zhi"] = json!(zhi);
        out["text"] = json!(desc);
        rows.push(out);
    }
    json!({"ju":ju,"rows":rows,"head":c()["SHUIFA_13_HEAD"],"ji":c()["SHUIFA_13_JI"],
  "xiangFaNote":c()["SHUIFA_13_XIANGFA_NOTE"],
  "source":if ju=="火局"{"传本原例（逐字）"}else{"按本局长生环旋转填字"},
  "derived":ju!="火局","deriveNote":c()["SHUIFA_13_DERIVE_NOTE"]})
}
fn shui_hit(table: &Value, port: &Value, flow: &Value) -> Value {
    if table.is_null() || !truth(port) {
        return Value::Null;
    }
    let candidates = arr(&table["rows"])
        .into_iter()
        .filter(|r| st(&r["shuangshan"]).contains(st(port)))
        .collect::<Vec<_>>();
    if candidates.is_empty() {
        return Value::Null;
    }
    let filtered = candidates
        .iter()
        .filter(|r| !truth(&r["flow"]) || r["flow"] == *flow)
        .collect::<Vec<_>>();
    if let Some(first) = filtered.first() {
        (*first).clone()
    } else {
        candidates[0].clone()
    }
}
pub fn compute(p: &Value) -> Result<Value, String> {
    let tech = p["tech"]
        .as_str()
        .ok_or("three Fengshui techniques missing tech")?;
    let method = p["method"]
        .as_str()
        .ok_or("three Fengshui techniques missing method")?;
    let args = p["args"]
        .as_array()
        .ok_or("three Fengshui techniques missing args")?;
    let null = Value::Null;
    let a = args.first().unwrap_or(&null);
    let b = args.get(1).unwrap_or(&null);
    let d = args.get(2).unwrap_or(&null);
    let v = match (tech, method) {
        ("bazhai", "dayouNian") => star_dayou(a),
        ("bazhai", "guaRelation") => relation(a, b),
        ("bazhai", "bazhai") => bazhai(a),
        ("daxuankong", "yuanOf") => yuan(a, b),
        ("daxuankong", "starNature") => nature(a, b),
        ("daxuankong", "palaceStar") => json!(flying(n(a), n(b), truth(d))),
        ("daxuankong", "daxuankong") => dax(a),
        ("shuifa", "shuifa13") => shuifa(a, b),
        ("shuifa", "shuifa13Hit") => shui_hit(a, b, d),
        ("shuifa", "shuifa13ForJu") => {
            let ring=built_in_ring(st(a));
            if ring.is_null(){return Err("原版三合十三水法仅支持火/金/水/木四局".into())}
            shuifa(a,&ring)
        },
        _ => {
            return Err(format!(
                "unknown original three-technique kernel {tech}/{method}"
            ))
        }
    };
    Ok(v)
}
pub fn built_in_ring(ju: &str) -> Value {
    idx(&raw()["rings"], ju)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn three_complete_fengshui_original_source_goldens_all() {
        let oracle: Value = serde_json::from_str(include_str!(
            "../test-data/fengshui-three-techniques-original-oracle.json"
        ))
        .unwrap();
        let rows = oracle["cases"].as_array().unwrap();
        assert_eq!(rows.len(), 1722);
        let mut methods = std::collections::HashSet::new();
        for (i, row) in rows.iter().enumerate() {
            let tech = st(&row["tech"]);
            let method = st(&row["method"]);
            methods.insert(format!("{tech}/{method}"));
            let actual = compute(&json!({"tech":tech,"method":method,"args":row["args"]})).unwrap();
            assert_eq!(
                actual, row["expected"],
                "Windows independent JS case {i} {tech}/{method} inputs {}",
                row["args"]
            );
        }
        assert_eq!(methods.len(), 9);
    }
    #[test]
    fn three_complete_techniques_compute_and_fail_closed() {
        for (tech, method, arg) in [
            ("bazhai", "bazhai", json!({"zuoGua":"坎"})),
            ("daxuankong", "daxuankong", json!({"zuoShan":"子","yun":9})),
            ("shuifa", "shuifa13", json!("火局")),
        ] {
            let args = if tech == "shuifa" {
                json!([arg, built_in_ring("火局")])
            } else {
                json!([arg])
            };
            let req = json!({"tech":tech,"method":method,"args":args});
            let r = compute(&req).unwrap();
            assert!(r.is_object(), "{tech}/{method}: {r}");
        }
        assert!(compute(&json!({"tech":"bazhai","method":"fake","args":[]})).is_err());
    }
}
