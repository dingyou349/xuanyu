/* 探针 A：standalone wasm 里能否用 fmemopen 从内存字节提供"文件"。
 * 用途：评估不引入 Emscripten JS glue / MEMFS 时，让 swisseph 的 fopen 拿到 .se1 字节。
 * 编译（见 scripts/spike/spike-wasm-standalone-fs.ps1）：
 *   emcc probe_standalone_fs.c -O2 -o probe_fmemopen.wasm --no-entry \
 *        -sSTANDALONE_WASM=1 -sEXPORTED_FUNCTIONS=_probe_fmemopen,_probe_fopen_size
 */
#include <stdio.h>
#include <string.h>

/* 输入：一段内存字节（模拟 .se1 的内容）；返回读到的字节数。 */
int probe_fmemopen(const char *bytes, int len) {
  char out[64];
  FILE *f;
  size_t n;
  if (len > (int)sizeof out - 1) len = (int)sizeof out - 1;
  f = fmemopen((void *)bytes, (size_t)len, "rb");
  if (f == NULL) { printf("FMEMOPEN open=NULL\n"); return -1; }
  n = fread(out, 1, (size_t)len, f);
  fclose(f);
  out[n] = 0;
  printf("FMEMOPEN n=%d data=%s\n", (int)n, out);
  return (int)n;
}

/* 对照：直接 fopen 一个 wasm 内存文件系统里的路径，返回文件字节数（失败 -1）。 */
int probe_fopen_size(const char *path) {
  FILE *f = fopen(path, "rb");
  long size;
  if (f == NULL) { printf("FOPEN path=%s NULL\n", path); return -1; }
  fseek(f, 0, SEEK_END);
  size = ftell(f);
  fclose(f);
  printf("FOPEN path=%s size=%ld\n", path, size);
  return (int)size;
}
