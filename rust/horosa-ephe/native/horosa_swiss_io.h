#ifndef HOROSA_SWISS_IO_H
#define HOROSA_SWISS_IO_H

/* Include the CRT declarations before substituting calls inside unchanged
 * upstream translation units. In particular, never rename dllimport fopen. */
#include <stdio.h>
#include <stdlib.h>

#define HOROSA_EPHE_ALIAS "__horosa_packaged_ephemeris__"
FILE *horosa_swe_fopen(const char *path, const char *mode);
char *horosa_swe_getenv(const char *name);
int horosa_swe_set_resource_path(const char *path);

/* In-memory ephemeris payloads (wasm32 / embedded data): when at least one
 * file is registered, fopen is served from memory via fmemopen and an
 * unregistered name fails with ENOENT. Native shells register nothing. */
int horosa_ephemeris_add(const char *name, const unsigned char *data, unsigned int length);
int horosa_ephemeris_count(void);
void horosa_ephemeris_reset(void);

#define fopen horosa_swe_fopen
#define getenv horosa_swe_getenv
#endif
