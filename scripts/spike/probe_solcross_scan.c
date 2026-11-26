/* Probe C: MOESPH vs SWIEPH solar-term crossing times.
 * ASCII only on purpose: MSVC defaults to code page 936 on Windows and Chinese
 * literals in .c sources raise C2001 unless /utf-8 is passed.
 * Usage: probe_solcross_scan <ephe_dir> <year_from> <year_to>
 * Criterion: legacy truncates a crossing instant to the minute before comparing
 * term boundaries (docs/parity/2026-10-23-term-granularity-port-spec.md), so we
 * count terms whose minute bucket differs between MOSEPH and SWIEPH.
 */
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include "swephexp.h"

static const char *TERM_NAME[24] = {
  "315_LICHUN", "330_YUSHUI", "345_JINGZHE", "0_CHUNFEN", "15_QINGMING", "30_GUYU",
  "45_LIXIA", "60_XIAOMAN", "75_MANGZHONG", "90_XIAZHI", "105_XIAOSHU", "120_DASHU",
  "135_LIQIU", "150_CHUSHU", "165_BAILU", "180_QIUFEN", "195_HANLU", "210_SHUANGJIANG",
  "225_LIDONG", "240_XIAOXUE", "255_DAXUE", "270_DONGZHI", "285_XIAOHAN", "300_DAHAN"
};

static double cross(int idx, double jd0, int flag) {
  char serr[256];
  /* x2cross is in DEGREES (sweph.c:8333 swe_degnorm(x2cross - x[0])) */
  double t = (double)((315 + idx * 15) % 360);
  return swe_solcross_ut(t, jd0, flag, serr);
}

int main(int argc, char **argv) {
  int y0 = 1990, y1 = 2030, y, i, flips = 0, total = 0, max_i = -1;
  double max_delta = 0.0, delta_at_max = 0.0;
  char ephe[512];
  char ver[64];
  if (argc < 2) { printf("usage: probe_solcross_scan <ephe> [y0] [y1]\n"); return 2; }
  strncpy(ephe, argv[1], sizeof ephe - 1);
  swe_set_ephe_path(ephe);
  if (argc >= 3) y0 = atoi(argv[2]);
  if (argc >= 4) y1 = atoi(argv[3]);
  swe_version(ver);
  printf("VERSION %s\n", ver);
  for (y = y0; y <= y1; ++y) {
    for (i = 0; i < 24; ++i) {
      double jd0 = swe_julday(y, 1, 1, 0.0, SE_GREG_CAL) - 10.0;
      double a = cross(i, jd0, SEFLG_SWIEPH);
      double b = cross(i, jd0, SEFLG_MOSEPH);
      double d;
      int ya, ma, da, yb, mb, db;
      double ha, hb;
      if (a <= 0 || b <= 0) continue;
      total++;
      d = (b - a) * 86400.0;
      if (fabs(d) > max_delta) { max_delta = fabs(d); max_i = total - 1; delta_at_max = d; }
      swe_revjul(a, SE_GREG_CAL, &ya, &ma, &da, &ha);
      swe_revjul(b, SE_GREG_CAL, &yb, &mb, &db, &hb);
      if (ya != yb || ma != mb || da != db || (int)ha != (int)hb || (int)(ha * 60) != (int)(hb * 60)) {
        flips++;
        if (flips <= 12) {
          printf("FLIP y=%d term=%s swieph=%04d-%02d-%02dT%02d:%06.3f mosh=%04d-%02d-%02dT%02d:%06.3f delta=%+.4fs\n",
                 y, TERM_NAME[i], ya, ma, da, (int)ha, (ha - (int)ha) * 60.0,
                 yb, mb, db, (int)hb, (hb - (int)hb) * 60.0, d);
        }
      }
    }
  }
  printf("SCAN years=%d..%d terms=%d minute_bucket_flips=%d (%.3f%%)\n", y0, y1, total, flips,
         total ? 100.0 * flips / total : 0.0);
  printf("MAX_DELTA_SECONDS=%.6f at_term_index=%d signed=%+.6f\n", max_delta, max_i, delta_at_max);
  return 0;
}
