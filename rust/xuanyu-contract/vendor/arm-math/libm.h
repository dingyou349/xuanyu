/* Compatibility helpers for the vendored Arm routines on wasm32. */
#ifndef XUANYU_FORMULA_ARM_MATH_H
#define XUANYU_FORMULA_ARM_MATH_H

#include <math.h>
#include <stdint.h>

#define WANT_ROUNDING 1
#define TOINT_INTRINSICS 0
#define issignaling_inline(x) 0
#define predict_false(x) __builtin_expect(!!(x), 0)

static inline uint64_t asuint64(double value)
{
    uint64_t bits;
    __builtin_memcpy(&bits, &value, sizeof(bits));
    return bits;
}

static inline double asdouble(uint64_t bits)
{
    double value;
    __builtin_memcpy(&value, &bits, sizeof(value));
    return value;
}

static inline double eval_as_double(double value)
{
    return value;
}

static inline double fp_barrier(double value)
{
    volatile double retained = value;
    return retained;
}

static inline void fp_force_eval(double value)
{
    volatile double retained = value;
    (void)retained;
}

/* The WebAssembly host observes only the returned value, without errno or fenv. */
static inline double __math_divzero(uint32_t sign)
{
    return sign ? -INFINITY : INFINITY;
}

static inline double __math_uflow(uint32_t sign)
{
    return sign ? -0.0 : 0.0;
}

static inline double __math_oflow(uint32_t sign)
{
    return sign ? -INFINITY : INFINITY;
}

static inline double __math_invalid(double value)
{
    (void)value;
    return NAN;
}

#endif
