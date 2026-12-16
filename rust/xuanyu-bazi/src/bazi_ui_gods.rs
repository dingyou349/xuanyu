//! Actual original UI ordered ShenSha token bases and MangPai structure.
use super::{array, tables, text};
use serde_json::{json, Map, Value};

fn unique(items: Vec<String>) -> Vec<String> {
    let mut result = Vec::new();
    for item in items {
        if !item.is_empty() && !result.contains(&item) {
            result.push(item);
        }
    }
    result
}
fn map(name: &str, key: &str) -> Vec<String> {
    array(&tables()["shen"][name][key])
        .iter()
        .map(|item| text(item).to_owned())
        .collect()
}
fn month_hits(key: &str, ziping: bool) -> Vec<String> {
    map("BAZI_MONTH_BRANCH", key).into_iter()
        .filter(|name| !ziping || (name != "天医" && name != "地医"))
        .collect()
}
fn equal(name: &str, key: &str, value: &str) -> bool {
    !value.is_empty() && text(&tables()["shen"][name][key]) == value
}
fn has(name: &str, value: &str) -> bool {
    array(&tables()["shen"][name])
        .iter()
        .any(|item| text(item) == value)
}

pub(super) fn flow_gods(four: &Value, gan: &str, zhi: &str) -> Value {
    if zhi.is_empty() { return json!([]); }
    let yg=text(&four["year"]["stem"]["cell"]);
    let yz=text(&four["year"]["branch"]["cell"]);
    let mz=text(&four["month"]["branch"]["cell"]);
    let dg=text(&four["day"]["stem"]["cell"]);
    let dz=text(&four["day"]["branch"]["cell"]);
    let ziping=text(&four["tianyiSchool"])=="ziping";
    let mut out=Vec::new();
    for (table,key) in [
        ("BAZI_DAY_YEAR_STEMS", format!("{yg}{zhi}")),
        ("BAZI_DAY_YEAR_STEMS", format!("{dg}{zhi}")),
        ("BAZI_DAY_STEMS", format!("{dg}{zhi}")),
        ("BAZI_DAY_BRANCH", format!("{dz}{zhi}")),
        ("BAZI_YEAR_DAY_BRANCH", format!("{yz}{zhi}")),
        ("BAZI_YEAR_BRANCH", format!("{yz}{zhi}")),
        ("BAZI_YEAR_DAY_BRANCH", format!("{dz}{zhi}")),
        ("BAZI_DAY_BRANCH", format!("{dz}{zhi}")),
    ] { out.extend(map(table,&key)); }
    out.extend(month_hits(&format!("{mz}{zhi}"),ziping));
    out.extend(month_hits(&format!("{mz}{gan}"),ziping));
    out.extend(map("BAZI_MONTH_STEMS",&format!("{mz}{gan}")));
    if equal("BAZI_JINYU",yg,zhi)||equal("BAZI_JINYU",dg,zhi){
        out.push("金舆".into());
    }
    if equal("BAZI_ZAISHA",yz,zhi)||equal("BAZI_ZAISHA",dz,zhi){
        out.push("灾煞".into());
    }
    if ziping && equal("BAZI_TIANYI_MED",mz,zhi){out.push("天医".into());}
    if equal("BAZI_YUEDEHE",mz,gan){out.push("月德合".into());}
    let tian=text(&tables()["shen"]["BAZI_TIANDEHE"][mz]);
    if !tian.is_empty()&&(tian==gan||tian==zhi){out.push("天德合".into());}
    json!(unique(out))
}
pub(super) fn four_pillar_gods(four: &Value, selector: &str) -> Value {
    let cells = |key: &str| {
        (
            text(&four[key]["stem"]["cell"]),
            text(&four[key]["branch"]["cell"]),
        )
    };
    let (yg, yz) = cells("year");
    let (mg, mz) = cells("month");
    let (dg, dz) = cells("day");
    let (tg, tz) = cells("time");
    let ziping = text(&four["tianyiSchool"]) == "ziping";
    let allow = |base: char| match base {
        'Y' => selector != "日",
        'D' => selector == "日" || selector == "年日",
        _ => true,
    };
    let mut out = Map::new();
    for (pillar, gan, zhi) in [
        ("year", yg, yz),
        ("month", mg, mz),
        ("day", dg, dz),
        ("time", tg, tz),
    ] {
        let mut list = Vec::new();
        let mut token = |base: char, name: &str, a: &str, b: &str| {
            if allow(base) {
                let key = format!("{a}{b}");
                list.extend(if name == "BAZI_MONTH_BRANCH" { month_hits(&key, ziping) } else { map(name, &key) });
            }
        };
        match pillar {
            "year" => {
                token('Y', "BAZI_DAY_YEAR_STEMS", yg, yz);
                token('D', "BAZI_DAY_YEAR_STEMS", dg, yz);
                token('A', "BAZI_DAY_STEMS", dg, yz);
                token('D', "BAZI_YEAR_DAY_BRANCH", dz, yz);
                token('D', "BAZI_DAY_BRANCH", dz, yz);
                token('M', "BAZI_MONTH_STEMS", mz, yg);
                token('M', "BAZI_MONTH_BRANCH", mz, yz);
                token('M', "BAZI_MONTH_BRANCH", mz, yg);
            }
            "month" => {
                token('Y', "BAZI_DAY_YEAR_STEMS", yg, mz);
                token('D', "BAZI_DAY_YEAR_STEMS", dg, mz);
                token('A', "BAZI_DAY_STEMS", dg, mz);
                token('Y', "BAZI_YEAR_DAY_BRANCH", yz, mz);
                token('Y', "BAZI_YEAR_BRANCH", yz, mz);
                token('D', "BAZI_YEAR_DAY_BRANCH", dz, mz);
                token('D', "BAZI_DAY_BRANCH", dz, mz);
                token('M', "BAZI_MONTH_STEMS", mz, mg);
                token('M', "BAZI_MONTH_BRANCH", mz, mg);
            }
            "day" => {
                token('Y', "BAZI_DAY_YEAR_STEMS", yg, dz);
                token('Y', "BAZI_YEAR_BRANCH", yg, dz);
                token('D', "BAZI_DAY_YEAR_STEMS", dg, dz);
                token('A', "BAZI_DAY_STEMS", dg, dz);
                token('Y', "BAZI_YEAR_DAY_BRANCH", yz, dz);
                token('Y', "BAZI_YEAR_BRANCH", yz, dz);
                token('M', "BAZI_MONTH_STEMS", mz, dg);
                token('M', "BAZI_MONTH_BRANCH", mz, dz);
                token('M', "BAZI_MONTH_BRANCH", mz, dg);
            }
            _ => {
                token('Y', "BAZI_DAY_YEAR_STEMS", yg, tz);
                token('D', "BAZI_DAY_YEAR_STEMS", dg, tz);
                token('A', "BAZI_DAY_STEMS", dg, tz);
                token('D', "BAZI_DAY_BRANCH", dz, tz);
                token('Y', "BAZI_YEAR_DAY_BRANCH", yz, tz);
                token('Y', "BAZI_YEAR_BRANCH", yz, tz);
                token('D', "BAZI_YEAR_DAY_BRANCH", dz, tz);
                token('D', "BAZI_DAY_BRANCH", dz, tz);
                token('M', "BAZI_MONTH_BRANCH", mz, tz);
                token('M', "BAZI_MONTH_BRANCH", mz, tg);
                token('M', "BAZI_MONTH_STEMS", mz, tg);
            }
        }
        for (base, name, key, result) in [
            ('Y', "BAZI_JINYU", yg, "金舆"),
            ('D', "BAZI_JINYU", dg, "金舆"),
            ('Y', "BAZI_ZAISHA", yz, "灾煞"),
            ('D', "BAZI_ZAISHA", dz, "灾煞"),
            ('M', "BAZI_TIANYI_MED", mz, "天医"),
        ] {
            if allow(base) && (name != "BAZI_TIANYI_MED" || ziping) && equal(name, key, zhi) {
                list.push(result.into());
            }
        }
        if equal("BAZI_YUEDEHE", mz, gan) {
            list.push("月德合".into());
        }
        let matched = text(&tables()["shen"]["BAZI_TIANDEHE"][mz]);
        if !matched.is_empty() && (matched == gan || matched == zhi) {
            list.push("天德合".into());
        }
        out.insert(pillar.into(), json!(unique(list)));
    }
    for (stems, keys) in [
        ([yg, mg, dg], ["year", "month", "day"]),
        ([dg, mg, tg], ["day", "month", "time"]),
    ] {
        let stem_set = unique(stems.iter().map(|stem| (*stem).to_owned()).collect());
        if stem_set.len() == 3
            && array(&tables()["shen"]["BAZI_SANQI"]).iter().any(|trio| {
                array(trio)
                    .iter()
                    .all(|stem| stem_set.iter().any(|item| item == text(stem)))
            })
        {
            for key in keys {
                let mut list = array(&out[key])
                    .iter()
                    .map(|item| text(item).to_owned())
                    .collect::<Vec<_>>();
                list.push("三奇".into());
                out.insert(key.into(), json!(unique(list)));
            }
        }
    }
    let day_gz = format!("{dg}{dz}");
    let mut list = array(&out["day"])
        .iter()
        .map(|item| text(item).to_owned())
        .collect::<Vec<_>>();
    for (name, label) in [
        ("BAZI_YINCHA", "阴差阳错"),
        ("BAZI_SHIE", "十恶大败"),
        ("BAZI_BAZHUAN", "八专"),
        ("BAZI_JIUCHOU", "九丑"),
    ] {
        if has(name, &day_gz) {
            list.push(label.into());
        }
    }
    let season = text(&tables()["shen"]["SEASON_OF_MONTH"][mz]);
    if array(&tables()["shen"]["BAZI_SIFEI"][season])
        .iter()
        .any(|item| text(item) == day_gz)
    {
        list.push("四废".into());
    }
    out.insert("day".into(), json!(unique(list)));
    Value::Object(out)
}

fn category(god: &str) -> &str {
    if matches!(god, "日元" | "日主")
        || array(&tables()["mang"]["TI_GODS"])
            .iter()
            .any(|item| text(item) == god)
    {
        "体"
    } else if array(&tables()["mang"]["YONG_GODS"])
        .iter()
        .any(|item| text(item) == god)
    {
        "用"
    } else {
        ""
    }
}
pub(super) fn mangpai(four: &Value) -> Value {
    let positions = [
        ("year", "年"),
        ("month", "月"),
        ("day", "日"),
        ("time", "时"),
    ];
    let cells:Vec<Value>=positions.iter().map(|(key,label)|{let pillar=&four[key];let stem=&pillar["stem"];let ben=&pillar["stemInBranch"][0];
        json!({"label":label,"role":if *key=="day"{"主"}else{"宾"},"gan":stem["cell"],"ganEl":stem["element"],"ganGod":if *key=="day"{"日元"}else{text(&stem["relative"])},"zhi":pillar["branch"]["cell"],"zhiEl":ben["element"],"zhiGod":ben["relative"]})}).collect();
    let mut tiyong = Vec::new();
    let mut seen = Vec::new();
    for cell in &cells {
        for field in ["ganGod", "zhiGod"] {
            let god = text(&cell[field]);
            let cat = category(god);
            if !cat.is_empty() && !seen.contains(&god) {
                seen.push(god);
                tiyong.push(json!({"god":if god=="日元"{"日主"}else{god},"cat":cat}));
            }
        }
    }
    let day = &cells[2];
    let mut bodies = Vec::new();
    for (god, el, where_) in [
        (text(&day["ganGod"]), text(&day["ganEl"]), "日干"),
        (text(&day["zhiGod"]), text(&day["zhiEl"]), "日支"),
    ] {
        if category(god) == "体" {
            bodies.push((if god == "日元" { "日主" } else { god }, el, where_));
        }
    }
    let mut zuogong = Vec::new();
    let mut gong_gods = Vec::new();
    let t = &tables()["mang"];
    for cell in cells.iter().filter(|cell| cell["role"] == "宾") {
        for (god, el, where_) in [
            (
                text(&cell["ganGod"]),
                text(&cell["ganEl"]),
                format!("{}干", text(&cell["label"])),
            ),
            (
                text(&cell["zhiGod"]),
                text(&cell["zhiEl"]),
                format!("{}支", text(&cell["label"])),
            ),
        ] {
            if category(god) != "用" {
                continue;
            }
            for (body, body_el, body_where) in &bodies {
                let kind = if text(&t["GEN"][*body_el]) == el {
                    "生"
                } else if text(&t["KE"][*body_el]) == el {
                    "克"
                } else {
                    continue;
                };
                gong_gods.extend([*body, god]);
                let body_label = text(&t["EL"][*body_el]);
                let target_label = text(&t["EL"][el]);
                let desc = if kind == "克" {
                    format!("{body_where}{body}({body_label})克取{where_}{god}({target_label}) — 取用做功")
                } else {
                    format!("{body_where}{body}({body_label})生{where_}{god}({target_label}) — 生用做功")
                };
                zuogong.push(json!({"from":format!("{body_where}·{body}"),"to":format!("{where_}·{god}"),"kind":kind,"text":desc}));
            }
        }
    }
    let feishen = unique(
        tiyong
            .iter()
            .filter(|item| item["god"] != "日主" && !gong_gods.contains(&text(&item["god"])))
            .map(|item| format!("{}({})", text(&item["god"]), text(&item["cat"])))
            .collect(),
    );
    let cells: Vec<Value> = cells
        .into_iter()
        .map(|mut cell| {
            cell.as_object_mut().unwrap().remove("ganEl");
            cell.as_object_mut().unwrap().remove("zhiEl");
            cell
        })
        .collect();
    json!({"cells":cells,"tiyong":tiyong,"zuogong":zuogong,"feishen":feishen,"note":"盲派结构·象法（参考）：主=日柱、宾=年月时；体=日主/比劫/印枭/食、用=财官伤；做功=主位之体取宾位之用。与扶抑/格局体系不同，刑冲合害为「动」之开关。"})
}

#[cfg(test)]
mod v3132_tests {
    use super::*;
    fn chart(yi: &str, tz: &str) -> Value {
        let col = |g: &str, z: &str| json!({"stem":{"cell":g},"branch":{"cell":z}});
        json!({"year":col("甲","子"),"month":col("丙","寅"),"day":col("戊","午"),"time":col("壬",tz),"tianyiSchool":yi})
    }
    fn contains(v: &Value, x: &str) -> bool { array(v).iter().any(|s| s.as_str()==Some(x)) }
    #[test]
    fn medical_school_natal_and_flow_are_mutually_exclusive() {
        for (school, expected) in [("xieji","戌"),("ziping","丑")] {
            for zhi in ["戌","丑","辰"] {
                let four=chart(school,zhi);
                assert_eq!(contains(&four_pillar_gods(&four,"年")["time"],"天医"),zhi==expected);
                assert_eq!(contains(&flow_gods(&four,"壬",zhi),"天医"),zhi==expected);
                assert_eq!(contains(&flow_gods(&four,"壬",zhi),"地医"),school=="xieji" && zhi=="辰");
            }
        }
    }
    #[test]
    fn month_de_and_day_branch_are_calculated() {
        let mut four=chart("xieji","子");
        four["day"]=json!({"stem":{"cell":"丁"},"branch":{"cell":"子"}});
        assert!(contains(&four_pillar_gods(&four,"年")["day"],"天德贵人"));
        assert!(contains(&flow_gods(&four,"丁","子"),"天德贵人"));
        four["month"]["branch"]["cell"]=json!("卯");
        four["day"]["stem"]["cell"]=json!("甲");
        assert!(contains(&four_pillar_gods(&four,"年")["day"],"月德贵人"));
        four["year"]=json!({"stem":{"cell":"丁"},"branch":{"cell":"巳"}});
        four["day"]["branch"]["cell"]=json!("子");
        assert!(contains(&four_pillar_gods(&four,"日")["year"],"破碎"));
    }
}
