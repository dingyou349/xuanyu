//! v3.12 webtaixuansrv full-domain lunar months and winter-solstice dates.
use crate::ContractError;
use horosa_ephe::civil_calendar as civil;
use serde_json::{json, Value};

fn days(text: &str) -> Result<i64, ContractError> {
    let (year, month, day) = civil::parse_date(text, 1).map_err(ContractError::Engine)?;
    Ok((civil::julday(year, month, day, 0.0) + 0.5).floor() as i64)
}
fn year_cn(year: i64) -> String {
    let digits = ['零','一','二','三','四','五','六','七','八','九'];
    let value: String = year.unsigned_abs().to_string().chars()
        .map(|digit| digits[digit.to_digit(10).unwrap() as usize]).collect();
    if year < 0 { format!("公元前{value}") } else { value }
}
pub(super) fn lunar(year: i64, month: i64, day: i64, zone: &str) -> Result<Value, ContractError> {
    const DAYS: [&str; 30] = ["初一","初二","初三","初四","初五","初六","初七","初八","初九","初十",
        "十一","十二","十三","十四","十五","十六","十七","十八","十九","二十",
        "廿一","廿二","廿三","廿四","廿五","廿六","廿七","廿八","廿九","三十"];
    let target = days(&format!("{year}-{month}-{day}"))?;
    let next_year = if year == -1 { 1 } else { year + 1 };
    for table_year in [year, next_year] {
        let calendar = horosa_bazi::java_lunar::year_calendar(table_year as i32, zone).map_err(ContractError::Engine)?;
        let months = calendar["months"].as_array().ok_or_else(|| ContractError::Engine("taixuan month table missing".into()))?;
        let first_zheng = months.iter().position(|month| month["name"] == "正月").unwrap_or(0);
        for (index, pair) in months.windows(2).enumerate() {
            let start = days(pair[0]["date"].as_str().unwrap_or(""))?;
            let following = days(pair[1]["date"].as_str().unwrap_or(""))?;
            if target < start || target >= following { continue; }
            let lunar_year = if index < first_zheng { if table_year == 1 { -1 } else { table_year - 1 } } else { table_year };
            let name = format!("{}{}", if pair[0]["leap"].as_bool().unwrap_or(false) { "闰" } else { "" }, pair[0]["name"].as_str().unwrap_or(""));
            let day_name = DAYS.get((target - start) as usize).ok_or_else(|| ContractError::Engine("taixuan lunar day outside actual month".into()))?;
            let year_name = year_cn(lunar_year);
            return Ok(json!({"text":format!("{year_name}年{name}{day_name}日"), "year":year_name,
                "month":format!("{name}{}",if following-start>=30{"大"}else{"小"}),"day":day_name}));
        }
    }
    Err(ContractError::Engine("taixuan source lunar month could not be selected".into()))
}
pub(super) fn winter(year: i64, month: i64, day: i64, zone: &str) -> Result<(String, i64), ContractError> {
    let calendar = horosa_bazi::java_lunar::year_calendar(year as i32, zone).map_err(ContractError::Engine)?;
    let target = days(&format!("{year}-{month}-{day}"))?;
    let current = calendar["dongzi"]["date"].as_str().ok_or_else(|| ContractError::Engine("taixuan winter solstice missing".into()))?;
    let selected = if target < days(current)? { calendar["prevDongzi"]["date"].as_str().ok_or(ContractError::InvalidInput)? } else { current };
    let (ay, m, d) = civil::parse_date(selected, 1).map_err(ContractError::Engine)?;
    Ok((civil::format_display_date(civil::display_year(ay), m, d, '-'), target - days(selected)?))
}
