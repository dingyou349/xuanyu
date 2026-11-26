//! 阶段 A/B 验证：金标 32 例的 ganzhi / solarTerm / lunarDate / positions 逐字段比对。
mod support;

use serde_json::Value;

use kinwuzhao::{config, engine, jieqi};

struct Case {
    id: String,
    date: String,
    time: String,
    zone: String,
    number: i64,
}

fn cases() -> Vec<(Case, Value)> {
    support::cases("wuzhao")
        .into_iter()
        // Invalid request cases belong to contract validation, not leaf calendar calculation.
        .filter(|case|case["status"].as_i64()==Some(200))
        .map(|case| {
            let p = &case["request"]["params"];
            let c = Case {
                id: case["id"].as_str().unwrap_or("").to_string(),
                date: p["date"].as_str().unwrap_or("").to_string(),
                time: p["time"].as_str().unwrap_or("").to_string(),
                zone: p["zone"].as_str().unwrap_or("+08:00").to_string(),
                number: p
                    .get("options")
                    .and_then(|o| o.get("number"))
                    .and_then(|n| n.as_i64())
                    .unwrap_or(0),
            };
            (c, case["response"]["result"].clone())
        })
        .collect()
}

#[test]
fn stage_a_calendar() {
    let mut fails = Vec::new();
    for (c, expect) in cases() {
        let cal = config::gangzhi(&c.date, &c.time, &c.zone).expect("gangzhi");
        let pillars = Value::Array(cal.pillars.iter().map(|s| Value::String(s.clone())).collect());
        support::diff(
            &format!("{} ganzhi.raw", c.id),
            &expect["ganzhi"]["raw"],
            &pillars,
            &mut fails,
        );
        for (i, key) in ["year", "month", "day", "hour", "minute"].iter().enumerate() {
            support::diff(
                &format!("{} ganzhi.{key}", c.id),
                &expect["ganzhi"][key],
                &Value::String(cal.pillars[i].clone()),
                &mut fails,
            );
        }
        support::diff(
            &format!("{} lunarDate.raw", c.id),
            &expect["lunarDate"]["raw"],
            &cal.lunar,
            &mut fails,
        );
        let term = jieqi::jq(&c.date, &c.time, &c.zone).expect("jieqi");
        support::diff(
            &format!("{} solarTerm", c.id),
            &expect["solarTerm"],
            &Value::String(term),
            &mut fails,
        );
    }
    support::dump("stage_a", &fails);
    assert!(fails.is_empty(), "{} failures", fails.len());
}

#[test]
fn stage_b_positions() {
    let mut fails = Vec::new();
    for (c, expect) in cases() {
        let cal = config::gangzhi(&c.date, &c.time, &c.zone).expect("gangzhi");
        let term = jieqi::jq(&c.date, &c.time, &c.zone).expect("jieqi");
        let lunar_month_name = cal
            .lunar
            .get("農曆月")
            .and_then(|x| x.as_str())
            .unwrap_or("正");
        let cm: String = lunar_month_name.chars().next().map(|x| x.to_string()).unwrap_or_else(|| "正".into());
        let positions = engine::gangzhi_paipan(&cal.pillars, c.number, &term, &cm)
            .expect("gangzhi_paipan");
        let expect_positions = expect["positions"].as_array().cloned().unwrap_or_default();
        for (i, pos) in positions.iter().enumerate() {
            if let Some(ep) = expect_positions.get(i) {
                support::diff(
                    &format!("{} positions[{i}].raw", c.id),
                    &ep["raw"],
                    &Value::Object(pos.raw.clone()),
                    &mut fails,
                );
                support::diff(
                    &format!("{} positions[{i}].palace", c.id),
                    &ep["palace"],
                    &Value::String(pos.gong.chars().take(1).collect()),
                    &mut fails,
                );
            }
        }
    }
    support::dump("stage_b", &fails);
    assert!(fails.is_empty(), "{} failures", fails.len());
}
