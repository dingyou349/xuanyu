//! 跨目标对拍用的一次性导出器（task-72 P1）。
//!
//! 从 stdin 逐行读请求（每行一个 UTF-8 JSON），逐行写响应（紧凑 JSON，内部换行已被转义，
//! 所以「一行一个响应」不会串行）。走与 C ABI 完全相同的 calculate_json 实现；
//! HOROSA_ABI_TODAY / HOROSA_ABI_NOW 由外部设置（见 src/clock.rs），用来让 native 与
//! wasm 两个目标在完全相同的时间口径下比较字节。
//!
//! 用法（对拍脚本 scripts/abi/parity-node.mjs 会调用它）：
//!
//!     HOROSA_ABI_TODAY=2026-10-23 HOROSA_ABI_NOW=2026-10-23T00:00:00.000000000+00:00 \
//!         cargo run --quiet --profile abi --example dump_native < requests.jsonl > native.jsonl

use std::io::{self, BufRead, Write};

fn main() {
    let stdin = io::stdin();
    let stdout = io::stdout();
    let mut out = io::BufWriter::new(stdout.lock());
    for line in stdin.lock().lines() {
        let line = line.expect("读取 stdin 失败");
        if line.trim().is_empty() {
            continue;
        }
        let response = horosa_core_abi::calculate_json(&line);
        writeln!(out, "{response}").expect("写 stdout 失败");
    }
    out.flush().expect("flush stdout 失败");
}
