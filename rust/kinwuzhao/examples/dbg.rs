//! 调试探针（不是交付物）：打印单例的中间结果，便于定位残差。
use serde_json::json;

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let what = args.get(1).map(|x| x.as_str()).unwrap_or("shensha");
    match what {
        "shensha" => {
            let ss = kinwuzhao::classics::shensha(
                11, "己巳", "丙子", "丙寅", "甲午", "冬", "", "",
            );
            println!("{}", serde_json::to_string_pretty(&ss).unwrap());
        }
        "pan" => {
            let params = json!({
                "date": "1990-01-01", "time": "12:00:00", "zone": "+08:00",
                "latitude": 39.9, "longitude": 116.4, "gender": "male",
                "hsys": 0, "zodiacal": 0
            });
            let r = kinwuzhao::srv::pan(&params, None).unwrap();
            println!("{}", serde_json::to_string_pretty(&r["classic"]["shensha"]).unwrap());
        }
        _ => println!("unknown"),
    }
}
