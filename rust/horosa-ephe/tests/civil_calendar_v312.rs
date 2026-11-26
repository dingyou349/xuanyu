use horosa_ephe::chart_parameters::chart_time;
use serde_json::json;
use horosa_ephe::civil_calendar;

#[test]
fn upstream_shared_julday_and_parts_cases_are_identical() {
    let data: serde_json::Value = serde_json::from_str(include_str!(
        "../../../web/tests/fixtures/civil-calendar-v312.json")).unwrap();
    for row in data["julday"].as_array().unwrap() {
        let actual = civil_calendar::julday(row[0].as_i64().unwrap() as i32,
            row[1].as_u64().unwrap() as u32, row[2].as_u64().unwrap() as u32,
            row[3].as_f64().unwrap());
        assert_eq!(actual, row[4].as_f64().unwrap(), "{row}");
    }
    for row in data["parts"].as_array().unwrap() {
        assert_eq!(civil_calendar::parts_from_jd(row[0].as_f64().unwrap()), row[1], "{row}");
    }
}

#[test]
fn chart_entry_rejects_zero_year_and_gregorian_reform_gap() {
    for date in ["0000/01/01", "-0000/01/01", "1582/10/05", "1582/10/10", "1582/10/14"] {
        assert!(chart_time(&json!({"date":date})).is_err(), "accepted nonexistent date {date}");
    }
}

#[test]
fn chart_entry_preserves_legacy_ad_zero_bce_selector() {
    // PerChart's v3.12 constructor still treats every explicit non-1 era as BCE.
    let normal = chart_time(&json!({"date":"-2000/01/01","ad":-1})).unwrap();
    let zero = chart_time(&json!({"date":"2000/01/01","ad":0})).unwrap();
    assert_eq!(zero.year, -2000);
    assert_eq!(zero.jd, normal.jd);
}

#[test]
fn chart_entry_keeps_historical_bce_and_julian_leap_day() {
    let bce = chart_time(&json!({"date":"-0300/07/05","time":"08:30:00","zone":"+00:00"})).unwrap();
    assert_eq!(bce.year, -300);
    assert_eq!(bce.jd, 1612033.8541666667);
    assert!(chart_time(&json!({"date":"1500/02/29"})).is_ok());
    let before = chart_time(&json!({"date":"1582/10/04","time":"00:00:00","zone":"+00:00"})).unwrap();
    let after = chart_time(&json!({"date":"1582/10/15","time":"00:00:00","zone":"+00:00"})).unwrap();
    assert_eq!(after.jd - before.jd, 1.0);
}
