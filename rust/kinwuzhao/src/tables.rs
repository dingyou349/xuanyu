//! 旧核心三张纯数据表的加载与查表（由 `scripts/wuzhao-tables/gen.py` 生成）。
//!
//! 数据来源：`.runtime/core/90269b…/project/astropy/websrv/{wuzhao_classics.py,
//! wuzhao_duanci.py,wuzhao_leizhan.py}` 的模块级常量。
//! tuple 键在生成时按 `\u{1}` 连接（如 `('兄弟','子孙')` → `"兄弟\u{1}子孙"`）。
use std::sync::LazyLock;

use serde_json::{Map, Value};

static TABLES: LazyLock<Value> = LazyLock::new(|| {
    let raw = xuanyu_ephe::pack_str!(
        "taiyi-wangji",
        "kinwuzhao_tables.json",
        "../data/tables.json"
    );
    serde_json::from_str(raw).expect("kinwuzhao data/tables.json 解析失败")
});

/// 取某模块的常量（`"classics"` / `"duanci"` / `"leizhan"`）。
///
/// 旧核心 `wuzhao_classics.py` 开头有 `from .wuzhao_duanci import *`（再导出大批表），
/// 生成脚本按**定义所在文件**分模块，所以同一张表可能落在 `duanci` 而非 `classics`。
/// 这里按 classics → duanci → leizhan 回退查找，找不到才 panic（带名字，便于定位）。
pub fn get(module: &str, name: &str) -> &'static Value {
    if let Some(v) = TABLES.get(module).and_then(|m| m.get(name)) {
        return v;
    }
    for other in ["classics", "duanci", "leizhan"] {
        if let Some(v) = TABLES.get(other).and_then(|m| m.get(name)) {
            return v;
        }
    }
    panic!("tables.json 缺少 {module}.{name}")
}

/// 取嵌套值；任一级缺失时返回 `Value::Null`。
pub fn path(module: &str, name: &str, keys: &[&str]) -> &'static Value {
    static NULL: Value = Value::Null;
    let mut cur = get(module, name);
    for k in keys {
        match cur.get(*k) {
            Some(v) => cur = v,
            None => return &NULL,
        }
    }
    cur
}

/// 字符串常量（缺失给空串）。
pub fn text(module: &str, name: &str) -> &'static str {
    get(module, name).as_str().unwrap_or("")
}

/// 嵌套字符串（缺失给空串）。
pub fn text_path(module: &str, name: &str, keys: &[&str]) -> &'static str {
    path(module, name, keys).as_str().unwrap_or("")
}

/// 字符串查表（缺失给空串）。
pub fn lookup(module: &str, name: &str, key: &str) -> &'static str {
    path(module, name, &[key]).as_str().unwrap_or("")
}

/// 二维查表（缺失给空串）。
pub fn lookup2(module: &str, name: &str, k1: &str, k2: &str) -> &'static str {
    path(module, name, &[k1, k2]).as_str().unwrap_or("")
}

/// 数组常量（缺失给空切片）。
pub fn list(module: &str, name: &str) -> &'static Vec<Value> {
    static EMPTY: Vec<Value> = Vec::new();
    get(module, name).as_array().unwrap_or(&EMPTY)
}

/// 对象常量。
pub fn map(module: &str, name: &str) -> Option<&'static Map<String, Value>> {
    get(module, name).as_object()
}

/// 整数查表。
pub fn lookup_int(module: &str, name: &str, key: &str) -> Option<i64> {
    path(module, name, &[key]).as_i64()
}

/// 拼接复合键。
pub fn k2(a: &str, b: &str) -> String {
    format!("{a}\u{1}{b}")
}

/// 拼接三元复合键（`('兆','乡','支')` / `(日干支,'兆','支')`）。
pub fn k3(a: &str, b: &str, c: &str) -> String {
    format!("{a}\u{1}{b}\u{1}{c}")
}
