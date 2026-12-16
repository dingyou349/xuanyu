//! B 类（Python 厂商引擎，17 kind）契约层，一技法一文件。
//!
//! 只放契约层适配/组装代码：入参归一、旧 BFF 字段字面量、载荷拼装。
//! 算法实现仍在各引擎 crate（xuanyu-qimen / kintaiyi / kinjinkou / kinwuzhao /
//! xuanyu-shusuan / kintieban / xuanyu-qizheng …），本目录不复制引擎代码。
//! 分桶依据见 `docs/architecture/2026-10-23-type-migration-plan.md` §1。

pub mod beiji;
pub mod chunzi;
pub mod fendjing;
pub mod geomancy;
pub mod jingjue;
pub mod jinkou;
pub mod nanji;
pub mod qimen;
pub mod qizhengkin;
pub mod shaozi;
pub mod shenyishu;
pub mod taixuan;
pub mod taiyi;
pub mod tieban;
pub mod wangji;
pub mod wuzhao;
pub mod xianqin;
