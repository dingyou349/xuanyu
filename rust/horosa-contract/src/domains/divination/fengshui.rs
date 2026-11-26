//! 理气风水与阳宅环境学引擎
//!
//! 包含理气派三大核心技法（八宅明镜、大玄空单盘、三合水法十三局）、
//! 玄空飞星排盘（九运飞星、三元龙阴阳顺逆、四大局判定）以及
//! 八卦阳宅名位论（本命卦名位重叠六十四卦、洛书应期推演、四类象落宫吉凶）。

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

// =========================================================================
// 1. 理气派三大原生技法统一封装（对接 horosa-western 逐字金标内核）
// =========================================================================

/// 调用八宅、大玄空、三合水法原生算法
pub fn compute_three_native(p: &Value) -> Result<Value, String> {
    horosa_western::fengshui_three_native::compute(p)
}

/// 八宅排盘（大游年、宅命相配、门主灶三要、九星配六事、三元衰旺）
pub fn calculate_bazhai(params: &Value) -> Result<Value, String> {
    let req = json!({
        "tech": "bazhai",
        "method": "bazhai",
        "args": [params]
    });
    compute_three_native(&req)
}

/// 大玄空排盘（正神零神、上下两元顺逆飞布、五黄运星、合局反局）
pub fn calculate_daxuankong(params: &Value) -> Result<Value, String> {
    let req = json!({
        "tech": "daxuankong",
        "method": "daxuankong",
        "args": [params]
    });
    compute_three_native(&req)
}

/// 三合十三水法（十二长生水法、禄存流尽佩金鱼、杀人大黄泉）
pub fn calculate_shuifa13(ju: &str) -> Result<Value, String> {
    let req = json!({
        "tech": "shuifa",
        "method": "shuifa13ForJu",
        "args": [ju]
    });
    compute_three_native(&req)
}

// =========================================================================
// 2. 玄空飞星排盘引擎（九运顺逆飞泊与四大局）
// =========================================================================

/// 后天八卦九宫洛书数对应方位名称
pub const PALACES_9: [(usize, &str, &str); 9] = [
    (1, "坎", "正北"),
    (2, "坤", "西南"),
    (3, "震", "正东"),
    (4, "巽", "东南"),
    (5, "中", "中宫"),
    (6, "乾", "西北"),
    (7, "兑", "正西"),
    (8, "艮", "东北"),
    (9, "离", "正南"),
];

/// 洛书九宫飞布路径（中五 -> 乾六 -> 兑七 -> 艮八 -> 离九 -> 坎一 -> 坤二 -> 震三 -> 巽四）
pub const FLYING_ORDER: [usize; 9] = [5, 6, 7, 8, 9, 1, 2, 3, 4];

/// 二十四山元龙属性与阴阳
/// (山名, 所属宫位, 元龙类别: 1地元, 2天元, 3人元, 阴阳: true阳, false阴)
pub struct Shan24Meta {
    pub name: &'static str,
    pub gong: usize,
    pub yuan_type: u8,
    pub is_yang: bool,
}

pub const SHAN_24: [Shan24Meta; 24] = [
    // 坎一宫
    Shan24Meta { name: "壬", gong: 1, yuan_type: 1, is_yang: true },
    Shan24Meta { name: "子", gong: 1, yuan_type: 2, is_yang: false },
    Shan24Meta { name: "癸", gong: 1, yuan_type: 3, is_yang: false },
    // 艮八宫
    Shan24Meta { name: "丑", gong: 8, yuan_type: 1, is_yang: false },
    Shan24Meta { name: "艮", gong: 8, yuan_type: 2, is_yang: true },
    Shan24Meta { name: "寅", gong: 8, yuan_type: 3, is_yang: true },
    // 震三宫
    Shan24Meta { name: "甲", gong: 3, yuan_type: 1, is_yang: true },
    Shan24Meta { name: "卯", gong: 3, yuan_type: 2, is_yang: false },
    Shan24Meta { name: "乙", gong: 3, yuan_type: 3, is_yang: false },
    // 巽四宫
    Shan24Meta { name: "辰", gong: 4, yuan_type: 1, is_yang: false },
    Shan24Meta { name: "巽", gong: 4, yuan_type: 2, is_yang: true },
    Shan24Meta { name: "巳", gong: 4, yuan_type: 3, is_yang: true },
    // 离九宫
    Shan24Meta { name: "丙", gong: 9, yuan_type: 1, is_yang: true },
    Shan24Meta { name: "午", gong: 9, yuan_type: 2, is_yang: false },
    Shan24Meta { name: "丁", gong: 9, yuan_type: 3, is_yang: false },
    // 坤二宫
    Shan24Meta { name: "未", gong: 2, yuan_type: 1, is_yang: false },
    Shan24Meta { name: "坤", gong: 2, yuan_type: 2, is_yang: true },
    Shan24Meta { name: "申", gong: 2, yuan_type: 3, is_yang: true },
    // 兑七宫
    Shan24Meta { name: "庚", gong: 7, yuan_type: 1, is_yang: true },
    Shan24Meta { name: "酉", gong: 7, yuan_type: 2, is_yang: false },
    Shan24Meta { name: "辛", gong: 7, yuan_type: 3, is_yang: false },
    // 乾六宫
    Shan24Meta { name: "戌", gong: 6, yuan_type: 1, is_yang: false },
    Shan24Meta { name: "乾", gong: 6, yuan_type: 2, is_yang: true },
    Shan24Meta { name: "亥", gong: 6, yuan_type: 3, is_yang: true },
];

pub fn find_shan(name: &str) -> Option<&'static Shan24Meta> {
    SHAN_24.iter().find(|s| s.name == name)
}

/// 玄空九星单宫信息
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct XuanKongPalace {
    pub gong: usize,
    pub name: String,
    pub dir: String,
    pub yun_star: usize,
    pub shan_star: usize,
    pub xiang_star: usize,
    pub is_zuo: bool,
    pub is_xiang: bool,
}

/// 玄空排盘全盘结果
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct XuanKongPan {
    pub yun: usize,
    pub zuo_shan: String,
    pub xiang_shan: String,
    pub zuo_gong: usize,
    pub xiang_gong: usize,
    pub shan_forward: bool,
    pub xiang_forward: bool,
    pub pattern: String,
    pub pattern_desc: String,
    pub palaces: Vec<XuanKongPalace>,
}

/// 计算飞星入九宫（center_star 从中五起飞，forward 为顺飞/逆飞）
pub fn fly_stars(center_star: usize, forward: bool) -> [usize; 10] {
    let mut grid = [0usize; 10];
    for (step, &gong) in FLYING_ORDER.iter().enumerate() {
        let star = if forward {
            (center_star + step - 1) % 9 + 1
        } else {
            (center_star + 9 - (step % 9) - 1) % 9 + 1
        };
        grid[gong] = star;
    }
    grid
}

/// 对宫查询
pub fn opposite_gong(gong: usize) -> usize {
    match gong {
        1 => 9,
        9 => 1,
        2 => 8,
        8 => 2,
        3 => 7,
        7 => 3,
        4 => 6,
        6 => 4,
        _ => 5,
    }
}

/// 根据所落运星与坐向元龙判定飞星阴阳
fn determine_star_yin_yang(star: usize, yuan_type: u8) -> bool {
    // 五黄无特定元龙，随运入中时依本山元龙；寄坤二宫或艮八宫
    let base_gong = if star == 5 { 2 } else { star };
    // 寻找对应宫位同元龙的山
    if let Some(target) = SHAN_24.iter().find(|s| s.gong == base_gong && s.yuan_type == yuan_type) {
        target.is_yang
    } else {
        true
    }
}

/// 计算玄空飞星盘
pub fn calculate_xuankong_feixing(yun: usize, zuo_shan: &str, xiang_shan: &str) -> Result<XuanKongPan, String> {
    if !(1..=9).contains(&yun) {
        return Err("运数必须在 1-9 之间".into());
    }
    let zuo_meta = find_shan(zuo_shan).ok_or_else(|| format!("未知的坐山: {zuo_shan}"))?;
    let xiang_meta = find_shan(xiang_shan).ok_or_else(|| format!("未知的向山: {xiang_shan}"))?;

    // 1. 运盘顺飞
    let yun_grid = fly_stars(yun, true);

    // 2. 山盘飞星
    // 取坐宫的运星入中
    let shan_center = yun_grid[zuo_meta.gong];
    let shan_yang = determine_star_yin_yang(shan_center, zuo_meta.yuan_type);
    let shan_grid = fly_stars(shan_center, shan_yang);

    // 3. 向盘飞星
    // 取向宫的运星入中
    let xiang_center = yun_grid[xiang_meta.gong];
    let xiang_yang = determine_star_yin_yang(xiang_center, xiang_meta.yuan_type);
    let xiang_grid = fly_stars(xiang_center, xiang_yang);

    // 4. 判断四大格局
    // 坐宫的山星是否为当运星
    let zuo_shan_is_wang = shan_grid[zuo_meta.gong] == yun;
    // 向宫的向星是否为当运星
    let xiang_xiang_is_wang = xiang_grid[xiang_meta.gong] == yun;
    // 坐宫的向星是否为当运星
    let zuo_xiang_is_wang = xiang_grid[zuo_meta.gong] == yun;
    // 向宫的山星是否为当运星
    let xiang_shan_is_wang = shan_grid[xiang_meta.gong] == yun;

    let (pattern, pattern_desc) = if zuo_shan_is_wang && xiang_xiang_is_wang {
        ("旺山旺向", "丁财两旺之大吉局，坐后喜有实山高楼，向首喜有秀水明堂。")
    } else if xiang_shan_is_wang && zuo_xiang_is_wang {
        ("上山下水", "损丁破财之下下局，山星下水主损丁，水星上山主破财。")
    } else if xiang_shan_is_wang && xiang_xiang_is_wang {
        ("双星到向", "旺财不旺丁之局，向首喜见水外有山（先水后山），利求财。")
    } else if zuo_shan_is_wang && zuo_xiang_is_wang {
        ("双星到坐", "旺丁不旺财之局，坐后喜见水外有山，利人丁安泰、读书出仕。")
    } else {
        ("常局", "平局，须结合挨星生克及外在形峦定吉凶。")
    };

    let mut palaces = Vec::with_capacity(9);
    for &(gong, name, dir) in &PALACES_9 {
        palaces.push(XuanKongPalace {
            gong,
            name: name.to_string(),
            dir: dir.to_string(),
            yun_star: yun_grid[gong],
            shan_star: shan_grid[gong],
            xiang_star: xiang_grid[gong],
            is_zuo: gong == zuo_meta.gong,
            is_xiang: gong == xiang_meta.gong,
        });
    }

    Ok(XuanKongPan {
        yun,
        zuo_shan: zuo_shan.to_string(),
        xiang_shan: xiang_shan.to_string(),
        zuo_gong: zuo_meta.gong,
        xiang_gong: xiang_meta.gong,
        shan_forward: shan_yang,
        xiang_forward: xiang_yang,
        pattern: pattern.to_string(),
        pattern_desc: pattern_desc.to_string(),
        palaces,
    })
}

// =========================================================================
// 3. 八卦阳宅名位论（形神合一与洛书应期加减）
// =========================================================================

pub const LUOSHU_NUMS: [(&str, i64); 8] = [
    ("坎", 1), ("坤", 2), ("震", 3), ("巽", 4),
    ("乾", 6), ("兑", 7), ("艮", 8), ("离", 9),
];

pub fn luoshu_of(gua: &str) -> Option<i64> {
    LUOSHU_NUMS.iter().find(|&&(g, _)| g == gua).map(|&(_, n)| n)
}

pub fn gua_gender(gua: &str) -> &'static str {
    match gua {
        "乾" | "震" | "坎" | "艮" => "M",
        "坤" | "巽" | "离" | "兑" => "F",
        _ => "M",
    }
}

pub fn gua_role(gua: &str) -> &'static str {
    match gua {
        "乾" => "父",
        "坤" => "母",
        "震" => "长男",
        "坎" => "中男",
        "艮" => "少男",
        "巽" => "长女",
        "离" => "中女",
        "兑" => "少女",
        _ => "本人",
    }
}

/// 阳宅名位合卦断语
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NamePositionVerdict {
    pub benming_gua: String,
    pub room_gua: String,
    pub same: bool,
    pub shift_dir: String,
    pub shift_years: i64,
    pub shift_note: String,
    pub verdict: String,
}

/// 计算阳宅名位关系与婚姻应期推移
pub fn evaluate_name_position(benming_gua: &str, room_gua: &str) -> NamePositionVerdict {
    if benming_gua == room_gua {
        return NamePositionVerdict {
            benming_gua: benming_gua.to_string(),
            room_gua: room_gua.to_string(),
            same: true,
            shift_dir: "平".to_string(),
            shift_years: 0,
            shift_note: "名位同卦，形神合一，主家和万事兴".to_string(),
            verdict: "居本位得位，性情安定，运势亨通".to_string(),
        };
    }

    let lb = luoshu_of(benming_gua).unwrap_or(5);
    let lr = luoshu_of(room_gua).unwrap_or(5);
    let sb = gua_gender(benming_gua);
    let sr = gua_gender(room_gua);
    let diff = (lr - lb).abs();

    let (shift_dir, shift_note) = if sb != sr {
        if sb == "F" && sr == "M" {
            ("提前", format!("女命居阳位（{benming_gua}居{room_gua}），性情刚健，应期提前约 {diff} 年"))
        } else {
            ("延后", format!("男命居阴位（{benming_gua}居{room_gua}），性情柔顺，应期延后约 {diff} 年"))
        }
    } else if room_gua == "乾" || room_gua == "坤" {
        ("延后", format!("居父母尊位（{room_gua}），心态早熟顾全大局，应期延后约 {diff} 年"))
    } else {
        ("微调", format!("同性卦位位移，应期约波移 {diff} 年"))
    };

    let verdict = format!(
        "以【{}】名居【{}】位，名为形、位为神；{}",
        gua_role(benming_gua),
        gua_role(room_gua),
        shift_note
    );

    NamePositionVerdict {
        benming_gua: benming_gua.to_string(),
        room_gua: room_gua.to_string(),
        same: false,
        shift_dir: shift_dir.to_string(),
        shift_years: diff,
        shift_note,
        verdict,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_xuankong_feixing_period_8_wang_shan_wang_xiang() {
        // 八运 丑山未向（经典旺山旺向）
        let pan = calculate_xuankong_feixing(8, "丑", "未").unwrap();
        assert_eq!(pan.yun, 8);
        assert_eq!(pan.pattern, "旺山旺向");
        assert_eq!(pan.palaces.len(), 9);

        // 验证坐山所属八宫（艮八宫）与向首所属二宫（坤二宫）
        assert_eq!(pan.zuo_gong, 8);
        assert_eq!(pan.xiang_gong, 2);

        // 验证旺星：八运在坐宫(8)山星必为 8，向宫(2)向星必为 8
        let zuo_p = pan.palaces.iter().find(|p| p.gong == 8).unwrap();
        let xiang_p = pan.palaces.iter().find(|p| p.gong == 2).unwrap();
        assert_eq!(zuo_p.shan_star, 8);
        assert_eq!(xiang_p.xiang_star, 8);
    }

    #[test]
    fn test_name_position_verdict() {
        // 女命次女（离9）居父位（乾6）
        let v = evaluate_name_position("离", "乾");
        assert!(!v.same);
        assert_eq!(v.shift_dir, "提前");
        assert_eq!(v.shift_years, 3);

        // 名位相同（震3居震3）
        let same_v = evaluate_name_position("震", "震");
        assert!(same_v.same);
        assert_eq!(same_v.shift_years, 0);
    }

    #[test]
    fn test_bazhai_and_daxuankong_delegation() {
        // 验证委托至 horosa-western fengshui_three_native
        let bz = calculate_bazhai(&json!({"zuoGua": "坎"})).unwrap();
        assert_eq!(bz["available"], true);
        assert_eq!(bz["zhaiGroup"], "东四宅");

        let dx = calculate_daxuankong(&json!({"zuoShan": "子", "yun": 9})).unwrap();
        assert_eq!(dx["available"], true);
        assert_eq!(dx["isDaxuankong"], true);
    }
}
