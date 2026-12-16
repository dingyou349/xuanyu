//! Isolate the exponential, logarithm and power used by the formula evaluator.
//! On standalone WASM the ordinary symbols can resolve to Rust's weak libm
//! implementations before Emscripten's libc is linked.

#[cfg(all(target_arch = "wasm32", target_os = "unknown"))]
mod platform {
    extern "C" {
        fn xuanyu_formula_exp(value: f64) -> f64;
        fn xuanyu_formula_log(value: f64) -> f64;
        fn xuanyu_formula_pow(base: f64, exponent: f64) -> f64;
    }

    pub(in super::super) fn exp(value: f64) -> f64 {
        // SAFETY: The namespaced functions accept all IEEE 754 values by value.
        unsafe { xuanyu_formula_exp(value) }
    }

    pub(in super::super) fn ln(value: f64) -> f64 {
        // SAFETY: The namespaced functions accept all IEEE 754 values by value.
        unsafe { xuanyu_formula_log(value) }
    }

    pub(in super::super) fn pow(base: f64, exponent: f64) -> f64 {
        // SAFETY: The namespaced functions accept all IEEE 754 values by value.
        unsafe { xuanyu_formula_pow(base, exponent) }
    }
}

#[cfg(not(all(target_arch = "wasm32", target_os = "unknown")))]
mod platform {
    pub(in super::super) fn exp(value: f64) -> f64 {
        value.exp()
    }

    pub(in super::super) fn ln(value: f64) -> f64 {
        value.ln()
    }

    pub(in super::super) fn pow(base: f64, exponent: f64) -> f64 {
        base.powf(exponent)
    }
}

pub(super) use platform::{exp, ln, pow};
