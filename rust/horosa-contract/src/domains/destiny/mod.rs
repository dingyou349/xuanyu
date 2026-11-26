//! 命系模块（Destiny Techniques）
//!
//! 包含西方占星、星运推运、关系合盘、辅盘体系、印度吠陀、七政四余、四柱八字、紫微斗数及传统数算。

pub mod bazi;
pub mod ziwei;
pub mod astrology;
pub mod predictive;
pub mod relative;
pub mod auxiliary;
pub mod india;
pub mod guolao;
pub mod shusuan;

// 保持命系常用顶层门面导出
pub use bazi::calculate_bazi;
pub use ziwei::calculate_ziwei;
pub use astrology::calculate_astrology;
pub use india::calculate_india;
pub use guolao::calculate_guolao;
