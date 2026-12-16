//! Numerical routines following the evaluation sequence of mXparser 4.4.2.
use super::{
    almost_integer, identifier, known_function, math, round_half_up, Arithmetic, Evaluation, Expr,
    Variables, CONSTANTS,
};
use xuanyu_core::cast_random::CastRng;

#[derive(Clone, Copy)]
pub(super) enum Operator {
    Integral,
    Solve,
    Derivative(Direction),
    HigherDerivative,
    ForwardDifference,
    BackwardDifference,
}

#[derive(Clone, Copy)]
pub(super) enum Direction {
    Central,
    Left,
    Right,
}

impl Operator {
    pub(super) fn named(name: &str) -> Option<Self> {
        Some(match name {
            "int" => Self::Integral,
            "solve" => Self::Solve,
            "der" => Self::Derivative(Direction::Central),
            "der-" => Self::Derivative(Direction::Left),
            "der+" => Self::Derivative(Direction::Right),
            "dern" => Self::HigherDerivative,
            "diff" => Self::ForwardDifference,
            "difb" => Self::BackwardDifference,
            _ => return None,
        })
    }

    fn variable<'a>(self, args: &[Expr<'a>]) -> Option<&'a str> {
        let (position, valid_arity) = match self {
            Self::Integral | Self::Solve => (1, args.len() == 4),
            Self::Derivative(_) => (1, matches!(args.len(), 2 | 3 | 4 | 5)),
            Self::HigherDerivative => (2, matches!(args.len(), 3 | 5)),
            Self::ForwardDifference | Self::BackwardDifference => (1, matches!(args.len(), 2 | 3)),
        };
        if !valid_arity {
            return None;
        }
        match args.get(position) {
            Some(Expr::Name(name))
                if identifier(name) && !CONSTANTS.contains_key(*name) && !known_function(name) =>
            {
                Some(*name)
            }
            _ => None,
        }
    }

    pub(super) fn valid<'a>(
        self,
        args: &[Expr<'a>],
        vars: &Variables<'_>,
        indices: &mut Vec<&'a str>,
    ) -> bool {
        let Some(variable) = self.variable(args) else {
            return false;
        };
        let position = if matches!(self, Self::HigherDerivative) {
            2
        } else {
            1
        };
        if args
            .iter()
            .enumerate()
            .skip(1)
            .any(|(value_position, value)| {
                value_position != position && !value.valid(vars, indices)
            })
        {
            return false;
        }
        indices.push(variable);
        let valid = args[0].valid(vars, indices);
        indices.pop();
        valid
    }

    pub(super) fn eval<'a>(
        self,
        args: &[Expr<'a>],
        vars: &Variables<'_>,
        locals: &mut Variables<'a>,
        evaluation: &mut Evaluation,
    ) -> f64 {
        let variable = self.variable(args).expect("validated calculus parameters");
        let previous = locals.get(variable).copied();
        let current = previous
            .or_else(|| vars.get(variable).copied())
            .unwrap_or(f64::NAN);
        let mut evaluate = |index: usize| {
            almost_integer(args[index].eval(vars, locals, evaluation, Arithmetic::Sampled))
        };
        let (point, other, tolerance, limit) = match self {
            Self::Integral | Self::Solve => (evaluate(2), evaluate(3), 0.0, 0),
            Self::Derivative(_) => match args.len() {
                2 => (current, 0.0, 1e-8, 20),
                3 => (evaluate(2), 0.0, 1e-8, 20),
                4 => (current, 0.0, evaluate(2), step_limit(evaluate(3))),
                5 => (evaluate(2), 0.0, evaluate(3), step_limit(evaluate(4))),
                _ => unreachable!(),
            },
            Self::HigherDerivative if args.len() == 5 => {
                (current, evaluate(1), evaluate(3), step_limit(evaluate(4)))
            }
            Self::HigherDerivative => (current, evaluate(1), 1e-6, 20),
            Self::ForwardDifference | Self::BackwardDifference => (
                current,
                if args.len() == 3 { evaluate(2) } else { 1.0 },
                0.0,
                0,
            ),
        };
        if !point.is_finite() || !other.is_finite() || !tolerance.is_finite() {
            return f64::NAN;
        }
        let mut sample = |point| {
            locals.insert(variable, point);
            almost_integer(args[0].eval(vars, locals, evaluation, Arithmetic::Sampled))
        };
        let result = match self {
            Self::Integral => trapezoid(&mut sample, point, other),
            Self::Solve => solve(&mut sample, point, other),
            Self::Derivative(direction) => {
                derivative(&mut sample, point, direction, tolerance, limit)
            }
            Self::HigherDerivative => derivative_nth(&mut sample, point, other, tolerance, limit),
            Self::ForwardDifference => sample(point + other) - sample(point),
            Self::BackwardDifference => sample(point) - sample(point - other),
        };
        if let Some(value) = previous {
            locals.insert(variable, value);
        } else {
            locals.remove(variable);
        }
        result
    }
}

fn step_limit(value: f64) -> u32 {
    ((value + 0.5).floor() as u32).clamp(1, 100)
}

fn trapezoid(sample: &mut impl FnMut(f64) -> f64, from: f64, to: f64) -> f64 {
    let mut step = 0.5 * (to - from);
    let mut field = sample(from) + sample(to) + 2.0 * sample(from + step);
    let mut integral = field * step * 0.5;
    for pass in 1..=20 {
        if !integral.is_finite() {
            return f64::NAN;
        }
        let mut x = from + 0.5 * step;
        for _ in 0..(1 << pass) {
            let value = sample(x);
            if !value.is_finite() {
                return f64::NAN;
            }
            field += 2.0 * value;
            x += step;
        }
        step *= 0.5;
        let next = field * step * 0.5;
        if (next - integral).abs() <= 1e-6 {
            return next;
        }
        integral = next;
    }
    integral
}

fn derivative(
    sample: &mut impl FnMut(f64) -> f64,
    point: f64,
    direction: Direction,
    tolerance: f64,
    steps: u32,
) -> f64 {
    let step = if matches!(direction, Direction::Left) {
        -0.1
    } else {
        0.1
    };
    if matches!(direction, Direction::Central) {
        return refine(
            |step| (sample(point + step) - sample(point - step)) / (2.0 * step),
            step,
            tolerance,
            steps,
        );
    }
    let base = sample(point);
    refine(
        |step| (sample(point + step) - base) / step,
        step,
        tolerance,
        steps,
    )
}

fn refine(
    mut approximation: impl FnMut(f64) -> f64,
    mut step: f64,
    tolerance: f64,
    steps: u32,
) -> f64 {
    let mut previous = approximation(step);
    for _ in 0..steps {
        step /= 2.0;
        let next = approximation(step);
        if (next - previous).abs() <= tolerance {
            return next;
        }
        previous = next;
    }
    previous
}

fn derivative_nth(
    sample: &mut impl FnMut(f64) -> f64,
    point: f64,
    order: f64,
    tolerance: f64,
    steps: u32,
) -> f64 {
    let n = (order + 0.5).floor();
    if n > 64.0 {
        return f64::NAN;
    }
    let n = n as i32;
    let mut one_sided = |direction: i32| {
        refine(
            |step| {
                let mut sum = 0.0;
                let mut coefficient = 1.0;
                // The reference series starts at k=1 on each side.
                for k in 1..=n {
                    coefficient *= f64::from(n - k + 1) / f64::from(k);
                    let sign_power = if direction < 0 { k } else { n - k };
                    let sign = if sign_power % 2 == 0 { 1.0 } else { -1.0 };
                    sum += sign * coefficient * sample(point + f64::from(direction * k) * step);
                }
                sum / math::pow(step, f64::from(n))
            },
            0.01,
            tolerance,
            steps,
        )
    };
    (one_sided(-1) + one_sided(1)) / 2.0
}

fn solve(sample: &mut impl FnMut(f64) -> f64, from: f64, to: f64) -> f64 {
    const TOLERANCE: f64 = 1e-9;
    let (mut a, mut b) = (from.min(to), from.max(to));
    let (mut fa, mut fb) = (sample(a), sample(b));
    if fa.abs() <= TOLERANCE {
        return a;
    }
    if fb.abs() <= TOLERANCE {
        return b;
    }
    if a == b || !fa.is_finite() || !fb.is_finite() {
        return f64::NAN;
    }

    // With same-sign endpoints the source looks for a bracket using random
    // pairs. The root in a multi-root range can therefore vary between calls.
    if fa * fb > 0.0 {
        let Ok((_, mut entropy)) = CastRng::system_record(32) else {
            return f64::NAN;
        };
        const GRID: u64 = 1 << 53;
        let mut point = || a + (b - a) * (entropy.below(GRID) as f64 / GRID as f64);
        let mut bracket = None;
        for _ in 0..100 {
            let (x, y) = (point(), point());
            let (x, y) = (x.min(y), x.max(y));
            let (fx, fy) = (sample(x), sample(y));
            if fx.abs() <= TOLERANCE {
                return x;
            }
            if fy.abs() <= TOLERANCE {
                return y;
            }
            if fx * fy < 0.0 {
                bracket = Some((x, y, fx, fy));
                break;
            }
        }
        let Some(found) = bracket else {
            return f64::NAN;
        };
        (a, b, fa, fb) = found;
    }
    let mut c = a;
    let mut fc = sample(c);
    order_bracket(&mut a, &mut b, &mut fa, &mut fb);
    for _ in 0..100 {
        if fb.abs() <= TOLERANCE || (b - a).abs() <= TOLERANCE {
            break;
        }
        let proposed = if fa != fc && fb != fc {
            a * fb * fc / ((fa - fb) * (fa - fc))
                + b * fa * fc / ((fb - fa) * (fb - fc))
                + c * fa * fb / ((fc - fa) * (fc - fb))
        } else {
            b - fb * (b - a) / (fb - fa)
        };
        let x = if proposed < 3.0 * (a + b) / 4.0
            || proposed > b
            || (proposed - b).abs() >= (b - c).abs() / 2.0
        {
            (a + b) / 2.0
        } else {
            proposed
        };
        let fx = sample(x);
        if !fx.is_finite() {
            return f64::NAN;
        }
        c = b;
        fc = fb;
        // mXparser 4.4.2 replaces the endpoint coordinate here while keeping
        // its old sampled value. This affects convergence and output rounding.
        if fa * fx < 0.0 {
            b = x;
        } else {
            a = x;
        }
        order_bracket(&mut a, &mut b, &mut fa, &mut fb);
    }
    round_half_up(b, 8.0)
}

fn order_bracket(a: &mut f64, b: &mut f64, fa: &mut f64, fb: &mut f64) {
    if fa.abs() < fb.abs() {
        std::mem::swap(a, b);
        std::mem::swap(fa, fb);
    }
}
