#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""蠢子数（chunzi）契约移植所需的参考数据 → Rust 数据文件（机械搬运，禁止手改）。

来源（Python 旧核心）：
  .runtime/core/90269b7e…/project/vendor/kinastro/astro/chunzi/data/chunzi_verse.csv
    （9 列：category,star,degree,branch,code,aux_num,verse,mansion28,seven_governors）

参考实现读取行为（ChunZiShu.__init__）：
  pd.read_csv(encoding="utf-8-sig") → df["code"]=astype(str).str.strip()
  → df.drop_duplicates(subset="code", keep="first")

产出（直接写入仓内数据文件，供 include_str! 使用）：
  rust/horosa-engine/src/contract/shusuan_kinastro/data/chunzi_verse.json
    [[code,category,star,degree(int),branch,verse,mansion28,seven_governors], …]
    （保留 df 行序；degree 恒为整数，源码 int(row["degree"]) 语义）

用法：
  python scripts/kin-contract-tables/gen-chunzi-tables.py
"""
import csv
import hashlib
import json
import os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
CORE = os.path.join(
    ROOT,
    ".runtime",
    "core",
    "90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30",
)
CSV = os.path.join(
    CORE, "project", "vendor", "kinastro", "astro", "chunzi", "data", "chunzi_verse.csv"
)
OUT = os.path.join(
    ROOT,
    "rust",
    "horosa-engine",
    "src",
    "contract",
    "shusuan_kinastro",
    "data",
    "chunzi_verse.json",
)


def cell(value: str) -> str:
    """空单元格 → pandas NaN；参考实现 `display_text(str(nan))` 输出字符串 "nan"。

    金标里 `mansion28` / `sevenGovernors` 大量为 "nan"（CSV 这两列 4553 行中
    4545 / 4557 行为空），逐字复刻为 "nan"，不可写成空串。
    """
    return "nan" if value.strip() == "" else value


def main() -> None:
    raw = open(CSV, "rb").read()
    digest = hashlib.sha256(raw).hexdigest()
    with open(CSV, encoding="utf-8-sig", newline="") as fh:
        rows = list(csv.DictReader(fh))

    seen = set()
    out = []
    for row in rows:
        code = str(row["code"]).strip()
        if code in seen:
            continue
        seen.add(code)
        degree = int(row["degree"]) if str(row["degree"]).strip() else 0
        out.append(
            [
                code,
                cell(row["category"]),
                cell(row["star"]),
                degree,
                cell(row["branch"]),
                row["verse"],
                cell(row["mansion28"]),
                cell(row["seven_governors"]),
            ]
        )

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    text = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
    with open(OUT, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(text)
    print(f"source sha256={digest}")
    print(f"csv rows={len(rows)} unique codes={len(out)}")
    print(f"wrote {OUT} ({len(text.encode('utf-8'))} bytes)")


if __name__ == "__main__":
    main()
