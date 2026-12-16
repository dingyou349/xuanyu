//! Java ConvertUtility parameter conversions used by native endpoint adapters.
use serde_json::Value;

/// `getValueAsBool`: recognized values override the caller's default.
pub fn boolean(value: Option<&Value>, default: bool) -> bool {
    match value {
        Some(Value::Bool(value)) => *value,
        Some(Value::Number(value)) => {
            if value.as_i64() == Some(0) || value.as_u64() == Some(0) {
                false
            } else {
                match value.as_f64() {
                    Some(number) if number == 1.0 => true,
                    // Java Double.toString(-0.0) is "-0.0", which is not
                    // one of ConvertUtility's recognized false strings.
                    Some(number) if number == 0.0 && !number.is_sign_negative() => false,
                    _ => default,
                }
            }
        }
        Some(Value::String(value)) => match value.to_ascii_uppercase().as_str() {
            "Y" | "TRUE" | "是" | "开" | "YES" | "1" | "1.0" | "ON" | "ACTIVE" | "ENABLE" => true,
            "N" | "FALSE" | "否" | "关" | "NO" | "0" | "0.0" | "OFF" | "INACTIVE" | "DISABLE" => false,
            _ => default,
        },
        _ => default,
    }
}

/// Finite numbers and numeric strings override the predictive Java default.
pub fn double(value: Option<&Value>, default: f64) -> f64 {
    match value {
        Some(Value::Number(number)) => number.as_f64(),
        Some(Value::String(value)) => value.parse::<f64>().ok(),
        _ => None,
    }
    .filter(|value| value.is_finite())
    .unwrap_or(default)
}

// BigDecimal.intValue truncates the fraction, then keeps the low 32 bits.
// Keep decimal strings exact even when they exceed f64's integer precision.
fn java_decimal_integer(text: &str) -> Option<i32> {
    // BigDecimal parses UTF-16 digits using Character.digit(char, 10).
    // Reuse the BMP decimal-digit blocks used by the Bazi source adapter;
    // supplementary characters remain invalid because Java sees surrogates.
    const DIGIT_ZEROS: &[u32] = &[
        0x30, 0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6, 0xb66, 0xbe6,
        0xc66, 0xce6, 0xd66, 0xe50, 0xed0, 0xf20, 0x1040, 0x1090, 0x17e0, 0x1810,
        0x1946, 0x19d0, 0x1a80, 0x1a90, 0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620,
        0xa8d0, 0xa900, 0xa9d0, 0xa9f0, 0xaa50, 0xabf0, 0xff10,
    ];
    let normalized = (!text.is_ascii()).then(|| {
        text.chars().map(|character| {
            let code = character as u32;
            DIGIT_ZEROS.iter().find_map(|zero| {
                code.checked_sub(*zero).filter(|digit| *digit < 10)
            }).map_or(character, |digit| char::from(b'0' + digit as u8))
        }).collect::<String>()
    });
    let text = normalized.as_deref().unwrap_or(text);
    let bytes = text.as_bytes();
    let mut at = 0;
    let negative = match bytes.first() {
        Some(b'-') => { at += 1; true }
        Some(b'+') => { at += 1; false }
        _ => false,
    };
    let start = at;
    let mut digits = 0_i64;
    let mut fractional = 0_i64;
    let mut dot = false;
    while let Some(&byte) = bytes.get(at) {
        match byte {
            b'0'..=b'9' => {
                digits += 1;
                if dot { fractional += 1; }
            }
            b'.' if !dot => dot = true,
            _ => break,
        }
        at += 1;
    }
    if digits == 0 { return None; }
    let end = at;
    let exponent = if matches!(bytes.get(at), Some(b'e' | b'E')) {
        at += 1;
        text.get(at..)?.parse::<i64>().ok()?
    } else {
        if at != bytes.len() { return None; }
        0
    };
    let scale = fractional.checked_sub(exponent)?;
    i32::try_from(scale).ok()?; // BigDecimal rejects an out-of-range scale.
    let integer_digits = digits.checked_sub(scale)?;
    if integer_digits <= 0 { return Some(0); }
    let mut result = 0_u32;
    for byte in bytes[start..end].iter().copied().filter(u8::is_ascii_digit)
        .take(integer_digits.min(digits) as usize)
    {
        result = result.wrapping_mul(10).wrapping_add(u32::from(byte - b'0'));
    }
    let zeros = integer_digits - digits;
    if zeros >= 32 {
        result = 0; // 10^32 is divisible by 2^32.
    } else if zeros > 0 {
        result = result.wrapping_mul(10_u32.wrapping_pow(zeros as u32));
    }
    if negative { result = result.wrapping_neg(); }
    Some(result as i32)
}

fn java_double_integer(number: f64) -> i32 {
    // A Java Double is converted to an exact BigDecimal, not to a saturated
    // i32 or i64. Extract the integer bits before applying the low-32 rule.
    let bits = number.to_bits();
    let exponent = ((bits >> 52) & 0x7ff) as i32 - 1023;
    let mantissa = (bits & ((1_u64 << 52) - 1)) | (1_u64 << 52);
    let mut result = if exponent < 0 || exponent >= 84 {
        0
    } else if exponent <= 52 {
        (mantissa >> (52 - exponent)) as u32
    } else {
        (mantissa as u32).wrapping_shl((exponent - 52) as u32)
    };
    if bits >> 63 != 0 { result = result.wrapping_neg(); }
    result as i32
}

pub fn integer(value: Option<&Value>, default: i64) -> i64 {
    let parsed = match value {
        Some(Value::Bool(value)) => Some(i32::from(*value)),
        Some(Value::Number(value)) => value.as_i64().map(|n| n as i32)
            .or_else(|| value.as_u64().map(|n| n as i32))
            .or_else(|| {
                // With arbitrary_precision, an out-of-range JSON integer
                // still retains its exact digits. Jackson supplies those as
                // BigInteger, but decimal/exponent tokens remain Doubles.
                let text = value.to_string();
                if text.contains(['.', 'e', 'E']) {
                    value.as_f64().map(java_double_integer)
                } else {
                    java_decimal_integer(&text)
                }
            }),
        Some(Value::String(value)) => {
            if let Some(hex) = value.strip_prefix("0x").or_else(|| value.strip_prefix("0X")) {
                hex.bytes().try_fold(0_u32, |acc, byte| {
                    (byte as char).to_digit(16).map(|digit| acc.wrapping_shl(4) | digit)
                }).map(|n| n as i32)
            } else {
                java_decimal_integer(value)
            }
        }
        _ => None,
    };
    parsed.map(i64::from).unwrap_or(default)
}

#[cfg(test)]
mod tests {
    use super::boolean;
    use serde_json::json;

    #[test]
    fn boolean_false_values_override_a_true_default() {
        for value in [json!(false), json!(0), json!(0.0), json!("false"), json!("OFF"), json!("否")] {
            assert!(!boolean(Some(&value), true), "{value}");
        }
        for value in [json!(null), json!("unknown"), json!(2)] {
            assert!(boolean(Some(&value), true), "{value}");
            assert!(!boolean(Some(&value), false), "{value}");
        }
        assert!(boolean(None, true));
        let negative_zero: serde_json::Value = serde_json::from_str("-0.0").unwrap();
        assert!(boolean(Some(&negative_zero), true));
        assert!(!boolean(Some(&negative_zero), false));
    }
}
