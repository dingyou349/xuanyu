//! 跨平台计算核心的 C ABI 门面（task-72 P0/P1）。
//!
//! 设计依据：docs/architecture/2026-10-23-cross-platform-core-delivery.md §4（ABI）
//! 与 §5（精度政策）。唯一算法实现仍在 rust/ 各算法 crate；本 crate 只做三件事：
//!
//! 1. 把 C 字符串（UTF-8 JSON）解析成 serde_json::Value；
//! 2. 调用 envelope::calculate_envelope —— 与 axum POST /api/v1/charts/calculate
//!    （xuanyu_service::calculate_at，rust/xuanyu-service/src/lib.rs:1520）**逐行等价**的外壳，
//!    native 与 wasm32 两个目标共用同一份 Rust 代码，不为任何目标复制语义；
//! 3. 把响应重新序列化成 UTF-8 JSON 文本，交给调用方用 xuanyu_free_string 释放。
//!
//! 为什么不是直接调 xuanyu_service::calculate：xuanyu-service 依赖 axum/tokio/sqlx/
//! tower-http，编不了 wasm32。等价性由 tests/abi_goldens.rs 用 377 例金标证明
//! （ABI(native) 与 xuanyu_service::calculate_at 除 calculatedAt 的值外逐字节相等）。
//!
//! 精度红线（见设计稿 §5）：
//!
//! - workspace 的 serde_json 开了 arbitrary_precision，数字在 Value 里保留**原始字面量**，
//!   序列化时原样写回（尾零、大整数、1E+400 这类记法都不变）——本 crate 不做任何
//!   parse→stringify 归一化；
//! - 错误体与 Java/Node 统一为 {code, message}（HTTP 状态码不进 body，
//!   胶水按 code 是否存在判定失败）；
//! - 所有外部调用都过 catch_unwind，panic 转 {code:ENGINE_ERROR, message:...}。
//!   注意 workspace 的 [profile.release] panic = "abort" 会让 unwind 失效，交付 cdylib/
//!   staticlib 时用根 Cargo.toml 的 [profile.abi]（inherits = "release"，panic = "unwind"）。
//!
//! 线程安全：本 crate 不持有任何全局可变状态（唯一的可变量是 clock 的时钟注入槽，
//! 由 Mutex 保护）；瑞士星历的进程级串行锁封在 xuanyu-ephe 内。

mod clock;
mod envelope;
#[cfg(target_arch = "wasm32")]
mod browser;
#[cfg(all(target_arch = "wasm32", target_os = "unknown"))]
mod wasm_alloc;

use serde_json::json;
use serde_json::Value;
use std::ffi::{c_char, CStr, CString};
use std::panic::{catch_unwind, AssertUnwindSafe};

use crate::envelope::INVALID_INPUT_MESSAGE;

/// ABI 语义版本号。胶水启动时先比对一次，避免 .so/.wasm 与调用方错配。
///
/// 只增不改：新增导出函数时 +1；已有导出的签名与语义**永不变更**。
///
/// - v1：xuanyu_abi_version / xuanyu_calculate_json / xuanyu_free_string；
/// - v2（task-72 P1）：新增 xuanyu_alloc / xuanyu_free_buffer（wasm 侧把请求写进线性内存）
///   与 xuanyu_set_now_rfc3339（wasm 无系统时钟，由宿主注入 calculatedAt；native 同样可用，
///   对拍时用来钉死时间戳）。
pub const ABI_VERSION: u32 = 2;

const PANIC_MESSAGE_PREFIX: &str = "内部错误：";

/// 静态兜底错误：CString::new 只会因响应里出现 NUL 失败（JSON 会把 NUL 转义成 NUL 转义序列，
/// 理论上不可达），这里用常量避免在 FFI 出口 unwrap/panic。
const FALLBACK_ERROR: &str = r#"{"code":"ENGINE_ERROR","message":"响应无法转换为 C 字符串"}"#;

fn error_body(code: &str, message: &str) -> String {
    json!({ "code": code, "message": message }).to_string()
}

/// 纯 Rust 入口（Tauri/测试/wasm 胶水复用同一实现）：UTF-8 JSON 文本进，UTF-8 JSON 文本出。
///
/// 与 C 导出 xuanyu_calculate_json 走同一条实现，无额外状态。
pub fn calculate_json(request: &str) -> String {
    let parsed: Value = match serde_json::from_str(request) {
        Ok(value) => value,
        // serde_json 默认拒绝尾随内容（{"a":1} x），与 Spring 的
        // spring.jackson.deserialization.fail-on-trailing-tokens=true 同口径。
        Err(_) => return error_body("INVALID_INPUT", INVALID_INPUT_MESSAGE),
    };
    // 状态码不进 body：成功体 = HTTP 200 的 body；失败体 = HTTP 4xx/5xx 的 body（同 Java/Node）。
    let (_status, body) = envelope::calculate_envelope(&parsed, clock::today(), &clock::now_rfc3339());
    body.to_string()
}

fn panic_message(payload: &(dyn std::any::Any + Send)) -> String {
    let detail = payload
        .downcast_ref::<&str>()
        .map(|text| (*text).to_string())
        .or_else(|| payload.downcast_ref::<String>().cloned())
        .unwrap_or_else(|| "panic".to_string());
    format!("{PANIC_MESSAGE_PREFIX}{detail}")
}

fn to_c_string(text: String) -> *const c_char {
    match CString::new(text) {
        Ok(value) => value.into_raw() as *const c_char,
        Err(_) => match CString::new(FALLBACK_ERROR) {
            Ok(value) => value.into_raw() as *const c_char,
            // 常量字面量不含 NUL，此分支不可达；返回空指针让调用方按失败处理。
            Err(_) => std::ptr::null(),
        },
    }
}

/// ABI 版本号（C 导出）。
#[no_mangle]
pub extern "C" fn xuanyu_abi_version() -> u32 {
    ABI_VERSION
}

/// 为调用方分配一块可写缓冲（C 导出，v2 新增）。
///
/// 分配 len + 1 字节，调用方负责写入 len 字节并在第 len 个字节写 NUL，
/// 用完必须调 xuanyu_free_buffer(ptr, len) 释放（不要用 xuanyu_free_string：
/// 那条路径按 CString 的容量约定释放，与本函数不是同一套分配）。
#[no_mangle]
pub extern "C" fn xuanyu_alloc(len: u32) -> *mut c_char {
    let mut buffer: Vec<u8> = Vec::with_capacity(len as usize + 1);
    let pointer = buffer.as_mut_ptr();
    std::mem::forget(buffer);
    pointer as *mut c_char
}

/// 释放 xuanyu_alloc 分配的缓冲（C 导出，v2 新增）。传 NULL 是安全的空操作。
///
/// # Safety
///
/// ptr 必须是 xuanyu_alloc(len) 的返回值且**只释放一次**；len 必须与分配时一致。
#[no_mangle]
pub unsafe extern "C" fn xuanyu_free_buffer(ptr: *mut c_char, len: u32) {
    if ptr.is_null() {
        return;
    }
    let capacity = len as usize + 1;
    // SAFETY: 见 # Safety；容量与 xuanyu_alloc 的 Vec::with_capacity(len + 1) 一致。
    drop(unsafe { Vec::from_raw_parts(ptr as *mut u8, 0, capacity) });
}

/// 注入「现在」（C 导出，v2 新增）：null 表示清除注入、回到默认口径。
///
/// wasm 没有系统时钟，宿主必须在每次计算前注入（或用同一常量钉死，便于对拍）；
/// native 生产环境不需要调用（用系统时钟），对拍时可用它固定 calculatedAt。
///
/// # Safety
///
/// text 必须指向 NUL 结尾的 UTF-8 字符串（或 NULL），调用期间有效。
#[no_mangle]
pub unsafe extern "C" fn xuanyu_set_now_rfc3339(text: *const c_char) -> u32 {
    if text.is_null() {
        let _ = clock::set_override(None);
        return 1;
    }
    // SAFETY: 见 # Safety。
    let c_text = unsafe { CStr::from_ptr(text) };
    match c_text.to_str() {
        Ok(value) => {
            let _ = clock::set_override(Some(value.to_string()));
            1
        }
        Err(_) => {
            let _ = clock::set_override(None);
            0
        }
    }
}

/// UTF-8 JSON 进 / UTF-8 JSON 出（C 导出）。
///
/// 成功与业务失败都返回**堆分配**的 NUL 结尾字符串，调用方必须用
/// xuanyu_free_string 释放。空指针 / 非 UTF-8 / 非法 JSON 返回
/// {code:INVALID_INPUT,...}；panic 返回 {code:ENGINE_ERROR,...}。
///
/// # Safety
///
/// request 必须指向以 NUL 结尾的、调用期间有效的只读字节串（或为 NULL）。
#[no_mangle]
pub unsafe extern "C" fn xuanyu_calculate_json(request: *const c_char) -> *const c_char {
    let response = catch_unwind(AssertUnwindSafe(|| {
        if request.is_null() {
            return error_body("INVALID_INPUT", "请求参数不正确（空指针）");
        }
        // SAFETY: 调用方保证指针有效且以 NUL 结尾（见 # Safety）。
        let bytes = unsafe { CStr::from_ptr(request) };
        match bytes.to_str() {
            Ok(text) => calculate_json(text),
            Err(_) => error_body("INVALID_INPUT", "请求参数不正确（非 UTF-8）"),
        }
    }))
    .unwrap_or_else(|payload| error_body("ENGINE_ERROR", &panic_message(payload.as_ref())));
    to_c_string(response)
}

/// 释放 xuanyu_calculate_json 返回的字符串（C 导出）。传 NULL 是安全的空操作。
///
/// # Safety
///
/// ptr 必须是 xuanyu_calculate_json 返回且**尚未释放**的指针（或 NULL）。
#[no_mangle]
pub unsafe extern "C" fn xuanyu_free_string(ptr: *const c_char) {
    if ptr.is_null() {
        return;
    }
    // SAFETY: 指针来自 CString::into_raw（见 to_c_string），且只释放一次（调用方契约）。
    drop(unsafe { CString::from_raw(ptr as *mut c_char) });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn call(request: &str) -> String {
        let c_request = CString::new(request).expect("请求不含 NUL");
        // SAFETY: c_request 在调用期间有效且以 NUL 结尾；返回值用 xuanyu_free_string 释放。
        let ptr = unsafe { xuanyu_calculate_json(c_request.as_ptr()) };
        assert!(!ptr.is_null(), "ABI 必须返回非空指针");
        let text = unsafe { CStr::from_ptr(ptr) }.to_str().expect("响应是 UTF-8").to_string();
        unsafe { xuanyu_free_string(ptr) };
        text
    }

    fn body_error_code(text: &str) -> Option<String> {
        let value: Value = serde_json::from_str(text).expect("响应是 JSON");
        value.get("code").and_then(Value::as_str).map(str::to_string)
    }

    /// 两次调用必然不同时刻，只比较时间戳**值**之外的字节。
    fn mask_calculated_at(text: &str) -> String {
        const KEY: &str = r#""calculatedAt":""#;
        let Some(start) = text.find(KEY) else {
            return text.to_string();
        };
        let value_start = start + KEY.len();
        let bytes = text.as_bytes();
        let mut end = value_start;
        while end < bytes.len() && bytes[end] != b'"' {
            end += 1;
        }
        let mut masked = String::with_capacity(text.len());
        masked.push_str(&text[..value_start]);
        masked.push_str("<masked>");
        masked.push_str(&text[end..]);
        masked
    }

    const BAZI_REQUEST: &str = r#"{"kind":"bazi","name":"abi-selftest","params":{"date":"1990-01-01","time":"12:00:00","zone":"+08:00","latitude":39.9,"longitude":116.4,"gender":"male","hsys":0,"zodiacal":0}}"#;

    #[test]
    fn abi_version_is_two() {
        assert_eq!(xuanyu_abi_version(), 2);
        assert_eq!(xuanyu_abi_version(), ABI_VERSION);
    }

    #[test]
    fn rust_and_c_entry_points_agree() {
        let via_c = call(BAZI_REQUEST);
        let via_rust = calculate_json(BAZI_REQUEST);
        assert_eq!(
            mask_calculated_at(&via_c),
            mask_calculated_at(&via_rust),
            "C 导出与 Rust 入口除时间戳值外必须逐字节相同"
        );
        assert!(body_error_code(&via_c).is_none(), "合法 bazi 请求应成功：{via_c}");
    }

    #[test]
    fn alloc_round_trip_through_c_abi() {
        let request = BAZI_REQUEST.as_bytes();
        let len = request.len() as u32;
        let buffer = xuanyu_alloc(len);
        assert!(!buffer.is_null());
        // SAFETY: buffer 是 xuanyu_alloc 分配的 len + 1 字节，可写；末尾写 NUL 供 CStr 使用。
        unsafe {
            std::ptr::copy_nonoverlapping(request.as_ptr(), buffer as *mut u8, request.len());
            *((buffer as *mut u8).add(request.len())) = 0;
        }
        // SAFETY: buffer 已按契约写入 len 字节 + NUL。
        let ptr = unsafe { xuanyu_calculate_json(buffer) };
        let text = unsafe { CStr::from_ptr(ptr) }.to_str().expect("UTF-8").to_string();
        unsafe {
            xuanyu_free_string(ptr);
            xuanyu_free_buffer(buffer, len);
        }
        assert!(body_error_code(&text).is_none(), "由 C 缓冲注入的请求应成功：{text}");
    }

    #[test]
    fn injected_clock_pins_calculated_at() {
        let pinned = "2026-10-23T00:00:00.000000000+00:00";
        let c_pinned = CString::new(pinned).expect("无 NUL");
        assert_eq!(unsafe { xuanyu_set_now_rfc3339(c_pinned.as_ptr()) }, 1);
        let first = calculate_json(BAZI_REQUEST);
        let second = call(BAZI_REQUEST);
        assert_eq!(first, second, "注入时钟后两次调用必须逐字节相同");
        assert!(first.contains(pinned), "calculatedAt 必须等于注入值：{first}");
        // 清除注入，避免影响同进程其它用例。
        assert_eq!(unsafe { xuanyu_set_now_rfc3339(std::ptr::null()) }, 1);
    }

    #[test]
    fn invalid_inputs_are_reported_not_silent() {
        assert_eq!(body_error_code(&call("{")).as_deref(), Some("INVALID_INPUT"));
        assert_eq!(body_error_code(&call(r#"{"kind":"bazi"} trailing"#)).as_deref(), Some("INVALID_INPUT"));
        assert_eq!(body_error_code(&call("[]")).as_deref(), Some("INVALID_INPUT"));
        // NULL 指针。
        let ptr = unsafe { xuanyu_calculate_json(std::ptr::null()) };
        assert!(!ptr.is_null());
        let text = unsafe { CStr::from_ptr(ptr) }.to_str().expect("UTF-8").to_string();
        unsafe { xuanyu_free_string(ptr) };
        assert_eq!(body_error_code(&text).as_deref(), Some("INVALID_INPUT"));
        // 非 UTF-8（0xFF 不是合法 UTF-8 序列）。
        let bad: [u8; 3] = [0xFF, b'{', 0x00];
        let ptr = unsafe { xuanyu_calculate_json(bad.as_ptr() as *const c_char) };
        let text = unsafe { CStr::from_ptr(ptr) }.to_str().expect("UTF-8").to_string();
        unsafe { xuanyu_free_string(ptr) };
        assert_eq!(body_error_code(&text).as_deref(), Some("INVALID_INPUT"));
    }

    #[test]
    fn free_null_is_noop() {
        unsafe { xuanyu_free_string(std::ptr::null()) };
        unsafe { xuanyu_free_buffer(std::ptr::null_mut(), 0) };
    }
}
