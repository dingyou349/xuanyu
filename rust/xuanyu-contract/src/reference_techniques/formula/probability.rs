//! Probability distributions used by the mXparser 4.4.2 formula catalogue.
//! The error-function approximation and coefficients follow the pinned JAR.
//! See the accompanying mXparser BSD license in data/reference-catalogues.

use super::{flag, math, Function};
use serde::Deserialize;
use std::{f64::consts::SQRT_2, sync::LazyLock};

pub(super) fn function(name: &str) -> Option<Function> {
    Some(match name {
        "pUni" => (3, |a| uniform_density(a[0], a[1], a[2])),
        "cUni" => (3, |a| uniform_cdf(a[0], a[1], a[2])),
        "qUni" => (3, |a| uniform_quantile(a[0], a[1], a[2])),
        "pNor" => (3, |a| normal_density(a[0], a[1], a[2])),
        "cNor" => (3, |a| normal_cdf(a[0], a[1], a[2])),
        "qNor" => (3, |a| normal_quantile(a[0], a[1], a[2])),
        "erf" => (1, |a| error_function(a[0], false)),
        "erfc" => (1, |a| error_function(a[0], true)),
        "erfInv" => (1, |a| inverse_erf(a[0])),
        "erfcInv" => (1, |a| inverse_erfc(a[0])),
        _ => return None,
    })
}

fn uniform_density(x: f64, lower: f64, upper: f64) -> f64 {
    if upper < lower {
        f64::NAN
    } else if lower == upper {
        flag(x == lower)
    } else if x < lower || x > upper || x.is_infinite() {
        0.0
    } else {
        1.0 / (upper - lower)
    }
}

fn uniform_cdf(x: f64, lower: f64, upper: f64) -> f64 {
    if upper < lower {
        f64::NAN
    } else if x < lower || x == f64::NEG_INFINITY && lower != upper {
        0.0
    } else if x >= upper || x == f64::INFINITY {
        1.0
    } else {
        (x - lower) / (upper - lower)
    }
}

fn uniform_quantile(p: f64, lower: f64, upper: f64) -> f64 {
    if !(0.0..=1.0).contains(&p) || upper < lower {
        f64::NAN
    } else if p == 1.0 {
        upper
    } else if lower == upper {
        f64::NAN
    } else if p == 0.0 {
        lower
    } else {
        lower + p * (upper - lower)
    }
}

fn normal_density(x: f64, mean: f64, deviation: f64) -> f64 {
    if deviation < 0.0 {
        f64::NAN
    } else if deviation == 0.0 {
        flag(x == mean)
    } else if x.is_infinite() {
        0.0
    } else {
        let z = (x - mean) / deviation;
        math::exp(-0.5 * z * z) / (2.5066282746310007 * deviation)
    }
}

fn normal_cdf(x: f64, mean: f64, deviation: f64) -> f64 {
    if deviation < 0.0 {
        f64::NAN
    } else if deviation == 0.0 {
        flag(x >= mean)
    } else if x.is_infinite() {
        flag(x.is_sign_positive())
    } else {
        0.5 * error_function((mean - x) / (deviation * SQRT_2), true)
    }
}

fn normal_quantile(p: f64, mean: f64, deviation: f64) -> f64 {
    if !(0.0..=1.0).contains(&p) || deviation < 0.0 {
        f64::NAN
    } else if deviation == 0.0 {
        if p == 1.0 {
            mean
        } else {
            f64::NAN
        }
    } else if p == 0.0 {
        f64::NEG_INFINITY
    } else if p == 1.0 {
        f64::INFINITY
    } else {
        mean - (deviation * SQRT_2) * inverse_erfc(2.0 * p)
    }
}

#[derive(Deserialize)]
struct Coefficients {
    numerator: Vec<f64>,
    denominator: Vec<f64>,
}

impl Coefficients {
    fn polynomials(&self, x: f64) -> (f64, f64) {
        let evaluate = |coefficients: &[f64]| {
            let (last, lower) = coefficients.split_last().expect("nonempty polynomial");
            lower
                .iter()
                .rev()
                .fold(*last, |value, term| value * x + term)
        };
        (evaluate(&self.numerator), evaluate(&self.denominator))
    }

    fn ratio(&self, x: f64) -> f64 {
        let (numerator, denominator) = self.polynomials(x);
        numerator / denominator
    }
}

#[derive(Deserialize)]
struct ErrorFunctionCoefficients {
    erf: [Coefficients; 14],
    inverse: [Coefficients; 7],
}

static COEFFICIENTS: LazyLock<ErrorFunctionCoefficients> = LazyLock::new(|| {
    serde_json::from_str(include_str!(
        "../../data/reference-catalogues/mxparser-4.4.2-error-function-coefficients.json"
    ))
    .expect("valid reference error-function coefficients")
});

#[derive(Clone, Copy)]
struct Segment {
    upper: f64,
    shift: f64,
    baseline: f64,
}

impl Segment {
    const fn new(upper: f64, shift: f64, baseline: f64) -> Self {
        Self {
            upper,
            shift,
            baseline,
        }
    }
}

const ERFC_SEGMENTS: [Segment; 13] = [
    Segment::new(0.75, 0.5, 0.3440242111682892),
    Segment::new(1.25, 0.75, 0.4199909269809723),
    Segment::new(2.25, 1.25, 0.48986250162124634),
    Segment::new(3.5, 2.25, 0.5317370891571045),
    Segment::new(5.25, 3.5, 0.5489973425865173),
    Segment::new(8.0, 5.25, 0.5571740865707397),
    Segment::new(11.5, 8.0, 0.5609807968139648),
    Segment::new(17.0, 11.5, 0.5626493692398071),
    Segment::new(24.0, 17.0, 0.5634598135948181),
    Segment::new(38.0, 24.0, 0.5638477802276611),
    Segment::new(60.0, 38.0, 0.5640528202056885),
    Segment::new(85.0, 60.0, 0.5641309022903442),
    Segment::new(110.0, 85.0, 0.5641584396362305),
];

const INVERSE_TAIL: [Segment; 5] = [
    Segment::new(3.0, 1.125, 0.807220458984375),
    Segment::new(6.0, 3.0, 0.9399557113647461),
    Segment::new(18.0, 6.0, 0.9836282730102539),
    Segment::new(44.0, 18.0, 0.9971456527709961),
    Segment::new(f64::INFINITY, 44.0, 0.9994134902954102),
];

fn error_function(z: f64, complement: bool) -> f64 {
    if z.is_nan() {
        return z;
    }
    if z < 0.0 {
        return if !complement {
            -error_function(-z, false)
        } else if z < -0.5 {
            2.0 - error_function(-z, true)
        } else {
            1.0 + error_function(-z, false)
        };
    }
    if z < 0.5 {
        let value = if z < 1e-10 {
            z * 1.125 + z * 0.0033791670955125737
        } else {
            let (numerator, denominator) = COEFFICIENTS.erf[0].polynomials(z);
            z * 1.125 + z * numerator / denominator
        };
        return if complement { 1.0 - value } else { value };
    }

    let value = ERFC_SEGMENTS
        .iter()
        .enumerate()
        .find(|(_, segment)| z < segment.upper)
        .map_or(0.0, |(index, segment)| {
            let scale = math::exp(-z * z) / z;
            let ratio = COEFFICIENTS.erf[index + 1].ratio(z - segment.shift);
            scale * segment.baseline + scale * ratio
        });
    if complement {
        value
    } else {
        1.0 - value
    }
}

fn inverse_erf(x: f64) -> f64 {
    if x >= 1.0 {
        f64::INFINITY
    } else if x <= -1.0 {
        f64::NEG_INFINITY
    } else {
        let p = x.abs();
        inverse_error_function(p, 1.0 - p).copysign(x)
    }
}

fn inverse_erfc(x: f64) -> f64 {
    if x <= 0.0 {
        f64::INFINITY
    } else if x >= 2.0 {
        f64::NEG_INFINITY
    } else if x > 1.0 {
        let q = 2.0 - x;
        -inverse_error_function(1.0 - q, q)
    } else {
        inverse_error_function(1.0 - x, x)
    }
}

fn inverse_error_function(p: f64, q: f64) -> f64 {
    let coefficients = &COEFFICIENTS.inverse;
    if p <= 0.5 {
        let scale = p * (p + 10.0);
        scale * 0.08913147449493408 + scale * coefficients[0].ratio(p)
    } else if q >= 0.25 {
        (-2.0 * math::ln(q)).sqrt() / (2.249481201171875 + coefficients[1].ratio(q - 0.25))
    } else {
        let scale = (-math::ln(q)).sqrt();
        let Some((index, segment)) = INVERSE_TAIL
            .iter()
            .enumerate()
            .find(|(_, segment)| scale < segment.upper)
        else {
            return f64::NAN;
        };
        scale * segment.baseline + scale * coefficients[index + 2].ratio(scale - segment.shift)
    }
}
