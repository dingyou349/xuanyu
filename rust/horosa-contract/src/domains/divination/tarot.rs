//! 塔罗全系算法模块（Tarot System）
//!
//! 包含 71 款原版牌阵、大阿卡纳与小阿卡纳 78 张牌意、洗牌算法、元素尊贵法则、
//! 提奥索菲数字归纳法、精髓牌判定、是/否判定、时序五法（黄金黎明旬星时序/猎鹰 Aces法）、
//! 欧陆大十字解读、BOTA卡巴拉解读、Etteilla 埃及塔罗、雷诺曼 Oracle36 与扑克牌 Oracle52。

use serde_json::Value;

/// 执行完整塔罗占卜信封计算（包含牌面抽取、牌义解析、尊贵、裁决与结构化综合报告）
pub fn calculate_full_envelope(params: &Value) -> Result<Value, String> {
    horosa_tarot::tarot_reading_envelope::native_full_envelope(params)
}

/// 牌阵抽取与基础占卜运算
pub fn calculate_spread_draw(params: &Value) -> Result<Value, String> {
    horosa_tarot::tarot_draw_engine::compute_tarot_spread_draw(params)
}

/// 原生牌意检索（支持 Rider-Waite、Marseille、Thoth 及正逆位）
pub fn calculate_card_meaning(params: &Value) -> Result<Value, String> {
    horosa_tarot::tarot_meaning_engine::compute_card_meaning(params)
}

/// 原生塔罗洗牌与切牌（支持真随机种子、逆位概率控制）
pub fn calculate_tarot_shuffle(params: &Value) -> Result<Value, String> {
    horosa_tarot::tarot_shuffle_engine::compute_tarot_shuffle(params)
}

/// 塔罗裁决判词（是/否模式、精髓牌 Quintessence、数理学归纳 Theosophical Reduction）
pub fn calculate_verdict(params: &Value) -> Result<Value, String> {
    horosa_tarot::tarot_verdict_engine::compute_tarot_verdict(params)
}

/// 塔罗时序与应期解算（黄金黎明旬度时序、Aces 猎鹰运势周期）
pub fn calculate_timing(params: &Value) -> Result<Value, String> {
    horosa_tarot::tarot_timing_engine::compute_native_timing(params)
}

/// 欧陆古法大十字与配对深度解读
pub fn calculate_continental_reading(params: &Value) -> Result<Value, String> {
    horosa_tarot::tarot_continental_engine::continental_reading(params)
}

/// BOTA (Builders of the Adytum) 卡巴拉与神秘学完整报告
pub fn calculate_bota_report(params: &Value) -> Result<Value, String> {
    horosa_tarot::tarot_bota_report::native_bota_full_report(params)
}

/// Etteilla 古埃及塔罗全景报告
pub fn calculate_etteilla_report(params: &Value) -> Result<Value, String> {
    horosa_tarot::tarot_etteilla_report::native_etteilla_full_report(params)
}

/// 雷诺曼 (Lenormand) 36 牌阵与九宫大沙盘全景报告
pub fn calculate_oracle36_report(params: &Value) -> Result<Value, String> {
    horosa_tarot::tarot_oracle36_report::native_oracle36_full_report(params)
}

/// 扑克神谕 (Oracle 52) 时序与花色全景报告
pub fn calculate_oracle52_report(params: &Value) -> Result<Value, String> {
    horosa_tarot::tarot_oracle52_report::native_oracle52_full_report(params)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn test_tarot_card_meaning() {
        let params = json!({
            "cardId": 0,
            "reversed": false,
            "system": "waite",
            "mode": "general"
        });
        let result = calculate_card_meaning(&params).expect("card meaning");
        assert_eq!(result["cardId"], 0);
    }

    #[test]
    fn test_tarot_spread_draw_celtic_cross() {
        let params = json!({
            "spreadType": "celtic",
            "seed": "test-seed-12345",
            "usesReversals": true
        });
        let result = calculate_spread_draw(&params).expect("spread draw");
        assert!(result["draws"].is_array());
        assert_eq!(result["draws"].as_array().unwrap().len(), 10);
    }

    #[test]
    fn test_tarot_timing() {
        let params = json!({
            "draws": [
                { "card": 0, "reversed": false },
                { "card": 1, "reversed": false }
            ],
            "seed": "timing-seed"
        });
        let result = calculate_timing(&params).expect("timing");
        assert!(result.is_object());
    }
}
