//! Symbol precedence and scalar rules from the reference expression evaluator.

use super::{flag, EPSILON};

const MULTI_CHARACTER: &[&str] = &[
    "~&&", "~/\\", "~||", "~\\/", "(+)", "-->", "<--", "-/>", "</-", "<->", "@<<", "@>>", "~&",
    "~|", "/\\", "\\/", "@~", "@&", "@^", "@|", "^^", "~=", "!=", "<>", "<=", ">=", "==", "&&",
    "||",
];

pub(super) fn symbol_width(text: &str) -> Option<usize> {
    if let Some(symbol) = MULTI_CHARACTER
        .iter()
        .find(|symbol| text.starts_with(**symbol))
    {
        return Some(symbol.len());
    }
    match text.as_bytes()[0] {
        b'(' | b')' | b',' | b'+' | b'-' | b'*' | b'/' | b'^' | b'#' | b'%' | b'!' | b'='
        | b'<' | b'>' | b'&' | b'|' | b'~' => Some(1),
        _ => None,
    }
}

pub(super) const PREFIX_SIGN: u8 = 19;
pub(super) const PREFIX_LOGIC: u8 = 13;

pub(super) fn precedence(op: &str) -> Option<u8> {
    Some(match op {
        "@&" | "@^" | "@|" | "@<<" | "@>>" => 1,
        "-->" | "<--" | "-/>" | "</-" | "<->" => 2,
        "|" | "||" | "\\/" | "~|" | "~||" | "~\\/" | "(+)" => 3,
        "&" | "&&" | "/\\" | "~&" | "~&&" | "~/\\" => 4,
        ">=" => 5,
        "<=" => 6,
        ">" => 7,
        "<" => 8,
        "=" | "==" => 9,
        "!=" | "<>" | "~=" => 10,
        "+" | "-" => 11,
        "*" | "/" => 12,
        "#" => 14,
        "%" => 15,
        "!" => 16,
        "^" => 17,
        "^^" => 18,
        _ => return None,
    })
}

pub(super) fn not(value: f64) -> f64 {
    Truth::from(value).not().number()
}

pub(super) fn complement(value: f64) -> f64 {
    (!(value as i64)) as f64
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Truth {
    False,
    True,
    Unknown,
}

impl From<f64> for Truth {
    fn from(value: f64) -> Self {
        if value.is_nan() {
            Self::Unknown
        } else if value.abs() <= EPSILON {
            Self::False
        } else {
            Self::True
        }
    }
}

impl Truth {
    fn number(self) -> f64 {
        match self {
            Self::False => 0.0,
            Self::True => 1.0,
            Self::Unknown => f64::NAN,
        }
    }

    fn not(self) -> Self {
        match self {
            Self::False => Self::True,
            Self::True => Self::False,
            Self::Unknown => Self::Unknown,
        }
    }

    fn and(self, other: Self) -> Self {
        match (self, other) {
            (Self::False, _) | (_, Self::False) => Self::False,
            (Self::True, Self::True) => Self::True,
            _ => Self::Unknown,
        }
    }

    fn or(self, other: Self) -> Self {
        self.not().and(other.not()).not()
    }

    fn xor(self, other: Self) -> Self {
        if self == Self::Unknown || other == Self::Unknown {
            Self::Unknown
        } else if self == other {
            Self::False
        } else {
            Self::True
        }
    }
}

pub(super) fn logical(op: &str, a: f64, b: f64) -> Option<f64> {
    let (a, b) = (Truth::from(a), Truth::from(b));
    let result = match op {
        "&" | "&&" | "/\\" => a.and(b),
        "~&" | "~&&" | "~/\\" => a.and(b).not(),
        "|" | "||" | "\\/" => a.or(b),
        "~|" | "~||" | "~\\/" => a.or(b).not(),
        "(+)" => a.xor(b),
        "-->" => a.not().or(b),
        "<--" => b.not().or(a),
        "-/>" => a.and(b.not()),
        "</-" => b.and(a.not()),
        "<->" => a.xor(b).not(),
        _ => return None,
    };
    Some(result.number())
}

pub(super) fn bitwise(op: &str, a: f64, b: f64) -> Option<f64> {
    // Java narrows doubles to signed long before applying the operation.
    let (a, b) = (a as i64, b as i64);
    let value = match op {
        "@&" => a & b,
        "@^" => a ^ b,
        "@|" => a | b,
        "@<<" => a.wrapping_shl(b as u32),
        "@>>" => a.wrapping_shr(b as u32),
        _ => return None,
    };
    Some(value as f64)
}

pub(super) fn relation(op: &str, a: f64, b: f64) -> f64 {
    let magnitude = b.abs();
    let ulp = (magnitude.next_up() - magnitude).abs();
    let equal = if a.is_finite() && b.is_finite() {
        (a - b).abs() <= EPSILON.max(ulp)
    } else {
        false
    };
    flag(match op {
        "=" | "==" => equal,
        "!=" | "<>" | "~=" => !equal,
        "<" => !equal && a < b,
        ">" => !equal && a > b,
        "<=" => equal || a < b,
        ">=" => equal || a > b,
        _ => unreachable!("validated relation"),
    })
}
