use xuanyu_contract::{map_arguments, validate};
use serde_json::{json, Value};

fn request(date: &str, kind: &str) -> Value {
    json!({"kind":kind,"name":"历史历法","params":{"date":date,"time":"12:00:00","zone":"+08:00",
        "latitude":30,"longitude":120,"gender":"male"}})
}

#[test]
fn v312_http_accepts_real_julian_leap_days_and_signed_historical_years() {
    for date in ["1500-02-29", "1582-10-04", "1582-10-15", "-0044-03-15", "-0001-02-29", "10001-03-15", "-12000-01-01", "10000-02-29", "-12001-02-29"] {
        let input=validate(&request(date,"astrology")).unwrap_or_else(|_|panic!("real civil date rejected: {date}"));
        assert_eq!(map_arguments(&input)["date"],date);
    }
    let input=validate(&request("-0044-03-15","taiyi")).unwrap();
    assert_eq!(map_arguments(&input)["year"],-44);
    for (date, year) in [("10001-03-15",10001),("-12000-01-01",-12000)]{
        assert_eq!(map_arguments(&validate(&request(date,"taiyi")).unwrap())["year"],year);
    }
}

#[test]
fn v312_http_rejects_the_reform_gap_zero_year_and_invalid_leap_days() {
    for date in ["1501-02-29", "1582-10-05", "1582-10-14", "0000-01-01", "-0000-01-01", "00000-01-01", "-00000-01-01", "1900-02-29", "10001-02-29", "-12000-02-29", "100001-01-01"] {
        assert!(validate(&request(date,"astrology")).is_err(),"invalid civil date accepted: {date}");
    }
}
#[test]
fn v312_http_forwards_five_digit_dates_in_options(){
    let mut input=request("10001-03-15","synastry");
    input["params"]["options"]=json!({"secondDate":"-12000-01-01","secondTime":"12:00:00","secondZone":"+08:00","secondLatitude":30,"secondLongitude":120,"secondGender":"female"});
    assert_eq!(map_arguments(&validate(&input).unwrap())["outer"]["date"],"-12000-01-01");
    let mut input=request("1990-01-01","solararc");
    input["params"]["options"]=json!({"targetDate":"10001-03-15","targetTime":"12:00:00"});
    assert_eq!(map_arguments(&validate(&input).unwrap())["datetime"],"10001-03-15 12:00:00");
}
