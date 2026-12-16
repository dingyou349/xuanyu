/* Link-time wrappers for standalone wasm32. Native Windows already provides these functions. */
double xuanyu_win_sin(double x);
double xuanyu_win_cos(double x);
double xuanyu_win_tan(double x);
double xuanyu_win_atan(double x);
double xuanyu_win_atan2(double y, double x);
double xuanyu_win_asin(double x);
double xuanyu_win_acos(double x);
double xuanyu_win_exp(double x);
double xuanyu_win_log(double x);

double __wrap_sin(double x) { return xuanyu_win_sin(x); }
double __wrap_cos(double x) { return xuanyu_win_cos(x); }
double __wrap_tan(double x) { return xuanyu_win_tan(x); }
double __wrap_atan(double x) { return xuanyu_win_atan(x); }
double __wrap_atan2(double y, double x) { return xuanyu_win_atan2(y, x); }
double __wrap_asin(double x) { return xuanyu_win_asin(x); }
double __wrap_acos(double x) { return xuanyu_win_acos(x); }
double __wrap_exp(double x) { return xuanyu_win_exp(x); }
double __wrap_log(double x) { return xuanyu_win_log(x); }
