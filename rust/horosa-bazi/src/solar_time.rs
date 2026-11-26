//! Shared reference equation of time. Calendar adapters retain their own rounding.
pub(crate) fn equation_of_time_minutes(jd: f64) -> f64 {
    let t = (jd - 2451545.0) / 36525.0;
    let rad = std::f64::consts::PI / 180.0;
    let l0 = (280.46646 + 36000.76983 * t + 0.0003032 * t * t) % 360.0;
    let m = 357.52911 + 35999.05029 * t - 0.0001537 * t * t;
    let e = 0.016708634 - 0.000042037 * t - 0.0000001267 * t * t;
    let eps = 23.43929111 - (46.8150 * t + 0.00059 * t * t - 0.001813 * t * t * t) / 3600.0;
    let y = ((eps / 2.0) * rad).tan();
    let y2 = y * y;
    let eot = y2 * (2.0 * l0 * rad).sin() - 2.0 * e * (m * rad).sin()
        + 4.0 * e * y2 * (m * rad).sin() * (2.0 * l0 * rad).cos()
        - 0.5 * y2 * y2 * (4.0 * l0 * rad).sin()
        - 1.25 * e * e * (2.0 * m * rad).sin();
    (eot / rad) * 4.0
}
