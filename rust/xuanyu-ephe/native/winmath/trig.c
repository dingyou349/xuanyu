/*
 * Portable binary64 trigonometry derived from the FMA3 paths in AMD's
 * amd-win-libm (sin.asm, cos.asm, tan.asm, Lsincos_array.asm,
 * remainder_piby2_forFMA3.asm and L2_by_pi_bits.asm).
 * https://github.com/amd/win-libm/tree/6121d02aef0c775947d5dc655d7fc4ccfe2144ab
 * Keep implicit contraction disabled: only the explicit calls to fma are
 * fused in the reference.
 *
 * Copyright (c) 2002-2019 Advanced Micro Devices, Inc.
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this Software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
 * THE SOFTWARE.
 */
#include <math.h>
#include <stdint.h>
#include <string.h>

static const double pi_over_4 = 0x1.921fb54442d18p-1;
static const double pi_over_4_tail = 0x1.1a62633145c06p-55;
static const double pi_over_2 = 0x1.921fb54442d18p+0;
static const uint64_t fraction_mask = UINT64_C(0x000fffffffffffff);

static uint64_t bits_of(double x) {
    uint64_t bits;
    memcpy(&bits, &x, sizeof(bits));
    return bits;
}

static double from_bits(uint64_t bits) {
    double x;
    memcpy(&x, &bits, sizeof(x));
    return x;
}

static double nonfinite_result(double x) {
    uint64_t bits = bits_of(x);
    if (bits & fraction_mask) return from_bits(bits | UINT64_C(0x0008000000000000));
    return from_bits(UINT64_C(0xfff8000000000000));
}

typedef struct {
    double head, tail;
    unsigned quadrant;
} ReducedAngle;

/* 2/pi in little-endian byte order, including padding for every finite
 * binary64 exponent that takes the large-argument path. */
static const uint8_t two_over_pi[] = {
    224,241,27,193,12,88,33,116,53,126,196,126,237,175,169,75,
    74,41,222,231,28,244,236,197,151,175,31,235,158,212,181,168,
    127,121,154,253,24,61,221,38,44,159,60,251,217,180,125,180,
    41,104,45,70,188,188,63,96,22,120,255,95,226,127,236,160,
    228,247,46,126,17,114,210,231,76,13,230,88,71,230,4,249,
    125,209,154,192,113,166,19,18,237,186,212,215,8,162,251,156,
    166,196,114,172,119,248,115,72,70,39,168,187,36,25,128,75,
    55,9,233,184,145,220,134,21,239,122,175,142,69,249,7,65,
    14,241,100,86,138,109,3,119,211,212,71,95,157,240,167,84,
    16,57,185,13,230,139,2,0,0,0,0,0,0,0
};

static uint32_t load_le32(const uint8_t *p) {
    return (uint32_t)p[0] | (uint32_t)p[1] << 8 | (uint32_t)p[2] << 16 | (uint32_t)p[3] << 24;
}

static unsigned highest_bit(uint64_t x) {
    unsigned bit = 0;
    while (x >>= 1) ++bit;
    return bit;
}

static double signed_mantissa(uint64_t mantissa, int exponent, uint64_t sign) {
    return from_bits(sign | (uint64_t)(exponent + 1023) << 52 | (mantissa & fraction_mask));
}

/* Payne-Hanek reduction. For this exponent, six 32-bit limbs of 2/pi
 * suffice to recover the quadrant and both parts of the fractional product. */
static ReducedAngle reduce_large(double x) {
    uint64_t bits = bits_of(x);
    int exponent = (int)(bits >> 52) - 1023;
    uint64_t significand = (bits & fraction_mask) | (UINT64_C(1) << 52);
    const uint8_t *start = two_over_pi + 134 - (exponent >> 3);
    uint32_t product[6] = {0};
    for (unsigned i = 0; i < 2; ++i) {
        uint64_t multiplier = (uint32_t)(significand >> (32 * i)), carry = 0;
        for (unsigned j = 0; i + j < 6; ++j) {
            uint64_t sum = multiplier * load_le32(start + 4 * j) + product[i + j] + carry;
            product[i + j] = (uint32_t)sum;
            carry = sum >> 32;
        }
    }
    uint64_t hi = (uint64_t)product[5] << 32 | product[4];
    uint64_t mid = (uint64_t)product[3] << 32 | product[2];
    uint64_t lo = (uint64_t)product[1] << 32 | product[0];
    unsigned fractional_bits = 54 - (exponent & 7);
    unsigned round_up = (unsigned)(hi >> (fractional_bits - 1)) & 1;
    unsigned quadrant = ((unsigned)(hi >> fractional_bits) + round_up) & 3;
    uint64_t sign = (uint64_t)round_up << 63;
    if (round_up) {
        hi = ~hi;
        mid = ~mid;
        lo = ~lo;
    }
    hi &= (UINT64_C(1) << fractional_bits) - 1;
    int scale = -(int)fractional_bits;
    while (!hi && (mid || lo)) {
        hi = mid;
        mid = lo;
        lo = 0;
        scale -= 64;
    }
    unsigned top = highest_bit(hi);
    scale += (int)top;
    if (top < 52) {
        unsigned shift = 52 - top;
        hi = hi << shift | mid >> (64 - shift);
        mid = mid << shift | lo >> (64 - shift);
    } else if (top > 52) {
        unsigned shift = top - 52;
        mid = mid >> shift | hi << (64 - shift);
        hi >>= shift;
    }
    double fraction = signed_mantissa(hi, scale, sign);
    double residual = 0;
    if (mid) {
        unsigned leading = 63 - highest_bit(mid);
        residual = signed_mantissa((mid << leading) >> 11, scale - 53 - (int)leading, sign);
    }
    const double part1 = 0x1.921fb5p+0, part2 = 0x1.110b46p-26, part3 = 0x1.1a62633145c06p-54;
    double high = from_bits(bits_of(fraction) & UINT64_C(0xfffffffff8000000));
    double low = fraction - high;
    double product_head = fraction * pi_over_2;
    double correction = fma(low, part1, high * part1 - product_head);
    correction = fma(high, part2, correction);
    correction = fma(low, part2, correction);
    correction += fma(fraction, part3, residual * pi_over_2);
    double head = product_head + correction;
    return (ReducedAngle){head, (product_head - head) + correction, quadrant};
}

/* Boldo-Daumas-Li reduction for the usual finite range. The spacing at
 * sigma is exactly one, so the first fma rounds the quotient to an integer. */
static ReducedAngle reduce_angle(double x) {
    if (x >= 20000000.0) return reduce_large(x);
    const double sigma = 0x1.8p52, inv = 0x1.45f306dc9c883p-1;
    const double part2 = 0x1.1a62633145c00p-54, part3 = 0x1.b839a252049c0p-104;
    double n = fma(x, inv, sigma) - sigma;
    double u = fma(-n, pi_over_2, x);
    double p1 = n * part2, p2 = fma(n, part2, -p1);
    double t1 = u - p1, t2 = (u - t1) - p1;
    double head = fma(-n, part2, u);
    return (ReducedAngle){head, fma(-n, part3, ((t1 - head) + t2) - p2), (unsigned)n & 3};
}

static const double sin_c1 = -0x1.5555555555555p-3;

static double sin_polynomial(double z) {
    double p = fma(0x1.5e0b2f9a43bb8p-33, z, -0x1.ae600b42fdfa7p-26);
    p = fma(p, z, 0x1.71de3796cde01p-19);
    p = fma(p, z, -0x1.a01a019e83e5cp-13);
    return fma(p, z, 0x1.1111111110bb3p-7);
}

static double cos_polynomial(double z) {
    double p = fma(-0x1.907db47258aa7p-37, z, 0x1.1eeb690382eecp-29);
    p = fma(p, z, -0x1.27e4fa17f667bp-22);
    p = fma(p, z, 0x1.a01a019f4ec91p-16);
    p = fma(p, z, -0x1.6c16c16c16967p-10);
    return fma(p, z, 0x1.5555555555555p-5);
}

static double reduced_sin(ReducedAngle a) {
    double z = a.head * a.head, cube = a.head * z;
    double correction = z * (0.5 * a.tail - cube * sin_polynomial(z)) - a.tail;
    return a.head - fma(-cube, sin_c1, correction);
}

static double reduced_cos(ReducedAngle a) {
    double z = a.head * a.head, half = z * 0.5, leading = 1.0 - half;
    double correction = fma(-a.head, a.tail, (1.0 - leading) - half);
    return leading + fma(cos_polynomial(z), z * z, correction);
}

double xuanyu_win_sin(double x) {
    double ax = fabs(x);
    if (ax < pi_over_4) {
        if (ax < 0x1p-27) return x;
        double z = x * x, cube = x * z;
        if (ax < 0x1p-13) return fma(cube, sin_c1, x);
        return fma(cube, fma(sin_polynomial(z), z, sin_c1), x);
    }
    if (!isfinite(x)) return nonfinite_result(x);
    ReducedAngle a = reduce_angle(ax);
    double result = a.quadrant & 1 ? reduced_cos(a) : reduced_sin(a);
    return ((a.quadrant >> 1) ^ (unsigned)(bits_of(x) >> 63)) ? -result : result;
}

double xuanyu_win_cos(double x) {
    double ax = fabs(x);
    if (ax <= pi_over_4) {
        if (ax < 0x1p-27) return 1.0;
        if (ax < 0x1p-13) return fma(-x, x * 0.5, 1.0);
        double z = x * x;
        return fma(fma(cos_polynomial(z), z, -0.5), z, 1.0);
    }
    if (!isfinite(x)) return nonfinite_result(x);
    ReducedAngle a = reduce_angle(ax);
    double result = a.quadrant & 1 ? reduced_sin(a) : reduced_cos(a);
    return ((a.quadrant + 1) & 2) ? -result : result;
}

static double tan_ratio(double z) {
    double p = fma(0x1.d5daf289c385ap-13, z, -0x1.77c24c7569abbp-6);
    p = fma(p, z, 0x1.7d50f6638564ap-2);
    double q = fma(-0x1.e7517ef6d98f8p-13, z, 0x1.ab0f4f80a0acfp-6);
    q = fma(q, z, -0x1.08046499eb90fp-1);
    q = fma(q, z, 0x1.1dfcb8caa40b8p+0);
    return (p / q) * z;
}

double xuanyu_win_tan(double x) {
    double ax = fabs(x);
    if (!isfinite(x)) return nonfinite_result(x);
    int reduced = ax >= pi_over_4;
    ReducedAngle a = reduced ? reduce_angle(ax) : (ReducedAngle){x, 0.0, 0};
    double head = a.head, tail = a.tail;
    int transform = 0;
    if (fabs(head) > 0.68) {
        transform = head < 0 ? -1 : 1;
        head = (pi_over_4 - transform * head) + (pi_over_4_tail - transform * tail);
        tail = 0;
    }
    double z = head * head;
    if (reduced) z = fma(head * tail, 2.0, z);
    double ratio = tan_ratio(z);
    double correction = fma(head, ratio, tail);
    double result = reduced ? head + correction : fma(head, ratio, head);
    if (transform) {
        result = transform * ((a.quadrant & 1) ? fma(result / (result - 1.0), 2.0, -1.0) :
                                                fma(result / (result + 1.0), -2.0, 1.0));
    } else if (a.quadrant & 1) {
        double high = from_bits(bits_of(result) & UINT64_C(0xffffffff00000000));
        double low = correction - (high - head);
        double reciprocal = -1.0 / result;
        double top = from_bits(bits_of(reciprocal) & UINT64_C(0xffffffff00000000));
        result = fma(fma(low, top, fma(top, high, 1.0)), reciprocal, top);
    }
    return reduced && signbit(x) ? -result : result;
}
