/* horosa-core-abi：跨平台计算核心 C ABI（语义版本 2）
 *
 * 设计：docs/architecture/2026-10-23-cross-platform-core-delivery.md §4
 * 实现：rust/horosa-core-abi/src/lib.rs；native 走 horosa-service::calculate_at，
 *       wasm 走同一份 rust/horosa-core-abi/src/envelope.rs（与 axum 8090 同一语义）
 *
 * 契约：
 * - 入参/出参都是 UTF-8 JSON 文本，形状与 POST /api/v1/charts/calculate 完全一致；
 * - 成功体 = HTTP 200 的 body；业务失败体 = HTTP 4xx/5xx 的 body（{"code":...,"message":...}），
 *   调用方以 body 里是否有 code 判定失败；panic 被 catch_unwind 收敛成 {"code":"ENGINE_ERROR"}；
 * - horosa_calculate_json 返回的指针必须用 horosa_free_string 释放，且只释放一次；
 * - 数字保留原始字面量（尾零、大整数、1E+400 等），调用方不要 parse 后再 stringify。
 *
 * v1 → v2（只增不改，v1 三个函数签名与语义均未变）：
 * - 新增 horosa_alloc / horosa_free_buffer：宿主把请求字节写进 wasm 线性内存的唯一途径；
 * - 新增 horosa_set_now_rfc3339：wasm 目标没有系统时钟，calculatedAt 与「今天」由宿主注入。
 */
#ifndef HOROSA_CORE_ABI_H
#define HOROSA_CORE_ABI_H

#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/* ABI 语义版本号：胶水启动时比对一次，当前期望值 2。 */
uint32_t horosa_abi_version(void);

/* 分配 len + 1 字节并返回指针（多出的 1 字节供调用方写 NUL）。返回 NULL 表示分配失败。
 * 释放必须调用 horosa_free_buffer(ptr, len)，len 与申请时一致。 */
char *horosa_alloc(uint32_t len);

/* 释放 horosa_alloc 返回的缓冲；len 必须与申请时一致。传 NULL 是安全的空操作。 */
void horosa_free_buffer(char *ptr, uint32_t len);

/* 注入「现在」（RFC 3339 文本，例如 2026-10-23T00:00:00.000000000+00:00）。
 * 成功返回 1；失败（NULL / 非 UTF-8 / 不是合法 RFC 3339）返回 0 且不改变现状。
 * wasm 目标不调用时固定 1970-01-01T00:00:00.000000000+00:00；native 目标不调用时用系统时钟。 */
uint32_t horosa_set_now_rfc3339(const char *now);

/* UTF-8 JSON 进 / UTF-8 JSON 出。返回堆分配字符串（调用方 free，勿 free 入参）。
 * 传 NULL 或非 UTF-8 入参不会崩溃，返回 {"code":"INVALID_INPUT",...}。 */
const char *horosa_calculate_json(const char *request);

/* 释放 horosa_calculate_json 返回的指针。传 NULL 是安全的空操作。 */
void horosa_free_string(const char *ptr);

#ifdef __cplusplus
}
#endif

#endif /* HOROSA_CORE_ABI_H */
