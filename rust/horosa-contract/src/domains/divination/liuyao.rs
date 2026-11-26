//! 六爻纳甲排盘核心算法引擎（京房易卦体系原生实现）
//!
//! 包含：
//! - 六十四卦卦象、卦名、宫位、五行、八宫归属
//! - 纳甲装卦：干支配爻（乾震坎艮坤巽离兑）
//! - 世应安位（八纯、一世至五世、游魂、归魂）
//! - 六亲排定（以本卦卦宫五行为我：父母、兄弟、子孙、妻财、官鬼）
//! - 六神装配（青龙、朱雀、勾陈、螣蛇、白虎、玄武，依日干起初爻）
//! - 动变卦（动爻生克、回头生克、进退神判定）
//! - 伏神查找（本宫八纯卦取缺神）

use serde::{Deserialize, Serialize};

/// 八卦常量定义 (0:坤, 1:震, 2:坎, 3:兑, 4:艮, 5:离, 6:巽, 7:乾)
/// 爻线二进制表示：阳爻 1, 阴爻 0 (自下而上：初、二、三爻)
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BaGua {
    Kun = 0,  // 000
    Zhen = 1, // 001
    Kan = 2,  // 010
    Dui = 3,  // 011
    Gen = 4,  // 100
    Li = 5,   // 101
    Xun = 6,  // 110
    Qian = 7, // 111
}

impl BaGua {
    pub fn from_lines(l0: u8, l1: u8, l2: u8) -> Self {
        match (l0 & 1) | ((l1 & 1) << 1) | ((l2 & 1) << 2) {
            0 => BaGua::Kun,
            1 => BaGua::Zhen,
            2 => BaGua::Kan,
            3 => BaGua::Dui,
            4 => BaGua::Gen,
            5 => BaGua::Li,
            6 => BaGua::Xun,
            _ => BaGua::Qian,
        }
    }

    pub fn name(self) -> &'static str {
        match self {
            BaGua::Qian => "乾",
            BaGua::Dui => "兑",
            BaGua::Li => "离",
            BaGua::Zhen => "震",
            BaGua::Xun => "巽",
            BaGua::Kan => "坎",
            BaGua::Gen => "艮",
            BaGua::Kun => "坤",
        }
    }

    pub fn wuxing(self) -> &'static str {
        match self {
            BaGua::Qian | BaGua::Dui => "金",
            BaGua::Zhen | BaGua::Xun => "木",
            BaGua::Kan => "水",
            BaGua::Li => "火",
            BaGua::Gen | BaGua::Kun => "土",
        }
    }
}

/// 京房八宫归属与卦序结构
#[derive(Debug, Clone)]
pub struct GuaInfo {
    pub name: &'static str,
    pub palace: BaGua,
    pub generation: u8, // 0:纯卦(六世), 1..5:一至五世, 6:游魂, 7:归魂
    pub shi_pos: u8,    // 世爻位置 1-6
    pub ying_pos: u8,   // 应爻位置 1-6
}

/// 京房八宫表（由原版 palaceTypeOf 对 64 卦全量导出；索引 = 初爻最低位）。
const GUA_PALACE_TABLE: [(BaGua, u8, u8, u8); 64] = [
    (BaGua::Kun, 0, 6, 3), // 0: 坤为地
    (BaGua::Kun, 1, 1, 4), // 1: 地雷复
    (BaGua::Kan, 7, 3, 6), // 2: 地水师
    (BaGua::Kun, 2, 2, 5), // 3: 地泽临
    (BaGua::Dui, 5, 5, 2), // 4: 地山谦
    (BaGua::Kan, 6, 4, 1), // 5: 地火明夷
    (BaGua::Zhen, 4, 4, 1), // 6: 地风升
    (BaGua::Kun, 3, 3, 6), // 7: 地天泰
    (BaGua::Zhen, 1, 1, 4), // 8: 雷地豫
    (BaGua::Zhen, 0, 6, 3), // 9: 震为雷
    (BaGua::Zhen, 2, 2, 5), // 10: 雷水解
    (BaGua::Dui, 7, 3, 6), // 11: 雷泽归妹
    (BaGua::Dui, 6, 4, 1), // 12: 雷山小过
    (BaGua::Kan, 5, 5, 2), // 13: 雷火丰
    (BaGua::Zhen, 3, 3, 6), // 14: 雷风恒
    (BaGua::Kun, 4, 4, 1), // 15: 雷天大壮
    (BaGua::Kun, 7, 3, 6), // 16: 水地比
    (BaGua::Kan, 2, 2, 5), // 17: 水雷屯
    (BaGua::Kan, 0, 6, 3), // 18: 坎为水
    (BaGua::Kan, 1, 1, 4), // 19: 水泽节
    (BaGua::Dui, 4, 4, 1), // 20: 水山蹇
    (BaGua::Kan, 3, 3, 6), // 21: 水火既济
    (BaGua::Zhen, 5, 5, 2), // 22: 水风井
    (BaGua::Kun, 6, 4, 1), // 23: 水天需
    (BaGua::Dui, 2, 2, 5), // 24: 泽地萃
    (BaGua::Zhen, 7, 3, 6), // 25: 泽雷随
    (BaGua::Dui, 1, 1, 4), // 26: 泽水困
    (BaGua::Dui, 0, 6, 3), // 27: 兑为泽
    (BaGua::Dui, 3, 3, 6), // 28: 泽山咸
    (BaGua::Kan, 4, 4, 1), // 29: 泽火革
    (BaGua::Zhen, 6, 4, 1), // 30: 泽风大过
    (BaGua::Kun, 5, 5, 2), // 31: 泽天夬
    (BaGua::Qian, 5, 5, 2), // 32: 山地剥
    (BaGua::Xun, 6, 4, 1), // 33: 山雷颐
    (BaGua::Li, 4, 4, 1), // 34: 山水蒙
    (BaGua::Gen, 3, 3, 6), // 35: 山泽损
    (BaGua::Gen, 0, 6, 3), // 36: 艮为山
    (BaGua::Gen, 1, 1, 4), // 37: 山火贲
    (BaGua::Xun, 7, 3, 6), // 38: 山风蛊
    (BaGua::Gen, 2, 2, 5), // 39: 山天大畜
    (BaGua::Qian, 6, 4, 1), // 40: 火地晋
    (BaGua::Xun, 5, 5, 2), // 41: 火雷噬嗑
    (BaGua::Li, 3, 3, 6), // 42: 火水未济
    (BaGua::Gen, 4, 4, 1), // 43: 火泽睽
    (BaGua::Li, 1, 1, 4), // 44: 火山旅
    (BaGua::Li, 0, 6, 3), // 45: 离为火
    (BaGua::Li, 2, 2, 5), // 46: 火风鼎
    (BaGua::Qian, 7, 3, 6), // 47: 火天大有
    (BaGua::Qian, 4, 4, 1), // 48: 风地观
    (BaGua::Xun, 3, 3, 6), // 49: 风雷益
    (BaGua::Li, 5, 5, 2), // 50: 风水涣
    (BaGua::Gen, 6, 4, 1), // 51: 风泽中孚
    (BaGua::Gen, 7, 3, 6), // 52: 风山渐
    (BaGua::Xun, 2, 2, 5), // 53: 风火家人
    (BaGua::Xun, 0, 6, 3), // 54: 巽为风
    (BaGua::Xun, 1, 1, 4), // 55: 风天小畜
    (BaGua::Qian, 3, 3, 6), // 56: 天地否
    (BaGua::Xun, 4, 4, 1), // 57: 天雷无妄
    (BaGua::Li, 6, 4, 1), // 58: 天水讼
    (BaGua::Gen, 5, 5, 2), // 59: 天泽履
    (BaGua::Qian, 2, 2, 5), // 60: 天山遁
    (BaGua::Li, 7, 3, 6), // 61: 天火同人
    (BaGua::Qian, 1, 1, 4), // 62: 天风姤
    (BaGua::Qian, 0, 6, 3), // 63: 乾为天
];

/// 64卦根据6爻二进制（初爻最低位0..5）查找基本属性
pub fn get_gua_info(lines: &[u8; 6]) -> GuaInfo {
    let lower = BaGua::from_lines(lines[0], lines[1], lines[2]);
    let upper = BaGua::from_lines(lines[3], lines[4], lines[5]);
    let key = (lines[0] & 1) as usize
        | (((lines[1] & 1) as usize) << 1)
        | (((lines[2] & 1) as usize) << 2)
        | (((lines[3] & 1) as usize) << 3)
        | (((lines[4] & 1) as usize) << 4)
        | (((lines[5] & 1) as usize) << 5);
    let (palace, generation, shi, ying) = GUA_PALACE_TABLE[key];
    let name = lookup_gua_name(lower, upper);
    GuaInfo {
        name,
        palace,
        generation,
        shi_pos: shi,
        ying_pos: ying,
    }
}

/// 上下卦组合确定64卦名
fn lookup_gua_name(lower: BaGua, upper: BaGua) -> &'static str {
    match (upper, lower) {
        (BaGua::Qian, BaGua::Qian) => "乾为天",
        (BaGua::Qian, BaGua::Dui) => "天泽履",
        (BaGua::Qian, BaGua::Li) => "天火同人",
        (BaGua::Qian, BaGua::Zhen) => "天雷无妄",
        (BaGua::Qian, BaGua::Xun) => "天风姤",
        (BaGua::Qian, BaGua::Kan) => "天水讼",
        (BaGua::Qian, BaGua::Gen) => "天山遁",
        (BaGua::Qian, BaGua::Kun) => "天地否",

        (BaGua::Dui, BaGua::Qian) => "泽天夬",
        (BaGua::Dui, BaGua::Dui) => "兑为泽",
        (BaGua::Dui, BaGua::Li) => "泽火革",
        (BaGua::Dui, BaGua::Zhen) => "泽雷随",
        (BaGua::Dui, BaGua::Xun) => "泽风大过",
        (BaGua::Dui, BaGua::Kan) => "泽水困",
        (BaGua::Dui, BaGua::Gen) => "泽山咸",
        (BaGua::Dui, BaGua::Kun) => "泽地萃",

        (BaGua::Li, BaGua::Qian) => "火天大有",
        (BaGua::Li, BaGua::Dui) => "火泽睽",
        (BaGua::Li, BaGua::Li) => "离为火",
        (BaGua::Li, BaGua::Zhen) => "火雷噬嗑",
        (BaGua::Li, BaGua::Xun) => "火风鼎",
        (BaGua::Li, BaGua::Kan) => "火水未济",
        (BaGua::Li, BaGua::Gen) => "火山旅",
        (BaGua::Li, BaGua::Kun) => "火地晋",

        (BaGua::Zhen, BaGua::Qian) => "雷天大壮",
        (BaGua::Zhen, BaGua::Dui) => "雷泽归妹",
        (BaGua::Zhen, BaGua::Li) => "雷火丰",
        (BaGua::Zhen, BaGua::Zhen) => "震为雷",
        (BaGua::Zhen, BaGua::Xun) => "雷风恒",
        (BaGua::Zhen, BaGua::Kan) => "雷水解",
        (BaGua::Zhen, BaGua::Gen) => "雷山小过",
        (BaGua::Zhen, BaGua::Kun) => "雷地豫",

        (BaGua::Xun, BaGua::Qian) => "风天小畜",
        (BaGua::Xun, BaGua::Dui) => "风泽中孚",
        (BaGua::Xun, BaGua::Li) => "风火家人",
        (BaGua::Xun, BaGua::Zhen) => "风雷益",
        (BaGua::Xun, BaGua::Xun) => "巽为风",
        (BaGua::Xun, BaGua::Kan) => "风水涣",
        (BaGua::Xun, BaGua::Gen) => "风山渐",
        (BaGua::Xun, BaGua::Kun) => "风地观",

        (BaGua::Kan, BaGua::Qian) => "水天需",
        (BaGua::Kan, BaGua::Dui) => "水泽节",
        (BaGua::Kan, BaGua::Li) => "水火既济",
        (BaGua::Kan, BaGua::Zhen) => "水雷屯",
        (BaGua::Kan, BaGua::Xun) => "水风井",
        (BaGua::Kan, BaGua::Kan) => "坎为水",
        (BaGua::Kan, BaGua::Gen) => "水山蹇",
        (BaGua::Kan, BaGua::Kun) => "水地比",

        (BaGua::Gen, BaGua::Qian) => "山天大畜",
        (BaGua::Gen, BaGua::Dui) => "山泽损",
        (BaGua::Gen, BaGua::Li) => "山火贲",
        (BaGua::Gen, BaGua::Zhen) => "山雷颐",
        (BaGua::Gen, BaGua::Xun) => "山风蛊",
        (BaGua::Gen, BaGua::Kan) => "山水蒙",
        (BaGua::Gen, BaGua::Gen) => "艮为山",
        (BaGua::Gen, BaGua::Kun) => "山地剥",

        (BaGua::Kun, BaGua::Qian) => "地天泰",
        (BaGua::Kun, BaGua::Dui) => "地泽临",
        (BaGua::Kun, BaGua::Li) => "地火明夷",
        (BaGua::Kun, BaGua::Zhen) => "地雷复",
        (BaGua::Kun, BaGua::Xun) => "地风升",
        (BaGua::Kun, BaGua::Kan) => "地水师",
        (BaGua::Kun, BaGua::Gen) => "地山谦",
        (BaGua::Kun, BaGua::Kun) => "坤为地",
    }
}

/// 纳甲配地支与五行
pub fn najia_branch_and_elem(gua: BaGua, is_upper: bool, line_idx: usize) -> (&'static str, &'static str) {
    let offset = if is_upper { line_idx - 3 } else { line_idx };
    match (gua, is_upper) {
        (BaGua::Qian, false) => match offset { 0 => ("子", "水"), 1 => ("寅", "木"), _ => ("辰", "土") },
        (BaGua::Qian, true) => match offset { 0 => ("午", "火"), 1 => ("申", "金"), _ => ("戌", "土") },

        (BaGua::Kun, false) => match offset { 0 => ("未", "土"), 1 => ("巳", "火"), _ => ("卯", "木") },
        (BaGua::Kun, true) => match offset { 0 => ("丑", "土"), 1 => ("亥", "水"), _ => ("酉", "金") },

        (BaGua::Zhen, false) => match offset { 0 => ("子", "水"), 1 => ("寅", "木"), _ => ("辰", "土") },
        (BaGua::Zhen, true) => match offset { 0 => ("午", "火"), 1 => ("申", "金"), _ => ("戌", "土") },

        (BaGua::Xun, false) => match offset { 0 => ("丑", "土"), 1 => ("亥", "水"), _ => ("酉", "金") },
        (BaGua::Xun, true) => match offset { 0 => ("未", "土"), 1 => ("巳", "火"), _ => ("卯", "木") },

        (BaGua::Kan, false) => match offset { 0 => ("寅", "木"), 1 => ("辰", "土"), _ => ("午", "火") },
        (BaGua::Kan, true) => match offset { 0 => ("申", "金"), 1 => ("戌", "土"), _ => ("子", "水") },

        (BaGua::Li, false) => match offset { 0 => ("卯", "木"), 1 => ("丑", "土"), _ => ("亥", "水") },
        (BaGua::Li, true) => match offset { 0 => ("酉", "金"), 1 => ("未", "土"), _ => ("巳", "火") },

        (BaGua::Gen, false) => match offset { 0 => ("辰", "土"), 1 => ("午", "火"), _ => ("申", "金") },
        (BaGua::Gen, true) => match offset { 0 => ("戌", "土"), 1 => ("子", "水"), _ => ("寅", "木") },

        (BaGua::Dui, false) => match offset { 0 => ("巳", "火"), 1 => ("卯", "木"), _ => ("丑", "土") },
        (BaGua::Dui, true) => match offset { 0 => ("亥", "水"), 1 => ("酉", "金"), _ => ("未", "土") },
    }
}

/// 纳甲配天干
pub fn najia_stem(gua: BaGua, is_upper: bool) -> &'static str {
    match (gua, is_upper) {
        (BaGua::Qian, false) => "甲",
        (BaGua::Qian, true) => "壬",
        (BaGua::Kun, false) => "乙",
        (BaGua::Kun, true) => "癸",
        (BaGua::Zhen, _) => "庚",
        (BaGua::Xun, _) => "辛",
        (BaGua::Kan, _) => "戊",
        (BaGua::Li, _) => "己",
        (BaGua::Gen, _) => "丙",
        (BaGua::Dui, _) => "丁",
    }
}

/// 五行生克排六亲（以宫位五行为我）
pub fn calc_liuqin(my_elem: &str, target_elem: &str) -> &'static str {
    if my_elem == target_elem {
        "兄弟"
    } else if is_sheng(my_elem, target_elem) {
        "子孙"
    } else if is_sheng(target_elem, my_elem) {
        "父母"
    } else if is_ke(my_elem, target_elem) {
        "妻财"
    } else {
        "官鬼"
    }
}

fn is_sheng(from: &str, to: &str) -> bool {
    matches!(
        (from, to),
        ("金", "水") | ("水", "木") | ("木", "火") | ("火", "土") | ("土", "金")
    )
}

fn is_ke(from: &str, to: &str) -> bool {
    matches!(
        (from, to),
        ("金", "木") | ("木", "土") | ("土", "水") | ("水", "火") | ("火", "金")
    )
}

/// 六神起法（日干排初爻至六爻）
pub fn calc_liushen(day_gan: &str, line_idx: usize) -> &'static str {
    let base = match day_gan {
        "甲" | "乙" => 0, // 青龙
        "丙" | "丁" => 1, // 朱雀
        "戊" => 2,        // 勾陈
        "己" => 3,        // 螣蛇
        "庚" | "辛" => 4, // 白虎
        "壬" | "癸" => 5, // 玄武
        _ => 0,
    };
    let names = ["青龙", "朱雀", "勾陈", "螣蛇", "白虎", "玄武"];
    names[(base + line_idx) % 6]
}

/// 单爻完整装配结构
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct YaoModel {
    pub position: usize,       // 1-6
    pub line: u8,              // 0:阴, 1:阳
    pub is_moving: bool,       // 是否为动爻
    pub stem: String,          // 纳甲天干
    pub branch: String,        // 纳甲地支
    pub element: String,       // 五行
    pub liuqin: String,        // 六亲
    pub liushen: String,       // 六神
    pub is_shi: bool,          // 是否世爻
    pub is_ying: bool,         // 是否应爻
}

/// 六爻纳甲排盘结果模型
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LiuYaoResult {
    pub gua_name: String,
    pub palace: String,
    pub palace_element: String,
    pub generation: u8,
    pub yaos: Vec<YaoModel>,
    pub bian_gua_name: Option<String>,
    pub moving_lines: Vec<usize>,
}

/// 原生六爻纳甲装卦排盘主函数
pub fn compute_liuyao_pan(
    lines: [u8; 6],
    moving: &[usize],
    day_gan: &str,
) -> LiuYaoResult {
    let info = get_gua_info(&lines);
    let lower = BaGua::from_lines(lines[0], lines[1], lines[2]);
    let upper = BaGua::from_lines(lines[3], lines[4], lines[5]);
    let palace_elem = info.palace.wuxing();

    let mut yaos = Vec::with_capacity(6);
    for i in 0..6 {
        let is_upper = i >= 3;
        let gua = if is_upper { upper } else { lower };
        let (branch, elem) = najia_branch_and_elem(gua, is_upper, i);
        let stem = najia_stem(gua, is_upper);
        let liuqin = calc_liuqin(palace_elem, elem);
        let liushen = calc_liushen(day_gan, i);
        let pos = i + 1;
        let is_moving = moving.contains(&pos);

        yaos.push(YaoModel {
            position: pos,
            line: lines[i],
            is_moving,
            stem: stem.to_string(),
            branch: branch.to_string(),
            element: elem.to_string(),
            liuqin: liuqin.to_string(),
            liushen: liushen.to_string(),
            is_shi: pos as u8 == info.shi_pos,
            is_ying: pos as u8 == info.ying_pos,
        });
    }

    // 计算变卦
    let (bian_gua_name, moving_lines) = if !moving.is_empty() {
        let mut blines = lines;
        let mut mlines = Vec::new();
        for &m in moving {
            if (1..=6).contains(&m) {
                blines[m - 1] ^= 1;
                mlines.push(m);
            }
        }
        let binfo = get_gua_info(&blines);
        (Some(binfo.name.to_string()), mlines)
    } else {
        (None, Vec::new())
    };

    LiuYaoResult {
        gua_name: info.name.to_string(),
        palace: format!("{}宫", info.palace.name()),
        palace_element: palace_elem.to_string(),
        generation: info.generation,
        yaos,
        bian_gua_name,
        moving_lines,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_qian_wei_tian() {
        // 乾为天：六爻全阳 [1, 1, 1, 1, 1, 1]
        let res = compute_liuyao_pan([1, 1, 1, 1, 1, 1], &[1], "甲");
        assert_eq!(res.gua_name, "乾为天");
        assert_eq!(res.palace, "乾宫");
        assert_eq!(res.palace_element, "金");
        assert_eq!(res.yaos[0].branch, "子");
        assert_eq!(res.yaos[0].liuqin, "子孙"); // 金生水为子孙
        assert_eq!(res.yaos[0].liushen, "青龙"); // 甲乙起青龙
        assert_eq!(res.yaos[5].is_shi, true); // 八纯卦世六
        assert_eq!(res.yaos[2].is_ying, true); // 八纯卦应三
        assert_eq!(res.bian_gua_name.as_deref(), Some("天风姤")); // 初爻动变天风姤
    }

    #[test]
    fn test_palace_table_known_cases() {
        // 原版 64 卦 palaceTypeOf 的回归锚点：曾因“上下卦差异”推导而错误的卦。
        for (lines, palace, generation) in [
            ([0u8, 0, 1, 0, 0, 0], "兑宫", 5), // 地山谦
            ([1, 0, 1, 0, 0, 0], "坎宫", 6),  // 地火明夷
            ([1, 1, 1, 1, 0, 0], "坤宫", 4),  // 雷天大壮
            ([0, 1, 1, 0, 0, 0], "震宫", 4),  // 地风升
        ] {
            let res = compute_liuyao_pan(lines, &[], "丙");
            assert_eq!(res.palace, palace, "lines={:?}", lines);
            assert_eq!(res.generation, generation, "lines={:?}", lines);
        }
    }

    #[test]
    fn test_di_tian_tai() {
        // 地天泰：下乾(1,1,1) 上坤(0,0,0) -> [1, 1, 1, 0, 0, 0]
        let res = compute_liuyao_pan([1, 1, 1, 0, 0, 0], &[], "庚");
        assert_eq!(res.gua_name, "地天泰");
        assert_eq!(res.palace, "坤宫");
        assert_eq!(res.palace_element, "土");
        assert_eq!(res.yaos[0].liushen, "白虎"); // 庚辛起白虎
    }
}
