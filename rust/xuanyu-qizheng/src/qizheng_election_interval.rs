//! Exact source-style half-open interval kernel shared by Qizheng election trees.
//! The original source is election_scan.py + election_scan_kernel.py.
//! This module does NOT claim real-Swiss ephemeris time range coverage yet.
use serde_json::{json, Value};
use std::cmp::Ordering;
type Interval = (f64, f64);

fn num(v: &Value) -> Result<f64, String> {
    let x = v.as_f64().ok_or("non-numeric interval coordinate")?;
    if !x.is_finite() || x.abs() > 1e12 {
        return Err("invalid finite interval coordinate".into());
    }
    Ok(x)
}
fn domain(req: &Value) -> Result<Interval, String> {
    let d = req["domain"].as_array().ok_or("interval domain missing")?;
    if d.len() != 2 {
        return Err("interval domain must be [start,end]".into());
    }
    let (a, b) = (num(&d[0])?, num(&d[1])?);
    if b <= a || b - a > 93. {
        return Err("invalid interval domain (maximum 93 days)".into());
    }
    Ok((a, b))
}
fn ranges(x: &Value) -> Result<Vec<Interval>, String> {
    let a = x.as_array().ok_or("intervals must be an array")?;
    if a.len() > 10000 {
        return Err("interval set exceeds 10000 entries".into());
    }
    a.iter()
        .map(|v| {
            let e = v.as_array().ok_or("interval entry must be [start,end]")?;
            if e.len() != 2 {
                return Err("interval entry must contain two numbers".into());
            }
            Ok((num(&e[0])?, num(&e[1])?))
        })
        .collect()
}
fn norm(ivs: &[Interval]) -> Vec<Interval> {
    let mut sorted: Vec<_> = ivs.iter().copied().filter(|(s, e)| e > s).collect();
    sorted.sort_by(|a, b| {
        a.0.partial_cmp(&b.0)
            .unwrap_or(Ordering::Equal)
            .then_with(|| a.1.partial_cmp(&b.1).unwrap_or(Ordering::Equal))
    });
    let mut out: Vec<Interval> = Vec::new();
    for (s, e) in sorted {
        if let Some(last) = out.last_mut() {
            if s <= last.1 {
                last.1 = last.1.max(e);
                continue;
            }
        }
        out.push((s, e));
    }
    out
}
fn and(a: &[Interval], b: &[Interval]) -> Vec<Interval> {
    let (a, b) = (norm(a), norm(b));
    let (mut out, mut i, mut j) = (Vec::new(), 0, 0);
    while i < a.len() && j < b.len() {
        let s = a[i].0.max(b[j].0);
        let e = a[i].1.min(b[j].1);
        if e > s {
            out.push((s, e));
        }
        if a[i].1 < b[j].1 {
            i += 1
        } else {
            j += 1
        }
    }
    out
}
fn or(a: &[Interval], b: &[Interval]) -> Vec<Interval> {
    norm(&a.iter().chain(b.iter()).copied().collect::<Vec<_>>())
}
fn not(a: &[Interval], (d0, d1): Interval) -> Vec<Interval> {
    let mut out = Vec::new();
    let mut cur = d0;
    for (lo, hi) in norm(a) {
        let (s, e) = (lo.max(d0), hi.min(d1));
        if e <= s {
            continue;
        }
        if s > cur {
            out.push((cur, s))
        }
        cur = cur.max(e);
    }
    if cur < d1 {
        out.push((cur, d1))
    }
    out
}
fn xor(sets: &[Vec<Interval>], (d0, d1): Interval) -> Vec<Interval> {
    let mut ev = Vec::new();
    for ivs in sets {
        for (lo, hi) in norm(ivs) {
            let (s, e) = (lo.max(d0), hi.min(d1));
            if e > s {
                ev.push((s, 1i32));
                ev.push((e, -1i32));
            }
        }
    }
    if ev.is_empty() {
        return Vec::new();
    }
    ev.sort_by(|a, b| {
        a.0.partial_cmp(&b.0)
            .unwrap_or(Ordering::Equal)
            .then(a.1.cmp(&b.1))
    });
    let (mut out, mut depth, mut prev) = (Vec::new(), 0i32, None::<f64>);
    for (x, delta) in ev {
        if let Some(p) = prev {
            if x > p && depth % 2 == 1 {
                out.push((p, x));
            }
        }
        depth += delta;
        prev = Some(x);
    }
    norm(&out)
}
// Original 60-iteration sign-change bisection with wrap-guard.
fn roots<F: Fn(f64) -> f64>(f: &F, jd0: f64, jd1: f64, step: f64) -> Vec<f64> {
    let mut out = Vec::new();
    let n = (((jd1 - jd0) / step) as usize).max(1);
    let (mut d0, mut f0) = (jd0, f(jd0));
    for i in 1..=n + 1 {
        let d1 = (jd0 + (i as f64) * step).min(jd1);
        if d1 <= d0 {
            break;
        }
        let f1 = f(d1);
        if f0 == 0. {
            out.push(d0)
        } else if f0 * f1 < 0. && (f1 - f0).abs() < 90. {
            let (mut a, mut b, mut fa) = (d0, d1, f0);
            for _ in 0..60 {
                let mid = 0.5 * (a + b);
                let fm = f(mid);
                if fa * fm <= 0. {
                    b = mid
                } else {
                    a = mid;
                    fa = fm
                }
            }
            out.push(0.5 * (a + b));
        }
        d0 = d1;
        f0 = f1;
        if d1 >= jd1 {
            break;
        }
    }
    out
}
fn flips<F: Fn(f64) -> bool>(pred: &F, jd0: f64, jd1: f64, step: f64, iters: usize) -> Vec<f64> {
    let mut flips = Vec::new();
    let n = (((jd1 - jd0) / step) as usize).max(1);
    let (mut d0, mut p0) = (jd0, pred(jd0));
    for i in 1..=n + 1 {
        let d1 = (jd0 + (i as f64) * step).min(jd1);
        if d1 <= d0 {
            break;
        }
        let p1 = pred(d1);
        if p1 != p0 {
            let (mut a, mut b) = (d0, d1);
            for _ in 0..iters {
                let mid = 0.5 * (a + b);
                if pred(mid) == p0 {
                    a = mid
                } else {
                    b = mid
                }
            }
            flips.push(0.5 * (a + b));
        }
        d0 = d1;
        p0 = p1;
        if d1 >= jd1 {
            break;
        }
    }
    flips
}
pub(crate) fn true_intervals<F: Fn(f64) -> bool>(
    pred: &F,
    jd0: f64,
    jd1: f64,
    step: f64,
) -> Vec<Interval> {
    let mut pts = vec![jd0];
    pts.extend(flips(pred, jd0, jd1, step, 40));
    pts.push(jd1);
    let mut out = Vec::new();
    for p in pts.windows(2) {
        let (s, e) = (p[0], p[1]);
        if e > s && pred(0.5 * (s + e)) {
            out.push((s, e))
        }
    }
    norm(&out)
}
fn negative_intervals<F: Fn(f64) -> f64>(g: &F, jd0: f64, jd1: f64, step: f64) -> Vec<Interval> {
    let n = (((jd1 - jd0) / step) as usize).max(1);
    let mut xs: Vec<f64> = (0..=n).map(|i| jd0 + (i as f64) * step).collect();
    if *xs.last().unwrap() < jd1 {
        xs.push(jd1)
    } else {
        *xs.last_mut().unwrap() = jd1
    }
    let gs: Vec<_> = xs.iter().map(|x| g(*x)).collect();
    let mut roots_found = Vec::new();
    for i in 0..xs.len() - 1 {
        let (f0, f1) = (gs[i], gs[i + 1]);
        if f0 == 0. {
            roots_found.push(xs[i])
        } else if f0 * f1 < 0. && (f1 - f0).abs() < 90. {
            let (mut a, mut b, mut fa) = (xs[i], xs[i + 1], f0);
            for _ in 0..60 {
                let mid = 0.5 * (a + b);
                let fm = g(mid);
                if fa * fm <= 0. {
                    b = mid
                } else {
                    a = mid;
                    fa = fm
                }
            }
            roots_found.push(0.5 * (a + b));
        }
    }
    for i in 1..xs.len().saturating_sub(1) {
        if !(gs[i - 1] > gs[i] && gs[i] <= gs[i + 1] && gs[i] > 0.) {
            continue;
        }
        let (mut a, mut b) = (xs[i - 1], xs[i + 1]);
        while b - a > 1e-4 {
            let m1 = a + (b - a) / 3.;
            let m2 = b - (b - a) / 3.;
            if g(m1) <= g(m2) {
                b = m2
            } else {
                a = m1
            }
        }
        let tmin = 0.5 * (a + b);
        if g(tmin) < 0. {
            let fine_l = ((tmin - xs[i - 1]) / 8.).max(1e-5);
            let fine_r = ((xs[i + 1] - tmin) / 8.).max(1e-5);
            roots_found.extend(roots(g, xs[i - 1], tmin, fine_l));
            roots_found.extend(roots(g, tmin, xs[i + 1], fine_r));
        }
    }
    roots_found.sort_by(|a, b| a.partial_cmp(b).unwrap_or(Ordering::Equal));
    let mut pts = vec![jd0];
    pts.extend(roots_found.into_iter().filter(|r| *r > jd0 && *r < jd1));
    pts.push(jd1);
    let mut out = Vec::new();
    for p in pts.windows(2) {
        if p[1] > p[0] && g(0.5 * (p[0] + p[1])) < 0. {
            out.push((p[0], p[1]))
        }
    }
    norm(&out)
}
fn registered(t: &str) -> Option<&'static [&'static str]> {
    match t {
        "body_in_gong" | "body_in_xiu" | "dignity" | "dignity_seven" | "deg_lord" => {
            Some(&["body", "values"])
        }
        "speed_state" | "combust" => Some(&["body"]),
        "day_night" => Some(&[]),
        "asc_gong" | "hua_lu" => Some(&["values"]),
        "body_rel" => Some(&["bodyA", "bodyB"]),
        _ => None,
    }
}
pub(crate) fn validate(root: &Value) -> Result<(), String> {
    let mut pending = vec![root];
    while let Some(node) = pending.pop() {
        let obj = node.as_object().ok_or("condition node must be an object")?;
        let kind = obj.get("type").and_then(Value::as_str).unwrap_or("");
        if ["all", "any", "not", "xor"].contains(&kind) {
            let children = node["conditions"]
                .as_array()
                .filter(|v| !v.is_empty())
                .ok_or_else(|| format!("group '{kind}' needs non-empty conditions"))?;
            if kind == "not" && children.len() != 1 {
                return Err("not group takes exactly one child".into());
            }
            pending.extend(children.iter().rev());
        } else {
            validate_leaf(kind, node)?;
        }
    }
    Ok(())
}

fn validate_leaf(t: &str, node: &Value) -> Result<(), String> {
    let keys = registered(t).ok_or_else(|| format!("unknown condition type: '{t}'"))?;
    let empty_params = json!({});
    let params = node
        .get("params")
        .filter(|x| crate::qizheng_election_snapshot::source_truthy(x))
        .unwrap_or(&empty_params);
    for key in keys {
        // Source validator uses `key in params`, which also accepts lists and
        // strings; it raises TypeError for truthy scalar numbers and booleans.
        let present = match params {
            Value::Object(map) => map.contains_key(*key),
            Value::Array(values) => values.iter().any(|v| v.as_str() == Some(*key)),
            Value::String(value) => value.contains(*key),
            Value::Number(value) => {
                return Err(format!(
                    "argument of type '{}' is not iterable",
                    if value.is_i64() || value.is_u64() {
                        "int"
                    } else {
                        "float"
                    }
                ))
            }
            Value::Bool(_) => return Err("argument of type 'bool' is not iterable".into()),
            Value::Null => false,
        };
        if !present {
            return Err(format!("condition '{t}' missing param '{key}'"));
        }
    }
    Ok(())
}
struct Group<'a> {
    kind: &'a str,
    remaining: std::slice::Iter<'a, Value>,
    intersection: Option<Vec<Interval>>,
    union: Vec<Interval>,
    parity: Vec<Vec<Interval>>,
}

/// Evaluate a validated tree in source order, short-circuiting ALL on the first
/// empty intersection. Leaves are evaluated lazily by the caller.
pub(crate) fn eval_tree(
    root: &Value,
    domain: Interval,
    mut evaluate_leaf: impl FnMut(&Value) -> Result<Vec<Interval>, String>,
) -> Result<Vec<Interval>, String> {
    let mut groups = Vec::<Group>::new();
    let mut node = root;
    loop {
        let kind = node["type"].as_str().unwrap_or("");
        if ["all", "any", "not", "xor"].contains(&kind) {
            let mut remaining = node["conditions"].as_array().unwrap().iter();
            node = remaining.next().unwrap();
            groups.push(Group {
                kind,
                remaining,
                intersection: None,
                union: Vec::new(),
                parity: Vec::new(),
            });
            continue;
        }
        let mut result = evaluate_leaf(node)?;
        loop {
            let Some(group) = groups.last_mut() else {
                return Ok(result);
            };
            match group.kind {
                "all" => {
                    let matched = match group.intersection.take() {
                        Some(previous) => and(&previous, &result),
                        None => result,
                    };
                    if matched.is_empty() {
                        groups.pop();
                        result = matched;
                        continue;
                    }
                    group.intersection = Some(matched);
                }
                "any" => group.union.append(&mut result),
                "xor" => group.parity.push(result),
                "not" => {
                    groups.pop();
                    result = not(&result, domain);
                    continue;
                }
                _ => unreachable!("validated group"),
            }
            if let Some(next) = group.remaining.next() {
                node = next;
                break;
            }
            let completed = groups.pop().unwrap();
            result = match completed.kind {
                "any" => norm(&completed.union),
                "xor" => xor(&completed.parity, domain),
                _ => completed.intersection.unwrap(),
            };
        }
    }
}
fn numeric_spec(req: &Value) -> Result<(String, f64, f64, f64), String> {
    let s = &req["spec"];
    let kind = s["type"]
        .as_str()
        .ok_or("function spec type missing")?
        .to_string();
    if !["linear", "parabola", "sine", "jump"].contains(&kind.as_str()) {
        return Err("unknown function spec".into());
    }
    let center = num(&s["center"])?;
    let width = num(&s["width"])?;
    let rate = num(&s["rate"])?;
    Ok((kind, center, width, rate))
}
fn fn_of(kind: &str, center: f64, width: f64, rate: f64, x: f64) -> f64 {
    match kind {
        "linear" => x - center,
        "parabola" => (x - center) * (x - center) - width * width,
        "sine" => ((x - center) * rate).sin(),
        "jump" => {
            if x < center {
                x - center
            } else {
                x - center - 100.
            }
        }
        _ => 0.,
    }
}
fn pred_of(kind: &str, center: f64, width: f64, rate: f64, x: f64) -> bool {
    match kind {
        "linear" => x > center,
        "parabola" => (x - center).abs() < width,
        "sine" => ((x - center) * rate).sin() > 0.,
        _ => false,
    }
}
fn calculate(method: &str, r: &Value) -> Result<Value, String> {
    match method {
        "norm" => Ok(json!(norm(&ranges(&r["intervals"])?))),
        "and" => Ok(json!(and(&ranges(&r["a"])?, &ranges(&r["b"])?))),
        "or" => Ok(json!(or(&ranges(&r["a"])?, &ranges(&r["b"])?))),
        "not" => Ok(json!(not(&ranges(&r["a"])?, domain(r)?))),
        "xor" => {
            let sets = r["sets"].as_array().ok_or("xor sets missing")?;
            let sets = sets.iter().map(ranges).collect::<Result<Vec<_>, _>>()?;
            Ok(json!(xor(&sets, domain(r)?)))
        }
        "validate" => Ok(json!(validate(&r["tree"]).is_ok())),
        "tree" => {
            let d = domain(r)?;
            validate(&r["tree"])?;
            Ok(json!(eval_tree(&r["tree"], d, |node| ranges(
                &node["params"]["intervals"]
            ))?))
        }
        // Mathematical original-kernel functions exposed to Rust internal goldens,
        // not falsely advertised as ephemeris scan methods in the public RPC.
        "roots" | "negative" | "flips" | "true" => {
            let (a, b) = domain(r)?;
            let step = num(&r["step"])?;
            if step <= 0. || step > 20. {
                return Err("invalid scan step".into());
            }
            let (kind, center, width, rate) = numeric_spec(r)?;
            let f = |x| fn_of(&kind, center, width, rate, x);
            let pred = |x| pred_of(&kind, center, width, rate, x);
            if ["flips", "true"].contains(&method) && kind == "jump" {
                return Err("jump predicate not part of original boolean demo".into());
            }
            Ok(match method {
                "roots" => json!(roots(&f, a, b, step)),
                "negative" => json!(negative_intervals(&f, a, b, step)),
                "flips" => json!(flips(&pred, a, b, step, 40)),
                _ => json!(true_intervals(&pred, a, b, step)),
            })
        }
        _ => Err(format!("unknown election interval operation: {method}")),
    }
}
pub fn compute(method: &str, req: &Value) -> Result<Value, String> {
    // The public path is only an interval/tree kernel, never a simulated forecast.
    if !["norm", "and", "or", "not", "xor", "tree", "validate"].contains(&method) {
        return Err("only real supplied interval/tree operations available via RPC".into());
    }
    calculate(method, req)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn original_python_election_kernel_all_eleven_methods() {
        let gold: Value = serde_json::from_str(include_str!(
            "../test-data/qizheng-election-interval-original-oracle.json"
        ))
        .unwrap();
        let cases = gold["cases"].as_array().unwrap();
        assert_eq!(cases.len(), 1153);
        let mut seen = std::collections::BTreeSet::new();
        for (i, c) in cases.iter().enumerate() {
            let method = c["method"].as_str().unwrap();
            seen.insert(method);
            let actual = calculate(method, &c["request"])
                .unwrap_or_else(|err| panic!("case {i}/{method}: {err}"));
            let expected = &c["expected"];
            fn compare(a: &Value, b: &Value) -> bool {
                match (a, b) {
                    (Value::Array(x), Value::Array(y)) => {
                        x.len() == y.len() && x.iter().zip(y).all(|(a, b)| compare(a, b))
                    }
                    (Value::Number(x), Value::Number(y)) => {
                        (x.as_f64().unwrap() - y.as_f64().unwrap()).abs() < 2e-8
                    }
                    _ => a == b,
                }
            }
            assert!(
                compare(&actual, expected),
                "case {i} original {method}: got {actual}, expected {expected}"
            );
        }
        assert_eq!(seen.len(), 11);
    }
    #[test]
    fn seven_public_interval_rpc_methods_and_fail_closed() {
        let gold: Value = serde_json::from_str(include_str!(
            "../test-data/qizheng-election-interval-original-oracle.json"
        ))
        .unwrap();
        let mut tested = std::collections::BTreeSet::new();
        for c in gold["cases"].as_array().unwrap() {
            let method = c["method"].as_str().unwrap();
            if !["norm", "and", "or", "not", "xor", "tree", "validate"].contains(&method)
                || !tested.insert(method)
            {
                continue;
            }
            let mut params = c["request"].clone();
            params["method"] = json!(method);
            assert_eq!(compute(method, &params).unwrap(), c["expected"]);
        }
        assert_eq!(tested.len(), 7);
        assert!(compute("negative", &json!({})).is_err());
        assert!(compute("tree", &json!({"domain":[0.,1.],"tree":{"type":"foo"}})).is_err());
        assert!(compute("not", &json!({"a":[[0.,1.]],"domain":[5.,4.]})).is_err());
    }
}
