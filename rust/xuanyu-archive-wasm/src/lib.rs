//! 玄语中国玄学史 Rust WASM 列式查询引擎入口（纯 Rust，零 libc 依赖）

mod celestial;
mod events;
mod reader;

use celestial::CelestialStore;
use events::EventsStore;
use serde_json::Value;
use std::alloc::{alloc as std_alloc, dealloc as std_dealloc, Layout};
use std::cell::RefCell;

struct EngineState {
    celestial: Option<CelestialStore>,
    events: Option<EventsStore>,
    result_buf: Vec<u8>,
    error_buf: Vec<u8>,
}

impl EngineState {
    fn new() -> Self {
        Self {
            celestial: None,
            events: None,
            result_buf: Vec::new(),
            error_buf: Vec::new(),
        }
    }

    fn set_result(&mut self, s: String) -> u32 {
        self.error_buf.clear();
        self.result_buf = s.into_bytes();
        self.result_buf.len() as u32
    }

    fn set_error(&mut self, msg: String) -> u32 {
        self.result_buf.clear();
        self.error_buf = msg.into_bytes();
        0
    }
}

thread_local! {
    static STATE: RefCell<EngineState> = RefCell::new(EngineState::new());
}

#[no_mangle]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    let size = len.max(1);
    let layout = Layout::from_size_align(size, 8).unwrap();
    unsafe { std_alloc(layout) }
}

#[no_mangle]
pub extern "C" fn dealloc(ptr: *mut u8, len: usize) {
    if ptr.is_null() {
        return;
    }
    let size = len.max(1);
    let layout = Layout::from_size_align(size, 8).unwrap();
    unsafe { std_dealloc(ptr, layout) }
}

#[no_mangle]
pub extern "C" fn result_ptr() -> *const u8 {
    STATE.with(|s| s.borrow().result_buf.as_ptr())
}

#[no_mangle]
pub extern "C" fn result_len() -> u32 {
    STATE.with(|s| s.borrow().result_buf.len() as u32)
}

#[no_mangle]
pub extern "C" fn error_ptr() -> *const u8 {
    STATE.with(|s| s.borrow().error_buf.as_ptr())
}

#[no_mangle]
pub extern "C" fn error_len() -> u32 {
    STATE.with(|s| s.borrow().error_buf.len() as u32)
}

#[no_mangle]
pub extern "C" fn load_celestial(ptr: *const u8, len: usize) -> u32 {
    let bytes = unsafe { std::slice::from_raw_parts(ptr, len) };
    STATE.with(|s| {
        let mut st = s.borrow_mut();
        match CelestialStore::from_bytes(bytes) {
            Ok(store) => {
                let count = store.count as u32;
                st.celestial = Some(store);
                st.error_buf.clear();
                count
            }
            Err(err) => st.set_error(err),
        }
    })
}

#[no_mangle]
pub extern "C" fn load_events(ptr: *const u8, len: usize) -> u32 {
    let bytes = unsafe { std::slice::from_raw_parts(ptr, len) };
    STATE.with(|s| {
        let mut st = s.borrow_mut();
        match EventsStore::from_bytes(bytes) {
            Ok(store) => {
                let count = store.count as u32;
                st.events = Some(store);
                st.error_buf.clear();
                count
            }
            Err(err) => st.set_error(err),
        }
    })
}

fn dispatch_query(st: &EngineState, action: &str, payload: &Value) -> Result<String, String> {
    match action {
        "celestial" => {
            let cel = st.celestial.as_ref().ok_or("celestial index not loaded")?;
            Ok(cel.handle_celestial(payload))
        }
        "celestial_event" | "celestial-event" => {
            let cel = st.celestial.as_ref().ok_or("celestial index not loaded")?;
            cel.handle_celestial_event(payload)
        }
        "microchronology" => {
            let cel = st.celestial.as_ref().ok_or("celestial index not loaded")?;
            Ok(cel.handle_microchronology(payload))
        }
        "celestial_term_profile" => {
            let cel = st.celestial.as_ref().ok_or("celestial index not loaded")?;
            Ok(cel.handle_term_profile(payload))
        }
        "events" => {
            let ev = st.events.as_ref().ok_or("events index not loaded")?;
            Ok(ev.handle_events(payload))
        }
        "event" => {
            let ev = st.events.as_ref().ok_or("events index not loaded")?;
            ev.handle_event(payload)
        }
        "facets" => {
            let ev = st.events.as_ref().ok_or("events index not loaded")?;
            Ok(ev.handle_facets(payload))
        }
        "events_meta_core" => {
            let ev = st.events.as_ref().ok_or("events index not loaded")?;
            Ok(ev.handle_events_meta_core(payload))
        }
        "search_index" => {
            let mut queries: Vec<String> = Vec::new();
            if let Some(arr) = payload.get("queries").and_then(|v| v.as_array()) {
                for item in arr {
                    if let Some(s) = item.as_str() {
                        let t = s.trim().to_lowercase();
                        if !t.is_empty() && !queries.contains(&t) {
                            queries.push(t);
                        }
                    }
                }
            }
            let ev_limit = payload.get("event_limit").and_then(|v| v.as_u64()).unwrap_or(15) as usize;
            let cel_limit = payload.get("celestial_limit").and_then(|v| v.as_u64()).unwrap_or(10) as usize;
            let ev_hits = st
                .events
                .as_ref()
                .map(|ev| ev.search_hits(&queries, ev_limit))
                .unwrap_or_default();
            let cel_hits = st
                .celestial
                .as_ref()
                .map(|cel| cel.search_hits(&queries, cel_limit))
                .unwrap_or_default();
            Ok(format!(
                "{{\"events\":[{}],\"celestial\":[{}]}}",
                ev_hits.join(","),
                cel_hits.join(",")
            ))
        }
        _ => Err(format!("unknown wasm action: {action}")),
    }
}

#[no_mangle]
pub extern "C" fn query_json(
    action_ptr: *const u8,
    action_len: usize,
    payload_ptr: *const u8,
    payload_len: usize,
) -> u32 {
    let action_bytes = unsafe { std::slice::from_raw_parts(action_ptr, action_len) };
    let payload_bytes = unsafe { std::slice::from_raw_parts(payload_ptr, payload_len) };
    let action = match std::str::from_utf8(action_bytes) {
        Ok(s) => s,
        Err(e) => return STATE.with(|s| s.borrow_mut().set_error(format!("bad action utf8: {e}"))),
    };
    let payload: Value = if payload_bytes.is_empty() {
        Value::Object(serde_json::Map::new())
    } else {
        match serde_json::from_slice(payload_bytes) {
            Ok(v) => v,
            Err(e) => return STATE.with(|s| s.borrow_mut().set_error(format!("bad payload json: {e}"))),
        }
    };

    STATE.with(|s| {
        let mut st = s.borrow_mut();
        let res = dispatch_query(&st, action, &payload);
        match res {
            Ok(json_out) => st.set_result(json_out),
            Err(err) => st.set_error(err),
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    fn bin_path(name: &str) -> PathBuf {
        PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join("..")
            .join("web")
            .join("public")
            .join("data")
            .join("xuanshi")
            .join("bin")
            .join(name)
    }

    #[test]
    fn celestial_bin_parity_with_27k_contract() {
        let bytes = std::fs::read(bin_path("celestial.xybin")).expect("celestial.xybin missing");
        let store = CelestialStore::from_bytes(&bytes).expect("parse celestial.xybin");
        assert_eq!(store.count, 27196);

        let all_res: Value = serde_json::from_str(&store.handle_celestial(&serde_json::json!({
            "page": 1, "page_size": 20
        }))).unwrap();
        assert_eq!(all_res["total"], 27196);
        assert_eq!(all_res["global_summary"]["with_year"], 24414);
        assert_eq!(all_res["global_summary"]["has_crosswalk"], 9350);
        assert_eq!(all_res["global_summary"]["matrix_rows"].as_array().unwrap().len(), 21);

        let cw: Value = serde_json::from_str(&store.handle_celestial(&serde_json::json!({
            "has_crosswalk": "1", "page_size": 10
        }))).unwrap();
        assert_eq!(cw["total"], 9350);

        let micro_all: Value = serde_json::from_str(&store.handle_microchronology(&serde_json::json!({
            "limit": 300
        }))).unwrap();
        assert_eq!(micro_all["summary"]["total"], 27196);
        assert_eq!(micro_all["events"].as_array().unwrap().len(), 300);

        let micro_eclipse: Value = serde_json::from_str(&store.handle_microchronology(&serde_json::json!({
            "omen_type": "日食", "limit": 300
        }))).unwrap();
        assert_eq!(micro_eclipse["summary"]["total"], 899);
        assert_eq!(micro_eclipse["summary"]["with_year"], 740);
    }

    #[test]
    fn events_bin_parity_with_7921_contract() {
        let bytes = std::fs::read(bin_path("events.xybin")).expect("events.xybin missing");
        let store = EventsStore::from_bytes(&bytes).expect("parse events.xybin");
        assert_eq!(store.count, 7921);

        let facets: Value = serde_json::from_str(&store.handle_facets(&serde_json::json!({
            "tradition": "正史"
        }))).unwrap();
        assert_eq!(facets["total_matched"], 1666);
        assert_eq!(facets["traditions"][0]["count"], 1666);
        assert_eq!(facets["traditions"][1]["count"], 6255);

        let meta: Value = serde_json::from_str(&store.handle_events_meta_core(&serde_json::json!({
            "tradition": "正史"
        }))).unwrap();
        assert_eq!(meta["stats"]["total"], 1666);
        assert_eq!(meta["stats"]["translated"], 1662);
    }
}
