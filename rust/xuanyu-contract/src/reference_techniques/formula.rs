//! Local evaluation of the formula grammar used by CalcController.
use xuanyu_core::cast_random::CastRng;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::LazyLock;

mod calculus;
mod elementary;
mod math;
mod number_theory;
mod operators;
mod probability;
mod random;
mod special;
mod variadic;

type Variables<'a> = HashMap<&'a str, f64>;

static CONSTANTS: LazyLock<HashMap<String, f64>> = LazyLock::new(|| {
    serde_json::from_str(include_str!(
        "../data/reference-catalogues/mxparser-4.4.2-constants.json"
    ))
    .expect("valid reference constants and units")
});

const MAX_BYTES: usize = 8_192;
const MAX_TOKENS: usize = 512;
const MAX_DEPTH: usize = 64;
const MAX_STEPS: usize = 65_536;
const EPSILON: f64 = 1e-14;

struct Evaluation {
    remaining: Option<usize>,
    rng: Option<CastRng>,
    error: Option<&'static str>,
}

impl Evaluation {
    fn step(&mut self) -> bool {
        self.spend(1)
    }

    fn spend(&mut self, cost: usize) -> bool {
        self.remaining = self.remaining.and_then(|value| value.checked_sub(cost));
        self.remaining.is_some() && self.error.is_none()
    }

    fn random(&mut self) -> Option<&mut CastRng> {
        if self.rng.is_none() {
            let (_, rng) = CastRng::system_record(32).ok()?;
            self.rng = Some(rng);
        }
        self.rng.as_mut()
    }
}

pub(crate) fn calculate(params: &Value) -> Result<Value, String> {
    let expression = java_string(&params["expression"]);
    if expression.is_empty() {
        return Err("miss.expression".into());
    }
    let definitions = java_string(&params["vars"]);
    let result = if expression.len() <= MAX_BYTES && definitions.len() <= MAX_BYTES {
        let mut evaluation = Evaluation {
            remaining: Some(MAX_STEPS),
            rng: None,
            error: None,
        };
        let (mut variables, valid) = parse_definitions(&definitions, &mut evaluation)?;
        let result = if valid {
            evaluate(&expression, &mut variables, &mut evaluation)
        } else {
            None
        };
        if let Some(message) = evaluation.error {
            return Err(message.into());
        }
        result.unwrap_or(f64::NAN)
    } else {
        f64::NAN
    };
    let value = match result {
        f64::INFINITY => json!("Infinity"),
        f64::NEG_INFINITY => json!("-Infinity"),
        x if x.is_nan() => json!("NaN"),
        x => xuanyu_ephe::java_json::double(x),
    };
    Ok(json!({"value": value}))
}

fn java_string(value: &Value) -> std::borrow::Cow<'_, str> {
    match value {
        Value::Null => "".into(),
        Value::String(value) => value.as_str().into(),
        other => other.to_string().into(),
    }
}

fn parse_definitions<'a>(
    definitions: &'a str,
    evaluation: &mut Evaluation,
) -> Result<(Variables<'a>, bool), String> {
    let mut variables = HashMap::new();
    let mut valid = true;
    let java_trim = |c: char| c <= ' ';
    for entry in definitions
        .split([',', '\n'])
        .map(|s| s.trim_matches(java_trim))
    {
        if entry.is_empty() {
            continue;
        }
        let mut fields = entry
            .split('=')
            .map(|s| s.trim_matches(java_trim))
            .filter(|s| !s.is_empty());
        let Some(name) = fields.next() else {
            return Err("Index 0 out of bounds for length 0".into());
        };
        let Some(value) = fields.next() else {
            return Err("Index 1 out of bounds for length 1".into());
        };
        if !identifier(name) {
            continue;
        }
        // Java constructs each Argument independently, so definitions cannot
        // refer to another supplied definition.
        let number = evaluate(value, &mut HashMap::new(), evaluation).unwrap_or(f64::NAN);
        if let Some(message) = evaluation.error {
            return Err(message.into());
        }
        valid &= !CONSTANTS.contains_key(name)
            && !known_function(name)
            && variables.insert(name, number).is_none();
    }
    Ok((variables, valid))
}

#[derive(Clone, Copy, Debug, PartialEq)]
enum Token<'a> {
    Number(f64),
    Name(&'a str),
    Symbol(&'a str),
}

fn identifier(s: &str) -> bool {
    let mut bytes = s.bytes();
    bytes
        .next()
        .is_some_and(|c| c.is_ascii_alphabetic() || c == b'_')
        && bytes.all(|c| c.is_ascii_alphanumeric() || c == b'_')
}

fn lex(input: &str) -> Option<Vec<Token<'_>>> {
    let mut text = input;
    let mut tokens = Vec::new();
    while !text.is_empty() {
        let bytes = text.as_bytes();
        let (n, token) = match bytes[0] {
            c if c.is_ascii_whitespace() => {
                text = &text[1..];
                continue;
            }
            b'0'..=b'9' | b'.' => {
                let mut n = bytes.iter().take_while(|b| b.is_ascii_digit()).count();
                if bytes.get(n) == Some(&b'.') {
                    n += 1;
                    n += bytes[n..].iter().take_while(|b| b.is_ascii_digit()).count();
                }
                if matches!(bytes.get(n), Some(b'e' | b'E')) {
                    n += 1;
                    n += usize::from(matches!(bytes.get(n), Some(b'+' | b'-')));
                    n += bytes[n..].iter().take_while(|b| b.is_ascii_digit()).count();
                }
                (n, Token::Number(text[..n].parse().ok()?))
            }
            b'a'..=b'z' | b'A'..=b'Z' | b'_' => {
                let mut n = bytes
                    .iter()
                    .take_while(|b| b.is_ascii_alphanumeric() || **b == b'_')
                    .count();
                if &text[..n] == "der"
                    && matches!(bytes.get(n), Some(b'+' | b'-'))
                    && text[n + 1..].trim_start().starts_with('(')
                {
                    n += 1;
                }
                (n, Token::Name(&text[..n]))
            }
            b'[' => {
                let n = text.find(']')? + 1;
                (n, Token::Name(&text[..n]))
            }
            b';' => (1, Token::Symbol(",")),
            _ => {
                let n = operators::symbol_width(text)?;
                (n, Token::Symbol(&text[..n]))
            }
        };
        tokens.push(token);
        if tokens.len() > MAX_TOKENS {
            return None;
        }
        text = &text[n..];
    }
    Some(tokens)
}

enum Expr<'a> {
    Number(f64),
    Name(&'a str),
    Unary(&'a str, Box<Self>),
    Binary(&'a str, Box<Self>, Box<Self>),
    Call(&'a str, Vec<Self>),
}

struct Parser<'t, 's> {
    tokens: &'t [Token<'s>],
}

impl<'s> Parser<'_, 's> {
    fn next(&mut self) -> Option<Token<'s>> {
        let (first, rest) = self.tokens.split_first()?;
        self.tokens = rest;
        Some(*first)
    }

    fn take(&mut self, symbol: &str) -> bool {
        if self.tokens.first() != Some(&Token::Symbol(symbol)) {
            return false;
        }
        self.next();
        true
    }

    fn expression(&mut self, minimum: u8, depth: usize) -> Option<Expr<'s>> {
        if depth == MAX_DEPTH {
            return None;
        }
        let next_depth = depth + 1;
        let mut left = match self.next()? {
            Token::Number(value) => Expr::Number(value),
            Token::Name(name) if self.take("(") => {
                let mut args = vec![self.expression(0, next_depth)?];
                while self.take(",") {
                    args.push(self.expression(0, next_depth)?);
                }
                self.take(")").then_some(Expr::Call(name, args))?
            }
            Token::Name(name) => Expr::Name(name),
            Token::Symbol("(") => {
                let value = self.expression(0, next_depth)?;
                self.take(")").then_some(value)?
            }
            Token::Symbol(op @ ("+" | "-" | "~" | "@~")) => {
                let next = self.tokens.first();
                if matches!(next, Some(Token::Symbol("~" | "@~")))
                    || (matches!(op, "+" | "-") && matches!(next, Some(Token::Symbol("+" | "-"))))
                {
                    return None;
                }
                let precedence = if matches!(op, "~" | "@~") {
                    operators::PREFIX_LOGIC
                } else {
                    operators::PREFIX_SIGN
                };
                let operand = self.expression(precedence, next_depth)?;
                Expr::Unary(op, Box::new(operand))
            }
            _ => return None,
        };
        while let Some(Token::Symbol(op)) = self.tokens.first().copied() {
            let Some(precedence) = operators::precedence(op) else {
                break;
            };
            if precedence < minimum {
                break;
            }
            self.next();
            if matches!(op, "!" | "%") {
                if matches!(self.tokens.first(), Some(Token::Symbol("!" | "%"))) {
                    return None;
                }
                left = Expr::Unary(op, Box::new(left));
                continue;
            }
            if matches!(op, "+" | "-")
                && matches!(self.tokens.first(), Some(Token::Symbol("+" | "-")))
            {
                return None;
            }
            let right =
                self.expression(precedence + u8::from(!matches!(op, "^" | "^^")), next_depth)?;
            left = Expr::Binary(op, Box::new(left), Box::new(right));
        }
        Some(left)
    }
}

fn evaluate(input: &str, vars: &mut Variables<'_>, evaluation: &mut Evaluation) -> Option<f64> {
    let tokens = lex(input)?;
    let mut parser = Parser { tokens: &tokens };
    let expression = parser.expression(0, 0)?;
    if !parser.tokens.is_empty() || !expression.valid(vars, &mut Vec::new()) {
        return None;
    }
    let mut locals = HashMap::new();
    let value = expression.eval(vars, &mut locals, evaluation, Arithmetic::Canonical);
    evaluation.remaining.map(|_| almost_integer(value))
}

fn almost_integer(x: f64) -> f64 {
    // mXparser applies this rounding to expressions and sampled subexpressions.
    let nearest = x.round();
    if (x - nearest).abs() <= EPSILON {
        nearest + 0.0
    } else {
        x
    }
}

fn iteration(name: &str) -> bool {
    matches!(
        name,
        "sum" | "prod" | "avg" | "mini" | "maxi" | "vari" | "stdi"
    )
}

fn known_function(name: &str) -> bool {
    matches!(name, "if" | "iff")
        || iteration(name)
        || calculus::Operator::named(name).is_some()
        || random::Function::named(name).is_some()
        || number_theory::function(name).is_some()
        || special::function(name).is_some()
        || variadic::accepts_nan(name)
        || function(name).is_some()
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Arithmetic {
    Canonical,
    Sampled,
}

impl<'a> Expr<'a> {
    fn valid(&self, vars: &Variables<'_>, indices: &mut Vec<&'a str>) -> bool {
        match self {
            Self::Number(_) => true,
            Self::Name(name) => {
                vars.contains_key(name)
                    || CONSTANTS.contains_key(*name)
                    || *name == "[NaN]"
                    || random::Variable::named(name).is_some()
                    || indices.contains(name)
            }
            Self::Unary(_, value) => value.valid(vars, indices),
            Self::Binary(_, a, b) => a.valid(vars, indices) && b.valid(vars, indices),
            Self::Call(name, args) if iteration(name) => {
                let [Self::Name(index), from, to, body, rest @ ..] = args.as_slice() else {
                    return false;
                };
                if !identifier(index)
                    || CONSTANTS.contains_key(*index)
                    || known_function(index)
                    || rest.len() > 1
                    || !from.valid(vars, indices)
                    || !to.valid(vars, indices)
                    || !rest.iter().all(|arg| arg.valid(vars, indices))
                {
                    return false;
                }
                indices.push(index);
                let valid = body.valid(vars, indices);
                indices.pop();
                valid
            }
            Self::Call(name, args) => {
                if let Some(operator) = calculus::Operator::named(name) {
                    return operator.valid(args, vars, indices);
                }
                let arity = if *name == "iff" {
                    if args.len() % 2 != 0 {
                        return false;
                    }
                    0
                } else if *name == "if" {
                    3
                } else if let Some(random) = random::Function::named(name) {
                    random.arity()
                } else if let Some((arity, _)) =
                    number_theory::function(name).or_else(|| special::function(name))
                {
                    arity
                } else if variadic::accepts_nan(name) {
                    0
                } else {
                    let Some((arity, _)) = function(name) else {
                        return false;
                    };
                    arity
                };
                (arity == args.len() || arity == 0)
                    && args.iter().all(|arg| arg.valid(vars, indices))
            }
        }
    }

    fn eval(
        &self,
        vars: &Variables<'_>,
        locals: &mut Variables<'a>,
        evaluation: &mut Evaluation,
        arithmetic: Arithmetic,
    ) -> f64 {
        if !evaluation.step() {
            return f64::NAN;
        }
        match self {
            Self::Number(x) => *x,
            Self::Name(name) => locals
                .get(name)
                .or_else(|| vars.get(name))
                .or_else(|| CONSTANTS.get(*name))
                .copied()
                .unwrap_or_else(|| {
                    random::Variable::named(name)
                        .map_or(f64::NAN, |variable| variable.eval(evaluation))
                }),
            Self::Unary(op, x) => {
                let x = x.eval(vars, locals, evaluation, arithmetic);
                match *op {
                    "+" => x,
                    "-" => -x,
                    "%" => x / 100.0,
                    "~" => operators::not(x),
                    "@~" => operators::complement(x),
                    "!" => factorial(x),
                    _ => f64::NAN,
                }
            }
            Self::Binary(op, a, b) => {
                let a = a.eval(vars, locals, evaluation, arithmetic);
                let b = b.eval(vars, locals, evaluation, arithmetic);
                if *op == "^^" {
                    elementary::tetration(a, b, evaluation)
                } else {
                    binary(op, a, b, arithmetic)
                }
            }
            Self::Call("if", args) => {
                let condition = args[0].eval(vars, locals, evaluation, arithmetic);
                if condition.is_nan() {
                    return f64::NAN;
                }
                args[if operators::not(condition) == 1.0 {
                    2
                } else {
                    1
                }]
                .eval(vars, locals, evaluation, arithmetic)
            }
            Self::Call("iff", args) => {
                for pair in args.chunks_exact(2) {
                    let condition = pair[0].eval(vars, locals, evaluation, arithmetic);
                    if operators::not(condition) == 0.0 {
                        return pair[1].eval(vars, locals, evaluation, arithmetic);
                    }
                }
                f64::NAN
            }
            Self::Call(name, args) if iteration(name) => {
                aggregate(name, args, vars, locals, evaluation)
            }
            Self::Call(name, args) => {
                if let Some(operator) = calculus::Operator::named(name) {
                    return operator.eval(args, vars, locals, evaluation);
                }
                let values: Vec<_> = args
                    .iter()
                    .map(|x| x.eval(vars, locals, evaluation, arithmetic))
                    .collect();
                if evaluation.remaining.is_none() || evaluation.error.is_some() {
                    return f64::NAN;
                }
                if let Some(random) = random::Function::named(name) {
                    return random.eval(&values, evaluation);
                }
                if variadic::accepts_nan(name) {
                    return variadic::with_nan(name, &values);
                }
                if *name != "isNaN" && values.iter().any(|x| x.is_nan()) {
                    return f64::NAN;
                }
                if let Some((_, apply)) =
                    number_theory::function(name).or_else(|| special::function(name))
                {
                    return apply(&values, evaluation);
                }
                let (_, apply) = function(name).expect("validated formula function");
                apply(&values)
            }
        }
    }
}

fn flag(value: bool) -> f64 {
    if value {
        1.0
    } else {
        0.0
    }
}

fn factorial(x: f64) -> f64 {
    let n = x.round();
    if !(0.0..=170.0).contains(&n) {
        return f64::NAN;
    }
    (2..=n as u32).map(f64::from).product()
}

fn binary(op: &str, a: f64, b: f64, mode: Arithmetic) -> f64 {
    if let Some(result) = operators::logical(op, a, b).or_else(|| operators::bitwise(op, a, b)) {
        return result;
    }
    if a.is_nan() || b.is_nan() {
        return f64::NAN;
    }
    match op {
        "+" if mode == Arithmetic::Sampled => a + b,
        "-" if mode == Arithmetic::Sampled => a - b,
        "*" if mode == Arithmetic::Sampled => a * b,
        "/" if mode == Arithmetic::Sampled && b != 0.0 => a / b,
        "+" | "-" | "*" | "/" => arithmetic(op, a, b),
        "#" => a % b,
        "^" => power(a, b),
        _ => operators::relation(op, a, b),
    }
}

// Decimal coefficients of the displayed binary64 operands. The Java engine
// applies canonical decimal arithmetic before converting back to binary64.
fn coefficient(x: f64) -> (i128, i32) {
    let formatted = format!("{x:e}");
    let (mantissa, exponent) = formatted.split_once('e').expect("scientific notation");
    let places = mantissa
        .split_once('.')
        .map_or(0, |(_, right)| right.len() as i32);
    (
        mantissa.replace('.', "").parse().unwrap(),
        exponent.parse::<i32>().unwrap() - places,
    )
}

fn power(base: f64, exponent: f64) -> f64 {
    let integer = exponent.round();
    if base.is_finite() && base != 0.0 && (exponent - integer).abs() <= EPSILON {
        let magnitude = integer.abs() as u32;
        if integer >= 0.0 && magnitude <= 64 {
            return positive_integer_power(base, magnitude);
        }
    }
    // The source recognizes odd integral reciprocals as real roots.
    if base < 0.0 && exponent.abs() < 1.0 && exponent != 0.0 {
        let reciprocal = 1.0 / exponent.abs();
        if (reciprocal - reciprocal.round()).abs() <= EPSILON
            && (reciprocal.round() as u64) % 2 == 1
        {
            return -math::pow(base.abs(), exponent);
        }
    }
    math::pow(base, exponent)
}

fn positive_integer_power(base: f64, magnitude: u32) -> f64 {
    let (coefficient, scale) = coefficient(base);
    let exponent = scale * magnitude as i32;
    if let Some(digits) = coefficient.checked_pow(magnitude) {
        return format!("{digits}e{exponent}").parse().unwrap_or(f64::NAN);
    }
    decimal_product(std::iter::repeat_n(
        (coefficient, scale),
        magnitude as usize,
    ))
}

fn decimal_product(terms: impl IntoIterator<Item = (i128, i32)>) -> f64 {
    // Each significand fits in a 17-digit limb. Arity or the integer
    // exponent bounds the number of multiplications.
    const LIMB: u128 = 100_000_000_000_000_000;
    let mut limbs = vec![1_u128];
    let mut exponent = 0;
    let mut negative = false;
    for (coefficient, scale) in terms {
        if coefficient == 0 {
            return 0.0;
        }
        exponent += scale;
        negative ^= coefficient < 0;
        let factor = coefficient.unsigned_abs();
        let mut carry = 0;
        for limb in &mut limbs {
            let product = *limb * factor + carry;
            *limb = product % LIMB;
            carry = product / LIMB;
        }
        if carry != 0 {
            limbs.push(carry);
        }
    }
    decimal_value(&limbs, exponent, negative)
}

fn decimal_value(limbs: &[u128], exponent: i32, negative: bool) -> f64 {
    use std::fmt::Write;
    let Some(top) = limbs.iter().rposition(|&limb| limb != 0) else {
        return 0.0;
    };
    let mut text = if negative {
        "-".to_owned()
    } else {
        String::new()
    };
    write!(text, "{}", limbs[top]).unwrap();
    for limb in limbs[..top].iter().rev() {
        write!(text, "{limb:017}").unwrap();
    }
    write!(text, "e{exponent}").unwrap();
    text.parse().unwrap_or(f64::NAN)
}

fn arithmetic(op: &str, a: f64, b: f64) -> f64 {
    let binary = || match op {
        "+" => a + b,
        "-" => a - b,
        "*" => a * b,
        "/" if b != 0.0 => a / b,
        _ => f64::NAN,
    };
    if !a.is_finite() || !b.is_finite() || (op == "/" && b == 0.0) {
        return binary();
    }
    let (a, ea) = coefficient(a);
    let (b, eb) = coefficient(b);
    if op == "/" {
        let mut a_abs = a.unsigned_abs();
        let b_abs = b.unsigned_abs();
        let mut digits = (a_abs / b_abs).to_string();
        let mut scale = 0;
        while a_abs % b_abs != 0 && scale < 52 {
            a_abs = (a_abs % b_abs) * 10;
            digits.push(char::from(b'0' + (a_abs / b_abs) as u8));
            scale += 1;
        }
        let sign = if (a < 0) != (b < 0) { "-" } else { "" };
        return format!("{sign}{digits}e{}", ea - eb - scale)
            .parse()
            .unwrap_or_else(|_| binary());
    }
    let combined = if op == "*" {
        Some((a * b, ea + eb))
    } else {
        decimal_add((a, ea), (if op == "+" { b } else { -b }, eb))
    };
    combined
        .and_then(|(x, e)| format!("{x}e{e}").parse().ok())
        .unwrap_or_else(binary)
}

fn decimal_add((a, ea): (i128, i32), (b, eb): (i128, i32)) -> Option<(i128, i32)> {
    if a == 0 {
        return Some((b, eb));
    }
    if b == 0 {
        return Some((a, ea));
    }
    let e = ea.min(eb);
    let align = |x: i128, scale| 10_i128.checked_pow(scale).and_then(|m| x.checked_mul(m));
    let total = align(a, (ea - e) as u32)?.checked_add(align(b, (eb - e) as u32)?)?;
    Some((total, e))
}

fn aggregate<'a>(
    name: &str,
    args: &[Expr<'a>],
    vars: &Variables<'_>,
    locals: &mut Variables<'a>,
    evaluation: &mut Evaluation,
) -> f64 {
    let [Expr::Name(index), from, to, body, step @ ..] = args else {
        unreachable!("validated iteration shape")
    };
    let from = from.eval(vars, locals, evaluation, Arithmetic::Sampled);
    let to = to.eval(vars, locals, evaluation, Arithmetic::Sampled);
    let step = step.first().map_or_else(
        || if from > to { -1.0 } else { 1.0 },
        |step| step.eval(vars, locals, evaluation, Arithmetic::Sampled),
    );
    if !from.is_finite() || !to.is_finite() || !step.is_finite() || step == 0.0 {
        return f64::NAN;
    }
    let previous = locals.get(index).copied();
    let mut result = match name {
        "prod" => 1.0,
        "mini" => f64::INFINITY,
        "maxi" => f64::NEG_INFINITY,
        _ => 0.0,
    };
    let mut values = Vec::new();
    let variance = matches!(name, "vari" | "stdi");
    let mut count = 0;
    let mut decimal_sum = (name == "sum").then_some((0, 0));
    let mut x = from;
    let ascending = step > 0.0;
    if (ascending && from <= to) || (!ascending && from >= to) {
        loop {
            locals.insert(index, x);
            let value = body.eval(vars, locals, evaluation, Arithmetic::Sampled);
            count += 1;
            if !value.is_finite() {
                result = f64::NAN;
                decimal_sum = None;
                break;
            }
            if variance {
                values.push(almost_integer(value));
            }
            decimal_sum = decimal_sum.and_then(|current| decimal_add(current, coefficient(value)));
            result = match name {
                "prod" => result * value,
                "mini" => result.min(value),
                "maxi" => result.max(value),
                _ => result + value,
            };
            if x == to {
                break;
            }
            let next = x + step;
            if next == x {
                result = f64::NAN;
                decimal_sum = None;
                break;
            }
            // The endpoint is included if the last step reaches it or comes
            // within half a step, including a slight floating-point overshoot.
            if (ascending && next >= to) || (!ascending && next <= to) {
                if variance || (next - to).abs() <= step.abs() / 2.0 {
                    x = to;
                } else {
                    break;
                }
            } else {
                x = next;
            }
        }
    }
    if let Some(value) = previous {
        locals.insert(index, value);
    } else {
        locals.remove(index);
    }
    if variance {
        let variance = if result.is_nan() {
            result
        } else {
            sample_variance(&values)
        };
        if name == "stdi" {
            variance.sqrt()
        } else {
            variance
        }
    } else if name == "avg" {
        result / f64::from(count)
    } else if let Some((digits, exponent)) = decimal_sum {
        format!("{digits}e{exponent}").parse().unwrap_or(result)
    } else {
        result
    }
}

fn sample_variance(values: &[f64]) -> f64 {
    match values.len() {
        0 => f64::NAN,
        1 => 0.0,
        count => {
            let average = values.iter().sum::<f64>() / count as f64;
            values
                .iter()
                .map(|x| {
                    let delta = x - average;
                    delta * delta
                })
                .sum::<f64>()
                / (count - 1) as f64
        }
    }
}

type Function = (usize, fn(&[f64]) -> f64);

fn function(name: &str) -> Option<Function> {
    Some(match name {
        "abs" => (1, |a| a[0].abs()),
        "sgn" => (1, |a| if a[0] == 0.0 { 0.0 } else { a[0].signum() }),
        "sqrt" => (1, |a| a[0].sqrt()),
        "cbrt" => (1, |a| a[0].cbrt()),
        "exp" => (1, |a| math::exp(a[0])),
        "ln" => (1, |a| if a[0] > 0.0 { math::ln(a[0]) } else { f64::NAN }),
        "log2" => (1, |a| a[0].log2()),
        "log10" => (1, |a| a[0].log10()),
        "log" => (2, |a| math::ln(a[1]) / math::ln(a[0])),
        "floor" => (1, |a| a[0].floor()),
        "ceil" => (1, |a| a[0].ceil()),
        "round" => (2, |a| round_half_up(a[0], a[1])),
        "mod" => (2, |a| a[0] % a[1]),
        _ => {
            return elementary::function(name)
                .or_else(|| probability::function(name))
                .or_else(|| variadic::function(name))
        }
    })
}

fn round_half_up(x: f64, digits: f64) -> f64 {
    if digits < 0.0 {
        return f64::NAN;
    }
    if !x.is_finite() || digits >= 324.0 {
        return x;
    }
    let (mut c, e) = coefficient(x);
    let removed = -e - digits as i32;
    if removed <= 0 {
        return x;
    }
    let Some(scale) = 10_i128.checked_pow(removed as u32) else {
        return 0.0;
    };
    c = c / scale + c.signum() * i128::from((c % scale).abs() >= scale / 2);
    format!("{c}e{}", -(digits as i32))
        .parse()
        .unwrap_or(f64::NAN)
}
