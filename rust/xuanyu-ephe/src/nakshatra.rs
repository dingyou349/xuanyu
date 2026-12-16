//! v3.12 shared 27/28 nakshatra names and exact-boundary convention.
use serde_json::{json, Value};

const NAMES: [(&str, &str); 27] = [
    ("Ashwini", "Ketu"), ("Bharani", "Venus"), ("Krittika", "Sun"),
    ("Rohini", "Moon"), ("Mrigashira", "Mars"), ("Ardra", "Rahu"),
    ("Punarvasu", "Jupiter"), ("Pushya", "Saturn"), ("Ashlesha", "Mercury"),
    ("Magha", "Ketu"), ("Purva Phalguni", "Venus"), ("Uttara Phalguni", "Sun"),
    ("Hasta", "Moon"), ("Chitra", "Mars"), ("Swati", "Rahu"),
    ("Vishakha", "Jupiter"), ("Anuradha", "Saturn"), ("Jyeshtha", "Mercury"),
    ("Mula", "Ketu"), ("Purva Ashadha", "Venus"), ("Uttara Ashadha", "Sun"),
    ("Shravana", "Moon"), ("Dhanishta", "Mars"), ("Shatabhisha", "Rahu"),
    ("Purva Bhadrapada", "Jupiter"), ("Uttara Bhadrapada", "Saturn"), ("Revati", "Mercury"),
];
const LABELS: [&str; 27] = [
    "娄", "胃", "昴", "毕", "觜", "参", "井", "鬼", "柳", "星", "张", "翼", "轸", "角",
    "亢", "氐", "房", "心", "尾", "箕", "斗", "女", "虚", "危", "室", "壁", "奎",
];

pub fn from_longitude(longitude: f64) -> Value {
    let value = longitude.rem_euclid(360.0);
    let span = 360.0 / 27.0;
    let index = (value / span + 1e-9).floor().clamp(0.0, 26.0) as usize;
    let progress = ((value - index as f64 * span) / span).clamp(0.0, 1.0);
    let pada = (progress / 0.25 + 1e-9).floor().clamp(0.0, 3.0) as usize + 1;
    let (name, lord) = NAMES[index];
    let label = LABELS[index];
    let abhijit = (276.0 + 40.0 / 60.0..280.0 + 53.0 / 60.0 + 20.0 / 3600.0).contains(&value);
    json!({"index": index + 1, "name": name, "label": label, "lord": lord,
        "pada": pada, "progress": progress, "remainingRatio": 1.0 - progress,
        "isAbhijit": abhijit, "nak28Index": if abhijit {22} else if index < 21 {index + 1} else {index + 2},
        "nak28Name": if abhijit {"Abhijit"} else {name}, "nak28Label": if abhijit {"牛"} else {label}})
}
