//! Floating-point tie and boundary rules from StarQue v3.15.

use std::cmp::Ordering;

pub const TIE_EPS: f64 = 1e-9;

/// Normalize a cyclic coordinate and identify either edge with zero.
pub fn snap_mod(value: f64, period: f64) -> f64 {
    let wrapped = value.rem_euclid(period);
    if wrapped <= TIE_EPS || period - wrapped <= TIE_EPS {
        0.0
    } else {
        wrapped
    }
}

pub fn snap_integer(value: f64) -> f64 {
    let integer = value.round();
    if (value - integer).abs() <= TIE_EPS {
        integer
    } else {
        value
    }
}

/// Return the midpoint on the shorter arc of two degree longitudes.
/// Opposite endpoints have two equally near midpoints. Use the lower longitude.
pub fn near_midpoint(a: f64, b: f64) -> f64 {
    let midpoint = (a + b) / 2.0;
    let gap = (midpoint - a).abs();
    if (gap - 90.0).abs() <= TIE_EPS {
        return midpoint.rem_euclid(360.0).min((midpoint + 180.0).rem_euclid(360.0));
    }
    if gap > 90.0 { (midpoint + 180.0).rem_euclid(360.0) } else { midpoint }
}

/// The start cusp belongs to this house. The end cusp belongs to the next.
pub fn in_house_interval(lon: f64, cusp_start: f64, cusp_end: f64) -> bool {
    let distance = snap_mod(lon - cusp_start, 360.0);
    let width = (cusp_end - cusp_start).rem_euclid(360.0);
    width - distance > TIE_EPS
}

/// Sort by a finite numeric key, treating runs of adjacent close values as ties.
/// Preserve their original order when the secondary comparison is also equal.
pub fn sort_number_then<T>(
    rows: Vec<T>,
    key: impl Fn(&T) -> f64,
    compare_ties: impl Fn(&T, &T) -> Ordering,
) -> Vec<T> {
    let mut ranked: Vec<_> = rows.into_iter().enumerate()
        .map(|(index, row)| (key(&row), index, row))
        .collect();
    ranked.sort_by(|a, b| a.0.total_cmp(&b.0));
    for group in ranked.chunk_by_mut(|a, b| (a.0 - b.0).abs() <= TIE_EPS) {
        group.sort_by(|a, b| compare_ties(&a.2, &b.2).then_with(|| a.1.cmp(&b.1)));
    }
    ranked.into_iter().map(|(_, _, row)| row).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn adjacent_ties_use_secondary_keys_then_generation_order() {
        let rows = vec![
            ("z", 1.0 + 1.6e-9), ("a", 1.0 + 0.8e-9), ("a", 1.0),
            ("q", 0.5), ("b", 1.1),
        ];
        assert_eq!(
            sort_number_then(rows, |r| r.1, |a, b| a.0.cmp(b.0)),
            [("q", 0.5), ("a", 1.0 + 0.8e-9), ("a", 1.0), ("z", 1.0 + 1.6e-9), ("b", 1.1)],
        );
    }
}
