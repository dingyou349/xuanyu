//! 领域驱动技法架构（Domain-Driven Technique Architecture）
//!
//! 对齐星阙原版（Windows 工作站）的「命 · 卜 · 工具」三大技法体系，
//! 将散落在各底层的技法实现按业务领域做统一的清晰模块化归集与门面导出。
//!
//! 1. 命系 (`destiny`)：八字、紫微、西方占星、星运推运、合盘、辅盘、印度吠陀、七政四余、数算
//! 2. 卜系 (`divination`)：奇门遁甲、太乙神数、大六壬/金口诀、六爻纳甲、传统杂卜、塔罗、天文地占、风水、三式合一
//! 3. 工具 (`tools`)：黄历农历节气、三维星盘、AI分析与综合研判、天象与择日

pub mod destiny;
pub mod divination;
pub mod tools;
