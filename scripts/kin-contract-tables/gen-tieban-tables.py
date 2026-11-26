#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""铁板神数（tieban / kunji 扣入法）契约移植所需的参考数据 → `rust/kintieban/data/`。

来源（Python 旧核心，逐字节真源）：
  .runtime/core/90269b7e…/project/vendor/kinastro/astro/tieban/data/
    - verses.json              （条文库 6208 条：verse/category/tags/line_num）
    - tiaowen_full_12000.json  （足本条文 12000 条：text/note/is_blank）
    - liang_number_table.json  （梁表 120 键：{宮}_{干} → 12 个连号）

产出：
  rust/kintieban/data/verses.json
  rust/kintieban/data/tiaowen_full_12000.json
  rust/kintieban/data/liang_number_table.json
  rust/kintieban/data/kunji_tables.json  （从旧模块**导入后原样序列化**的常量表）
  rust/kintieban/data/SHA256SUMS   （源与目标双侧摘要，供 --check 复盘）

设计：本脚本只做**机械搬运**（byte-for-byte copy + sha256 双验；常量表用 importlib
直接读旧模块对象后 json 序列化），不推导、不改写、不重排任何常量；Rust 侧用
`include_bytes!` 直接吃这些 JSON。手工抄写一律禁止。

kunji_tables.json 覆盖（全部直接取自旧对象，键序保持原顺序）：
  bake_96_ke            ← kunji_full_structure.BAKE_96_KE
  six_qin_ke_fen        ← kunji_full_structure.SIX_QIN_KE_FEN
  kunji_tiangan_code    ← kunji_full_structure.KUNJI_TIANGAN_CODE
  ke_labels             ← tieban_calculator.KeFenEngine._KE_LABELS
  mapping.*             ← tieban_calculator.Mapping.{STEM_TO_GUA,BRANCH_TO_GUA,
                            DAY_MASTER_GUA,HE_LUO_PAIRS,BRANCH_NUM,NAYIN,NAYIN_TO_JU}

用法：
  <python> scripts/kin-contract-tables/gen-tieban-tables.py           # 生成并自检
  <python> scripts/kin-contract-tables/gen-tieban-tables.py --check   # 只校验不写入
"""
import hashlib
import json
import os
import shutil
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
CORE = os.path.join(
    ROOT,
    ".runtime",
    "core",
    "90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30",
)
SOURCE = os.path.join(CORE, "project", "vendor", "kinastro", "astro", "tieban", "data")
TARGET = os.path.join(ROOT, "rust", "kintieban", "data")

FILES = ("verses.json", "tiaowen_full_12000.json", "liang_number_table.json")


def sha256(path: str) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def gen_kunji_tables(path: str) -> None:
    """把旧模块里的常量表原样序列化（import 旧对象，零手抄）。"""
    vendor = os.path.join(CORE, "project", "vendor", "kinastro")
    if vendor not in sys.path:
        sys.path.insert(0, vendor)
    from astro.tieban import kunji_full_structure as K  # noqa: E402
    from astro.tieban import tieban_calculator as TC  # noqa: E402

    mapping = TC.Mapping
    payload = {
        "bake_96_ke": K.BAKE_96_KE,
        "six_qin_ke_fen": K.SIX_QIN_KE_FEN,
        "kunji_tiangan_code": K.KUNJI_TIANGAN_CODE,
        "kunji_tiangan_code_reverse": K.KUNJI_TIANGAN_CODE_REVERSE,
        "ke_labels": list(TC.KeFenEngine._KE_LABELS),
        "mapping": {
            "stem_to_gua": mapping.STEM_TO_GUA,
            "branch_to_gua": mapping.BRANCH_TO_GUA,
            "day_master_gua": mapping.DAY_MASTER_GUA,
            "he_luo_pairs": [[list(items), value] for items, value in mapping.HE_LUO_PAIRS],
            "branch_num": [[list(items), value] for items, value in mapping.BRANCH_NUM.items()],
            "nayin": mapping.NAYIN,
            "nayin_to_ju": mapping.NAYIN_TO_JU,
        },
    }
    with open(path, "w", encoding="utf-8", newline="\n") as handle:
        json.dump(payload, handle, ensure_ascii=False, indent=1)
        handle.write("\n")
    counts = (
        f"bake_96_ke={len(payload['bake_96_ke'])}"
        f" six_qin_ke_fen={len(payload['six_qin_ke_fen'])}"
        f" nayin={len(payload['mapping']['nayin'])}"
        f" he_luo_pairs={len(payload['mapping']['he_luo_pairs'])}"
    )
    print(f"{'kunji_tables.json':26s} {os.path.getsize(path):>9d}B  generated  {counts}")


def main() -> int:
    check_only = "--check" in sys.argv[1:]
    if not os.path.isdir(SOURCE):
        print(f"missing source dir: {SOURCE}")
        return 2
    os.makedirs(TARGET, exist_ok=True)
    lines = []
    for name in FILES:
        src = os.path.join(SOURCE, name)
        dst = os.path.join(TARGET, name)
        if not os.path.isfile(src):
            print(f"missing source file: {src}")
            return 2
        want = sha256(src)
        if check_only:
            if not os.path.isfile(dst):
                print(f"MISSING {name}")
                return 1
            got = sha256(dst)
        else:
            shutil.copyfile(src, dst)
            got = sha256(dst)
        status = "OK" if got == want else "MISMATCH"
        size = os.path.getsize(src)
        lines.append(f"{got}  {name}  {size}B  {status}")
        print(f"{name:26s} {size:>9d}B  src={want[:16]}  dst={got[:16]}  {status}")
        if got != want:
            return 1
    kunji_path = os.path.join(TARGET, "kunji_tables.json")
    if check_only:
        probe = kunji_path + ".check"
        gen_kunji_tables(probe)
        fresh = sha256(probe)
        os.remove(probe)
        if not os.path.isfile(kunji_path):
            print("MISSING kunji_tables.json")
            return 1
        got = sha256(kunji_path)
        status = "OK" if got == fresh else "MISMATCH"
        lines.append(f"{got}  kunji_tables.json  generated  {status}")
        print(f"{'kunji_tables.json':26s} {'(check)':>9s}  fresh={fresh[:16]}  dst={got[:16]}  {status}")
        if got != fresh:
            return 1
    else:
        gen_kunji_tables(kunji_path)
        got = sha256(kunji_path)
        lines.append(f"{got}  kunji_tables.json  generated  OK")
    if not check_only:
        with open(os.path.join(TARGET, "SHA256SUMS"), "w", encoding="utf-8", newline="\n") as handle:
            handle.write("\n".join(lines) + "\n")
        print(f"wrote {os.path.join(TARGET, 'SHA256SUMS')}")
    print("all tables byte-identical to reference tree")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
