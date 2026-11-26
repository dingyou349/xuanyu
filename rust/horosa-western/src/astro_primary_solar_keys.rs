//! Windows pd_engine.py::key_placidus_true_solar_arc and
//! key_symbolic_solar_arc. These are PER-EVENT solar-motion root solves,
//! not the chart-wide Kepler/Brahe daily-motion multiplier.
//! Kept independent of the Swiss session for exact original-source goldens.
pub(super) fn solar_arc_years<F>(
    arc: f64,
    symbolic_longitude: bool,
    mut sun_position: F,
) -> Result<f64, String>
where
    F: FnMut(f64, bool) -> Result<f64, String>,
{
    if !arc.is_finite() {
        return Err("主限太阳时钥要求有限方向弧".into());
    }
    let a = if symbolic_longitude { arc.abs() } else { arc };
    let natal = sun_position(0.0, symbolic_longitude)?;
    if !natal.is_finite() {
        return Err("主限太阳时钥本命太阳位置无效".into());
    }
    let target = natal + a;
    let accumulated = |days: f64, f: &mut F| -> Result<f64, String> {
        if !days.is_finite() || days.abs() > 100_000.0 {
            return Err("主限太阳时钥迭代超出有效日数".into());
        }
        let pos = f(days, symbolic_longitude)?;
        if !pos.is_finite() {
            return Err("主限太阳时钥太阳星历无效".into());
        }
        // Python round() uses ties-to-even. Rust's ordinary round() does
        // not, so use the exact Python semantics for the 360-degree unwrap.
        let wraps = ((target - pos) / 360.0).round_ties_even();
        Ok(pos + 360.0 * wraps - target)
    };
    let mut d0 = a * 0.98;
    let mut d1 = a * 1.05 + 0.5;
    let mut f0 = accumulated(d0, &mut sun_position)?;
    let mut f1 = accumulated(d1, &mut sun_position)?;
    // Exact source secant count and termination. No linear approximation
    // or substitution of chart-wide solar daily speed.
    for _ in 0..60 {
        if (f1 - f0).abs() < 1e-12 {
            break;
        }
        let d2 = d1 - f1 * (d1 - d0) / (f1 - f0);
        d0 = d1;
        f0 = f1;
        d1 = d2;
        f1 = accumulated(d2, &mut sun_position)?;
        if f1.abs() < 1e-9 {
            break;
        }
    }
    if !d1.is_finite() {
        return Err("主限太阳时钥未收敛到有效应期".into());
    }
    Ok(if symbolic_longitude && arc < 0.0 { -d1 } else { d1 })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn windows_original_true_solar_keys_real_swiss_epoch_and_arc_goldens() {
        // Windows pd_engine.py::key_placidus_true_solar_arc /
        // key_symbolic_solar_arc were actually executed against the SAME
        // unmodified Swiss Ephemeris C source and bundled .se1 data. These
        // are not fitted constants, mock or linearized solar positions.
        let ep = horosa_ephe::EphemerisSession::new(None)
            .expect("bundled native Swiss session");
        // (natal JD UT, signed direction arc, expected RA-key age,
        //  expected ecliptic-longitude symbolic-solar-arc age).
        let goldens = [
            (2451545.0, -120.25, -121.12464812445211, -120.18532378772225),
            (2451545.0, -58.4, -54.28464550699259, -57.56939597178622),
            (2451545.0, -9.611153258212141, -8.67546173965981, -9.42694338445111),
            (2451545.0, 8.423594058688536, 7.66865480921217, 8.26191070846970),
            (2451545.0, 120.25, 123.65636939356658, 120.18532378772225),
            (2451545.0, 290.0, 299.13631320555641, 295.98667369243316),
            (2460400.7541666666, -120.25, -118.38548024174078, -124.85482543615122),
            (2460400.7541666666, -9.611153258212141, -10.55878051222329, -9.75886999918049),
            (2460400.7541666666, 8.423594058688536, 9.21220137421120, 8.55031099145426),
            (2460400.7541666666, 58.4, 60.86307019359826, 60.09258242034329),
            (2460400.7541666666, 120.25, 121.40188514925562, 124.85482543615122),
            (2447600.5, -120.25, -115.98713198508402, -124.24258664716884),
            (2447600.5, -9.611153258212141, -10.41854376551215, -9.67442948794780),
            (2447600.5, 8.423594058688536, 9.23703614291877, 8.47608974051560),
            (2447600.5, 120.25, 122.79303835116892, 124.24258664716884),
        ];
        for (jd, arc, ra_age, lon_age) in goldens {
            for (longitude, wanted) in [(false, ra_age), (true, lon_age)] {
                let actual = solar_arc_years(arc, longitude, |delta, use_lon| {
                    let flags = horosa_ephe::SWIEPH
                        | horosa_ephe::SPEED
                        | if use_lon { 0 } else { horosa_ephe::EQUATORIAL };
                    Ok(ep.planet(jd + delta, 0, flags)?[0])
                })
                .expect("source-directed real solar arc");
                assert!((actual-wanted).abs() < 1e-6,
                    "natalJD={jd} arc={arc} longitude={longitude}: {actual} != {wanted}");
            }
        }
    }
    #[test]
    fn original_360_unwrap_and_negative_symbolic_direction() {
        let solar = |d: f64, _| Ok((355.0 + d).rem_euclid(360.0));
        assert!((solar_arc_years(30.0, false, solar).unwrap() - 30.0).abs() < 1e-8);
        assert!((solar_arc_years(-30.0, false, solar).unwrap() + 30.0).abs() < 1e-8);
        assert!((solar_arc_years(-30.0, true, solar).unwrap() + 30.0).abs() < 1e-8);
    }
}
