#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""邵子神数（shaozi）契约移植所需的参考数据 → Rust 内联表片段。

来源（Python 旧核心）：
  .runtime/core/90269b7e…/project/vendor/kinastro/astro/shaozi/
    - data/shaozi_tiaowen.csv   （条文库：條文號碼,卦,條文）
    - shaozi_64_keys.py         （SHAOZI_64_KEYS：64 钥匙详细表）

产出（写入 TEMP 目录，由人工贴入宿主文件；本脚本只做机械搬运，不推导任何常量）：
  - shaozi_tiaowen_table.rs   → static SHAOZI_TIAOWEN_CSV: &str
  - shaozi_64_keys_table.rs   → static SHAOZI_64_KEYS_JSON: &str

用法：
  <bundled python> scripts/kin-contract-tables/gen-shaozi-tables.py
环境变量：
  SH AOZI_OUT（默认 %TEMP%/kinport）
"""
import csv
import json
import os
from pathlib import Path
import sys

CORE = Path(__file__).resolve().parents[2] / ".runtime" / "core" / (
    "90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30"
)
SHAOZI = os.path.join(CORE, "project", "vendor", "kinastro", "astro", "shaozi")
OUT = os.environ.get("SHAOZI_OUT") or os.path.join(os.environ["TEMP"], "kinport")


def esc(text: str) -> str:
    return (
        text.replace("\\", "\\\\")
        .replace('"', '\\"')
        .replace("\r", "")
        .replace("\n", "\\n")
        .replace("\t", "\\t")
    )


def gen_tiaowen() -> str:
    path = os.path.join(SHAOZI, "data", "shaozi_tiaowen.csv")
    lines = []
    with open(path, encoding="utf-8-sig", newline="") as handle:
        for row in csv.DictReader(handle):
            tid = (row["條文號碼"] or "").strip()
            gua = (row["卦"] or "").strip()
            text = (row["條文"] or "").strip()
            if not tid:
                continue
            lines.append(f"{tid}\t{gua}\t{text}")
    blob = "\n".join(lines)
    body = (
        "// ─── 邵子神数条文库（机械提取，勿手改）────────────────────────────────\n"
        "// 来源：.runtime/core/90269b7e…/project/vendor/kinastro/astro/shaozi/data/shaozi_tiaowen.csv\n"
        "// 结构：`條文號碼\\t卦\\t條文`，行以 \\n 分隔（原 CSV 的 utf-8-sig/字段 strip 语义已由生成脚本固化）。\n"
        f"// 行数：{len(lines)}\n"
        f"static SHAOZI_TIAOWEN_CSV: &str = \"{esc(blob)}\";\n"
    )
    return body


def gen_keys() -> str:
    sys.path.insert(0, os.path.join(CORE, "project", "vendor", "kinastro"))
    from astro.shaozi.shaozi_64_keys import SHAOZI_64_KEYS  # noqa: E402

    payload = json.dumps(SHAOZI_64_KEYS, ensure_ascii=False)
    body = (
        "// ─── 邵子神数 64 钥匙表（机械提取，勿手改）──────────────────────────────\n"
        "// 来源：.runtime/core/90269b7e…/project/vendor/kinastro/astro/shaozi/shaozi_64_keys.py\n"
        "// 结构：{数字: {名稱, 說明, 時辰{…}, 運限{…}, 流年{…}, 特殊[…], 命格指標{…}}}，JSON 逐字搬运。\n"
        f"// 条目：{len(SHAOZI_64_KEYS)}\n"
        f"static SHAOZI_64_KEYS_JSON: &str = \"{esc(payload)}\";\n"
    )
    return body


def gen_consts() -> str:
    """constants.py 的小表（纳音/起集/配卦/九宫/五行）逐字搬运。"""
    sys.path.insert(0, os.path.join(CORE, "project", "vendor", "kinastro"))
    from astro.shaozi import constants as c  # noqa: E402

    def str_pairs(table, name: str) -> str:
        rows = "\n".join(f'    ("{k}", "{v}"),' for k, v in table.items())
        return (
            f"/// `constants.{name}`（{len(table)} 条）\n"
            f"static {name}: &[(&str, &str)] = &[\n{rows}\n];"
        )

    def int_pairs(table, name: str) -> str:
        rows = "\n".join(f'    ("{k}", {v}),' for k, v in table.items())
        return (
            f"/// `constants.{name}`（{len(table)} 条）\n"
            f"static {name}: &[(&str, i64)] = &[\n{rows}\n];"
        )

    return (
        "// ─── 邵子神数小常量表（机械提取，勿手改）────────────────────────────────\n"
        "// 来源：.runtime/core/90269b7e…/project/vendor/kinastro/astro/shaozi/constants.py\n"
        + str_pairs(c.NAYIN, "SHAOZI_NAYIN") + "\n"
        + int_pairs(c.TIANGAN_COLLECTION, "SHAOZI_TIANGAN_COLLECTION") + "\n"
        + str_pairs(c.TIANGAN_PEIGUA, "SHAOZI_TIANGAN_PEIGUA") + "\n"
        + int_pairs(c.GUA_INDEX, "SHAOZI_GUA_INDEX") + "\n"
        + str_pairs(c.STEM_ELEMENT, "SHAOZI_STEM_ELEMENT") + "\n"
        + int_pairs(c.HELUO_TIANGAN, "SHAOZI_HELUO_TIANGAN") + "\n"
    )


def main() -> None:
    os.makedirs(OUT, exist_ok=True)
    for name, body in (
        ("shaozi_tiaowen_table.rs", gen_tiaowen()),
        ("shaozi_64_keys_table.rs", gen_keys()),
        ("shaozi_consts_table.rs", gen_consts()),
    ):
        path = os.path.join(OUT, name)
        with open(path, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(body)
        print(name, os.path.getsize(path))


if __name__ == "__main__":
    main()

