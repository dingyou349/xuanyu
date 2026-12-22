//! Original baziLunarLocal pillar construction, phases, palaces and relations.
use super::{array, gods, js_string, tables, text, BRANCHES, STEMS};
use serde_json::{json, Map, Value};

fn empty_gods() -> Value {
    json!({"goodGods":[],"neutralGods":[],"badGods":[],"taisuiGods":[]})
}
fn short(label: &str) -> &str {
    match label {
        "比肩" => "比",
        "劫财" => "劫",
        "食神" => "食",
        "伤官" => "伤",
        "偏财" => "才",
        "正财" => "财",
        "七杀" => "杀",
        "正官" => "官",
        "偏印" => "枭",
        "正印" => "印",
        "日主" => "日元",
        _ => label,
    }
}
fn relation(day_gan: &str, gan: &str) -> String {
    short(text(
        &tables()["lunar"]["SHI_SHEN"][format!("{day_gan}{gan}")],
    ))
    .to_owned()
}
fn cell_node(cell: &str, relative: &str, stem: bool) -> Value {
    let t = &tables()["ui"];
    let (index, element, gua) = if stem {
        (
            STEMS.iter().position(|item| *item == cell),
            &t["GAN_ELEMENT"][cell],
            &t["GAN_GUA"][cell],
        )
    } else {
        (
            BRANCHES.iter().position(|item| *item == cell),
            &t["ZHI_ELEMENT"][cell],
            &t["ZHI_GUA"][cell],
        )
    };
    super::merge(
        empty_gods(),
        json!({"cell":cell,"element":text(element),"polar":if index.is_some_and(|index|index%2==0){"Positive"}else{"Negative"},"relative":short(relative),
        "gua":if gua.is_null(){&t["TRIGRAMS"][if stem {"乾"}else{"坤"}]}else{gua}}),
    )
}
fn gua(yao: &[Value]) -> Value {
    let trigrams = &tables()["ui"]["TRIGRAMS"];
    let find = |row: &[Value]| {
        trigrams
            .as_object()
            .unwrap()
            .values()
            .find(|trigram| array(&trigram["yao"]) == row)
            .unwrap_or(&trigrams["乾"])
    };
    let name = format!(
        "{}{}",
        text(&find(&yao[3..])["name"]),
        text(&find(&yao[..3])["name"])
    );
    json!({"name":name,"abrname":name,"desc":"","url":"","yao":yao})
}
pub(super) fn xun_empty(ganzi: &str) -> String {
    let Some(index) = array(&tables()["SixtyJiaZi"])
        .iter()
        .position(|item| text(item) == ganzi)
    else {
        return String::new();
    };
    let start = index / 10 * 10;
    format!(
        "{}{}",
        BRANCHES[(start + 10) % 12],
        BRANCHES[(start + 11) % 12]
    )
}
pub(super) fn chang_sheng(gan: &str, zhi: &str, phase: i32) -> String {
    let Some(branch) = BRANCHES.iter().position(|item| *item == zhi) else {
        return String::new();
    };
    let Some(stem) = STEMS.iter().position(|item| *item == gan) else {
        return String::new();
    };
    let source = &tables()["lunar"]["CHANG_SHENG_OFFSET"];
    let index = if phase == 0 || phase == 1 {
        let base = STEMS[stem - stem % 2];
        let offset = if phase == 1 && base == "戊" {
            4
        } else {
            super::integer(&source[base])
        };
        offset + branch as i32
    } else {
        super::integer(&source[gan])
            + if stem % 2 == 0 {
                branch as i32
            } else {
                -(branch as i32)
            }
    };
    text(&tables()["ui"]["CHANG_SHENG_SEQ"][index.rem_euclid(12) as usize]).to_owned()
}
pub(super) fn pillar(
    label: &str,
    ganzi: &str,
    day_gan: &str,
    day_stem: bool,
    phase: Option<i32>,
) -> Value {
    let mut chars = ganzi.chars();
    let gan = chars.next().map(|ch| ch.to_string()).unwrap_or_default();
    let zhi = chars.next().map(|ch| ch.to_string()).unwrap_or_default();
    let hidden = array(&tables()["lunar"]["ZHI_HIDE_GAN"][&zhi]);
    let relative = if day_stem {
        "日元".into()
    } else {
        relation(day_gan, &gan)
    };
    let hidden_nodes: Vec<Value> = hidden
        .iter()
        .map(|stem| cell_node(text(stem), &relation(day_gan, text(stem)), true))
        .collect();
    let stem = cell_node(&gan, &relative, true);
    let branch = cell_node(
        &zhi,
        hidden
            .first()
            .map(|stem| relation(day_gan, text(stem)))
            .as_deref()
            .unwrap_or(""),
        false,
    );
    let mut yao = array(&branch["gua"]["yao"]).to_vec();
    yao.extend_from_slice(array(&stem["gua"]["yao"]));
    let gua64 = gua(&yao);
    let hu_yao = [&yao[1..4], &yao[2..5]].concat();
    let tong_yao: Vec<Value> = yao
        .iter()
        .map(|bit| json!(if super::integer(bit) != 0 { 0 } else { 1 }))
        .collect();
    let nayin = if tables()["lunar"]["NAYIN"][ganzi].is_null() {
        text(&tables()["NaYin"][ganzi])
    } else {
        text(&tables()["lunar"]["NAYIN"][ganzi])
    };
    let element = nayin
        .chars()
        .last()
        .map(|ch| ch.to_string())
        .unwrap_or_default();
    let nayin_phase = BRANCHES
        .iter()
        .position(|item| *item == zhi)
        .map(|index| text(&tables()["ui"]["NAYIN_PHASE"][&element][index]))
        .unwrap_or("");
    super::merge(
        empty_gods(),
        json!({"zhu":label,"ganzi":ganzi,"ganZhi":ganzi,"stem":stem,"branch":branch,"stemInBranch":hidden_nodes,"naying":nayin,"nayingPhase":nayin_phase,
        "ganziPhase":phase.map(|phase|chang_sheng(day_gan,&zhi,phase)).unwrap_or_default(),"xunEmpty":xun_empty(ganzi),"zhiStarGod":{"gua":""},"gua64":gua64,"huGua":gua(&hu_yao),"tongGua":gua(&tong_yao),"huGuaUp":stem["gua"],"huGuaDown":branch["gua"]}),
    )
}
fn relations(four: &Value) -> Value {
    let collect = |part: &str| {
        ["year","month","day","time","tai","ming","shen"].iter().zip(["年","月","日","时","胎","命","身"]).map(|(key,label)|{
        let node=&four[key][part];json!({"cell":node["cell"],"zhu":label,"polar":node["polar"],"element":node["element"],"relative":node["relative"]})
    }).collect::<Vec<Value>>()
    };
    let stems = collect("stem");
    let branches = collect("branch");
    let mut result = Map::new();
    for (field, name, is_stem, min_unique) in [
        ("ganHe", "GAN_HE_RULES", true, None),
        ("ganCong", "GAN_CONG_RULES", true, None),
        ("ziHe6", "ZHI_HE6_RULES", false, None),
        ("ziHe3", "ZHI_HE3_RULES", false, Some(2)),
        ("ziHui", "ZHI_HUI_RULES", false, None),
        ("ziXing", "ZHI_XING_RULES", false, Some(2)),
        ("ziCong", "ZHI_CONG_RULES", false, None),
        ("ziCuan", "ZHI_CUAN_RULES", false, None),
        ("ziPo", "ZHI_PO_RULES", false, None),
    ] {
        let items = if is_stem { &stems } else { &branches };
        let mut map = Map::new();
        for rule in array(&tables()["ui"][name]) {
            let cells = array(&rule["cells"]);
            let mut counts: Vec<(&str, usize)> = Vec::new();
            for cell in cells {
                let cell = text(cell);
                if let Some((_, count)) = counts.iter_mut().find(|(key, _)| *key == cell) {
                    *count += 1;
                } else {
                    counts.push((cell, 1));
                }
            }
            let mut matched = Vec::new();
            let mut unique = 0;
            for (cell, need) in &counts {
                let found: Vec<Value> = items
                    .iter()
                    .filter(|item| text(&item["cell"]) == *cell)
                    .cloned()
                    .collect();
                if found.len() >= *need {
                    unique += 1;
                    matched.extend(found);
                }
            }
            let self_rule = counts.len() == 1 && cells.len() > 1;
            if self_rule && matched.len() >= cells.len()
                || !self_rule && unique >= min_unique.unwrap_or(cells.len())
            {
                let key_name = if field == "ziXing" && cells.len() == 3 && unique == 2 {
                    let ordered: String = cells
                        .iter()
                        .map(text)
                        .filter(|c| matched.iter().any(|m| text(&m["cell"]) == *c))
                        .collect();
                    format!("{ordered}相刑（{}之二支）", text(&rule["key"]))
                } else {
                    text(&rule["key"]).into()
                };
                map.insert(key_name, Value::Array(matched));
            }
        }
        result.insert(field.into(), Value::Object(map));
    }
    Value::Object(result)
}
fn shufa(year: &str, month: &str, time: &str) -> Result<(String, String), String> {
    let year_gan = year
        .chars()
        .next()
        .map(|ch| ch.to_string())
        .unwrap_or_default();
    let month_zhi = month
        .chars()
        .nth(1)
        .map(|ch| ch.to_string())
        .unwrap_or_default();
    let time_zhi = time
        .chars()
        .nth(1)
        .map(|ch| ch.to_string())
        .unwrap_or_default();
    let y = STEMS
        .iter()
        .position(|value| *value == year_gan)
        .ok_or("Invalid UI year pillar")? as i32;
    let m = (BRANCHES
        .iter()
        .position(|value| *value == month_zhi)
        .ok_or("Invalid UI month pillar")? as i32
        + 10)
        % 12
        + 1;
    let h = BRANCHES
        .iter()
        .position(|value| *value == time_zhi)
        .ok_or("Invalid UI time pillar")? as i32
        + 1;
    let yin = (y % 5 * 2 + 2) % 10;
    let mut mg = 26 - m - h;
    if mg > 12 {
        mg -= 12;
    }
    let sg = (32 - m - h - 1).rem_euclid(12) + 1;
    let make = |number: i32| {
        let branch = (number + 1) % 12;
        let stem = (yin + (branch + 10) % 12) % 10;
        format!("{}{}", STEMS[stem as usize], BRANCHES[branch as usize])
    };
    Ok((make(mg), make(sg)))
}

/// v3.17.0 身宫「星命式·逢酉安身」：与 `baziLunarLocal.computeShenFengYou` / Java `setupShengFengYou` 同式。
fn fengyou_shen(month: &str, time: &str) -> Result<String, String> {
    let month_gan = month.chars().next().map(|ch| ch.to_string()).unwrap_or_default();
    let month_zhi = month.chars().nth(1).map(|ch| ch.to_string()).unwrap_or_default();
    let time_zhi = time.chars().nth(1).map(|ch| ch.to_string()).unwrap_or_default();
    let g = STEMS.iter().position(|v| *v == month_gan).ok_or("Invalid UI month stem")? as i32;
    let mz = BRANCHES.iter().position(|v| *v == month_zhi).ok_or("Invalid UI month branch")? as i32;
    let t = BRANCHES.iter().position(|v| *v == time_zhi).ok_or("Invalid UI time branch")? as i32;
    let month_no = |zi: i32| ((zi - 2).rem_euclid(12)) + 1;
    let m = month_no(mz);
    let zi = ((m - 1) - (t - 9)).rem_euclid(12);
    let gan = (g + month_no(zi) - m).rem_euclid(10);
    Ok(format!("{}{}", STEMS[gan as usize], BRANCHES[zi as usize]))
}

fn fangwei_gan_gua_name(gan: &str, season_zhi: &str) -> &'static str {
    let spring_summer = matches!(season_zhi, "寅" | "卯" | "辰" | "巳" | "午" | "未");
    match gan {
        "甲" | "乙" => "震",
        "丙" | "丁" => "离",
        "庚" | "辛" => "兑",
        "壬" | "癸" => "坎",
        "戊" => if spring_summer { "巽" } else { "乾" },
        "己" => if spring_summer { "坤" } else { "艮" },
        _ => "",
    }
}

fn apply_fangwei_gua(four: &mut Value) {
    let trigrams = &tables()["ui"]["TRIGRAMS"];
    let mon_zhi = text(&four["month"]["branch"]["cell"]).to_owned();
    for key in ["year", "month", "day", "time", "tai", "ming", "shen"] {
        let stem_cell = text(&four[key]["stem"]["cell"]).to_owned();
        let branch_cell = text(&four[key]["branch"]["cell"]).to_owned();
        if stem_cell.is_empty() || branch_cell.is_empty() {
            continue;
        }
        let season_zhi = if key == "tai" { branch_cell.as_str() } else { mon_zhi.as_str() };
        let up_name = fangwei_gan_gua_name(&stem_cell, season_zhi);
        if up_name.is_empty() || trigrams[up_name].is_null() {
            continue;
        }
        let up = trigrams[up_name].clone();
        let mut yao = array(&four[key]["branch"]["gua"]["yao"]).to_vec();
        yao.extend_from_slice(array(&up["yao"]));
        let gua64 = gua(&yao);
        let hu_yao = [&yao[1..4], &yao[2..5]].concat();
        let tong_yao: Vec<Value> = yao
            .iter()
            .map(|bit| json!(if super::integer(bit) != 0 { 0 } else { 1 }))
            .collect();
        four[key]["stem"]["gua"] = up.clone();
        four[key]["gua64"] = gua64;
        four[key]["huGua"] = gua(&hu_yao);
        four[key]["tongGua"] = gua(&tong_yao);
        four[key]["huGuaUp"] = up;
    }
}
pub(super) fn four_columns(calendar: &Value, params: &Value) -> Result<Value, String> {
    let phase = params
        .get("phaseType")
        .map(js_string)
        .filter(|phase| matches!(phase.as_str(), "0" | "1" | "2"))
        .map(|phase| phase.parse::<i32>().unwrap())
        .unwrap_or(2);
    let pillars = &calendar["pillars"];
    let day = text(&pillars["day"]);
    let day_gan = day
        .chars()
        .next()
        .map(|ch| ch.to_string())
        .ok_or("Missing UI calendar day pillar")?;
    let mut four = Map::new();
    for (key, input, label) in [
        ("year", "year", "年"),
        ("month", "month", "月"),
        ("day", "day", "日"),
        ("time", "hour", "时"),
    ] {
        let ganzi = text(&pillars[input]);
        if ganzi.chars().count() != 2 {
            return Err(format!("Missing UI calendar {input} pillar"));
        }
        four.insert(
            key.into(),
            pillar(label, ganzi, &day_gan, key == "day", Some(phase)),
        );
    }
    let (ming, shen) = match params["minggongMethod"].as_str() {
        Some("shufa") => shufa(
            text(&pillars["year"]),
            text(&pillars["month"]),
            text(&pillars["hour"]),
        )?,
        Some("fengyou") => (
            text(&calendar["eightChar"]["mingGong"]).into(),
            fengyou_shen(text(&pillars["month"]), text(&pillars["hour"]))?,
        ),
        _ => (
            text(&calendar["eightChar"]["mingGong"]).into(),
            text(&calendar["eightChar"]["shenGong"]).into(),
        ),
    };
    for (key, label, ganzi) in [
        ("tai", "胎", text(&calendar["eightChar"]["taiYuan"])),
        ("ming", "命", &ming),
        ("shen", "身", &shen),
    ] {
        four.insert(key.into(), pillar(label, ganzi, &day_gan, false, None));
    }
    for key in [
        "ganHe", "ganCong", "ziHe6", "ziHe3", "ziHui", "ziXing", "ziCong", "ziCuan", "ziPo",
    ] {
        four.insert(key.into(), json!({}));
    }
    four.insert(
        "ming12".into(),
        json!({"zhi":four["ming"]["branch"]["cell"]}),
    );
    let mut four = Value::Object(four);
    if params["guaScheme"] == "fangwei" {
        apply_fangwei_gua(&mut four);
    }
    four["tianyiSchool"] = json!(if text(&params["tianyiSchool"]) == "ziping" { "ziping" } else { "xieji" });
    let gods = gods::four_pillar_gods(&four, text(&params["godKeyPos"]));
    for key in ["year", "month", "day", "time"] {
        four[key]["shenSha"] = gods[key].clone();
        four[key]["neutralGods"] = gods[key].clone();
    }
    // v3.16.0: 三元（胎元/命宫/身宫）神煞与四柱同一套查法（排除整盘三奇）。
    for key in ["tai", "ming", "shen"] {
        let has_cell = !text(&four[key]["stem"]["cell"]).is_empty()
            || !text(&four[key]["branch"]["cell"]).is_empty();
        if has_cell {
            let mut probe = four.clone();
            probe["time"] = four[key].clone();
            let ss = gods::four_pillar_gods(&probe, text(&params["godKeyPos"]));
            let filtered: Vec<Value> = array(&ss["time"])
                .iter()
                .filter(|v| v.as_str() != Some("三奇"))
                .cloned()
                .collect();
            four[key]["shenSha"] = Value::Array(filtered.clone());
            four[key]["neutralGods"] = Value::Array(filtered);
        }
    }
    let rel = relations(&four);
    Ok(super::merge(four, rel))
}
