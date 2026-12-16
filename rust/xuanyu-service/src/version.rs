//! Build/contract identity (design §3.7).
//!
//! M0 only publishes identity — no cache or sharding logic reads these values
//! yet. `coreVersion: "rust-engine"` on the legacy endpoint stays untouched for
//! golden parity; the real version is exposed here and via response headers.
use serde_json::{json, Value};

pub const API_VERSION: &str = "v1";
pub use xuanyu_contract::calculate_v1::CONTRACT_VERSION;
pub const CONTRACT_VERSION_STR: &str = "1";
pub const SCHEMA_VERSION: u32 = 0;
/// `0.1.0+<git sha>`; the SHA degrades to `unknown` for source tarballs.
pub const ENGINE_VERSION: &str = concat!(env!("CARGO_PKG_VERSION"), "+", env!("XUANYU_GIT_SHA"));

pub const HEADER_API_VERSION: &str = "x-xuanyu-api-version";
pub const HEADER_CONTRACT_VERSION: &str = "x-xuanyu-contract-version";
pub const HEADER_ENGINE_VERSION: &str = "x-xuanyu-engine-version";

pub fn version_json() -> Value {
    json!({
        "apiVersion": API_VERSION,
        "contractVersion": CONTRACT_VERSION,
        "engineVersion": ENGINE_VERSION,
        "coreVersion": "rust-engine",
        "schemaVersion": SCHEMA_VERSION,
        // 资产清单在 M6 引入；M0 如实标注未随包，不伪造版本号。
        "assetsVersion": Value::Null,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn version_json_is_stable_and_truthful() {
        let value = version_json();
        assert_eq!(value["apiVersion"], "v1");
        assert_eq!(value["contractVersion"], 1);
        assert_eq!(value["coreVersion"], "rust-engine");
        assert!(value["assetsVersion"].is_null());
        assert!(ENGINE_VERSION.starts_with("0.1.0+"));
        assert!(!ENGINE_VERSION.ends_with('+'));
    }

    #[test]
    fn response_header_names_are_lowercase_and_prefixed() {
        for header in [
            HEADER_API_VERSION,
            HEADER_CONTRACT_VERSION,
            HEADER_ENGINE_VERSION,
        ] {
            assert!(header.starts_with("x-xuanyu-"));
            assert_eq!(header, header.to_ascii_lowercase());
        }
    }
}
