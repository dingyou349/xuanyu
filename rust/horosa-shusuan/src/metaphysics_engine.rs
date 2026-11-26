//! Shared stem/branch/NaYin constants used by the 数算 engines.
//!
//! The Tauri shell keeps its general `metaphysics_engine` dispatcher (bazi/ziwei/
//! qimen/taiyi/chart3d), but the constant tables moved here verbatim so the
//! shusuan crate owns a single source of truth. `web/src-tauri/src/metaphysics_engine.rs`
//! re-exports these names, preserving every legacy `crate::metaphysics_engine::*` path.

pub const HEAVENLY_STEMS: [&str; 10] = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
pub const STEM_ELEMENTS: [&str; 10] = ["Wood", "Wood", "Fire", "Fire", "Earth", "Earth", "Metal", "Metal", "Water", "Water"];
pub const STEM_YIN_YANG: [&str; 10] = ["阳", "阴", "阳", "阴", "阳", "阴", "阳", "阴", "阳", "阴"];

// 地支与五行
pub const EARTHLY_BRANCHES: [&str; 12] = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
pub const BRANCH_ELEMENTS: [&str; 12] = ["Water", "Earth", "Wood", "Wood", "Earth", "Fire", "Fire", "Earth", "Metal", "Metal", "Earth", "Water"];

// 藏干对照表
pub const HIDDEN_STEMS: [[(&str, &str); 3]; 12] = [
    [("癸", "Water"), ("", ""), ("", "")],                        // 子
    [("己", "Earth"), ("癸", "Water"), ("辛", "Metal")],          // 丑
    [("甲", "Wood"), ("丙", "Fire"), ("戊", "Earth")],            // 寅
    [("乙", "Wood"), ("", ""), ("", "")],                        // 卯
    [("戊", "Earth"), ("乙", "Wood"), ("癸", "Water")],          // 辰
    [("丙", "Fire"), ("庚", "Metal"), ("戊", "Earth")],          // 巳
    [("丁", "Fire"), ("己", "Earth"), ("", "")],                 // 午
    [("己", "Earth"), ("丁", "Fire"), ("乙", "Wood")],           // 未
    [("庚", "Metal"), ("壬", "Water"), ("戊", "Earth")],          // 申
    [("辛", "Metal"), ("", ""), ("", "")],                        // 酉
    [("戊", "Earth"), ("辛", "Metal"), ("丁", "Fire")],          // 戌
    [("壬", "Water"), ("甲", "Wood"), ("", "")],                 // 亥
];

// 六十甲子纳音
pub const NA_YIN: [&str; 60] = [
    "海中金", "海中金", "炉中火", "炉中火", "大林木", "大林木", "路旁土", "路旁土", "剑锋金", "剑锋金",
    "山头火", "山头火", "涧下水", "涧下水", "城头土", "城头土", "白蜡金", "白蜡金", "杨柳木", "杨柳木",
    "泉中水", "泉中水", "屋上土", "屋上土", "霹雳火", "霹雳火", "松柏木", "松柏木", "长流水", "长流水",
    "沙中金", "沙中金", "山下火", "山下火", "平地木", "平地木", "壁上土", "壁上土", "金箔金", "金箔金",
    "覆灯火", "覆灯火", "天河水", "天河水", "大驿土", "大驿土", "钗钏金", "钗钏金", "桑柘木", "桑柘木",
    "大溪水", "大溪水", "沙中土", "沙中土", "天上火", "天上火", "石榴木", "石榴木", "大海水", "大海水",
];
