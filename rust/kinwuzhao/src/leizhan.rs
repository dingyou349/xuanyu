//! 阶段 D-2：`wuzhao_leizhan.py`（旧核心 933 行）九门类占移植。
//!
//! 行号均指旧核心
//! `.runtime/core/90269b…/project/astropy/websrv/wuzhao_leizhan.py`：
//! `_ganpair_of` :651、`_count_elem` :655、`_luwei_jiang` :660、`_rule` :672、
//! `leizhan` :678（卜病 :695、卜官事 :732、卜财 :777、卜行人 :811、卜六亲 :843、
//! 卜宅田丘墓 :900、卜数射覆 :930、卜怪异 :957、杂卜 :990）。
//!
//! 文本表与判定表全部来自 `data/tables.json`（`scripts/wuzhao-tables/gen.py` 机械导出），
//! 本文件只保留判定逻辑与原文里写在代码中的少量拼装句子。
use serde_json::{Map, Value};

use crate::classics::liuqin_of;
use crate::tables::{self, k3};

const XIANG_ORDER: [&str; 5] = ["木", "火", "土", "金", "水"];

// ---------------------------------------------------------------------------
// 查表小工具
// ---------------------------------------------------------------------------

fn t(name: &str) -> &'static str {
    tables::text("leizhan", name)
}

fn d(name: &str, key: &str) -> &'static str {
    tables::lookup("leizhan", name, key)
}

/// 二维**嵌套**查表（`{兆: {旺相: 色}}` 这类）。
fn d2(name: &str, k1: &str, k2v: &str) -> &'static str {
    tables::lookup2("leizhan", name, k1, k2v)
}

/// 二维**复合键**查表：旧核心键是元组，生成器写成 `"甲\u{1}子"` 的扁平键。
fn flat2(name: &str, k1: &str, k2v: &str) -> &'static str {
    tables::lookup("leizhan", name, &tables::k2(k1, k2v))
}

fn list(name: &str) -> &'static Vec<Value> {
    tables::list("leizhan", name)
}

fn map(name: &str) -> Option<&'static Map<String, Value>> {
    tables::map("leizhan", name)
}

/// `X_TEXTS[i][1]`（正文）。
fn tx(name: &str, i: usize) -> &'static str {
    list(name)
        .get(i)
        .and_then(|v| v.get(1))
        .and_then(|v| v.as_str())
        .unwrap_or("")
}

/// 取二维数组值（`(a, b)` 元组）。
#[allow(dead_code)]
fn pair_of(name: &str, key: &str) -> Vec<String> {
    tables::path("leizhan", name, &[key])
        .as_array()
        .map(|a| {
            a.iter()
                .map(|v| v.as_str().unwrap_or("").to_string())
                .collect()
        })
        .unwrap_or_default()
}

fn sval(v: Option<&Value>) -> String {
    v.and_then(|x| x.as_str()).unwrap_or("").to_string()
}

/// `_rule`（:672）：`{'title','text'}` 再按关键字顺序追加。
fn rule(title: &str, text: &str) -> Map<String, Value> {
    let mut m = Map::new();
    m.insert("title".into(), Value::String(title.to_string()));
    m.insert("text".into(), Value::String(text.to_string()));
    m
}

fn with(mut r: Map<String, Value>, key: &str, val: Value) -> Map<String, Value> {
    r.insert(key.to_string(), val);
    r
}

fn s(v: &str) -> Value {
    Value::String(v.to_string())
}

/// `_ganpair_of`（:651）：日干 → 干对（甲乙/丙丁/…）。
fn ganpair_of(gan: &str) -> String {
    let e = d("STEM_ELEM", gan);
    if e.is_empty() {
        return String::new();
    }
    d("ELEM_GANPAIR", e).to_string()
}

/// `_count_elem`（:655）：六位（含兆）中某五行出现次数。
fn count_elem(elements: &[String], elem: &str) -> usize {
    elements.iter().filter(|e| *e == elem).count()
}

/// `_luwei_jiang`（:660）：官禄位（河魁加本命，视生日之支上所见神将）。
fn luwei_jiang(ming_branch: &str, day_branch: &str) -> String {
    if ming_branch.is_empty() || day_branch.is_empty() {
        return String::new();
    }
    for jiang in [
        "徵明", "太一", "胜光", "神后", "大吉", "小吉", "从魁", "太冲", "功曹", "传送", "天罡",
        "河魁",
    ] {
        if jiang_shift("河魁", ming_branch, jiang) == day_branch {
            return jiang.to_string();
        }
    }
    String::new()
}

/// :20 `MEN_ORDER`。
pub fn men_order() -> Vec<String> {
    list("MEN_ORDER")
        .iter()
        .map(|v| v.as_str().unwrap_or("").to_string())
        .collect()
}

// ---------------------------------------------------------------------------
// 主函数
// ---------------------------------------------------------------------------

/// `wuzhao_classics.py:494` `_jiang_shift`：以 base 神将加于 base 支，求 target 神将所临之支。
fn jiang_shift(base_jiang: &str, base_branch: &str, target_jiang: &str) -> String {
    let order = list("YUE_JIANG_ORDER");
    let branches = list("BRANCHES");
    let idx = |v: &'static Vec<Value>, name: &str| v.iter().position(|x| x.as_str() == Some(name));
    let (Some(bi), Some(ti), Some(bri)) = (
        idx(order, base_jiang),
        idx(order, target_jiang),
        idx(branches, base_branch),
    ) else {
        return String::new();
    };
    let off = (ti as i64 - bi as i64).rem_euclid(12);
    branches
        .get(((bri as i64 + off) % 12) as usize)
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string()
}

/// `leizhan`（:678）：九门判定 + 通则条文。
///
/// 保真复刻：旧核心签名收 `season`（以及 `gz` 里的年/月/时柱）但**从不使用**
/// （`wuzhao_leizhan.py:678-685` 仅解包），这里同样保留参数、不做任何推断。
#[allow(clippy::too_many_arguments)]
#[allow(unused_variables)]
pub fn leizhan(
    zhao: &str,
    zhi: &str,
    elements_in: &[String],
    ganzhi: &[String],
    season: &str,
    beasts: &[String],
    shensha_map: &Map<String, Value>,
    wangshuai_map: &Map<String, Value>,
    _xun: &str,
    _kongwang: &[String],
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
    let day_gan = day_gz.chars().take(1).collect::<String>();
    let day_branch = day_gz.chars().skip(1).take(1).collect::<String>();
    let pair = ganpair_of(&day_gan);
    let zhao_ws = sval(wangshuai_map.get(zhao));
    let beast_of = |i: usize| beasts.get(i).cloned().unwrap_or_default();
    let mut out = Map::new();

    // ---- 卜病（:695）----
    let mut rules: Vec<Value> = Vec::new();
    if !pair.is_empty() {
        let v = flat2("BING_WEI", &pair, zhao);
        if !v.is_empty() {
            let r = rule("病在何处", v);
            let r = with(r, "source", s(t("BING_WEI_TEXT")));
            let r = with(r, "detail", s(&format!("{pair}日卜得{zhao}兆。")));
            rules.push(Value::Object(r));
        }
    }
    if let Some(v) = map("BING_TONGCHU").and_then(|m| m.get(zhao).cloned()) {
        let r = rule("病痛处", v.as_str().unwrap_or(""));
        rules.push(Value::Object(with(r, "source", s(t("BING_TONGCHU_TEXT")))));
    }
    if let Some(v) = map("BING_GUISHEN").and_then(|m| m.get(zhao).cloned()) {
        let qi = "若王相，是神所为；无气，鬼精所作。";
        let text = format!("{}{}", v.as_str().unwrap_or(""), qi);
        let r = rule("何鬼神所作", &text);
        let r = with(r, "source", s(t("BING_GUISHEN_TEXT")));
        let r = with(r, "detail", s(&format!("本兆当令为{zhao_ws}。")));
        rules.push(Value::Object(r));
    }
    if let Some(v) = map("BING_CHAKUN").and_then(|m| m.get(zhao).cloned()) {
        let arr = v.as_array().cloned().unwrap_or_default();
        let cha = arr.first().and_then(|x| x.as_str()).unwrap_or("");
        let kun = arr.get(1).and_then(|x| x.as_str()).unwrap_or("");
        let r = rule("差困日", &format!("{cha}日差，{kun}日逢鬼即困。"));
        rules.push(Value::Object(with(r, "source", s(t("BING_CHAKUN_TEXT")))));
    }
    if let Some(m) = map("BING_YIGUI") {
        for (k, v) in m {
            if !day_gan.is_empty() && k.contains(&day_gan) {
                let arr = v.as_array().cloned().unwrap_or_default();
                let yi = arr.first().and_then(|x| x.as_str()).unwrap_or("");
                let gui = arr.get(1).and_then(|x| x.as_str()).unwrap_or("");
                let r = rule(
                    "医鬼日",
                    &format!("{k}日，医在{yi}，鬼在{gui}；逢医即吉，值鬼即凶。"),
                );
                let r = with(r, "source", s(t("BING_YIGUI_TEXT")));
                let mut br = Map::new();
                br.insert("医".into(), s(yi));
                br.insert("鬼".into(), s(gui));
                let r = with(r, "branches", Value::Object(br));
                rules.push(Value::Object(r));
                break;
            }
        }
    }
    if d("BING_RUMU_DAY", &day_branch) == zhao && !zhao.is_empty() {
        let r = rule(
            "入墓病",
            &format!("{day_branch}日得{zhao}，此是入墓，病者忧。"),
        );
        let r = with(
            r,
            "source",
            s("卜病，戌日得火，辰日得土，未日得木，丑日得金，此是入墓，病者忧。"),
        );
        let r = with(r, "luck", s("xiong"));
        rules.push(Value::Object(r));
    }
    let key = k3(&day_gz, zhao, zhi);
    if let Some(v) = map("BING_SHISI").and_then(|m| m.get(&key).cloned()) {
        let text = format!(
            "{}，卜病十死一生，此病鬼行入墓。",
            v.as_str().unwrap_or("")
        );
        let r = rule("十死一生", &text);
        let r = with(r, "source", s(tx("BING_TEXTS", 3)));
        let r = with(r, "luck", s("daxiong"));
        rules.push(Value::Object(r));
    }
    let kz = flat2("BING_ZHUANG_KE", zhao, zhi);
    if !kz.is_empty() {
        let r = rule("兆病状", kz);
        rules.push(Value::Object(with(
            r,
            "source",
            s("卜兆病状法（五兆相克致病）"),
        )));
    }
    let cz = flat2("BING_CHONG", zhao, zhi);
    if !cz.is_empty() {
        let r = rule("崇在何处", &format!("{}{}", cz, t("BING_CHONG_QI")));
        rules.push(Value::Object(with(
            r,
            "source",
            s("卜兆病状法（崇在处）"),
        )));
    }
    let mut body = Map::new();
    body.insert("rules".into(), Value::Array(rules));
    body.insert("texts".into(), tables::get("leizhan", "BING_TEXTS").clone());
    out.insert("卜病".into(), Value::Object(body));

    // ---- 卜官事（:732）----
    let mut rules: Vec<Value> = Vec::new();
    if let Some(v) = map("GUAN_ZHIWEI").and_then(|m| m.get(zhao).cloned()) {
        let r = rule("五兆官职", v.as_str().unwrap_or(""));
        rules.push(Value::Object(with(r, "source", s(t("GUAN_ZHIWEI_TEXT")))));
    }
    if let Some(v) = map("GUAN_CHUCHU").and_then(|m| m.get(zhao).cloned()) {
        let arr = v.as_array().cloned().unwrap_or_default();
        let chu = arr.first().and_then(|x| x.as_str()).unwrap_or("");
        let duan = arr.get(1).and_then(|x| x.as_str()).unwrap_or("");
        let r = rule(
            "遭官事早晚得出",
            &format!("以{chu}日出，子母相会。若不出，{duan}日断决。"),
        );
        rules.push(Value::Object(with(r, "source", s(tx("GUAN_TEXTS", 1)))));
    }
    if let Some(ma) = shensha_map
        .get("驿马")
        .and_then(|v| v.get("branches"))
        .and_then(|v| v.as_object())
    {
        let g = |k: &str| sval(ma.get(k));
        let text = format!(
            "年驿马{}、月驿马{}、日驿马{}、时驿马{}。与年驿马并为一岁事，月为一月事，日为一日，时为一时事。",
            if g("年").is_empty() { "—".to_string() } else { g("年") },
            if g("月").is_empty() { "—".to_string() } else { g("月") },
            if g("日").is_empty() { "—".to_string() } else { g("日") },
            if g("时").is_empty() { "—".to_string() } else { g("时") },
        );
        let r = rule("求官驿马", &text);
        let r = with(r, "source", s(tx("GUAN_TEXTS", 4)));
        let r = with(r, "branches", Value::Object(ma.clone()));
        rules.push(Value::Object(r));
    }
    if !zhao_ws.is_empty() {
        let text = if zhao_ws == "王" || zhao_ws == "相" {
            format!("兆得{zhao_ws}，有气，其罪不成之属；被扶即日了，被抑罪成。")
        } else {
            format!("兆得{zhao_ws}，无气；被扶即日了，被抑罪成，相克亦成。")
        };
        let r = rule("占忧官", &text);
        rules.push(Value::Object(with(r, "source", s(tx("GUAN_TEXTS", 6)))));
    }
    let dasha = sval(shensha_map.get("月大煞").and_then(|v| v.get("branch")));
    if !dasha.is_empty() {
        let najia_branches: Vec<String> = options
            .get("zhaoNajiaBranches")
            .and_then(|v| v.as_array())
            .map(|a| {
                a.iter()
                    .map(|x| x.as_str().unwrap_or("").to_string())
                    .collect()
            })
            .unwrap_or_default();
        if najia_branches.iter().any(|b| *b == dasha) {
            let r = rule("兆与大煞并", "兆与大煞并，为大贼，为州、刺史所录。");
            let r = with(r, "source", s(tx("GUAN_TEXTS", 7)));
            let r = with(r, "luck", s("daxiong"));
            rules.push(Value::Object(r));
        }
    }
    // 官禄位贵贱天命法须「以河魁加本命，视生日上见何神将」——无年命支则算不得。
    // 照实出占位行说明缺什么，不以任何缺省年命代填（不猜）。
    let ming = sval(options.get("mingZhi"));
    if !ming.is_empty() {
        let jiang = luwei_jiang(&ming, &day_branch);
        if !jiang.is_empty() {
            let text = format!(
                "本命{ming}，河魁加之，生日{day_branch}上见{jiang}：{}",
                d("GUAN_LUWEI", &jiang)
            );
            let r = rule("官禄位（天命法）", &text);
            let r = with(r, "source", s(tx("GUAN_TEXTS", 0)));
            let mut br = Map::new();
            br.insert("本命".into(), s(&ming));
            br.insert("神将".into(), s(&jiang));
            let r = with(r, "branches", Value::Object(br));
            rules.push(Value::Object(r));
        }
    } else {
        let r = rule(
            "官禄位（天命法）·待补年命",
            "此法须以河魁加本命、视生日上所见之神将而断；本盘未指定年命支，\
             故留白不断。于左栏「断法与类占 · 年命支」指定后即出。",
        );
        let r = with(r, "source", s(tx("GUAN_TEXTS", 0)));
        let r = with(r, "pending", s("mingZhi"));
        rules.push(Value::Object(r));
    }
    let mut body = Map::new();
    body.insert("rules".into(), Value::Array(rules));
    body.insert("texts".into(), tables::get("leizhan", "GUAN_TEXTS").clone());
    out.insert("卜官事".into(), Value::Object(body));

    // ---- 卜财（:777）----
    let mut rules: Vec<Value> = Vec::new();
    if let Some(want) = map("CAI_QIUCAI").and_then(|m| m.get(zhao).cloned()) {
        let want = want.as_str().unwrap_or("").to_string();
        let tail = format!(
            "本盘身宫入{zhi}支，{}。",
            if zhi == want { "正合" } else { "非其财支" }
        );
        let text = format!("{zhao}兆{want}支，为{zhao}财。{tail}");
        let r = rule("求财法", &text);
        let r = with(r, "source", s(t("CAI_QIUCAI_TEXT")));
        let r = with(r, "hit", Value::Bool(zhi == want));
        rules.push(Value::Object(r));
    }
    if let Some(v) = map("CAI_TOUZHU").and_then(|m| m.get(zhao).cloned()) {
        let r = rule("偷主形状颜色", v.as_str().unwrap_or(""));
        rules.push(Value::Object(with(r, "source", s(t("CAI_TOUZHU_TEXT")))));
    }
    let se = d2("CAI_SHIWU_SE", &pair, zhao);
    if !se.is_empty() {
        let r = rule("失财物色", &format!("{pair}日卜得{zhao}兆，{se}。"));
        rules.push(Value::Object(with(r, "source", s(t("CAI_SHIWU_SE_TEXT")))));
    }
    // 财乡：兆之「我克」五行所在乡（KE[zhao] 是 2 字串时取乡位）
    let ke_zhao = d("KE", zhao);
    let cai_beast = match XIANG_ORDER.iter().position(|x| *x == ke_zhao) {
        Some(i) => beast_of(i + 1),
        None => String::new(),
    };
    if !cai_beast.is_empty() && !d("CAI_LIUSHEN", &cai_beast).is_empty() {
        let r = rule(
            "财物与六神并",
            &format!("财乡（{ke_zhao}乡）乘{cai_beast}：{}", d("CAI_LIUSHEN", &cai_beast)),
        );
        rules.push(Value::Object(with(r, "source", s(tx("CAI_TEXTS", 0)))));
    }
    {
        let joined: Vec<String> = map("CAI_LIUQIN_SHEN")
            .map(|m| {
                m.iter()
                    .map(|(k, v)| format!("{k}看{}", v.as_str().unwrap_or("")))
                    .collect()
            })
            .unwrap_or_default();
        let r = rule("六亲看神", &format!("{}。", joined.join("、")));
        rules.push(Value::Object(with(r, "source", s(tx("CAI_TEXTS", 1)))));
    }
    if !zhao_ws.is_empty() {
        let v = match zhao_ws.as_str() {
            "王" => "成",
            "相" => "吉",
            "囚" => "凶",
            "死" => "妨主也",
            _ => "",
        };
        if !v.is_empty() {
            let r = rule("卖买生牲口", &format!("兆得{zhao_ws}，{v}。"));
            rules.push(Value::Object(with(r, "source", s(tx("CAI_TEXTS", 9)))));
        }
    }
    let mut body = Map::new();
    body.insert("rules".into(), Value::Array(rules));
    body.insert("texts".into(), tables::get("leizhan", "CAI_TEXTS").clone());
    out.insert("卜财".into(), Value::Object(body));

    // ---- 卜行人（:811）----
    let mut rules: Vec<Value> = Vec::new();
    if let Some(v) = map("XINGREN_HEFANG").and_then(|m| m.get(zhao).cloned()) {
        let r = rule(
            "行人在何方",
            &format!("{zhao}兆在{}。", v.as_str().unwrap_or("")),
        );
        let r = with(r, "source", s(t("XINGREN_HEFANG_TEXT")));
        let r = with(r, "suspect", s(t("XINGREN_HEFANG_SUSPECT")));
        rules.push(Value::Object(r));
    }
    if let Some(v) = map("XINGREN_HERI").and_then(|m| m.get(zhao).cloned()) {
        let arr = v.as_array().cloned().unwrap_or_default();
        let birth = arr.first().and_then(|x| x.as_str()).unwrap_or("");
        let wang: Vec<String> = arr
            .get(1)
            .and_then(|x| x.as_array())
            .map(|a| {
                a.iter()
                    .map(|x| x.as_str().unwrap_or("").to_string())
                    .collect()
            })
            .unwrap_or_default();
        let text = format!(
            "行人望本宫，{zhao}生于{birth}，王于{}日；所生月、日至，亦可墓日至（{zhao}墓在{}）。",
            wang.join("、"),
            d("MU_KU", zhao)
        );
        let r = rule("何日还", &text);
        let r = with(r, "source", s(t("XINGREN_HERI_TEXT")));
        let r = with(r, "extra", s(t("XINGREN_WUMU")));
        rules.push(Value::Object(r));
    }
    {
        let mut wang_rows: Vec<String> = Vec::new();
        if let Some(m) = map("XINGREN_WANG") {
            for (direction, table) in m {
                let v = table.get(zhao).and_then(|x| x.as_str()).unwrap_or("");
                if !v.is_empty() {
                    wang_rows.push(format!("卜{direction}行人：{v}"));
                }
            }
        }
        if !wang_rows.is_empty() {
            let r = rule(
                "望行人东西南北",
                &format!("{}。", wang_rows.join("；")),
            );
            rules.push(Value::Object(with(r, "source", s(t("XINGREN_WANG_TEXT")))));
        }
    }
    // 头足（头者木火乡、足者金水乡）
    {
        let belem = |x: &str| -> String {
            match XIANG_ORDER.iter().position(|y| *y == x) {
                Some(i) => elements[i + 1].clone(),
                None => String::new(),
            }
        };
        let tou = [belem("木"), belem("火")];
        let zu = [belem("金"), belem("水")];
        let r = rule(
            "头足所见",
            &format!(
                "头（木、火乡）见{}；足（金、水乡）见{}。",
                tou.join("、"),
                zu.join("、")
            ),
        );
        rules.push(Value::Object(with(
            r,
            "source",
            s("卜行人去不：兆身头上见火，足下见木，头足俱被扶，必行无疑。\
               卜行人达否：若头上见水，足下见金，头足被俱抑，行人不至，已行未还。"),
        )));
    }
    if zhao_ws == "王" || zhao_ws == "相" {
        let r = rule("早晚回", "得王相兆，来。王相兆，未还。");
        rules.push(Value::Object(with(r, "source", s(tx("XINGREN_TEXTS", 8)))));
    } else if zhao_ws == "休" || zhao_ws == "废" || zhao_ws == "休废" {
        let r = rule("早晚回", "得休废兆，欲还，亦忧病患。");
        rules.push(Value::Object(with(r, "source", s(tx("XINGREN_TEXTS", 4)))));
    }
    let mut body = Map::new();
    body.insert("rules".into(), Value::Array(rules));
    body.insert(
        "texts".into(),
        tables::get("leizhan", "XINGREN_TEXTS").clone(),
    );
    out.insert("卜行人".into(), Value::Object(body));

    // ---- 卜六亲（:843）----
    let mut rules: Vec<Value> = Vec::new();
    let yang = zhao == "木" || zhao == "火";
    {
        let r = rule(
            "怀妊男女",
            &format!(
                "本兆{zhao}，为{}兆，{}。",
                if yang { "阳" } else { "阴" },
                if yang { "生男" } else { "生女" }
            ),
        );
        rules.push(Value::Object(with(r, "source", s(tx("LIUQIN_TEXTS", 1)))));
    }
    {
        let r = rule(
            "阳兆阴兆丧",
            &format!(
                "卜得{}兆，{}。",
                if yang { "阳" } else { "阴" },
                if yang { "男丧妇" } else { "女丧夫" }
            ),
        );
        rules.push(Value::Object(with(r, "source", s(tx("LIUQIN_TEXTS", 7)))));
    }
    let want_zi = d("LIUQIN_YOUZI", zhao).to_string();
    if !want_zi.is_empty() {
        let hit = zhi == want_zi;
        let r = rule(
            "有子否",
            &format!(
                "{zhao}兆{want_zi}支为有子之属；本盘身宫入{zhi}支，{}。",
                if hit { "正合" } else { "不合" }
            ),
        );
        let r = with(r, "source", s(t("LIUQIN_YOUZI_TEXT")));
        let r = with(r, "hit", Value::Bool(hit));
        let r = with(r, "extra", s("若空亡与煞并，皆无子也。"));
        rules.push(Value::Object(r));
    }
    {
        let sheng_zhao = d("SHENG", zhao);
        let zi_beast = match XIANG_ORDER.iter().position(|x| *x == sheng_zhao) {
            Some(i) => beast_of(i + 1),
            None => String::new(),
        };
        if !zi_beast.is_empty() && !d("LIUQIN_WUSHEN_ZI", &zi_beast).is_empty() {
            let r = rule(
                "五神入子支",
                &format!(
                    "子孙乡（{sheng_zhao}乡）乘{zi_beast}：{}",
                    d("LIUQIN_WUSHEN_ZI", &zi_beast)
                ),
            );
            rules.push(Value::Object(with(r, "source", s(tx("LIUQIN_TEXTS", 0)))));
        }
    }
    {
        let r = rule(
            "求妇得否",
            &format!(
                "日辰克兆为得，扶兆亦得，兆克日辰不可得。兆王相大盛妇，休废妇贪夫。\
                 （本兆{zhao}，日支{day_branch}，当令{zhao_ws}。）"
            ),
        );
        rules.push(Value::Object(with(r, "source", s(tx("LIUQIN_TEXTS", 6)))));
    }
    // 行年、年立须年命支与性别（男女起法相反）——缺则照实出占位行，不以缺省代填。
    let ming = sval(options.get("mingZhi"));
    let gender = sval(options.get("gender"));
    if !ming.is_empty() && !gender.is_empty() {
        let mut xn: Vec<(&str, String)> = Vec::new();
        for name in ["行年", "年立"] {
            if let Some(v) = shensha_map.get(name) {
                xn.push((name, sval(v.get("branch"))));
            }
        }
        if !xn.is_empty() {
            let get = |k: &str| {
                xn.iter()
                    .find(|(n, _)| *n == k)
                    .map(|(_, v)| if v.is_empty() { "—".to_string() } else { v.clone() })
                    .unwrap_or_else(|| "—".to_string())
            };
            let r = rule(
                "行年·年立",
                &format!(
                    "本命{ming}、{}：行年在{}，年立在{}。",
                    if gender == "male" { "男" } else { "女" },
                    get("行年"),
                    get("年立")
                ),
            );
            rules.push(Value::Object(with(
                r,
                "source",
                s("男常以本命加太岁，功曹下为行年，天罡下为年立。\
                   女以太岁加本命，传送下为行年，徵明为年立。"),
            )));
        }
    } else {
        let mut missing: Vec<&str> = Vec::new();
        if ming.is_empty() {
            missing.push("年命支");
        }
        if gender.is_empty() {
            missing.push("性别");
        }
        let r = rule(
            &format!("行年·年立·待补{}", missing.join("与")),
            &format!(
                "此法男女起例相反（男以本命加太岁、功曹下为行年；\
                 女以太岁加本命、传送下为行年），须{}方能起；本盘未指定，故留白不断。",
                missing.join("与")
            ),
        );
        let r = with(
            r,
            "source",
            s("男常以本命加太岁，功曹下为行年，天罡下为年立。"),
        );
        // 保真复刻：旧核心此处是运算符优先级缺陷——
        //   '/'.join(['mingZhi'] if not ming else [] + (['gender'] if not gender else []))
        // 条件表达式优先级低于 `+`，实际等价于
        //   ['mingZhi'] if not ming else ([] + (['gender'] if not gender else []))
        // 即**缺年命支时只报 mingZhi，gender 被吞掉**（原始行为，不得修正）。
        // 见 wuzhao_leizhan.py:896-897。
        let pend: Vec<&str> = if ming.is_empty() {
            vec!["mingZhi"]
        } else if gender.is_empty() {
            vec!["gender"]
        } else {
            Vec::new()
        };
        let r = with(r, "pending", s(&pend.join("/")));
        rules.push(Value::Object(r));
    }
    let mut body = Map::new();
    body.insert("rules".into(), Value::Array(rules));
    body.insert(
        "texts".into(),
        tables::get("leizhan", "LIUQIN_TEXTS").clone(),
    );
    out.insert("卜六亲".into(), Value::Object(body));

    // ---- 卜宅田丘墓（:900）----
    let mut rules: Vec<Value> = Vec::new();
    {
        let xs = flat2("ZHAI_XIANGSHENG", zhao, zhi);
        if !xs.is_empty() {
            let r = rule("田宅相生", xs);
            let r = with(r, "source", s(tx("ZHAI_TEXTS", 3)));
            let r = with(r, "luck", s("ji"));
            rules.push(Value::Object(r));
        } else {
            let r = rule(
                "田宅相生",
                &format!("兆{zhao}支{zhi}，非五行相生之属；右五行相生吉，相克凶。"),
            );
            rules.push(Value::Object(with(r, "source", s(tx("ZHAI_TEXTS", 3)))));
        }
    }
    if let Some(m) = map("ZHAI_SANXIANG") {
        for (elem, text) in m {
            let n = count_elem(&elements, elem);
            if n >= 3 {
                let r = rule(
                    &format!("三{elem}"),
                    text.as_str().unwrap_or(""),
                );
                let r = with(r, "source", s(tx("ZHAI_TEXTS", 5)));
                let r = with(r, "luck", s("xiong"));
                let r = with(r, "count", Value::from(n as i64));
                rules.push(Value::Object(r));
            }
        }
    }
    let ke_zhi = d("KE", zhi);
    let ke_zhao = d("KE", zhao);
    if !zhi.is_empty() && ke_zhi == zhao {
        let r = rule("居宅法", "支克兆，人胜宅，可居。");
        let r = with(r, "source", s(tx("ZHAI_TEXTS", 6)));
        let r = with(r, "luck", s("ji"));
        rules.push(Value::Object(r));
    } else if !zhi.is_empty() && ke_zhao == zhi {
        let r = rule("居宅法", "兆克支，宅胜人，凶。");
        let r = with(r, "source", s(tx("ZHAI_TEXTS", 6)));
        let r = with(r, "luck", s("xiong"));
        rules.push(Value::Object(r));
    }
    if zhao_ws == "王" || zhao_ws == "相" || zhao_ws == "胎" {
        let r = rule(
            "宅之休王",
            &format!(
                "卜得{zhao_ws}卦，宅平安。若宅始造欲胎养，已造欲王相，故宅欲休废。"
            ),
        );
        let r = with(r, "source", s(tx("ZHAI_TEXTS", 6)));
        let r = with(r, "luck", s("ji"));
        rules.push(Value::Object(r));
    } else if zhao_ws == "囚" || zhao_ws == "死" {
        let r = rule("宅之休王", "囚、死，凶。");
        let r = with(r, "source", s(tx("ZHAI_TEXTS", 6)));
        let r = with(r, "luck", s("xiong"));
        rules.push(Value::Object(r));
    }
    let below: Vec<String> = elements[1..].to_vec();
    if below.iter().any(|e| e == "土") || below.iter().any(|e| e == "金") {
        let r = rule("兆下所有", "兆下有土、金，主安，大吉。");
        let r = with(r, "source", s(tx("ZHAI_TEXTS", 4)));
        let r = with(r, "luck", s("ji"));
        rules.push(Value::Object(r));
    }
    if below.iter().any(|e| e == "水") {
        let r = rule("兆下所有", "兆下有水，主不安。");
        let r = with(r, "source", s(tx("ZHAI_TEXTS", 4)));
        let r = with(r, "luck", s("xiong"));
        rules.push(Value::Object(r));
    }
    let mut body = Map::new();
    body.insert("rules".into(), Value::Array(rules));
    body.insert("texts".into(), tables::get("leizhan", "ZHAI_TEXTS").clone());
    out.insert("卜宅田丘墓".into(), Value::Object(body));

    // ---- 卜数射覆（:930）----
    let mut rules: Vec<Value> = Vec::new();
    if let Some(v) = map("SHESHU_SHU").and_then(|m| m.get(zhao).cloned()) {
        let arr = v.as_array().cloned().unwrap_or_default();
        let shu = arr.first().and_then(|x| x.as_i64()).unwrap_or(0);
        let cheng = arr.get(1).and_then(|x| x.as_i64()).unwrap_or(0);
        let r = rule(
            "五行生成数",
            &format!("{zhao}兆，数{shu}，成数{cheng}。家有{shu}人，不，有{cheng}人。"),
        );
        let r = with(r, "source", s(tx("SHESHU_TEXTS", 0)));
        let r = with(r, "extra", s(tx("SHESHU_TEXTS", 2)));
        rules.push(Value::Object(r));
    }
    if let Some(v) = map("SHESHU_CANGWU").and_then(|m| m.get(zhao).cloned()) {
        let r = rule("射覆藏物", v.as_str().unwrap_or(""));
        rules.push(Value::Object(with(r, "source", s(tx("SHESHU_TEXTS", 3)))));
    }
    if let Some(v) = map("SHESHU_XINGSE").and_then(|m| m.get(zhao).cloned()) {
        let r = rule("形状颜色", v.as_str().unwrap_or(""));
        rules.push(Value::Object(with(r, "source", s(tx("SHESHU_TEXTS", 8)))));
    }
    {
        let ws_key = zhao_ws.replace("休废", "休");
        let se2 = d2("SHESHU_SE_BIAN", zhao, &ws_key).to_string();
        if !se2.is_empty() {
            let r = rule(
                "五行色变",
                &format!("{zhao}兆当令为{zhao_ws}，色{se2}。"),
            );
            let r = with(r, "source", s(t("SHESHU_SE_BIAN_TEXT")));
            let r = with(r, "extra", s(t("SHESHU_SE_RULE")));
            rules.push(Value::Object(r));
        }
    }
    {
        let r = rule(
            "手中物虚实",
            &format!(
                "{}兆，{}。",
                if yang { "阳" } else { "阴" },
                if yang { "在左手" } else { "在右手" }
            ),
        );
        rules.push(Value::Object(with(r, "source", s(tx("SHESHU_TEXTS", 6)))));
    }
    {
        let r = rule(
            "杖倚卧",
            &format!("阳主立，阴主卧。本兆为{}。", if yang { "阳" } else { "阴" }),
        );
        rules.push(Value::Object(with(r, "source", s(tx("SHESHU_TEXTS", 7)))));
    }
    let gan_se = d("SHESHU_GAN_SE", &day_gan);
    if !gan_se.is_empty() {
        let r = rule(
            "推五行色（日干）",
            &format!("{day_gan}，{gan_se}。"),
        );
        rules.push(Value::Object(with(
            r,
            "source",
            s(t("SHESHU_GAN_SE_TEXT")),
        )));
    }
    let mut body = Map::new();
    body.insert("rules".into(), Value::Array(rules));
    body.insert(
        "texts".into(),
        tables::get("leizhan", "SHESHU_TEXTS").clone(),
    );
    out.insert("卜数射覆".into(), Value::Object(body));

    // ---- 卜怪异（:957）----
    let mut rules: Vec<Value> = Vec::new();
    let ts_idx = (0..6usize).find(|i| beast_of(*i) == "螣蛇");
    if let Some(ts_idx) = ts_idx {
        let xiang = if ts_idx == 0 {
            "本兆".to_string()
        } else {
            format!("{}乡", XIANG_ORDER[ts_idx - 1])
        };
        let xiang_elem = if ts_idx == 0 {
            zhao.to_string()
        } else {
            XIANG_ORDER[ts_idx - 1].to_string()
        };
        let gx = d("GUAI_TENGSHE_XIANG", &xiang_elem);
        if !gx.is_empty() {
            let r = rule("腾蛇入乡为怪", &format!("腾蛇入{xiang}：{gx}"));
            rules.push(Value::Object(with(r, "source", s(tx("GUAI_TEXTS", 0)))));
        }
        let role = liuqin_of(zhao, &xiang_elem);
        let who = match role.as_str() {
            "子孙" => "忧子见怪。",
            "父母" => "父母见怪。",
            "妻财" => "妻及贱人见怪。",
            _ => "",
        };
        if !who.is_empty() {
            let r = rule("何人见怪", &format!("腾蛇临{role}乡：{who}"));
            rules.push(Value::Object(with(r, "source", s(tx("GUAI_TEXTS", 1)))));
        }
    }
    if let Some(v) = map("GUAI_ZUOGUAI").and_then(|m| m.get(zhao).cloned()) {
        let r = rule("何作怪", &format!("得{zhao}，{}。", v.as_str().unwrap_or("")));
        rules.push(Value::Object(with(r, "source", s(tx("GUAI_TEXTS", 3)))));
    }
    if let Some(v) = map("GUAI_ZAGUAI").and_then(|m| m.get(zhao).cloned()) {
        let r = rule(
            "杂怪法",
            &format!(
                "{zhao}兆为{}。男欲得阳怪，女欲得阴怪；木火为阳，水土金为阴。",
                v.as_str().unwrap_or("")
            ),
        );
        rules.push(Value::Object(with(r, "source", s(tx("GUAI_TEXTS", 4)))));
    }
    let gzz = flat2("GUAI_ZHAOZHI", zhao, zhi);
    if !gzz.is_empty() {
        let r = rule("兆支何人作怪", &format!("{zhao}兆{zhi}支，{gzz}"));
        rules.push(Value::Object(with(r, "source", s(tx("GUAI_TEXTS", 3)))));
    }
    if let Some(v) = map("GUAI_ZHAO_SUI").and_then(|m| m.get(zhao).cloned()) {
        let r = rule("五兆怪祟", v.as_str().unwrap_or(""));
        rules.push(Value::Object(with(
            r,
            "source",
            s("《要诀略·卜怪异》逐兆怪祟"),
        )));
    }
    let mut body = Map::new();
    body.insert("rules".into(), Value::Array(rules));
    body.insert("texts".into(), tables::get("leizhan", "GUAI_TEXTS").clone());
    out.insert("卜怪异".into(), Value::Object(body));

    // ---- 杂卜（:990）----
    let mut rules: Vec<Value> = Vec::new();
    let tq = flat2("ZABU_TIANQI", zhao, zhi);
    if !tq.is_empty() {
        let r = rule("天气", &format!("{zhao}兆{zhi}支，{tq}。"));
        rules.push(Value::Object(with(r, "source", s(tx("ZABU_TEXTS", 0)))));
    }
    if let Some(v) = map("ZABU_WUWEI").and_then(|m| m.get(zhao).cloned()) {
        let r = rule(
            "五味",
            &format!("{zhao}，{}。", v.as_str().unwrap_or("")),
        );
        rules.push(Value::Object(with(r, "source", s(tx("ZABU_TEXTS", 2)))));
    }
    if let Some(m) = map("ZABU_SANXIANG") {
        for (elem, text) in m {
            let n = count_elem(&elements, elem);
            if n >= 3 {
                let r = rule("三象", text.as_str().unwrap_or(""));
                let r = with(r, "source", s(tx("ZABU_TEXTS", 3)));
                let r = with(r, "count", Value::from(n as i64));
                rules.push(Value::Object(r));
            }
        }
    }
    if let Some(m) = map("ZABU_YONGSHI") {
        for (use_name, v) in m {
            let arr = v.as_array().cloned().unwrap_or_default();
            let elem = arr.first().and_then(|x| x.as_str()).unwrap_or("");
            let text = arr.get(1).and_then(|x| x.as_str()).unwrap_or("");
            let n = count_elem(&elements, elem);
            if n >= 3 {
                let r = rule(
                    &format!("用事所宜（{use_name}）"),
                    &format!("{text}（本盘三{elem}具足）"),
                );
                let r = with(r, "source", s(tx("ZABU_TEXTS", 4)));
                let r = with(r, "luck", s("ji"));
                rules.push(Value::Object(r));
            }
        }
    }
    {
        let is_yang = zhao == "水" || zhao == "木";
        let r = rule(
            "落水伏仰",
            &format!("水木为阳，金火土为阴。本兆{zhao}，为{}。", if is_yang { "阳" } else { "阴" }),
        );
        let r = with(r, "source", s(tx("ZABU_TEXTS", 7)));
        let r = with(
            r,
            "suspect",
            s("此节阴阳之分与前文「木火为阳，水土金为阴」不同，原卷两说并存。"),
        );
        rules.push(Value::Object(r));
    }
    let mut body = Map::new();
    body.insert("rules".into(), Value::Array(rules));
    body.insert("texts".into(), tables::get("leizhan", "ZABU_TEXTS").clone());
    out.insert("杂卜".into(), Value::Object(body));

    Value::Object(out)
}
