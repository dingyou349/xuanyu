#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""北极神数（beiji）契约移植所需的参考数据 → Rust 内联表片段。

来源（Python 旧核心）：
  .runtime/core/90269b7e…/project/vendor/kinastro/astro/beiji/
    - constants.py（HOUR_TO_DIZHI / KE_LABELS / 四张命表 / 大运序列 / 宫位资料 …）
    - data/beiji_tiaowen.txt（条文库：`dddd 正文`）

产出（写入 TEMP 目录，由人工贴入宿主文件；只做机械搬运）：
  - beiji_consts_table.rs → static BEIJI_CONSTS_JSON: &str
  - beiji_verses_table.rs → static BEIJI_VERSES_CSV: &str

用法：
  <bundled python> scripts/kin-contract-tables/gen-beiji-tables.py
"""
import json
import os
from pathlib import Path
import re
import sys

CORE = Path(__file__).resolve().parents[2] / ".runtime" / "core" / (
    "90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30"
)
PKG = os.path.join(CORE, "project", "vendor", "kinastro")
VERSES = os.path.join(PKG, "astro", "beiji", "data", "beiji_tiaowen.txt")
OUT = os.environ.get("BEIJI_OUT") or os.path.join(os.environ["TEMP"], "kinport")


def esc(text: str) -> str:
    return (
        text.replace("\\", "\\\\")
        .replace('"', '\\"')
        .replace("\r", "")
        .replace("\n", "\\n")
        .replace("\t", "\\t")
    )


def main() -> None:
    sys.path.insert(0, PKG)
    # 预注入 streamlit 桩（vendor 的 __init__ 会 import renderer，renderer 顶层 import streamlit）
    import types
    if 'streamlit' not in sys.modules:
        def _cache_data(*args, **kwargs):
            if args and callable(args[0]) and not kwargs:
                return args[0]
            def _wrap(fn):
                return fn
            return _wrap
        class _Stub(types.ModuleType):
            def __getattr__(self, name):
                if name.startswith('__') and name.endswith('__'):
                    raise AttributeError(name)
                def _noop(*_a, **_k):
                    return None
                return _noop
        stub = _Stub('streamlit')
        stub.cache_data = _cache_data
        stub.cache_resource = _cache_data
        components = _Stub('streamlit.components')
        v1 = _Stub('streamlit.components.v1')
        stub.components = components
        components.v1 = v1
        sys.modules['streamlit'] = stub
        sys.modules['streamlit.components'] = components
        sys.modules['streamlit.components.v1'] = v1
    from astro.beiji import constants as c  # noqa: E402

    consts = {
        "HOUR_TO_DIZHI": {str(k): v for k, v in c.HOUR_TO_DIZHI.items()},
        "KE_LABELS": c.KE_LABELS,
        "DIZHI_SHENGXIAO": c.DIZHI_SHENGXIAO,
        "DIZHI_INDEX": c.DIZHI_INDEX,
        "PALACE_INFO": {str(k): v for k, v in c.PALACE_INFO.items()},
        "PARENTS_DIZHI_TABLE": c.PARENTS_DIZHI_TABLE,
        "CHARACTER_DIZHI_TABLE": c.CHARACTER_DIZHI_TABLE,
        "FIRST_WIFE_TABLE": c.FIRST_WIFE_TABLE,
        "REMARRIAGE_WIFE_TABLE": c.REMARRIAGE_WIFE_TABLE,
        "SIBLINGS_COUNT_TABLE": c.SIBLINGS_COUNT_TABLE,
        "DAYUN_STEM_ORDER": c.DAYUN_STEM_ORDER,
        "TIANGAN_YINYANG": c.TIANGAN_YINYANG,
        "DAYUN_BRANCH_FORWARD": c.DAYUN_BRANCH_FORWARD,
        "DAYUN_BRANCH_BACKWARD": c.DAYUN_BRANCH_BACKWARD,
        "QUERY_PALACE_MAP": c.QUERY_PALACE_MAP,
        "QUERY_TYPES": c.QUERY_TYPES,
    }
    payload = json.dumps(consts, ensure_ascii=False, separators=(",", ":"))
    body_consts = (
        "// ─── 北极神数常量表（机械提取，勿手改）──────────────────────────────────\n"
        "// 来源：.runtime/core/90269b7e…/project/vendor/kinastro/astro/beiji/constants.py\n"
        "// 结构：{HOUR_TO_DIZHI, KE_LABELS, DIZHI_SHENGXIAO, DIZHI_INDEX, PALACE_INFO,\n"
        "//        PARENTS_DIZHI_TABLE, CHARACTER_DIZHI_TABLE, FIRST_WIFE_TABLE,\n"
        "//        REMARRIAGE_WIFE_TABLE, SIBLINGS_COUNT_TABLE, DAYUN_STEM_ORDER,\n"
        "//        TIANGAN_YINYANG, DAYUN_BRANCH_FORWARD, DAYUN_BRANCH_BACKWARD,\n"
        "//        QUERY_PALACE_MAP, QUERY_TYPES}，JSON 逐字搬运。\n"
        f"static BEIJI_CONSTS_JSON: &str = \"{esc(payload)}\";\n"
    )

    lines = []
    with open(VERSES, encoding="utf-8") as handle:
        for line in handle:
            line = line.strip()
            if not line:
                continue
            match = re.match(r"^(\d{4})\s+(.+)", line)
            if match:
                lines.append(f"{match.group(1)}\t{match.group(2).strip()}")
    blob = "\n".join(lines)
    body_verses = (
        "// ─── 北极神数条文库（机械提取，勿手改）──────────────────────────────────\n"
        "// 来源：.runtime/core/90269b7e…/project/vendor/kinastro/astro/beiji/data/beiji_tiaowen.txt\n"
        "// 结构：`代码(4位)\\t正文`，行以 \\n 分隔（原 txt 的 `^(\\d{4})\\s+(.+)` 解析结果已固化）。\n"
        f"// 行数：{len(lines)}\n"
        f"static BEIJI_VERSES_CSV: &str = \"{esc(blob)}\";\n"
    )

    os.makedirs(OUT, exist_ok=True)
    for name, body in (
        ("beiji_consts_table.rs", body_consts),
        ("beiji_verses_table.rs", body_verses),
    ):
        path = os.path.join(OUT, name)
        with open(path, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(body)
        print(name, os.path.getsize(path))


if __name__ == "__main__":
    main()

