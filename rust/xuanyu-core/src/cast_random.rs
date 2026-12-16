//! System randomness and StarQue v3.15.0's replayable `tr1-` records.

use serde_json::{Number, Value};
use sha2::{Digest, Sha256};
use std::fmt::Write;

pub use crate::python_random::PyRandom;

pub const GEOMANCY_ENTROPY_BYTES: usize = 192;
pub const WUZHAO_ENTROPY_BYTES: usize = 64;
pub const MANTIC_ENTROPY_BYTES: usize = 32;
pub const LINGQI_ENTROPY_BYTES: usize = 2;

pub enum CastRng {
    Tape(EntropyTape),
    Legacy(Box<PyRandom>),
}

impl CastRng {
    pub fn system_record(bytes: usize) -> Result<(String, Self), String> {
        let record = new_entropy_seed(bytes)?;
        let tape = EntropyTape::from_seed(&record).expect("generated entropy record");
        Ok((record, Self::Tape(tape)))
    }

    pub fn from_entropy(seed: &str) -> Option<(&str, Self)> {
        let seed = seed.trim();
        EntropyTape::from_seed(seed).map(|tape| (seed, Self::Tape(tape)))
    }

    pub fn legacy(seed: i64) -> Self {
        Self::Legacy(Box::new(PyRandom::new(seed)))
    }

    /// Replay a normalized Python integer without losing large JSON numbers.
    pub fn from_reference_integer(seed: &Number) -> Result<Self, String> {
        if let Some(seed) = seed.as_i64() {
            return Ok(Self::legacy(seed));
        }
        let text = seed.to_string();
        let digits = text.trim_start_matches('-');
        if digits.len() > MAX_DECIMAL_DIGITS || !digits.bytes().all(|digit| digit.is_ascii_digit()) {
            return Err("Invalid reference integer seed".into());
        }
        Ok(Self::Legacy(Box::new(PyRandom::from_decimal_digits(digits))))
    }

    pub fn below(&mut self, limit: u64) -> u64 {
        match self {
            Self::Tape(tape) => tape.below(limit),
            Self::Legacy(rng) => rng.randbelow(limit),
        }
    }

    pub fn fork(&mut self, bytes: usize) -> Self {
        match self {
            Self::Tape(tape) => Self::Tape(tape.fork(bytes)),
            Self::Legacy(rng) => {
                Self::Legacy(Box::new(PyRandom::from_unsigned(rng.getrandbits(64))))
            }
        }
    }

    pub fn sample_one(&mut self, start: i64, stop: i64) -> i64 {
        start + self.below((stop - start) as u64) as i64
    }

    pub fn randint(&mut self, min: i64, max: i64) -> i64 {
        if max < min {
            return min;
        }
        self.sample_one(min, max + 1)
    }
}

// The reference Python runtime limits integer conversion from strings to 4300 digits.
const MAX_DECIMAL_DIGITS: usize = 4300;

/// Normalize signed decimal seeds, retaining integer tokens and truncating floats.
pub fn reference_integer_seed(seed: &Value) -> Option<Number> {
    let text = match seed {
        Value::Bool(flag) => return Some(Number::from(u8::from(*flag))),
        Value::Number(number) => {
            let text = number.to_string();
            if !text.contains(['.', 'e', 'E']) {
                return (text.trim_start_matches('-').len() <= MAX_DECIMAL_DIGITS).then(|| number.clone());
            }
            format!("{:.0}", number.as_f64()?.trunc())
        }
        Value::String(text) => text.trim().to_owned(),
        _ => return None,
    };
    let digits = text.trim_start_matches(['-', '+']);
    let mut normalized = String::new();
    let mut need_digit = true;
    for byte in digits.bytes() {
        match byte {
            b'0'..=b'9' if normalized.len() < MAX_DECIMAL_DIGITS => {
                normalized.push(char::from(byte));
                need_digit = false;
            }
            b'_' if !need_digit => need_digit = true,
            _ => return None,
        }
    }
    if need_digit || text.len() - digits.len() > 1 {
        return None;
    }
    let normalized = normalized.trim_start_matches('0');
    if normalized.is_empty() {
        return Some(Number::from(0));
    }
    let sign = if text.starts_with('-') { "-" } else { "" };
    format!("{sign}{normalized}").parse().ok()
}

fn entropy_hex(seed: &str) -> Option<&str> {
    let (prefix, hex) = seed.split_at_checked(4)?;
    (prefix.eq_ignore_ascii_case("tr1-")
        && !hex.is_empty()
        && hex.len() % 2 == 0
        && hex.bytes().all(|byte| byte.is_ascii_hexdigit()))
    .then_some(hex)
}

pub fn is_entropy_seed(seed: &str) -> bool {
    entropy_hex(seed).is_some()
}

#[cfg(not(target_arch = "wasm32"))]
fn fill_entropy(bytes: &mut [u8]) -> Result<(), String> {
    getrandom::fill(bytes).map_err(|error| format!("本机系统随机源不可用：{error}"))
}

#[cfg(target_arch = "wasm32")]
fn fill_entropy(bytes: &mut [u8]) -> Result<(), String> {
    // Standalone Emscripten's getentropy aborts; use the host's WASI import.
    #[link(wasm_import_module = "wasi_snapshot_preview1")]
    extern "C" {
        fn random_get(buffer: *mut u8, length: usize) -> std::ffi::c_uint;
    }
    // SAFETY: the mutable slice remains valid for the duration of the call.
    if unsafe { random_get(bytes.as_mut_ptr(), bytes.len()) } != 0 {
        return Err("本机系统随机源不可用".into());
    }
    Ok(())
}

pub fn new_entropy_seed(byte_count: usize) -> Result<String, String> {
    if byte_count == 0 {
        return Err("随机记录至少需要一个字节".into());
    }
    let mut bytes = vec![0; byte_count];
    fill_entropy(&mut bytes)?;
    let mut seed = String::with_capacity(4 + 2 * byte_count);
    seed.push_str("tr1-");
    for byte in bytes {
        write!(seed, "{byte:02x}").expect("writing to String cannot fail");
    }
    Ok(seed)
}

pub fn seed_display_text(seed: &str) -> String {
    match entropy_hex(seed) {
        Some(hex) if hex.len() > 16 => format!("真随机 {}…", hex[..8].to_ascii_lowercase()),
        Some(hex) => format!("真随机 {}", hex.to_ascii_lowercase()),
        None => seed.to_owned(),
    }
}

/// Reads bytes MSB first. Oversized draws are rejected to preserve equal odds.
/// If a short saved record runs out, each block is SHA-256 of the complete
/// record, an optional lane name, and a big-endian block counter.
pub struct EntropyTape {
    record: Vec<u8>,
    initial_end: usize,
    byte_index: usize,
    bit_index: u8,
    extension: Option<[u8; 32]>,
    counter: u32,
    domain: String,
}

impl EntropyTape {
    pub fn from_seed(seed: &str) -> Option<Self> {
        let hex = entropy_hex(seed)?;
        let bytes = (0..hex.len())
            .step_by(2)
            .map(|i| u8::from_str_radix(&hex[i..i + 2], 16).expect("validated hex"))
            .collect();
        Some(Self::from_bytes(bytes))
    }

    fn from_bytes(record: Vec<u8>) -> Self {
        Self {
            initial_end: record.len(),
            record,
            byte_index: 0,
            bit_index: 0,
            extension: None,
            counter: 0,
            domain: String::new(),
        }
    }

    pub fn lane(mut self, offset: usize, length: usize, domain: &str) -> Self {
        self.byte_index = offset.min(self.record.len());
        self.initial_end = offset.saturating_add(length).min(self.record.len());
        self.domain = domain.to_owned();
        self
    }

    pub fn bit(&mut self) -> bool {
        let end = if self.extension.is_some() {
            32
        } else {
            self.initial_end
        };
        if self.byte_index == end {
            let mut hash = Sha256::new();
            hash.update(&self.record);
            if !self.domain.is_empty() {
                hash.update(b"|");
                hash.update(self.domain.as_bytes());
            }
            hash.update(self.counter.to_be_bytes());
            self.extension = Some(hash.finalize().into());
            self.counter += 1;
            self.byte_index = 0;
        }
        let bytes = self
            .extension
            .as_ref()
            .map_or(self.record.as_slice(), |block| block.as_slice());
        let bit = (bytes[self.byte_index] & (0x80 >> self.bit_index)) != 0;
        self.bit_index += 1;
        if self.bit_index == 8 {
            self.bit_index = 0;
            self.byte_index += 1;
        }
        bit
    }

    pub fn bits(&mut self, count: u32) -> u64 {
        assert!(count <= 64);
        (0..count).fold(0, |value, _| (value << 1) | u64::from(self.bit()))
    }

    pub fn below(&mut self, limit: u64) -> u64 {
        if limit <= 1 {
            return 0;
        }
        let bits = u64::BITS - (limit - 1).leading_zeros();
        loop {
            let value = self.bits(bits);
            if value < limit {
                return value;
            }
        }
    }

    pub fn fork(&mut self, bytes: usize) -> Self {
        Self::from_bytes((0..bytes).map(|_| self.bits(8) as u8).collect())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reference_entropy_vector_and_extension() {
        let mut tape = EntropyTape::from_seed("tr1-9f3a12cd77e0").unwrap();
        assert_eq!(
            [
                tape.bits(5),
                tape.below(10),
                tape.below(78),
                tape.bits(1),
                tape.below(6),
                tape.below(16)
            ],
            [19, 7, 33, 0, 2, 12]
        );

        let mut short = EntropyTape::from_seed("tr1-ff").unwrap();
        assert_eq!(short.bits(8), 255);
        let blocks: Vec<u8> = (0..40).map(|_| short.bits(8) as u8).collect();
        let first = Sha256::digest([255, 0, 0, 0, 0]);
        let second = Sha256::digest([255, 0, 0, 0, 1]);
        assert_eq!(&blocks[..32], first.as_slice());
        assert_eq!(&blocks[32..], &second[..8]);
    }
}
