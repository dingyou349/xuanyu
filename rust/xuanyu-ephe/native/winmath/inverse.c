/*******************************************************************************
MIT License
-----------

Copyright (c) 2002-2019 Advanced Micro Devices, Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this Software and associated documentaon files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
*******************************************************************************/

/* Adapted from AMD win-libm, revision 6121d02aef0c775947d5dc655d7fc4ccfe2144ab.
 * https://github.com/amd/win-libm/blob/6121d02aef0c775947d5dc655d7fc4ccfe2144ab/atan2.c
 */
/* Explicit fused operations follow the FMA-enabled Windows runtime. No host imports. */
#include <math.h>
#include <stdint.h>
#include <string.h>
#include "atan_table.h"

/* Bit truncation is explicit; neither wasm32 nor Windows x64 has an LP64 long. */
static double leading_bits(double x, uint64_t mask) {
    uint64_t word;
    memcpy(&word, &x, sizeof(word));
    word &= mask;
    memcpy(&x, &word, sizeof(x));
    return x;
}

static int biased_exponent(double x) {
    uint64_t bits;
    memcpy(&bits, &x, sizeof(bits));
    return (int)((bits >> 52) & 0x7ff);
}

static const double pi = 0x1.921fb54442d18p+1;
static const double half_pi = 0x1.921fb54442d18p+0;
static const double half_pi_tail = 6.1232339957367660e-17;
static const double quarter_pi = 0x1.921fb54442d18p-1;

/* AMD's table reduces the ratio v/u to a short polynomial near j/256. */
double xuanyu_win_atan2(double y, double x) {
    if (isnan(x) || isnan(y)) return x + y;
    if (y == 0.0) return signbit(x) ? copysign(pi, y) : y;
    if (x == 0.0) return copysign(half_pi, y);
    if (isinf(x) && isinf(y)) return copysign(signbit(x) ? 3.0 * quarter_pi : quarter_pi, y);

    int ex = biased_exponent(x), ey = biased_exponent(y);
    if (ex < 1021 && ey < 1021) {
        x = scalbn(x, 1024);
        y = scalbn(y, 1024);
        ex = biased_exponent(x);
        ey = biased_exponent(y);
    }
    int gap = ey - ex;
    if (gap > 56) return copysign(half_pi, y);
    if (gap < -28 && x > 0.0) {
        if (gap < -1074) return copysign(0.0, y);
        if (gap < -1022) return scalbn(scalbn(y, 100) / x, -100);
        return y / x;
    }
    if (gap < -56 && x < 0.0) return copysign(pi, y);

    double u = fabs(x), v = fabs(y);
    int swapped = u < v;
    if (swapped) { double t = u; u = v; v = t; }
    double ratio = v / u, head = 0.0, tail;
    if (ratio > 0.0625) {
        int index = (int)fma(256.0, ratio, 0.5);
        double center = (double)index / 256.0;
        head = atan_grid[index - 16][0];
        tail = atan_grid[index - 16][1];
        int scale = 1023 - biased_exponent(u);
        u = scalbn(u, scale);
        v = scalbn(v, scale);
        double high = leading_bits(u, UINT64_C(0xfffffffff8000000));
        double numerator = fma(-center, u-high, fma(-center, high, v));
        double r = numerator / fma(center, v, u);
        double s = r*r;
        double poly = fma(-s, 0.19999918038989143496, 0.33333333333224095522);
        tail = fma(-r, s*poly, tail+r);
    } else if (ratio < 1.0e-8) {
        tail = ratio;
    } else {
        double u1 = leading_bits(u, UINT64_C(0xffffffff00000000));
        double r1 = leading_bits(ratio, UINT64_C(0xffffffff00000000));
        double s = ratio * ratio;
        double residue = fma(-u, ratio-r1, fma(-(u-u1), r1, fma(-u1, r1, v))) / u;
        double poly = fma(-s, 0.090029810285449784439, 0.11110736283514525407);
        poly = fma(-s, poly, 0.14285713561807169030);
        poly = fma(-s, poly, 0.19999999999393223405);
        poly = fma(-s, poly, 0.33333333333333170500);
        tail = ratio + fma(-ratio*s, poly, residue);
    }
    if (swapped) { head = half_pi - head; tail = half_pi_tail - tail; }
    if (x < 0.0) {
        head = 3.1415926218032836 - head;
        tail = 3.1786509547056392e-8 - tail;
    }
    return copysign(head + tail, y);
}

double xuanyu_win_atan(double x) {
    double v = fabs(x), hi = 0.0, lo = 0.0, r;
    if (isnan(x)) return x + x;
    if (v > 0x1p56) return copysign(half_pi, x);
    if (v > 39.0/16.0) {
        r = -1.0/v; hi = half_pi; lo = 6.12323399573676480327e-17;
    } else if (v > 19.0/16.0) {
        r = (v-1.5)/fma(1.5, v, 1.0);
        hi = 9.82793723247329054082e-1; lo = 1.39033110312309953701e-17;
    } else if (v > 11.0/16.0) {
        r = (v-1.0)/(1.0+v);
        hi = quarter_pi; lo = 3.06161699786838240164e-17;
    } else if (v > 7.0/16.0) {
        r = (2.0*v-1.0)/(2.0+v);
        hi = 4.63647609000806093515e-1; lo = 2.26987774529616809294e-17;
    } else {
        r = v;
    }
    double s = r*r;
    double p = fma(s, 0.142316903342317766e-3, 0.304455919504853031e-1);
    p = fma(s,p,0.220638780716667420);
    p = fma(s,p,0.447677206805497472);
    p = fma(s,p,0.268297920532545909);
    double q = fma(s, 0.389525873944742195e-1, 0.424602594203847109);
    q = fma(s,q,0.141254259931958921e1);
    q = fma(s,q,0.182596787737507063e1);
    q = fma(s,q,0.804893761597637733);
    double correction = r*s*p/q;
    return copysign(hi - ((correction-lo)-r), x);
}

/* Minimax correction shared by asin and acos on their reduced interval. */
static double asin_correction(double s) {
    double p = fma(s,0.0000482901920344786991880522822991,0.00109242697235074662306043804220);
    p = fma(s,p,-0.0549989809235685841612020091328);
    p = fma(s,p,0.275558175256937652532686256258);
    p = fma(s,p,-0.445017216867635649900123110649);
    p = fma(s,p,0.227485835556935010735943483075);
    double q = fma(s,0.105869422087204370341222318533,-0.943639137032492685763471240072);
    q = fma(s,q,2.76568859157270989520376345954);
    q = fma(s,q,-3.28431505720958658909889444194);
    q = fma(s,q,1.36491501334161032038194214209);
    return s*p/q;
}

double xuanyu_win_asin(double x) {
    double v = fabs(x);
    if (isnan(x)) return x + x;
    if (v > 1.0) return NAN;
    if (v == 1.0) return copysign(half_pi, x);
    if (v < 0x1p-28) return x;
    if (v < 0.5) return copysign(fma(v, asin_correction(v*v), v), x);
    double r = 0.5*(1.0-v), s = sqrt(r);
    double high = leading_bits(s, UINT64_C(0xffffffff00000000));
    double low = fma(-high,high,r)/(s+high);
    double p = fma(2.0*s, asin_correction(r), -(half_pi_tail-2.0*low));
    return copysign(quarter_pi - (p - (quarter_pi-2.0*high)), x);
}

double xuanyu_win_acos(double x) {
    double v = fabs(x);
    if (isnan(x)) return x + x;
    if (v > 1.0) return NAN;
    if (v == 1.0) return x < 0.0 ? pi : 0.0;
    if (v < 0x1p-56) return half_pi;
    if (v < 0.5) return half_pi - (x - fma(-x, asin_correction(x*x), half_pi_tail));
    double r = 0.5*(1.0-v), s = sqrt(r), u = asin_correction(r);
    if (x < 0.0) return pi - 2.0*(s + fma(s, u, -half_pi_tail));
    double high = leading_bits(s, UINT64_C(0xffffffff00000000));
    double low = fma(-high,high,r)/(s+high);
    return 2.0*high + fma(2.0*s,u,2.0*low);
}
