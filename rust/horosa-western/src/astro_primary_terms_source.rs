//! Direct port of original astrostudy/pd_engine.py::term_boundaries,
//! flatlib/dignities/tables.py TETRABIBLOS_TERMS and LILLY_TERMS.
//! 60 boundaries per table, three source variants. No synthetic cut points.
use super::Point;
pub(crate) const SIGNS: [&str; 12] = [
    "Aries",
    "Taurus",
    "Gemini",
    "Cancer",
    "Leo",
    "Virgo",
    "Libra",
    "Scorpio",
    "Sagittarius",
    "Capricorn",
    "Aquarius",
    "Pisces",
];
const VARIANT_0: [(&str, usize, f64); 60] = [
    ("Jupiter", 0, 0.0),
    ("Venus", 0, 6.0),
    ("Mercury", 0, 12.0),
    ("Mars", 0, 20.0),
    ("Saturn", 0, 25.0),
    ("Venus", 1, 30.0),
    ("Mercury", 1, 38.0),
    ("Jupiter", 1, 44.0),
    ("Saturn", 1, 52.0),
    ("Mars", 1, 57.0),
    ("Mercury", 2, 60.0),
    ("Jupiter", 2, 66.0),
    ("Venus", 2, 72.0),
    ("Mars", 2, 77.0),
    ("Saturn", 2, 84.0),
    ("Mars", 3, 90.0),
    ("Venus", 3, 97.0),
    ("Mercury", 3, 103.0),
    ("Jupiter", 3, 109.0),
    ("Saturn", 3, 116.0),
    ("Jupiter", 4, 120.0),
    ("Venus", 4, 126.0),
    ("Saturn", 4, 131.0),
    ("Mercury", 4, 138.0),
    ("Mars", 4, 144.0),
    ("Mercury", 5, 150.0),
    ("Venus", 5, 157.0),
    ("Jupiter", 5, 167.0),
    ("Mars", 5, 171.0),
    ("Saturn", 5, 178.0),
    ("Saturn", 6, 180.0),
    ("Mercury", 6, 186.0),
    ("Jupiter", 6, 194.0),
    ("Venus", 6, 201.0),
    ("Mars", 6, 208.0),
    ("Mars", 7, 210.0),
    ("Venus", 7, 217.0),
    ("Mercury", 7, 221.0),
    ("Jupiter", 7, 229.0),
    ("Saturn", 7, 234.0),
    ("Jupiter", 8, 240.0),
    ("Venus", 8, 252.0),
    ("Mercury", 8, 257.0),
    ("Saturn", 8, 261.0),
    ("Mars", 8, 266.0),
    ("Mercury", 9, 270.0),
    ("Jupiter", 9, 277.0),
    ("Venus", 9, 284.0),
    ("Saturn", 9, 292.0),
    ("Mars", 9, 296.0),
    ("Mercury", 10, 300.0),
    ("Venus", 10, 307.0),
    ("Jupiter", 10, 313.0),
    ("Mars", 10, 320.0),
    ("Saturn", 10, 325.0),
    ("Venus", 11, 330.0),
    ("Jupiter", 11, 342.0),
    ("Mercury", 11, 346.0),
    ("Mars", 11, 349.0),
    ("Saturn", 11, 358.0),
];
const VARIANT_1: [(&str, usize, f64); 60] = [
    ("Jupiter", 0, 0.0),
    ("Venus", 0, 6.0),
    ("Mercury", 0, 14.0),
    ("Mars", 0, 21.0),
    ("Saturn", 0, 26.0),
    ("Venus", 1, 30.0),
    ("Mercury", 1, 38.0),
    ("Jupiter", 1, 45.0),
    ("Saturn", 1, 52.0),
    ("Mars", 1, 54.0),
    ("Mercury", 2, 60.0),
    ("Jupiter", 2, 67.0),
    ("Venus", 2, 73.0),
    ("Mars", 2, 80.0),
    ("Saturn", 2, 86.0),
    ("Mars", 3, 90.0),
    ("Jupiter", 3, 96.0),
    ("Mercury", 3, 103.0),
    ("Venus", 3, 110.0),
    ("Saturn", 3, 117.0),
    ("Jupiter", 4, 120.0),
    ("Mercury", 4, 126.0),
    ("Saturn", 4, 133.0),
    ("Venus", 4, 139.0),
    ("Mars", 4, 145.0),
    ("Mercury", 5, 150.0),
    ("Venus", 5, 157.0),
    ("Jupiter", 5, 163.0),
    ("Saturn", 5, 168.0),
    ("Mars", 5, 174.0),
    ("Saturn", 6, 180.0),
    ("Venus", 6, 186.0),
    ("Mercury", 6, 191.0),
    ("Jupiter", 6, 196.0),
    ("Mars", 6, 204.0),
    ("Mars", 7, 210.0),
    ("Venus", 7, 216.0),
    ("Jupiter", 7, 223.0),
    ("Mercury", 7, 231.0),
    ("Saturn", 7, 237.0),
    ("Jupiter", 8, 240.0),
    ("Venus", 8, 248.0),
    ("Mercury", 8, 254.0),
    ("Saturn", 8, 259.0),
    ("Mars", 8, 265.0),
    ("Venus", 9, 270.0),
    ("Mercury", 9, 276.0),
    ("Jupiter", 9, 282.0),
    ("Saturn", 9, 289.0),
    ("Mars", 9, 295.0),
    ("Saturn", 10, 300.0),
    ("Mercury", 10, 306.0),
    ("Venus", 10, 312.0),
    ("Jupiter", 10, 320.0),
    ("Mars", 10, 325.0),
    ("Venus", 11, 330.0),
    ("Jupiter", 11, 338.0),
    ("Mercury", 11, 344.0),
    ("Mars", 11, 350.0),
    ("Saturn", 11, 355.0),
];
const VARIANT_2: [(&str, usize, f64); 60] = [
    ("Jupiter", 0, 0.0),
    ("Venus", 0, 6.0),
    ("Mercury", 0, 14.0),
    ("Mars", 0, 21.0),
    ("Saturn", 0, 26.0),
    ("Venus", 1, 30.0),
    ("Mercury", 1, 38.0),
    ("Jupiter", 1, 45.0),
    ("Saturn", 1, 52.0),
    ("Mars", 1, 56.0),
    ("Mercury", 2, 60.0),
    ("Jupiter", 2, 67.0),
    ("Venus", 2, 74.0),
    ("Saturn", 2, 81.0),
    ("Mars", 2, 85.0),
    ("Mars", 3, 90.0),
    ("Jupiter", 3, 96.0),
    ("Mercury", 3, 103.0),
    ("Venus", 3, 110.0),
    ("Saturn", 3, 117.0),
    ("Saturn", 4, 120.0),
    ("Mercury", 4, 126.0),
    ("Venus", 4, 133.0),
    ("Jupiter", 4, 139.0),
    ("Mars", 4, 145.0),
    ("Mercury", 5, 150.0),
    ("Venus", 5, 157.0),
    ("Jupiter", 5, 163.0),
    ("Saturn", 5, 168.0),
    ("Mars", 5, 174.0),
    ("Saturn", 6, 180.0),
    ("Venus", 6, 186.0),
    ("Jupiter", 6, 191.0),
    ("Mercury", 6, 199.0),
    ("Mars", 6, 204.0),
    ("Mars", 7, 210.0),
    ("Jupiter", 7, 216.0),
    ("Venus", 7, 224.0),
    ("Mercury", 7, 231.0),
    ("Saturn", 7, 237.0),
    ("Jupiter", 8, 240.0),
    ("Venus", 8, 248.0),
    ("Mercury", 8, 254.0),
    ("Saturn", 8, 259.0),
    ("Mars", 8, 265.0),
    ("Venus", 9, 270.0),
    ("Mercury", 9, 276.0),
    ("Jupiter", 9, 282.0),
    ("Mars", 9, 289.0),
    ("Saturn", 9, 295.0),
    ("Saturn", 10, 300.0),
    ("Mercury", 10, 306.0),
    ("Venus", 10, 312.0),
    ("Jupiter", 10, 320.0),
    ("Mars", 10, 325.0),
    ("Venus", 11, 330.0),
    ("Jupiter", 11, 338.0),
    ("Mercury", 11, 344.0),
    ("Mars", 11, 350.0),
    ("Saturn", 11, 355.0),
];
pub(crate) fn term_boundaries(
    variant: i64,
) -> Result<Vec<(&'static str, &'static str, f64)>, String> {
    let table = match variant {
        0 => &VARIANT_0,
        1 => &VARIANT_1,
        2 => &VARIANT_2,
        _ => {
            return Err(format!(
                "界表 {variant} 尚未实现请求级自定义表，拒绝回落埃及界"
            ))
        }
    };
    Ok(table
        .iter()
        .map(|(ruler, sign, lon)| (*ruler, SIGNS[*sign], *lon))
        .collect())
}
#[allow(dead_code)]
pub(super) fn source_term_points(variant: i64) -> Result<Vec<Point>, String> {
    let table = match variant {
        0 => &VARIANT_0,
        1 => &VARIANT_1,
        2 => &VARIANT_2,
        _ => {
            return Err(format!(
                "界表 {variant} 尚未实现请求级自定义表，拒绝回落埃及界"
            ))
        }
    };
    Ok(table
        .iter()
        .map(|(ruler, sign, lon)| Point {
            name: format!("T_{ruler}_{}", SIGNS[*sign]),
            body: ruler.to_string(),
            lon: *lon,
            lat: 0.0,
            is_angle: false,
        })
        .collect())
}

// PerChart.push_request_terms + pd_engine.term_boundaries(3/4):
// never substitute the Egyptian table when a selected request-level table is invalid.
pub(crate) fn request_term_boundaries(
    variant: i64, q: &serde_json::Value, is_diurnal: bool,
) -> Result<Vec<(&'static str, &'static str, f64)>, String> {
    if (0..=2).contains(&variant) {
        let mut bounds = term_boundaries(variant)?;
        let truthy = |key: &str| matches!(q[key].as_bool(), Some(true))
            || q[key].as_i64() == Some(1) || matches!(q[key].as_str(),Some("1"|"true"));
        if variant == 1 && truthy("leoBoundFirst") {
            for (star, sign, lon) in &mut bounds {
                if *sign == "Leo" && (*lon - 120.0).abs() < 1e-9 { *star = "Saturn"; }
                if *sign == "Leo" && (*lon - 133.0).abs() < 1e-9 { *star = "Jupiter"; }
            }
        }
        if variant == 2 && truthy("geminiBoundEmended") {
            for (star, sign, lon) in &mut bounds {
                if *sign == "Gemini" && (*lon - 81.0).abs() < 1e-9 { *star = "Mars"; }
                if *sign == "Gemini" && (*lon - 85.0).abs() < 1e-9 { *star = "Saturn"; }
            }
        }
        return Ok(bounds);
    }
    if variant == 3 {
        // Original perchart.py G15: only Aries has an independent source;
        // other signs follow element order, widths 8/7/6/5/4. Night swaps
        // Saturn and Mercury. Keep its "推演慎用" status visible in the UI.
        const ORDER: [[&str; 5]; 4] = [
            ["Jupiter", "Venus", "Saturn", "Mercury", "Mars"],
            ["Venus", "Saturn", "Mercury", "Mars", "Jupiter"],
            ["Saturn", "Mercury", "Mars", "Jupiter", "Venus"],
            ["Mercury", "Venus", "Saturn", "Mars", "Jupiter"],
        ];
        let mut out = Vec::with_capacity(60);
        for (i, sign) in SIGNS.iter().enumerate() {
            let mut row = ORDER[i % 4];
            if !is_diurnal {
                for star in &mut row {
                    *star = match *star {
                        "Saturn" => "Mercury",
                        "Mercury" => "Saturn",
                        other => other,
                    };
                }
            }
            let mut start = i as f64 * 30.0;
            for (star, width) in row.into_iter().zip([8., 7., 6., 5., 4.]) {
                out.push((star, *sign, start));
                start += width;
            }
        }
        return Ok(out);
    }
    if variant == 4 {
        let day = q.get("customTermsDay").and_then(|v| v.as_array())
            .ok_or("自定义界表缺少原版12宫昼表，拒绝回落埃及界")?;
        // PerChart: missing night table means day/night share the day table.
        let selected = if is_diurnal || q.get("customTermsNight").is_none()
            || q["customTermsNight"].is_null() { day }
            else { q["customTermsNight"].as_array()
                .ok_or("自定义界表夜表格式无效")? };
        // Windows first builds the entire daytime table before it can select
        // the nighttime table. Fail closed if the daytime source is corrupt,
        // even for a night nativity with an otherwise valid night table.
        if !is_diurnal && !std::ptr::eq(day, selected) {
            request_term_boundaries(4,
                &serde_json::json!({"customTermsDay":day}), true)?;
        }
        if selected.len() != 12 { return Err("自定义界表必须完整提供12星座".into()); }
        let mut out = Vec::with_capacity(60);
        for (i, row) in selected.iter().enumerate() {
            let cells = row.as_array().ok_or("自定义界表每星座必须包含五界")?;
            if cells.len() != 5 { return Err(format!("{} 自定义界表必须恰有五界", SIGNS[i])); }
            let mut accum = 0.0;
            for cell in cells {
                let pair = cell.as_array().filter(|p| p.len() >= 2)
                    .ok_or("自定义界表单元必须是[星,宽度]")?;
                let name = pair[0].as_str().unwrap_or("").trim().to_ascii_lowercase();
                let star = match name.as_str() {
                    "sun" => "Sun", "moon" => "Moon", "mercury" => "Mercury",
                    "venus" => "Venus", "mars" => "Mars",
                    "jupiter" => "Jupiter", "saturn" => "Saturn",
                    _ => return Err(format!("{} 自定义界星名 {} 无效", SIGNS[i], name)),
                };
                let width = pair[1].as_f64().or_else(|| pair[1].as_str()
                    .and_then(|s| s.parse::<f64>().ok())).ok_or("自定义界宽度无效")?;
                if !width.is_finite() || width <= 0.0 {
                    return Err("自定义界宽度必须是有限正数".into());
                }
                out.push((star, SIGNS[i], i as f64 * 30.0 + accum));
                accum += width;
            }
            if (accum - 30.0).abs() > 1e-9 {
                return Err(format!("{} 自定义界宽度合计必须30度", SIGNS[i]));
            }
        }
        return Ok(out);
    }
    Err(format!("未知原版界表 {variant}，拒绝使用假定埃及界"))
}

/// TermDirection._buildTerms uses the fixed public tables for variants 0–2;
/// only variants 3/4 use the request-scoped, sect-dependent terms table.
pub(crate) fn term_direction_boundaries(
    variant: i64, q: &serde_json::Value, is_diurnal: bool,
) -> Result<Vec<(&'static str, &'static str, f64)>, String> {
    if (0..=2).contains(&variant) {
        term_boundaries(variant)
    } else {
        request_term_boundaries(variant, q, is_diurnal)
    }
}

/// The active PerChart dignity table honors amendments and uses the source
/// fallbacks for malformed custom tables: Egyptian for an invalid day table,
/// otherwise the valid day table when the optional night table is invalid.
pub(super) fn active_term_boundaries(
    variant: i64, q: &serde_json::Value, is_diurnal: bool,
) -> Result<Vec<(&'static str, &'static str, f64)>, String> {
    if variant != 4 { return request_term_boundaries(variant, q, is_diurnal); }
    let day_request = serde_json::json!({"customTermsDay":q["customTermsDay"]});
    match request_term_boundaries(4, &day_request, true) {
        Err(_) => term_boundaries(0),
        Ok(day) if is_diurnal || q["customTermsNight"].is_null() => Ok(day),
        Ok(day) => {
            let night_request = serde_json::json!({"customTermsDay":q["customTermsNight"]});
            Ok(request_term_boundaries(4, &night_request, true).unwrap_or(day))
        }
    }
}

/// PerPredict's aspect-event kernels use pd_engine.term_boundaries, whose
/// first three variants are the fixed public tables, without amendments.
pub(super) fn event_term_points(
    variant: i64, q: &serde_json::Value, is_diurnal: bool,
) -> Result<Vec<Point>, String> {
    let bounds = if (0..=2).contains(&variant) {
        term_boundaries(variant)?
    } else { active_term_boundaries(variant, q, is_diurnal)? };
    Ok(bounds.into_iter().map(|(ruler, sign, lon)| Point {
        name: format!("T_{ruler}_{sign}"), body: ruler.to_string(), lon,
        lat: 0.0, is_angle: false,
    }).collect())
}
pub(super) fn request_term_points(
    variant: i64, q: &serde_json::Value, is_diurnal: bool,
) -> Result<Vec<Point>, String> {
    Ok(request_term_boundaries(variant, q, is_diurnal)?
        .into_iter().map(|(ruler, sign, lon)| Point {
            name: format!("T_{ruler}_{sign}"),
            body: ruler.to_string(), lon, lat: 0.0, is_angle: false,
        }).collect())
}
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn chaldean_day_night_matches_original_perchart_g15() {
        let empty = serde_json::json!({});
        let day = request_term_boundaries(3, &empty, true).unwrap();
        let night = request_term_boundaries(3, &empty, false).unwrap();
        assert_eq!(day.len(), 60);
        assert_eq!(night.len(), 60);
        assert_eq!(day[..5], [
            ("Jupiter", "Aries", 0.), ("Venus", "Aries", 8.),
            ("Saturn", "Aries", 15.), ("Mercury", "Aries", 21.),
            ("Mars", "Aries", 26.),
        ]);
        assert_eq!(night[..5], [
            ("Jupiter", "Aries", 0.), ("Venus", "Aries", 8.),
            ("Mercury", "Aries", 15.), ("Saturn", "Aries", 21.),
            ("Mars", "Aries", 26.),
        ]);
        assert_eq!(day[5], ("Venus", "Taurus", 30.));
        assert_eq!(day[10], ("Saturn", "Gemini", 60.));
        assert_eq!(day[15], ("Mercury", "Cancer", 90.));
        assert_eq!(day[20], ("Jupiter", "Leo", 120.));
        assert_ne!(day, term_boundaries(0).unwrap());
    }
    #[test]
    fn custom_term_tables_have_real_request_boundaries_and_strict_validation() {
        let row = serde_json::json!([
            ["jupiter", 6], ["venus", 6], ["mercury", 6],
            ["mars", 6], ["saturn", 6]
        ]);
        let night_row = serde_json::json!([
            ["saturn", 8], ["jupiter", 7], ["mercury", 6],
            ["venus", 5], ["mars", 4]
        ]);
        let day = vec![row; 12];
        let night = vec![night_row; 12];
        let request = serde_json::json!({
            "customTermsDay": day, "customTermsNight": night
        });
        let d = request_term_boundaries(4, &request, true).unwrap();
        let n = request_term_boundaries(4, &request, false).unwrap();
        assert_eq!(d.len(), 60);
        assert_eq!(d[0], ("Jupiter", "Aries", 0.));
        assert_eq!(d[1], ("Venus", "Aries", 6.));
        assert_eq!(d[4], ("Saturn", "Aries", 24.));
        assert_eq!(n[0], ("Saturn", "Aries", 0.));
        assert_eq!(n[1], ("Jupiter", "Aries", 8.));
        let points = request_term_points(4, &request, false).unwrap();
        assert_eq!(points[0].name, "T_Saturn_Aries");
        assert_eq!(points[1].lon, 8.);
        let fallback_same = serde_json::json!({"customTermsDay": request["customTermsDay"]});
        assert_eq!(request_term_boundaries(4, &fallback_same, false).unwrap(), d);
        assert!(request_term_boundaries(4, &serde_json::json!({}), true).is_err());
        let invalid = serde_json::json!({
            "customTermsDay": vec![serde_json::json!([
                ["jupiter", 6], ["venus", 6], ["mercury", 6],
                ["mars", 6], ["saturn", 999]
            ]); 12]
        });
        assert!(request_term_boundaries(4, &invalid, true).is_err());
        let night_only_valid = serde_json::json!({
            "customTermsDay": invalid["customTermsDay"],
            "customTermsNight": request["customTermsNight"]
        });
        assert!(request_term_boundaries(4, &night_only_valid, false).is_err());
        assert!(request_term_boundaries(5, &request, true).is_err());
    }
    #[test]
    fn classic_variant_overrides_do_not_contaminate_original_defaults() {
        let original = request_term_boundaries(1, &serde_json::json!({}), true).unwrap();
        assert_eq!(original, term_boundaries(1).unwrap());
        let leo = request_term_boundaries(1, &serde_json::json!({
            "leoBoundFirst": 1
        }), true).unwrap();
        assert_ne!(leo, original);
        assert_eq!(leo.iter().find(|r| r.1 == "Leo").unwrap().0, "Saturn");
        let classic = request_term_boundaries(2, &serde_json::json!({}), true).unwrap();
        let emended = request_term_boundaries(2, &serde_json::json!({
            "geminiBoundEmended": 1
        }), true).unwrap();
        assert_ne!(classic, emended);
        assert_eq!(emended.iter().find(|r| r.1 == "Gemini" && r.2 == 81.).unwrap().0,"Mars");
    }
    #[test]
    fn all_original_boundaries_present_and_unique() {
        for v in 0..=2 {
            let rows = source_term_points(v).unwrap();
            assert_eq!(rows.len(), 60);
            assert_eq!(rows.iter().filter(|x| x.name.ends_with("Aries")).count(), 5);
            assert_eq!(rows.first().unwrap().lon, 0.0);
            assert_eq!(rows.last().unwrap().lon, if v == 0 { 358.0 } else { 355.0 });
        }
        assert!(source_term_points(4).is_err());
        assert_ne!(
            source_term_points(0).unwrap()[2].lon,
            source_term_points(1).unwrap()[2].lon
        );
    }
}
