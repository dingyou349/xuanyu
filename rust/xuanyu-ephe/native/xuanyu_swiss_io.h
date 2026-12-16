#ifndef XUANYU_SWISS_IO_H
#define XUANYU_SWISS_IO_H

/* Include the CRT declarations before substituting calls inside unchanged
 * upstream translation units. In particular, never rename dllimport fopen. */
#include <stdio.h>
#include <stdlib.h>

#define XUANYU_EPHE_ALIAS "__xuanyu_packaged_ephemeris__"
FILE *xuanyu_swe_fopen(const char *path, const char *mode);
char *xuanyu_swe_getenv(const char *name);
int xuanyu_swe_set_resource_path(const char *path);

/* In-memory ephemeris payloads (wasm32 / embedded data): when at least one
 * file is registered, fopen is served from memory via fmemopen and an
 * unregistered name fails with ENOENT. Native shells register nothing. */
int xuanyu_ephemeris_add(const char *name, const unsigned char *data, unsigned int length);
int xuanyu_ephemeris_count(void);
void xuanyu_ephemeris_reset(void);

#define fopen xuanyu_swe_fopen
#define getenv xuanyu_swe_getenv
#endif
