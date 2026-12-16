//! Random tokens and functions from the reference formula evaluator.

use super::{math, Evaluation};
use xuanyu_core::cast_random::CastRng;

#[derive(Clone, Copy)]
pub(super) enum Function {
    Uniform,
    Discrete,
    Normal,
    List,
}

impl Function {
    pub(super) fn named(name: &str) -> Option<Self> {
        Some(match name {
            "rUni" => Self::Uniform,
            "rUnid" => Self::Discrete,
            "rNor" => Self::Normal,
            "rList" => Self::List,
            _ => return None,
        })
    }

    pub(super) fn arity(self) -> usize {
        match self {
            Self::List => 0,
            _ => 2,
        }
    }

    pub(super) fn eval(self, values: &[f64], evaluation: &mut Evaluation) -> f64 {
        match self {
            Self::Uniform => {
                let (lower, upper) = (values[0], values[1]);
                if lower.is_nan() || upper.is_nan() || upper < lower {
                    return f64::NAN;
                }
                if lower == upper {
                    return lower;
                }
                evaluation
                    .random()
                    .map_or(f64::NAN, |rng| lower + unit(rng) * (upper - lower))
            }
            Self::Discrete => {
                // mXparser narrows its double arguments with Java's int cast.
                // Rust's float-to-int cast has the same truncation and saturation.
                let (lower, upper) = (i64::from(values[0] as i32), i64::from(values[1] as i32));
                if upper < lower {
                    return f64::NAN;
                }
                if upper == lower {
                    return lower as f64;
                }
                if upper - lower + 1 > i64::from(i32::MAX) {
                    evaluation.error = Some("bound must be positive");
                    return f64::NAN;
                }
                integer(evaluation, lower, upper)
            }
            Self::Normal => normal(evaluation, values[0], values[1]),
            Self::List => evaluation.random().map_or(f64::NAN, |rng| {
                values[rng.below(values.len() as u64) as usize]
            }),
        }
    }
}

pub(super) enum Variable {
    Uniform,
    Normal,
    Integer(i64, i64),
}

impl Variable {
    pub(super) fn named(name: &str) -> Option<Self> {
        Some(match name {
            "[Uni]" => Self::Uniform,
            "[Nor]" => Self::Normal,
            "[Int]" => Self::Integer(i64::from(i32::MIN), i64::from(i32::MAX)),
            "[nat]" => Self::Integer(0, i64::from(i32::MAX) - 1),
            "[Nat]" => Self::Integer(1, i64::from(i32::MAX) - 1),
            _ => {
                let [b'[', a, b, c, digit @ b'1'..=b'9', b']'] = name.as_bytes() else {
                    return None;
                };
                let upper = 10_i64.pow(u32::from(*digit - b'0'));
                let lower = match [*a, *b, *c] {
                    [b'I', b'n', b't'] => -upper,
                    [b'n', b'a', b't'] => 0,
                    [b'N', b'a', b't'] => 1,
                    _ => return None,
                };
                Self::Integer(lower, upper)
            }
        })
    }

    pub(super) fn eval(self, evaluation: &mut Evaluation) -> f64 {
        match self {
            Self::Uniform => evaluation.random().map_or(f64::NAN, unit),
            Self::Normal => normal(evaluation, 0.0, 1.0),
            Self::Integer(lower, upper) => integer(evaluation, lower, upper),
        }
    }
}

fn unit(rng: &mut CastRng) -> f64 {
    const RESOLUTION: u64 = 1 << 53;
    rng.below(RESOLUTION) as f64 / RESOLUTION as f64
}

fn integer(evaluation: &mut Evaluation, lower: i64, upper: i64) -> f64 {
    evaluation
        .random()
        .map_or(f64::NAN, |rng| rng.randint(lower, upper) as f64)
}

fn normal(evaluation: &mut Evaluation, mean: f64, deviation: f64) -> f64 {
    if mean.is_nan() || deviation.is_nan() || deviation < 0.0 {
        return f64::NAN;
    }
    if deviation == 0.0 {
        return mean;
    }
    let Some(rng) = evaluation.random() else {
        return f64::NAN;
    };
    loop {
        let x = 2.0 * unit(rng) - 1.0;
        let y = 2.0 * unit(rng) - 1.0;
        let radius_squared = x * x + y * y;
        if radius_squared > 0.0 && radius_squared < 1.0 {
            let sample = x * (-2.0 * math::ln(radius_squared) / radius_squared).sqrt();
            return mean + deviation * sample;
        }
    }
}
