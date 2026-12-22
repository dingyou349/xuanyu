//! Bounded, byte-budgeted calculation LRU cache shared by HTTP service, Tauri, and C ABI.
use serde_json::{Map, Value};
use std::collections::{BTreeMap, HashMap, VecDeque};
use std::sync::{Mutex, OnceLock};

#[cfg(not(target_arch = "wasm32"))]
const MAX_ENTRIES: usize = 128;
#[cfg(not(target_arch = "wasm32"))]
const MAX_BYTES: usize = 48 * 1024 * 1024;

#[cfg(target_arch = "wasm32")]
const MAX_ENTRIES: usize = 24;
#[cfg(target_arch = "wasm32")]
const MAX_BYTES: usize = 8 * 1024 * 1024;

#[derive(Clone)]
pub(crate) struct CachedEntry {
    pub value: Value,
    pub bytes: usize,
}

struct LruState {
    max_entries: usize,
    max_bytes: usize,
    total_bytes: usize,
    order: VecDeque<String>,
    map: HashMap<String, CachedEntry>,
}

impl LruState {
    fn new(max_entries: usize, max_bytes: usize) -> Self {
        Self {
            max_entries,
            max_bytes,
            total_bytes: 0,
            order: VecDeque::with_capacity(max_entries),
            map: HashMap::with_capacity(max_entries),
        }
    }

    fn get(&mut self, key: &str) -> Option<CachedEntry> {
        let entry = self.map.get(key)?.clone();
        if let Some(pos) = self.order.iter().position(|k| k == key) {
            if let Some(moved) = self.order.remove(pos) {
                self.order.push_back(moved);
            }
        }
        Some(entry)
    }

    fn insert(&mut self, key: String, value: Value, bytes: usize) {
        if bytes > self.max_bytes / 2 {
            return;
        }
        if let Some(old) = self.map.remove(&key) {
            self.total_bytes = self.total_bytes.saturating_sub(old.bytes);
            if let Some(pos) = self.order.iter().position(|k| k == &key) {
                self.order.remove(pos);
            }
        }
        while !self.order.is_empty()
            && (self.map.len() >= self.max_entries || self.total_bytes + bytes > self.max_bytes)
        {
            if let Some(evicted_key) = self.order.pop_front() {
                if let Some(evicted) = self.map.remove(&evicted_key) {
                    self.total_bytes = self.total_bytes.saturating_sub(evicted.bytes);
                }
            }
        }
        self.total_bytes += bytes;
        self.order.push_back(key.clone());
        self.map.insert(key, CachedEntry { value, bytes });
    }
}

fn global_cache() -> &'static Mutex<LruState> {
    static CACHE: OnceLock<Mutex<LruState>> = OnceLock::new();
    CACHE.get_or_init(|| Mutex::new(LruState::new(MAX_ENTRIES, MAX_BYTES)))
}

fn canonical_value(value: &Value) -> Value {
    match value {
        Value::Object(map) => {
            let mut sorted = BTreeMap::new();
            for (k, v) in map {
                sorted.insert(k.clone(), canonical_value(v));
            }
            let mut out = Map::with_capacity(sorted.len());
            for (k, v) in sorted {
                out.insert(k, v);
            }
            Value::Object(out)
        }
        Value::Array(arr) => Value::Array(arr.iter().map(canonical_value).collect()),
        other => other.clone(),
    }
}

pub(crate) fn canonical_key(parts: &[(&str, &Value)]) -> String {
    let mut out = Map::with_capacity(parts.len());
    for (name, value) in parts {
        out.insert((*name).to_string(), canonical_value(value));
    }
    serde_json::to_string(&Value::Object(out)).unwrap_or_default()
}

/// Deterministic kinds whose output depends solely on validated params, options, and (optionally) `today`.
pub(crate) fn is_cacheable_legacy_kind(kind: &str) -> bool {
    matches!(
        kind,
        "astrology"
            | "bazi"
            | "ziwei"
            | "india"
            | "qimen"
            | "qizhengkin"
            | "synastry"
            | "composite"
            | "germany"
            | "analysis"
            | "secondary"
            | "harmonic"
            | "draconic"
            | "relocation"
            | "profection"
            | "solararc"
            | "planetaryarc"
            | "solarreturn"
            | "lunarreturn"
            | "zodiacalrelease"
            | "chart3d"
            | "taiyi"
            | "liureng-gods"
            | "nongli"
            | "calendar"
            | "shaozi"
            | "tieban"
            | "fendjing"
            | "beiji"
            | "nanji"
            | "chunzi"
            | "jinkou"
            | "wuzhao"
    )
}

pub(crate) fn legacy_kind_uses_today(kind: &str) -> bool {
    matches!(kind, "india" | "taiyi" | "qizhengkin")
}

pub(crate) fn get(key: &str) -> Option<CachedEntry> {
    global_cache().lock().ok()?.get(key)
}

fn estimate_json_bytes(value: &Value) -> usize {
    match value {
        Value::Null => 4,
        Value::Bool(true) => 4,
        Value::Bool(false) => 5,
        Value::Number(n) => n.to_string().len(),
        Value::String(s) => s.len() + 2,
        Value::Array(arr) => 2 + arr.iter().map(|v| estimate_json_bytes(v) + 1).sum::<usize>(),
        Value::Object(map) => {
            2 + map
                .iter()
                .map(|(k, v)| k.len() + 4 + estimate_json_bytes(v))
                .sum::<usize>()
        }
    }
}

pub(crate) fn insert(key: String, value: Value) -> usize {
    let bytes = estimate_json_bytes(&value);
    if let Ok(mut guard) = global_cache().lock() {
        guard.insert(key, value, bytes);
    }
    bytes
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn canonical_key_ignores_object_field_order() {
        let a = json!({"b": 2, "a": {"y": 1, "x": 0}});
        let b = json!({"a": {"x": 0, "y": 1}, "b": 2});
        assert_eq!(canonical_key(&[("p", &a)]), canonical_key(&[("p", &b)]));
    }

    #[test]
    fn lru_evicts_oldest_by_entry_and_byte_budget() {
        let mut lru = LruState::new(3, 100);
        lru.insert("k1".into(), json!({"v": 1}), 30);
        lru.insert("k2".into(), json!({"v": 2}), 30);
        lru.insert("k3".into(), json!({"v": 3}), 30);
        // Touch k1 so k2 becomes LRU.
        assert!(lru.get("k1").is_some());
        lru.insert("k4".into(), json!({"v": 4}), 30);
        assert!(lru.get("k2").is_none());
        assert!(lru.get("k1").is_some());
        assert!(lru.get("k3").is_some());
        assert!(lru.get("k4").is_some());
        assert!(lru.total_bytes <= 100);
    }

    #[test]
    fn excludes_non_deterministic_divination_kinds() {
        assert!(is_cacheable_legacy_kind("india"));
        assert!(is_cacheable_legacy_kind("bazi"));
        assert!(is_cacheable_legacy_kind("astrology"));
        assert!(!is_cacheable_legacy_kind("geomancy"));
        assert!(!is_cacheable_legacy_kind("lingqijing"));
        assert!(!is_cacheable_legacy_kind("tarot"));
    }
}
