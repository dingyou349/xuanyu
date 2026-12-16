//! 旧 `ZiWeiChart`（`astrostudycn/model/ZiWeiChart.java`，585 行）的排盘核心。
//!
//! 本文件先落地「排盘链」（Lead 第 2 步）：
//! `nongli(真太阳时)` → `yearGan/yearZi/timeZi/yearPolar` → 宫位干支 → 命宫/身宫
//! → 五行局/局名 → 长生十二神（`phase`）→ 宫名 → 大限 `direction[2]` → 紫微位置 `ziweiIndex`
//! → `zidou/doujun` → 命主/身主。逐行对照：
//! - `ZiWeiChart.java:70-109`（构造函数：nongli→yearGan/Zi/timeZi/yearPolar、zidou/doujun、life/bodyMaster）；
//! - `ZiWeiChart.java:217-227`（`setupHouseGanZi`：`HouseGanStart[年干]` 起干，宫 0/1 特殊）；
//! - `ZiWeiChart.java:229-279`（`setupLifeBodyHouse`：命宫/身宫、五行局、长生十二神、宫名、大限 direction）；
//! - `ZiWeiChart.java:281-295`（`setupZiWeiPos`：紫微定位公式）；
//! - `ZiWeiHelper.java:63-111`（`HouseGanStart`/`FiveElementNum`/`WuxingJuText`）与
//!   `:243-286`（`ziweismallstars`/`ziweizu`/`ziweidou` 表装载）。
//!
//! 表数据：`data/ziwei{zu,dou,smallstars}.json`（jar 提取，provenance 见 `data/PROVENANCE-ziwei.md`）。

use crate::shared_bazi::{nayin_of, get};
use serde_json::Value;
use std::sync::OnceLock;

use xuanyu_core::shared_primitives::{BRANCHES, STEMS};

const ZIWEI_ZU: &str = include_str!("../data/ziweizu.json");
const ZIWEI_DOU: &str = include_str!("../data/ziweidou.json");
const ZIWEI_SMALL: &str = include_str!("../data/ziweismallstars.json");

fn zu_table() -> &'static Value {
    static T: OnceLock<Value> = OnceLock::new();
    T.get_or_init(|| serde_json::from_str(ZIWEI_ZU).expect("ziweizu.json"))
}

fn dou_table() -> &'static Value {
    static T: OnceLock<Value> = OnceLock::new();
    T.get_or_init(|| serde_json::from_str(ZIWEI_DOU).expect("ziweidou.json"))
}

fn small_table() -> &'static Value {
    static T: OnceLock<Value> = OnceLock::new();
    T.get_or_init(|| serde_json::from_str(ZIWEI_SMALL).expect("ziweismallstars.json"))
}

fn strings(value: &Value, key: &str) -> Vec<String> {
    value
        .get(key)
        .and_then(Value::as_array)
        .map(|a| a.iter().filter_map(Value::as_str).map(str::to_string).collect())
        .unwrap_or_default()
}

pub fn branch_index(branch: &str) -> Option<usize> {
    BRANCHES.iter().position(|b| *b == branch)
}

fn stem_index(stem: &str) -> Option<usize> {
    STEMS.iter().position(|s| *s == stem)
}

/// 旧 `StemBranch.getStemPolar`：阳干（甲丙戊庚壬）= Negative/Positive 由 Java `Polarity` 名决定；
/// 金标 `yearPolar` 取值为 `"Positive"`/`"Negative"`，这里按「阳干=Positive」输出。
fn stem_polar(stem: &str) -> &'static str {
    match stem {
        "甲" | "丙" | "戊" | "庚" | "壬" => "Positive",
        _ => "Negative",
    }
}

/// 旧 `isClockwise()`：男+阳干 或 女+阴干 → 顺行。
pub fn is_clockwise(gender_male: bool, year_polar_positive: bool) -> bool {
    (gender_male && year_polar_positive) || (!gender_male && !year_polar_positive)
}

/// 旧 `HouseGanStart`（`ZiWeiHelper.java:102-111`）：年干 → 宫 0 的起干（五虎遁）。
fn house_gan_start(year_gan: &str) -> &'static str {
    match year_gan {
        "甲" | "己" => "丙",
        "乙" | "庚" => "戊",
        "丙" | "辛" => "庚",
        "丁" | "壬" => "壬",
        _ => "甲",
    }
}

/// 五行局：`FiveElementNum`（`ZiWeiHelper.java:90-94`）。
fn five_element_num(element: &str) -> i64 {
    match element {
        "水" => 2,
        "木" => 3,
        "金" => 4,
        "土" => 5,
        _ => 6,
    }
}

fn wuxing_ju_text(ju: i64) -> &'static str {
    match ju {
        2 => "水二局",
        3 => "木三局",
        4 => "金四局",
        5 => "土五局",
        _ => "火六局",
    }
}

/// 旧 `WuXingPhaseHelper.getPhaseZi(PhaseType.ShuiTu, 纳音五行, "长生")`：
/// 取 `wuxingphase.json` 的 `suitutong.wxphase["{element}_长生"]`。
fn suitutong_changsheng(element: &str) -> Option<String> {
    static T: OnceLock<Value> = OnceLock::new();
    let table = T.get_or_init(|| {
        serde_json::from_str(include_str!(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../rust/xuanyu-bazi/resources/bazi/wuxingphase.json"
        )))
        .expect("wuxingphase.json")
    });
    table
        .pointer(&format!("/suitutong/wxphase/{element}_长生"))
        .and_then(Value::as_str)
        .map(str::to_string)
}

/// 命宫/身宫/五行局/长生/宫名/大限 的排盘结果（`setupLifeBodyHouse`）。
pub struct LifeBody {
    pub life_house_index: usize,
    pub body_house_index: usize,
    pub wuxing_ju: i64,
    pub wuxing_ju_text: String,
    pub ziwei_index: i64,
    pub house_ganzi: Vec<String>,
    pub house_name: Vec<String>,
    pub house_phase: Vec<String>,
    pub house_direction: Vec<[i64; 2]>,
}

/// 按旧 `ZiWeiChart` 口径排盘。
pub fn compute_life_body(
    nongli: &Value,
    year_gan: &str,
    year_zi: &str,
    gender_male: bool,
) -> Result<LifeBody, String> {
    let year_polar = stem_polar(year_gan);
    let clockwise = is_clockwise(gender_male, year_polar == "Positive");

    let month_int = nongli.get("monthInt").and_then(Value::as_i64).unwrap_or(0);
    let day_int = nongli.get("dayInt").and_then(Value::as_i64).unwrap_or(0);
    let leap = nongli.get("leap").and_then(Value::as_bool).unwrap_or(false);
    let time_zi = nongli
        .get("time")
        .and_then(Value::as_str)
        .and_then(|t| t.chars().nth(1))
        .map(|c| c.to_string())
        .unwrap_or_default();

    // `setupHouseGanZi`：宫 0=子位起干；宫 1=丑位（+1）；宫 i>=2 起干 +i-2。
    let start_gan = house_gan_start(year_gan);
    let start_idx = stem_index(start_gan).ok_or("ziwei: 无效年干")?;
    let mut house_ganzi = Vec::with_capacity(12);
    for i in 0..12usize {
        let gan_idx = if i == 0 {
            start_idx
        } else if i == 1 {
            (start_idx + 1) % 10
        } else {
            (start_idx + i - 2) % 10
        };
        house_ganzi.push(format!("{}{}", STEMS[gan_idx], BRANCHES[i]));
    }

    // `setupLifeBodyHouse`
    let mut month = month_int;
    if leap && day_int >= 16 {
        month += 1;
    }
    let loc = 2 + month - 1; // BranchIndex[寅]=2
    let tm_idx = branch_index(&time_zi).ok_or("ziwei: 无效时支")? as i64;
    let life_house_index = ((loc - tm_idx + 24) % 12) as usize;
    let body_house_index = ((loc + tm_idx) % 12) as usize;

    let life_ganzi = &house_ganzi[life_house_index];
    let naying_element = nayin_of(life_ganzi)
        .map(|(_, element)| element.to_string())
        .ok_or_else(|| format!("ziwei: 命宫干支纳音缺失 {life_ganzi}"))?;
    let wuxing_ju = five_element_num(&naying_element);
    let wuxing_ju_text = wuxing_ju_text(wuxing_ju).to_string();

    let changsheng = strings(small_table(), "changsheng");
    let houses_names = strings(small_table(), "houses");
    let cs_zi = suitutong_changsheng(&naying_element)
        .ok_or_else(|| format!("ziwei: 水土同宫长生缺失 {naying_element}"))?;
    let cs_idx = branch_index(&cs_zi).ok_or("ziwei: 无效长生支")? as i64;

    let mut house_name = Vec::with_capacity(12);
    let mut house_phase = Vec::with_capacity(12);
    let mut house_direction = Vec::with_capacity(12);
    for i in 0..12usize {
        let phase_idx = if clockwise {
            (i as i64 - cs_idx + 24) % 12
        } else {
            (cs_idx - i as i64 + 24) % 12
        };
        house_phase.push(
            changsheng
                .get(phase_idx as usize)
                .cloned()
                .unwrap_or_default(),
        );

        let delta = i as i64 - life_house_index as i64;
        let mut idx = delta.abs();
        if delta > 0 {
            idx = 12 - delta;
        }
        house_name.push(
            houses_names
                .get(idx as usize % 12)
                .cloned()
                .unwrap_or_default(),
        );
        if clockwise {
            if idx == 0 {
                house_direction.push([wuxing_ju, wuxing_ju + 9]);
            } else {
                house_direction.push([10 * (12 - idx) + wuxing_ju, 10 * (12 - idx) + wuxing_ju + 9]);
            }
        } else {
            house_direction.push([10 * idx + wuxing_ju, 10 * idx + wuxing_ju + 9]);
        }
    }

    // `setupZiWeiPos`
    let day = if day_int > 0 { day_int } else { 1 };
    let rest = day % wuxing_ju;
    let div = day / wuxing_ju;
    let ziwei_index = if rest == 0 {
        (1 + div) % 12
    } else {
        let div = div + 1;
        let rest = wuxing_ju * div - day;
        if rest % 2 == 0 {
            (1 + div + rest) % 12
        } else {
            (1 + div - rest + 24) % 12
        }
    };

    let _ = year_zi;
    Ok(LifeBody {
        life_house_index,
        body_house_index,
        wuxing_ju,
        wuxing_ju_text,
        ziwei_index,
        house_ganzi,
        house_name,
        house_phase,
        house_direction,
    })
}

const MONTH_NAMES: [&str; 12] = [
    "正月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "冬月", "腊月",
];

/// v3.16.0 ZiWeiChart.starMonthName: 闰月初一至十五归本月，十六起归下月；
/// 归月后的月份同时用于定命身、五行局、按月布的星（月系星）与斗君。
pub fn resolved_month_name(nongli: &Value) -> &'static str {
    let mut month = nongli.get("monthInt").and_then(Value::as_i64).unwrap_or(1);
    let day = nongli.get("dayInt").and_then(Value::as_i64).unwrap_or(1);
    let leap = nongli.get("leap").and_then(Value::as_bool).unwrap_or(false);
    if leap && day >= 16 {
        month += 1;
    }
    MONTH_NAMES[((month - 1).rem_euclid(12)) as usize]
}

/// 命主/身主（v3.16.0: 命主按命宫地支取《紫微斗数全书》卷二「安命主」，身主按生年支取）。
pub fn life_body_master(life_zi: &str, year_zi: &str) -> (String, String) {
    let zu = zu_table();
    let life = zu
        .pointer(&format!("/life/{life_zi}"))
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string();
    let body = zu
        .pointer(&format!("/body/{year_zi}"))
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string();
    (life, body)
}

/// 子斗 `zidou = getDouJun(starMonthName(), timeZi)`，`doujun = Branches[(zidouIdx + yearZiIdx) % 12]`。
pub fn zidou_doujun(nongli: &Value, year_zi: &str) -> (String, String) {
    let month = resolved_month_name(nongli);
    let time_zi = nongli
        .get("time")
        .and_then(Value::as_str)
        .and_then(|t| t.chars().nth(1))
        .map(|c| c.to_string())
        .unwrap_or_default();
    let zidou = dou_table()
        .get(month)
        .and_then(|m| m.get(&time_zi))
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string();
    let doujun = match (branch_index(&zidou), branch_index(year_zi)) {
        (Some(a), Some(b)) => BRANCHES[(a + b) % 12].to_string(),
        _ => String::new(),
    };
    (zidou, doujun)
}

/// 便捷入口：一次性给出金标 `chart` 的全部排盘标量 + 宫位基础字段。
pub fn chart_core(args: &Value, nongli: &Value, gender_male: bool) -> Result<Value, String> {
    let year = nongli
        .get("year")
        .and_then(Value::as_str)
        .ok_or("ziwei: nongli.year 缺失")?;
    let mut chars = year.chars();
    let year_gan = chars.next().map(|c| c.to_string()).unwrap_or_default();
    let year_zi = chars.next().map(|c| c.to_string()).unwrap_or_default();
    let time_zi = nongli
        .get("time")
        .and_then(Value::as_str)
        .and_then(|t| t.chars().nth(1))
        .map(|c| c.to_string())
        .unwrap_or_default();
    let year_polar = stem_polar(&year_gan);

    let core = compute_life_body(nongli, &year_gan, &year_zi, gender_male)?;
    let life_zi = core.house_ganzi[core.life_house_index]
        .chars()
        .nth(1)
        .map(|c| c.to_string())
        .unwrap_or_default();
    let (life_master, body_master) = life_body_master(&life_zi, &year_zi);
    let (zidou, doujun) = zidou_doujun(nongli, &year_zi);

    let _ = get(args, "gender");
    Ok(serde_json::json!({
        "lifeHouseIndex": core.life_house_index,
        "bodyHouseIndex": core.body_house_index,
        "wuxingJu": core.wuxing_ju,
        "wuxingJuText": core.wuxing_ju_text,
        "ziweiIndex": core.ziwei_index,
        "yearGan": year_gan,
        "yearZi": year_zi,
        "yearPolar": year_polar,
        "timeZi": time_zi,
        "lifeMaster": life_master,
        "bodyMaster": body_master,
        "zidou": zidou,
        "doujun": doujun,
        "houseGanzi": Value::Array(core.house_ganzi.into_iter().map(Value::String).collect()),
        "houseName": Value::Array(core.house_name.into_iter().map(Value::String).collect()),
        "housePhase": Value::Array(core.house_phase.into_iter().map(Value::String).collect()),
        "houseDirection": Value::Array(
            core.house_direction
                .into_iter()
                .map(|d| serde_json::json!([d[0], d[1]]))
                .collect(),
        ),
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn house_gan_start_matches_five_tiger_rule() {
        assert_eq!(house_gan_start("甲"), "丙");
        assert_eq!(house_gan_start("己"), "丙");
        assert_eq!(house_gan_start("乙"), "戊");
        assert_eq!(house_gan_start("庚"), "戊");
        assert_eq!(house_gan_start("丙"), "庚");
        assert_eq!(house_gan_start("辛"), "庚");
        assert_eq!(house_gan_start("丁"), "壬");
        assert_eq!(house_gan_start("壬"), "壬");
        assert_eq!(house_gan_start("戊"), "甲");
        assert_eq!(house_gan_start("癸"), "甲");
    }

    #[test]
    fn five_element_num_and_text() {
        assert_eq!(five_element_num("水"), 2);
        assert_eq!(five_element_num("木"), 3);
        assert_eq!(five_element_num("金"), 4);
        assert_eq!(five_element_num("土"), 5);
        assert_eq!(five_element_num("火"), 6);
        assert_eq!(wuxing_ju_text(5), "土五局");
    }

    #[test]
    fn is_clockwise_covers_all_four_gender_polar_combinations() {
        assert!(is_clockwise(true, true)); // 男+阳
        assert!(!is_clockwise(true, false)); // 男+阴
        assert!(!is_clockwise(false, true)); // 女+阳
        assert!(is_clockwise(false, false)); // 女+阴
    }
}
