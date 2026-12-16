//! Variadic functions and their reference ordering, tie and NaN rules.

use super::{coefficient, decimal_product, decimal_value, operators, sample_variance, Function};
use std::cmp::Reverse;

pub(super) fn function(name: &str) -> Option<Function> {
    Some((
        0,
        match name {
            "min" => |a| a.iter().copied().reduce(f64::min).unwrap(),
            "max" => |a| a.iter().copied().reduce(f64::max).unwrap(),
            "ConFrac" => continued_fraction,
            "ConPol" => continued_polynomial,
            "gcd" => |a| a.iter().map(|x| x.abs().floor()).reduce(gcd).unwrap(),
            "lcm" => |a| a.iter().copied().reduce(lcm).unwrap(),
            "add" => sum,
            "multi" => product,
            "mean" => |a| a.iter().sum::<f64>() / a.len() as f64,
            "var" => sample_variance,
            "std" => |a| sample_variance(a).sqrt(),
            "argmin" => |a| arg_extreme(a, "<", f64::INFINITY),
            "argmax" => |a| arg_extreme(a, ">", f64::NEG_INFINITY),
            "med" => median,
            "mode" => |a| {
                distinct_values(a)
                    .into_iter()
                    .max_by_key(|group| (group.count, Reverse(group.first)))
                    .expect("valid nonempty variadic arguments")
                    .value
            },
            "base" => from_base,
            "ndist" => |a| distinct_values(a).len() as f64,
            _ => return None,
        },
    ))
}

pub(super) fn accepts_nan(name: &str) -> bool {
    matches!(name, "coalesce" | "and" | "or" | "xor")
}

pub(super) fn with_nan(name: &str, values: &[f64]) -> f64 {
    match name {
        "coalesce" => values
            .iter()
            .copied()
            .find(|x| !x.is_nan())
            .unwrap_or(f64::NAN),
        "and" => fold_logic("&", 1.0, values),
        "or" => fold_logic("|", 0.0, values),
        "xor" if values.iter().any(|x| x.is_nan()) => f64::NAN,
        "xor" => super::flag(values.iter().filter(|&&x| operators::not(x) == 0.0).count() == 1),
        _ => unreachable!("validated variadic function"),
    }
}

fn fold_logic(op: &str, initial: f64, values: &[f64]) -> f64 {
    values.iter().fold(initial, |acc, value| {
        operators::logical(op, acc, *value).unwrap()
    })
}

fn continued_fraction(values: &[f64]) -> f64 {
    let (last, rest) = values
        .split_last()
        .expect("valid nonempty variadic arguments");
    rest.iter().rev().fold(*last, |tail, value| {
        if tail == 0.0 {
            f64::NAN
        } else {
            value + 1.0 / tail
        }
    })
}

fn continued_polynomial(values: &[f64]) -> f64 {
    let (first, rest) = values
        .split_first()
        .expect("valid nonempty variadic arguments");
    rest.iter()
        .fold((1.0, *first), |(previous, current), coefficient| {
            (current, coefficient * current + previous)
        })
        .1
}

fn gcd(mut a: f64, mut b: f64) -> f64 {
    if !a.is_finite() || !b.is_finite() || a == 0.0 && b == 0.0 {
        return f64::NAN;
    }
    while b != 0.0 {
        (a, b) = (b, a % b);
    }
    a
}

fn lcm(a: f64, b: f64) -> f64 {
    let (a, b) = (a.abs().floor(), b.abs().floor());
    a * b / gcd(a, b)
}

const DECIMAL_BASE: i128 = 100_000_000_000_000_000;
const LIMB_DIGITS: i32 = 17;

fn sum(values: &[f64]) -> f64 {
    if values.iter().any(|x| !x.is_finite()) {
        return f64::NAN;
    }
    let terms: Vec<_> = values.iter().map(|&x| coefficient(x)).collect();
    let exponent = terms.iter().map(|&(_, exponent)| exponent).min().unwrap();
    let largest = terms.iter().map(|&(_, exponent)| exponent).max().unwrap();
    let mut digits = vec![0; ((largest - exponent) / LIMB_DIGITS + 3) as usize];
    for (significand, scale) in terms {
        let shift = scale - exponent;
        digits[(shift / LIMB_DIGITS) as usize] +=
            significand * 10_i128.pow((shift % LIMB_DIGITS) as u32);
    }

    // Signed base-10 limbs preserve small terms across cancellation. The
    // exponent range comes from finite binary64 inputs, and arity is bounded.
    let mut normalized = digits.clone();
    normalize(&mut normalized);
    let negative = *normalized.last().unwrap() < 0;
    if negative {
        normalized = digits.into_iter().map(|limb| -limb).collect();
        normalize(&mut normalized);
    }
    let limbs: Vec<u128> = normalized.into_iter().map(|limb| limb as u128).collect();
    decimal_value(&limbs, exponent, negative)
}

fn normalize(limbs: &mut [i128]) {
    for i in 0..limbs.len() - 1 {
        let limb = limbs[i];
        limbs[i] = limb.rem_euclid(DECIMAL_BASE);
        limbs[i + 1] += limb.div_euclid(DECIMAL_BASE);
    }
}

fn product(values: &[f64]) -> f64 {
    if values.iter().any(|x| !x.is_finite()) {
        return f64::NAN;
    }
    decimal_product(values.iter().copied().map(coefficient))
}

fn arg_extreme(values: &[f64], op: &str, initial: f64) -> f64 {
    let mut best = initial;
    let mut position = 0;
    for (i, &value) in values.iter().enumerate() {
        if operators::relation(op, value, best) == 1.0 {
            best = value;
            position = i + 1;
        }
    }
    position as f64
}

fn median(values: &[f64]) -> f64 {
    let mut sorted = values.to_vec();
    sorted.sort_by(f64::total_cmp);
    let center = sorted.len() / 2;
    if sorted.len() % 2 == 0 {
        (sorted[center - 1] + sorted[center]) / 2.0
    } else {
        sorted[center]
    }
}

struct DistinctValue {
    value: f64,
    count: usize,
    first: usize,
}

fn distinct_values(values: &[f64]) -> Vec<DistinctValue> {
    let mut sorted: Vec<_> = values.iter().copied().enumerate().collect();
    sorted.sort_by(|(_, a), (_, b)| a.total_cmp(b));
    let mut groups: Vec<DistinctValue> = Vec::new();
    for (index, value) in sorted {
        if let Some(group) = groups.last_mut() {
            if operators::relation("=", group.value, value) == 1.0 {
                group.count += 1;
                group.first = group.first.min(index);
                continue;
            }
        }
        groups.push(DistinctValue {
            value,
            count: 1,
            first: index,
        });
    }
    groups
}

fn from_base(values: &[f64]) -> f64 {
    let radix = values[0] as i32;
    let digits = &values[1..];
    if radix <= 0 || digits.is_empty() && radix != 1 {
        return f64::NAN;
    }
    if radix == 1 {
        if digits.iter().all(|x| *x as i32 == 1) {
            return digits.len() as f64;
        }
        return f64::NAN;
    }
    let radix_value = f64::from(radix);
    let mut number = 0.0;
    for &digit in digits {
        let digit = digit as i32;
        if !(0..radix).contains(&digit) {
            return f64::NAN;
        }
        number = number * radix_value + f64::from(digit);
    }
    number
}
