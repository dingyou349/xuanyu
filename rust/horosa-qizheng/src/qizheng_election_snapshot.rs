//! Ten qizheng election *snapshot leaf* rules from unmodified source Python.
//! These are single-moment judgments, NOT a complete future-time election scan.
//! Source constants and the independent Python golden are kept separate.
use serde_json::{json, Value};
use std::sync::OnceLock;

const METHODS: [&str; 10] = [
    "body_in_gong",
    "body_in_xiu",
    "dignity",
    "dignity_seven",
    "deg_lord",
    "speed_state",
    "combust",
    "day_night",
    "asc_gong",
    "body_rel",
];
fn source() -> &'static Value {
    static SOURCE: OnceLock<Value> = OnceLock::new();
    SOURCE.get_or_init(|| {
        serde_json::from_str(include_str!(
            "../resources/qizheng-election-snapshot-source-tables.json"
        ))
        .expect("source-extracted election constants must be valid")
    })
}
fn number(v: &Value, key: &str) -> Result<f64, String> {
    let f = v[key]
        .as_f64()
        .or_else(|| v[key].as_str().and_then(|s| s.trim().parse::<f64>().ok()))
        .or_else(|| v[key].as_bool().map(|b| if b { 1.0 } else { 0.0 }))
        .ok_or_else(|| format!("{key} requires numeric value"))?;
    if !f.is_finite() || f.abs() > 1e12 {
        return Err(format!("{key} must be finite"));
    }
    Ok(f)
}
fn string<'a>(v: &'a Value, key: &str) -> Result<&'a str, String> {
    v[key]
        .as_str()
        .ok_or_else(|| format!("{key} requires string"))
}

/// Truth values used by the reference Python `value or default` expressions.
pub(crate) fn source_truthy(value: &Value) -> bool {
    match value {
        Value::Null => false,
        Value::Bool(v) => *v,
        Value::Number(n) => n.as_f64().is_some_and(|v| v != 0.0),
        Value::String(s) => !s.is_empty(),
        Value::Array(a) => !a.is_empty(),
        Value::Object(o) => !o.is_empty(),
    }
}

fn source_choice<'a>(value: &'a Value, default: &'a str) -> &'a str {
    if source_truthy(value) {
        value.as_str().unwrap_or("")
    } else {
        default
    }
}

pub(crate) fn selected(params: &Value, key: &str, value: &str) -> bool {
    // Python set(values) accepts lists, strings (as characters), and dict keys.
    match &params[key] {
        Value::Array(arr) => arr.iter().any(|x| x.as_str() == Some(value)),
        Value::String(s) => value.chars().count() == 1 && s.contains(value),
        Value::Object(map) => map.contains_key(value),
        _ => false,
    }
}
fn body<'a>(snapshot: &'a Value, name: &str) -> Result<&'a Value, String> {
    let v = snapshot["objects"]
        .get(name)
        .ok_or_else(|| format!("missing real snapshot body {name}"))?;
    if !v.is_object() {
        return Err(format!("invalid real snapshot body {name}"));
    }
    Ok(v)
}
fn lon(snapshot: &Value, name: &str) -> Result<f64, String> {
    number(body(snapshot, name)?, "lon")
}
fn speed(snapshot: &Value, name: &str) -> Result<f64, String> {
    number(body(snapshot, name)?, "speed")
}
fn gong(snapshot: &Value, name: &str) -> Result<&'static str, String> {
    let idx = ((lon(snapshot, name)?.div_euclid(30.) as i64).rem_euclid(12)) as usize;
    source()["gongSequence"][idx]
        .as_str()
        .ok_or_else(|| "original gong sequence missing".into())
}
fn xiu<'a>(snapshot: &'a Value, name: &str) -> Result<&'a str, String> {
    let v = body(snapshot, name)?;
    let name = string(v, "xiu")?;
    if !source()["su28"]
        .as_array()
        .is_some_and(|a| a.iter().any(|x| x.as_str() == Some(name)))
    {
        return Err("real original mansion needed, not invented equal mansion".into());
    }
    Ok(name)
}
fn list_contains(params: &Value, key: &str, choices: &[&str]) -> bool {
    choices.iter().any(|c| selected(params, key, c))
}
/// Exact original guolao_const.qizheng_sign_statuses order; shared with explain_at.
pub(crate) fn original_sign_statuses(body: &str, gong: &str) -> Vec<String> {
    let mut result = Vec::new();
    let raw = source()["signStatuses"]
        .get(body)
        .and_then(Value::as_str)
        .unwrap_or("");
    for item in raw.split(',') {
        if let Some((branch, status)) = item.split_once(':') {
            if branch == gong && !result.iter().any(|v| v == status) {
                result.push(status.to_string());
            }
        }
    }
    result
}
pub fn compute(method: &str, request: &Value) -> Result<Value, String> {
    if !METHODS.contains(&method) {
        return Err(format!(
            "unknown original seven-body election leaf {method}"
        ));
    }
    let params = request
        .get("params")
        .ok_or("snapshot leaf params missing")?;
    let snapshot = request.get("snapshot").ok_or("real snapshot missing")?;
    let pass = match method {
        "body_in_gong" => selected(params, "values", gong(snapshot, string(params, "body")?)?),
        "body_in_xiu" => selected(params, "values", xiu(snapshot, string(params, "body")?)?),
        "dignity" => {
            let name = string(params, "body")?;
            let location = gong(snapshot, name)?;
            let statuses = &source()["dignities"][name];
            let branches = source()["branches"]
                .as_array()
                .ok_or("source branches absent")?;
            let idx = branches
                .iter()
                .position(|x| x.as_str() == Some(location))
                .ok_or("unknown source branch")?;
            let dignity = statuses.get(idx).and_then(Value::as_str).unwrap_or("");
            selected(params, "values", dignity)
        }
        "dignity_seven" => {
            let name = string(params, "body")?;
            let location = gong(snapshot, name)?;
            let mut values = Vec::new();
            let line = source()["signStatuses"]
                .get(name)
                .and_then(Value::as_str)
                .unwrap_or("");
            for pair in line.split(',') {
                if let Some((branch, status)) = pair.split_once(':') {
                    if branch == location && !values.contains(&status) {
                        values.push(status);
                    }
                }
            }
            list_contains(params, "values", &values)
        }
        "deg_lord" => {
            let name = xiu(snapshot, string(params, "body")?)?;
            let idx = source()["su28"]
                .as_array()
                .unwrap()
                .iter()
                .position(|x| x.as_str() == Some(name))
                .ok_or("unknown source mansion")?;
            let lord = source()["degreeLords"][idx]
                .as_str()
                .ok_or("source degree lord missing")?;
            selected(params, "values", lord)
        }
        "speed_state" => {
            let name = string(params, "body")?;
            let sp = speed(snapshot, name)?;
            let mode = source_choice(&params["state"], "retro");
            let thr = params
                .get("threshold")
                .filter(|v| !v.is_null() && v.as_bool() != Some(false) && v.as_str() != Some(""))
                .map(|_| number(params, "threshold"))
                .transpose()?
                .unwrap_or(0.);
            let spec = &source()["speedSpec"][name];
            match mode {
                "retro" => sp < 0.,
                "direct" => sp > 0.,
                "stationary" => {
                    sp.abs()
                        <= if thr != 0. {
                            thr
                        } else {
                            spec["stat"].as_f64().unwrap_or(0.02)
                        }
                }
                "slow" | "fast" => {
                    if let (Some(stat), Some(slow), Some(fast)) = (
                        spec["stat"].as_f64(),
                        spec["slow"].as_f64(),
                        spec["fast"].as_f64(),
                    ) {
                        let absolute = sp.abs();
                        absolute >= stat
                            && if mode == "slow" {
                                absolute < slow
                            } else {
                                absolute > fast
                            }
                    } else {
                        false
                    }
                }
                _ => false,
            }
        }
        "combust" => {
            let name = string(params, "body")?;
            let first = lon(snapshot, name)?;
            let sun = lon(snapshot, "日")?;
            let raw = (first - sun).abs();
            let distance = raw.min(360. - raw);
            let mode = params["mode"]
                .as_str()
                .filter(|s| !s.is_empty())
                .unwrap_or("combust");
            let fu = number(snapshot, "fuOrb")?;
            let comb = number(snapshot, "combustOrb")?;
            match mode {
                "fu" => distance <= fu,
                "free" => distance > comb,
                _ => distance <= comb,
            }
        }
        "day_night" => {
            let wanted = source_choice(&params["value"], "day") == "day";
            (number(snapshot, "sunAltitude")? > 0.) == wanted
        }
        "asc_gong" => {
            let asc = string(snapshot, "ascGong")?;
            selected(params, "values", asc)
        }
        "body_rel" => {
            let a = lon(snapshot, string(params, "bodyA")?)?;
            let b = lon(snapshot, string(params, "bodyB")?)?;
            let ia = (a / 30.).floor() as i64;
            let ib = (b / 30.).floor() as i64;
            let diff = (ia - ib).rem_euclid(12);
            match source_choice(&params["rel"], "same") {
                "same" => diff == 0,
                "opposite" => diff == 6,
                "trine" => diff == 4 || diff == 8,
                _ => false,
            }
        }
        _ => unreachable!(),
    };
    Ok(json!(pass))
}

#[cfg(test)]
mod tests {
    use super::*;
    fn gold() -> Value {
        serde_json::from_str(include_str!(
            "../test-data/qizheng-election-snapshot-original-oracle.json"
        ))
        .expect("independent Python source oracle must parse")
    }
    #[test]
    fn all_ten_real_original_python_snapshot_predicates_1664_cases() {
        let data = gold();
        let cases = data["cases"].as_array().unwrap();
        assert_eq!(cases.len(), 1664);
        let mut seen = std::collections::BTreeSet::new();
        for (i, case) in cases.iter().enumerate() {
            let method = case["method"].as_str().unwrap();
            seen.insert(method);
            let got =
                compute(method, case).unwrap_or_else(|err| panic!("case {i} {method}: {err}"));
            assert_eq!(got, case["expected"], "case {i} original {method}");
        }
        assert_eq!(seen.len(), 10);
    }
    #[test]
    fn ten_snapshot_rules_reachable_through_native_rpc() {
        let data = gold();
        let mut seen = std::collections::BTreeSet::new();
        for case in data["cases"].as_array().unwrap() {
            let method = case["method"].as_str().unwrap();
            if !seen.insert(method) {
                continue;
            }
            let mut request = case.clone();
            request["method"] = json!(method);
            assert_eq!(compute(method, &request).unwrap(), case["expected"]);
        }
        assert_eq!(seen.len(), 10);
    }
    #[test]
    fn snapshot_inputs_fail_closed_without_fake_ephemeris() {
        assert!(compute("body_in_xiu",&json!({"params":{"body":"日","values":["角"]},"snapshot":{"objects":{"日":{"lon":14}}}})).is_err());
        assert!(compute("body_rel", &json!({"params":{"bodyA":"日","bodyB":"木"}})).is_err());
        assert!(compute("bogus", &json!({})).is_err());
        assert!(compute(
            "combust",
            &json!({"params":{"body":"木"},"snapshot":{"objects":{"木":{"lon":20}}}})
        )
        .is_err());
    }
}
