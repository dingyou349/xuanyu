/* Probe D: dump every solar-term crossing instant from SWIEPH and MOSEPH.
 * ASCII only (MSVC code page 936 rejects Chinese literals without /utf-8).
 * Usage: probe_solcross_dump <ephe_dir> <year_from> <year_to>
 * Line format: YEAR INDEX JDSWIEPH JDMOSEPH   (JD in UT, %.9f)
 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "swephexp.h"

int main(int argc, char **argv) {
  int y0 = 1990, y1 = 2030, y, i;
  char ephe[512];
  if (argc < 2) { printf("usage: probe_solcross_dump <ephe> [y0] [y1]\n"); return 2; }
  strncpy(ephe, argv[1], sizeof ephe - 1);
  swe_set_ephe_path(ephe);
  if (argc >= 3) y0 = atoi(argv[2]);
  if (argc >= 4) y1 = atoi(argv[3]);
  for (y = y0; y <= y1; ++y) {
    for (i = 0; i < 24; ++i) {
      char serr[256];
      /* x2cross is in DEGREES (sweph.c:8333 swe_degnorm(x2cross - x[0])) */
      double t = (double)((315 + i * 15) % 360);
      double jd0 = swe_julday(y, 1, 1, 0.0, SE_GREG_CAL) - 10.0;
      double a = swe_solcross_ut(t, jd0, SEFLG_SWIEPH, serr);
      double b = swe_solcross_ut(t, jd0, SEFLG_MOSEPH, serr);
      if (a <= 0 || b <= 0) continue;
      printf("%d %d %.9f %.9f\n", y, i, a, b);
    }
  }
  return 0;
}
