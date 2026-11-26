#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 vendor/kintaiyi 的模块级数据表机械导出为 JSON，供 rust/kintaiyi 嵌码。

用法（仓库根目录）：
    python scripts/generate-taiyi-tables.py
输出：rust/kintaiyi/data/tables.json（重新生成即覆盖，勿手改）。

只导出 dict/list/tuple/str/int/float/bool/None 型模块级常量；tuple 键序列为 "a;b"。
原版权力来自 .runtime/core/<fp>/project/vendor/kintaiyi/src/kintaiyi/*。
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, ".."))
CORE = os.path.join(
    ROOT,
    ".runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/project",
)
sys.path.insert(0, os.path.join(CORE, "../python/Lib/site-packages"))
sys.path.insert(0, os.path.join(CORE, "vendor/kintaiyi/src"))
sys.path.insert(0, CORE)

MODULES = [
    "kintaiyi.config",
    "kintaiyi.jieqi",
    "kintaiyi.taiyidict",
    "kintaiyi.taiyimishu",
    "kintaiyi.historytext",
    "kintaiyi.taiyi_life_dict",
]


def conv(value):
    if isinstance(value, dict):
        out = {}
        for k, v in value.items():
            if isinstance(k, tuple):
                key = ";".join(str(part) for part in k)
            else:
                key = str(k)
            out[key] = conv(v)
        return out
    if isinstance(value, (list, tuple)):
        return [conv(v) for v in value]
    if isinstance(value, (str, int, float, bool)) or value is None:
        return value
    return None  # 不可 JSON 化（函数/模块等）→ 跳过


def main():
    tables = {}
    for mod_name in MODULES:
        try:
            mod = __import__(mod_name, fromlist=["*"])
        except Exception as exc:  # noqa: BLE001 - 打印后继续收集其它模块
            print(f"SKIP {mod_name}: {exc}", file=sys.stderr)
            continue
        entries = {}
        for name in dir(mod):
            if name.startswith("_"):
                continue
            value = conv(getattr(mod, name, None))
            if value is not None:
                entries[name] = value
        tables[mod_name] = entries
        print(f"{mod_name}: {len(entries)} entries")

    out_dir = os.path.join(ROOT, "rust/kintaiyi/data")
    os.makedirs(out_dir, exist_ok=True)
    out_path = os.path.join(out_dir, "tables.json")
    with open(out_path, "w", encoding="utf-8") as fh:
        json.dump(tables, fh, ensure_ascii=False, separators=(",", ":"))
    print(f"wrote {out_path} ({os.path.getsize(out_path)} bytes)")


if __name__ == "__main__":
    main()
