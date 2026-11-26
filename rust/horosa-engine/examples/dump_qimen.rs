use serde_json::{json, Value};

fn main() {
    let base = json!({
        "date": "1990-01-01",
        "time": "12:00:00",
        "zone": "+08:00",
        "latitude": 0,
        "longitude": 0,
        "options": {"qimenMode": "golden", "qijuMethod": "zhirun"}
    });
    let cases: Vec<(&str, Value)> = vec![
        ("golden", base.clone()),
        (
            "hour",
            json!({
                "date": "1990-01-01", "time": "12:00:00", "zone": "+08:00",
                "latitude": 0, "longitude": 0,
                "options": {"paiPanType": 3, "qijuMethod": "zhirun", "school": "转盘", "timeAlg": 1}
            }),
        ),
        (
            "minute",
            json!({
                "date": "1990-01-01", "time": "12:00:00", "zone": "+08:00",
                "latitude": 0, "longitude": 0,
                "options": {"paiPanType": 4, "qijuMethod": "zhirun", "school": "转盘", "timeAlg": 1}
            }),
        ),
        (
            "year",
            json!({
                "date": "1990-01-01", "time": "12:00:00", "zone": "+08:00",
                "latitude": 0, "longitude": 0,
                "options": {"paiPanType": 0, "qijuMethod": "zhirun", "school": "转盘", "timeAlg": 1}
            }),
        ),
    ];
    for (name, params) in cases {
        match horosa_engine::calculate_contract("qimen", name, params) {
            Ok(v) => {
                let path = format!("/tmp/qimen-{name}.json");
                std::fs::write(&path, serde_json::to_string_pretty(&v).unwrap()).unwrap();
                println!("{name}: ok -> {path}");
            }
            Err(e) => println!("{name}: ERR {e}"),
        }
    }
}
