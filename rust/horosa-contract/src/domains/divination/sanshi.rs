//! 三式合一（太乙神数、大六壬、奇门遁甲）同屏九宫复合推演引擎
//!
//! 将中国古代三式绝学融汇于同一时空基准，输出标准九宫全息阵列：
//! 1. 奇门遁甲：八门、九星、八神、天地盘三奇六仪、局数与旬空马星
//! 2. 太乙神数：太乙积年、十六神宿、主客大小算、文昌计神十精
//! 3. 大六壬：月将加时天地盘、十二天将分布、四课、三传九宗门
//! 4. 择日通关神煞：日德、日禄、天马、驿马、幕贵、破碎

use super::liuren::LiuRenEngine;
use crate::{calculate_engine_error, ContractError, Validated};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

const STEMS: [&str; 10] = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
const MONTH_HORSES: [&str; 6] = ["寅", "辰", "午", "申", "戌", "子"];
const DAY_VIRTUES: [&str; 10] = ["寅", "申", "巳", "亥", "巳", "寅", "申", "巳", "亥", "巳"];
const NIGHT_NOBLES: [&str; 10] = ["丑", "子", "亥", "酉", "未", "申", "未", "午", "巳", "卯"];
const DAY_NOBLES: [&str; 10] = ["未", "申", "酉", "亥", "丑", "子", "丑", "寅", "卯", "巳"];
const MONTH_GENERALS: [&str; 12] = [
    "戌", "酉", "申", "未", "午", "巳", "辰", "卯", "寅", "丑", "子", "亥",
];
const PALACES: [(&str, &str, &str); 9] = [
    ("坎", "正北", "子"),
    ("坤", "西南", "未"),
    ("震", "正东", "卯"),
    ("巽", "东南", "辰"),
    ("中", "中宫", ""),
    ("乾", "西北", "戌"),
    ("兑", "正西", "酉"),
    ("艮", "东北", "丑"),
    ("离", "正南", "午"),
];

/// 三式单宫复合信息
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SanshiPalace {
    pub gong: usize,
    pub name: String,
    pub dir: String,
    // 奇门层
    pub qimen_door: String,
    pub qimen_star: String,
    pub qimen_god: String,
    pub qimen_heaven_stem: String,
    pub qimen_earth_stem: String,
    pub is_kong: bool,
    pub is_horse: bool,
    // 大六壬层（落该宫地支之月将、天盘支与天将）
    pub liuren_branch: String,
    pub liuren_up_branch: String,
    pub liuren_tian_jiang: String,
    // 太乙层
    pub taiyi_stars: Vec<String>,
}

/// 四柱干支汇总
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FourPillars {
    pub year: String,
    pub month: String,
    pub day: String,
    pub time: String,
}

/// 择日复合神煞
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SanshiShenSha {
    pub yi_ma: String,
    pub ri_de: String,
    pub ri_lu: String,
    pub tian_ma: String,
    pub mu_gui: String,
    pub po_sui: String,
}

/// 三式合一完整盘
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SanshiUnitedPan {
    pub pillars: FourPillars,
    pub shen_sha: SanshiShenSha,
    pub qimen_summary: Value,
    pub taiyi_summary: Value,
    pub liuren_summary: Value,
    pub palaces: Vec<SanshiPalace>,
}

/// 计算日干日禄
pub fn calc_ri_lu(day_gan: &str) -> &'static str {
    match day_gan {
        "甲" => "寅",
        "乙" => "卯",
        "丙" | "戊" => "巳",
        "丁" | "己" => "午",
        "庚" => "申",
        "辛" => "酉",
        "壬" => "亥",
        "癸" => "子",
        _ => "—",
    }
}

/// 计算日支驿马（申子辰马在寅，寅午戌马在申，巳酉丑马在亥，亥卯未马在巳）
pub fn calc_yi_ma(day_zhi: &str) -> &'static str {
    match day_zhi {
        "申" | "子" | "辰" => "寅",
        "寅" | "午" | "戌" => "申",
        "巳" | "酉" | "丑" => "亥",
        "亥" | "卯" | "未" => "巳",
        _ => "—",
    }
}

/// 计算日德
pub fn calc_ri_de(day_gan: &str, day_zhi: &str) -> &'static str {
    let gz = format!("{day_gan}{day_zhi}");
    match gz.as_str() {
        "甲寅" | "丙辰" | "戊辰" | "庚申" | "壬戌" => "日德专位",
        _ => "—",
    }
}

/// 地支落九宫映射（子1、丑8、寅8、卯3、辰4、巳4、午9、未2、申2、酉7、戌6、亥6）
pub fn zhi_to_gong(zhi: &str) -> usize {
    match zhi {
        "坎" | "子" => 1,
        "坤" | "未" | "申" => 2,
        "震" | "卯" => 3,
        "巽" | "辰" | "巳" => 4,
        "乾" | "戌" | "亥" => 6,
        "兑" | "酉" => 7,
        "艮" | "丑" | "寅" => 8,
        "离" | "午" => 9,
        _ => 5,
    }
}

/// 三式合一综合排盘计算
pub fn calculate_sanshi_united(
    v: &Validated,
    today: (i64, i64, i64),
    day_gan: &str,
    day_zhi: &str,
    yue_jiang: &str,
    shi_zhi: &str,
    is_diurnal: Option<bool>,
) -> Result<SanshiUnitedPan, ContractError> {
    if v.module.kind != "qimen" {
        return Err(ContractError::InvalidInput);
    }
    let qimen_val = crate::kinds::b_vendor_python::qimen::legacy(v)?;
    let mut taiyi_params = v.params.clone();
    if let Some(params) = taiyi_params.as_object_mut() {
        params.remove("options");
    }
    let taiyi_req = json!({"kind":"taiyi", "params":taiyi_params, "name":"三式太乙"});
    let taiyi_v = crate::validate(&taiyi_req)?;
    let taiyi_val = crate::kinds::b_vendor_python::taiyi::legacy(&taiyi_v, today)?;
    let mut calendar_input = crate::engine_params(v);
    if let Some(input) = calendar_input.as_object_mut() {
        input.insert("timeAlg".into(), json!(1));
        for key in ["after23NewDay", "lateZiHourUseNextDay"] {
            input.insert(
                key.into(),
                v.options.get(key).cloned().unwrap_or(json!(true)),
            );
        }
    }
    let calendar = horosa_bazi::bazi_lunar::compute_ui_calendar(&calendar_input)
        .map_err(calculate_engine_error)?;
    let pillars = &calendar["pillars"];
    let year = pillar(pillars, "year")?;
    let month = pillar(pillars, "month")?;
    let civil_day = pillar(pillars, "day")?;
    let civil_hour = pillar(pillars, "hour")?;
    let (civil_stem, civil_branch) = split_pillar(&civil_day)?;
    let (_, civil_hour_branch) = split_pillar(&civil_hour)?;
    let (_, month_branch) = split_pillar(&month)?;
    let use_calendar_hour = day_gan.is_empty() && shi_zhi.is_empty();
    let day_gan = if day_gan.is_empty() {
        civil_stem
    } else {
        day_gan
    };
    let day_zhi = if day_zhi.is_empty() {
        civil_branch
    } else {
        day_zhi
    };
    let shi_zhi = if shi_zhi.is_empty() {
        civil_hour_branch
    } else {
        shi_zhi
    };
    let stem = STEMS
        .iter()
        .position(|s| *s == day_gan)
        .ok_or(ContractError::InvalidInput)?;
    let day_branch = branch_position(day_zhi)?;
    let hour_branch = branch_position(shi_zhi)?;
    if stem % 2 != day_branch % 2 {
        return Err(ContractError::InvalidInput);
    }
    if !yue_jiang.is_empty() {
        branch_position(yue_jiang)?;
    }
    let (yue_jiang, is_diurnal) = match (yue_jiang, is_diurnal) {
        (branch, Some(day)) if !branch.is_empty() => (branch, day),
        (branch, day) => {
            let chart = kinperchart::PerChart::new(&crate::map_arguments(v))
                .map_err(calculate_engine_error)?;
            let chart = chart.chart();
            let branch = if branch.is_empty() {
                let sun_lon = chart["chart"]["objects"]
                    .as_array()
                    .and_then(|objects| objects.iter().find(|item| item["id"] == "Sun"))
                    .and_then(|sun| sun["lon"].as_f64())
                    .ok_or(ContractError::InvalidInput)?;
                MONTH_GENERALS[(sun_lon.rem_euclid(360.0) / 30.0) as usize]
            } else {
                branch
            };
            let day = day
                .or_else(|| chart["isDiurnal"].as_bool())
                .ok_or(ContractError::InvalidInput)?;
            (branch, day)
        }
    };

    let lr_engine = LiuRenEngine::new(day_gan, day_zhi, yue_jiang, shi_zhi, is_diurnal);
    let lr_pan = lr_engine.compute();
    let yima = calc_yi_ma(day_zhi);
    // The six markers in the reference's combined chart follow DunJiaCalc's
    // day-stem, month-branch, day-branch and day/night tables.
    let shen_sha = SanshiShenSha {
        yi_ma: yima.into(),
        ri_de: DAY_VIRTUES[stem].into(),
        ri_lu: calc_ri_lu(day_gan).into(),
        tian_ma: MONTH_HORSES[branch_position(month_branch)? % 6].into(),
        mu_gui: if is_diurnal {
            NIGHT_NOBLES[stem]
        } else {
            DAY_NOBLES[stem]
        }
        .into(),
        po_sui: ["巳", "丑", "酉"][day_branch % 3].into(),
    };

    let selected = &qimen_val["selected"];
    let taiyi_rows = taiyi_val["palace16"]
        .as_array()
        .ok_or(ContractError::InvalidInput)?;
    let void_palaces: Vec<_> = selected["旬空"]["日空"]
        .as_str()
        .unwrap_or_default()
        .chars()
        .map(|branch| zhi_to_gong(&branch.to_string()))
        .collect();
    let mut palaces = Vec::with_capacity(9);
    for (index, (name, dir, branch)) in PALACES.into_iter().enumerate() {
        let gong = index + 1;
        let liuren_index = lr_pan.down_zi.iter().position(|value| value == branch);
        let source_palace = match name {
            "离" => "離",
            "兑" => "兌",
            _ => name,
        };
        let qimen = |layer: &str| {
            selected[layer][source_palace]
                .as_str()
                .unwrap_or_default()
                .to_owned()
        };
        palaces.push(SanshiPalace {
            gong,
            name: name.into(),
            dir: dir.into(),
            qimen_door: qimen("門"),
            qimen_star: qimen("星"),
            qimen_god: qimen("神"),
            qimen_heaven_stem: qimen("天盤"),
            qimen_earth_stem: qimen("地盤"),
            is_kong: void_palaces.contains(&gong),
            is_horse: zhi_to_gong(yima) == gong,
            liuren_branch: branch.into(),
            liuren_up_branch: liuren_index
                .and_then(|i| lr_pan.up_zi.get(i))
                .cloned()
                .unwrap_or_default(),
            liuren_tian_jiang: liuren_index
                .and_then(|i| lr_pan.house_tian_jiang.get(i))
                .cloned()
                .unwrap_or_default(),
            taiyi_stars: taiyi_rows
                .iter()
                .filter(|row| {
                    row["palace"]
                        .as_str()
                        .is_some_and(|palace| zhi_to_gong(palace) == gong)
                })
                .flat_map(|row| row["items"].as_array().into_iter().flatten())
                .filter_map(|item| item.as_str().map(str::to_owned))
                .collect(),
        });
    }

    Ok(SanshiUnitedPan {
        pillars: FourPillars {
            year,
            month,
            day: format!("{day_gan}{day_zhi}"),
            time: if use_calendar_hour {
                civil_hour
            } else {
                format!("{}{shi_zhi}", STEMS[(stem % 5 * 2 + hour_branch) % 10])
            },
        },
        shen_sha,
        qimen_summary: qimen_val,
        taiyi_summary: taiyi_val,
        liuren_summary: json!(lr_pan),
        palaces,
    })
}

fn pillar(pillars: &Value, key: &str) -> Result<String, ContractError> {
    pillars[key]
        .as_str()
        .map(str::to_owned)
        .ok_or(ContractError::InvalidInput)
}

fn split_pillar(pillar: &str) -> Result<(&str, &str), ContractError> {
    let (index, _) = pillar
        .char_indices()
        .nth(1)
        .ok_or(ContractError::InvalidInput)?;
    Ok(pillar.split_at(index))
}

fn branch_position(branch: &str) -> Result<usize, ContractError> {
    super::liuren::BRANCHES
        .iter()
        .position(|value| *value == branch)
        .ok_or(ContractError::InvalidInput)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_sanshi_basic_helpers() {
        assert_eq!(calc_ri_lu("甲"), "寅");
        assert_eq!(calc_ri_lu("庚"), "申");
        assert_eq!(calc_yi_ma("子"), "寅");
        assert_eq!(calc_yi_ma("午"), "申");
        assert_eq!(zhi_to_gong("子"), 1);
        assert_eq!(zhi_to_gong("午"), 9);
        assert_eq!(calc_ri_de("甲", "寅"), "日德专位");
    }

    #[test]
    fn composite_projects_the_reference_cast_instead_of_fixed_pillars_and_empty_palaces() {
        let input = serde_json::json!({"kind":"qimen", "name":"三式对拍",
            "params":{"date":"1990-05-18", "time":"10:00:00", "zone":"+08:00",
                "latitude":30.0, "longitude":120.0, "gender":"male", "hsys":0, "zodiacal":0}});
        let validated = crate::validate(&input).unwrap();
        let result = calculate_sanshi_united(
            &validated,
            (2026, 11, 22),
            "癸",
            "未",
            "酉",
            "巳",
            Some(true),
        )
        .unwrap();
        assert_eq!(
            [
                result.pillars.year.as_str(),
                result.pillars.month.as_str(),
                result.pillars.day.as_str(),
                result.pillars.time.as_str()
            ],
            ["庚午", "辛巳", "癸未", "丁巳"]
        );
        assert_eq!(
            [
                result.shen_sha.ri_de.as_str(),
                result.shen_sha.tian_ma.as_str(),
                result.shen_sha.mu_gui.as_str(),
                result.shen_sha.po_sui.as_str()
            ],
            ["巳", "子", "卯", "丑"]
        );
        let kan = &result.palaces[0];
        assert_eq!(
            kan.qimen_door,
            result.qimen_summary["selected"]["門"]["坎"]
                .as_str()
                .unwrap()
        );
        assert!(result.palaces[1].is_kong);
        assert!(kan.taiyi_stars.iter().any(|star| star == "始击"));
        assert_eq!(result.palaces[4].qimen_earth_stem, "戊");
    }
}
