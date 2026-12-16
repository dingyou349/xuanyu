//! The two degree tables used by the reference 3.14 chart details.
use super::{dignity_at, norm, Frame};
use serde_json::{json, Value};

// The classic codes record sex, two light classifications, and optional
// W(ell), F(ortune), I(lame) and A(deep) flags, one code per degree.
const CLASSIC_CODES: &str = include_str!("astro_chart_detail_degree_codes_v314.txt");
type Lilly = (&'static str, &'static str, &'static [u8], &'static [u8], &'static [u8]);
const LILLY: [Lilly; 12] = [
    ("MMMMMMMMFMMMMMMFFFFFFFMMMMMMMM", "DDDBBBBBDDDDDDDDBBBBEEEEBBBBBE", &[6,11,16,23,29], &[], &[19]),
    ("FFFFFMMMMMMFFFFFFMMMMFFFMMMMMM", "DDDBBBBEEEEEBBBEEEEEBBBBBBBBDD", &[5,12,24,25], &[6,7,8,9,10], &[3,15,27]),
    ("FFFFFMMMMMMMMMMMFFFFFFMMMMFFFF", "BBBBDDDBBBBBEEEEBBBBBBDDDDDEEE", &[2,12,17,26,30], &[], &[11]),
    ("MMFFFFFFMMFFMMMMMMMMMMMFFFFMMM", "BBBBBBBBBBBBDDEEEESSBBBBBBBBEE", &[12,17,23,26,30], &[9,10,11,12,13,14,15], &[1,2,3,4,15]),
    ("MMMMMFFFMMMMMMMFFFFFFFFMMMMMMM", "DDDDDDDDDDSSSSSSSSSSEEEEEBBBBB", &[6,13,15,22,23,28], &[18,27,28], &[2,5,7,19]),
    ("FFFFFFFFMMMMFFFFFFFFMMMMMMMMMM", "DDDDDBBBEEBBBBBBSSSSSSEEEEEDDD", &[8,13,16,21,22], &[], &[3,14,20]),
    ("MMMMMFFFFFFFFFFMMMMMFFFFFFFMMM", "BBBBBDDDDDBBBBBBBBDDDBBBBBBEEE", &[1,7,20,30], &[], &[3,15,21]),
    ("MMMMFFFFFFFFFFMMMFFFFFFFFMMMMM", "DDDBBBBBEEEEEEBBBBBBBBSSEEEEED", &[9,10,22,23,27], &[19,28], &[7,18,20]),
    ("MMFFFMMMMMMMFFFFFFFFFFFFMMMMMM", "BBBBBBBBBDDDBBBBBBBSSSSBBBBBBB", &[7,12,15,24,27,30], &[1,7,8,18,19], &[13,20]),
    ("MMMMMMMMMMMFFFFFFFFMMMMMMMMMMM", "DDDDDDDBBBSSSSSBBBBDDDEEEDDDDD", &[7,17,22,24,29], &[26,27,28,29], &[12,13,14,20]),
    ("MMMMMFFFFFFFFFFMMMMMMFFFFMMFFF", "SSSSBBBBBDDDDBBBBBBBBEEEEBBBBB", &[1,12,17,22,24,29], &[18,19], &[7,16,17,20]),
    ("MMMMMMMMMMFFFFFFFFFFMMMFFFFFMM", "DDDDDDBBBBBBDDDDDDBBBBEEEBBBDD", &[4,9,24,27,28], &[], &[13,20]),
];

fn light(code: u8) -> &'static str {
    match code { b'S' => "smoky", b'D' => "dark", b'B' => "bright", b'E' => "void", _ => unreachable!("degree table") }
}

fn quality(lon: f64, classic: bool) -> Value {
    let index = norm(lon).floor() as usize;
    if classic {
        let code = CLASSIC_CODES.split_whitespace().nth(index).expect("360 classic degree codes").as_bytes();
        let tail = &code[3..];
        json!({"sex":if code[0]==b'M' {"masculine"} else {"feminine"}, "lightA":light(code[1]), "lightB":light(code[2]),
            "wells":tail.iter().filter(|&&c|c==b'W').count(), "fortune":tail.iter().filter(|&&c|c==b'F').count(),
            "lame":tail.contains(&b'I'), "deep":tail.contains(&b'A')})
    } else {
        let (sex, lights, deep, lame, fortune) = LILLY[index / 30];
        let d = (index % 30 + 1) as u8;
        json!({"sex":if sex.as_bytes()[index%30]==b'M' {"masculine"} else {"feminine"},
            "lightA":light(lights.as_bytes()[index%30]), "lightB":null,
            "wells":usize::from(deep.contains(&d)), "fortune":usize::from(fortune.contains(&d)),
            "lame":lame.contains(&d), "deep":deep.contains(&d), "school":"lilly"})
    }
}

pub(super) fn calculate(frame: &Frame, params: &Value, natal: &Value, points: &Value) -> Result<Value, String> {
    let classic = params["variant"] == "classic";
    let day = natal["isDiurnal"].as_bool().ok_or("盘面细节缺少昼夜信息")?;
    let dignity = crate::astroextra_engine::DignitySet::new(params, day)?;
    let mut rows = Vec::new();
    for point in points.as_array().ok_or("盘面细节缺少星点")? {
        let lon = point["lon"].as_f64().ok_or("盘面细节缺少星点黄经")?;
        let mut row = quality(lon, classic);
        row["point"] = point["point"].clone();
        row["lon"] = json!(lon);
        rows.push(row);
    }
    let cusps: Vec<_> = frame.cusps.iter().enumerate().map(|(i, &raw)| {
        let lon = norm(raw);
        let sign = (lon / 30.0).floor() as usize;
        let within = lon % 30.0;
        let info = dignity_at(&dignity, params, lon);
        let mut row = quality(lon, classic);
        row["house"] = json!(i+1); row["lon"] = json!(lon);
        row["term"] = info["term"].clone(); row["face"] = info["face"].clone();
        row["duodecimal"] = json!((sign + (within/2.5).floor() as usize)%12);
        row["novenaria"] = json!(([0,9,6,3][sign%4] + (within*3.0/10.0).floor() as usize)%12);
        row["mansion"] = json!(((lon*28.0/360.0).floor() as usize)%28+1);
        row
    }).collect();
    Ok(json!({"points":rows,"cusps":cusps}))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn all_reference_degrees_and_boundaries_match() {
        assert_eq!(CLASSIC_CODES.split_whitespace().count(), 360);
        let fixture: Value = serde_json::from_str(include_str!("../test-data/chart-details-v314.json")).unwrap();
        for case in fixture["degreeFixtures"].as_array().unwrap() {
            let lon = case["lon"].as_f64().unwrap();
            let classic = case["classic"].as_bool().unwrap();
            assert_eq!(quality(lon, classic), case["expected"], "longitude {lon}, classic={classic}");
        }
    }
}
