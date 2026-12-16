//! The year tables owned by Java's NongliHelper and the uncached
//! BaZiHelper.getJieQiInfo request made by each OnlyFourColumns constructor.
use super::{compute, Value};
use xuanyu_bazi::bazi_calendar::CalendarTermBasis;
use serde_json::json;
use std::collections::HashMap;
use std::sync::{Arc, LazyLock, Mutex};

type YearKey = (String, String, String);
type YearTables = LazyLock<Mutex<HashMap<YearKey, Arc<Value>>>>;
static MONTHS: YearTables = LazyLock::new(Mutex::default);
static SOLAR_TERMS: YearTables = LazyLock::new(Mutex::default);

fn year_table(
    tables: &YearTables,
    method: &str,
    year: &str,
    zone: &str,
    lon: &str,
) -> Result<Arc<Value>, String> {
    let key = (year.to_owned(), zone.to_owned(), lon.to_owned());
    if let Some(value) = tables.lock().unwrap_or_else(|e| e.into_inner()).get(&key) {
        return Ok(value.clone());
    }
    let params = json!({"year": year, "zone": zone, "lon": lon, "lat": "0n00"});
    let value = Arc::new(xuanyu_ephe::on_reference_python_worker(|| {
        compute(method, &params)
    })?);
    tables
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .insert(key, value.clone());
    Ok(value)
}

fn jie(rows: &Value) -> impl Iterator<Item = (usize, f64)> + '_ {
    rows.as_array()
        .into_iter()
        .flatten()
        .filter(|term| term["jie"] == true)
        .filter_map(|term| {
            Some((
                usize::try_from(term["ord"].as_u64()?).ok()? / 2,
                term["jdn"].as_f64()?,
            ))
        })
}

pub(super) fn nongli_year_tables(
    solar: &str,
    solar_jd: f64,
    era: bool,
    zone: &str,
    lon: &str,
) -> Result<(Arc<Value>, Option<Arc<Value>>), String> {
    let sign = if solar.starts_with('-') || era {
        "-"
    } else {
        ""
    };
    let year = format!(
        "{sign}{}",
        solar
            .trim_start_matches('-')
            .split('-')
            .next()
            .unwrap_or("")
    );
    let number: i32 = year.parse().map_err(|_| "Invalid chart year")?;
    let next = if number == -1 {
        1
    } else {
        number.checked_add(1).ok_or("Chart year out of range")?
    };
    // The Python month endpoint fills the same Beijing month tables that the
    // four-column DTO consults for the civil date later in this calculation.
    for label in [&year, &next.to_string()] {
        year_table(&MONTHS, "python_nongli", label, "+08:00", "120e00")?;
    }
    let table = year_table(&SOLAR_TERMS, "python_year", &year, zone, lon)?;
    let prior = if jie(&table["jieqi24"]).any(|(_, jd)| jd < solar_jd) {
        None
    } else {
        let previous = if number == 1 {
            -1
        } else {
            number.checked_sub(1).ok_or("Chart year out of range")?
        };
        Some(year_table(
            &SOLAR_TERMS,
            "python_year",
            &previous.to_string(),
            zone,
            lon,
        )?)
    };
    Ok((table, prior))
}

fn nongli_year_terms(
    solar: &str,
    solar_jd: f64,
    era: bool,
    zone: &str,
    lon: &str,
) -> Result<Vec<(usize, f64)>, String> {
    let (annual, prior) = nongli_year_tables(solar, solar_jd, era, zone, lon)?;
    Ok(std::iter::once(&annual)
        .chain(prior.iter())
        .flat_map(|table| jie(&table["jieqi24"]))
        .filter(|(index, _)| *index == 0)
        .collect())
}

fn nongli_inputs(params: &Value) -> Result<(String, bool, &str, &str), String> {
    let date = params["date"]
        .as_str()
        .ok_or("Missing chart date")?
        .replace('/', "-");
    let zone = params["zone"].as_str().ok_or("Missing chart zone")?;
    let lon = params["lon"].as_str().ok_or("Missing chart longitude")?;
    let era = date.starts_with('-') || params["ad"].as_i64().is_some_and(|ad| ad != 1);
    Ok((date, era, zone, lon))
}

pub(crate) fn missing_java_year_zero_month_jie(params: &Value) -> Result<bool, String> {
    let date = params["date"].as_str().unwrap_or_default();
    if !date.trim_start_matches('-').split(['/', '-']).next()
        .is_some_and(|year| year.parse::<i32>() == Ok(0))
    {
        return Ok(false);
    }
    let mut input = params.clone();
    input["_sourcePerChartCalendar"] = json!(true);
    let time = xuanyu_ephe::chart_parameters::chart_time(&input)?;
    if time.year != 0 {
        return Ok(false);
    }
    // Java's prior year for literal 0 is -1. Python treats both as
    // astronomical year 0, so neither table has a jie before Xiaohan.
    let first_jie = xuanyu_ephe::on_reference_python_worker(|| {
        super::source_year_terms(-1, time.zone_offset, &["小寒".to_owned()])
    })?;
    Ok(first_jie.first().is_some_and(|term| time.jd <= term.jd))
}

// NongliHelper.fillNongli shares the year tables with OnlyFourColumns. It
// does not call BaZiHelper.getJieQiInfo for a separate birth-time window.
pub(crate) fn derived_chart_calendar(params: &Value) -> Result<Value, String> {
    let (_, era, zone, lon) = nongli_inputs(params)?;
    xuanyu_bazi::bazi_calendar::compute_nongli_calendar_with_terms(params, |basis| {
        nongli_year_terms(basis.solar_birth, basis.solar_jd, era, zone, lon)?;
        Ok(None)
    })
}

fn chart_terms(
    params: &Value,
    basis: &CalendarTermBasis<'_>,
    mut load_window: impl FnMut(&Value) -> Result<Value, String>,
) -> Result<Option<Vec<(usize, f64)>>, String> {
    let (date, era, zone, lon) = nongli_inputs(params)?;
    let mut terms = nongli_year_terms(basis.solar_birth, basis.solar_jd, era, zone, lon)?;
    let date = if era && !date.starts_with('-') {
        format!("-{date}")
    } else {
        date
    };
    // v3.16 NongliHelper copies the term fields from a second lookup at the
    // original clock date. Preserve its signed and padded year cache keys
    // before the separately forwarded BaZi birth-window request.
    if basis.solar_birth.split_whitespace().next() != Some(date.as_str()) {
        nongli_year_tables(&date, basis.clock_jd, era, zone, lon)?;
    }
    let birth = json!({"date":date, "time":params["time"], "zone":zone, "lon":lon, "lat":params["lat"],
        "useLocalMao":0, "byLon":0, "_v":"w8"});
    // v3.16.1 BaZi.java: load Sun/Moon/Mao at clock time (`oldBirthJdn`); when
    // latitude-adjusted jieqi shifts terms (`term_adjustment != 0`), re-center
    // the jieqi window at `clock_jd - term_adjustment` so shifted terms bracket birth.
    let window = load_window(&birth)?;
    let window = if basis.term_adjustment != 0.0 {
        let shifted = crate::nongli_calendar::format_jdn(
            basis.clock_jd - basis.term_adjustment,
            zone,
            false,
        );
        let (w_date, w_time) = shifted
            .split_once(' ')
            .ok_or("Invalid shifted solar-term window timestamp")?;
        let shifted_birth = json!({
            "date": w_date,
            "time": w_time,
            "ad": if w_date.starts_with('-') { -1 } else { 1 },
            "zone": zone,
            "lon": lon,
            "lat": params["lat"],
            "useLocalMao": 0,
            "byLon": 0,
            "_v": "w8"
        });
        load_window(&shifted_birth)?
    } else {
        window
    };
    terms.extend(jie(&window["jieqi"]));
    Ok(Some(terms))
}

pub(crate) fn chart_four_columns(params: &Value) -> Result<Value, String> {
    if params["_sourcePerChartCalendar"] != true {
        return xuanyu_bazi::metaphysics::compute_java_bazi(params);
    }
    xuanyu_bazi::metaphysics::compute_java_bazi_with_calendar(params, |params| {
        xuanyu_bazi::bazi_calendar::compute_calendar_with_terms(params, |basis| {
            chart_terms(params, basis, |birth| {
                xuanyu_ephe::on_reference_python_worker(|| compute("python_birth", birth))
            })
        })
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn java_chart_year_zero_finds_no_prior_jie_before_xiaohan() {
        // Source-order index 5278, and the isolated Java boundary recordings.
        let endpoint = "reference/java/chart";
        let mut params = json!({
            "date": "0000/01/01", "time": "12:00:00", "zone": "+08:00",
            "lat": "39n54", "lon": "116e24", "hsys": 0,
        });
        let q = crate::reference_techniques::dispatch(endpoint, &params).unwrap();
        assert_eq!(crate::reference_techniques::envelope(endpoint, q), (500, json!({
            "ResultCode": 9999,
            "Result": "Cannot invoke \"java.util.Map.get(Object)\" because \"monthjie\" is null",
        })));
        params["date"] = json!("0000/01/07");
        assert!(missing_java_year_zero_month_jie(&params).unwrap());
        params["time"] = json!("15:00:00");
        assert!(!missing_java_year_zero_month_jie(&params).unwrap());
        params["date"] = json!("0000/06/01");
        assert!(!missing_java_year_zero_month_jie(&params).unwrap());
        params["date"] = json!("-0001/01/01");
        assert!(!missing_java_year_zero_month_jie(&params).unwrap());
    }

    #[test]
    fn chart_nongli_clock_era_survives_true_solar_crossing_into_bce() {
        let endpoint = "chart";
        let params = json!({
            "time":"00:01:00", "zone":"+14:00", "lat":"39.9", "lon":"-180",
            "hsys":1, "zodiacal":0, "date":"0001/01/01", "_sourcePerChartCalendar":true,
        });
        let result = crate::chart_reference_api::calculate_java(endpoint, &params).unwrap();
        let nongli = &result["chart"]["nongli"];
        // Both original v3.16 signed /chart runs of ce-1-solar-crosses-bce.
        assert_eq!(nongli["birth"], "-1-12-30 21:53:55");
        assert_eq!(nongli["yearJieqi"], "庚申");
        assert_eq!(nongli["monthGanZi"], "戊子");
        assert_eq!(nongli["jieqiYearNaying"], "石榴木");
        assert_eq!(nongli["jieqiYearNayingElement"], "木");
    }

    #[test]
    fn java_calendar_month_populates_the_year_tables_used_by_charts() {
        // Both years around the original signed /calendar/month January
        // sample are later reused by /chart (b01), with the third lunar year
        // providing the January month boundary in the following year.
        let input = json!({"date":"1990-01-01", "zone":"+08:00", "lon":"116e24"});
        let calendar = super::super::compute("java_calendar", &input).unwrap();
        assert_eq!(calendar["days"].as_array().unwrap().len(), 38);
        assert_eq!(calendar["prevDays"].as_array().unwrap().len(), 6);
        let months = MONTHS.lock().unwrap();
        for year in ["1989", "1990", "1991"] {
            assert!(months.contains_key(&(year.into(), "+08:00".into(), "120e00".into())), "Beijing lunar year {year}");
        }
        drop(months);
        let terms = SOLAR_TERMS.lock().unwrap();
        for year in ["1989", "1990"] {
            assert!(terms.contains_key(&(year.into(), "+08:00".into(), "116e24".into())), "local solar-term year {year}");
        }
    }

    #[test]
    fn chart_birth_window_stays_on_clock_time_around_lichun() {
        // v3.16.0: BaZi compares solar terms against clock time (`oldBirthJdn`) without reloading at solar-shifted time.
        let params = json!({
            "date": "2024-02-04", "time": "16:28:00", "zone": "+08:00",
            "lon": "116e24", "lat": "39n54", "ad": 1, "timeAlg": 0
        });
        let mut births = Vec::new();
        xuanyu_bazi::bazi_calendar::compute_calendar_with_terms(&params, |basis| {
            chart_terms(&params, basis, |birth| {
                births.push(birth.clone());
                compute("python_birth", birth)
            })
        })
        .unwrap();
        let clock = json!({
            "date": "2024-02-04", "time": "16:28:00", "zone": "+08:00",
            "lon": "116e24", "lat": "39n54", "byLon": 0, "useLocalMao": 0, "_v": "w8"
        });
        assert_eq!(births, [clock]);
    }

    #[test]
    fn chart_clock_year_tables_are_available_before_forwarding_the_birth_window() {
        // The traced v3.16 /chart calls retained both padded years in the
        // original clock lookup: the BCE spelling and the CE year across era.
        for (date, clock_year, time, zone, lon) in [
            ("-0001/02/29", "-0001", "10:00:00", "+08:00", "116.4"),
            ("0001/01/01", "0001", "00:01:00", "+14:00", "-180"),
        ] {
            let params = json!({"date":date, "time":time, "zone":zone, "lon":lon,
                "lat":"39.9", "timeAlg":0, "_sourcePerChartCalendar":true});
            xuanyu_bazi::bazi_calendar::compute_calendar_with_terms(&params, |basis| {
                chart_terms(&params, basis, |birth| {
                    assert_eq!(birth["date"], date.replace('/', "-"));
                    assert!(MONTHS.lock().unwrap().contains_key(&(
                        clock_year.into(), "+08:00".into(), "120e00".into(),
                    )));
                    assert!(SOLAR_TERMS.lock().unwrap().contains_key(&(
                        clock_year.into(), zone.into(), lon.into(),
                    )));
                    compute("python_birth", birth)
                })
            })
            .unwrap();
        }
    }

    #[test]
    fn historical_derived_chart_does_not_calculate_decade_directions() {
        // The original /chart13 for 44 BCE loads a scalar NongLi. Its later
        // /chart counterpart forwards the BaZiDirect dates to Python.
        let params = json!({
            "date": "-0044-03-15", "time": "12:00:00", "zone": "+08:00",
            "lon": "116e24", "lat": "0n00", "ad": -1, "timeAlg": 0,
            "_sourcePerChartCalendar": true
        });
        let calendar = derived_chart_calendar(&params).unwrap();
        assert!(calendar["basisJd"].is_number());
        assert!(calendar["prevJie"]["jd"].is_number());
        assert!(calendar["luck"].is_null(), "scalar NongLi ran BaZiDirect");
    }

    #[test]
    fn java_divisional_charts_keep_nongli_in_the_gregorian_reform_gap() {
        // Both v3.16 Java witnesses, ChartController.chart13 (source order
        // index 4975) and chart12 (5084), returned the same scalar record.
        let params = json!({
            "date": "1582/10/10", "time": "12:00:00", "zone": "+08:00",
            "lat": "39n54", "lon": "116e24", "hsys": 0,
        });
        let expected = json!({
            "dayInt": 24, "date": "1582-10-20", "jieqiTime": null, "jieord": 16,
            "year": "壬午", "jiedelta": "寒露后第12天", "monthGanZi": "庚戌",
            "jieqiYearNaying": "杨柳木", "dayOfWeek": 3, "jieqi": null,
            "jieqiAtDayStart": "寒露", "jieqiAtDayStartTime": "1582-09-29 01:18:51",
            "yearJieqi": "壬午", "leap": false, "jieqiJdn": 0.0, "day": "廿四",
            "yearNaying": "杨柳木", "ad": 1, "dayGanZi": "己卯", "chef": "丁火用事",
            "birth": "1582-10-20 12:00:31", "yearNayingElement": "木",
            "qimengYearGua": null, "moonJdn": 0.0, "month": "九月", "monthInt": 9,
            "jdn": 2299165.667025463, "jieqiYearNayingElement": "木", "time": "庚午",
            "moonTime": null,
        });
        for endpoint in ["reference/java/chart13", "reference/java/chart12"] {
            let result = crate::reference_techniques::dispatch(endpoint, &params).unwrap();
            let (status, response) = crate::reference_techniques::envelope(endpoint, result);
            assert_eq!(status, 200, "{endpoint}");
            assert_eq!(response["Result"]["chart"]["nongli"], expected, "{endpoint}");
        }
    }

    #[test]
    fn java_divisional_chart_zero_year_keeps_empty_nongli_fields() {
        let params = json!({
            "date": "0000/01/01", "time": "12:00:00", "zone": "+08:00",
            "lat": "39n54", "lon": "116e24", "hsys": 0,
        });
        for endpoint in ["reference/java/chart13", "reference/java/chart12"] {
            let result = crate::reference_techniques::dispatch(endpoint, &params).unwrap();
            let (status, response) = crate::reference_techniques::envelope(endpoint, result);
            assert_eq!(status, 200, "{endpoint}");
            let nongli = &response["Result"]["chart"]["nongli"];
            assert_eq!(nongli.get("jieqiAtDayStart"), Some(&Value::Null), "{endpoint}: {nongli}");
            assert_eq!(nongli.get("jieqiAtDayStartTime"), Some(&Value::Null), "{endpoint}: {nongli}");
        }
    }
}
