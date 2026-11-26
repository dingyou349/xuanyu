//! 工具与环境模块（Tools & Auxiliary）
//!
//! 包含黄历农历节气、天星与二十八宿择日、天象馆天球推演、三维天球星盘、以及 AI 事实提取与综合研判。

pub mod calendar;
pub mod election;
pub mod planetarium;
pub mod chart3d;
pub mod analysis;

// 门面便捷导出
pub use calendar::{calculate_calendar, calculate_nongli};
pub use chart3d::calculate_chart3d;
pub use analysis::calculate_analysis;
