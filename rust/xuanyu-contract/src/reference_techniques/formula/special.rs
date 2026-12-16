//! Special-function algorithms adapted from MathParser.org-mXparser 4.4.2.
//! Copyright 2010-2020 Mariusz Gromada. Simplified BSD license.
//! See data/reference-catalogues/mxparser-4.4.2-LICENSE.txt.

use super::{math, number_theory, Evaluation, EPSILON};
use serde::Deserialize;
use std::{f64::consts::PI, sync::LazyLock};

type Function = (usize, fn(&[f64], &mut Evaluation) -> f64);

pub(super) fn function(name: &str) -> Option<Function> {
    Some(match name {
        "Ei" => (1, |a, eval| exponential_integral(a[0], eval)),
        "li" => (1, |a, eval| logarithmic_integral(a[0], eval)),
        "Li" => (1, |a, eval| logarithmic_integral(a[0], eval) - LI_TWO),
        "Gamma" => (1, |a, eval| gamma(a[0], eval)),
        "logGamma" => (1, |a, eval| log_gamma(a[0], eval)),
        "sgnGamma" => (1, |a, eval| gamma_sign(a[0], eval)),
        "diGamma" => (1, |a, _| digamma(a[0])),
        "LambW1" => (1, |a, _| lambert_minus_one(a[0])),
        "GammaL" => (2, |a, eval| {
            gamma(a[0], eval) * regularized_gamma(a[0], a[1], Tail::Lower, eval)
        }),
        "GammaU" => (2, |a, eval| {
            gamma(a[0], eval) * regularized_gamma(a[0], a[1], Tail::Upper, eval)
        }),
        "GammaP" | "GammaRegL" => (2, |a, eval| {
            regularized_gamma(a[0], a[1], Tail::Lower, eval)
        }),
        "GammaQ" | "GammaRegU" => (2, |a, eval| {
            regularized_gamma(a[0], a[1], Tail::Upper, eval)
        }),
        "Beta" => (2, |a, eval| beta(a[0], a[1], eval)),
        "logBeta" => (2, |a, eval| log_beta(a[0], a[1], eval)),
        "BetaI" | "BetaReg" => (3, |a, eval| regularized_beta(a[0], a[1], a[2], eval)),
        "BetaInc" => (3, |a, eval| incomplete_beta(a[0], a[1], a[2], eval)),
        _ => return None,
    })
}

const EULER: f64 = 0.5772156649015329;
const LI_TWO: f64 = 1.045163780117493;
const EI_TOLERANCE: f64 = 10.0 * f64::EPSILON;

#[derive(Deserialize)]
struct Coefficients {
    #[serde(rename = "EI")]
    ei: Vec<f64>,
    #[serde(rename = "lanchosGamma")]
    lanczos: Vec<f64>,
    #[serde(rename = "logGammaA")]
    log_a: Vec<f64>,
    #[serde(rename = "logGammaB")]
    log_b: Vec<f64>,
    #[serde(rename = "logGammaC")]
    log_c: Vec<f64>,
}

static COEFFICIENTS: LazyLock<Coefficients> = LazyLock::new(|| {
    serde_json::from_str(include_str!(
        "../../data/reference-catalogues/mxparser-4.4.2-special-function-coefficients.json"
    ))
    .expect("reference special-function coefficients")
});

fn exponential_integral(x: f64, eval: &mut Evaluation) -> f64 {
    if x == 0.0 {
        return -f64::MAX;
    }
    if x < -5.0 || x >= 50.0 {
        return ei_continued_fraction(x, eval);
    }
    if x < 6.8 {
        let (mut power, mut sum, mut previous) = (-x, -x, 0.0);
        let (mut harmonic, mut index, mut factorial) = (1.0, 1.0, 1.0);
        while (sum - previous).abs() > EI_TOLERANCE * previous.abs() {
            if !eval.step() {
                return f64::NAN;
            }
            previous = sum;
            index += 1.0;
            power *= -x;
            factorial *= index;
            harmonic += 1.0 / index;
            sum += harmonic * power / factorial;
        }
        return EULER + math::ln(x.abs()) - math::exp(x) * sum;
    }
    if x.is_nan() {
        return x;
    }

    let center = (x + 0.5).trunc();
    let offset = x - center;
    let exp_offset = math::exp(offset);
    let mut center_power = center;
    let (mut partial, mut sum) = (1.0, (exp_offset - 1.0) / center_power);
    let (mut term, mut factorial, mut offset_power) = (f64::MAX, 1.0, 1.0);
    let mut index = 0.0;
    while term.abs() > EI_TOLERANCE * sum.abs() {
        if !eval.step() {
            return f64::NAN;
        }
        index += 1.0;
        factorial *= index;
        center_power *= center;
        offset_power *= -offset;
        partial += offset_power / factorial;
        term = (factorial * (exp_offset * partial - 1.0)) / center_power;
        sum += term;
    }
    COEFFICIENTS.ei[center as usize - 7] + sum * math::exp(center)
}

fn ei_continued_fraction(x: f64, eval: &mut Evaluation) -> f64 {
    let (mut previous_a, mut current_a) = (1.0, 0.0);
    let (mut previous_b, mut current_b) = (0.0, 1.0);
    let mut b = -x + 1.0;
    let exp = math::exp(x);
    let (mut next_a, mut next_b) = (
        b * current_a + exp * previous_a,
        b * current_b + exp * previous_b,
    );
    let mut index = 1.0;
    while (next_a * current_b - current_a * next_b).abs()
        > EI_TOLERANCE * (current_a * next_b).abs()
    {
        if !eval.step() {
            return f64::NAN;
        }
        if next_b.abs() > 1.0 {
            (previous_a, current_a) = (current_a / next_b, next_a / next_b);
            (previous_b, current_b) = (current_b / next_b, 1.0);
        } else {
            (previous_a, current_a) = (current_a, next_a);
            (previous_b, current_b) = (current_b, next_b);
        }
        let a = -index * index;
        b += 2.0;
        next_a = b * current_a + a * previous_a;
        next_b = b * current_b + a * previous_b;
        index += 1.0;
    }
    -next_a / next_b
}

fn logarithmic_integral(x: f64, eval: &mut Evaluation) -> f64 {
    match x {
        x if x < 0.0 => f64::NAN,
        0.0 => 0.0,
        2.0 => LI_TWO,
        _ => exponential_integral(math::ln(x), eval),
    }
}

fn near_integer(x: f64) -> Option<i64> {
    let nearest = x.abs().round();
    ((x.abs() - nearest).abs() <= EPSILON).then(|| {
        let nearest = nearest as i64;
        if x < 0.0 {
            -nearest
        } else {
            nearest
        }
    })
}

fn factorial(n: i64) -> f64 {
    if n > 170 {
        return f64::INFINITY;
    }
    (2..=n).fold(1.0, |value, i| value * i as f64)
}

fn integer_gamma(n: i64, eval: &mut Evaluation) -> f64 {
    match n {
        0 => EULER,
        1.. => factorial(n - 1),
        _ => {
            let Ok(steps) = usize::try_from(n.unsigned_abs()) else {
                return f64::NAN;
            };
            if !eval.spend(steps) {
                return f64::NAN;
            }
            let mut result = EULER;
            let mut factorial = 1.0;
            for i in 1..=steps {
                let value = i as f64;
                factorial *= value;
                let sign = if i % 2 == 0 { 1.0 } else { -1.0 };
                result = sign / (value * factorial) - (1.0 / value) * result;
            }
            result
        }
    }
}

fn gamma(x: f64, eval: &mut Evaluation) -> f64 {
    if x == f64::INFINITY {
        return x;
    }
    if let Some(n) = near_integer(x) {
        return integer_gamma(n, eval);
    }
    lanczos_gamma(x)
}

fn lanczos_gamma(x: f64) -> f64 {
    if x < -EPSILON || x > EPSILON {
        if let Some(n) = near_integer(x) {
            return if n > 0 { factorial(n - 1) } else { f64::NAN };
        }
    } else {
        return f64::NAN;
    }
    if x < 0.5 {
        return PI / ((PI * x).sin() * lanczos_gamma(1.0 - x));
    }
    let x = x - 1.0;
    let center = x + 7.0 + 0.5;
    let mut weight = COEFFICIENTS.lanczos[0];
    for (index, &term) in COEFFICIENTS.lanczos.iter().enumerate().skip(1) {
        weight += term / (x + index as f64);
    }
    (2.0 * PI).sqrt() * math::pow(center, x + 0.5) * math::exp(-center) * weight
}

fn log_gamma(mut x: f64, eval: &mut Evaluation) -> f64 {
    if !x.is_finite() {
        return if x == f64::INFINITY { x } else { f64::NAN };
    }
    if let Some(n) = near_integer(x) {
        return math::ln(integer_gamma(n, eval).abs());
    }
    if x < -34.0 {
        let q = -x;
        let w = log_gamma(q, eval);
        let p = q.floor();
        let z = q - p;
        if z.abs() <= EPSILON {
            return f64::NAN;
        }
        let offset = if z > 0.5 { p + 1.0 - q } else { z };
        let sine = q * (PI * offset).sin();
        return if sine.abs() <= EPSILON {
            f64::NAN
        } else {
            math::ln(PI) - math::ln(sine) - w
        };
    }
    if x < 13.0 {
        let mut scale = 1.0;
        while x >= 3.0 {
            x -= 1.0;
            scale *= x;
        }
        while x < 2.0 {
            if x.abs() <= EPSILON {
                return f64::NAN;
            }
            scale /= x;
            x += 1.0;
        }
        if x == 2.0 {
            return math::ln(scale.abs());
        }
        x -= 2.0;
        let evaluate =
            |terms: &[f64], first| terms.iter().fold(first, |value, term| value * x + term);
        let (leading, rest) = COEFFICIENTS.log_b.split_first().unwrap();
        let correction = x * evaluate(rest, *leading) / evaluate(&COEFFICIENTS.log_c, 1.0);
        return math::ln(scale.abs()) + correction;
    }
    if x > 2.556348e305 {
        return f64::NAN;
    }
    let mut result = (x - 0.5) * math::ln(x) - x + 0.9189385332046727;
    if x > 1e8 {
        return result;
    }
    let inverse_square = 1.0 / (x * x);
    if x >= 1000.0 {
        result += ((7.936507936507937e-4 * inverse_square - 2.777777777777778e-3) * inverse_square
            + 0.08333333333333333)
            / x;
    } else {
        let (leading, rest) = COEFFICIENTS.log_a.split_first().unwrap();
        result += rest
            .iter()
            .fold(*leading, |value, term| value * inverse_square + term)
            / x;
    }
    result
}

fn gamma_sign(x: f64, eval: &mut Evaluation) -> f64 {
    if x == f64::NEG_INFINITY {
        return f64::NAN;
    }
    if x > 0.0 {
        return 1.0;
    }
    if let Some(n) = near_integer(x) {
        let value = integer_gamma(n, eval);
        return if value == 0.0 { 0.0 } else { value.signum() };
    }
    if (-x).floor() % 2.0 == 0.0 {
        -1.0
    } else {
        1.0
    }
}

fn digamma(mut x: f64) -> f64 {
    if x == f64::NEG_INFINITY || x <= 0.0 && near_integer(x).is_some() {
        return f64::NAN;
    }
    if x < 0.0 {
        return digamma(1.0 - x) + PI / (-PI * x).tan();
    }
    if x <= 1e-6 {
        return -EULER - 1.0 / x + 1.6449340668482264 * x;
    }
    let mut result = 0.0;
    while x < 12.0 {
        result -= 1.0 / x;
        x += 1.0;
    }
    let inverse = 1.0 / x;
    result += math::ln(x) - 0.5 * inverse;
    let r = inverse * inverse;
    result -= r
        * (1.0 / 12.0
            - r * (1.0 / 120.0 - r * (1.0 / 252.0 - r * (1.0 / 240.0 - r * (1.0 / 132.0)))));
    result
}

fn lambert_minus_one(x: f64) -> f64 {
    const BRANCH_POINT: f64 = -0.36787944117144233;
    if x >= -EPSILON || x < BRANCH_POINT {
        return f64::NAN;
    }
    if (x - BRANCH_POINT).abs() <= EPSILON {
        return -1.0;
    }
    let s = -1.0 - math::ln(-x);
    let ratio = 0.3361 * (s / 2.0).sqrt() / (1.0 - 0.0042 * s * math::exp(-0.0201 * s.sqrt()));
    -1.0 - s - (2.0 / 0.3361) * (1.0 - 1.0 / (1.0 + ratio))
}

#[derive(Clone, Copy)]
enum Tail {
    Lower,
    Upper,
}

impl Tail {
    fn lower(self) -> bool {
        matches!(self, Self::Lower)
    }

    fn from_upper(self, upper: f64) -> f64 {
        if self.lower() {
            1.0 - upper
        } else {
            upper
        }
    }
}

fn regularized_gamma(mut s: f64, x: f64, tail: Tail, eval: &mut Evaluation) -> f64 {
    if x.abs() <= EPSILON {
        return tail.from_upper(1.0);
    }
    if s.abs() <= EPSILON {
        return tail.from_upper(-exponential_integral(-x, eval) / EULER);
    }
    if (s - 1.0).abs() <= EPSILON {
        return tail.from_upper(math::exp(-x));
    }
    if x < 0.0 || !s.is_finite() || !x.is_finite() {
        return f64::NAN;
    }

    // Preserve the reference's order of adding recurrence terms on unwind.
    let mut negative = Vec::new();
    while s < -EPSILON {
        if !eval.step() || s + 1.0 == s {
            return f64::NAN;
        }
        negative.push(s);
        s += 1.0;
    }
    let result = if negative.is_empty() {
        regularized_gamma_positive(s, x, tail, eval)
    } else {
        regularized_gamma(s, x, tail, eval)
    };
    negative.into_iter().rev().fold(result, |current, s| {
        let term = (math::pow(x, s) * math::exp(-x)) / (s * gamma(s, eval));
        if tail.lower() {
            current + term
        } else {
            current - term
        }
    })
}

fn regularized_gamma_positive(s: f64, x: f64, tail: Tail, eval: &mut Evaluation) -> f64 {
    const ACCURACY: f64 = 1e-15;
    let log_factor = s * math::ln(x) - x - log_gamma(s, eval);
    if log_factor < -709.782712893384 {
        return tail.from_upper(0.0);
    }
    let factor = math::exp(log_factor);
    if tail.lower() && (x <= 1.0 || x <= s) {
        let (mut order, mut term, mut sum) = (s, 1.0, 1.0);
        loop {
            if !eval.step() {
                return f64::NAN;
            }
            order += 1.0;
            term = term * x / order;
            sum += term;
            if !(term / sum > ACCURACY) {
                return factor * sum / s;
            }
        }
    }

    let mut y = 1.0 - s;
    let mut z = x + y + 1.0;
    let (mut previous_p, mut previous_q) = (1.0, x);
    let (mut current_p, mut current_q) = (x + 1.0, z * x);
    let mut ratio = current_p / current_q;
    let scale = if tail.lower() {
        f64::EPSILON
    } else {
        2.22044604925031308085e-16
    };
    let mut index = 0.0;
    loop {
        if !eval.step() {
            return f64::NAN;
        }
        index += 1.0;
        y += 1.0;
        z += 2.0;
        let product = y * index;
        let next_p = current_p * z - previous_p * product;
        let next_q = current_q * z - previous_q * product;
        let error = if next_q == 0.0 {
            1.0
        } else {
            let next_ratio = next_p / next_q;
            let error = ((ratio - next_ratio) / next_ratio).abs();
            ratio = next_ratio;
            error
        };
        if !(error > ACCURACY) {
            return tail.from_upper(ratio * factor);
        }
        let multiplier = if next_p.abs() > 4503599627370496.0 {
            scale
        } else {
            1.0
        };
        (previous_p, current_p) = (current_p * multiplier, next_p * multiplier);
        (previous_q, current_q) = (current_q * multiplier, next_q * multiplier);
    }
}

fn log_beta(x: f64, y: f64, eval: &mut Evaluation) -> f64 {
    if x <= 0.0 || y <= 0.0 {
        return f64::NAN;
    }
    let mut log = |value| {
        let result = log_gamma(value, eval);
        if result.is_nan() {
            math::ln(gamma(value, eval).abs())
        } else {
            result
        }
    };
    log(x) + log(y) - log_gamma(x + y, eval)
}

fn beta(x: f64, y: f64, eval: &mut Evaluation) -> f64 {
    if x <= 0.0 || y <= 0.0 {
        return f64::NAN;
    }
    if x > 99.0 || y > 99.0 {
        return math::exp(log_beta(x, y, eval));
    }
    gamma(x, eval) * gamma(y, eval) / gamma(x + y, eval)
}

fn valid_beta_domain(x: f64, a: f64, b: f64) -> bool {
    (-EPSILON..=1.0 + EPSILON).contains(&x) && a > 0.0 && b > 0.0
}

fn regularized_beta(mut x: f64, mut a: f64, mut b: f64, eval: &mut Evaluation) -> f64 {
    if !valid_beta_domain(x, a, b) {
        return f64::NAN;
    }
    if x.abs() <= EPSILON {
        return 0.0;
    }
    if (x - 1.0).abs() <= EPSILON {
        return 1.0;
    }
    let log_factor = log_gamma(a + b, eval) - log_gamma(a, eval) - log_gamma(b, eval)
        + a * math::ln(x)
        + b * math::ln(1.0 - x);
    let factor = math::exp(log_factor);
    let symmetry = x >= (a + 1.0) / (a + b + 2.0);
    if symmetry {
        x = 1.0 - x;
        std::mem::swap(&mut a, &mut b);
    }
    let sum = a + b;
    let mut c = 1.0;
    let mut d = 1.0 / nonzero_fraction(1.0 - sum * x / (a + 1.0));
    let mut fraction = d;
    for i in 1..=50_000 {
        if !eval.step() {
            return f64::NAN;
        }
        let i = f64::from(i);
        let twice = 2.0 * i;
        let even = i * (b - i) * x / ((a - 1.0 + twice) * (a + twice));
        fraction *= beta_iteration(even, &mut c, &mut d);
        let odd = -(a + i) * (sum + i) * x / ((a + twice) * (a + 1.0 + twice));
        let change = beta_iteration(odd, &mut c, &mut d);
        fraction *= change;
        if (change - 1.0).abs() <= 1.1102230246251565e-16 || fraction.is_nan() {
            break;
        }
    }
    let result = factor * fraction / a;
    if symmetry {
        1.0 - result
    } else {
        result
    }
}

fn nonzero_fraction(x: f64) -> f64 {
    const MINIMUM: f64 = 4.450147717014403e-308;
    if x.abs() < MINIMUM {
        MINIMUM
    } else {
        x
    }
}

fn beta_iteration(term: f64, c: &mut f64, d: &mut f64) -> f64 {
    let next_d = nonzero_fraction(1.0 + term * *d);
    *c = nonzero_fraction(1.0 + term / *c);
    *d = 1.0 / next_d;
    *d * *c
}

fn incomplete_beta(x: f64, a: f64, b: f64, eval: &mut Evaluation) -> f64 {
    if !valid_beta_domain(x, a, b) {
        return f64::NAN;
    }
    if x.abs() <= EPSILON {
        return 0.0;
    }
    if (x - 1.0).abs() <= EPSILON {
        return beta(a, b, eval);
    }
    if a <= EPSILON && b <= EPSILON {
        return math::ln(x / (1.0 - x));
    }
    if a <= EPSILON && near_integer(b).is_some() && b.trunc() >= 1.0 {
        let n = b as i64;
        if n == 2 {
            return math::ln(x) + x;
        }
        let mut result = math::ln(x);
        for i in 1..n {
            if !eval.step() {
                return f64::NAN;
            }
            let sign = if i % 2 == 0 { 1.0 } else { -1.0 };
            result -= number_theory::binomial((n - 1) as f64, i, eval)
                * sign
                * (math::pow(x, i as f64) / i as f64);
        }
        return result;
    }
    if b <= EPSILON && near_integer(a).is_some() && a.trunc() >= 1.0 {
        let mut result = -math::ln(1.0 - x);
        for i in 1..a as i64 {
            if !eval.step() {
                return f64::NAN;
            }
            result -= math::pow(x, i as f64) / i as f64;
        }
        return result;
    }
    regularized_beta(x, a, b, eval) * beta(a, b, eval)
}
