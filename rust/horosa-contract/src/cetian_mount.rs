//! 策天飞星 AI 正文：复现参考 webcetiansrv 的完整段落，而非仅格式化命盘。
//! 排盘和移语规则分别调用已验证的独立原版引擎；不完整输入直接返回错误。
use crate::shusuan_kinastro::row;
use horosa_ephe::{EphemerisSession, SPEED};
use serde_json::{json, Map, Value};
use std::sync::OnceLock;

const BR: [&str; 12] = [
    "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥",
];
const STEM: [&str; 10] = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
const MONTHS: [&str; 12] = [
    "正月",
    "二月",
    "三月",
    "四月",
    "五月",
    "六月",
    "七月",
    "八月",
    "九月",
    "十月",
    "十一月",
    "十二月",
];
const HOURS: [&str; 12] = [
    "子時(23-01)",
    "丑時(01-03)",
    "寅時(03-05)",
    "卯時(05-07)",
    "辰時(07-09)",
    "巳時(09-11)",
    "午時(11-13)",
    "未時(13-15)",
    "申時(15-17)",
    "酉時(17-19)",
    "戌時(19-21)",
    "亥時(21-23)",
];
const MONK: [&str; 12] = [
    "命宮",
    "衣鉢宮",
    "徒弟宮",
    "本師宮",
    "小師宮",
    "人刀宮",
    "僧道宮",
    "疾厄宮",
    "遊行宮",
    "師號宮",
    "福德宮",
    "相品宮",
];

fn display_constants() -> &'static Value {
    static TABLE: OnceLock<Value> = OnceLock::new();
    TABLE.get_or_init(|| {
        serde_json::from_str(include_str!("cetian_display_constants.json"))
            .expect("reference display rules")
    })
}
fn yiyu_tables() -> &'static Value {
    static TABLE: OnceLock<Value> = OnceLock::new();
    TABLE.get_or_init(|| {
        serde_json::from_str(include_str!(
            "../../horosa-cnyibu/resources/cetian-yiyu-original-source-tables.json"
        ))
        .expect("reference yiyu rules")
    })
}
fn s(v: &Value) -> &str {
    v.as_str().unwrap_or("")
}
fn n(v: &Value) -> i64 {
    v.as_i64().unwrap_or(0)
}
fn arr(v: &Value) -> &[Value] {
    v.as_array().map(Vec::as_slice).unwrap_or(&[])
}
fn object(v: &Value) -> impl Iterator<Item = (&String, &Value)> {
    v.as_object().into_iter().flat_map(|o| o.iter())
}
fn bn(v: &Value) -> &'static str {
    BR[n(v).rem_euclid(12) as usize]
}
fn line(label: impl AsRef<str>, value: impl Into<Value>) -> Value {
    row(label.as_ref(), &value.into())
}
fn section(title: impl AsRef<str>, rows: Vec<Value>) -> Value {
    json!({"title":title.as_ref(),"rows":rows})
}
fn flag(p: &Value, key: &str) -> bool {
    match p.get(key) {
        None | Some(Value::Null) => true,
        Some(Value::Bool(v)) => *v,
        Some(v) => !["0", "false", "no", "off", ""]
            .contains(&s_or_number(v).trim().to_lowercase().as_str()),
    }
}
fn s_or_number(v: &Value) -> String {
    match v {
        Value::String(x) => x.clone(),
        Value::Null => String::new(),
        _ => v.to_string(),
    }
}
fn pyfloat(v: &Value) -> String {
    let x = v.as_f64().unwrap_or(0.0);
    if x.fract() == 0.0 {
        format!("{x:.1}")
    } else {
        x.to_string()
    }
}
/// Reference `format_timezone_label` formats the parsed offset to the
/// nearest minute, including half-hour and quarter-hour timezones.
fn timezone_label(hours: f64) -> String {
    let minutes = (hours.abs() * 60.0).round_ties_even() as i64;
    let sign = if hours < 0.0 && minutes > 0 { '-' } else { '+' };
    format!("UTC{sign}{:02}:{:02}", minutes / 60, minutes % 60)
}
fn day_name(day: usize) -> String {
    let units = [
        "", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十",
    ];
    if day <= 10 {
        format!("初{}", units[day])
    } else if day < 20 {
        format!("十{}", units[day - 10])
    } else if day == 20 {
        "二十".into()
    } else if day < 30 {
        format!("廿{}", units[day - 20])
    } else {
        "三十".into()
    }
}
fn xiu(chart: &Value) -> Result<Value, String> {
    let jd = chart["julian_day"].as_f64().ok_or("missing Julian day")?;
    // Reference compute_cetian_ziwei_chart sets an empty ephemeris path; its
    // compute_xiu uses the resulting Moshier apparent solar longitude.
    let lon = EphemerisSession::new(None)?.planet(jd, 0, 4 | SPEED)?[0].rem_euclid(360.0);
    if !lon.is_finite() {
        return Err("invalid solar longitude".into());
    }
    let source = yiyu_tables();
    let mut boundaries = arr(&source["YIYU_XIU_ECLIPTIC"]).to_vec();
    boundaries.sort_by(|a, b| a[1].as_f64().unwrap().total_cmp(&b[1].as_f64().unwrap()));
    let lookup = |raw: f64| {
        let angle = raw.rem_euclid(360.0);
        let mut previous = s(&boundaries.last().unwrap()[0]);
        for entry in &boundaries {
            if angle < entry[1].as_f64().unwrap() {
                break;
            }
            previous = s(&entry[0]);
        }
        previous.to_string()
    };
    let m = n(&chart["ming_gong_branch"]);
    let shen = n(&chart["shen_gong_branch"]);
    let rounded = (lon * 10000.0).round_ties_even() / 10000.0;
    Ok(json!({
        "sun_lon":rounded,"sun_xiu":lookup(lon),
        "qian_sanri_gong":(m+2).rem_euclid(12),"hou_sanri_gong":(m-2).rem_euclid(12),
        "qian_sanri_xiu":lookup(lon+3.0),"hou_sanri_xiu":lookup(lon-3.0),
        "ming_fenye":source["YIYU_XIU_FENYE"][m.to_string()],
        "shen_fenye":source["YIYU_XIU_FENYE"][shen.to_string()],
        "note":"三日宮:如命立午宮,順數至申為前三日,逆數至辰為後三日;前管前四十五年吉凶,後管後四十五年。推三日宮必先推太陽躔在何宿度,而後推宮分前後三日之宮度。見刑杖主官非重重,見虛哭主孝服疊疊,見耗刃主性情凶暴,見姚異主淫亂下賤。躔宿按現代距星黃經界實算;原書分野宿度為古赤道舊制,收入分野資料。"
    }))
}
fn assemble_yiyu(chart: &Value, params: &Value) -> Result<Value, String> {
    let year = params
        .get("liunianYear")
        .and_then(|v| v.as_i64().or_else(|| s(v).parse().ok()))
        .filter(|year| (1..=9999).contains(year))
        .ok_or("策天需要有效的流年年份")?;
    let shun = (s(&chart["yin_yang"]) == "陽" && s(&chart["gender"]) == "男")
        || (s(&chart["yin_yang"]) == "陰" && s(&chart["gender"]) == "女");
    let start = if s(&chart["daxian_mode"]) == "legacy" {
        if shun {
            &chart["ming_gong_branch"]
        } else {
            &chart["shen_gong_branch"]
        }
    } else if s(&chart["yin_yang"]) == "陽" {
        &chart["ming_gong_branch"]
    } else {
        &chart["shen_gong_branch"]
    };
    let mode = |key: &str, default: &str, other: &str| {
        if s(&params[key]).eq_ignore_ascii_case(other) {
            other.to_string()
        } else {
            default.to_string()
        }
    };
    let display_birth_year = chart["lunar_year"].as_i64().ok_or("策天缺少农历生年")?;
    let astronomical_birth_year = if display_birth_year < 0 {
        display_birth_year + 1
    } else {
        display_birth_year
    };
    let mut p = json!({
        "year_stem":chart["lunar_year_stem"], "year_branch":chart["lunar_year_branch"],
        "lunar_month":chart["lunar_month"], "lunar_day":chart["lunar_day"],
        "hour_branch":chart["hour_branch"], "ming_gong_branch":chart["ming_gong_branch"],
        "shen_gong_branch":chart["shen_gong_branch"], "palaces":chart["palaces"],
        "liunian_year":year, "birth_lunar_year":astronomical_birth_year,
        "liunian_branch":(year-4).rem_euclid(12), "liunian_stem":(year-4).rem_euclid(10),
        "tianluo_mode":mode("tianluoMode","benshu","zhongtian"),
        "qisha_mode":mode("liunianQishaMode","shengshi","suishu"),
        "is_shun":shun,"start_branch":start,
    });
    let calc = |method: &str, p: &Value| horosa_cnyibu::cetian_yiyu::compute(method, p);
    let zy = calc("compute_zayao", &p)?;
    p["zayao"] = zy[0].clone();
    let mut out = Map::new();
    out.insert("zayao".into(), zy[0].clone());
    out.insert("zayao_notes".into(), zy[1].clone());
    for (method, key) in [
        ("compute_liunian", "liunian"),
        ("compute_shensha", "shensha"),
        ("compute_huizhao", "huizhao"),
        ("compute_yunxian", "yunxian"),
        ("compute_bianyao", "bianyao"),
        ("match_duanjue", "duanjue"),
        ("compute_yinyang_gong", "yinyang_gong"),
        ("compute_nayin", "nayin"),
        ("collect_xingge_verses", "xingge_verses"),
        ("ruyuan_month_row", "ruyuan_month"),
    ] {
        out.insert(key.into(), calc(method, &p)?);
    }
    out.insert("xiu".into(), xiu(chart)?);
    Ok(Value::Object(out))
}
fn branch_map_text(map: &Value) -> String {
    object(map)
        .map(|(name, b)| format!("{name}:{}", bn(b)))
        .collect::<Vec<_>>()
        .join("  ")
}

fn yiyu_sections(chart: &Value, yiyu: &Value, p: &Value) -> Vec<Value> {
    let mut sections = Vec::new();
    let y = &yiyu["yunxian"];
    let mut rows = Vec::new();
    for d in arr(&y["daxian"]) {
        let mut val = format!(
            "{}({})·{}·步位{}",
            s(&d["palace"]),
            s(&d["branch_name"]),
            s(&d["xian_name"]),
            s(&d["buwei"])
        );
        if d["ji"] == true {
            val.push_str("·忌限");
        }
        rows.push(line(s(&d["range"]), val));
    }
    rows.push(line("步位诀", y["buwei_note"].clone()));
    sections.push(section("运限", rows));
    let tong = arr(&y["tongxian"])
        .iter()
        .map(|t| {
            format!(
                "{}岁{}({})",
                n(&t["age"]),
                s(&t["palace"]),
                s(&t["branch_name"])
            )
        })
        .collect::<Vec<_>>()
        .join("  ");
    sections.push(section(
        "童限",
        vec![
            line("童限十五岁", tong),
            line(
                "起童限诀",
                "一命二财三疾厄,四妻五福顺行流,六岁却从官禄位,循环十五满童周",
            ),
        ],
    ));
    let mut rows = Vec::new();
    for x in arr(&y["xiongxian"]) {
        let ages = if arr(&x["ages"]).is_empty() {
            "—".to_string()
        } else {
            arr(&x["ages"])
                .iter()
                .map(s_or_number)
                .collect::<Vec<_>>()
                .join("/")
        };
        let stars = arr(&x["stars"]).iter().map(s).collect::<Vec<_>>().join("/");
        rows.push(line(
            format!("{stars}({ages}岁)"),
            format!("{}〔{}〕", s(&x["text"]), s(&x["hit"])),
        ));
    }
    if !arr(&y["jixian"]).is_empty() {
        let names = arr(&y["jixian"])
            .iter()
            .map(|j| format!("{}限", s(&j["branch_name"])))
            .collect::<Vec<_>>()
            .join("、");
        rows.push(line("忌限", format!("{names}(大限十二宫生人所值之处)")));
    }
    if !rows.is_empty() {
        sections.push(section("凶限提示", rows));
    }
    let hz = &yiyu["huizhao"];
    sections.push(section(
        "会照",
        vec![
            line(
                "四正",
                json!(arr(&hz["sizheng"]).iter().map(bn).collect::<Vec<_>>()),
            ),
            line(
                "三合夹照",
                json!(arr(&hz["sanhe"]).iter().map(bn).collect::<Vec<_>>()),
            ),
            line("对照", bn(&hz["duizhao"])),
            line("福分诀", hz["note"].clone()),
        ],
    ));
    let yg = &yiyu["yinyang_gong"];
    let mut rows = arr(&yg["items"])
        .iter()
        .map(|i| {
            line(
                format!(
                    "{}({}星·{}{}宫)",
                    s(&i["star"]),
                    s(&i["yinyang"]),
                    s(&i["branch_name"]),
                    s(&i["gong_yinyang"])
                ),
                i["verdict"].clone(),
            )
        })
        .collect::<Vec<_>>();
    rows.push(line("通则", yg["note"].clone()));
    sections.push(section("阴阳宫", rows));
    let mut rows = Vec::new();
    for v in arr(&yiyu["xingge_verses"]) {
        if !s(&v["jie"]).is_empty() {
            rows.push(line(
                format!("{}·{}宫·星解", s(&v["star"]), s(&v["branch_name"])),
                v["jie"].clone(),
            ));
        }
        if !s(&v["yunxian"]).is_empty() {
            rows.push(line(
                format!("{}·运限歌", s(&v["star"])),
                v["yunxian"].clone(),
            ));
        }
    }
    if !rows.is_empty() {
        sections.push(section("星解与运限歌", rows));
    }
    let ln = &yiyu["liunian"];
    if flag(p, "showLiunian") {
        sections.push(section(
            "流年飞星",
            vec![
                line(
                    "流年",
                    format!(
                        "{}年·太岁{}·虚岁{}",
                        n(&ln["liunian_year"]),
                        bn(&ln["branch"]),
                        n(&ln["xu_sui"])
                    ),
                ),
                line("主序十二星", branch_map_text(&ln["zhuxu"])),
                line("飞哭", format!("{}宫", bn(&ln["feiku"]))),
                line("小哭", format!("{}宫(太岁六合)", bn(&ln["xiaoku"]))),
                line(
                    "红鸾天喜",
                    format!("红鸾{} 天喜{}", bn(&ln["hongluan"]), bn(&ln["tianxi"])),
                ),
            ],
        ));
        sections.push(section(
            "流年七煞",
            vec![
                line("七煞", branch_map_text(&ln["qisha"])),
                line(
                    "三台八座",
                    format!("三台{} 八座{}", bn(&ln["santai"]), bn(&ln["bazuo"])),
                ),
                line(
                    "起法",
                    if s(&ln["qisha_mode"]) != "suishu" {
                        "生时法(七煞星逐年飞例/飞星赋)"
                    } else {
                        "岁数法(起外缠诸星例,一岁一宫)"
                    },
                ),
            ],
        ));
        sections.push(section(
            "十七飞星",
            arr(&ln["shiqi"])
                .iter()
                .map(|i| {
                    line(
                        format!("{}({})", s(&i["star"]), bn(&i["branch"])),
                        i["text"].clone(),
                    )
                })
                .collect(),
        ));
    }
    let ss = &yiyu["shensha"];
    if flag(p, "showShensha") {
        let mut rows = arr(&ss["suiqian"])
            .iter()
            .map(|i| {
                line(
                    format!("{}({})", s(&i["name"]), bn(&i["branch"])),
                    i["text"].clone(),
                )
            })
            .collect::<Vec<_>>();
        rows.push(line("异说", ss["suiqian_note"].clone()));
        sections.push(section("神煞·岁前", rows));
        sections.push(section(
            "神煞·岁后",
            arr(&ss["suihou"])
                .iter()
                .map(|i| {
                    let note = s(&i["note"]);
                    line(
                        s(&i["name"]),
                        format!(
                            "{}{}",
                            bn(&i["branch"]),
                            if note.is_empty() {
                                String::new()
                            } else {
                                format!("({note})")
                            }
                        ),
                    )
                })
                .collect(),
        ));
        let mut rows = Vec::new();
        for (key, prefix) in [("niangan_benming", "本命"), ("niangan_liunian", "流年")] {
            for i in arr(&ss[key]) {
                rows.push(line(
                    format!("{prefix}·{}", s(&i["name"])),
                    bn(&i["branch"]),
                ));
            }
        }
        sections.push(section("神煞·年干", rows));
        sections.push(section(
            "神煞·月煞",
            arr(&ss["yuesha"])
                .iter()
                .map(|i| {
                    line(
                        format!("{}({})", s(&i["name"]), bn(&i["branch"])),
                        i["text"].clone(),
                    )
                })
                .collect(),
        ));
    }
    let x = &yiyu["xiu"];
    if flag(p, "showXiu") {
        sections.push(section(
            "三日宫",
            vec![
                line(
                    "太阳躔宿",
                    format!(
                        "{}(黄经{:.2}°)",
                        s(&x["sun_xiu"]),
                        x["sun_lon"].as_f64().unwrap()
                    ),
                ),
                line(
                    "前三日宫",
                    format!(
                        "{}宫·{}(管前四十五年)",
                        bn(&x["qian_sanri_gong"]),
                        s(&x["qian_sanri_xiu"])
                    ),
                ),
                line(
                    "后三日宫",
                    format!(
                        "{}宫·{}(管后四十五年)",
                        bn(&x["hou_sanri_gong"]),
                        s(&x["hou_sanri_xiu"])
                    ),
                ),
                line("说明", x["note"].clone()),
            ],
        ));
        let table = &yiyu_tables()["YIYU_XIU_FENYE"];
        let mut rows = Vec::new();
        for b in 0..12 {
            let f = &table[b.to_string()];
            let txt = arr(&f["xiu"])
                .iter()
                .map(|item| format!("{}{}", s(&item[0]), s_or_number(&item[1])))
                .collect::<Vec<_>>()
                .join(" ");
            rows.push(line(
                format!("{}·{}", BR[b], s(&f["guo"])),
                format!(
                    "{}·{}·{}·{}",
                    s(&f["sign"]),
                    s(&f["xingci"]),
                    txt,
                    s(&f["region"])
                ),
            ));
        }
        rows.push(line(
            "命宫分野",
            format!(
                "{}·{}({})",
                bn(&chart["ming_gong_branch"]),
                s(&x["ming_fenye"]["sign"]),
                s(&x["ming_fenye"]["xingci"])
            ),
        ));
        rows.push(line(
            "身宫分野",
            format!(
                "{}·{}({})",
                bn(&chart["shen_gong_branch"]),
                s(&x["shen_fenye"]["sign"]),
                s(&x["shen_fenye"]["xingci"])
            ),
        ));
        sections.push(section("廿八宿分野", rows));
    }
    let by = &yiyu["bianyao"];
    if flag(p, "showBianyao") {
        let mut rows = Vec::new();
        for (key, prefix) in [("benming", "本命"), ("liunian", "流年")] {
            for i in arr(&by[key]) {
                rows.push(line(
                    format!("{prefix}·{}({})", s(&i["bianyao"]), s(&i["gong"])),
                    format!(
                        "{}{}",
                        s(&i["yao"]),
                        if i["xiong"] == true { "·凶" } else { "" }
                    ),
                ));
            }
        }
        for i in arr(&by["guanxing"]) {
            let note = s(&i["note"]);
            rows.push(line(
                s(&i["name"]),
                format!(
                    "{}{}",
                    s(&i["yao"]),
                    if note.is_empty() {
                        String::new()
                    } else {
                        format!("({note})")
                    }
                ),
            ));
        }
        rows.push(line("解曰", by["jieyue"].clone()));
        sections.push(section("十干变曜", rows));
    }
    let zy = &yiyu["zayao"];
    if flag(p, "showZaYao") && !object(zy).next().is_none() {
        sections.push(section(
            "杂曜",
            object(zy)
                .map(|(name, b)| {
                    line(
                        format!("{name}({})", bn(b)),
                        yiyu["zayao_notes"][name].clone(),
                    )
                })
                .collect(),
        ));
    }
    if flag(p, "showDuanjue") && !arr(&yiyu["duanjue"]).is_empty() {
        sections.push(section(
            "断诀",
            arr(&yiyu["duanjue"])
                .iter()
                .map(|i| {
                    line(
                        format!("{}·{}", s(&i["group"]), s(&i["title"])),
                        format!("{}〔{}〕", s(&i["text"]), s(&i["source"])),
                    )
                })
                .collect(),
        ));
    }
    let lore = &yiyu_tables()["CETIAN_STAR_LORE"];
    let rows = object(lore)
        .map(|(star, l)| {
            let dedi = arr(&l["dedi"]).iter().map(bn).collect::<String>();
            let aliases = arr(&l["aliases"])
                .iter()
                .map(s)
                .collect::<Vec<_>>()
                .join("/");
            let mut val = format!("{}·别名{}·得地{}", s(&l["yinyang"]), aliases, dedi);
            if !s(&l["shidi"]).is_empty() {
                val.push_str(&format!("·失地为{}", s(&l["shidi"])));
            }
            line(star, val)
        })
        .collect();
    sections.push(section("星曜别名", rows));
    sections
}

fn palace_rows(palace: &Value, yiyu: Option<&Value>, params: &Value) -> Vec<Value> {
    let stem = s(&palace["stem_name"]);
    let branch = n(&palace["branch"]);
    let mut rows = vec![
        line("宫名", palace["name"].clone()),
        line(
            if stem.is_empty() { "地支" } else { "干支" },
            format!("{}{}", stem, s(&palace["branch_name"])),
        ),
        line("正曜", palace["stars"].clone()),
        line("副曜", palace["aux_stars"].clone()),
    ];
    if flag(params, "showBrightness") {
        rows.push(line("亮度", palace["brightness"].clone()));
    }
    if let Some(y) = yiyu {
        if flag(params, "showZaYao") {
            let zy = object(&y["zayao"])
                .filter(|(_, b)| n(b) == branch)
                .map(|(name, _)| name.as_str())
                .collect::<Vec<_>>();
            if !zy.is_empty() {
                rows.push(line("杂曜", json!(zy)));
            }
        }
        let xian = arr(&y["yunxian"]["daxian"])
            .iter()
            .find(|d| n(&d["branch"]) == branch);
        if let Some(d) = xian {
            let mut val = format!(
                "{}·{}·步位{}",
                s_or_number(&palace["da_xian"]),
                s(&d["xian_name"]),
                s(&d["buwei"])
            );
            if d["ji"] == true {
                val.push_str("·忌限");
            }
            rows.push(line("大限", val));
        } else {
            rows.push(line("大限", palace["da_xian"].clone()));
        }
        if flag(params, "showLiunian") {
            let ln = &y["liunian"];
            let mut names: Vec<String> = object(&ln["zhuxu"])
                .chain(object(&ln["qisha"]))
                .filter(|(_, b)| n(b) == branch)
                .map(|(name, _)| name.clone())
                .collect();
            if n(&ln["feiku"]) == branch {
                names.push("飞哭".into());
            }
            if n(&ln["xiaoku"]) == branch {
                names.push("小哭".into());
            }
            if !names.is_empty() {
                rows.push(line("流年", json!(names)));
            }
        }
        let hz = &y["huizhao"]["per_palace"][branch.to_string()];
        if !arr(hz).is_empty() {
            rows.push(line("会照", hz.clone()));
        }
    } else {
        rows.push(line("大限", palace["da_xian"].clone()));
    }
    if flag(params, "showSihua") && !object(&palace["sihua"]).next().is_none() {
        rows.push(line("四化", palace["sihua"].clone()));
    }
    if flag(params, "showFlying") && !object(&palace["flying_stars"]).next().is_none() {
        rows.push(line("飞星", palace["flying_stars"].clone()));
    }
    if flag(params, "showFlying") && !arr(&palace["patterns"]).is_empty() {
        rows.push(line("格局", palace["patterns"].clone()));
    }
    rows
}
fn python_repr(v: &Value) -> String {
    match v {
        Value::String(s) => format!("'{}'", s.replace('\\', "\\\\").replace('\'', "\\'")),
        Value::Array(a) => format!(
            "[{}]",
            a.iter().map(python_repr).collect::<Vec<_>>().join(", ")
        ),
        Value::Null => "None".into(),
        Value::Bool(v) => if *v { "True" } else { "False" }.into(),
        _ => v.to_string(),
    }
}
fn location(params: &Value) -> &str {
    ["location", "place", "pos"]
        .iter()
        .find_map(|key| {
            params
                .get(key)
                .and_then(Value::as_str)
                .filter(|x| !x.trim().is_empty())
        })
        .unwrap_or("")
        .trim()
}
fn all_sections(chart: &Value, yiyu: Option<&Value>, params: &Value) -> Vec<Value> {
    let kentang = s(&chart["method"]) == "kentang";
    let location = location(params);
    let mut start = vec![
        line(
            "起盘时间",
            format!("{} {}", s(&params["date"]), s(&params["time"])),
        ),
        line(
            "时区",
            timezone_label(chart["timezone"].as_f64().unwrap()),
        ),
        line("经度", pyfloat(&chart["longitude"])),
        line("纬度", pyfloat(&chart["latitude"])),
    ];
    if !location.is_empty() {
        start.push(line("地点", location));
    }
    start.extend([
        line("性别", chart["gender"].clone()),
        line("阴阳", chart["yin_yang"].clone()),
        line(
            "算法",
            if kentang {
                "原法·标准紫微"
            } else {
                "书法·策天本法"
            },
        ),
    ]);
    let lunar = format!(
        "{}年{}{}年 {}{}{}",
        n(&chart["lunar_year"]),
        STEM[n(&chart["lunar_year_stem"]) as usize],
        bn(&chart["lunar_year_branch"]),
        if chart["is_leap_month"] == true {
            "闰"
        } else {
            ""
        },
        MONTHS[(n(&chart["lunar_month"]) - 1) as usize],
        day_name(n(&chart["lunar_day"]) as usize)
    );
    let mut destiny = vec![line("农历", lunar)];
    if let Some(y) = yiyu {
        let ny = &y["nayin"];
        if !s(&ny["wuxing"]).is_empty() {
            destiny.push(line(
                "纳音",
                format!("{}·{}", s(&ny["ganzhi"]), s(&ny["wuxing"])),
            ));
        }
    }
    destiny.extend([
        line("时辰", HOURS[n(&chart["hour_branch"]) as usize]),
        line("命宫", format!("{}宫", bn(&chart["ming_gong_branch"]))),
        line("身宫", format!("{}宫", bn(&chart["shen_gong_branch"]))),
    ]);
    if kentang && flag(params, "showWuXingJu") {
        let val = match n(&chart["wu_xing_ju"]) {
            2 => "水二局",
            3 => "木三局",
            4 => "金四局",
            5 => "土五局",
            6 => "火六局",
            _ => "",
        };
        if !val.is_empty() {
            destiny.push(line("五行局", val));
        }
    }
    destiny.push(line("紫微", format!("{}宫", bn(&chart["ziwei_branch"]))));
    if flag(params, "showSolarTerm") {
        destiny.push(line("节气", chart["solar_term_influence"].clone()));
    }
    let mut sections = vec![section("起盘", start), section("农历与命身", destiny)];
    if kentang {
        if flag(params, "showSihua") {
            sections.push(section(
                "四化",
                object(&chart["sihua"])
                    .map(|(s, v)| line(s, v.clone()))
                    .collect(),
            ));
        }
        if flag(params, "showFlying") {
            sections.push(section(
                "飞星",
                object(&chart["star_flight"])
                    .map(|(star, v)| {
                        line(
                            star,
                            format!(
                                "{} → {}；{}",
                                bn(&v["from_branch"]),
                                bn(&v["to_branch"]),
                                s(&v["nature"])
                            ),
                        )
                    })
                    .collect(),
            ));
            sections.push(section(
                "格局",
                arr(&chart["active_patterns"])
                    .iter()
                    .map(|i| {
                        line(
                            s(&i["name"]),
                            format!(
                                "{}；{}；{}宫",
                                python_repr(&i["stars"]),
                                s(&i["meaning"]),
                                bn(&i["palace_branch"])
                            ),
                        )
                    })
                    .collect(),
            ));
        }
    }
    if let Some(y) = yiyu {
        sections.extend(yiyu_sections(chart, y, params));
    }
    for palace in arr(&chart["palaces"]) {
        sections.push(section(
            s(&palace["name"]),
            palace_rows(palace, yiyu, params),
        ));
    }
    let rules = display_constants();
    sections.push(section(
        "星曜属性",
        object(&rules["starAttributes"])
            .map(|(star, a)| line(star, format!("{} · {}", s(&a[0]), s(&a[1]))))
            .collect(),
    ));
    sections.push(section(
        "正曜副曜",
        vec![
            line("十二正曜", rules["mainStars"].clone()),
            line("七副曜", rules["auxStars"].clone()),
        ],
    ));
    if kentang {
        if flag(params, "showSihua") {
            let rows = arr(&rules["sihuaTable"])
                .iter()
                .enumerate()
                .map(|(i, it)| {
                    let mut v = Map::new();
                    for (j, key) in ["禄", "权", "科", "忌"].iter().enumerate() {
                        v.insert((*key).into(), it[j].clone());
                    }
                    line(STEM[i], Value::Object(v))
                })
                .collect();
            sections.push(section("宫干四化表", rows));
        }
        if flag(params, "showFlying") {
            sections.push(section(
                "飞化规则",
                object(&rules["flyingRules"])
                    .map(|(k, v)| line(k, v.clone()))
                    .collect(),
            ));
            sections.push(section(
                "古法格局规则",
                object(&rules["patterns"])
                    .map(|(k, v)| line(k, v.clone()))
                    .collect(),
            ));
        }
    }
    sections.push(section(
        "三合组",
        arr(&chart["sanhe_groups"])
            .iter()
            .enumerate()
            .map(|(i, group)| {
                line(
                    format!("三合{}", i + 1),
                    json!(arr(group).iter().map(bn).collect::<Vec<_>>()),
                )
            })
            .collect(),
    ));
    sections
}

/// 返回原版 sections 和 snapshot；缺历算输入或任何计算失败时拒绝产生正文。
pub fn compute(params: &Value) -> Result<Value, String> {
    let input = params.as_object().ok_or("策天请求必须是对象")?;
    let gender = match input.get("gender") {
        Some(Value::String(v)) if ["female", "Female", "女", "0"].contains(&v.as_str()) => "女",
        Some(Value::String(v)) if ["male", "Male", "男", "1"].contains(&v.as_str()) => "男",
        Some(Value::Number(v)) if v.as_i64() == Some(0) => "女",
        Some(Value::Number(v)) if v.as_i64() == Some(1) => "男",
        _ => return Err("策天缺少真实性别".into()),
    };
    if s(&params["date"]).is_empty()
        || s(&params["time"]).is_empty()
        || params["zone"].is_null()
        || params["latitude"].is_null()
        || params["longitude"].is_null()
    {
        return Err("策天缺少出生时间、时区或经纬度".into());
    }
    // The reference treats numeric zero as absent and substitutes a different
    // default location. Reject that ambiguity instead of attaching another place.
    for key in ["latitude", "longitude"] {
        if params[key].as_f64() == Some(0.0) {
            return Err(format!("策天参考服务无法可靠识别零值 {key}"));
        }
    }
    let method = match s(&params["method"]).to_lowercase().as_str() {
        "kentang" | "classic" | "original" => "kentang",
        _ => "book",
    };
    let mut request = json!({"date":params["date"],"time":params["time"],"zone":params["zone"],
        "latitude":params["latitude"],"longitude":params["longitude"],"gender":gender,"method":method,
        "location_name":location(params)});
    if let Some(ad) = input.get("ad") {
        request["ad"] = ad.clone();
    }
    for (source, dest, default, other) in [
        ("lunarMode", "lunar_mode", "sxtwl", "classic"),
        ("starOrder", "star_order", "reverse", "forward"),
        ("shenGongMode", "shen_gong_mode", "yizheng", "literal"),
        ("daxianMode", "daxian_mode", "yiyu", "legacy"),
        ("brightnessSchool", "brightness_school", "yiyu", "quanji"),
    ] {
        request[dest] = json!(if s(&params[source]).eq_ignore_ascii_case(other) {
            other
        } else {
            default
        });
    }
    let mut chart = horosa_cnyibu::cetian_full_chart::compute(&request)?;
    if chart["completeCetianAvailable"] != true
        || chart["coreChartAvailable"] != true
        || chart["fullyCompleteCetianAvailable"] != true
        || arr(&chart["palaces"]).len() != 12
    {
        return Err(format!("策天排盘不完整: {}", chart["missing_sections"]));
    }
    if !flag(params, "showBrightness") {
        for p in chart["palaces"].as_array_mut().unwrap() {
            p["brightness"] = json!({});
        }
    }
    let yiyu = if method == "book" {
        Some(assemble_yiyu(&chart, params)?)
    } else {
        None
    };
    if method == "book" && s(&params["palaceNameMode"]).eq_ignore_ascii_case("monk") {
        for palace in chart["palaces"].as_array_mut().unwrap() {
            let index = n(&palace["index"]);
            if (0..12).contains(&index) {
                palace["name"] = json!(MONK[index as usize]);
            }
        }
    }
    let sections = all_sections(&chart, yiyu.as_ref(), params);
    let snapshot = sections
        .iter()
        .map(|section| {
            let mut lines = vec![format!("[{}]", s(&section["title"]))];
            lines.extend(
                arr(&section["rows"])
                    .iter()
                    .map(|r| format!("{}：{}", s(&r["label"]), s(&r["value"]))),
            );
            lines.join("\n")
        })
        .collect::<Vec<_>>()
        .join("\n\n");
    if snapshot.is_empty() {
        return Err("策天没有正文".into());
    }
    Ok(
        json!({"technique":"cetian","dateStr":params["date"],"timeStr":params["time"],
        "timezone":chart["timezone"],"latitude":chart["latitude"],"longitude":chart["longitude"],
        "gender":gender,"method":method,"cetian":chart,"yiyu":yiyu,"sections":sections,"snapshot":snapshot}),
    )
}
