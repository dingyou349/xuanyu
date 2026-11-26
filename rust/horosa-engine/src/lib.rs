pub use serde_json::Value;
/// 旧 `calculate_chart_public` 兼容入口已移除（M1）：引擎只保留契约转发。
/// 需要原生盘请走 `calculate_contract` 或 `horosa_contract::calculate_legacy`。
pub fn calculate_contract(kind: &str, _name: &str, params: Value) -> Result<Value, String> {
    match kind.trim().to_ascii_lowercase().as_str() {
        "qimen" => horosa_qimen::qimen_core_contract::calculate(&params),
        other => Err(format!(
            "engine compatibility shell no longer routes {other}; use horosa-contract"
        )),
    }
}

pub mod jinhan;
pub use jinhan::{crane_god, jinhan_ju};
// M1：契约层已物理迁入 horosa-contract；壳只保留同名别名。
pub use horosa_contract as contract;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn golden_1990_01_01_crane_god_is16_tian() {
        let v = crane_god("丙寅").expect("丙寅 should be in 8-key rotation");
        assert_eq!(v.len(), 16);
        assert!(v.iter().all(|x| *x == "天"));
    }

    #[test]
    fn crane_god_only_covers_eight_days() {
        assert_eq!(crane_god("甲子").map(|v| v.len()), Some(6)); // 巽×6
        assert_eq!(crane_god("丁卯").map(|v| v.len()), Some(6)); // 艮×6
        assert_eq!(crane_god("戊辰"), None);
    }

    #[test]
    fn jinhan_ju_matches_fixture() {
        assert_eq!(jinhan_ju("陽遁", "丙寅"), "陽遁丙寅日");
    }


}

