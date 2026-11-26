"""Generate web/src-tauri/src/taiyi_tables.rs from the original TaiYiCore.js
(byte-identical mobile copy at web/src/platform/taiyi/TaiYiCore.js).

Only constant tables are extracted; every table is emitted as a Rust const with
an exact entry-count assertion here, so any drift from the JS source fails
regeneration. The 144 `findCal` + 88 `calcTaiyiPan` golden cases then verify
every table value end to end.

用法：python scripts/generate-taiyi-rust-tables.py
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "web/src/platform/taiyi/TaiYiCore.js"
OUT = ROOT / "web/src-tauri/src/taiyi_tables.rs"

text = SRC.read_text(encoding="utf-8")


def split_chars(name: str) -> list[str]:
    m = re.search(rf"const {name} = '([^']*)'\.split\(''\);", text)
    if not m:
        raise SystemExit(f"missing char table {name}")
    return list(m.group(1))


def str_array(name: str) -> list[str]:
    m = re.search(rf"const {name} = (\[[^\]]*\]);", text)
    if not m:
        raise SystemExit(f"missing string array {name}")
    return re.findall(r"'([^']*)'", m.group(1))


def nested_int_array(name: str) -> list[list[int]]:
    m = re.search(rf"const {name} = (\[\[.*?\]\]);", text, re.S)
    if not m:
        raise SystemExit(f"missing nested array {name}")
    return [[int(x) for x in row.split(",")] for row in re.findall(r"\[([^\[\]]+)\]", m.group(1))]


def option_pairs(name: str, key: str) -> list[tuple[int, str]]:
    m = re.search(rf"export const {name} = \[(.*?)\n\];", text, re.S)
    if not m:
        raise SystemExit(f"missing options {name}")
    return [(int(v), label) for v, label in re.findall(rf"\{{\s*value:\s*(\d+),\s*{key}:\s*'([^']*)'\s*\}}", m.group(1))]


def chars_rust(name: str, chars: list[str], expect: int) -> str:
    if len(chars) != expect:
        raise SystemExit(f"{name}: expected {expect} entries, got {len(chars)}")
    body = ", ".join(f'"{c}"' for c in chars)
    lines = []
    cur = "    "
    for token in body.split(", "):
        piece = token + ", "
        if len(cur) + len(piece) > 100:
            lines.append(cur.rstrip())
            cur = "    "
        cur += piece
    lines.append(cur.rstrip().rstrip(","))
    return f"pub const {name}: [&str; {expect}] = [\n" + "\n".join(lines) + "\n];\n"


def cal_rust(name: str, rows: list[list[int]]) -> str:
    if len(rows) != 72:
        raise SystemExit(f"{name}: expected 72 rows, got {len(rows)}")
    for row in rows:
        if len(row) != 3:
            raise SystemExit(f"{name}: ragged row {row}")
    out = [f"pub const {name}: [[u32; 3]; 72] = ["]
    for i in range(0, 72, 4):
        out.append("    " + " ".join(f"[{a}, {b}, {c}]," for a, b, c in rows[i:i + 4]))
    out.append("];\n")
    return "\n".join(out)


parts: list[str] = []
parts.append(
    """//! 太乙金标常量表 —— 逐字取自原版前端 `web/src/platform/taiyi/TaiYiCore.js`。
//!
//! 该文件由 `scripts/generate-taiyi-rust-tables.py` 从原版源码机械提取（禁止手改）：
//! 每个表都带条目数断言，条目数或字符与 JS 源不一致时立即失败。
//! 金标 `taiyi-original-source-oracle.json` 的 144 组 `findCal` + 88 组
//! `calcTaiyiPan` 用例反向校验全部表值。

"""
)
parts.append(chars_rust("DI_ZHI", split_chars("DI_ZHI"), 12))
parts.append(chars_rust("GONG16_ORDER", split_chars("GONG16_ORDER"), 16))
parts.append(chars_rust("JIEQI_ORDER", str_array("JIEQI_ORDER"), 24))
parts.append(chars_rust("SF_LIST", split_chars("SF_LIST"), 72))
parts.append(chars_rust("SKYEYES_YANG", split_chars("SKYEYES_YANG"), 72))
parts.append(chars_rust("SKYEYES_YIN", split_chars("SKYEYES_YIN"), 72))
parts.append(chars_rust("FOUR_GOD", split_chars("FOUR_GOD"), 36))
parts.append(chars_rust("SKY_YI", split_chars("SKY_YI"), 36))
parts.append(chars_rust("EARTH_YI", split_chars("EARTH_YI"), 36))
parts.append(chars_rust("ZHI_FU", split_chars("ZHI_FU"), 36))
parts.append(chars_rust("OFFICER_BASE", split_chars("OFFICER_BASE"), 36))
parts.append(cal_rust("YANG_CAL", nested_int_array("YANG_CAL")))
parts.append(cal_rust("YIN_CAL", nested_int_array("YIN_CAL")))

for name, key, count in (
    ("TAIYI_STYLE_OPTIONS", "label", 5),
    ("TAIYI_ACCUM_OPTIONS", "label", 4),
    ("TAIYI_METHOD_SOURCE_OPTIONS", "source", 4),
):
    pairs = option_pairs(name, key)
    if len(pairs) != count:
        raise SystemExit(f"{name}: expected {count} entries, got {len(pairs)}")
    rust = ", ".join(f"({v}, \"{label}\")" for v, label in pairs)
    parts.append(f"pub const {name}: [(u32, &str); {count}] = [{rust}];\n")

OUT.write_text("\n".join(parts), encoding="utf-8")
print(f"wrote {OUT} ({OUT.stat().st_size} bytes)")
print("tables:", ", ".join(
    f"{n}={len(split_chars(n) if n in ('DI_ZHI','GONG16_ORDER','SF_LIST','SKYEYES_YANG','SKYEYES_YIN','FOUR_GOD','SKY_YI','EARTH_YI','ZHI_FU','OFFICER_BASE') else str_array(n))}"
    for n in ("DI_ZHI", "GONG16_ORDER", "JIEQI_ORDER", "SF_LIST", "SKYEYES_YANG", "SKYEYES_YIN",
              "FOUR_GOD", "SKY_YI", "EARTH_YI", "ZHI_FU", "OFFICER_BASE")
), "YANG_CAL=%d YIN_CAL=%d" % (len(nested_int_array("YANG_CAL")), len(nested_int_array("YIN_CAL"))))
