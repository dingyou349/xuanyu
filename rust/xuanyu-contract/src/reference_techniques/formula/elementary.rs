//! Elementary functions and special values in the mXparser 4.4.2 runtime.
//! See the accompanying mXparser BSD license in data/reference-catalogues.

use super::{flag, math, operators, Evaluation, Function, EPSILON};
use serde::Deserialize;
use std::{
    f64::consts::{E, LN_2, PI},
    sync::LazyLock,
};

pub(super) fn function(name: &str) -> Option<Function> {
    Some(match name {
        "sin" => (1, |a| direct(a[0], Trig::Sin)),
        "cos" => (1, |a| direct(a[0], Trig::Cos)),
        "tan" | "tg" => (1, |a| direct(a[0], Trig::Tan)),
        "ctg" | "cot" | "ctan" => (1, |a| direct(a[0], Trig::Cot)),
        "sec" => (1, |a| direct(a[0], Trig::Sec)),
        "csc" | "cosec" => (1, |a| direct(a[0], Trig::Csc)),
        "asin" | "arsin" | "arcsin" => (1, |a| inverse(a[0], &VALUES.asin, f64::asin)),
        "acos" | "arcos" | "arccos" => (1, |a| inverse(a[0], &VALUES.acos, f64::acos)),
        "atg" | "atan" | "arctg" | "arctan" => (1, |a| inverse(a[0], &VALUES.atan, f64::atan)),
        "actg" | "acot" | "actan" | "arcctg" | "arccot" | "arcctan" => (1, |a| {
            inverse(a[0], &VALUES.acot, |x| {
                (1.0 / x).atan() + if x < 0.0 { PI } else { 0.0 }
            })
        }),
        "arcsec" => (1, |a| inverse(a[0], &VALUES.asec, |x| (1.0 / x).acos())),
        "arccsc" => (1, |a| inverse(a[0], &VALUES.acsc, |x| (1.0 / x).asin())),
        "rad" => (1, |a| a[0] * 0.017453292519943295),
        "deg" => (1, |a| a[0] * 57.29577951308232),
        "sinh" => (1, |a| a[0].sinh()),
        "cosh" => (1, |a| a[0].cosh()),
        "tgh" | "tanh" => (1, |a| a[0].tanh()),
        "coth" | "ctgh" | "ctanh" => (1, |a| reciprocal(a[0].tanh())),
        "sech" => (1, |a| reciprocal(a[0].cosh())),
        "csch" | "cosech" => (1, |a| reciprocal(a[0].sinh())),
        "asinh" | "arsinh" | "arcsinh" => (1, |a| {
            let x = a[0];
            math::ln(x + (x * x + 1.0).sqrt())
        }),
        "acosh" | "arcosh" | "arccosh" => (1, |a| {
            let x = a[0];
            math::ln(x + (x * x - 1.0).sqrt())
        }),
        "atgh" | "atanh" | "arctgh" | "arctanh" => (1, |a| log_ratio(1.0 + a[0], 1.0 - a[0])),
        "acoth" | "actgh" | "actanh" | "arcoth" | "arccoth" | "arcctgh" | "arcctanh" => {
            (1, |a| log_ratio(a[0] + 1.0, a[0] - 1.0))
        }
        "asech" | "arsech" | "arcsech" => (1, |a| {
            let x = a[0];
            if x == 0.0 {
                f64::NAN
            } else {
                math::ln((1.0 + (1.0 - x * x).sqrt()) / x)
            }
        }),
        "acsch" | "arcsch" | "arccsch" | "acosech" | "arcosech" | "arccosech" => (1, |a| {
            let x = a[0];
            math::ln(reciprocal(x) + (1.0 + x * x).sqrt() / x.abs())
        }),
        "Sa" | "sinc" => (1, |a| sinc(PI * a[0])),
        "Sinc" => (1, |a| sinc(a[0])),
        "not" => (1, |a| operators::not(a[0])),
        "isNaN" => (1, |a| flag(a[0].is_nan())),
        "ulp" => (1, |a| ulp(a[0])),
        "root" => (2, |a| root(a[0], a[1])),
        "KDelta" => (2, |a| flag(a[0] == a[1])),
        "chi" => (3, |a| flag(a[0] > a[1] && a[0] < a[2])),
        "CHi" => (3, |a| flag(a[0] >= a[1] && a[0] <= a[2])),
        "Chi" => (3, |a| flag(a[0] >= a[1] && a[0] < a[2])),
        "cHi" => (3, |a| flag(a[0] > a[1] && a[0] <= a[2])),
        "LambW0" => (1, |a| lambert_principal(a[0])),
        _ => return None,
    })
}

#[derive(Deserialize)]
struct SpecialValues {
    direct: Vec<[Option<f64>; 8]>,
    asin: Vec<[Option<f64>; 3]>,
    acos: Vec<[Option<f64>; 3]>,
    atan: Vec<[Option<f64>; 3]>,
    acot: Vec<[Option<f64>; 3]>,
    asec: Vec<[Option<f64>; 3]>,
    acsc: Vec<[Option<f64>; 3]>,
    lambert: [f64; 12],
}

static VALUES: LazyLock<SpecialValues> = LazyLock::new(|| {
    serde_json::from_str(include_str!(
        "../../data/reference-catalogues/mxparser-4.4.2-elementary-values.json"
    ))
    .expect("valid reference elementary tables")
});

#[derive(Clone, Copy)]
enum Trig {
    Sin,
    Cos,
    Tan,
    Cot,
    Sec,
    Csc,
}

fn direct(x: f64, function: Trig) -> f64 {
    let sample = VALUES.direct.iter().find(|row| interval(x, row[0], row[1]));
    if let Some(row) = sample {
        return row[2 + function as usize].unwrap_or(f64::NAN);
    }
    match function {
        Trig::Sin => x.sin(),
        Trig::Cos => x.cos(),
        Trig::Tan => x.tan(),
        Trig::Cot => reciprocal(x.tan()),
        Trig::Sec => reciprocal(x.cos()),
        Trig::Csc => reciprocal(x.sin()),
    }
}

fn inverse(x: f64, table: &[[Option<f64>; 3]], fallback: fn(f64) -> f64) -> f64 {
    table
        .iter()
        .find(|row| interval(x, row[0], row[1]))
        .map_or_else(|| fallback(x), |row| row[2].unwrap_or(f64::NAN))
}

fn interval(x: f64, min: Option<f64>, max: Option<f64>) -> bool {
    min.zip(max)
        .is_some_and(|(min, max)| (min..=max).contains(&x))
}

fn reciprocal(x: f64) -> f64 {
    if x == 0.0 {
        f64::NAN
    } else {
        1.0 / x
    }
}

fn sinc(x: f64) -> f64 {
    if x == 0.0 {
        1.0
    } else {
        x.sin() / x
    }
}

fn log_ratio(numerator: f64, denominator: f64) -> f64 {
    if denominator == 0.0 {
        f64::NAN
    } else {
        0.5 * math::ln(numerator / denominator)
    }
}

fn ulp(x: f64) -> f64 {
    let x = x.abs();
    if x.is_infinite() {
        x
    } else if x == f64::MAX {
        x - x.next_down()
    } else {
        x.next_up() - x
    }
}

fn root(degree: f64, value: f64) -> f64 {
    if !degree.is_finite() || degree < -EPSILON {
        return f64::NAN;
    }
    if degree.abs() <= EPSILON {
        return if value.abs() <= EPSILON {
            0.0
        } else if (value - 1.0).abs() <= EPSILON {
            1.0
        } else {
            f64::NAN
        };
    }
    let degree = degree.floor() as i64;
    match degree {
        1 => value,
        2 => value.sqrt(),
        n if value < 0.0 && n % 2 == 1 => -math::pow(value.abs(), 1.0 / n as f64),
        _ if value >= 0.0 => math::pow(value, 1.0 / degree as f64),
        _ => f64::NAN,
    }
}

pub(super) fn tetration(base: f64, height: f64, evaluation: &mut Evaluation) -> f64 {
    if base.is_nan() || height.is_nan() {
        return f64::NAN;
    }
    if height == f64::INFINITY {
        let min = math::exp(-E);
        let max = math::exp(1.0 / E);
        if (base - min).abs() <= EPSILON {
            return 1.0 / E;
        }
        if (base - max).abs() <= EPSILON {
            return E;
        }
        return if base > max {
            f64::INFINITY
        } else if base > min {
            let negative_log = -math::ln(base);
            lambert_principal(negative_log) / negative_log
        } else {
            f64::NAN
        };
    }
    if height < -EPSILON {
        return f64::NAN;
    }
    if height.floor().max(0.0) == 0.0 {
        return if base.abs() <= EPSILON { f64::NAN } else { 1.0 };
    }
    if base == 0.0 || base == 1.0 {
        return base;
    }

    let mut value = base;
    let steps = height.floor() as usize;
    for _ in 1..steps {
        if !evaluation.step() {
            return f64::NAN;
        }
        let next = math::pow(base, value);
        if next == value || next.is_nan() {
            return next;
        }
        value = next;
    }
    value
}

fn lambert_principal(x: f64) -> f64 {
    const BRANCH_POINT: f64 = -0.36787944117144233;
    if x.abs() <= EPSILON {
        return 0.0;
    }
    if (x - BRANCH_POINT).abs() <= EPSILON {
        return -1.0;
    }
    if (x - 1.0).abs() <= EPSILON {
        return 0.5671432904097838;
    }
    if (x - E).abs() <= EPSILON {
        return 1.0;
    }
    if (x + 0.5 * LN_2).abs() <= EPSILON {
        return -LN_2;
    }
    if x < BRANCH_POINT {
        return f64::NAN;
    }
    let offset = x - BRANCH_POINT;
    if offset < 0.001 {
        let q = offset.sqrt();
        return VALUES
            .lambert
            .iter()
            .rev()
            .fold(0.0, |value, term| value * q + term);
    }

    let mut value = if x < 1.0 {
        let p = (5.43656365691809 * offset).sqrt();
        -1.0 + p * (1.0 + p * (-1.0 / 3.0 + p * 11.0 / 72.0))
    } else {
        let log = math::ln(x);
        if x > 3.0 {
            log - math::ln(log)
        } else {
            log
        }
    };
    let mut ratio = f64::NAN;
    for _ in 0..100 {
        let exponent = math::exp(value);
        let slope = value + 1.0;
        let residual = value * exponent - x;
        let delta = if value > 0.0 {
            residual / slope / exponent
        } else {
            residual / (exponent * slope - 0.5 * (slope + 1.0) * residual / slope)
        };
        value -= delta;
        let tolerance = f64::EPSILON * value.abs().max(1.0 / (slope.abs() * exponent));
        if delta.abs() < tolerance {
            return value;
        }
        ratio = (delta / tolerance).abs();
    }
    if (0.5..=1.5).contains(&ratio) {
        value
    } else {
        f64::NAN
    }
}
