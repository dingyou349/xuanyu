//! 阶段 D-1：`wuzhao_classics.py`（1172 行）古法层移植。
//!
//! 逐函数对应关系（行号为旧核心
//! `.runtime/core/90269b…/project/astropy/websrv/wuzhao_classics.py`）：
//! - `liuqin_of` :154、`sanhe_group` :80、`xiang_zhi_relation` :169、`fu_yi_of` :184
//! - `season_of` :223、`wangshuai_of` :230、`qi_of` :234
//! - `xun_of` :274、`najia` :282
//! - `shensha` :541、`liushen_yougong` :627、`xingshen` :636、`xingshen_flags` :648
//! - `rumu_three` :678、`gan_zhuan` :728、`zhi_zhuan` :744
//! - `junzi_xiaoren` :771、`shen_ming` :810、`tou_shen_zu` :835
//! - `liuqin_yinyang` :875、`liuqin_ganhe` :910
//! - `match_ru_he_fang` :940、`match_zayan` :954
//! - `duanci_25` :1017、`duanci_zhaozhi` :1039、`duanci_sishi` :1047
//! - `enrich` :1067
//!
//! 所有文本表来自 `data/tables.json`（`scripts/wuzhao-tables/gen.py` 机械导出），
//! 本文件只保留判定逻辑与旧核心写在代码里的少量宇面量。
use serde_json::{Map, Value};

use crate::config;
use crate::tables::{self, k2};

const ELEMS: [&str; 5] = ["木", "火", "土", "金", "水"];
const XIANG_ORDER: [&str; 5] = ["木", "火", "土", "金", "水"];
const POSITION_LABELS: [&str; 6] = ["兆", "木乡", "火乡", "土乡", "金乡", "水乡"];
#[allow(dead_code)]
const STEMS: [&str; 10] = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
const BRANCHES: [&str; 12] = [
    "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥",
];
#[allow(dead_code)]
const LIUQIN_ROLES: [&str; 5] = ["兄弟", "子孙", "妻财", "官鬼", "父母"];
const XUN_NAMES: [&str; 6] = ["甲子旬", "甲戌旬", "甲申旬", "甲午旬", "甲辰旬", "甲寅旬"];
const LIUSHEN_ORDER: [&str; 6] = ["青龍", "朱雀", "螣蛇", "勾陳", "白虎", "玄武"];
const TOU_SHEN_ZU_MAP: [(&str, &str); 5] = [
    ("木", "头"),
    ("火", "头"),
    ("土", "身"),
    ("金", "足"),
    ("水", "足"),
];

// ---------------------------------------------------------------------------
// 小工具
// ---------------------------------------------------------------------------

fn s(v: &Value) -> String {
    v.as_str().unwrap_or("").to_string()
}

fn strings(v: &Value) -> Vec<String> {
    v.as_array()
        .map(|a| a.iter().map(s).collect())
        .unwrap_or_default()
}

fn sheng(e: &str) -> String {
    tables::lookup("classics", "SHENG", e).to_string()
}

fn ke(e: &str) -> String {
    tables::lookup("classics", "KE", e).to_string()
}

fn branch_elem(b: &str) -> String {
    tables::lookup("classics", "BRANCH_ELEM", b).to_string()
}

fn stem_elem(g: &str) -> String {
    tables::lookup("classics", "STEM_ELEM", g).to_string()
}

fn elem_stems(e: &str) -> Vec<String> {
    strings(tables::get("classics", "ELEM_STEMS").get(e).unwrap_or(&Value::Null))
}

fn elem_ganpair(e: &str) -> String {
    tables::lookup("classics", "ELEM_GANPAIR", e).to_string()
}

fn idx12(b: &str) -> Option<usize> {
    BRANCHES.iter().position(|x| *x == b)
}

// ---------------------------------------------------------------------------
// 一、六亲与乡支十三名词（XIANG13）
// ---------------------------------------------------------------------------

/// `liuqin_of`（:154）：以 `my` 为我，判 `target` 之六亲。
pub fn liuqin_of(my: &str, target: &str) -> String {
    if my == target {
        return "兄弟".into();
    }
    if !my.is_empty() && sheng(my) == target {
        return "子孙".into();
    }
    if !my.is_empty() && ke(my) == target {
        return "妻财".into();
    }
    if !target.is_empty() && ke(target) == my {
        return "官鬼".into();
    }
    if !target.is_empty() && sheng(target) == my {
        return "父母".into();
    }
    String::new()
}

/// `sanhe_group`（:80）：返回三合组的复合键（`\u{1}` 连接），找不到给 `None`。
pub fn sanhe_group(branch: &str) -> Option<String> {
    let map = tables::map("classics", "SANHE")?;
    for key in map.keys() {
        if key.split('\u{1}').any(|b| b == branch) {
            return Some(key.clone());
        }
    }
    None
}

fn sanhe_elem(grp: &str) -> String {
    tables::lookup("classics", "SANHE", grp).to_string()
}

fn sanhe_lookup(table: &str, branch: &str) -> String {
    match sanhe_group(branch) {
        Some(grp) => tables::lookup("classics", table, &grp).to_string(),
        None => String::new(),
    }
}

/// `xiang_zhi_relation`（:169）：乡支十三名词判定。
pub fn xiang_zhi_relation(zhao_elem: &str, xiang_elem: &str, zhi_elem: &str) -> Option<Value> {
    let xiang_role = liuqin_of(zhao_elem, xiang_elem);
    let zhi_role = liuqin_of(zhao_elem, zhi_elem);
    let hit = tables::get("classics", "XIANG13").get(k2(&xiang_role, &zhi_role))?;
    let hit = hit.as_array()?;
    let mut m = Map::new();
    m.insert("name".into(), hit[0].clone());
    m.insert("group".into(), hit[1].clone());
    m.insert("luck".into(), hit[2].clone());
    m.insert("text".into(), hit[3].clone());
    m.insert("xiangRole".into(), Value::String(xiang_role));
    m.insert("zhiRole".into(), Value::String(zhi_role));
    Some(Value::Object(m))
}

/// `fu_yi_of`（:184）：被扶／被抑。
pub fn fu_yi_of(xiang_elem: &str, zhi_elem: &str) -> (String, String) {
    if !xiang_elem.is_empty() && sheng(xiang_elem) == zhi_elem {
        return (
            "被扶".into(),
            "乡生支，为被扶，多主好事得进，坏事解散。".into(),
        );
    }
    if !zhi_elem.is_empty() && sheng(zhi_elem) == xiang_elem {
        return (
            "被抑".into(),
            "支生乡，为被抑，多主好事佚退，坏事快来。".into(),
        );
    }
    (String::new(), String::new())
}

// ---------------------------------------------------------------------------
// 二、四时休王（enrich 用）
// ---------------------------------------------------------------------------

/// `season_of`（:223）：农历六月用季夏，余依节气。
pub fn season_of(jieqi: &str, lunar_month_num: i64) -> String {
    if lunar_month_num == 6 {
        return "季夏".into();
    }
    tables::lookup("classics", "SEASON_BY_JIEQI", jieqi.trim()).to_string()
}

/// `wangshuai_of`（:230）。
pub fn wangshuai_of(elem: &str, season: &str) -> String {
    tables::lookup2("classics", "SEASON_WANGSHUAI", season, elem).to_string()
}

/// `qi_of`（:234）。
pub fn qi_of(wangshuai: &str) -> String {
    if wangshuai.is_empty() {
        return String::new();
    }
    let you = strings(tables::get("classics", "YOU_QI"));
    if you.iter().any(|x| x == wangshuai) {
        "有气".into()
    } else {
        "无气".into()
    }
}

// ---------------------------------------------------------------------------
// 三、六甲旬与纳甲
// ---------------------------------------------------------------------------

/// `xun_of`（:274）：日柱所在旬。
pub fn xun_of(day_gz: &str) -> String {
    let gz = day_gz.trim();
    if gz.chars().count() < 2 {
        return String::new();
    }
    match config::jiazi().iter().position(|x| x == gz) {
        Some(i) => XUN_NAMES[i / 10].to_string(),
        None => String::new(),
    }
}

/// `najia`（:282）：五行 → 该旬所配干支。
pub fn najia(elem: &str, xun: &str) -> Vec<Value> {
    let mut out = Vec::new();
    let table = tables::path("classics", "XUN_STEM_BRANCH", &[xun]);
    for stem in elem_stems(elem) {
        let branch = s(table.get(&stem).unwrap_or(&Value::Null));
        if branch.is_empty() {
            continue;
        }
        let mut m = Map::new();
        m.insert("stem".into(), Value::String(stem.clone()));
        m.insert("branch".into(), Value::String(branch.clone()));
        m.insert(
            "yinyang".into(),
            Value::String(tables::lookup("classics", "STEM_YINYANG", &stem).to_string()),
        );
        m.insert("gz".into(), Value::String(format!("{stem}{branch}")));
        out.push(Value::Object(m));
    }
    out
}

// ---------------------------------------------------------------------------
// 五、神煞（shensha）
// ---------------------------------------------------------------------------

/// `shensha`（:541）：全部神煞所在之支。
pub fn shensha(
    month_num: i64,
    year_gz: &str,
    month_gz: &str,
    day_gz: &str,
    hour_gz: &str,
    season: &str,
    ming_branch: &str,
    gender: &str,
) -> Map<String, Value> {
    let mut out = Map::new();
    let yb = nth_branch(year_gz, 1);
    let mb = nth_branch(month_gz, 1);
    let db = nth_branch(day_gz, 1);
    let hb = nth_branch(hour_gz, 1);
    let mkey = month_num.to_string();

    let put = |out: &mut Map<String, Value>, name: &str, branch: &str, text: &str| {
        let mut m = Map::new();
        m.insert("branch".into(), Value::String(branch.to_string()));
        m.insert("text".into(), Value::String(text.to_string()));
        out.insert(name.to_string(), Value::Object(m));
    };

    if let Some(v) = tables::get("classics", "DA_SHA").get(&mkey) {
        if !v.is_null() {
            put(
                &mut out,
                "月大煞",
                &s(v),
                tables::text("classics", "DA_SHA_TEXT"),
            );
        }
    }
    if !mb.is_empty() {
        let v = sanhe_lookup("XIAO_SHA_BY_SANHE", &mb);
        if !v.is_empty() {
            let mut m = Map::new();
            m.insert("branch".into(), Value::String(v));
            m.insert(
                "text".into(),
                Value::String(tables::text("classics", "XIAO_SHA_TEXT").to_string()),
            );
            m.insert(
                "suspect".into(),
                Value::String(tables::text("classics", "XIAO_SHA_SUSPECT").to_string()),
            );
            out.insert("月小煞".into(), Value::Object(m));
        }
        let v = sanhe_lookup("YUE_JIE_SHA_BY_SANHE", &mb);
        if !v.is_empty() {
            put(
                &mut out,
                "月劫煞",
                &v,
                tables::text("classics", "YUE_JIE_SHA_TEXT"),
            );
        }
    }
    if !yb.is_empty() {
        let v = sanhe_lookup("JIE_SHA_BY_SANHE", &yb);
        if !v.is_empty() {
            put(
                &mut out,
                "劫煞",
                &v,
                tables::text("classics", "JIE_SHA_TEXT"),
            );
        }
    }
    if month_num != 0 {
        let cycle = strings(tables::get("classics", "SANG_MEN_CYCLE"));
        let i = (month_num - 1).rem_euclid(4) as usize;
        put(
            &mut out,
            "丧门",
            cycle.get(i).map(|x| x.as_str()).unwrap_or(""),
            tables::text("classics", "SANG_MEN_TEXT"),
        );
        put(
            &mut out,
            "煞阴",
            &tables::lookup("classics", "SHA_YIN", &mkey).to_string(),
            tables::text("classics", "SHA_YIN_TEXT"),
        );
        let start = tables::text("classics", "TIAN_YI_START_BRANCH");
        let start_month = tables::get("classics", "TIAN_YI_START_MONTH")
            .as_i64()
            .unwrap_or(0);
        let idx = (idx12(start).unwrap_or(0) as i64 + (month_num - start_month)).rem_euclid(12);
        put(
            &mut out,
            "天医(左行)",
            BRANCHES[idx as usize],
            tables::text("classics", "TIAN_YI_TEXT"),
        );
        let idx = (idx12("戌").unwrap_or(0) as i64 - (month_num - 1)).rem_euclid(12);
        put(
            &mut out,
            "月厌",
            BRANCHES[idx as usize],
            tables::text("classics", "YUE_YAN_TEXT"),
        );
        // 天煞／地煞／天医（三合组）
        if let Some(td) = tables::map("classics", "TIAN_DI_SHA") {
            for (months, vals) in td {
                let hit = months
                    .split('\u{1}')
                    .any(|m| m.parse::<i64>().ok() == Some(month_num));
                if !hit {
                    continue;
                }
                for (name, br) in vals.as_object().into_iter().flatten() {
                    let key = if name == "天医" { "天医(三合)" } else { name };
                    let mut m = Map::new();
                    m.insert("branch".into(), br.clone());
                    m.insert(
                        "text".into(),
                        Value::String(tables::text("classics", "TIAN_DI_SHA_TEXT").into()),
                    );
                    if name == "天医" {
                        m.insert(
                            "suspect".into(),
                            Value::String(tables::text("classics", "TIAN_DI_SHA_SUSPECT").into()),
                        );
                    }
                    out.insert(key.to_string(), Value::Object(m));
                }
                break;
            }
        }
    }
    if !mb.is_empty() {
        let v = tables::lookup("classics", "YUE_XING", &mb).to_string();
        if !v.is_empty() {
            let mut m = Map::new();
            m.insert("branch".into(), Value::String(v));
            m.insert(
                "text".into(),
                Value::String("月刑：与月支相刑之辰。".into()),
            );
            out.insert("月刑".into(), Value::Object(m));
        }
    }
    // 驿马：年月日时各起
    let mut ma = Map::new();
    for (label, br) in [("年", &yb), ("月", &mb), ("日", &db), ("时", &hb)] {
        if br.is_empty() {
            continue;
        }
        let v = sanhe_lookup("YI_MA_BY_SANHE", br);
        if !v.is_empty() {
            ma.insert(label.to_string(), Value::String(v));
        }
    }
    if !ma.is_empty() {
        let mut m = Map::new();
        m.insert("branches".into(), Value::Object(ma.clone()));
        m.insert(
            "branch".into(),
            ma.get("年").cloned().unwrap_or(Value::String(String::new())),
        );
        m.insert(
            "text".into(),
            Value::String(tables::text("classics", "YI_MA_TEXT").into()),
        );
        out.insert("驿马".into(), Value::Object(m));
    }
    let season2 = season.replace("季夏", "夏");
    if !season.is_empty() && !tables::path("classics", "GUAN_YUE_SEASON", &[&season2]).is_null() {
        let gy = tables::path("classics", "GUAN_YUE_SEASON", &[&season2]);
        for (name, key) in [("关", "关"), ("籥", "籥")] {
            let mut m = Map::new();
            m.insert("branch".into(), gy.get(key).cloned().unwrap_or(Value::Null));
            m.insert(
                "text".into(),
                Value::String(tables::text("classics", "GUAN_YUE_TEXT").into()),
            );
            out.insert(name.to_string(), Value::Object(m));
        }
    }
    if !db.is_empty() {
        put(
            &mut out,
            "支德",
            &tables::lookup("classics", "ZHI_DE", &db).to_string(),
            "凡子日德在巳，丑日德在午……（支德）",
        );
    }
    if !yb.is_empty() {
        let jl = tianyi_diyi_by_jiang(&yb);
        put(
            &mut out,
            "天医(月将)",
            &jl.0,
            tables::text("classics", "TIANYI_DIYI_TEXT"),
        );
        put(
            &mut out,
            "地医(月将)",
            &jl.1,
            tables::text("classics", "TIANYI_DIYI_TEXT"),
        );
        if !ming_branch.is_empty() {
            let xn = xingnian_nianli(&yb, ming_branch, gender);
            if !xn.0.is_empty() {
                put(
                    &mut out,
                    "行年",
                    &xn.0,
                    tables::text("classics", "XINGNIAN_TEXT"),
                );
            }
            if !xn.1.is_empty() {
                put(
                    &mut out,
                    "年立",
                    &xn.1,
                    tables::text("classics", "XINGNIAN_TEXT"),
                );
            }
        }
    }
    out
}

/// `gz[1]`（Python 的切片语义：不足 2 字给空）。
fn nth_branch(gz: &str, i: usize) -> String {
    gz.chars().nth(i).map(|c| c.to_string()).unwrap_or_default()
}

/// `_jiang_shift`（:494）。
fn jiang_shift(base_jiang: &str, base_branch: &str, target_jiang: &str) -> String {
    let order = strings(tables::get("classics", "YUE_JIANG_ORDER"));
    let Some(bi) = order.iter().position(|x| x == base_jiang) else {
        return String::new();
    };
    let Some(ti) = order.iter().position(|x| x == target_jiang) else {
        return String::new();
    };
    let Some(bb) = idx12(base_branch) else {
        return String::new();
    };
    let off = (ti as i64 - bi as i64).rem_euclid(12);
    BRANCHES[(bb as i64 + off).rem_euclid(12) as usize].to_string()
}

/// `tianyi_diyi_by_jiang`（:504）：以功曹加太岁，大吉下为天医，小吉下为地医。
fn tianyi_diyi_by_jiang(year_branch: &str) -> (String, String) {
    (
        jiang_shift("功曹", year_branch, "大吉"),
        jiang_shift("功曹", year_branch, "小吉"),
    )
}

/// `xingnian_nianli`（:515）：行年、年立。
fn xingnian_nianli(year_branch: &str, ming_branch: &str, gender: &str) -> (String, String) {
    if year_branch.is_empty() || ming_branch.is_empty() {
        return (String::new(), String::new());
    }
    let jiang = |b: &str| tables::lookup("classics", "YUE_JIANG_BRANCH", b).to_string();
    if gender == "female" {
        let base = jiang(year_branch);
        (
            jiang_shift(&base, ming_branch, "传送"),
            jiang_shift(&base, ming_branch, "徵明"),
        )
    } else {
        let base = jiang(ming_branch);
        (
            jiang_shift(&base, year_branch, "功曹"),
            jiang_shift(&base, year_branch, "天罡"),
        )
    }
}

// ---------------------------------------------------------------------------
// 六、六神游宫（日干）与行神（月家六神）
// ---------------------------------------------------------------------------

/// `liushen_yougong`（:627）：依日干起首兽，顺布兆与五乡。
pub fn liushen_yougong(day_gan: &str) -> Vec<String> {
    let first = tables::lookup(
        "classics",
        "DAY_GAN_FIRST_BEAST",
        &day_gan.chars().next().map(|c| c.to_string()).unwrap_or_default(),
    )
    .to_string();
    if first.is_empty() {
        return Vec::new();
    }
    let start = LIUSHEN_ORDER.iter().position(|x| *x == first).unwrap_or(0);
    (0..6)
        .map(|i| LIUSHEN_ORDER[(start + i) % 6].to_string())
        .collect()
}

/// `xingshen`（:636）：行神（月家六神），正月起位左行十二月。
pub fn xingshen(month_num: i64) -> Map<String, Value> {
    let mut out = Map::new();
    if !(1..=12).contains(&month_num) {
        return out;
    }
    if let Some(tab) = tables::map("classics", "XINGSHEN_START") {
        for (beast, start) in tab {
            let st = s(start);
            let Some(si) = idx12(&st) else { continue };
            let idx = (si as i64 + (month_num - 1)).rem_euclid(12) as usize;
            out.insert(beast.clone(), Value::String(BRANCHES[idx].to_string()));
        }
    }
    out
}

/// `xingshen_flags`（:648）：行神死害。
pub fn xingshen_flags(beast: &str, branch: &str) -> Vec<Value> {
    let rule = tables::path("classics", "LIUSHEN_SI_HAI", &[beast]);
    if rule.is_null() || branch.is_empty() {
        return Vec::new();
    }
    let mut flags = Vec::new();
    if strings(rule.get("死").unwrap_or(&Value::Null))
        .iter()
        .any(|x| x == branch)
    {
        flags.push(Value::String("死".into()));
    }
    if strings(rule.get("害").unwrap_or(&Value::Null))
        .iter()
        .any(|x| x == branch)
    {
        flags.push(Value::String("害".into()));
    }
    flags
}

// ---------------------------------------------------------------------------
// 七、入墓三式、干转支转
// ---------------------------------------------------------------------------

/// `rumu_three`（:678）。
pub fn rumu_three(
    zhao_elem: &str,
    zhi_elems: &[String],
    month_branch: &str,
    xun: &str,
    dasha_branch: &str,
) -> Vec<Value> {
    let mut out = Vec::new();
    let mu_ku = |e: &str| tables::lookup("classics", "MU_KU", e).to_string();
    let ru_mu_text = |k: &str| tables::lookup("classics", "RU_MU_TEXT", k);
    // 鬼行入墓：官鬼五行之墓库 == 当月，且盘中确有官鬼支
    let mut gui_elem = String::new();
    for e in ELEMS {
        if ke(e) == zhao_elem {
            gui_elem = e.to_string();
            break;
        }
    }
    if !gui_elem.is_empty()
        && mu_ku(&gui_elem) == month_branch
        && zhi_elems.iter().skip(1).any(|x| x == &gui_elem)
    {
        let mut m = Map::new();
        m.insert("name".into(), Value::String("鬼行入墓".into()));
        m.insert("hit".into(), Value::Bool(true));
        m.insert(
            "detail".into(),
            Value::String(format!(
                "本兆{}，官鬼属{}，{}月为{}之墓，盘中见{}支。",
                zhao_elem,
                gui_elem,
                tables::lookup("classics", "BRANCH_MONTH", month_branch),
                gui_elem,
                gui_elem
            )),
        );
        m.insert("text".into(), Value::String(ru_mu_text("鬼行入墓").into()));
        out.push(Value::Object(m));
    }
    let nj = najia(zhao_elem, xun);
    // 身入墓：本兆纳甲之支 == 当月支，且该支为本兆之墓
    for item in &nj {
        let br = s(&item["branch"]);
        if br == month_branch && mu_ku(zhao_elem) == month_branch {
            let mut m = Map::new();
            m.insert("name".into(), Value::String("身入墓".into()));
            m.insert("hit".into(), Value::Bool(true));
            m.insert(
                "detail".into(),
                Value::String(format!(
                    "{}属{}，{}是{}墓，身是入墓。",
                    s(&item["stem"]),
                    br,
                    br,
                    zhao_elem
                )),
            );
            m.insert("text".into(), Value::String(ru_mu_text("身入墓").into()));
            out.push(Value::Object(m));
            break;
        }
    }
    // 带煞入墓：本兆纳甲之支 == 月大煞之支，且该支为本兆之墓
    for item in &nj {
        let br = s(&item["branch"]);
        if !dasha_branch.is_empty() && br == dasha_branch && mu_ku(zhao_elem) == br {
            let mut m = Map::new();
            m.insert("name".into(), Value::String("带煞入墓".into()));
            m.insert("hit".into(), Value::Bool(true));
            m.insert(
                "detail".into(),
                Value::String(format!(
                    "{}{}属{}，大煞在{}，{}是{}墓，名带煞入幕。",
                    s(&item["stem"]),
                    zhao_elem,
                    br,
                    dasha_branch,
                    br,
                    zhao_elem
                )),
            );
            m.insert("text".into(), Value::String(ru_mu_text("带煞入墓").into()));
            out.push(Value::Object(m));
            break;
        }
    }
    out
}

/// `gan_zhuan`（:728）：干转（阳德自处）。
pub fn gan_zhuan(zhao_elem: &str, zhi_elems: &[String], xun: &str) -> Option<Value> {
    if !zhi_elems.iter().skip(1).any(|x| x == zhao_elem) {
        return None;
    }
    let yang_stem = elem_stems(zhao_elem).first().cloned().unwrap_or_default();
    let branch = s(tables::path("classics", "XUN_STEM_BRANCH", &[xun]).get(&yang_stem)?);
    if branch.is_empty() || branch_elem(&branch) != zhao_elem {
        return None;
    }
    let mut m = Map::new();
    m.insert("name".into(), Value::String("干转（阳德自处）".into()));
    m.insert("stem".into(), Value::String(yang_stem.clone()));
    m.insert("branch".into(), Value::String(branch.clone()));
    m.insert(
        "detail".into(),
        Value::String(format!(
            "{}{}属{}，{}边有{}，即名阳德自处。",
            yang_stem, zhao_elem, branch, branch, yang_stem
        )),
    );
    m.insert(
        "text".into(),
        Value::String(tables::text("classics", "GAN_ZHUAN_TEXT").into()),
    );
    Some(Value::Object(m))
}

/// `zhi_zhuan`（:744）：支转。
pub fn zhi_zhuan(zhao_elem: &str, zhi_elems: &[String], xun: &str) -> Option<Value> {
    if !zhi_elems.iter().skip(1).any(|x| x == zhao_elem) {
        return None;
    }
    let child = sheng(zhao_elem);
    if child.is_empty() {
        return None;
    }
    let yang_stem = elem_stems(&child).first().cloned().unwrap_or_default();
    let branch = s(tables::path("classics", "XUN_STEM_BRANCH", &[xun]).get(&yang_stem)?);
    if branch.is_empty() {
        return None;
    }
    let hidden = strings(tables::get("classics", "BRANCH_HIDDEN").get(&branch)?);
    let chou: Vec<String> = hidden
        .into_iter()
        .filter(|h| ke(&stem_elem(h)) == child)
        .collect();
    let mut detail = format!(
        "{}能生{}，{}{}属{}，名伏。",
        zhao_elem, child, yang_stem, child, branch
    );
    if !chou.is_empty() {
        detail.push_str(&format!(
            "{}中有{}（{}）克{}，见仇，故曰支转。",
            branch,
            chou.join("、"),
            stem_elem(&chou[0]),
            child
        ));
    }
    let mut m = Map::new();
    m.insert("name".into(), Value::String("支转".into()));
    m.insert("stem".into(), Value::String(yang_stem));
    m.insert("branch".into(), Value::String(branch));
    m.insert("xianchou".into(), Value::Bool(!chou.is_empty()));
    m.insert(
        "chouStems".into(),
        Value::Array(chou.iter().map(|x| Value::String(x.clone())).collect()),
    );
    m.insert("detail".into(), Value::String(detail));
    m.insert(
        "text".into(),
        Value::String(tables::text("classics", "ZHI_ZHUAN_TEXT").into()),
    );
    Some(Value::Object(m))
}

// ---------------------------------------------------------------------------
// 八、君子小人、身命、头身足
// ---------------------------------------------------------------------------

/// `junzi_xiaoren`（:771）。
pub fn junzi_xiaoren(zhao_elem: &str, day_branch: &str, day_gan: &str) -> Value {
    let mut m = Map::new();
    m.insert("zhaoElem".into(), Value::String(zhao_elem.into()));
    m.insert("dayBranch".into(), Value::String(day_branch.into()));
    let db_elem = branch_elem(day_branch);
    m.insert("dayBranchElem".into(), Value::String(db_elem.clone()));
    m.insert(
        "head".into(),
        Value::String(tables::text("duanci", "JUNZI_HEAD").into()),
    );
    if !db_elem.is_empty() && ke(&db_elem) == zhao_elem {
        m.insert("role".into(), Value::String("君子".into()));
        m.insert(
            "reason".into(),
            Value::String(format!(
                "日支{}属{}，克本兆{}，克我者为君子。",
                day_branch, db_elem, zhao_elem
            )),
        );
    } else if !db_elem.is_empty() && ke(zhao_elem) == db_elem {
        m.insert("role".into(), Value::String("小人".into()));
        m.insert(
            "reason".into(),
            Value::String(format!(
                "本兆{}克日支{}（属{}），我克者为小人。",
                zhao_elem, day_branch, db_elem
            )),
        );
    } else {
        m.insert("role".into(), Value::String(String::new()));
        m.insert(
            "reason".into(),
            Value::String("本兆与日支非相克之属，不成君子小人之别。".into()),
        );
    }
    let mut texts = Vec::new();
    for tab in ["JUNZI_BY_ZHAO_A", "JUNZI_BY_ZHAO_B", "JUNZI_BY_ZHAO_C"] {
        let v = tables::lookup("duanci", tab, zhao_elem);
        if !v.is_empty() {
            texts.push(Value::String(v.to_string()));
        }
    }
    m.insert("texts".into(), Value::Array(texts));
    let yang_zhao = strings(tables::get("duanci", "YANG_ZHAO"));
    m.insert(
        "yinyangZhao".into(),
        Value::String(if yang_zhao.iter().any(|x| x == zhao_elem) {
            "阳".into()
        } else {
            "阴".into()
        }),
    );
    m.insert(
        "yinyangRule".into(),
        Value::String(tables::text("duanci", "YINYANG_ZHAO_RULE").into()),
    );
    // 剥落：日干克本兆
    let gan: String = day_gan.chars().take(1).collect();
    let pair = elem_ganpair(&stem_elem(&gan));
    let boluo_text = tables::lookup("duanci", "BOLUO_PAIRS", &k2(&pair, zhao_elem)).to_string();
    let rule = tables::text("duanci", "BOLUO_YINYANG");
    let mut boluo = Map::new();
    if !boluo_text.is_empty() {
        let yang_b = strings(tables::get("duanci", "YANG_BRANCHES"));
        let yin_b = strings(tables::get("duanci", "YIN_BRANCHES"));
        let yy = if yang_b.iter().any(|x| x == day_branch) {
            "阳"
        } else if yin_b.iter().any(|x| x == day_branch) {
            "阴"
        } else {
            ""
        };
        boluo.insert("hit".into(), Value::Bool(true));
        boluo.insert("text".into(), Value::String(boluo_text));
        boluo.insert("dayGanPair".into(), Value::String(pair));
        boluo.insert("dayYinYang".into(), Value::String(yy.into()));
        boluo.insert(
            "verdict".into(),
            Value::String(
                if yy == "阳" {
                    "阳日卜得剥落，君子。"
                } else if yy == "阴" {
                    "阴日卜得剥卦，小人。"
                } else {
                    ""
                }
                .into(),
            ),
        );
        boluo.insert("rule".into(), Value::String(rule.into()));
    } else {
        boluo.insert("hit".into(), Value::Bool(false));
        boluo.insert("rule".into(), Value::String(rule.into()));
    }
    m.insert("boluo".into(), Value::Object(boluo));
    Value::Object(m)
}

/// `shen_ming`（:810）：身命（兆为身，日辰为命）。
pub fn shen_ming(zhao_elem: &str, day_gan: &str) -> Value {
    let gan: String = day_gan.chars().take(1).collect();
    let pair = elem_ganpair(&stem_elem(&gan));
    let mut m = Map::new();
    m.insert(
        "head".into(),
        Value::String(tables::text("duanci", "SHEN_MING_HEAD").into()),
    );
    m.insert("dayGan".into(), Value::String(gan));
    m.insert("dayGanPair".into(), Value::String(pair.clone()));
    if tables::lookup("duanci", "SHEN_KE_MING", &pair) == zhao_elem {
        m.insert("verdict".into(), Value::String("身克命".into()));
        m.insert("luck".into(), Value::String("xiong".into()));
        m.insert(
            "text".into(),
            Value::String(tables::text("duanci", "SHEN_KE_MING_TEXT").into()),
        );
        m.insert(
            "detail".into(),
            Value::String("身克命多凶，主不得、假。".into()),
        );
    } else if tables::lookup("duanci", "MING_KE_SHEN", &pair) == zhao_elem {
        m.insert("verdict".into(), Value::String("命克身".into()));
        m.insert("luck".into(), Value::String("ji".into()));
        m.insert(
            "text".into(),
            Value::String(tables::text("duanci", "MING_KE_SHEN_TEXT").into()),
        );
        m.insert(
            "detail".into(),
            Value::String("命克身为吉，主得、真。".into()),
        );
    } else {
        m.insert("verdict".into(), Value::String(String::new()));
        m.insert("luck".into(), Value::String("ping".into()));
        m.insert(
            "detail".into(),
            Value::String("本兆与日干非身克命、命克身之属。".into()),
        );
    }
    Value::Object(m)
}

/// `tou_shen_zu`（:835）：头身足。
pub fn tou_shen_zu(zhao_elem: &str, elements: &[String]) -> Value {
    let mut parts: Map<String, Value> = Map::new();
    parts.insert("头".into(), Value::Array(vec![]));
    parts.insert("身".into(), Value::Array(vec![]));
    parts.insert("足".into(), Value::Array(vec![]));
    for (i, xiang) in XIANG_ORDER.iter().enumerate() {
        let Some(part) = TOU_SHEN_ZU_MAP
            .iter()
            .find(|(k, _)| k == xiang)
            .map(|(_, v)| *v)
        else {
            continue;
        };
        let zhi = elements.get(i + 1).cloned().unwrap_or_default();
        let (fu, fu_text) = fu_yi_of(xiang, &zhi);
        let ke_s = if ke(&zhi) == *xiang {
            "被克"
        } else if ke(xiang) == zhi {
            "克支"
        } else {
            ""
        };
        let mut m = Map::new();
        m.insert("xiang".into(), Value::String(format!("{xiang}乡")));
        m.insert("zhi".into(), Value::String(zhi));
        m.insert("fuyi".into(), Value::String(fu));
        m.insert("ke".into(), Value::String(ke_s.into()));
        m.insert("fuyiText".into(), Value::String(fu_text));
        let arr = parts.get_mut(part).and_then(|v| v.as_array_mut());
        if let Some(arr) = arr {
            arr.push(Value::Object(m));
        }
    }
    let mut out = Map::new();
    out.insert(
        "head".into(),
        Value::String(tables::text("duanci", "TOU_SHEN_ZU_HEAD").into()),
    );
    out.insert("parts".into(), Value::Object(parts));
    out.insert(
        "zhaoPart".into(),
        Value::String(
            TOU_SHEN_ZU_MAP
                .iter()
                .find(|(k, _)| *k == zhao_elem)
                .map(|(_, v)| v.to_string())
                .unwrap_or_default(),
        ),
    );
    Value::Object(out)
}

// ---------------------------------------------------------------------------
// 九、细分六亲两法
// ---------------------------------------------------------------------------

fn parent_elem(elem: &str) -> String {
    ELEMS
        .iter()
        .find(|e| sheng(e) == elem)
        .map(|e| e.to_string())
        .unwrap_or_default()
}

fn officer_elem(elem: &str) -> String {
    ELEMS
        .iter()
        .find(|e| ke(e) == elem)
        .map(|e| e.to_string())
        .unwrap_or_default()
}

/// `liuqin_yinyang`（:875）。
pub fn liuqin_yinyang(zhao_elem: &str) -> Value {
    let es = elem_stems(zhao_elem);
    let (yang, yin) = (
        es.first().cloned().unwrap_or_default(),
        es.get(1).cloned().unwrap_or_default(),
    );
    let child = sheng(zhao_elem);
    let father = parent_elem(zhao_elem);
    let wealth = ke(zhao_elem);
    let elder = officer_elem(zhao_elem);
    let cs = elem_stems(&child);
    let fs = elem_stems(&father);
    let ws = elem_stems(&wealth);
    let els = elem_stems(&elder);
    let mut m = Map::new();
    m.insert("rule".into(), Value::String("五行阴阳细分六亲之法：我为阳干，弟为同行阴干；男孩（长子）为我生之阳干，女孩（次女）为我生之阴干；父为生我之阳干，母为生我之阴干；正妻正财为我克之阳干，小妾偏财为我克之阴干；长辈为男为生我之阳干，女为生我之阴干。".into()));
    m.insert("me".into(), Value::String(yang));
    m.insert("brother".into(), Value::String(yin));
    m.insert(
        "son".into(),
        Value::String(cs.first().cloned().unwrap_or_default()),
    );
    m.insert(
        "daughter".into(),
        Value::String(cs.get(1).cloned().unwrap_or_default()),
    );
    m.insert(
        "father".into(),
        Value::String(fs.first().cloned().unwrap_or_default()),
    );
    m.insert(
        "mother".into(),
        Value::String(fs.get(1).cloned().unwrap_or_default()),
    );
    m.insert(
        "wife".into(),
        Value::String(ws.first().cloned().unwrap_or_default()),
    );
    m.insert(
        "concubine".into(),
        Value::String(ws.get(1).cloned().unwrap_or_default()),
    );
    m.insert(
        "elderMale".into(),
        Value::String(els.first().cloned().unwrap_or_default()),
    );
    m.insert(
        "elderFemale".into(),
        Value::String(els.get(1).cloned().unwrap_or_default()),
    );
    m.insert("text".into(), Value::String("我为丙火，弟为丁火（若我是弟则为丁火，兄为丙火），男孩、长子为戊土，女孩、次子为己土，父为甲木，木为乙木，正妻正财为庚金，小妾偏财为辛金（若为现代，妻为庚金，财为辛金），长辈为男为壬水，女为癸水。".into()));
    Value::Object(m)
}

/// `liuqin_ganhe`（:910）。
pub fn liuqin_ganhe(zhao_elem: &str) -> Value {
    let es = elem_stems(zhao_elem);
    let me = es.first().cloned().unwrap_or_default();
    let brother = es.get(1).cloned().unwrap_or_default();
    let wife = tables::lookup("classics", "GAN_HE", &me).to_string();
    let mother = elem_stems(&parent_elem(zhao_elem))
        .get(1)
        .cloned()
        .unwrap_or_default();
    let father = tables::lookup("classics", "GAN_HE", &mother).to_string();
    let wife_child_elem = sheng(&stem_elem(&wife));
    let cs = elem_stems(&wife_child_elem);
    let mut m = Map::new();
    m.insert("rule".into(), Value::String("干合生克细分六亲之法：我为甲木，己土为妻，此为天干五合。癸水为母，生我者也，戊土为父，五合于母，我克于父。子为妻所生，如我为母所生，故庚辛为子女，亦是我克，如我克父也。虽可以我起始，上下网络，然一前一后，三代即可。".into()));
    m.insert("me".into(), Value::String(me.clone()));
    m.insert("wife".into(), Value::String(wife));
    m.insert("mother".into(), Value::String(mother));
    m.insert("father".into(), Value::String(father));
    m.insert(
        "son".into(),
        Value::String(cs.first().cloned().unwrap_or_default()),
    );
    m.insert(
        "daughter".into(),
        Value::String(cs.get(1).cloned().unwrap_or_default()),
    );
    m.insert("brother".into(), Value::String(brother));
    m.insert("childElem".into(), Value::String(wife_child_elem));
    Value::Object(m)
}

// ---------------------------------------------------------------------------
// 十、五兆入何方、杂言命中
// ---------------------------------------------------------------------------

/// `match_ru_he_fang`（:940）。
pub fn match_ru_he_fang(zhao_elem: &str, zhi_elem: &str, elements: &[String]) -> Vec<Value> {
    let mut hits = Vec::new();
    for group in tables::list("duanci", "RU_HE_FANG") {
        let pairs = group.get("pairs").cloned().unwrap_or(Value::Null);
        let gan = s(pairs.get(k2(zhao_elem, zhi_elem)).unwrap_or(&Value::Null));
        if gan.is_empty() {
            continue;
        }
        let target_elem = tables::lookup("classics", "GANPAIR_ELEM", &gan).to_string();
        let present = elements.iter().skip(1).any(|x| x == &target_elem);
        let mut m = Map::new();
        m.insert("title".into(), group["title"].clone());
        m.insert("text".into(), group["text"].clone());
        m.insert("luck".into(), group["luck"].clone());
        m.insert("ruGan".into(), Value::String(gan));
        m.insert("ruElem".into(), Value::String(target_elem));
        m.insert("xiangPresent".into(), Value::Bool(present));
        hits.push(Value::Object(m));
    }
    hits
}

/// `match_zayan`（:954）：「五兆杂言」命中。
pub fn match_zayan(
    zhao_elem: &str,
    zhi_elem: &str,
    elements: &[String],
    wangshuai_map: &Map<String, Value>,
) -> Value {
    let mut out = Map::new();
    let general: Vec<Value> = strings(tables::get("duanci", "ZAYAN_GENERAL"))
        .into_iter()
        .map(Value::String)
        .collect();
    out.insert("general".into(), Value::Array(general));
    let mut items: Vec<Value> = Vec::new();
    for ent in tables::list("duanci", "ZAYAN_YUNWEN") {
        let Some(pair) = ent.as_array() else { continue };
        if pair.len() < 2 {
            continue;
        }
        let cond = pair[0].as_array().cloned().unwrap_or_default();
        if cond.len() >= 2 && s(&cond[0]) == zhao_elem && s(&cond[1]) == zhi_elem {
            let mut m = Map::new();
            m.insert("kind".into(), Value::String("韵文象辞".into()));
            m.insert("text".into(), pair[1].clone());
            items.push(Value::Object(m));
        }
    }
    let xx = tables::lookup("duanci", "ZAYAN_XIANGXING", &k2(zhao_elem, zhi_elem)).to_string();
    if !xx.is_empty() {
        let mut m = Map::new();
        m.insert("kind".into(), Value::String("两两相刑".into()));
        m.insert("text".into(), Value::String(xx));
        items.push(Value::Object(m));
    }
    out.insert(
        "xiangshi".into(),
        Value::Array(
            strings(tables::get("duanci", "ZAYAN_XIANGSHI"))
                .into_iter()
                .map(Value::String)
                .collect(),
        ),
    );
    out.insert(
        "jianwu".into(),
        Value::Array(
            strings(tables::get("duanci", "ZAYAN_JIANWU"))
                .into_iter()
                .map(Value::String)
                .collect(),
        ),
    );
    // 鬼入卦：官鬼五行之休王 → 五类鬼
    let mut gui_elem = String::new();
    for e in ELEMS {
        if ke(e) == zhao_elem {
            gui_elem = e.to_string();
            break;
        }
    }
    if !gui_elem.is_empty() && elements.iter().skip(1).any(|x| x == &gui_elem) {
        let ws = wangshuai_map
            .get(&gui_elem)
            .map(s)
            .unwrap_or_default();
        let key = if ws.is_empty() {
            String::new()
        } else {
            ws.replace("休废", "休")
        };
        let mut text = tables::lookup("duanci", "GUI_RU_GUA", &key).to_string();
        if text.is_empty() {
            text = tables::lookup("duanci", "GUI_RU_GUA", &ws).to_string();
        }
        if !text.is_empty() {
            let mut m = Map::new();
            m.insert("kind".into(), Value::String("鬼入卦".into()));
            m.insert("text".into(), Value::String(text));
            m.insert(
                "detail".into(),
                Value::String(format!("官鬼属{}，当令为{}。", gui_elem, ws)),
            );
            items.push(Value::Object(m));
        }
    }
    // 兆身与支之生克
    let push_item = |items: &mut Vec<Value>, kind: &str, text: &str| {
        let mut m = Map::new();
        m.insert("kind".into(), Value::String(kind.into()));
        m.insert("text".into(), Value::String(text.into()));
        items.push(Value::Object(m));
    };
    if ke(zhao_elem) == zhi_elem {
        push_item(&mut items, "兆身克支", "兆身克支，忧妻。");
    } else if ke(zhi_elem) == zhao_elem {
        push_item(&mut items, "支克兆身", "支克兆身，忧病患、官书。");
    } else if sheng(zhao_elem) == zhi_elem {
        push_item(&mut items, "兆身生支", "兆身生支，为子。");
    } else if sheng(zhi_elem) == zhao_elem {
        push_item(&mut items, "支生兆身", "支生兆身，父母吉。");
    }
    // 王相胎没兆分类
    let zhao_ws = wangshuai_map.get(zhao_elem).map(s).unwrap_or_default();
    match zhao_ws.as_str() {
        "王" => push_item(&mut items, "兆之休王", "王兆为官财。"),
        "相" => push_item(&mut items, "兆之休王", "相兆为己财。"),
        "胎" => push_item(&mut items, "兆之休王", "胎兆为妇人。"),
        "没" => push_item(&mut items, "兆之休王", "没为儿子。"),
        "囚" | "死" | "休" | "废" | "休废" => {
            push_item(&mut items, "兆之休王", "囚、死、休、废为疾病。")
        }
        _ => {}
    }
    // 父母／子／鬼／身入乡系列
    let mut ru_xiang = Vec::new();
    for (i, xiang) in XIANG_ORDER.iter().enumerate() {
        let zhi = elements.get(i + 1).cloned().unwrap_or_default();
        let zhi_role = liuqin_of(zhao_elem, &zhi);
        let xiang_role = liuqin_of(zhao_elem, xiang);
        for rule in tables::list("duanci", "RU_XIANG_RULES") {
            let r = rule.as_array().cloned().unwrap_or_default();
            if r.len() < 4 {
                continue;
            }
            if s(&r[0]) == zhi_role && s(&r[1]) == xiang_role {
                let mut m = Map::new();
                m.insert("xiang".into(), Value::String(format!("{xiang}乡")));
                m.insert("zhi".into(), Value::String(zhi.clone()));
                m.insert("name".into(), r[2].clone());
                m.insert("text".into(), r[3].clone());
                m.insert("zhiRole".into(), Value::String(zhi_role.clone()));
                m.insert("xiangRole".into(), Value::String(xiang_role.clone()));
                ru_xiang.push(Value::Object(m));
            }
        }
    }
    out.insert("ruXiang".into(), Value::Array(ru_xiang));
    out.insert(
        "fangwei".into(),
        Value::String(tables::lookup("duanci", "ZHAO_FANGWEI", zhao_elem).to_string()),
    );
    // 头戴系列
    let dai = tables::lookup("duanci", "TOU_DAI", &k2(zhao_elem, zhi_elem)).to_string();
    if !dai.is_empty() {
        let mut m = Map::new();
        m.insert("kind".into(), Value::String("头足象辞".into()));
        m.insert("text".into(), Value::String(dai));
        items.push(Value::Object(m));
    }
    out.insert("items".into(), Value::Array(items));
    Value::Object(out)
}

// ---------------------------------------------------------------------------
// 十一、断辞检索
// ---------------------------------------------------------------------------

/// `duanci_25`（:1017）：廿五式逐乡断辞。
pub fn duanci_25(zhao_elem: &str, elements: &[String]) -> Vec<Value> {
    let mut rows = Vec::new();
    for (i, xiang) in XIANG_ORDER.iter().enumerate() {
        let zhi = elements.get(i + 1).cloned().unwrap_or_default();
        let hit = tables::path("duanci", "DUANCI_25", &[zhao_elem, xiang])
            .get(&zhi)
            .cloned()
            .unwrap_or(Value::Null);
        let Some(hit) = hit.as_array() else { continue };
        if hit.len() < 2 {
            continue;
        }
        let mut m = Map::new();
        m.insert("xiang".into(), Value::String(format!("{xiang}乡")));
        m.insert("xiangElem".into(), Value::String((*xiang).to_string()));
        m.insert("zhiElem".into(), Value::String(zhi.clone()));
        m.insert(
            "xiangRole".into(),
            Value::String(
                tables::lookup2("duanci", "XIANG_ROLE", zhao_elem, xiang).to_string(),
            ),
        );
        m.insert("zhiRole".into(), Value::String(liuqin_of(zhao_elem, &zhi)));
        m.insert("text".into(), hit[0].clone());
        m.insert("luck".into(), hit[1].clone());
        let sus =
            tables::lookup("duanci", "DUANCI_25_SUSPECT", &k2(&k2(zhao_elem, xiang), &zhi))
                .to_string();
        if !sus.is_empty() {
            m.insert("suspect".into(), Value::String(sus));
        }
        rows.push(Value::Object(m));
    }
    rows
}

/// `duanci_zhaozhi`（:1039）。
pub fn duanci_zhaozhi(zhao_elem: &str, zhi_elem: &str) -> Value {
    let hit = tables::path("duanci", "DUANCI_ZHAOZHI", &[zhao_elem])
        .get(zhi_elem)
        .cloned()
        .unwrap_or(Value::Null);
    let Some(hit) = hit.as_array() else {
        return Value::Null;
    };
    if hit.len() < 2 {
        return Value::Null;
    }
    let mut m = Map::new();
    m.insert("text".into(), hit[0].clone());
    m.insert("luck".into(), hit[1].clone());
    m.insert(
        "title".into(),
        Value::String(format!("{zhao_elem}兆{zhi_elem}支")),
    );
    Value::Object(m)
}

/// `duanci_sishi`（:1047）。
pub fn duanci_sishi(zhao_elem: &str, zhi_elem: &str) -> Value {
    let key = k2(zhao_elem, zhi_elem);
    let text = tables::lookup("duanci", "DUANCI_SISHI", &key).to_string();
    if text.is_empty() {
        let miss = tables::lookup("duanci", "DUANCI_SISHI_MISSING", &key).to_string();
        if miss.is_empty() {
            return Value::Null;
        }
        let mut m = Map::new();
        m.insert("text".into(), Value::String(String::new()));
        m.insert("missing".into(), Value::String(miss));
        m.insert(
            "title".into(),
            Value::String(format!("{zhao_elem}兆{zhi_elem}支")),
        );
        return Value::Object(m);
    }
    let mut m = Map::new();
    m.insert("text".into(), Value::String(text));
    m.insert(
        "title".into(),
        Value::String(format!("{zhao_elem}兆{zhi_elem}支")),
    );
    let sus = tables::lookup("duanci", "DUANCI_SISHI_SUSPECT", &key).to_string();
    if !sus.is_empty() {
        m.insert("suspect".into(), Value::String(sus));
    }
    Value::Object(m)
}

// ---------------------------------------------------------------------------
// 十二、enrich —— 古法层总入口（wuzhao_classics.py:1067）
// ---------------------------------------------------------------------------

/// 把《要诀略》古法层结果叠加到排盘之上。
///
/// `elements`：六位五行 `[兆, 木乡之支, 火乡之支, 土乡之支, 金乡之支, 水乡之支]`；
/// `ganzhi`：`[年柱, 月柱, 日柱, 时柱, 分柱]`；`options`：`xingshenMonth` / `mingZhi` / `gender`。
pub fn enrich(
    elements_in: &[String],
    ganzhi: &[String],
    jieqi: &str,
    lunar_month: i64,
    options: &Map<String, Value>,
) -> Value {
    let mut elements: Vec<String> = elements_in.to_vec();
    while elements.len() < 6 {
        elements.push(String::new());
    }
    let mut gz: Vec<String> = ganzhi.to_vec();
    while gz.len() < 5 {
        gz.push(String::new());
    }
    let (year_gz, month_gz, day_gz, hour_gz) =
        (gz[0].clone(), gz[1].clone(), gz[2].clone(), gz[3].clone());

    let zhao = elements[0].clone();
    let zhi = match XIANG_ORDER.iter().position(|x| *x == zhao) {
        Some(i) => elements[i + 1].clone(),
        None => String::new(),
    };
    let day_gan: String = day_gz.chars().take(1).collect();
    let day_branch = nth_branch(&day_gz, 1);
    let season = season_of(jieqi, lunar_month);

    // 行神月制：默认农历月；'jieqi' 时以月建（节气月）为准
    let month_mode = match options.get("xingshenMonth").map(s) {
        Some(v) if !v.is_empty() => v,
        _ => "lunar".to_string(),
    };
    let month_branch = nth_branch(&month_gz, 1);
    // 旧核心 `BRANCH_MONTH.get(month_branch, 0)`（:1095）——值是整数，必须按整数取，
    // 按字符串取会得到空串并退化成 0（月家神煞会整块丢失）。
    let jieqi_month = tables::lookup_int("classics", "BRANCH_MONTH", &month_branch).unwrap_or(0);
    let mut month_num = if month_mode == "lunar" { lunar_month } else { jieqi_month };
    if month_num == 0 {
        month_num = if jieqi_month != 0 { jieqi_month } else { lunar_month };
    }

    let xun = xun_of(&day_gz);
    let kongwang = strings(tables::get("classics", "XUN_KONGWANG").get(&xun).unwrap_or(&Value::Null));
    let beasts = liushen_yougong(&day_gan);
    let xs_map = xingshen(month_num);
    let ss = shensha(
        month_num,
        &year_gz,
        &month_gz,
        &day_gz,
        &hour_gz,
        &season,
        &options.get("mingZhi").map(s).unwrap_or_default(),
        &options.get("gender").map(s).unwrap_or_default(),
    );

    let mut wangshuai_map = Map::new();
    for e in ELEMS {
        wangshuai_map.insert(e.to_string(), Value::String(wangshuai_of(e, &season)));
    }

    // 逐位古法信息
    let mut positions: Vec<Value> = Vec::new();
    for idx in 0..6 {
        let elem = elements[idx].clone();
        let is_zhao = idx == 0;
        let xiang_elem = if is_zhao { zhao.clone() } else { XIANG_ORDER[idx - 1].to_string() };
        let nj = najia(&elem, &xun);
        let xiang_nj = if is_zhao { nj.clone() } else { najia(&xiang_elem, &xun) };
        let nj_branches: Vec<String> = nj.iter().map(|it| s(&it["branch"])).collect();
        let xiang_branches: Vec<String> = xiang_nj.iter().map(|it| s(&it["branch"])).collect();
        let mut all_branches: Vec<String> = Vec::new();
        for b in xiang_branches.iter().chain(nj_branches.iter()) {
            if !all_branches.contains(b) {
                all_branches.push(b.clone());
            }
        }
        let mut m = Map::new();
        m.insert("index".into(), Value::Number(idx.into()));
        m.insert("label".into(), Value::String(POSITION_LABELS[idx].into()));
        m.insert("xiangElem".into(), Value::String(xiang_elem.clone()));
        m.insert("elem".into(), Value::String(elem.clone()));
        m.insert(
            "role".into(),
            Value::String(if is_zhao { "本兆".into() } else { liuqin_of(&zhao, &elem) }),
        );
        m.insert(
            "xiangRole".into(),
            Value::String(if is_zhao {
                "本兆".into()
            } else {
                tables::lookup2("duanci", "XIANG_ROLE", &zhao, &xiang_elem).to_string()
            }),
        );
        m.insert(
            "beast".into(),
            Value::String(beasts.get(idx).cloned().unwrap_or_default()),
        );
        let ws = wangshuai_of(&xiang_elem, &season);
        m.insert("wangshuai".into(), Value::String(ws.clone()));
        m.insert("qi".into(), Value::String(qi_of(&ws)));
        m.insert("najia".into(), Value::Array(nj.clone()));
        m.insert("xiangNajia".into(), Value::Array(xiang_nj.clone()));
        m.insert(
            "kongwang".into(),
            Value::Array(
                nj_branches
                    .iter()
                    .filter(|b| kongwang.contains(b))
                    .map(|b| Value::String(b.clone()))
                    .collect(),
            ),
        );
        m.insert(
            "xiangKongwang".into(),
            Value::Array(
                xiang_branches
                    .iter()
                    .filter(|b| kongwang.contains(b))
                    .map(|b| Value::String(b.clone()))
                    .collect(),
            ),
        );
        if !is_zhao {
            if let Some(rel) = xiang_zhi_relation(&zhao, &xiang_elem, &elem) {
                m.insert("xiang13".into(), rel);
            }
            let (fu, fu_text) = fu_yi_of(&xiang_elem, &elem);
            if !fu.is_empty() {
                m.insert("fuyi".into(), Value::String(fu));
                m.insert("fuyiText".into(), Value::String(fu_text));
            }
        }
        // 本位纳甲支所犯神煞（乡、支两路纳甲各查，标其所自出）
        let mut shensha_hits = Vec::new();
        for (name, info) in ss.iter() {
            let br = s(info.get("branch").unwrap_or(&Value::Null));
            if br.is_empty() || !all_branches.contains(&br) {
                continue;
            }
            let mut src = Vec::new();
            if xiang_branches.contains(&br) {
                src.push("乡");
            }
            if nj_branches.contains(&br) {
                src.push("支");
            }
            let mut h = Map::new();
            h.insert("name".into(), Value::String(name.clone()));
            h.insert("branch".into(), Value::String(br));
            h.insert("from".into(), Value::String(src.join("／")));
            shensha_hits.push(Value::Object(h));
        }
        if !shensha_hits.is_empty() {
            m.insert("shensha".into(), Value::Array(shensha_hits));
        }
        // 行神所临（以纳甲支反查）
        let mut xingshen_hits = Vec::new();
        for (beast, brv) in xs_map.iter() {
            let br = s(brv);
            if br.is_empty() || !all_branches.contains(&br) {
                continue;
            }
            let mut src = Vec::new();
            if xiang_branches.contains(&br) {
                src.push("乡");
            }
            if nj_branches.contains(&br) {
                src.push("支");
            }
            let mut h = Map::new();
            h.insert("beast".into(), Value::String(beast.clone()));
            h.insert("branch".into(), Value::String(br.clone()));
            h.insert("from".into(), Value::String(src.join("／")));
            h.insert("flags".into(), Value::Array(xingshen_flags(beast, &br)));
            xingshen_hits.push(Value::Object(h));
        }
        if !xingshen_hits.is_empty() {
            m.insert("xingshen".into(), Value::Array(xingshen_hits));
        }
        positions.push(Value::Object(m));
    }

    // 行神总表
    let mut xingshen_rows = Vec::new();
    for beast in LIUSHEN_ORDER {
        let br = xs_map.get(beast).map(s).unwrap_or_default();
        let mut row = Map::new();
        row.insert("beast".into(), Value::String(beast.into()));
        row.insert("branch".into(), Value::String(br.clone()));
        row.insert("flags".into(), Value::Array(xingshen_flags(beast, &br)));
        row.insert(
            "sanchen".into(),
            Value::String(tables::lookup("duanci", "XINGSHEN_SANCHEN", beast).to_string()),
        );
        let sus = tables::lookup("duanci", "XINGSHEN_START_SUSPECT", beast).to_string();
        if !sus.is_empty() {
            row.insert("suspect".into(), Value::String(sus));
        }
        xingshen_rows.push(Value::Object(row));
    }

    // 行伏：行神与游宫伏神同临一位者
    let mut xing_fu_hits = Vec::new();
    for pos in &positions {
        let fu_beast = s(&pos["beast"]);
        if let Some(hits) = pos.get("xingshen").and_then(|v| v.as_array()) {
            for hit in hits {
                let beast = s(&hit["beast"]);
                let mut text = tables::lookup("duanci", "XING_FU", &k2(&beast, &fu_beast)).to_string();
                if text.is_empty() && beast == fu_beast {
                    text = tables::lookup("duanci", "XING_FU_HE", &fu_beast).to_string();
                }
                if !text.is_empty() {
                    let mut m = Map::new();
                    m.insert("position".into(), pos["label"].clone());
                    m.insert("xing".into(), Value::String(beast));
                    m.insert("fu".into(), Value::String(fu_beast.clone()));
                    m.insert("text".into(), Value::String(text));
                    xing_fu_hits.push(Value::Object(m));
                }
            }
        }
    }

    // 冲合刑害（各位纳甲支与日支相较；乡支两路纳甲去重后同查）
    let mut ganzhi_rel = Vec::new();
    if !day_branch.is_empty() {
        for pos in &positions {
            let mut seen: Vec<String> = Vec::new();
            let mut chain: Vec<Value> = Vec::new();
            if let Some(a) = pos.get("xiangNajia").and_then(|v| v.as_array()) {
                chain.extend(a.iter().cloned());
            }
            if let Some(a) = pos.get("najia").and_then(|v| v.as_array()) {
                chain.extend(a.iter().cloned());
            }
            for it in chain {
                let gz_key = s(&it["gz"]);
                if seen.contains(&gz_key) {
                    continue;
                }
                seen.push(gz_key.clone());
                let br = s(&it["branch"]);
                let mut rels: Vec<String> = Vec::new();
                if tables::lookup("classics", "CHONG", &br) == day_branch {
                    rels.push("冲".into());
                }
                if tables::lookup("classics", "LIUHE", &br) == day_branch {
                    rels.push("合".into());
                }
                if tables::lookup("classics", "XING", &br) == day_branch {
                    rels.push("刑".into());
                }
                if tables::lookup("classics", "LIUHAI", &br) == day_branch {
                    rels.push("害".into());
                }
                if let Some(grp) = sanhe_group(&br) {
                    if grp.split('\u{1}').any(|b| b == day_branch) && day_branch != br {
                        rels.push(format!("三合{}局", sanhe_elem(&grp)));
                    }
                }
                if !rels.is_empty() {
                    let mut m = Map::new();
                    m.insert("position".into(), pos["label"].clone());
                    m.insert("gz".into(), Value::String(gz_key));
                    m.insert("branch".into(), Value::String(br));
                    m.insert(
                        "rels".into(),
                        Value::Array(rels.into_iter().map(Value::String).collect()),
                    );
                    m.insert("dayBranch".into(), Value::String(day_branch.clone()));
                    ganzhi_rel.push(Value::Object(m));
                }
            }
        }
    }

    let dasha = ss
        .get("月大煞")
        .and_then(|v| v.get("branch"))
        .map(s)
        .unwrap_or_default();
    let rumu = rumu_three(
        &zhao,
        &elements,
        &tables::lookup("classics", "MONTH_BRANCH", &month_num.to_string()).to_string(),
        &xun,
        &dasha,
    );

    let kw_zhao = tables::lookup2("classics", "KONGWANG_ZHAO", &xun, &zhao).to_string();
    let mut kongwang_block = Map::new();
    kongwang_block.insert("xun".into(), Value::String(xun.clone()));
    kongwang_block.insert(
        "branches".into(),
        Value::Array(kongwang.iter().map(|b| Value::String(b.clone())).collect()),
    );
    kongwang_block.insert(
        "text".into(),
        Value::String(tables::lookup("classics", "KONGWANG_TEXT", &xun).to_string()),
    );
    kongwang_block.insert("zhaoText".into(), Value::String(kw_zhao));
    kongwang_block.insert(
        "general".into(),
        Value::String(tables::text("classics", "KONGWANG_GENERAL").into()),
    );
    kongwang_block.insert(
        "wuzi".into(),
        Value::String(tables::text("classics", "KONGWANG_WUZI").into()),
    );
    let sus = tables::lookup("classics", "KONGWANG_ZHAO_SUSPECT", &xun).to_string();
    if !sus.is_empty() {
        kongwang_block.insert("suspect".into(), Value::String(sus));
    }

    let mut season_block = Map::new();
    season_block.insert("season".into(), Value::String(season.clone()));
    season_block.insert("map".into(), Value::Object(wangshuai_map.clone()));
    season_block.insert(
        "text".into(),
        Value::String(tables::text("duanci", "SISHI_WANGSHUAI_TEXT").into()),
    );
    let zhao_ws = wangshuai_map.get(&zhao).map(s).unwrap_or_default();
    season_block.insert("zhaoWangshuai".into(), Value::String(zhao_ws.clone()));
    season_block.insert("zhaoQi".into(), Value::String(qi_of(&zhao_ws)));
    let sus = tables::lookup("classics", "SEASON_WANGSHUAI_SUSPECT", &season).to_string();
    if !sus.is_empty() {
        season_block.insert("suspect".into(), Value::String(sus));
    }

    let mut out = Map::new();
    out.insert("zhaoElem".into(), Value::String(zhao.clone()));
    out.insert("zhiElem".into(), Value::String(zhi.clone()));
    out.insert(
        "shenGong".into(),
        Value::String(if zhao.is_empty() { String::new() } else { format!("{zhao}乡") }),
    );
    out.insert("season".into(), Value::String(season.clone()));
    out.insert("monthNum".into(), Value::Number(month_num.into()));
    out.insert("monthMode".into(), Value::String(month_mode));
    out.insert("xun".into(), Value::String(xun.clone()));
    out.insert("dayGan".into(), Value::String(day_gan.clone()));
    out.insert("dayBranch".into(), Value::String(day_branch.clone()));
    out.insert("positions".into(), Value::Array(positions));
    out.insert("qi".into(), Value::Object(season_block));
    let mut changsheng = Map::new();
    changsheng.insert(
        "text".into(),
        Value::String(tables::lookup("duanci", "TWELVE_STAGES_TEXT", &zhao).to_string()),
    );
    changsheng.insert("elem".into(), Value::String(zhao.clone()));
    out.insert("changsheng".into(), Value::Object(changsheng));
    let mut zhao_ju = Map::new();
    zhao_ju.insert(
        "head".into(),
        Value::String(tables::lookup("duanci", "ZHAO_JU_HEAD", &zhao).to_string()),
    );
    zhao_ju.insert(
        "zongxiang".into(),
        Value::String(tables::lookup("duanci", "ZHAO_ZONGXIANG", &zhao).to_string()),
    );
    zhao_ju.insert(
        "role".into(),
        tables::path("duanci", "XIANG_ROLE", &[&zhao]).clone(),
    );
    out.insert("zhaoJu".into(), Value::Object(zhao_ju));
    out.insert("duanci25".into(), Value::Array(duanci_25(&zhao, &elements)));
    out.insert("duanciZhaozhi".into(), duanci_zhaozhi(&zhao, &zhi));
    out.insert("duanciSishi".into(), duanci_sishi(&zhao, &zhi));
    out.insert(
        "junzi".into(),
        junzi_xiaoren(&zhao, &day_branch, &day_gan),
    );
    out.insert(
        "junziZhaozhi".into(),
        Value::String(tables::lookup("duanci", "JUNZI_ZHAOZHI", &k2(&zhao, &zhi)).to_string()),
    );
    out.insert("shenming".into(), shen_ming(&zhao, &day_gan));
    out.insert("toushenzu".into(), tou_shen_zu(&zhao, &elements));

    let mut najia_block = Map::new();
    najia_block.insert("xun".into(), Value::String(xun.clone()));
    najia_block.insert(
        "xunTable".into(),
        tables::path("classics", "XUN_STEM_BRANCH", &[&xun]).clone(),
    );
    najia_block.insert("kongwang".into(), Value::Object(kongwang_block));
    najia_block.insert(
        "ganZhuan".into(),
        gan_zhuan(&zhao, &elements, &xun).unwrap_or(Value::Null),
    );
    najia_block.insert(
        "zhiZhuan".into(),
        zhi_zhuan(&zhao, &elements, &xun).unwrap_or(Value::Null),
    );
    najia_block.insert("ruMu".into(), Value::Array(rumu));
    najia_block.insert("relations".into(), Value::Array(ganzhi_rel));
    najia_block.insert("liuqinYinYang".into(), liuqin_yinyang(&zhao));
    najia_block.insert("liuqinGanHe".into(), liuqin_ganhe(&zhao));
    let mut liushu = Map::new();
    liushu.insert(
        "text".into(),
        Value::String(tables::text("classics", "LIUSHU_TEXT").into()),
    );
    liushu.insert("map".into(), tables::get("classics", "LIUSHU").clone());
    najia_block.insert("liushu".into(), Value::Object(liushu));
    let mut wuhe = Map::new();
    wuhe.insert(
        "text".into(),
        Value::String(tables::text("classics", "WUHE_TEXT").into()),
    );
    wuhe.insert(
        "tianen".into(),
        Value::String(tables::text("classics", "TIANEN_TEXT").into()),
    );
    wuhe.insert(
        "dayHe".into(),
        Value::String(tables::lookup("classics", "WUHE", &day_gz).to_string()),
    );
    wuhe.insert(
        "dayLi".into(),
        Value::Bool(strings(tables::get("classics", "WULI")).iter().any(|x| x == &day_gz)),
    );
    najia_block.insert("wuhe".into(), Value::Object(wuhe));
    let mut tianshe = Map::new();
    tianshe.insert(
        "text".into(),
        Value::String(tables::text("classics", "TIANSHE_MUCANG_TEXT").into()),
    );
    tianshe.insert(
        "hit".into(),
        Value::Bool(tables::lookup("classics", "TIANSHE", &season) == day_gz),
    );
    tianshe.insert(
        "mucang".into(),
        tables::path("classics", "MUCANG", &[&season]).clone(),
    );
    najia_block.insert("tianshe".into(), Value::Object(tianshe));
    najia_block.insert(
        "xingText".into(),
        Value::String(tables::text("classics", "XING_TEXT").into()),
    );
    najia_block.insert(
        "liuhaiText".into(),
        Value::String(tables::text("classics", "LIUHAI_TEXT").into()),
    );
    najia_block.insert(
        "sanheText".into(),
        Value::String(tables::text("classics", "SANHE_TEXT").into()),
    );
    out.insert("najia".into(), Value::Object(najia_block));

    let mut shensha_block = Map::new();
    shensha_block.insert(
        "items".into(),
        Value::Array(
            ss.iter()
                .map(|(k, v)| {
                    let mut with_name = Map::new();
                    with_name.insert("name".into(), Value::String(k.clone()));
                    if let Some(src) = v.as_object() {
                        for (kk, vv) in src {
                            with_name.insert(kk.clone(), vv.clone());
                        }
                    }
                    Value::Object(with_name)
                })
                .collect(),
        ),
    );
    shensha_block.insert(
        "qiuMuMonthly".into(),
        tables::path("classics", "QIU_MU_MONTHLY", &[&month_num.to_string()]).clone(),
    );
    let season2 = season.replace("季夏", "夏");
    shensha_block.insert(
        "qiuMuSeasonal".into(),
        tables::path("classics", "QIU_MU_SEASONAL", &[&season2]).clone(),
    );
    shensha_block.insert(
        "qiuMuSuspect".into(),
        Value::String(tables::text("classics", "QIU_MU_SUSPECT").into()),
    );
    shensha_block.insert(
        "yuText".into(),
        Value::String(tables::text("classics", "YU_TEXT").into()),
    );
    shensha_block.insert(
        "taisui".into(),
        Value::String(tables::text("classics", "TAISUI_MINGFEN").into()),
    );
    out.insert("shensha".into(), Value::Object(shensha_block));

    let mut liushen_block = Map::new();
    liushen_block.insert(
        "yougong".into(),
        Value::Array(
            (0..6)
                .map(|i| {
                    let mut m = Map::new();
                    m.insert("position".into(), Value::String(POSITION_LABELS[i].into()));
                    m.insert(
                        "beast".into(),
                        Value::String(beasts.get(i).cloned().unwrap_or_default()),
                    );
                    Value::Object(m)
                })
                .collect(),
        ),
    );
    liushen_block.insert(
        "yougongText".into(),
        Value::String(tables::text("classics", "YOUGONG_TEXT").into()),
    );
    liushen_block.insert(
        "yougongSuspect".into(),
        Value::String(tables::text("classics", "YOUGONG_SUSPECT").into()),
    );
    liushen_block.insert("zhushi".into(), tables::get("duanci", "LIUSHEN_ZHUSHI").clone());
    liushen_block.insert("se".into(), tables::get("duanci", "LIUSHEN_SE").clone());
    liushen_block.insert(
        "seText".into(),
        Value::String(tables::text("duanci", "LIUSHEN_SE_TEXT").into()),
    );
    liushen_block.insert(
        "xiangsheng".into(),
        tables::get("duanci", "LIUSHEN_XIANGSHENG").clone(),
    );
    liushen_block.insert(
        "zhaoBing".into(),
        Value::String(
            beasts
                .first()
                .map(|b| tables::lookup("duanci", "ZHAO_BING_LIUSHEN", b).to_string())
                .unwrap_or_default(),
        ),
    );
    liushen_block.insert(
        "zhaoBingAll".into(),
        tables::get("duanci", "ZHAO_BING_LIUSHEN").clone(),
    );
    liushen_block.insert(
        "qiWuxiang".into(),
        tables::path("duanci", "ZHAO_QI_WUXIANG", &[&zhao]).clone(),
    );
    liushen_block.insert(
        "suoRu".into(),
        Value::String(tables::text("duanci", "LIUSHEN_SUO_RU").into()),
    );
    liushen_block.insert(
        "ruJin".into(),
        Value::String(tables::text("duanci", "LIUSHEN_RU_JIN").into()),
    );
    out.insert("liushen".into(), Value::Object(liushen_block));

    let mut xs_block = Map::new();
    xs_block.insert(
        "head".into(),
        Value::String(tables::text("duanci", "XINGSHEN_HEAD").into()),
    );
    xs_block.insert("monthNum".into(), Value::Number(month_num.into()));
    xs_block.insert("rows".into(), Value::Array(xingshen_rows));
    xs_block.insert("xingFu".into(), Value::Array(xing_fu_hits));
    xs_block.insert(
        "xingZhong".into(),
        Value::String(tables::text("duanci", "XING_ZHONG").into()),
    );
    xs_block.insert(
        "siHai".into(),
        tables::get("duanci", "LIUSHEN_SI_HAI").clone(),
    );
    xs_block.insert("cases".into(), tables::get("duanci", "XINGSHEN_CASES").clone());
    out.insert("xingshen".into(), Value::Object(xs_block));

    out.insert(
        "ruHeFang".into(),
        Value::Array(match_ru_he_fang(&zhao, &zhi, &elements)),
    );
    out.insert(
        "zayan".into(),
        match_zayan(&zhao, &zhi, &elements, &wangshuai_map),
    );
    out.insert("weijie".into(), tables::get("duanci", "WEIJIE").clone());
    let mut shu = Map::new();
    shu.insert(
        "shengcheng".into(),
        tables::get("classics", "SHENG_CHENG_SHU").clone(),
    );
    shu.insert(
        "shengchengText".into(),
        Value::String(tables::text("classics", "SHENG_CHENG_TEXT").into()),
    );
    shu.insert("ganShu".into(), tables::get("classics", "GAN_SHU").clone());
    shu.insert("zhiShu".into(), tables::get("classics", "ZHI_SHU").clone());
    shu.insert(
        "ganzhiShuText".into(),
        Value::String(tables::text("classics", "GANZHI_SHU_TEXT").into()),
    );
    shu.insert("wuyin".into(), tables::get("classics", "WUYIN_SHU").clone());
    shu.insert(
        "wuyinText".into(),
        Value::String(tables::text("classics", "WUYIN_TEXT").into()),
    );
    out.insert("shu".into(), Value::Object(shu));

    Value::Object(out)
}
