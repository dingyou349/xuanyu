#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""南极神数（nanji）契约移植所需的参考数据 → Rust 内联表片段。

来源（Python 旧核心）：
  .runtime/core/90269b7e…/project/vendor/kinastro/astro/nanji/data/nanji_tiaowen.json

产出（写入 TEMP 目录，由人工贴入宿主文件；只做机械搬运）：
  - nanji_tiaowen_table.rs → static NANJI_TIAOWEN_JSON: &str

用法：
  <bundled python> scripts/kin-contract-tables/gen-nanji-tables.py
"""
import json
import os

CORE = (
    r"C:\Users\mi\Desktop\Horosa\horosa-mobile\.runtime\core"
    r"\90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30"
)
DATA = os.path.join(CORE, "project", "vendor", "kinastro", "astro", "nanji", "data", "nanji_tiaowen.json")
OUT = os.environ.get("NANJI_OUT") or os.path.join(os.environ["TEMP"], "kinport")


def esc(text: str) -> str:
    return (
        text.replace("\\", "\\\\")
        .replace('"', '\\"')
        .replace("\r", "")
        .replace("\n", "\\n")
        .replace("\t", "\\t")
    )


def main() -> None:
    os.makedirs(OUT, exist_ok=True)
    raw = json.load(open(DATA, encoding="utf-8"))
    payload = json.dumps(raw, ensure_ascii=False, separators=(",", ":"))
    body = (
        "// ─── 南极神数条文库（机械提取，勿手改）────────────────────────────────\n"
        "// 来源：.runtime/core/90269b7e…/project/vendor/kinastro/astro/nanji/data/nanji_tiaowen.json\n"
        "// 结构：[{section, code, verse, comment}]，JSON 逐字搬运（code 归一化在 Rust 侧按参考实现重做）。\n"
        f"// 条目：{len(raw)}\n"
        f"static NANJI_TIAOWEN_JSON: &str = \"{esc(payload)}\";\n"
    )
    path = os.path.join(OUT, "nanji_tiaowen_table.rs")
    with open(path, "w", encoding="utf-8", newline="\n") as handle:
        handle.write(body)
    print("nanji_tiaowen_table.rs", os.path.getsize(path))


if __name__ == "__main__":
    main()
