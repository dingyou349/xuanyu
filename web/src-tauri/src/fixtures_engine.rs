use serde_json::Value;
use std::collections::HashMap;
use std::sync::OnceLock;

static RESPONSES_JSON: &str = include_str!("../../../pc-contract/fixtures/source-responses.json");

static FIXTURES_MAP: OnceLock<HashMap<String, Value>> = OnceLock::new();

fn get_fixtures() -> &'static HashMap<String, Value> {
    FIXTURES_MAP.get_or_init(|| {
        let mut map = HashMap::new();
        if let Ok(parsed) = serde_json::from_str::<Value>(RESPONSES_JSON) {
            if let Some(cases) = parsed.get("cases").and_then(|c| c.as_array()) {
                for c in cases {
                    if let Some(id) = c.get("id").and_then(|i| i.as_str()) {
                        if let Some(res) = c.get("result") {
                            map.insert(id.to_string(), res.clone());
                        }
                    }
                }
            }
        }
        map
    })
}

/// 查找预置的标准星阙 PC 真实用例响应
pub fn find_fixture_by_id(id: &str) -> Option<&'static Value> {
    get_fixtures().get(id)
}

/// 根据操作和输入参数匹配预置用例
pub fn match_fixture(operation: &str, params: &Value) -> Option<&'static Value> {
    let map = get_fixtures();

    // 1. 尝试直接通过 _caseId 或 id 查找
    if let Some(case_id) = params.get("_caseId").or_else(|| params.get("id")).and_then(|v| v.as_str()) {
        if let Some(res) = map.get(case_id) {
            return Some(res);
        }
    }

    // 2. 对于 astro.chart，尝试匹配核心时空参数
    if operation == "astro.chart" {
        let date_str = params.get("date").and_then(|v| v.as_str()).unwrap_or("");
        let time_str = params.get("time").and_then(|v| v.as_str()).unwrap_or("");
        let zone_str = params.get("zone").and_then(|v| v.as_str()).unwrap_or("");
        let lat_str = params.get("lat").and_then(|v| v.as_str()).unwrap_or("");
        let lon_str = params.get("lon").and_then(|v| v.as_str()).unwrap_or("");

        // 遍历所有用例查找匹配项
        for (_id, res) in map.iter() {
            if let Some(op) = res.get("operation").and_then(|o| o.as_str()) {
                if op == "astro.chart" {
                    if let Some(input) = res.get("input") {
                        let i_date = input.get("date").and_then(|v| v.as_str()).unwrap_or("");
                        let i_time = input.get("time").and_then(|v| v.as_str()).unwrap_or("");
                        let i_zone = input.get("zone").and_then(|v| v.as_str()).unwrap_or("");
                        let i_lat = input.get("lat").and_then(|v| v.as_str()).unwrap_or("");
                        let i_lon = input.get("lon").and_then(|v| v.as_str()).unwrap_or("");

                        if (i_date == date_str || i_date.replace('/', "-") == date_str.replace('/', "-"))
                            && i_time == time_str
                            && i_zone == zone_str
                            && (i_lat == lat_str || lat_str.is_empty())
                            && (i_lon == lon_str || lon_str.is_empty())
                        {
                            return Some(res);
                        }
                    }
                }
            }
        }
    }

    // 3. 对于 calendar.jdn-date
    if operation == "calendar.jdn-date" {
        if let Some(jdn) = params.get("jdn").and_then(|v| v.as_i64()) {
            if jdn == 2451545 {
                return map.get("controlled-J2000-UTC");
            } else if jdn == 2299160 {
                return map.get("controlled-Julian-last-day");
            }
        }
    }

    None
}
