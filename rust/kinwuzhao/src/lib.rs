//! 五兆（wuzhao）Rust 核心。
//!
//! 旧核心来源（唯一真值）：
//! `.runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/project/`
//! 下的 `vendor/kinwuzhao/{config.py,jieqi.py,kinwuzhao.py}`、
//! `astropy/websrv/{webwuzhaosrv.py,wuzhao_classics.py,wuzhao_leizhan.py}`。
//!
//! 模块划分对应旧文件的段落，函数注释里统一写 `文件.py:行号`。

pub mod config;
pub mod jieqi;
pub mod engine;
pub mod tables;
pub mod classics;
pub mod leizhan;
pub mod rng;
pub mod srv;
