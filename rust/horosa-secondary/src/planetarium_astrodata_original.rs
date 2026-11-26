//! Real Rust ports of original Windows planetariumProjection.js (22 exports)
//! and AstrodataPage.js iframe zoom geometry (3 exports).
//! Tests compare unchanged original JS functions directly executed by Node.
use serde_json::{json, Value};
use std::f64::consts::PI;
fn v<'a>(a: &'a [Value], i: usize) -> &'a Value {
    a.get(i).unwrap_or(&Value::Null)
}
fn n(x: &Value) -> f64 {
    if x.is_null() {
        return 0.;
    }
    if let Some(q) = x.as_f64() {
        return q;
    }
    if let Some(s) = x.as_str() {
        return if s.trim().is_empty() {
            0.
        } else {
            s.trim().parse().unwrap_or(f64::NAN)
        };
    }
    if let Some(b) = x.as_bool() {
        return if b { 1. } else { 0. };
    }
    f64::NAN
}
fn q(x: &Value) -> Result<f64, String> {
    let z = n(x);
    if z.is_finite() {
        Ok(z)
    } else {
        Err("nonfinite planetarium number".into())
    }
}
fn number(x: f64) -> Value {
    if x.is_finite() {
        json!(x)
    } else {
        Value::Null
    }
}
fn rad(x: f64) -> f64 {
    x * PI / 180.
}
fn deg(x: f64) -> f64 {
    x * 180. / PI
}
fn norm(x: f64) -> f64 {
    ((x % 360.) + 360.) % 360.
}
fn clamp(x: f64, mi: f64, ma: f64) -> f64 {
    x.max(mi).min(ma)
}
fn gmst(jd: f64) -> f64 {
    let d = jd - 2451545.;
    let t = d / 36525.;
    norm(280.46061837 + 360.98564736629 * d + 0.000387933 * t * t - t * t * t / 38710000.)
}
fn obliquity(jd: f64) -> f64 {
    let t = (jd - 2451545.) / 36525.;
    (23. * 3600. + 26. * 60. + 21.448 - 46.8150 * t - 0.00059 * t * t + 0.001813 * t * t * t)
        / 3600.
}
fn nutation(jd: f64) -> f64 {
    let t = (jd - 2451545.) / 36525.;
    let omega = rad(125.04452 - 1934.136261 * t);
    let ls = rad(280.4665 + 36000.7698 * t);
    let lm = rad(218.3165 + 481267.8813 * t);
    (-17.20 * omega.sin() - 1.32 * (2. * ls).sin() - 0.23 * (2. * lm).sin()
        + 0.21 * (2. * omega).sin())
        / 3600.
}
fn sidereal(jd: f64) -> f64 {
    norm(gmst(jd) + nutation(jd) * rad(obliquity(jd)).cos())
}
fn refraction(alt: f64) -> f64 {
    if !alt.is_finite() || alt < -1. {
        return 0.;
    }
    let arg = alt + 10.3 / (alt + 5.11);
    let mut r = 1.02 / rad(arg).tan();
    r *= 1000. / 1010. * 283. / (273. + 20.);
    r.max(0.) / 60.
}
fn eq(ra: f64, decl: f64) -> Value {
    json!({"ra":ra,"decl":decl})
}
fn ecliptic(lon: f64, lat: f64, jd: Option<f64>) -> Value {
    if !lon.is_finite() || !lat.is_finite() {
        return Value::Null;
    }
    let e = rad(jd.map(obliquity).unwrap_or(23.4392911));
    let (lon, lat) = (rad(lon), rad(lat));
    let sd = lat.sin() * e.cos() + lat.cos() * e.sin() * lon.sin();
    let dec = clamp(sd, -1., 1.).asin();
    let y = lon.sin() * e.cos() - lat.tan() * e.sin();
    let x = lon.cos();
    eq(norm(deg(y.atan2(x))), deg(dec))
}
fn galactic(l: f64, b: f64) -> Value {
    let (ap, dp, ln) = (rad(192.85948), rad(27.12825), rad(122.93192));
    let (l, b) = (rad(l), rad(b));
    let sd = dp.sin() * b.sin() + dp.cos() * b.cos() * (ln - l).cos();
    let dec = clamp(sd, -1., 1.).asin();
    let y = b.cos() * (ln - l).sin();
    let x = dp.cos() * b.sin() - dp.sin() * b.cos() * (ln - l).cos();
    eq(norm(deg(ap + y.atan2(x))), deg(dec))
}
fn angles(jd: f64) -> (f64, f64, f64) {
    let t = (jd - 2451545.) / 36525.;
    (
        (2306.2181 * t + 0.30188 * t * t + 0.017998 * t * t * t) / 3600.,
        (2306.2181 * t + 1.09468 * t * t + 0.018203 * t * t * t) / 3600.,
        (2004.3109 * t - 0.42665 * t * t - 0.041833 * t * t * t) / 3600.,
    )
}
fn matrix(jd: f64) -> [f64; 9] {
    let (a, b, c) = angles(jd);
    let (cz, sz) = (rad(a).cos(), rad(a).sin());
    let (c_big, s_big) = (rad(b).cos(), rad(b).sin());
    let (ct, st) = (rad(c).cos(), rad(c).sin());
    [
        cz * ct * c_big - sz * s_big,
        -sz * ct * c_big - cz * s_big,
        -st * c_big,
        cz * ct * s_big + sz * c_big,
        -sz * ct * s_big + cz * c_big,
        -st * s_big,
        cz * st,
        -sz * st,
        ct,
    ]
}
fn apply(m: &[f64; 9], ra: f64, decl: f64) -> Value {
    let (ra, dec) = (rad(ra), rad(decl));
    let cd = dec.cos();
    let (x, y, z) = (cd * ra.cos(), cd * ra.sin(), dec.sin());
    let xx = m[0] * x + m[1] * y + m[2] * z;
    let yy = m[3] * x + m[4] * y + m[5] * z;
    let zz = m[6] * x + m[7] * y + m[8] * z;
    eq(norm(deg(yy.atan2(xx))), deg(clamp(zz, -1., 1.).asin()))
}
fn precess(ra: f64, decl: f64, jd: f64) -> Value {
    if !ra.is_finite() || !decl.is_finite() || !jd.is_finite() {
        return Value::Null;
    }
    apply(&matrix(jd), ra, decl)
}
fn j2000(item: &Value) -> bool {
    if item.is_null() {
        return false;
    }
    item["epoch"] == "J2000"
        || item["kind"] == "catalogStar"
        || (item.get("raJ2000").is_some() && n(&item["raJ2000"]).is_finite())
}
fn observer(obs: &Value, key: &str) -> f64 {
    let x = &obs[key];
    if x.is_null() {
        0.
    } else {
        let y = n(x);
        if y == 0. {
            0.
        } else {
            y
        }
    }
}
fn horizontal(ra: f64, dec: f64, jd: f64, obs: &Value, apply_refraction: bool) -> Value {
    if !ra.is_finite() || !dec.is_finite() || !jd.is_finite() {
        return Value::Null;
    }
    let lat = rad(observer(obs, "lat"));
    let dec = rad(dec);
    let lst = norm(sidereal(jd) + observer(obs, "lon"));
    let ha = rad(norm(lst - ra));
    let sin_alt = dec.sin() * lat.sin() + dec.cos() * lat.cos() * ha.cos();
    let alt = clamp(sin_alt, -1., 1.).asin();
    let az = (-ha.sin()).atan2(dec.tan() * lat.cos() - lat.sin() * ha.cos());
    let true_alt = deg(alt);
    json!({"altitudeTrue":true_alt,
      "altitudeAppa":if apply_refraction{true_alt+refraction(true_alt)}else{true_alt},
      "azimuth":norm(norm(deg(az))+180.)})
}
fn project(item: &Value, jd: f64, obs: &Value, apply_refraction: bool) -> Value {
    let mut ra = item["ra"].as_f64().unwrap_or(f64::NAN);
    let mut dec = item["decl"].as_f64().unwrap_or(f64::NAN);
    let mut base_ra = None;
    let mut base_dec = None;
    if j2000(item) && jd.is_finite() {
        let x = item["raJ2000"]
            .as_f64()
            .filter(|x| x.is_finite())
            .unwrap_or(ra);
        let y = item["declJ2000"]
            .as_f64()
            .filter(|x| x.is_finite())
            .unwrap_or(dec);
        let pr = precess(x, y, jd);
        if let (Some(new_ra), Some(new_dec)) = (pr["ra"].as_f64(), pr["decl"].as_f64()) {
            ra = new_ra;
            dec = new_dec;
            base_ra = Some(x);
            base_dec = Some(y);
        }
    }
    if (!ra.is_finite() || !dec.is_finite()) && item.get("lon").is_some() {
        let pr = ecliptic(n(&item["lon"]), observer(item, "lat"), Some(jd));
        if let (Some(new_ra), Some(new_dec)) = (pr["ra"].as_f64(), pr["decl"].as_f64()) {
            ra = new_ra;
            dec = new_dec;
        }
    }
    let hor = horizontal(ra, dec, jd, obs, apply_refraction);
    if hor.is_null() {
        return item.clone();
    }
    let mut out = item.as_object().cloned().unwrap_or_default();
    if let (Some(x), Some(y)) = (base_ra, base_dec) {
        out.insert("raJ2000".into(), json!(x));
        out.insert("declJ2000".into(), json!(y));
        out.insert("epoch".into(), json!("date"));
    }
    out.insert("ra".into(), json!(ra));
    out.insert("decl".into(), json!(dec));
    for (key, val) in hor.as_object().unwrap() {
        out.insert(key.clone(), val.clone());
    }
    let visible = hor["altitudeAppa"].as_f64().unwrap_or(-1.) > 0.;
    out.insert("visible".into(), json!(visible));
    out.insert(
        "horizonState".into(),
        json!(if visible { "可见" } else { "地平线下" }),
    );
    Value::Object(out)
}
fn rise(ra: f64, decl: f64, jd: f64, obs: &Value, h0: f64) -> Value {
    let lat = rad(observer(obs, "lat"));
    let dec = rad(decl);
    let lst = norm(sidereal(jd) + observer(obs, "lon"));
    let ha = norm(lst - ra);
    let hs = if ha > 180. { ha - 360. } else { ha };
    let transit = jd + (-hs / 360.98564736629);
    let cosh = (rad(h0).sin() - lat.sin() * dec.sin()) / (lat.cos() * dec.cos());
    if cosh < -1. {
        return json!({"transitJd":transit,"circumpolar":true});
    }
    if cosh > 1. {
        return json!({"transitJd":transit,"neverRises":true});
    }
    let h = deg(clamp(cosh, -1., 1.).acos());
    let dt = h / 360.98564736629;
    json!({"transitJd":transit,"riseJd":transit-dt,"setJd":transit+dt})
}
fn sun(jd: f64) -> f64 {
    let t = (jd - 2451545.) / 36525.;
    let l0 = norm(280.46646 + 36000.76983 * t + 0.0003032 * t * t);
    let m = rad(norm(357.52911 + 35999.05029 * t - 0.0001537 * t * t));
    let c = (1.914602 - 0.004817 * t - 0.000014 * t * t) * m.sin()
        + (0.019993 - 0.000101 * t) * (2. * m).sin()
        + 0.000289 * (3. * m).sin();
    norm(l0 + c)
}
pub fn compute(
    family: &str,
    method: &str,
    a: &[Value],
    declared_zoom: Option<&Value>,
) -> Result<Value, String> {
    if a.len() > 9 {
        return Err("too many source arguments".into());
    }
    if family == "astrodata" {
        return match method {
            "readFrameHostZoom" => {
                let z = declared_zoom.map(n).unwrap_or(1.);
                Ok(number(
                    if z > 0. && z.is_finite() && (z - 1.).abs() >= 0.001 {
                        z
                    } else {
                        1.
                    },
                ))
            }
            "frameCounterZoom" => {
                let z = a.first().map(n).unwrap_or(0.);
                if !z.is_finite() || z <= 0. || (z - 1.).abs() < 0.001 {
                    Ok(json!(""))
                } else {
                    let rounded = (1. / z * 1e6 + 0.5).floor() / 1e6;
                    Ok(json!(rounded.to_string()))
                }
            }
            "frameMinHeight" => Ok(json!("300px")),
            _ => Err("unknown source Astrodata method".into()),
        };
    }
    if family != "planetarium" {
        return Err("unknown source module".into());
    }
    let x = if matches!(
        method,
        "applyPrecessionMatrixInto" | "isJ2000Item" | "projectedEquatorialItem"
    ) {
        0.
    } else {
        q(v(a, 0))?
    };
    let y = || q(v(a, 1));
    let z = || q(v(a, 2));
    Ok(match method {
        "degToRad" => number(rad(x)),
        "radToDeg" => number(deg(x)),
        "clamp" => number(clamp(x, y()?, z()?)),
        "normalizeDegrees" => number(norm(x)),
        "gmstDegrees" => number(gmst(x)),
        "meanObliquityDeg" => number(obliquity(x)),
        "nutationLongitudeDeg" => number(nutation(x)),
        "apparentSiderealDegrees" => number(sidereal(x)),
        "atmosphericRefractionDeg" => number(refraction(x)),
        "eclipticToEquatorial" => ecliptic(x, y()?, a.get(2).map(n).filter(|v| v.is_finite())),
        "galacticToEquatorial" => galactic(x, y()?),
        "precessionAnglesJ2000ToDate" => {
            let (za, zb, th) = angles(x);
            json!({"zeta":za,"z":zb,"theta":th})
        }
        "precessionMatrixJ2000ToDate" => json!(matrix(x)),
        "applyPrecessionMatrixInto" => {
            let entries = v(a, 0).as_array().ok_or("matrix array missing")?;
            if entries.len() != 9 {
                return Err("matrix must contain nine numbers".into());
            }
            let mut m = [0.; 9];
            for (i, e) in entries.iter().enumerate() {
                m[i] = q(e)?
            }
            apply(&m, y()?, z()?)
        }
        "precessJ2000ToDate" => precess(x, y()?, z()?),
        "isJ2000Item" => json!(j2000(v(a, 0))),
        "equatorialToHorizontal" => horizontal(
            x,
            y()?,
            z()?,
            v(a, 3),
            a.get(4).map(Value::as_bool).flatten().unwrap_or(true),
        ),
        "projectedEquatorialItem" => project(
            v(a, 0),
            y()?,
            v(a, 2),
            a.get(3).map(Value::as_bool).flatten().unwrap_or(true),
        ),
        "localSiderealDeg" => number(norm(sidereal(x) + y()?)),
        "hourAngleDeg" => number(norm(norm(sidereal(x) + y()?) - z()?)),
        "riseTransitSet" => rise(
            x,
            y()?,
            z()?,
            v(a, 3),
            a.get(4).and_then(Value::as_f64).unwrap_or(-0.5667),
        ),
        "sunEclipticLongitude" => number(sun(x)),
        _ => return Err("unknown source planetarium operation".into()),
    })
}
pub fn from_request(p: &Value) -> Result<Value, String> {
    let family = p["family"].as_str().ok_or("original family missing")?;
    let method = p["method"].as_str().ok_or("original method missing")?;
    let a = p["args"].as_array().ok_or("arguments missing")?;
    compute(family, method, a, p.get("declaredZoom"))
}
#[cfg(test)]
mod tests {
    use super::*;
    fn close(a: &Value, b: &Value) -> bool {
        match (a, b) {
            (Value::Number(x), Value::Number(y)) => {
                if let (Some(x), Some(y)) = (x.as_f64(), y.as_f64()) {
                    let error = (x - y).abs();
                    error <= 2e-8 || error <= 1e-10 * x.abs().max(y.abs())
                } else {
                    false
                }
            }
            (Value::Array(x), Value::Array(y)) => {
                x.len() == y.len() && x.iter().zip(y).all(|(a, b)| close(a, b))
            }
            (Value::Object(x), Value::Object(y)) => {
                x.len() == y.len() && x.iter().all(|(k, v)| y.get(k).is_some_and(|u| close(v, u)))
            }
            _ => a == b,
        }
    }
    #[test]
    fn true_original_windows_25_planetarium_and_astrodata_functions_source_oracle() {
        let o: Value = serde_json::from_str(include_str!(
            "../resources/test-data/planetarium-astrodata-original-js-oracle.json"
        ))
        .unwrap();
        let cases = o["cases"].as_array().unwrap();
        assert_eq!(cases.len(), 3619);
        let mut methods = std::collections::HashSet::new();
        for (i, c) in cases.iter().enumerate() {
            let family = c["family"].as_str().unwrap();
            let method = c["method"].as_str().unwrap();
            methods.insert(format!("{family}/{method}"));
            let args = c["args"].as_array().unwrap();
            let result = compute(family, method, args, c.get("declaredZoom"));
            let got = result.unwrap_or_else(|e| panic!("source {i} {family}.{method}: {e}"));
            assert!(
                close(&c["expected"], &got),
                "original Windows {i} {family}/{method}: inputs={} original={} rust={got}",
                c["args"],
                c["expected"]
            );
        }
        assert_eq!(methods.len(), 25);
    }
    #[test]
    fn public_kernel_true_kernel_and_invalid_rejection() {
        for (family, method, args) in [
            ("planetarium", "gmstDegrees", json!([2451545.])),
            (
                "planetarium",
                "projectedEquatorialItem",
                json!([{"ra":60.,"decl":20.},2451545.,{"lat":40.,"lon":116.}]),
            ),
            ("astrodata", "frameCounterZoom", json!([0.8])),
        ] {
            let input = json!({"family":family,"method":method,"args":args});
            let result = from_request(&input).unwrap();
            assert!(!result.is_null(), "real source kernel must return data");
            assert!(close(
                &result,
                &compute(family, method, input["args"].as_array().unwrap(), None).unwrap()
            ));
        }
        assert!(compute("planetarium", "fictional", &[], None).is_err());
    }
}
