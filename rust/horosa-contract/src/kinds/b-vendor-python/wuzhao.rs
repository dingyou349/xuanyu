//! 五兆（wuzhao）契约层 —— 转发到独立 crate `kinwuzhao`。
//!
//! kind：`wuzhao`（`/wuzhao/pan`）
//!
//! ## 口径来源（算法对回参考源码行，禁按金标倒推）
//!
//! 全部移植自 Python 旧核心（`coreFingerprint = 90269b7e14cece…`）：
//!
//! - `astropy/websrv/webwuzhaosrv.py:1-803`（`pan` / `_normalize_positions` /
//!   `_build_sections` / `_classic_rows` / `_build_classic` / `_build_snapshot` /
//!   `capabilities`）→ `rust/kinwuzhao/src/srv.rs`
//! - `vendor/kinwuzhao/kinwuzhao.py:1-785`
//!   （`FiveElementsMapper` / `SixBeastsArranger` / `GuxuJudge` / `WuzhaoCalculator` /
//!   `InterpretationEngine` / `WuzhaoDivination`）→ `rust/kinwuzhao/src/engine.rs`
//! - `vendor/kinwuzhao/config.py:1-283`（`gangzhi` 五柱 / `lunar_date_d` / `jiazi` /
//!   `wuxing_relation_2` / 五虎遁·五鼠遁·五狗遁）→ `rust/kinwuzhao/src/config.rs`
//! - `vendor/kinwuzhao/jieqi.py:1-375`（`jq`：取「最近一次已过交节」）→
//!   `rust/kinwuzhao/src/jieqi.rs`
//! - 六壬地盘映射：`vendor/kintaiyi/src/kintaiyi/kinliuren.py:172-213`
//!   （`sky_n_earth_list` / `moon_general_dict`）→ `rust/kinwuzhao/src/engine.rs`
//! - 古法层：`astropy/websrv/wuzhao_classics.py:1-1172`、
//!   `wuzhao_duanci.py:1-819` → `rust/kinwuzhao/src/classics.rs`
//! - 类占九门：`astropy/websrv/wuzhao_leizhan.py:1-933` → `rust/kinwuzhao/src/leizhan.rs`
//!
//! 大表（classics / duanci / leizhan 三模块的模块级常量）已机械提取到
//! `rust/kinwuzhao/data/tables.json`，生成脚本 `scripts/wuzhao-tables/gen.py`
//! （`include_str!` 加载，运行时不依赖 Python）。
//!
//! ## 保真复刻的人为缺陷（金标是什么就复刻什么，勿"修正"）
//!
//! 1. 六兽按**分柱天干**起（不是日干），且 `孤/虛` 判的是分柱——
//!    `kinwuzhao.py:713`、`:726-729`（原样保留）。
//! 3. `_lunar_month_num` 的月名表是 `['正','二',…,'十','十一','十二']`，
//!    「腊月」「冬月」→ 0 → 古法层回落 `jieqi_month`（月建）：`webwuzhaosrv.py:519-531`。
//! 4. 卜六亲「行年·年立」的 `pending` 字段有运算符优先级缺陷：缺年命支时只报
//!    `mingZhi`（gender 被吞）：`wuzhao_leizhan.py:896-897`。
//! 5. 阶段 C 的「纳甲」段空亡只取本位 `xiangKongwang + kongwang` 去重，非旬空亡全表：
//!    `webwuzhaosrv.py:360`；「神煞」段 `branches` 覆盖 `branch`：`:381-384`。
//! 6. 类占「何日还」文案用兆名而非生支：`wuzhao_leizhan.py:818-821`。
//!
//! ## 未回放的分支（金标 40 例全为默认 `mode=ganzhi`）
//!
//! `tang` / `dunhuang` / `qian` / `zhushu` / `five_zhao` 走 `random.Random`
//! （`webwuzhaosrv.py:_dunhuang_one/_qian_shifa`），金标无此类用例；
//! `rust/kinwuzhao/src/rng.rs` 按 CPython MT19937 位级复刻，但**无金标可证**，
//! 故不纳入 40/40 的验收结论（见 PORTING.md「随机法」一节）。
use serde_json::Value;

use crate::{ContractError, Validated};

/// wuzhao 契约入口。
///
/// `pan()` 内部按 `webwuzhaosrv.py:pan` 逐字段装配：
/// `source/engine/mode/…/capabilities/classic/sections/snapshot`。
pub fn legacy(v: &Validated) -> Result<Value, ContractError> {
    kinwuzhao::srv::pan(&v.params, Some(&v.options)).map_err(ContractError::Engine)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::goldens;

    /// 金标 40 例：`cargo test -p horosa-contract --lib wuzhao_goldens`
    #[test]
    fn wuzhao_goldens() {
        crate::goldens::assert_kind("wuzhao");
    }

    /// 桩：确认 `pan` 可被契约层按 `Validated` 调用（避免只测 golden 路径）。
    #[test]
    fn wuzhao_smoke() {
        let cases = goldens::cases("wuzhao");
        assert_eq!(cases.len(), 40, "金标例数");
        let v = crate::validate(&cases[0]["request"]).expect("validate");
        let out = legacy(&v).expect("pan");
        assert_eq!(out["source"], "kinwuzhao");
        assert_eq!(out["engine"], "kinwuzhao");
        assert_eq!(out["mode"], "ganzhi");
        assert_eq!(out["positions"].as_array().map(|a| a.len()), Some(6));
    }
}
