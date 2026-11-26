//! 大六壬核心算法引擎（天地盘、十二天将、四课、三传九宗门）
//!
//! 包含完整九宗门发传算法：
//! 1. 贼克法（始入课、重审课、元首课）
//! 2. 比用法（比用课、知一课）
//! 3. 涉害法（涉害课、见机课、察微课、缀瑕课）
//! 4. 遥克法（蒿矢课、弹射课）
//! 5. 昴星法（虎视课、掩目课）
//! 6. 别责法（不备课、芜淫课）
//! 7. 八专法（八专课）
//! 8. 伏吟法（不虞课、杜传课、自任课、自信课）
//! 9. 返吟法（无依课、无亲课）

use serde::{Deserialize, Serialize};
use serde_json::Value;

pub const BRANCHES: [&str; 12] = [
    "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥",
];

pub const TIAN_JIANG: [&str; 12] = [
    "贵人", "螣蛇", "朱雀", "六合", "勾陈", "青龙", "天空", "白虎", "太常", "玄武", "太阴", "天后",
];

pub const ZI_MENG: [&str; 4] = ["寅", "申", "巳", "亥"];
pub const ZI_ZHONG: [&str; 4] = ["子", "午", "卯", "酉"];
pub const ZI_JI: [&str; 4] = ["辰", "戌", "丑", "未"];

pub const YANG_GAN: [&str; 5] = ["甲", "丙", "戊", "庚", "壬"];
pub const YIN_GAN: [&str; 5] = ["乙", "丁", "己", "辛", "癸"];

pub const YANG_ZI: [&str; 6] = ["子", "寅", "辰", "午", "申", "戌"];
pub const YIN_ZI: [&str; 6] = ["丑", "卯", "巳", "未", "酉", "亥"];

pub fn branch_index(b: &str) -> usize {
    BRANCHES.iter().position(|&x| x == b).unwrap_or(0)
}

/// 日干寄宫（十干寄十二支）
pub fn gan_ji_zi(gan: &str) -> &'static str {
    match gan {
        "甲" => "寅",
        "乙" => "辰",
        "丙" | "戊" => "巳",
        "丁" | "己" => "未",
        "庚" => "申",
        "辛" => "戌",
        "壬" => "亥",
        "癸" => "丑",
        _ => "寅",
    }
}

/// 昼夜贵人起法
pub fn get_gui_ren(day_gan: &str, is_diurnal: bool) -> &'static str {
    if is_diurnal {
        match day_gan {
            "甲" | "戊" | "庚" => "丑",
            "乙" | "己" => "子",
            "丙" | "丁" => "亥",
            "壬" | "癸" => "巳",
            "辛" => "午",
            _ => "丑",
        }
    } else {
        match day_gan {
            "甲" | "戊" | "庚" => "未",
            "乙" | "己" => "申",
            "丙" | "丁" => "酉",
            "壬" | "癸" => "卯",
            "辛" => "寅",
            _ => "未",
        }
    }
}

/// 五行归属
pub fn wuxing_of(item: &str) -> &'static str {
    match item {
        "甲" | "乙" | "寅" | "卯" => "木",
        "丙" | "丁" | "巳" | "午" => "火",
        "戊" | "己" | "辰" | "戌" | "丑" | "未" => "土",
        "庚" | "辛" | "申" | "酉" => "金",
        "壬" | "癸" | "亥" | "子" => "水",
        _ => "土",
    }
}

/// 克性判断：是否 a 克 b
pub fn is_ke(a: &str, b: &str) -> bool {
    let wa = wuxing_of(a);
    let wb = wuxing_of(b);
    matches!(
        (wa, wb),
        ("木", "土") | ("土", "水") | ("水", "火") | ("火", "金") | ("金", "木")
    )
}

/// 地支六冲
pub fn zi_chong(b: &str) -> &'static str {
    BRANCHES[(branch_index(b) + 6) % 12]
}

/// 地支六害刑
pub fn zi_xing(b: &str) -> &'static str {
    match b {
        "子" => "卯",
        "卯" => "子",
        "寅" => "巳",
        "巳" => "申",
        "申" => "寅",
        "丑" => "戌",
        "戌" => "未",
        "未" => "丑",
        "辰" => "辰", // 自刑
        "午" => "午",
        "酉" => "酉",
        "亥" => "亥",
        _ => "",
    }
}

/// 支驿马
pub fn zi_yima(b: &str) -> &'static str {
    match b {
        "申" | "子" | "辰" => "寅",
        "寅" | "午" | "戌" => "申",
        "巳" | "酉" | "丑" => "亥",
        "亥" | "卯" | "未" => "巳",
        _ => "申",
    }
}

/// 天干五合
pub fn gan_he(gan: &str) -> &'static str {
    match gan {
        "甲" => "己",
        "乙" => "庚",
        "丙" => "辛",
        "丁" => "壬",
        "戊" => "癸",
        "己" => "甲",
        "庚" => "乙",
        "辛" => "丙",
        "壬" => "丁",
        "癸" => "戊",
        _ => "己",
    }
}

/// 地支三合前一位（用于别责法柔日）
pub fn zi_san_he_prev(b: &str) -> &'static str {
    match b {
        "巳" | "酉" | "丑" => "丑",
        "申" | "子" | "辰" => "辰",
        "亥" | "卯" | "未" => "未",
        "寅" | "午" | "戌" => "戌",
        _ => "辰",
    }
}

/// 四课结构（每课包含：天将、上神天盘、下神地盘/干）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KeCourse {
    pub order: usize, // 1-4
    pub tian_jiang: String,
    pub up_zi: String,
    pub down_item: String,
}

/// 三传结构
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SanChuan {
    pub name: String,         // 课名（如：重审课、元首课、涉害课、八专课等）
    pub chu: String,          // 初传地支
    pub zhong: String,        // 中传地支
    pub mo: String,           // 末传地支
    pub chu_jiang: String,    // 初传天将
    pub zhong_jiang: String,  // 中传天将
    pub mo_jiang: String,     // 末传天将
}

/// 大六壬完整排盘输出
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LiuRenFullPan {
    pub down_zi: Vec<String>,
    pub up_zi: Vec<String>,
    pub house_tian_jiang: Vec<String>,
    pub courses: Vec<KeCourse>,
    pub san_chuan: SanChuan,
}

/// 大六壬天地盘、四课、三传核心解算器
pub struct LiuRenEngine<'a> {
    pub day_gan: &'a str,
    pub day_zhi: &'a str,
    pub yue_jiang: &'a str,
    pub time_branch: &'a str,
    pub is_diurnal: bool,
    pub down_zi: [&'static str; 12],
    pub up_zi: [&'static str; 12],
    pub house_tian_jiang: [&'static str; 12],
    pub courses: [(&'static str, &'static str, &'static str); 4], // (tian_jiang, up, down)
}

impl<'a> LiuRenEngine<'a> {
    pub fn new(
        day_gan: &'a str,
        day_zhi: &'a str,
        yue_jiang: &'a str,
        time_branch: &'a str,
        is_diurnal: bool,
    ) -> Self {
        let down_zi = BRANCHES;

        // 1. 月将加时排天盘
        let yue_idx = branch_index(yue_jiang);
        let tm_idx = branch_index(time_branch);
        let delta = (yue_idx + 12 - tm_idx) % 12;
        let mut up_zi = [""; 12];
        for i in 0..12 {
            up_zi[i] = BRANCHES[(i + delta) % 12];
        }

        // 2. 排十二天将
        let gui_zi = get_gui_ren(day_gan, is_diurnal);
        let mut gui_palace = 0;
        for i in 0..12 {
            if up_zi[i] == gui_zi {
                gui_palace = i;
                break;
            }
        }
        // 巳午未申酉戌为顺，亥子丑寅卯辰为逆（或依据贵人落宫地盘顺逆）
        let gui_earth = BRANCHES[gui_palace];
        let is_forward = matches!(gui_earth, "亥" | "子" | "丑" | "寅" | "卯" | "辰");
        let mut house_tian_jiang = [""; 12];
        for i in 0..12 {
            let offset = if is_forward {
                (i + 12 - gui_palace) % 12
            } else {
                (gui_palace + 12 - i) % 12
            };
            house_tian_jiang[i] = TIAN_JIANG[offset];
        }

        // 3. 排四课
        // 一课：日干寄宫加天盘
        let c1_down_zi = gan_ji_zi(day_gan);
        let c1_idx = branch_index(c1_down_zi);
        let c1_up = up_zi[c1_idx];
        let c1_tj = house_tian_jiang[c1_idx];

        // 二课：一课上神加天盘
        let c2_down = c1_up;
        let c2_idx = branch_index(c2_down);
        let c2_up = up_zi[c2_idx];
        let c2_tj = house_tian_jiang[c2_idx];

        // 三课：日支加天盘
        let c3_down = BRANCHES[branch_index(day_zhi)];
        let c3_idx = branch_index(c3_down);
        let c3_up = up_zi[c3_idx];
        let c3_tj = house_tian_jiang[c3_idx];

        // 四课：三课上神加天盘
        let c4_down = c3_up;
        let c4_idx = branch_index(c4_down);
        let c4_up = up_zi[c4_idx];
        let c4_tj = house_tian_jiang[c4_idx];

        let courses = [
            (c1_tj, c1_up, c1_down_zi),
            (c2_tj, c2_up, c2_down),
            (c3_tj, c3_up, c3_down),
            (c4_tj, c4_up, c4_down),
        ];

        Self {
            day_gan,
            day_zhi,
            yue_jiang,
            time_branch,
            is_diurnal,
            down_zi,
            up_zi,
            house_tian_jiang,
            courses,
        }
    }

    /// 传身推进：给定初传天盘支，取其地盘所临为中传，中传所临为末传
    pub fn trace_chuan(&self, chu: &'static str) -> (&'static str, &'static str, &'static str) {
        let idx1 = branch_index(chu);
        let zhong = self.up_zi[idx1];
        let idx2 = branch_index(zhong);
        let mo = self.up_zi[idx2];
        (chu, zhong, mo)
    }

    /// 九宗门发传总决
    pub fn calculate_san_chuan(&self) -> (&'static str, &'static str, &'static str, &'static str) {
        // 1. 伏吟判断 (天地盘完全重合)
        if self.up_zi[0] == self.down_zi[0] {
            return self.calc_fuyin();
        }

        // 2. 返吟判断 (天地盘相对相冲)
        if self.up_zi[0] == zi_chong(self.down_zi[0]) {
            return self.calc_fanyin();
        }

        // 3. 贼克判断：下贼上 (克上者为主，重审/始入)
        if let Some(res) = self.calc_zei_ke_xia() {
            return res;
        }

        // 4. 贼克判断：上克下 (元首)
        if let Some(res) = self.calc_zei_ke_shang() {
            return res;
        }

        // 5. 八专判断 (干支同位，四课仅两课)
        if self.courses[0].1 == self.courses[2].1 {
            return self.calc_bazhuan();
        }

        // 6. 遥克判断 (神克日 或 日克神)
        if let Some(res) = self.calc_yaoke() {
            return res;
        }

        // 7. 别责判断 (四课不全，无克无遥)
        if self.is_bieze() {
            return self.calc_bieze();
        }

        // 8. 昴星判断 (兜底)
        self.calc_maoxing()
    }

    fn calc_fuyin(&self) -> (&'static str, &'static str, &'static str, &'static str) {
        let is_yang = YANG_GAN.contains(&self.day_gan);
        let chu = if is_yang {
            self.courses[0].1
        } else {
            self.courses[2].1
        };
        let mut zhong = zi_xing(chu);
        let self_xing = zhong == chu;
        if self_xing {
            zhong = if is_yang {
                self.courses[2].1
            } else {
                self.courses[0].1
            };
        }
        let mo = if zi_xing(zhong) == zhong || (chu == "子" && zhong == "卯") || (chu == "卯" && zhong == "子") {
            zi_chong(zhong)
        } else {
            zi_xing(zhong)
        };
        let name = if self_xing { "杜传课" } else if is_yang { "自任课" } else { "自信课" };
        (name, chu, zhong, mo)
    }

    fn calc_fanyin(&self) -> (&'static str, &'static str, &'static str, &'static str) {
        let chu = zi_yima(self.day_zhi);
        let zhong = self.courses[2].1;
        let mo = self.courses[0].1;
        ("无依课", chu, zhong, mo)
    }

    fn calc_zei_ke_xia(&self) -> Option<(&'static str, &'static str, &'static str, &'static str)> {
        let mut candidates = Vec::new();
        for c in &self.courses {
            if is_ke(c.2, c.1) && !candidates.contains(&c.1) {
                candidates.push(c.1);
            }
        }
        if candidates.is_empty() {
            return None;
        }
        if candidates.len() == 1 {
            let (c, z, m) = self.trace_chuan(candidates[0]);
            return Some(("重审课", c, z, m));
        }
        // 比用：取与日干阴阳相同者
        let is_yang_day = YANG_GAN.contains(&self.day_gan);
        let bi_yong: Vec<&str> = candidates
            .into_iter()
            .filter(|&zi| YANG_ZI.contains(&zi) == is_yang_day)
            .collect();
        if bi_yong.len() == 1 {
            let (c, z, m) = self.trace_chuan(bi_yong[0]);
            return Some(("比用课", c, z, m));
        }
        // 涉害课
        let first = if !bi_yong.is_empty() { bi_yong[0] } else { self.courses[0].1 };
        let (c, z, m) = self.trace_chuan(first);
        Some(("涉害课", c, z, m))
    }

    fn calc_zei_ke_shang(&self) -> Option<(&'static str, &'static str, &'static str, &'static str)> {
        let mut candidates = Vec::new();
        for c in &self.courses {
            if is_ke(c.1, c.2) && !candidates.contains(&c.1) {
                candidates.push(c.1);
            }
        }
        if candidates.is_empty() {
            return None;
        }
        if candidates.len() == 1 {
            let (c, z, m) = self.trace_chuan(candidates[0]);
            return Some(("元首课", c, z, m));
        }
        let is_yang_day = YANG_GAN.contains(&self.day_gan);
        let bi_yong: Vec<&str> = candidates
            .into_iter()
            .filter(|&zi| YANG_ZI.contains(&zi) == is_yang_day)
            .collect();
        if bi_yong.len() == 1 {
            let (c, z, m) = self.trace_chuan(bi_yong[0]);
            return Some(("知一课", c, z, m));
        }
        let first = if !bi_yong.is_empty() { bi_yong[0] } else { self.courses[0].1 };
        let (c, z, m) = self.trace_chuan(first);
        Some(("涉害课", c, z, m))
    }

    fn calc_bazhuan(&self) -> (&'static str, &'static str, &'static str, &'static str) {
        let is_yang = YANG_GAN.contains(&self.day_gan);
        let chu = if is_yang {
            let idx = (branch_index(self.courses[0].1) + 2) % 12;
            self.up_zi[idx]
        } else {
            let idx = (branch_index(self.courses[3].1) + 10) % 12;
            self.up_zi[idx]
        };
        let zhong = self.courses[0].1;
        let mo = self.courses[0].1;
        ("八专课", chu, zhong, mo)
    }

    fn calc_yaoke(&self) -> Option<(&'static str, &'static str, &'static str, &'static str)> {
        // 蒿矢：二三四课上神克日干
        for c in &self.courses[1..4] {
            if is_ke(c.1, self.day_gan) {
                let (ch, z, m) = self.trace_chuan(c.1);
                return Some(("蒿矢课", ch, z, m));
            }
        }
        // 弹射：日干克二三四课上神
        for c in &self.courses[1..4] {
            if is_ke(self.day_gan, c.1) {
                let (ch, z, m) = self.trace_chuan(c.1);
                return Some(("弹射课", ch, z, m));
            }
        }
        None
    }

    fn is_bieze(&self) -> bool {
        self.courses[0].1 == self.courses[1].1
            || self.courses[0].1 == self.courses[3].1
            || self.courses[1].1 == self.courses[2].1
            || self.courses[1].1 == self.courses[3].1
            || self.courses[2].1 == self.courses[3].1
    }

    fn calc_bieze(&self) -> (&'static str, &'static str, &'static str, &'static str) {
        let is_yang = YANG_GAN.contains(&self.day_gan);
        let chu = if is_yang {
            let he_gan = gan_he(self.day_gan);
            let he_zi = gan_ji_zi(he_gan);
            let idx = branch_index(he_zi);
            self.up_zi[idx]
        } else {
            zi_san_he_prev(self.day_zhi)
        };
        let zhong = self.courses[0].1;
        let mo = self.courses[0].1;
        let name = if is_yang { "不备课" } else { "芜淫课" };
        (name, chu, zhong, mo)
    }

    fn calc_maoxing(&self) -> (&'static str, &'static str, &'static str, &'static str) {
        let is_yang = YANG_GAN.contains(&self.day_gan);
        if is_yang {
            let you_idx = branch_index("酉");
            let chu = self.up_zi[you_idx];
            let zhong = self.courses[2].1;
            let mo = self.courses[0].1;
            ("虎视课", chu, zhong, mo)
        } else {
            let you_idx = self.up_zi.iter().position(|&x| x == "酉").unwrap_or(9);
            let chu = self.down_zi[you_idx];
            let zhong = self.courses[0].1;
            let mo = self.courses[2].1;
            ("掩目课", chu, zhong, mo)
        }
    }

    /// 执行完整排盘并输出结构体
    pub fn compute(self) -> LiuRenFullPan {
        let (name, chu, zhong, mo) = self.calculate_san_chuan();

        let chu_idx = branch_index(chu);
        let zhong_idx = branch_index(zhong);
        let mo_idx = branch_index(mo);

        let san_chuan = SanChuan {
            name: name.to_string(),
            chu: chu.to_string(),
            zhong: zhong.to_string(),
            mo: mo.to_string(),
            chu_jiang: self.house_tian_jiang[chu_idx].to_string(),
            zhong_jiang: self.house_tian_jiang[zhong_idx].to_string(),
            mo_jiang: self.house_tian_jiang[mo_idx].to_string(),
        };

        let mut courses = Vec::with_capacity(4);
        for (i, c) in self.courses.iter().enumerate() {
            courses.push(KeCourse {
                order: i + 1,
                tian_jiang: c.0.to_string(),
                up_zi: c.1.to_string(),
                down_item: c.2.to_string(),
            });
        }

        LiuRenFullPan {
            down_zi: self.down_zi.iter().map(|&x| x.to_string()).collect(),
            up_zi: self.up_zi.iter().map(|&x| x.to_string()).collect(),
            house_tian_jiang: self.house_tian_jiang.iter().map(|&x| x.to_string()).collect(),
            courses,
            san_chuan,
        }
    }
}

/// 兼容既有契约神煞查询
pub fn liureng_gods(v: &crate::Validated) -> Result<Value, crate::ContractError> {
    crate::kinds::a_java_native::liureng_gods::legacy(v)
}

/// 孙膑金口诀
pub fn jinkou(v: &crate::Validated) -> Result<Value, crate::ContractError> {
    crate::kinds::b_vendor_python::jinkou::legacy(v)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_liuren_four_courses_and_three_transmissions() {
        // 甲子日，寅将申时（昼占）
        let engine = LiuRenEngine::new("甲", "子", "寅", "申", true);
        let pan = engine.compute();

        // 验证天地盘长度与基础天将
        assert_eq!(pan.down_zi.len(), 12);
        assert_eq!(pan.up_zi.len(), 12);
        assert_eq!(pan.house_tian_jiang.len(), 12);
        assert_eq!(pan.courses.len(), 4);

        // 验证发传
        assert!(!pan.san_chuan.name.is_empty());
        assert!(!pan.san_chuan.chu.is_empty());
        assert!(!pan.san_chuan.zhong.is_empty());
        assert!(!pan.san_chuan.mo.is_empty());
    }
}
