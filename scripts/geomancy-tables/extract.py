# -*- coding: utf-8 -*-
"""地占（geomancy）静态大表机械提取器。

口径：Python 旧核心（coreFingerprint 90269b7e14cece…）的
`astropy/astrostudy/geomancy/`（data/*.json + 模块级常量）。

输出 `rust/xuanyu-engine/src/contract/data/geomancy/*.json`，Rust 侧以
`include_str!` 读取、运行时不依赖 Python。
本脚本只做**投影/整形**（去未用字段、统一键序），不手写任何表值；
所有常量表均以 `ast` 从源码字面量机械读取。

用法：
    python scripts/geomancy-tables/extract.py [参考工程根目录]
"""

from __future__ import annotations

import ast
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
DEFAULT_CORE = os.path.join(
    ROOT,
    ".runtime",
    "core",
    "90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30",
    "project",
)
SRC = os.path.join(
    (sys.argv[1] if len(sys.argv) > 1 else DEFAULT_CORE),
    "astropy",
    "astrostudy",
    "geomancy",
)
SRC_SRV = os.path.join(os.path.dirname(SRC), "..", "websrv", "webgeomancysrv.py")
OUT = os.path.join(
    ROOT, "rust", "xuanyu-engine", "src", "contract", "data", "geomancy"
)


def load(name: str) -> dict:
    with open(os.path.join(SRC, "data", name), encoding="utf-8") as f:
        return json.load(f)


def dump(name: str, value) -> None:
    path = os.path.join(OUT, name)
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(value, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    print(f"  {name:24s} {os.path.getsize(path):8d} B")


def plain(value):
    """set/tuple → list，递归；供 JSON 化常量表。"""
    if isinstance(value, dict):
        if value and all(isinstance(k, (tuple, list)) for k in value):
            return [[list(k), plain(v)] for k, v in value.items()]
        return {str(k): plain(v) for k, v in value.items()}
    if isinstance(value, (set, frozenset)):
        return sorted(plain(v) for v in value)
    if isinstance(value, (list, tuple)):
        return [plain(v) for v in value]
    return value


class _Resolve(ast.NodeTransformer):
    """把已求值的模块级 Name 引用替换成字面量，使 [FIRE, AIR] 这类表也能机械取值。"""

    def __init__(self, known: dict) -> None:
        self.known = known

    def visit_Name(self, node: ast.Name):  # noqa: N802 (ast 命名)
        if node.id in self.known:
            return ast.copy_location(ast.Constant(value=self.known[node.id]), node)
        return node

    def visit_BinOp(self, node: ast.BinOp):  # noqa: N802 (ast 命名)
        if isinstance(node.op, ast.Mult):
            try:
                left = _literal(node.left, self.known)
                right = _literal(node.right, self.known)
            except (ValueError, SyntaxError):
                return node
            if isinstance(left, (list, tuple)) and isinstance(right, int):
                return ast.copy_location(ast.Constant(value=list(left) * right), node)
            if isinstance(right, (list, tuple)) and isinstance(left, int):
                return ast.copy_location(ast.Constant(value=list(right) * left), node)
        return node

    def visit_Call(self, node: ast.Call):  # noqa: N802 (ast 命名)
        fn = node.func.id if isinstance(node.func, ast.Name) else ""
        if fn in ("tuple", "list", "set", "frozenset") and len(node.args) == 1:
            inner = _literal(node.args[0], self.known)
            return ast.copy_location(ast.Constant(value=plain(inner)), node)
        return node


def _literal(node: ast.AST, known: dict):
    resolved = ast.fix_missing_locations(_Resolve(known).visit(ast.parse(ast.unparse(node), mode="eval")))
    return ast.literal_eval(resolved)


def consts(path: str, names, pre: dict | None = None) -> dict:
    """从 Python 源码以 ast 取模块级字面量常量（机械提取，不改写语义）。"""
    with open(path, encoding="utf-8") as f:
        tree = ast.parse(f.read(), filename=path)
    wanted = set(names)
    out = {}
    known = dict(pre or {})
    for node in tree.body:
        pairs = []
        if isinstance(node, ast.Assign):
            for t in node.targets:
                if isinstance(t, ast.Name):
                    pairs.append((t.id, node.value))
                elif isinstance(t, ast.Tuple) and isinstance(node.value, ast.Tuple):
                    for t2, v2 in zip(t.elts, node.value.elts):
                        if isinstance(t2, ast.Name):
                            pairs.append((t2.id, v2))
        elif isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name):
            if node.value is not None:
                pairs.append((node.target.id, node.value))
        for name, value in pairs:
            try:
                resolved = _literal(value, known)
            except (ValueError, SyntaxError):
                continue  # 非字面量（函数/导入等）：跳过，不影响被提取项
            known[name] = resolved
            if name in wanted:
                out[name] = resolved
    missing = wanted - set(out)
    if missing:
        raise SystemExit(f"常量缺失：{sorted(missing)}（{path}）")
    return out


def main() -> None:
    os.makedirs(OUT, exist_ok=True)
    print(f"src = {os.path.abspath(SRC)}")
    print(f"out = {os.path.abspath(OUT)}")

    # ── 16 图全字段（原样搬运，保留 JSON 内既有键序 = catalog() 的遍历序）──
    figs = load("figures.json")
    dump(
        "figures.json",
        {
            "schema": figs.get("schema"),
            "order": [int(k) for k in figs["figures"].keys()],
            "figures": figs["figures"],
        },
    )

    # ── 逐图 × 问题含义 ──
    fm = load("figure_meanings.json")
    dump("figure_meanings.json", {"topics": fm.get("topics"), "figures": fm["figures"]})

    # ── 希腊/希伯来名（correspondences.figure_alt_names）──
    dump(
        "names.json",
        {
            "greek": load("names_greek.json")["names"],
            "hebrew": load("names_hebrew.json")["names"],
        },
    )

    # ── 十二宫通义 + 问题类型→宫（correspondences.house_meaning/question_house）──
    hm = load("house_meanings.json")
    dump(
        "houses.json",
        {"houses": hm["houses"], "question_house": hm["question_house"]},
    )

    # ── 192 宫断语：只留 house_reading() 实际消费的 reading 文本 ──
    hr = load("house_readings.json")
    entries = sorted(
        (
            {"figure": e["figure"], "house": int(e["house"]), "reading": e["reading"]}
            for e in hr["entries"]
        ),
        key=lambda e: (e["house"], e["figure"]),
    )
    dump("house_readings.json", entries)

    # ── 流派 Profile（保留插入序：traditions[] 的输出顺序即其序）──
    prof = load("profiles.json")
    dump(
        "profiles.json",
        {
            "default": prof["default"],
            "profiles": [prof["profiles"][k] for k in prof["profiles"].keys()],
        },
    )

    # ── Ifá 主形对照（odu_of / marks_of 用）──
    ifa = load("ifa_odu.json")
    dump(
        "ifa_meji.json",
        [
            {
                "seniority": e["seniority"],
                "name": e["name"],
                "alt_name": e.get("alt_name"),
                "marks": e["marks"],
                "bits": e["bits"],
                "figure": e["figure"],
                "int": int(e["int"]),
            }
            for e in ifa["meji"]
        ],
    )

    # ── 东传叠加层 ──
    vd = load("vedic_overlay.json")
    dump("vedic.json", {"graha": vd["graha"], "bhava": vd["bhava"], "rashi": vd["rashi"]})

    # ── abjad 记数 ──
    ab = load("abjad.json")
    dump(
        "abjad.json",
        {
            "letters": ab["letters"],
            "ignore_chars": ab.get("ignore_chars", []),
            "ignore_words": ab.get("ignore_words", []),
        },
    )

    # ── 模块级常量表（ast 机械提取）──
    srv = consts(SRC_SRV, ["_QTYPES", "_SIGN_ZH", "_SEED_MAX"])
    house = consts(
        os.path.join(SRC, "house.py"),
        [
            "PLANET_FIGURES",
            "PLANET_ORDER",
            "SIGN_ORDER",
            "SIGN_ZH",
            "_GOLDEN_DAWN_HOUSES",
            "HOUSE_PLACEMENTS",
            "HOUSE_SYSTEMS",
            "ASC_SOURCES",
        ],
    )
    figures = consts(os.path.join(SRC, "figures.py"), ["ELEMENT_ROWS"])
    numbers = consts(os.path.join(SRC, "numbers.py"), ["NUMBER_SYSTEMS", "PLANET_NUMBER"])
    rnd = consts(
        os.path.join(SRC, "random_source.py"),
        ["CAST_METHODS", "MARK_STYLES", "MARK_STYLE_ALIASES"],
    )
    reading = consts(
        os.path.join(SRC, "reading.py"),
        pre={"FIRE": 3, "AIR": 2, "WATER": 1, "EARTH": 0},
        names=[
            "PAIRED_HOUSES",
            "_MALEFIC",
            "PARITY_SCOPES",
            "_UNIT",
            "_ANGULAR",
            "_TRIPLICITY",
            "_FORTUNATE_HOUSES",
            "_UNFORTUNATE_HOUSES",
            "_TRANSLATION_KNOWLEDGE",
            "_COURT_TABLE",
            "_JUDGE_SPECIAL",
            "_VALIDITY_BY_FIRST",
            "TENANCY_POSITION_ELEMENTS",
            "TENANCY_POSITION_LABELS",
            "_HOT",
            "_DRY",
            "_VIA_LINES",
            "_VIA_LINE_ZH",
            "_ELEMENT_DAUGHTER_INDEX",
            "_SUCCESS_TONE",
            "_TRIANGLE_GROUPS",
            "RECONCILER_PARITY_CODE",
        ],
    )
    tables = {
        "seed_max": srv["_SEED_MAX"],
        "qtypes": [list(x) for x in srv["_QTYPES"]],
        "sign_order": house["SIGN_ORDER"],
        "sign_zh": house["SIGN_ZH"],
        "srv_sign_zh": srv["_SIGN_ZH"],
        "planet_figures": house["PLANET_FIGURES"],
        "planet_order": house["PLANET_ORDER"],
        "golden_dawn_houses": house["_GOLDEN_DAWN_HOUSES"],
        "house_placements": house["HOUSE_PLACEMENTS"],
        "house_systems": house["HOUSE_SYSTEMS"],
        "asc_sources": house["ASC_SOURCES"],
        "element_rows": figures["ELEMENT_ROWS"],
        "number_systems": numbers["NUMBER_SYSTEMS"],
        "planet_number": numbers["PLANET_NUMBER"],
        "cast_methods": rnd["CAST_METHODS"],
        "mark_styles": rnd["MARK_STYLES"],
        "mark_style_aliases": rnd["MARK_STYLE_ALIASES"],
        "paired_houses": [list(x) for x in reading["PAIRED_HOUSES"]],
        "malefic": reading["_MALEFIC"],
        "parity_scopes": reading["PARITY_SCOPES"],
        "unit": reading["_UNIT"],
        "angular": reading["_ANGULAR"],
        "triplicity": reading["_TRIPLICITY"],
        "fortunate_houses": reading["_FORTUNATE_HOUSES"],
        "unfortunate_houses": reading["_UNFORTUNATE_HOUSES"],
        "translation_knowledge": reading["_TRANSLATION_KNOWLEDGE"],
        "court_table": reading["_COURT_TABLE"],
        "judge_special": reading["_JUDGE_SPECIAL"],
        "validity_by_first": reading["_VALIDITY_BY_FIRST"],
        "tenancy_position_elements": reading["TENANCY_POSITION_ELEMENTS"],
        "tenancy_position_labels": reading["TENANCY_POSITION_LABELS"],
        "hot": reading["_HOT"],
        "dry": reading["_DRY"],
        "via_lines": reading["_VIA_LINES"],
        "via_line_zh": reading["_VIA_LINE_ZH"],
        "element_daughter_index": reading["_ELEMENT_DAUGHTER_INDEX"],
        "success_tone": reading["_SUCCESS_TONE"],
        "triangle_groups": [list(x) for x in reading["_TRIANGLE_GROUPS"]],
        "reconciler_parity_code": reading["RECONCILER_PARITY_CODE"],
    }
    dump("tables.json", plain(tables))
    print("done")


if __name__ == "__main__":
    main()
