//! 卜系模块（Divination Techniques）
//!
//! 包含周易六爻纳甲、大六壬、理气风水、三式合一、传统易卜、奇门遁甲、太乙神数、天文地占与塔罗全系。

pub mod liuyao;
pub mod liuren;
pub mod fengshui;
pub mod sanshi;
pub mod cnyibu;
pub mod tarot;
pub mod qimen;
pub mod taiyi;
pub mod geomancy;

// 保持卜系门面便捷导出
pub use qimen::calculate_qimen;
pub use taiyi::calculate_taiyi;
pub use geomancy::calculate_geomancy;
