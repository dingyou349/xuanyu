//! mXparser number-theory and combinatorics functions.

use super::{flag, math, power, Evaluation};

type Function = (usize, fn(&[f64], &mut Evaluation) -> f64);

pub(super) fn function(name: &str) -> Option<Function> {
    Some(match name {
        "C" | "nCk" => (2, |a, context| binomial(a[0], java_round(a[1]), context)),
        "nPk" => (2, |a, context| {
            falling_product(a[0], java_round(a[1]), context)
        }),
        "Bell" => (1, |a, context| bell(rounded_order(a[0]), context)),
        "Fib" => (1, |a, context| {
            recurrence(rounded_order(a[0]), 0.0, context)
        }),
        "Luc" => (1, |a, context| {
            recurrence(rounded_order(a[0]), 2.0, context)
        }),
        "harm" => (1, |a, context| harmonic(1.0, rounded_order(a[0]), context)),
        "Harm" => (2, |a, context| harmonic(a[0], rounded_order(a[1]), context)),
        "Stirl1" => (2, |a, context| triangle(Triangle::Cycle, a, context)),
        "Stirl2" => (2, |a, context| triangle(Triangle::Partition, a, context)),
        "Euler" => (2, |a, context| triangle(Triangle::Descent, a, context)),
        "Worp" => (2, |a, context| {
            worpitzky(rounded_order(a[0]), rounded_order(a[1]), context)
        }),
        "Bern" => (2, |a, context| {
            polynomial(rounded_order(a[0]), rounded_order(a[1]), false, context)
        }),
        "EulerPol" => (2, |a, context| {
            polynomial(rounded_order(a[0]), rounded_order(a[1]), true, context)
        }),
        "ispr" => (1, |a, _| flag(a[0] >= 2.0 && prime((a[0] as i64) as u64))),
        "Pi" => (1, |a, context| prime_count(a[0] as i64, context)),
        "ndig10" => (1, |a, _| digit_count(a[0], 10.0)),
        "ndig" => (2, |a, _| digit_count(a[0], a[1])),
        "dig10" => (2, |a, _| digit(a[0], a[1], 10.0)),
        "dig" => (3, |a, _| digit(a[0], a[1], a[2])),
        "nfact" => (1, |a, context| {
            if a[0].is_infinite() {
                return 0.0;
            }
            factors(a[0], context).map_or(f64::NAN, |values| values.len() as f64)
        }),
        "factval" => (2, |a, context| selected_factor(a[0], a[1], false, context)),
        "factexp" => (2, |a, context| selected_factor(a[0], a[1], true, context)),
        _ => return None,
    })
}

fn java_round(value: f64) -> i64 {
    let floor = value.floor();
    (if value - floor >= 0.5 {
        floor + 1.0
    } else {
        floor
    }) as i64
}

fn rounded_order(value: f64) -> i32 {
    java_round(value) as i32
}

fn falling_product(n: f64, k: i64, evaluation: &mut Evaluation) -> f64 {
    let Ok(steps) = usize::try_from(k) else {
        return f64::NAN;
    };
    if !evaluation.spend(steps) {
        return f64::NAN;
    }
    (0..k).fold(1.0, |total, i| total * (n - i as f64))
}

pub(super) fn binomial(n: f64, k: i64, evaluation: &mut Evaluation) -> f64 {
    let numerator = falling_product(n, k, evaluation);
    if numerator.is_nan() || !evaluation.spend(k as usize) {
        return f64::NAN;
    }
    let denominator = (1..=k).fold(1.0, |total, i| total * i as f64);
    numerator / denominator
}

fn recurrence(n: i32, zero: f64, evaluation: &mut Evaluation) -> f64 {
    if n < 0 {
        return f64::NAN;
    }
    let mut values = (zero, 1.0);
    for _ in 0..n {
        if !evaluation.step() {
            return f64::NAN;
        }
        values = (values.1, values.0 + values.1);
        if values.0.is_infinite() {
            return values.0;
        }
    }
    values.0
}

fn harmonic(order: f64, n: i32, evaluation: &mut Evaluation) -> f64 {
    if order < 0.0 {
        return f64::NAN;
    }
    if n <= 0 {
        return 0.0;
    }
    if n == 1 {
        return order;
    }
    if !evaluation.spend(n as usize - 1) {
        return f64::NAN;
    }
    (2..=n).fold(1.0, |total, k| total + 1.0 / power(f64::from(k), order))
}

fn bell(n: i32, evaluation: &mut Evaluation) -> f64 {
    if n < 0 {
        return f64::NAN;
    }
    if n <= 1 {
        return 1.0;
    }
    let n = n as usize;
    if !evaluation.spend(n.saturating_mul(n - 1) / 2) {
        return f64::NAN;
    }
    let mut row = vec![1_i64];
    for width in 1..n {
        let mut next = Vec::with_capacity(width + 1);
        next.push(*row.last().unwrap());
        for previous in row {
            next.push(next.last().unwrap().wrapping_add(previous));
        }
        row = next;
    }
    *row.last().unwrap() as f64
}

#[derive(Clone, Copy)]
enum Triangle {
    Cycle,
    Partition,
    Descent,
}

fn triangle(kind: Triangle, args: &[f64], evaluation: &mut Evaluation) -> f64 {
    let n = rounded_order(args[0]);
    let k = rounded_order(args[1]);
    if n < 0 && matches!(kind, Triangle::Descent) {
        return f64::NAN;
    }
    if k < 0 || k > n {
        return 0.0;
    }
    if n == 0 {
        return 1.0;
    }
    if k == 0 {
        return flag(matches!(kind, Triangle::Descent));
    }
    if n == k {
        return flag(!matches!(kind, Triangle::Descent));
    }

    let (n, k) = (n as usize, k as usize);
    if !evaluation.spend(n.saturating_mul(k + 1)) {
        return f64::NAN;
    }
    let mut row = vec![0.0; k + 1];
    row[0] = 1.0;
    for i in 1..=n {
        for j in (1..=k.min(i)).rev() {
            row[j] = match kind {
                Triangle::Cycle => row[j - 1] + (i - 1) as f64 * row[j],
                Triangle::Partition => row[j - 1] + j as f64 * row[j],
                Triangle::Descent => (i - j) as f64 * row[j - 1] + (j + 1) as f64 * row[j],
            };
        }
        row[0] = flag(matches!(kind, Triangle::Descent));
    }
    row[k]
}

fn sign(index: i32) -> f64 {
    if index % 2 == 0 {
        1.0
    } else {
        -1.0
    }
}

fn worpitzky(n: i32, k: i32, evaluation: &mut Evaluation) -> f64 {
    if n < 0 || k < 0 || k > n {
        return f64::NAN;
    }
    let mut result = 0.0;
    for i in 0..=k {
        if !evaluation.step() {
            return f64::NAN;
        }
        let coefficient = binomial(f64::from(k), i64::from(i), evaluation);
        result += sign(i ^ k) * math::pow(f64::from(i) + 1.0, f64::from(n)) * coefficient;
    }
    result
}

fn polynomial(n: i32, argument: i32, euler: bool, evaluation: &mut Evaluation) -> f64 {
    if n < 0 || (!euler && argument < 0) {
        return f64::NAN;
    }
    let mut result = 0.0;
    for i in 0..=n {
        for j in 0..=i {
            if !evaluation.step() {
                return f64::NAN;
            }
            let coefficient = binomial(f64::from(i), i64::from(j), evaluation);
            let power = math::pow(f64::from(argument.wrapping_add(j)), f64::from(n));
            let term = if euler {
                power
            } else {
                power / (f64::from(i) + 1.0)
            };
            result += (sign(j) * coefficient) * term;
        }
        if euler {
            result /= math::pow(2.0, f64::from(i));
        }
    }
    result
}

fn prime(n: u64) -> bool {
    const BASES: [u64; 12] = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37];
    if n < 2 {
        return false;
    }
    for divisor in BASES {
        if n % divisor == 0 {
            return n == divisor;
        }
    }
    // The first twelve prime witnesses cover the entire 64-bit input range.
    let shift = (n - 1).trailing_zeros();
    let odd = (n - 1) >> shift;
    let modulus = u128::from(n);
    BASES.iter().all(|&base| {
        let mut factor = u128::from(base);
        let mut exponent = odd;
        let mut value = 1;
        while exponent > 0 {
            if exponent & 1 != 0 {
                value = value * factor % modulus;
            }
            factor = factor * factor % modulus;
            exponent >>= 1;
        }
        if value == 1 {
            return true;
        }
        for _ in 0..shift {
            if value == modulus - 1 {
                return true;
            }
            value = value * value % modulus;
        }
        false
    })
}

fn prime_count(n: i64, evaluation: &mut Evaluation) -> f64 {
    if n < 2 {
        return 0.0;
    }
    let Ok(n) = usize::try_from(n) else {
        return f64::NAN;
    };
    // Charge sieve input in blocks so typical table calculations can share
    // the request budget with other formula nodes.
    if !evaluation.spend(n.div_ceil(16)) {
        return f64::NAN;
    }
    let mut composite = vec![false; n + 1];
    for p in 2.. {
        if p > n / p {
            break;
        }
        if !composite[p] {
            for multiple in (p * p..=n).step_by(p) {
                composite[multiple] = true;
            }
        }
    }
    composite[2..].iter().filter(|&&marked| !marked).count() as f64
}

fn factors(value: f64, evaluation: &mut Evaluation) -> Option<Vec<(u64, u32)>> {
    let integer = value.abs().floor();
    if integer >= 18_446_744_073_709_551_616.0 {
        return None;
    }
    let mut number = integer as u64;
    let mut factors = Vec::new();
    if number == 1 {
        factors.push((1, 1));
    }
    let mut divisor = 2;
    while divisor <= number / divisor {
        if !evaluation.step() {
            return None;
        }
        if number % divisor == 0 {
            let mut exponent = 0;
            while number % divisor == 0 {
                number /= divisor;
                exponent += 1;
            }
            factors.push((divisor, exponent));
            if prime(number) {
                break;
            }
        } else if divisor == 2 && prime(number) {
            break;
        }
        divisor += if divisor == 2 { 1 } else { 2 };
    }
    if number > 1 {
        factors.push((number, 1));
    }
    Some(factors)
}

fn selected_factor(number: f64, position: f64, exponent: bool, evaluation: &mut Evaluation) -> f64 {
    if !number.is_finite() || !position.is_finite() || number.abs() < 1.0 {
        return f64::NAN;
    }
    let identity = flag(!exponent);
    if position < 1.0 || position.floor() > f64::from(i32::MAX) {
        return identity;
    }
    factors(number, evaluation).map_or(f64::NAN, |items| {
        items
            .get(position as usize - 1)
            .map_or(identity, |&(factor, power)| {
                if exponent {
                    f64::from(power)
                } else {
                    factor as f64
                }
            })
    })
}

fn digit_count(value: f64, radix: f64) -> f64 {
    if !radix.is_finite() || radix < 1.0 {
        return f64::NAN;
    }
    if value.is_infinite() {
        return f64::INFINITY;
    }
    let mut value = value.abs().floor();
    let radix = radix.floor();
    if radix == 1.0 {
        return f64::from(value as i32);
    }
    let mut digits: u32 = 1;
    while value >= radix {
        value = (value / radix).floor();
        digits += 1;
    }
    f64::from(digits)
}

fn digit(value: f64, position: f64, radix: f64) -> f64 {
    if !value.is_finite() || !position.is_finite() || !radix.is_finite() || radix < 1.0 {
        return f64::NAN;
    }
    let radix = radix.floor();
    let count = digit_count(value, radix);
    if position > count || (radix == 1.0 && position <= -count) {
        return f64::NAN;
    }
    if position <= -count {
        return 0.0;
    }
    if radix == 1.0 {
        return 1.0;
    }
    let offset = if position >= 1.0 {
        position - 1.0
    } else {
        count + position - 1.0
    };
    let mut value = value.abs().floor();
    for _ in 0..(count as usize - 1 - offset as usize) {
        value = (value / radix).floor();
    }
    (value % radix).floor()
}
