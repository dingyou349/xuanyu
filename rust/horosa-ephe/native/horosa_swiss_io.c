/* Installation-path compatibility only. The pinned numerical C sources stay
 * byte-identical. All calls and resource configuration use the Rust session
 * mutex; no process environment variables are changed here. */
#include "horosa_swiss_io.h"
#undef fopen
#undef getenv
#include <errno.h>
#include <string.h>
#ifdef _WIN32
#include <windows.h>
#include <wchar.h>
#endif

static char *resource_path;

/* ------------------------------------------------------------------
 * In-memory ephemeris payloads (wasm32).
 *
 * A standalone wasm build has no file system, so `--preload-file` cannot
 * deliver the packaged `.se1` segment or `fixstars.cat` catalog. The host
 * instead copies the bytes into linear memory once through
 * `horosa_ephemeris_add`; `horosa_swe_fopen` then serves them with
 * `fmemopen` (verified available in standalone wasm). Native builds never
 * register anything here and keep using the real file opened below.
 * ------------------------------------------------------------------ */
typedef struct {
    char *name;
    unsigned char *data;
    unsigned int length;
} horosa_memory_file;

static horosa_memory_file *memory_files;
static size_t memory_file_count = 0;
static size_t memory_file_capacity = 0;

#if defined(__EMSCRIPTEN__)
__attribute__((import_module("env"), import_name("horosa_load_ephemeris")))
extern int horosa_load_ephemeris(const char *name);
#endif

static const char *horosa_basename(const char *path) {
    const char *slash = strrchr(path, '/');
    const char *backslash = strrchr(path, '\\');
    const char *base = path;
    if (slash != NULL) base = slash + 1;
    if (backslash != NULL && backslash + 1 > base) base = backslash + 1;
    return base;
}

/* Register one ephemeris payload under its base name. Idempotent for the
 * same bytes; refuses a different payload for an already registered name, so
 * two different Swift data sets can never be mixed in one session. */
int horosa_ephemeris_add(const char *name, const unsigned char *data, unsigned int length) {
    const char *base;
    size_t index;
    char *name_copy;
    unsigned char *data_copy;
    if (name == NULL || data == NULL || length == 0) return -1;
    base = horosa_basename(name);
    if (*base == '\0') return -1;
    for (index = 0; index < memory_file_count; ++index) {
        if (strcmp(memory_files[index].name, base) != 0) continue;
        if (memory_files[index].length == length
            && memcmp(memory_files[index].data, data, (size_t)length) == 0) {
            return 0;
        }
        return -1;
    }
    if (memory_file_count == memory_file_capacity) {
        size_t capacity = memory_file_capacity == 0 ? 8 : memory_file_capacity * 2;
        horosa_memory_file *files = realloc(memory_files, capacity * sizeof(*memory_files));
        if (files == NULL) return -1;
        memory_files = files;
        memory_file_capacity = capacity;
    }
    name_copy = (char *)malloc(strlen(base) + 1);
    data_copy = (unsigned char *)malloc((size_t)length);
    if (name_copy == NULL || data_copy == NULL) {
        free(name_copy);
        free(data_copy);
        return -1;
    }
    memcpy(name_copy, base, strlen(base) + 1);
    memcpy(data_copy, data, (size_t)length);
    memory_files[memory_file_count].name = name_copy;
    memory_files[memory_file_count].data = data_copy;
    memory_files[memory_file_count].length = length;
    ++memory_file_count;
    return 0;
}

int horosa_ephemeris_count(void) { return (int)memory_file_count; }

void horosa_ephemeris_reset(void) {
    size_t index;
    for (index = 0; index < memory_file_count; ++index) {
        free(memory_files[index].name);
        free(memory_files[index].data);
        memory_files[index].name = NULL;
        memory_files[index].data = NULL;
        memory_files[index].length = 0;
    }
    memory_file_count = 0;
    free(memory_files);
    memory_files = NULL;
    memory_file_capacity = 0;
}

/* Match by base name so both the alias path built below and any absolute
 * path Swiss constructs resolve to the registered payload. */
static FILE *horosa_memory_fopen(const char *path, const char *mode) {
#if defined(__EMSCRIPTEN__)
    const char *base = horosa_basename(path);
    size_t index;
    for (index = 0; index < memory_file_count; ++index) {
        if (strcmp(memory_files[index].name, base) == 0) break;
    }
    if (index == memory_file_count) {
        /* A browser may supply a previously downloaded segment on demand. */
        if (!horosa_load_ephemeris(base) || index == memory_file_count) return NULL;
        if (strcmp(memory_files[index].name, base) != 0) return NULL;
    }
    return fmemopen((void *)memory_files[index].data,
                    (size_t)memory_files[index].length, mode);
#else
    /* Wasm-only transport: native shells read the packaged directory. */
    (void)path;
    (void)mode;
    return NULL;
#endif
}

int horosa_swe_set_resource_path(const char *path) {
    size_t length;
    char *copy;
    if (path == NULL || *path == '\0') return -1;
    if (resource_path != NULL && strcmp(resource_path, path) == 0) return 0;
    length = strlen(path);
    copy = (char *)malloc(length + 1);
    if (copy == NULL) return -1;
    memcpy(copy, path, length + 1);
    free(resource_path);
    resource_path = copy;
    return 0;
}

char *horosa_swe_getenv(const char *name) {
    /* Swiss otherwise prefers this variable over swe_set_ephe_path. The app
     * always computes from its explicitly configured, versioned resources. */
    if (strcmp(name, "SE_EPHE_PATH") == 0) return NULL;
    return getenv(name);
}

static FILE *native_fopen(const char *path, const char *mode) {
#ifdef _WIN32
    int length = MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, path, -1, NULL, 0);
    wchar_t *wide;
    wchar_t *extended;
    wchar_t wide_mode[16];
    FILE *file;
    int i;
    size_t prefix = 0;
    if (length == 0) { errno = EINVAL; return NULL; }
    wide = (wchar_t *)malloc((size_t)length * sizeof(wchar_t));
    extended = (wchar_t *)malloc(((size_t)length + 8) * sizeof(wchar_t));
    if (wide == NULL || extended == NULL) {
        free(wide); free(extended); errno = ENOMEM; return NULL;
    }
    if (!MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, path, -1, wide, length)
        || !MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, mode, -1, wide_mode, 16)) {
        free(wide); free(extended); errno = EINVAL; return NULL;
    }
    for (i = 0; i < length; ++i) if (wide[i] == L'/') wide[i] = L'\\';
    if (length > 3 && wide[1] == L':' && wide[2] == L'\\') {
        memcpy(extended, L"\\\\?\\", 4 * sizeof(wchar_t));
        prefix = 4;
    } else if (length > 3 && wide[0] == L'\\' && wide[1] == L'\\' && wide[2] != L'?') {
        memcpy(extended, L"\\\\?\\UNC\\", 8 * sizeof(wchar_t));
        memcpy(extended + 8, wide + 2, ((size_t)length - 2) * sizeof(wchar_t));
        file = _wfopen(extended, wide_mode);
        free(wide); free(extended); return file;
    }
    memcpy(extended + prefix, wide, (size_t)length * sizeof(wchar_t));
    file = _wfopen(extended, wide_mode);
    free(wide); free(extended);
    return file;
#else
    return fopen(path, mode);
#endif
}

FILE *horosa_swe_fopen(const char *path, const char *mode) {
    const size_t alias_length = sizeof(HOROSA_EPHE_ALIAS) - 1;
    /* Once payloads are registered (wasm32) they are the only data source:
     * an unregistered name must fail as ENOENT instead of falling through to
     * a file system that does not exist. */
    if (memory_file_count > 0) {
        FILE *memory_file = horosa_memory_fopen(path, mode);
        if (memory_file != NULL) return memory_file;
        errno = ENOENT;
        return NULL;
    }
    const char *suffix;
    char *full_path;
    size_t root_length, suffix_length;
    FILE *file;
    if (strncmp(path, HOROSA_EPHE_ALIAS, alias_length) != 0
        || (path[alias_length] != '/' && path[alias_length] != '\\')) {
        return native_fopen(path, mode);
    }
    if (resource_path == NULL) { errno = ENOENT; return NULL; }
    suffix = path + alias_length + 1;
    root_length = strlen(resource_path);
    suffix_length = strlen(suffix);
    full_path = (char *)malloc(root_length + suffix_length + 2);
    if (full_path == NULL) { errno = ENOMEM; return NULL; }
    memcpy(full_path, resource_path, root_length);
    full_path[root_length] = '/';
    memcpy(full_path + root_length + 1, suffix, suffix_length + 1);
    file = native_fopen(full_path, mode);
    free(full_path);
    return file;
}
