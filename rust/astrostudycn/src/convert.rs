//! 旧 Spring BFF 入参整形：与 `rust/xuanyu-engine/src/contract/mod.rs::java_args` 同一口径。
//!
//! 旧 Java 端的经纬度参数是 `"39n54"` / `"116e24"`（度+方向+分）字符串，不是十进制度；
//! 直接把 JSON 浮点传给 `bazi_calendar` 会得到不同的真太阳时（分钟取整不同）。
//! 本模块只做这一层纯整形，不做任何数值加工。

use serde_json::{json, Map, Value};

/// 十进制度 → 旧 Java 的「度+方向+两位分」字符串（四舍五入到分）。
pub fn direction(value: f64, is_lat: bool) -> String {
    let minutes = (value.abs() * 60.0).round() as i64;
    let suffix = if is_lat {
        if value < 0.0 {
            "s"
        } else {
            "n"
        }
    } else if value < 0.0 {
        "w"
    } else {
        "e"
    };
    format!("{}{}{:02}", minutes / 60, suffix, minutes % 60)
}

/// 旧 Spring params 字典 → 本 crate 内部入参：
/// `date/time/zone` 原样、`lat/lon` 转方向串、`gender` 转 bool、`hsys/zodiacal` 取整、`ad=1`，
/// 并把 `options` 平铺到顶层（平铺在最后，旧核心的 options 覆盖同名顶层字段）。
pub fn to_legacy_args(params: &Value) -> Value {
    let empty = Map::new();
    let src = params.as_object().unwrap_or(&empty);
    let lat = src
        .get("latitude")
        .or_else(|| src.get("lat"))
        .and_then(Value::as_f64)
        .unwrap_or(0.0);
    let lon = src
        .get("longitude")
        .or_else(|| src.get("lon"))
        .and_then(Value::as_f64)
        .unwrap_or(0.0);
    let mut args = Map::new();
    for key in ["date", "time", "zone"] {
        args.insert(key.to_string(), src.get(key).cloned().unwrap_or(Value::Null));
    }
    args.insert("lat".into(), json!(direction(lat, true)));
    args.insert("lon".into(), json!(direction(lon, false)));
    args.insert(
        "gender".into(),
        json!(src.get("gender").and_then(Value::as_str) == Some("male")),
    );
    args.insert(
        "hsys".into(),
        json!(src.get("hsys").and_then(Value::as_i64).unwrap_or(0)),
    );
    args.insert(
        "zodiacal".into(),
        json!(src.get("zodiacal").and_then(Value::as_i64).unwrap_or(0)),
    );
    args.insert("ad".into(), json!(1));
    if let Some(Value::Object(options)) = src.get("options") {
        for (key, value) in options {
            args.insert(key.clone(), value.clone());
        }
    }
    Value::Object(args)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn direction_matches_java_args() {
        assert_eq!(direction(39.9, true), "39n54");
        assert_eq!(direction(116.4, false), "116e24");
        assert_eq!(direction(-33.87, true), "33s52");
        assert_eq!(direction(-70.65, false), "70w39");
    }

    #[test]
    fn args_flat_and_options_win() {
        let params = json!({
            "date": "1990-01-01", "time": "12:00:00", "zone": "+08:00",
            "latitude": 39.9, "longitude": 116.4, "gender": "male", "hsys": 0, "zodiacal": 0,
            "options": { "timeAlg": 0, "after23NewDay": false }
        });
        let args = to_legacy_args(&params);
        assert_eq!(args["lat"], json!("39n54"));
        assert_eq!(args["lon"], json!("116e24"));
        assert_eq!(args["gender"], json!(true));
        assert_eq!(args["ad"], json!(1));
        assert_eq!(args["timeAlg"], json!(0));
        assert_eq!(args["after23NewDay"], json!(false));
    }
}
