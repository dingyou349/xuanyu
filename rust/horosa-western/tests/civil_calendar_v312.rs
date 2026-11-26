use horosa_western::astro_predictive_original::local_datetime;

#[test]
fn predictive_stamps_use_historical_years_and_local_reform_boundary() {
    for (jd, zone, date, time) in [
        (1612034.0, 0.0, "-0300-07-05", "12:00:00"),
        (1721423.5, 0.0, "0001-01-01", "00:00:00"),
        (2299159.5, 0.0, "1582-10-04", "00:00:00"),
        (2299160.5 - 8.0 / 24.0, 8.0, "1582-10-15", "00:00:00"),
    ] {
        let out = local_datetime(jd, zone);
        assert_eq!(out["date"], date);
        assert_eq!(out["time"], time);
    }
}

#[test]
fn predictive_second_rounding_carries_across_the_reform_gap() {
    let out = local_datetime(2299160.5 - 0.1 / 86400.0, 0.0);
    assert_eq!(out["date"], "1582-10-15");
    assert_eq!(out["time"], "00:00:00");
}

#[test]
fn progression_target_resets_an_inherited_bce_era() {
    let out = horosa_western::astro_direction_swiss_original::declination_progressions(
        &serde_json::json!({"date":"0001/01/01","ad":-1,"time":"12:00:00",
            "zone":"+00:00","lat":"41n54","lon":"12e30",
            "targetDate":"0001/01/01","targetTime":"12:00:00"})).unwrap();
    assert_eq!(out["target"]["date"], "0001-01-01");
    assert_eq!(out["ageDays"], 366.0);
}

#[test]
fn election_scan_helpers_use_the_shared_historical_calendar() {
    let before = horosa_western::election_scan_support::flatlib_jd(
        "-0300-07-05", "08:30:00", "+00:00").unwrap();
    assert_eq!(before, 1612033.8541666667);
    assert!(horosa_western::election_scan_support::flatlib_jd(
        "1582-10-10", "12:00:00", "+00:00").is_none());
    let stamp = horosa_western::election_scan_support::date_time_from_jd(before, "+00:00");
    assert_eq!(stamp.date, "-0300-07-05");
    assert_eq!(stamp.time, "08:30:00");
}

#[test]
fn egyptian_sirius_year_preserves_signed_date_and_era_selector() {
    use horosa_western::astroextra_engine::{compute_egyptian_calendar, ChartView};
    let _session = horosa_ephe::EphemerisSession::new(None).unwrap();
    let chart = ChartView { points: vec![], objects: vec![], houses: vec![],
        is_diurnal: true, raw: serde_json::json!({}) };
    for (date, ad, rising, year) in [
        ("-0300/07/05", 1, "-0300-07-18", -300),
        ("0300/07/05", -1, "-0300-07-18", -300),
        ("1500/02/29", 1, "1500-07-21", 1500),
    ] {
        let out = compute_egyptian_calendar(&chart, &serde_json::json!({
            "date":date,"ad":ad,"zone":"+00:00","lat":"30n00","lon":"31e00"}));
        assert_eq!(out["siriusRising"], rising, "{date} ad={ad}");
        assert_eq!(out["siriusYear"], year);
    }
}
