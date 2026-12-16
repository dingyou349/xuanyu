//! 星阙非金函五家：月令旺衰与法奇门整段原版快照 Rust 组装。
//! 依赖已用独立 Windows 源 5,740 例对齐的 qimen_fa_p3_original/P1。
//! 严禁从原版 Golden/样本编号检索用户判读。
use serde_json::{json, Value};
fn text(x: &Value) -> &str {
    x.as_str().unwrap_or("")
}
fn present(x: &Value) -> bool {
    match x {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::String(s) => !s.is_empty(),
        Value::Number(n) => n.as_f64().unwrap_or(0.) != 0.,
        _ => true,
    }
}
fn output(x: &Value) -> String {
    match x {
        Value::Null => String::new(),
        Value::String(s) => s.clone(),
        _ => x.to_string(),
    }
}
fn s(x: &Value) -> String {
    output(x)
}
fn seq(x: &Value) -> Vec<Value> {
    x.as_array().cloned().unwrap_or_default()
}
fn list(x: &Value, sep: &str) -> String {
    seq(x).iter().map(s).collect::<Vec<_>>().join(sep)
}
fn gua_num(g: &str) -> &'static str {
    match g {
        "坎" => "1",
        "坤" => "2",
        "震" => "3",
        "巽" => "4",
        "中" => "5",
        "乾" => "6",
        "兑" => "7",
        "艮" => "8",
        "离" => "9",
        _ => "",
    }
}
fn palace(x: &Value) -> String {
    if !present(&x["palaceNum"]) {
        return "未现".into();
    }
    let g = text(&x["palaceName"]);
    format!("{g}{}宫", gua_num(g))
}
fn row(lines: &mut Vec<String>, cells: impl IntoIterator<Item = String>) {
    let c = cells
        .into_iter()
        .map(|x| if x.is_empty() { "—".to_string() } else { x })
        .collect::<Vec<_>>();
    lines.push(format!("| {} |", c.join(" | ")));
}
fn header(lines: &mut Vec<String>, cols: &[&str]) {
    row(lines, cols.iter().map(|x| x.to_string()));
    row(lines, cols.iter().map(|_| "---".to_string()));
}
fn elem_branch(z: char) -> &'static str {
    match z {
        '寅' | '卯' => "木",
        '巳' | '午' => "火",
        '申' | '酉' => "金",
        '亥' | '子' => "水",
        '辰' | '戌' | '丑' | '未' => "土",
        _ => "",
    }
}
fn elem_star(x: &str) -> &'static str {
    match x {
        "蓬" => "水",
        "任" | "芮" | "禽" | "内" => "土",
        "冲" | "辅" => "木",
        "英" => "火",
        "柱" | "心" => "金",
        _ => "",
    }
}
fn elem_door(x: &str) -> &'static str {
    match x {
        "休" => "水",
        "生" | "死" => "土",
        "伤" | "杜" => "木",
        "景" => "火",
        "惊" | "开" => "金",
        _ => "",
    }
}
#[allow(dead_code)]
fn elem_stem(x: &str) -> &'static str {
    match x {
        "甲" | "乙" => "木",
        "丙" | "丁" => "火",
        "戊" | "己" => "土",
        "庚" | "辛" => "金",
        "壬" | "癸" => "水",
        _ => "",
    }
}
fn elem_palace(n: u64) -> &'static str {
    match n {
        1 | 4 => "木",
        2 => "火",
        3 | 5 | 7 => "土",
        6 | 9 => "金",
        8 => "水",
        _ => "",
    }
}
fn wang(x: &str, m: &str) -> &'static str {
    match (m, x) {
        ("木", "木") | ("火", "火") | ("金", "金") | ("水", "水") | ("土", "土") => "旺",
        ("木", "火") | ("火", "土") | ("金", "水") | ("水", "木") | ("土", "金") => "相",
        ("木", "水") | ("火", "木") | ("金", "土") | ("水", "金") | ("土", "火") => "休",
        ("木", "金") | ("火", "水") | ("金", "火") | ("水", "土") | ("土", "木") => "囚",
        ("木", "土") | ("火", "金") | ("金", "木") | ("水", "火") | ("土", "水") => "死",
        _ => "",
    }
}
/// 原版 [旺相休囚死·月令能量]，只从原生 pan 的四柱和九宫动态推出。
pub fn month_strength_snapshot(p: &Value) -> Result<String, String> {
    if p["isJinhan"] == true {
        return Err("独立金函不使用普通旺相表".into());
    }
    let cells = p["cells"].as_array().ok_or("缺失真实九宫")?;
    if cells.len() != 9 {
        return Err("真实九宫宫数不等于九".into());
    }
    let mz = text(&p["ganzhi"]["month"])
        .chars()
        .nth(1)
        .ok_or("未提供真实月柱地支")?;
    let m = elem_branch(mz);
    if m.is_empty() {
        return Err("源月令地支无五行映射".into());
    }
    let mut l=vec![
  "[旺相休囚死·月令能量]".into(),
  format!("月令：{mz}（{m}令）。当令者旺、我生者相、生我者休、克我者囚、我克者死；旺相有力，休囚死无力。")];
    header(
        &mut l,
        &[
            "宫",
            "星",
            "星五行",
            "星旺衰",
            "门",
            "门五行",
            "门旺衰",
            "宫五行",
            "宫旺衰",
        ],
    );
    for c in cells {
        if c["isCenter"] == true {
            continue;
        }
        let x = elem_star(text(&c["tianXing"]));
        let y = elem_door(text(&c["door"]));
        let n = c["palaceNum"].as_u64().unwrap_or(0);
        let z = elem_palace(n);
        let g = text(&c["palaceName"]);
        row(
            &mut l,
            [
                format!("{g}{}宫", gua_num(g)),
                s(&c["tianXing"]),
                x.into(),
                wang(x, m).into(),
                s(&c["door"]),
                y.into(),
                wang(y, m).into(),
                z.into(),
                wang(z, m).into(),
            ],
        );
    }
    // JS adds two empty line separators between WangShuai and the Fa sections.
    Ok(l.join("\n") + "\n\n")
}
#[allow(dead_code)]
fn vecstr(x: &Value) -> Vec<String> {
    seq(x).iter().map(s).collect()
}
fn pos(x: &Value) -> String {
    palace(x)
}
fn rel(x: &Value) -> String {
    text(&x["rel"])
        .split('·')
        .nth(1)
        .unwrap_or("undefined")
        .to_owned()
}
/// Original Windows buildDunJiaSnapshotText Fa-Qimen block from [六害总览] through
/// [孤辰寡宿]. All calculations by independently source-tested Rust P1/P3; only
/// Markdown table / literal human-facing output assembly is new.
pub fn fa_snapshot(p: &Value) -> Result<String, String> {
    if p["isJinhan"] == true {
        return Err("古籍金函不采用法奇门叠加报告".into());
    }
    if p["cells"].as_array().map(|a| a.len()) != Some(9) {
        return Err("原盘九宫不完整".into());
    }
    let fa = crate::qimen_fa_p3_original::full(
        p,
        &json!({"faceToFace":true,"chartCategory":p["options"]["chartCategory"]}),
    );
    if !fa.is_object() {
        return Err("法奇门原生分析未计算".into());
    }
    let mut l = vec!["[六害总览]".to_owned()];
    let d = seq(&fa["dangers"]);
    if !d.is_empty() {
        l.push("危害递减：击刑＞入墓＞庚＞白虎＞门迫＞空亡；天干＞一切，先解击刑天干。".into());
        header(&mut l, &["危害", "宫位", "符号"]);
        for x in d {
            let g = text(&x["palaceName"]);
            row(
                &mut l,
                [
                    s(&x["type"]),
                    format!("{g}{}宫({})", gua_num(g), text(&x["direction"])),
                    s(&x["symbol"]),
                ],
            );
        }
    } else {
        l.push("本局四纲八宫未现六害。".into())
    }
    if present(&fa["panType"]["type"]) {
        l.push(format!(
            "盘型：{}局——{}",
            s(&fa["panType"]["type"]),
            s(&fa["panType"]["text"])
        ))
    }
    l.push(String::new());
    l.push("[化解方案]".into());
    let jie = seq(&fa["jieHua"]);
    if !jie.is_empty() {
        header(&mut l, &["宫位", "危害", "天盘干", "化解"]);
        for x in jie {
            let d = seq(&x["dangers"])
                .iter()
                .map(|a| s(&a["type"]))
                .collect::<Vec<_>>()
                .join("+");
            let mie = if seq(&x["mie"]).is_empty() {
                String::new()
            } else {
                format!(" 灭象：{}", list(&x["mie"], " "))
            };
            let bu = if seq(&x["placements"]).is_empty() {
                String::new()
            } else {
                format!(
                    " 布阵：{}",
                    seq(&x["placements"])
                        .iter()
                        .map(|a| format!("{}{}", s(&a["where"]), s(&a["text"])))
                        .collect::<Vec<_>>()
                        .join("；")
                )
            };
            let shi = format!(
                " 时机:本宫{}日/{} 对宫{}日/{}",
                s(&x["benZhi"]),
                s(&x["ben"]),
                s(&x["duiZhi"]),
                s(&x["dui"])
            );
            let notes = if seq(&x["notes"]).is_empty() {
                String::new()
            } else {
                format!("｜{}", list(&x["notes"], " "))
            };
            let g = text(&x["palaceName"]);
            row(
                &mut l,
                [
                    format!("{g}{}宫·{}", gua_num(g), s(&x["direction"])),
                    d,
                    s(&x["tianGan"]),
                    format!("{mie}{bu}{shi}{notes}").trim().to_owned(),
                ],
            );
        }
    } else {
        l.push("无需化解。".into())
    }
    l.push(String::new());
    l.push("[八门化气大阵]".into());
    header(&mut l, &["门", "落宫", "状态"]);
    for x in seq(&fa["protect"]) {
        let mark = if present(&x["gan"]) {
            format!("({})", s(&x["gan"]))
        } else {
            String::new()
        };
        let loc = if present(&x["palaceNum"]) {
            let g = text(&x["palaceName"]);
            format!("{g}{}宫·{}", gua_num(g), s(&x["direction"]))
        } else {
            "未现".into()
        };
        let hz = if seq(&x["hazards"]).is_empty() {
            "[平稳]".into()
        } else {
            format!("[{}]", list(&x["hazards"], "/"))
        };
        row(&mut l, [format!("{}{mark}", s(&x["label"])), loc, hz]);
    }
    l.push(String::new());
    l.push("[用神分论]".into());
    let y = &fa["yongShen"];
    if y.is_object() {
        l.push(s(&y["yongShenText"]));
        let ganhe = if y["ganHe"].is_null() {
            String::new()
        } else {
            format!(
                "　干合/配偶:{}({})",
                s(&y["ganHe"]["symbol"]),
                pos(&y["ganHe"])
            )
        };
        l.push(format!(
            "日干:{}({})　时干:{}({}){}",
            s(&y["dayGan"]["symbol"]),
            pos(&y["dayGan"]),
            s(&y["timeGan"]["symbol"]),
            pos(&y["timeGan"]),
            ganhe
        ));
        l.push(format!(
            "符使:值符{}/值使{}",
            pos(&y["zhiFu"]),
            pos(&y["zhiShi"])
        ));
        l.push(format!(
            "六亲:{}",
            seq(&y["liuQin"])
                .iter()
                .map(|x| format!("{}{}{}", rel(x), s(&x["symbol"]), pos(x)))
                .collect::<Vec<_>>()
                .join(" ")
        ));
    }
    l.push(String::new());
    l.push("[财富七要]".into());
    let w = &fa["wealth"];
    if w.is_object() {
        header(&mut l, &["用神", "落宫", "危害"]);
        for x in seq(&w["items"]) {
            let hz = if seq(&x["hazards"]).is_empty() {
                String::new()
            } else {
                format!("[{}]", list(&x["hazards"], "/"))
            };
            row(&mut l, [s(&x["name"]), pos(&x), hz]);
        }
        l.push(format!(
            "月令:{}({}) {}",
            s(&w["month"]["zhi"]),
            s(&w["month"]["wuxing"]),
            s(&w["month"]["relation"])
        ));
        if !seq(&w["ganCai"]).is_empty() {
            l.push(format!(
                "干财:{}",
                seq(&w["ganCai"])
                    .iter()
                    .map(|x| format!("{}{}{}", s(&x["src"]), s(&x["symbol"]), pos(x)))
                    .collect::<Vec<_>>()
                    .join(" ")
            ))
        }
        if present(&w["industryHint"]) {
            l.push(s(&w["industryHint"]))
        }
    }
    l.push(String::new());
    l.push("[事业七要]".into());
    let c = &fa["career"];
    if c.is_object() {
        header(&mut l, &["用神", "落宫", "危害"]);
        for x in seq(&c["items"]) {
            let hz = if seq(&x["hazards"]).is_empty() {
                String::new()
            } else {
                format!("[{}]", list(&x["hazards"], "/"))
            };
            row(&mut l, [s(&x["name"]), pos(&x), hz]);
        }
        l.push(format!(
            "符使:{}",
            seq(&c["fuShi"])
                .iter()
                .map(|x| format!("{}{}", s(&x["rel"]), pos(x)))
                .collect::<Vec<_>>()
                .join(" ")
        ));
        l.push(format!(
            "诸干:{}",
            seq(&c["zhuGan"])
                .iter()
                .map(|x| format!("{}{}{}", rel(x), s(&x["symbol"]), pos(x)))
                .collect::<Vec<_>>()
                .join(" ")
        ));
        if present(&c["industryHint"]) {
            l.push(s(&c["industryHint"]))
        }
    }
    l.push(String::new());
    l.push("[恋爱姻缘]".into());
    let r = &fa["romance"];
    if r.is_object() {
        for x in seq(&r["zhengYuan"]) {
            l.push(format!("{}:{}{}", s(&x["name"]), s(&x["symbol"]), pos(&x)))
        }
        l.push(format!(
            "三奇桃花:{}",
            seq(&r["taoHua"]["sanQi"])
                .iter()
                .map(|x| format!("{}{}", s(&x["gan"]), pos(x)))
                .collect::<Vec<_>>()
                .join(" ")
        ));
        let mu = &r["taoHua"]["muYu"];
        let mu_loc = if present(&mu["palaceNum"]) {
            let g = text(&mu["palaceName"]);
            format!("{g}{}宫", gua_num(g))
        } else {
            "—".into()
        };
        l.push(format!("沐浴位:{}({})", s(&mu["zhi"]), mu_loc));
        if !seq(&r["trouble"]).is_empty() {
            l.push(format!("情感不顺:{}", list(&r["trouble"], " ")))
        }
        if present(&r["zhanTaoHua"]) {
            l.push(s(&r["zhanTaoHua"]))
        }
    }
    l.push(String::new());
    l.push("[孤辰寡宿]".into());
    let gu = seq(&fa["guGua"]);
    l.push(if gu.is_empty() {
        "无".into()
    } else {
        gu.iter()
            .map(|x| format!("{}({}):{}", s(&x["name"]), s(&x["zhi"]), s(&x["jie"])))
            .collect::<Vec<_>>()
            .join("；")
    });
    Ok(l.join("\n"))
}

/// Source Bagong hexagram lookup: complete 8×8, exact fixed classic name data
/// transcribed from unmodified DunJiaBaGongRules.js LIUSHISI_GUA_NAME.
fn bgua(n: u64) -> &'static str {
    match n {
        1 => "巽",
        2 => "离",
        3 => "坤",
        4 => "震",
        5 => "中",
        6 => "兑",
        7 => "艮",
        8 => "坎",
        9 => "乾",
        _ => "",
    }
}
pub(crate) fn hex_name(key: &str) -> &'static str {
    match key {
        "乾乾" => "乾为天",
        "乾兑" => "天泽履",
        "乾离" => "天火同人",
        "乾震" => "天雷无妄",
        "乾巽" => "天风姤",
        "乾坎" => "天水讼",
        "乾艮" => "天山遯",
        "乾坤" => "天地否",
        "兑乾" => "泽天夬",
        "兑兑" => "兑为泽",
        "兑离" => "泽火革",
        "兑震" => "泽雷随",
        "兑巽" => "泽风大过",
        "兑坎" => "泽水困",
        "兑艮" => "泽山咸",
        "兑坤" => "泽地萃",
        "离乾" => "火天大有",
        "离兑" => "火泽睽",
        "离离" => "离为火",
        "离震" => "火雷噬嗑",
        "离巽" => "火风鼎",
        "离坎" => "火水未济",
        "离艮" => "火山旅",
        "离坤" => "火地晋",
        "震乾" => "雷天大壮",
        "震兑" => "雷泽归妹",
        "震离" => "雷火丰",
        "震震" => "震为雷",
        "震巽" => "雷风恒",
        "震坎" => "雷水解",
        "震艮" => "雷山小过",
        "震坤" => "雷地豫",
        "巽乾" => "风天小畜",
        "巽兑" => "风泽中孚",
        "巽离" => "风火家人",
        "巽震" => "风雷益",
        "巽巽" => "巽为风",
        "巽坎" => "风水涣",
        "巽艮" => "风山渐",
        "巽坤" => "风地观",
        "坎乾" => "水天需",
        "坎兑" => "水泽节",
        "坎离" => "水火既济",
        "坎震" => "水雷屯",
        "坎巽" => "水风井",
        "坎坎" => "坎为水",
        "坎艮" => "水山蹇",
        "坎坤" => "水地比",
        "艮乾" => "山天大畜",
        "艮兑" => "山泽损",
        "艮离" => "山火贲",
        "艮震" => "山雷颐",
        "艮巽" => "山风蛊",
        "艮坎" => "山水蒙",
        "艮艮" => "艮为山",
        "艮坤" => "山地剥",
        "坤乾" => "地天泰",
        "坤兑" => "地泽临",
        "坤离" => "地火明夷",
        "坤震" => "地雷复",
        "坤巽" => "地风升",
        "坤坎" => "地水师",
        "坤艮" => "地山谦",
        "坤坤" => "坤为地",
        _ => "",
    }
}
/// Source [奇门演卦]：值符为内卦、值使为外卦，与 Windows 64 卦表相同。
pub fn fushi_hexagram_snapshot(p: &Value) -> Result<String, String> {
    if p["isJinhan"] == true {
        return Err("金函不使用值符值使演卦段".into());
    }
    if p["cells"].as_array().map(|a| a.len()) != Some(9) {
        return Err("缺完整宫盘".into());
    }
    let f = bgua(p["zhiFuPalace"].as_u64().unwrap_or(0));
    let s = bgua(p["zhiShiPalace"].as_u64().unwrap_or(0));
    let name = hex_name(&format!("{s}{f}"));
    let desc = if name.is_empty() {
        "无".to_string()
    } else {
        format!("{name}卦（外卦{s}，内卦{f}）")
    };
    Ok(format!(
        "[奇门演卦]\n值符值使演卦：{desc}\n门方演卦：见[八宫详解]各宫“奇门演卦（门方）”。\n\n"
    ))
}
#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Read;
    fn fixture() -> Value {
        let mut gzip = flate2::read::GzDecoder::new(
            &include_bytes!("../test-data/qimen-all-families-original-module-oracle.json.gz")[..],
        );
        let mut bytes = String::new();
        gzip.read_to_string(&mut bytes).unwrap();
        serde_json::from_str(&bytes).unwrap()
    }
    #[test]
    fn original_five_family_wang_shuai_entire_snapshot_exact_1650() {
        let all = fixture();
        let mut count = 0;
        for (i, x) in all["cases"].as_array().unwrap().iter().enumerate() {
            if x["inputs"]["options"]["paiPanType"].as_u64().unwrap_or(6) >= 5 {
                continue;
            }
            let source = text(&x["snapshot"]);
            let a = source.find("[旺相休囚死·月令能量]").unwrap();
            let b = source.find("[六害总览]").unwrap();
            assert_eq!(
                month_strength_snapshot(&x["expected"]).unwrap(),
                &source[a..b],
                "source month strength #{i}"
            );
            count += 1;
        }
        assert_eq!(count, 1650);
    }
    #[test]
    fn original_five_family_full_fa_text_exact_1650() {
        let all = fixture();
        let mut count = 0;
        for (i, x) in all["cases"].as_array().unwrap().iter().enumerate() {
            if x["inputs"]["options"]["paiPanType"].as_u64().unwrap_or(6) >= 5 {
                continue;
            }
            let source = text(&x["snapshot"]);
            assert_eq!(
                fa_snapshot(&x["expected"]).unwrap(),
                &source[source.find("[六害总览]").unwrap()..],
                "source full Fa snapshot #{i}"
            );
            count += 1;
        }
        assert_eq!(count, 1650);
    }
    #[test]
    fn original_five_family_fushi_hexagram_exact_1650() {
        let all = fixture();
        let mut count = 0;
        for (i, x) in all["cases"].as_array().unwrap().iter().enumerate() {
            if x["inputs"]["options"]["paiPanType"].as_u64().unwrap_or(6) >= 5 {
                continue;
            }
            let source = text(&x["snapshot"]);
            let a = source.find("[奇门演卦]").unwrap();
            let b = source.find("\n[八宫详解]\n").unwrap() + 1;
            assert_eq!(
                fushi_hexagram_snapshot(&x["expected"]).unwrap(),
                &source[a..b],
                "source fushi yi gua #{i}"
            );
            count += 1;
        }
        assert_eq!(count, 1650);
    }
    #[test]
    fn invalid_pan_is_fail_closed() {
        assert!(month_strength_snapshot(&json!({})).is_err());
        assert!(fa_snapshot(&json!({})).is_err());
    }
}
