//! Chinese display of dates and their recorded precision.

pub(super) fn fmt_modern(start: &str, precision: &str) -> String {
    let raw = start.trim();
    let (negative, unsigned) = match raw.strip_prefix('-') {
        Some(rest) => (true, rest),
        None => (false, raw),
    };
    let mut parts = unsigned.split('-');
    let Some(year) = parts
        .next()
        .and_then(|part| part.trim().parse::<i32>().ok())
    else {
        return String::new();
    };
    let month = match parts.next() {
        Some(part) => match part.trim().parse::<i32>() {
            Ok(value) => Some(value),
            Err(_) => return String::new(),
        },
        None => None,
    };
    let day = match parts.next() {
        Some(part) => match part.trim().parse::<i32>() {
            Ok(value) => Some(value),
            Err(_) => return String::new(),
        },
        None => None,
    };
    let signed = if negative { -year } else { year };
    let year_text = if signed < 0 {
        format!("前{}年", signed.unsigned_abs())
    } else {
        format!("{signed}年")
    };
    match (
        precision,
        month.filter(|n| *n != 0),
        day.filter(|n| *n != 0),
    ) {
        ("exact_day" | "exact_hour", Some(month), Some(day)) => {
            format!("{year_text}{month}月{day}日")
        }
        ("month", Some(month), _) => format!("{year_text}{month}月"),
        ("interval", Some(month), Some(day)) => format!("{year_text}{month}月{day}日起"),
        _ => year_text,
    }
}
