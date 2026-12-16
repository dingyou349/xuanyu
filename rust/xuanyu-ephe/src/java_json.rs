//! Decimal output at an explicitly Java-compatible protocol boundary.
//! JRE 17's Double formatter has stricter stopping intervals than the native
//! JSON formatter. Keep these decimal tokens out of calculation inputs.
use serde_json::{Number, Value};
use std::cmp::Ordering;

// Small unsigned arithmetic used only to compare a decimal candidate with an
// exact binary interval. Binary64 needs at most a few dozen 32-bit words.
#[derive(Clone)]
struct Words(Vec<u32>);

impl Words {
    fn scaled(value: u64, twos: i32, fives: i32) -> Self {
        debug_assert!(twos >= 0 && fives >= 0);
        let mut result = Self(vec![value as u32, (value >> 32) as u32]);
        result.trim();
        for _ in 0..fives {
            let mut carry = 0_u64;
            for word in &mut result.0 {
                let product = u64::from(*word) * 5 + carry;
                *word = product as u32;
                carry = product >> 32;
            }
            if carry != 0 {
                result.0.push(carry as u32);
            }
        }
        let mut shifted = vec![0; twos as usize / 32];
        let mut carry = 0_u64;
        for word in result.0 {
            let next = (u64::from(word) << (twos as u32 % 32)) | carry;
            shifted.push(next as u32);
            carry = next >> 32;
        }
        if carry != 0 {
            shifted.push(carry as u32);
        }
        Self(shifted)
    }

    fn trim(&mut self) {
        while self.0.len() > 1 && self.0.last() == Some(&0) {
            self.0.pop();
        }
    }

    fn cmp(&self, other: &Self) -> Ordering {
        self.0
            .len()
            .cmp(&other.0.len())
            .then_with(|| self.0.iter().rev().cmp(other.0.iter().rev()))
    }

    fn minus(&self, other: &Self) -> Self {
        debug_assert!(self.cmp(other) != Ordering::Less);
        let mut result = self.clone();
        let mut borrow = 0_i64;
        for (index, word) in result.0.iter_mut().enumerate() {
            let difference =
                i64::from(*word) - i64::from(other.0.get(index).copied().unwrap_or(0)) - borrow;
            *word = difference as u32;
            borrow = i64::from(difference < 0);
        }
        result.trim();
        result
    }

    fn times(&mut self, factor: u32) {
        let mut carry = 0_u64;
        for word in &mut self.0 {
            let product = u64::from(*word) * u64::from(factor) + carry;
            *word = product as u32;
            carry = product >> 32;
        }
        if carry != 0 {
            self.0.push(carry as u32);
        }
    }

    fn plus(&self, other: &Self) -> Self {
        let mut result = self.clone();
        result.0.resize(self.0.len().max(other.0.len()), 0);
        let mut carry = 0_u64;
        for (index, word) in result.0.iter_mut().enumerate() {
            let sum =
                u64::from(*word) + u64::from(other.0.get(index).copied().unwrap_or(0)) + carry;
            *word = sum as u32;
            carry = sum >> 32;
        }
        if carry != 0 {
            result.0.push(carry as u32);
        }
        result
    }

    fn next_digit(&mut self, divisor: &Self) -> u8 {
        let mut digit = 0;
        while self.cmp(divisor) != Ordering::Less {
            *self = self.minus(divisor);
            digit += 1;
        }
        debug_assert!(digit <= 9);
        self.times(10);
        digit
    }
}

fn java_digits(bits: u64) -> (String, i32) {
    let exponent = ((bits >> 52) & 0x7ff) as i32;
    let fraction = bits & ((1_u64 << 52) - 1);
    let (normalized, binary_exponent, significant_bits) = if exponent == 0 {
        let shift = fraction.leading_zeros() as i32 - 11;
        (
            fraction << shift,
            -1022 - shift,
            64 - fraction.leading_zeros() as i32,
        )
    } else {
        (fraction | (1_u64 << 52), exponent - 1023, 53)
    };
    let fraction_bits = 53 - normalized.trailing_zeros() as i32;

    // Java's small-integer path rounds insignificant decimal places before
    // digit generation, rather than using the generic roundtrip interval.
    if (-21..=62).contains(&binary_exponent) && fraction_bits <= binary_exponent + 1 {
        let mut integer = if binary_exponent >= 52 {
            normalized << (binary_exponent - 52)
        } else {
            normalized >> (52 - binary_exponent)
        };
        let mut places = 0;
        if binary_exponent > significant_bits {
            let insignificant = 1_u64 << (binary_exponent - significant_bits - 1);
            places = insignificant.ilog10() as i32;
        }
        if places != 0 {
            let divisor = 10_u64.pow(places as u32);
            integer = integer / divisor + u64::from(integer % divisor >= divisor / 2);
        }
        return (integer.to_string(), places);
    }

    let mantissa = f64::from_bits((1023_u64 << 52) | fraction);
    let mut decimal_exponent = ((mantissa - 1.5) * 0.289529654
        + 0.176091259
        + f64::from(binary_exponent) * 0.301029995663981)
        .floor() as i32;
    // Normalized mantissa is needed for subnormal exponent estimation too.
    if exponent == 0 {
        let mantissa = f64::from_bits((1023_u64 << 52) | (normalized & ((1_u64 << 52) - 1)));
        decimal_exponent = ((mantissa - 1.5) * 0.289529654
            + 0.176091259
            + f64::from(binary_exponent) * 0.301029995663981)
            .floor() as i32;
    }
    let unit_exponent = binary_exponent - 52;
    let margin_exponent = binary_exponent - significant_bits - i32::from(fraction_bits == 1);
    // The legacy fixed-width and large-integer branches differ at the upper
    // interval boundary. Classify from the source's factored powers, before
    // constructing the exact unsigned ratio below.
    let tiny_bits = (fraction_bits - binary_exponent - 1).max(0);
    let binary_fives = (-decimal_exponent).max(0);
    let divisor_fives = decimal_exponent.max(0);
    let mut binary_twos = binary_fives + tiny_bits + binary_exponent - fraction_bits + 1;
    let mut divisor_twos = divisor_fives + tiny_bits;
    let common_twos = binary_twos.min(divisor_twos);
    binary_twos -= common_twos;
    divisor_twos -= common_twos;
    let margin_twos = binary_fives + tiny_bits + binary_exponent
        - significant_bits
        - common_twos
        - i32::from(fraction_bits == 1);
    if margin_twos < 0 {
        binary_twos -= margin_twos;
        divisor_twos -= margin_twos;
    }
    let five_bits = |power: i32| {
        if power == 0 {
            0
        } else if power < 27 {
            5_u64.pow(power as u32).ilog2() as i32 + 1
        } else {
            power * 3
        }
    };
    let inclusive_upper = fraction_bits + binary_twos + five_bits(binary_fives) >= 64
        || divisor_twos + 1 + five_bits(divisor_fives + 1) >= 64;
    let twos = (decimal_exponent - unit_exponent)
        .max(decimal_exponent - margin_exponent)
        .max(0);
    let fives = decimal_exponent.max(0);
    let mut remainder = Words::scaled(
        normalized,
        unit_exponent - decimal_exponent + twos,
        -decimal_exponent + fives,
    );
    let divisor = Words::scaled(1, twos, fives);
    let mut margin = Words::scaled(
        1,
        margin_exponent - decimal_exponent + twos,
        -decimal_exponent + fives,
    );
    let mut ten_divisor = divisor.clone();
    ten_divisor.times(10);
    let mut digits = Vec::with_capacity(18);
    let first = remainder.next_digit(&divisor);
    margin.times(10);
    let mut low = remainder.cmp(&margin) == Ordering::Less;
    let upper = |remainder: &Words, margin: &Words| {
        let comparison = remainder.plus(margin).cmp(&ten_divisor);
        comparison == Ordering::Greater || (inclusive_upper && comparison == Ordering::Equal)
    };
    let mut high = upper(&remainder, &margin);
    if first == 0 && !high {
        decimal_exponent -= 1;
    } else {
        digits.push(first);
    }
    if decimal_exponent < -3 || decimal_exponent >= 8 {
        low = false;
        high = false;
    }
    while !low && !high {
        digits.push(remainder.next_digit(&divisor));
        margin.times(10);
        low = remainder.cmp(&margin) == Ordering::Less;
        high = upper(&remainder, &margin);
    }
    let mut twice_remainder = remainder.clone();
    twice_remainder.times(2);
    let round_up = high
        && (!low
            || twice_remainder.cmp(&ten_divisor) == Ordering::Greater
            || (twice_remainder.cmp(&ten_divisor) == Ordering::Equal
                && digits.last().unwrap() % 2 != 0));
    if round_up {
        let mut at = digits.len() - 1;
        while at > 0 && digits[at] == 9 {
            digits[at] = 0;
            at -= 1;
        }
        if digits[at] == 9 {
            digits[0] = 1;
            decimal_exponent += 1;
        } else {
            digits[at] += 1;
        }
    }
    let places = decimal_exponent - digits.len() as i32 + 1;
    (
        digits
            .into_iter()
            .map(|digit| char::from(b'0' + digit))
            .collect(),
        places,
    )
}

/// Preserve the decimal text of a Java Double without turning it into a string.
pub fn double(value: f64) -> Value {
    if !value.is_finite() {
        return Value::Null;
    }
    if value == 0.0 {
        return Value::Number(Number::from_f64(value).unwrap());
    }
    let (digits, places) = java_digits(value.abs().to_bits());
    let mantissa = if digits.len() == 1 {
        digits.clone()
    } else {
        format!("{}.{}", &digits[..1], &digits[1..])
    };
    let exponent = places + digits.len() as i32 - 1;
    let text = format!(
        "{}{mantissa}e{exponent}",
        if value.is_sign_negative() { "-" } else { "" }
    );
    let ordinary = Number::from_f64(value).unwrap();
    if decimal_identity(&ordinary.to_string()) == decimal_identity(&text) {
        Value::Number(ordinary)
    } else {
        Value::Number(text.parse::<Number>().expect("finite decimal number"))
    }
}

fn decimal_identity(text: &str) -> (bool, String, i32) {
    let negative = text.starts_with('-');
    let text = text.trim_start_matches('-').to_ascii_lowercase();
    let (mantissa, exponent) = text.split_once('e').unwrap_or((&text, "0"));
    let places = mantissa.split_once('.').map_or(0, |(_, tail)| tail.len()) as i32;
    let mut coefficient = mantissa.replace('.', "").trim_start_matches('0').to_owned();
    let mut exponent = exponent.parse::<i32>().unwrap() - places;
    while coefficient.ends_with('0') {
        coefficient.pop();
        exponent += 1;
    }
    if coefficient.is_empty() {
        return (false, "0".into(), 0);
    }
    (negative, coefficient, exponent)
}

/// Project calculated Python objects, antiscia contacts and cached original
/// angles at the Java boundary.
/// Other result sections may contain user decimals or Java-native number types.
pub fn chart_result(result: &mut Value) {
    fn calculated_doubles(value: &mut Value) {
        match value {
            Value::Number(number) if number.is_f64() => {
                if let Some(value_f64) = number.as_f64() {
                    *value = double(value_f64);
                }
            }
            Value::Array(values) => values.iter_mut().for_each(calculated_doubles),
            Value::Object(values) => values.values_mut().for_each(calculated_doubles),
            _ => {}
        }
    }
    for path in ["/chart/objects", "/chart/antiscias", "/orgAngles"] {
        if let Some(value) = result.pointer_mut(path) {
            calculated_doubles(value);
        }
    }
    for key in ["natalChart", "dirChart", "diceChart", "secLuneReturn", "chart"] {
        if let Some(value) = result.get_mut(key).filter(|value| value.is_object()) {
            chart_result(value);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn output_matches_the_independently_recorded_jre_numbers() {
        let source: Value =
            serde_json::from_str(include_str!("../test-data/java-output-number-source.json"))
                .unwrap();
        assert_eq!(source["sourceKind"], "java-runtime-double-to-string");
        let cases = source["cases"].as_array().unwrap();
        assert_eq!(cases.len(), 7334);
        let mut differences = Vec::new();
        for case in cases {
            let bits = u64::from_str_radix(case["bits"].as_str().unwrap(), 16).unwrap();
            let expected = case["numberText"].as_str().unwrap();
            assert_eq!(expected.parse::<f64>().unwrap().to_bits(), bits);
            let actual = double(f64::from_bits(bits));
            assert!(actual.is_number());
            if decimal_identity(&actual.to_string()) != decimal_identity(expected) {
                differences.push(format!("bits {bits:x}: {actual} != {expected}"));
            }
        }
        assert!(
            differences.is_empty(),
            "{} JRE differences; first 12: {:?}",
            differences.len(),
            &differences[..differences.len().min(12)]
        );
    }

    #[test]
    fn projection_preserves_request_decimals_and_unrelated_number_types() {
        let precise: Value = serde_json::from_str("12345678901234567890.123456789").unwrap();
        let mut result = serde_json::json!({
            "params":{"decimal":precise.clone()},
            "orgAngles":[{"azimuth":2_f64.powi(-44),"house":3,"id":"MC"}],
            "chart":{"objects":[{"azimuth":2_f64.powi(-44),"house":3,"id":"MC"}],
                "antiscias":{"antiscia":[["Moon","Sun",2_f64.powi(-44)]]},
                "nongli":{"decimal":precise.clone()}}
        });
        chart_result(&mut result);
        assert_eq!(result["chart"]["antiscias"]["antiscia"][0][2].to_string(), "5.6843418860808015e-14");
        assert_eq!(result["params"]["decimal"], precise);
        assert_eq!(result["chart"]["nongli"]["decimal"], precise);
        assert_eq!(result["chart"]["objects"][0]["house"], 3);
        assert_eq!(result["orgAngles"][0]["azimuth"].to_string(), "5.6843418860808015e-14");
        assert_eq!(result["orgAngles"][0]["house"], 3);
        assert_eq!(
            decimal_identity(&result["chart"]["objects"][0]["azimuth"].to_string()),
            decimal_identity("5.6843418860808015e-14")
        );
    }
}
