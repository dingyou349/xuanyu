//! 策天飞星·《正命二十八宿移语》11 genuine Python leaf calculation families.
//! Original cetian_yiyu.py functions and separate immutable cetian_yiyu_data.py tables.
//! Does not claim the complete CetianChart, lunar calendar, astronomical xiu or UI workflow.
use serde_json::{json, Map, Value};
use std::{
    collections::{HashMap, HashSet},
    sync::OnceLock,
};

const METHODS: [&str; 11] = [
    "compute_zayao",
    "compute_liunian",
    "compute_shensha",
    "compute_huizhao",
    "compute_yunxian",
    "compute_bianyao",
    "match_duanjue",
    "compute_yinyang_gong",
    "compute_nayin",
    "collect_xingge_verses",
    "ruyuan_month_row",
];
fn table() -> &'static Value {
    static TABLE: OnceLock<Value> = OnceLock::new();
    TABLE.get_or_init(|| {
        serde_json::from_str(xuanyu_ephe::pack_str!(
            "shusuan",
            "cetian-yiyu-original-source-tables.json",
            "../resources/cetian-yiyu-original-source-tables.json"
        ))
        .expect("source-extracted original CesTianYiYu table")
    })
}
fn as_vec(v: &Value) -> Vec<Value> {
    v.as_array().cloned().unwrap_or_default()
}
fn text(v: &Value) -> &str {
    v.as_str().unwrap_or("")
}
#[allow(dead_code)]
fn string(p: &Value, key: &str) -> Result<String, String> {
    p[key]
        .as_str()
        .map(String::from)
        .ok_or_else(|| format!("original {key} string required"))
}
fn i32param(p: &Value, key: &str, min: i64, max: i64) -> Result<i64, String> {
    let v = p[key]
        .as_i64()
        .ok_or_else(|| format!("original {key} integer required"))?;
    if v < min || v > max {
        return Err(format!("original {key} outside [{min},{max}]"));
    }
    Ok(v)
}
fn month(p: &Value) -> Result<usize, String> {
    Ok(i32param(p, "lunar_month", 1, 12)? as usize)
}
fn branch(p: &Value, key: &str) -> Result<i64, String> {
    i32param(p, key, 0, 11)
}
fn stem(p: &Value, key: &str) -> Result<usize, String> {
    Ok(i32param(p, key, 0, 9)? as usize)
}
fn nonneg(v: i64) -> usize {
    v.rem_euclid(12) as usize
}
fn bn(index: i64) -> String {
    "子丑寅卯辰巳午未申酉戌亥"
        .chars()
        .nth(nonneg(index))
        .unwrap()
        .to_string()
}
fn arr(v: &Value) -> Result<&Vec<Value>, String> {
    v.as_array().ok_or("original array required".into())
}
fn table_index(key: &str, index: usize) -> Value {
    table()[key][index].clone()
}
fn data_index(k: &str, key: i64) -> Value {
    table()[k][key.to_string()].clone()
}
fn strings(v: &Value) -> Vec<String> {
    v.as_array()
        .map(|a| {
            a.iter()
                .filter_map(Value::as_str)
                .map(String::from)
                .collect()
        })
        .unwrap_or_default()
}
fn starset(p: &Value) -> HashSet<String> {
    let mut s: HashSet<String> = strings(&p["stars"]).into_iter().collect();
    s.extend(strings(&p["aux_stars"]));
    s
}
fn palace(p: &Value) -> Result<Vec<Value>, String> {
    let ps = arr(&p["palaces"])?;
    if ps.len() > 60 {
        return Err("too many palaces".into());
    }
    for x in ps {
        branch(x, "branch")?;
        if x["name"].as_str().is_none() {
            return Err("missing original palace name".into());
        }
        for field in ["stars", "aux_stars"] {
            if !x[field].is_null() && !x[field].is_array() {
                return Err(format!("invalid palace {field}"));
            }
        }
    }
    Ok(ps.clone())
}
fn position_map(palaces: &[Value], zayao: &Value) -> Result<Vec<HashSet<String>>, String> {
    let mut sets = vec![HashSet::new(); 12];
    for p in palaces {
        let b = branch(p, "branch")? as usize;
        sets[b].extend(starset(p));
    }
    if let Some(obj) = zayao.as_object() {
        for (name, b) in obj {
            let idx = b
                .as_u64()
                .filter(|v| *v < 12)
                .ok_or("invalid zodiac auxiliary position")?;
            sets[idx as usize].insert(name.clone());
        }
    } else if !zayao.is_null() {
        return Err("zayao positions must be object or null".into());
    }
    Ok(sets)
}
fn subset(group: &Value, group_set: &HashSet<String>) -> bool {
    strings(group).iter().all(|s| group_set.contains(s))
}
fn stars_group(v: &Value) -> String {
    strings(v).join("/")
}
fn emit(hits: &mut Vec<Value>, group: &str, title: String, body: &Value, source: &str) {
    hits.push(json!({"group":group,"title":title,"text":body,"source":source}));
}
fn zayao(p: &Value) -> Result<Value, String> {
    let yb = branch(p, "year_branch")?;
    let ys = stem(p, "year_stem")?;
    let m = month(p)? as i64;
    let d = i32param(p, "lunar_day", 1, 30)?;
    let h = branch(p, "hour_branch")?;
    let sg = branch(p, "shen_gong_branch")?;
    let mode = p["tianluo_mode"].as_str().unwrap_or("benshu");
    if !["benshu", "zhongtian"].contains(&mode) {
        return Err("unknown source tianluo mode".into());
    }
    let zhong = mode == "zhongtian";
    let tianluo = nonneg(4 + m - 1 + if zhong { h } else { d - 1 }) as i64;
    let diwang = nonneg(10 - (m - 1) - if zhong { h } else { d - 1 }) as i64;
    let mut stars = Map::new();
    let mut put = |s: &str, n: i64| {
        stars.insert(s.to_string(), json!(nonneg(n)));
    };
    put("龍池", 4 + h);
    put("鳳閣", 10 + h);
    put("天羅", tianluo);
    put("地網", diwang);
    put("三台", tianluo + h);
    put("八座", diwang - h);
    put("台輔", sg + 1);
    put("三日住", sg - 1);
    put("天解", 10 - yb);
    put("天德", 9 + yb);
    put("月德", 10 + yb);
    put(
        "西沒",
        table()["YIYU_XIMO_BY_MONTH"][(m - 1) as usize]
            .as_i64()
            .ok_or("original 西沒 missing")?,
    );
    let yima = table()["YIYU_YIMA_BY_YEAR_BRANCH"][yb as usize]
        .as_i64()
        .ok_or("original 驛馬 missing")?;
    put("驛馬", yima);
    put("退方", yima + 1);
    put("攀鞍", yima - 1);
    for item in arr(&table()["YIYU_NIANGAN_SHENSHA"])? {
        let name = text(&item[0]);
        put(
            name,
            item[1][ys].as_i64().ok_or("original 年干星位 missing")?,
        );
    }
    let lu = table()["YIYU_NIANGAN_SHENSHA"][0][1][ys]
        .as_i64()
        .ok_or("original 祿存 missing")?;
    put("唐符", lu + 7);
    put("國印", lu + 8);
    let yuejian = nonneg(m + 1) as i64;
    put("斗杓", yuejian + nonneg(h - 10) as i64);
    let mut notes = serde_json::Map::new();
    for (name, note) in [
        ("龍池", "辰起子時順數至生時"),
        ("鳳閣", "戌起子時順數至生時(原書作逆,旁注順,引證圖證順)"),
        (
            "天羅",
            if zhong {
                "辰順起正月至生月,月上順起子時至生時(中天太極法)"
            } else {
                "辰起正月順至生月,再起初一順至生日(本書法,引證圖實證)"
            },
        ),
        (
            "地網",
            if zhong {
                "戌逆起正月至生月,月上逆起子時至生時(中天太極法)"
            } else {
                "戌起正月逆至生月,再起初一逆至生日(本書法)"
            },
        ),
        ("三台", "從天羅起子時順數至生時"),
        ("八座", "從地網起子時逆數至生時"),
        ("台輔", "身前一宮"),
        ("三日住", "身後一宮(凡三日有吉星,主出入近貴)"),
        ("天解", "戌上起子逆數至生年支"),
        ("天德", "酉上起子順至生年支"),
        ("月德", "戌上起子順至生年支(又云巳上起子,存兩說)"),
        ("西沒", "按生月查表,論人生月順行"),
        ("驛馬", "年支三合"),
        ("退方", "馬前一位,遇月將吉星猶可,加凶曜必有災悔"),
        ("攀鞍", "馬後一位,入命限主登科甲"),
        ("唐符", "祿前第八位"),
        ("國印", "祿前第九位"),
        ("斗杓", "戌加生月建上順數至生時"),
    ] {
        notes.insert(name.into(), json!(note));
    }
    for row in arr(&table()["YIYU_NIANGAN_SHENSHA"])? {
        notes.insert(string_from(&row[0]), row[2].clone());
    }
    Ok(json!([stars, notes]))
}
fn string_from(v: &Value) -> String {
    text(v).to_string()
}
fn liunian(p: &Value) -> Result<Value, String> {
    let year = i32param(p, "liunian_year", 1, 9999)?;
    // The reference pan passes an astronomical lunar birth year, including 0.
    let birth = i32param(p, "birth_lunar_year", -13200, 17191)?;
    let h = branch(p, "hour_branch")?;
    let mode = p["qisha_mode"].as_str().unwrap_or("shengshi");
    if !["shengshi", "suishu"].contains(&mode) {
        return Err("unknown source qisha mode".into());
    }
    let lyb = nonneg(year - 4) as i64;
    let lys = (year - 4).rem_euclid(10);
    let age = year - birth + 1;
    let mut zhuxu = Map::new();
    for (i, n) in [
        "天庫", "天貫", "文昌", "天福", "天祿", "紫微", "天虛", "天貴", "天印", "天壽", "天空",
        "紅鸞",
    ]
    .iter()
    .enumerate()
    {
        zhuxu.insert(n.to_string(), json!(nonneg(lyb + 1 - i as i64)));
    }
    let (zhang, yi, hao, ren, xing, yao) = if mode == "suishu" {
        let zhang = 2 + age - 1;
        (
            zhang,
            zhang + 6,
            5 + age - 1,
            11 + age - 1,
            9 - (age - 1),
            1 - (age - 1),
        )
    } else {
        let ni = nonneg(h - lyb) as i64;
        let shun = nonneg(lyb - h) as i64;
        (2 - ni, 8 - ni, 5 - ni, 11 - ni, 9 + shun, 1 + shun)
    };
    let mut qisha = Map::new();
    for (n, v) in [
        ("天杖", zhang),
        ("天異", yi),
        ("毛頭", hao),
        ("天刃", ren),
        ("天刑", xing),
        ("天姚", yao),
    ] {
        qisha.insert(n.into(), json!(nonneg(v)));
    }
    let shiqi: Vec<Value> = arr(&table()["YIYU_SHIQI_FEIXING"])?
        .iter()
        .enumerate()
        .map(|(i, row)| json!({"star":row[0],"branch":nonneg(lyb-i as i64),"text":row[1]}))
        .collect();
    let hongluan = nonneg(3 - lyb) as i64;
    Ok(
        json!({"liunian_year":year,"branch":lyb,"stem":lys,"xu_sui":age,
  "zhuxu":zhuxu,"qisha":qisha,
  "feiku":nonneg(lyb+nonneg(lyb-h) as i64),
  "xiaoku":nonneg(13-lyb),
  "santai":nonneg(4+lyb),"bazuo":nonneg(10-lyb),
  "hongluan":hongluan,"tianxi":nonneg(hongluan+6),
  "shiqi":shiqi,"qisha_mode":mode}),
    )
}
fn shensha(p: &Value) -> Result<Value, String> {
    let b = branch(p, "liunian_branch")?;
    let ly = stem(p, "liunian_stem")?;
    let ys = stem(p, "year_stem")?;
    let m = month(p)? - 1;
    let suiqian: Vec<Value> = arr(&table()["YIYU_SUIQIAN_SHENSHA"])?
        .iter()
        .map(|x| json!({"name":x[0],"branch":nonneg(b+x[1].as_i64().unwrap()),"text":x[2]}))
        .collect();
    let suihou: Vec<Value> = arr(&table()["YIYU_SUIHOU_SHENSHA"])?
        .iter()
        .map(|x| json!({"name":x[0],"branch":x[1][b as usize],"note":x[2]}))
        .collect();
    let ng: Vec<Value> = arr(&table()["YIYU_NIANGAN_SHENSHA"])?
        .iter()
        .map(|x| json!({"name":x[0],"branch":x[1][ys],"note":x[2]}))
        .collect();
    let nl: Vec<Value> = arr(&table()["YIYU_NIANGAN_SHENSHA"])?
        .iter()
        .map(|x| json!({"name":x[0],"branch":x[1][ly],"note":x[2]}))
        .collect();
    let yuesha: Vec<Value> = arr(&table()["YIYU_YUESHA"])?
        .iter()
        .map(|x| json!({"name":x[0],"branch":x[1][m],"text":x[2]}))
        .collect();
    Ok(
        json!({"suiqian":suiqian,"suiqian_note":table()["YIYU_SUIQIAN_ALT_NOTE"],
 "suihou":suihou,"niangan_benming":ng,"niangan_liunian":nl,"yuesha":yuesha}),
    )
}
fn huizhao(p: &Value) -> Result<Value, String> {
    let m = branch(p, "ming_gong_branch")?;
    let sg = branch(p, "shen_gong_branch")?;
    let mut sizheng: Vec<_> = [
        m,
        nonneg(m + 3) as i64,
        nonneg(m + 6) as i64,
        nonneg(m + 9) as i64,
    ]
    .to_vec();
    let mut sanhe: Vec<_> = [m, nonneg(m + 4) as i64, nonneg(m + 8) as i64].to_vec();
    sizheng.sort_unstable();
    sizheng.dedup();
    sanhe.sort_unstable();
    sanhe.dedup();
    let dz = nonneg(m + 6) as i64;
    let mut pp = Map::new();
    for b in 0..12 {
        let mut r = Vec::<&str>::new();
        if b == m {
            r.push("命宮本位")
        }
        if b == dz {
            r.push("對照命宮(三分福)")
        }
        if sanhe.contains(&b) && b != m {
            r.push("三合夾照命宮(七分福)")
        }
        if sizheng.contains(&b) && b != m && b != dz {
            r.push("四正拱照命宮")
        }
        if b == sg {
            r.push("身宮所在")
        }
        pp.insert(b.to_string(), json!(r));
    }
    Ok(
        json!({"sizheng":sizheng,"sanhe":sanhe,"duizhao":dz,"per_palace":pp,
 "note":"四正宮中最要強,善星相照喜非常。三合十分福,對照七分福,三合半福。凶星照臨:入廟十分福,入旺七分福,入樂半福。拱照星雖惡而本宮見吉星正坐亦可為福;夾照星雖善而本宮見惡曜暗臨亦以凶論。"}),
    )
}
fn buwei(order: i64, shun: bool) -> String {
    if order == 0 {
        return "本位".into();
    }
    let array = if shun {
        ["", "水", "木", "金", "土", "火"]
    } else {
        ["", "火", "土", "金", "木", "水"]
    };
    array[((order - 1).rem_euclid(5) + 1) as usize].to_string()
}
fn yunxian(p: &Value) -> Result<Value, String> {
    let ps = palace(p)?;
    let mg = branch(p, "ming_gong_branch")?;
    let _sg = branch(p, "shen_gong_branch")?;
    let yb = branch(p, "year_branch")?;
    let is_shun = p["is_shun"].as_bool().ok_or("boolean is_shun required")?;
    let start = branch(p, "start_branch")?;
    let mut by_branch = HashMap::<i64, Value>::new();
    let mut by_name = HashMap::<String, Value>::new();
    for x in &ps {
        by_branch.insert(x["branch"].as_i64().unwrap(), x.clone());
        by_name.insert(text(&x["name"]).into(), x.clone());
    }
    let jixian_branches: HashSet<i64> = as_vec(&data_index("YIYU_JIXIAN", yb))
        .iter()
        .filter_map(Value::as_i64)
        .collect();
    let mut sorted = ps.clone();
    sorted.sort_by_key(|x| x["da_xian_start"].as_i64().unwrap_or(0));
    let mut daxian = Vec::new();
    for row in sorted {
        let age = row["da_xian_start"].as_i64().unwrap_or(0);
        let order = (age - 1).div_euclid(10);
        let stars = strings(&row["stars"]);
        let aux = strings(&row["aux_stars"]);
        let lead = stars
            .first()
            .or_else(|| aux.first())
            .map(String::as_str)
            .unwrap_or("");
        let name = match lead {
            "" => "空限".to_string(),
            "紫微" => "紫限".into(),
            "文昌" => "文限".into(),
            "毛頭" => "耗限".into(),
            v => format!("{}限", v.chars().last().unwrap()),
        };
        let b = row["branch"].as_i64().unwrap();
        daxian.push(
            json!({"range":format!("{age}~{}",age+9),"start":age,"branch":b,"branch_name":bn(b),
   "palace":row["name"],"xian_name":name,"buwei":buwei(order,is_shun),
   "stars":stars,"aux_stars":aux,"ji":jixian_branches.contains(&b)}),
        );
    }
    let seq = [
        "命宮",
        "財帛宮",
        "兄弟宮",
        "田宅宮",
        "男女宮",
        "奴僕宮",
        "妻妾宮",
        "疾厄宮",
        "遷移宮",
        "官祿宮",
        "福德宮",
        "相貌宮",
    ];
    let mut tongxian = Vec::new();
    for age in 1..=15 {
        let name = match age {
            1 => "命宮",
            2 => "財帛宮",
            3 => "疾厄宮",
            4 => "妻妾宮",
            5 => "福德宮",
            v => seq[(9 + (v - 6)) % 12],
        };
        if let Some(pp) = by_name.get(name) {
            let b = pp["branch"].as_i64().unwrap();
            tongxian.push(json!({"age":age,"palace":name,"branch":b,"branch_name":bn(b)}))
        } else {
            tongxian.push(json!({"age":age,"palace":name,"branch":null,"branch_name":""}))
        }
    }
    let ming = by_branch.get(&mg).map(starset).unwrap_or_default();
    let mut zhao = HashSet::<String>::new();
    for z in [nonneg(mg + 6), nonneg(mg + 4), nonneg(mg + 8)] {
        if let Some(row) = by_branch.get(&(z as i64)) {
            zhao.extend(starset(row))
        }
    }
    let both: HashSet<_> = ming.union(&zhao).cloned().collect();
    let mut xiong = Vec::new();
    for entry in arr(&data_index("YIYU_XIONGXIAN_GE", mg))? {
        let group = strings(&entry[0]);
        let hit = if !group.is_empty() && group.iter().all(|s| ming.contains(s)) {
            "坐命"
        } else if !group.is_empty() && group.iter().all(|s| both.contains(s)) {
            "會照命宮"
        } else {
            "條件星未會命(參考)"
        };
        xiong.push(json!({"stars":entry[0],"ages":entry[1],"text":entry[2],"hit":hit}));
    }
    let mut jis: Vec<i64> = jixian_branches.into_iter().collect();
    jis.sort_unstable();
    let ji: Vec<Value> = jis
        .iter()
        .map(|b| json!({"branch":b,"branch_name":bn(*b)}))
        .collect();
    Ok(
        json!({"daxian":daxian,"tongxian":tongxian,"xiongxian":xiong,"jixian":ji,
  "buwei_note":"五行步位:順行一命二水三木四金五土六火,逆行一身二火三土四金五木六水,七限起循環;要究一世榮枯,須看五行步位(照膽經)。",
  "shun":is_shun,"start_branch":start}),
    )
}
fn bianyao(p: &Value) -> Result<Value, String> {
    let ys = stem(p, "year_stem")?;
    let ly = stem(p, "liunian_stem")?;
    let xiong: HashSet<String> = strings(&table()["YIYU_BIANYAO_XIONG"])
        .into_iter()
        .collect();
    let mut bm = Vec::new();
    let mut ln = Vec::new();
    for n in strings(&table()["YIYU_BIANYAO_NAMES"]) {
        let gong = table()["YIYU_BIANYAO_GONG"][&n].clone();
        let seq = &table()["YIYU_SHIGAN_BIANYAO"][&n];
        bm.push(json!({"bianyao":n,"gong":gong,"yao":seq[ys],"xiong":xiong.contains(&n)}));
        ln.push(json!({"bianyao":n,"gong":gong,"yao":seq[ly],"xiong":xiong.contains(&n)}));
    }
    let guanxing: Vec<Value> = arr(&table()["YIYU_GUANXING_BIANYAO"])?
        .iter()
        .map(|x| json!({"name":x[0],"yao":x[1][ys],"note":x[2]}))
        .collect();
    Ok(
        json!({"benming":bm,"liunian":ln,"guanxing":guanxing,"jieyue":table()["YIYU_BIANYAO_JIEYUE"]}),
    )
}
fn duanjue(p: &Value) -> Result<Value, String> {
    let ps = palace(p)?;
    let mg = branch(p, "ming_gong_branch")? as usize;
    let sg = branch(p, "shen_gong_branch")? as usize;
    let sets = position_map(&ps, &p["zayao"])?;
    let mut by_name = HashMap::<String, Value>::new();
    for x in &ps {
        by_name.insert(text(&x["name"]).into(), x.clone());
    }
    let mut hits = Vec::<Value>::new();
    // (1) original 太元賦宜宮
    let tai = table()["YIYU_TAIYUAN_YI"]
        .as_object()
        .ok_or("taiyuan table invalid")?;
    for (star, entry) in tai {
        if star == "三台八座" {
            continue;
        }
        for palace in &ps {
            let b = branch(palace, "branch")? as usize;
            if sets[b].contains(star)
                && as_vec(&entry[0])
                    .iter()
                    .any(|x| x.as_u64() == Some(b as u64))
            {
                emit(
                    &mut hits,
                    "太元賦",
                    format!("{star}·{}宮得宜", bn(b as i64)),
                    &entry[1],
                    "太元賦",
                );
                break;
            }
        }
    }
    // (2) original 所臨星論一/二
    for rule in arr(&table()["YIYU_SUOLIN"])? {
        let scope = text(&rule[0]);
        let group = &rule[1];
        let (ok, where_) = match scope {
            "mingshen" => (
                subset(group, &sets[mg]) || subset(group, &sets[sg]),
                "身命宮".to_string(),
            ),
            "ming" => (subset(group, &sets[mg]), "命宮".into()),
            "shen" => (subset(group, &sets[sg]), "身宮".into()),
            _ => {
                let row = by_name
                    .get(&format!("{scope}宮"))
                    .or_else(|| by_name.get(scope));
                (
                    row.is_some_and(|pal| {
                        subset(group, &sets[pal["branch"].as_u64().unwrap() as usize])
                    }),
                    scope.to_string(),
                )
            }
        };
        if ok && !as_vec(group).is_empty() {
            emit(
                &mut hits,
                "所臨星論",
                format!("{where_}·{}", stars_group(group)),
                &rule[2],
                text(&rule[3]),
            );
        }
    }
    // (3) original 宮坐星斷
    for rule in arr(&table()["YIYU_GONGZUO"])? {
        let b = rule[0].as_u64().ok_or("invalid source palace")? as usize;
        for (label, target) in [("命", mg), ("身", sg)] {
            if b != target {
                continue;
            }
            if subset(&rule[1], &sets[b]) {
                let extra = if as_vec(&rule[1]).is_empty() {
                    String::new()
                } else {
                    format!("·{}", stars_group(&rule[1]))
                };
                emit(
                    &mut hits,
                    "宮坐星斷",
                    format!("{label}在{}{extra}", bn(b as i64)),
                    &rule[2],
                    "十二宮坐星斷",
                );
                break;
            }
        }
    }
    // (4) original 金鏡圖
    for rule in arr(&table()["YIYU_JINJING"])? {
        let b = rule[1].as_u64().ok_or("invalid original branch")? as usize;
        if subset(&rule[0], &sets[b]) {
            let mark = if b == mg {
                "(命宮)"
            } else if b == sg {
                "(身宮)"
            } else {
                ""
            };
            emit(
                &mut hits,
                "金鏡圖",
                format!("{}·{}{mark}", stars_group(&rule[0]), bn(b as i64)),
                &rule[2],
                "照膽經金鏡圖",
            );
        }
    }
    // (5) original 諸星格 (+combos)
    let xing = table()["YIYU_XINGGE"]
        .as_object()
        .ok_or("original xingge table missing")?;
    for (star, ge) in xing {
        let b = (0..12).find(|b| sets[*b].contains(star));
        if let Some(b) = b {
            let term = ge["by_branch"].get(b.to_string()).unwrap_or(&Value::Null);
            if !term.is_null() && term.as_str().is_some_and(|v| !v.is_empty()) {
                emit(
                    &mut hits,
                    "諸星格",
                    format!("{star}·{}宮", bn(b as i64)),
                    term,
                    &format!("諸星格·{star}格"),
                );
            }
            for combo in as_vec(&ge["combos"]) {
                if subset(&combo[0], &sets[b]) {
                    emit(
                        &mut hits,
                        "諸星格·會合",
                        format!("{star}會{}·{}宮", stars_group(&combo[0]), bn(b as i64)),
                        &combo[1],
                        &format!("諸星格·{star}格"),
                    )
                }
            }
        }
    }
    // (6) original 關煞
    for rule in arr(&table()["YIYU_GUANSHA"])? {
        let group = &rule[0];
        if subset(group, &sets[mg]) || subset(group, &sets[sg]) {
            let title = if text(&rule[1]).is_empty() {
                stars_group(group)
            } else {
                text(&rule[1]).into()
            };
            emit(&mut hits, "關煞", title, &rule[2], "小兒關煞並生死論");
        }
    }
    // (7) original 身宮吉凶論
    if let Some(shen_palace) = ps
        .iter()
        .find(|pal| pal["branch"].as_u64() == Some(sg as u64))
    {
        if let Some(lun) = table()["YIYU_SHENGONG_LUN"].get(text(&shen_palace["name"])) {
            if !text(lun).is_empty() {
                emit(
                    &mut hits,
                    "身宮吉凶論",
                    format!("身入{}", text(&shen_palace["name"])),
                    lun,
                    "身宮吉凶論",
                );
            }
        }
    }
    Ok(json!(hits))
}
fn yinyang(p: &Value) -> Result<Value, String> {
    let ps = palace(p)?;
    let lore = if let Some(lore) = p.get("star_lore").filter(|v| !v.is_null()) {
        lore.as_object().ok_or("star_lore object required")?
    } else {
        table()["CETIAN_STAR_LORE"]
            .as_object()
            .ok_or("original nineteen-star source lore missing")?
    };
    let yang: HashSet<i64> = as_vec(&table()["YANG_GONG_BRANCHES"])
        .iter()
        .filter_map(Value::as_i64)
        .collect();
    let mut rows = Vec::<Value>::new();
    for pal in &ps {
        let b = branch(pal, "branch")?;
        let gong = if yang.contains(&b) { "陽" } else { "陰" };
        for st in strings(&pal["stars"])
            .into_iter()
            .chain(strings(&pal["aux_stars"]))
        {
            let star_yy = lore
                .get(&st)
                .and_then(|v| v["yinyang"].as_str())
                .unwrap_or("");
            if star_yy.is_empty() {
                continue;
            }
            rows.push(
                json!({"star":st,"yinyang":star_yy,"branch":b,"branch_name":bn(b),
    "gong_yinyang":gong,"verdict":if star_yy==gong{"福重災輕"}else{"福輕災重"}}),
            );
        }
    }
    rows.sort_by(|a, b| {
        let x = text(&a["verdict"]) != "福重災輕";
        let y = text(&b["verdict"]) != "福重災輕";
        x.cmp(&y)
            .then_with(|| a["branch"].as_i64().cmp(&b["branch"].as_i64()))
    });
    Ok(json!({"note":table()["YINYANG_GONG_NOTE"],"items":rows}))
}
fn nayin(p: &Value) -> Result<Value, String> {
    let st = stem(p, "year_stem")?;
    let b = branch(p, "year_branch")? as usize;
    for idx in 0..60 {
        if idx % 10 == st && idx % 12 == b {
            let stem = "甲乙丙丁戊己庚辛壬癸".chars().nth(st).unwrap();
            return Ok(
                json!({"ganzhi":format!("{stem}{}",bn(b as i64)),"wuxing":table()["NAYIN_60"][idx]}),
            );
        }
    }
    Ok(json!({"ganzhi":"","wuxing":""}))
}
fn xingge(p: &Value) -> Result<Value, String> {
    let ps = palace(p)?;
    let mut seen = HashSet::new();
    let mut result = Vec::new();
    for row in ps {
        let b = branch(&row, "branch")?;
        for star in strings(&row["stars"])
            .into_iter()
            .chain(strings(&row["aux_stars"]))
        {
            if !seen.insert(star.clone()) {
                continue;
            }
            if let Some(ge) = table()["YIYU_XINGGE"].get(&star) {
                result.push(json!({"star":star,"branch":b,"branch_name":bn(b),
      "jie":ge["jie"],"yunxian":ge["yunxian"]}));
            }
        }
    }
    Ok(json!(result))
}
fn ruyuan(p: &Value) -> Result<Value, String> {
    let row = table_index("YIYU_RUYUAN_MONTH_TABLE", month(p)? - 1);
    Ok(json!({"month_label":row[0],"branch":row[1],"stars":row[2]}))
}
pub fn compute(method: &str, params: &Value) -> Result<Value, String> {
    if !METHODS.contains(&method) {
        return Err(format!(
            "unknown original 策天飛星 移語 calculation: {method}"
        ));
    }
    match method {
        "compute_zayao" => zayao(params),
        "compute_liunian" => liunian(params),
        "compute_shensha" => shensha(params),
        "compute_huizhao" => huizhao(params),
        "compute_yunxian" => yunxian(params),
        "compute_bianyao" => bianyao(params),
        "match_duanjue" => duanjue(params),
        "compute_yinyang_gong" => yinyang(params),
        "compute_nayin" => nayin(params),
        "collect_xingge_verses" => xingge(params),
        "ruyuan_month_row" => ruyuan(params),
        _ => unreachable!(),
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn original_python_eleven_cetian_yiyu_all_921_cases_full_json() {
        let oracle: Value = serde_json::from_str(include_str!(
            "../test-data/cetian-yiyu-original-source-oracle.json"
        ))
        .unwrap();
        let cases = oracle["cases"].as_array().unwrap();
        assert_eq!(cases.len(), 921);
        let mut methods = std::collections::BTreeSet::new();
        for (i, case) in cases.iter().enumerate() {
            let method = case["method"].as_str().unwrap();
            methods.insert(method);
            let result =
                compute(method, &case["params"]).unwrap_or_else(|e| panic!("{i} {method}: {e}"));
            assert_eq!(
                result, case["expected"],
                "original Python source golden [{i}] method={method}"
            );
        }
        assert_eq!(methods.len(), 11);
    }
    #[test]
    fn original_real_nineteen_star_lore_used_without_handwritten_guess() {
        let oracle: Value = serde_json::from_str(include_str!(
            "../test-data/cetian-yiyu-original-source-oracle.json"
        ))
        .unwrap();
        let case = oracle["cases"]
            .as_array()
            .unwrap()
            .iter()
            .find(|c| c["method"] == "compute_yinyang_gong")
            .unwrap();
        let mut request = case["params"].clone();
        request.as_object_mut().unwrap().remove("star_lore");
        let result = compute("compute_yinyang_gong", &request).unwrap();
        assert_eq!(result, case["expected"]);
        assert_eq!(table()["CETIAN_STAR_LORE"].as_object().unwrap().len(), 19);
    }
    #[test]
    fn original_eleven_cetian_native_rpc_and_fail_closed() {
        let oracle: Value = serde_json::from_str(include_str!(
            "../test-data/cetian-yiyu-original-source-oracle.json"
        ))
        .unwrap();
        let mut seen = HashSet::new();
        for case in oracle["cases"].as_array().unwrap() {
            let method = case["method"].as_str().unwrap();
            if !seen.insert(method) {
                continue;
            }
            let mut req = case["params"].clone();
            req["method"] = json!(method);
            let resp =
                crate::universal_backend_rpc("mingother/cetian/yiyu".into(), Some(req)).unwrap();
            assert_eq!(resp["ResultCode"], 0);
            assert_eq!(resp["completeCetianAvailable"], false);
            assert_eq!(resp["Result"], case["expected"]);
        }
        assert_eq!(seen.len(), 11);
        assert!(compute("compute_yunxian", &json!({"palaces":[]})).is_err());
        assert!(compute("unknown", &json!({})).is_err());
        assert!(compute("ruyuan_month_row", &json!({"lunar_month":13})).is_err());
    }
}
