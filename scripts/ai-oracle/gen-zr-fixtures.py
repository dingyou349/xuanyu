# -*- coding: utf-8 -*-
"""
生成「黄道星释（Zodiacal Releasing）」AI 快照的**输入 fixture** —— 直接执行星阙原版
`astropy/astrostudy/zreleasing.py` 的 `compute()`，产出真实的后端 `/predict/zr` 数据结构
（`[{sign, level, date, days, sublevel:[…], truncated?}]`）。

用法（仓库根）：
    python scripts/ai-oracle/gen-zr-fixtures.py

定位：本脚本**只产输入**（真实的原版 zr 期表）；**期望值**由
`scripts/ai-oracle/gen-zr-oracle.mjs` 执行原版前端 `components/astro/AstroZR.js` 的
逐字节抽取段得到 —— 输入与期望分别来自原版两端，互不自证。

体积约定（重要）：
  * `chartObj` **只存一份**（顶层 `chartObj`；7 个用例只在 opts/startSign 上有别）。
  * 期表按 `(起始星座, stopLevelIdx)` **去重**存进顶层 `lists`，用例以 `listRef` 引用。
  * 序列化为最小化 JSON：depth-3 期表约 1.6 万节点，缩进会膨胀 8 倍以上。
"""
import hashlib
import json
import os
import sys

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
REF_ROOT = os.path.join(
    REPO,
    "Horosa-Web-App-comprehensively-improved-Windows",
    "local",
    "workspace",
    "Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c",
)
ASTROPY = os.path.join(REF_ROOT, "astropy")
ZRELEASING = os.path.join(ASTROPY, "astrostudy", "zreleasing.py")
OUT = os.path.join(REPO, "web", "tests", "fixtures", "ai-zr-fixtures.json")

if not os.path.isfile(ZRELEASING):
    sys.exit("找不到原版 zreleasing.py：%s" % ZRELEASING)

sys.path.insert(0, ASTROPY)
from flatlib.datetime import Datetime  # noqa: E402
from astrostudy import zreleasing  # noqa: E402


def sha256_upper(path):
    with open(path, "rb") as handle:
        return hashlib.sha256(handle.read()).hexdigest().upper()


class _Chart(object):
    def __init__(self, dt):
        self.date = dt


class _PerChart(object):
    """原版 `compute(perchart, …)` 只读 `perchart.chart.date` 与 `perchart.zone`。"""

    def __init__(self, dt, zone):
        self.chart = _Chart(dt)
        self.zone = zone


BIRTH = "1990/04/12"
BIRTH_TIME = "08:30:00"
ZONE = "+08:00"
LON = 116.4
LAT = 39.9
FROZEN_NOW = "2026-10-18T12:00:00"

# 前端盘面（仅快照 [起盘信息]/[星盘信息] 段与 startSign 解析需要；数值取真实出生盘口径）
CHART_OBJ_BASE = {
    "params": {
        "birth": "%s %s" % (BIRTH.replace("/", "-"), BIRTH_TIME),
        "date": BIRTH.replace("/", "-"),
        "time": BIRTH_TIME,
        "zone": ZONE,
        "lon": LON,
        "lat": LAT,
        "hsys": 1,
        "zodiacal": 0,
        "tradition": "tropical",
    },
    "chart": {
        "dayofweek": "星期四",
        "isDiurnal": True,
        "zodiacal": "Tropical",
        "hsys": "Alcabitus",
        "nongli": {"birth": "1990-04-12 08:18:22"},
        "date": {},
        "objects": [
            {"id": "Sun", "sign": "Aries", "lon": 22.34},
            {"id": "Moon", "sign": "Scorpio", "lon": 218.11},
            {"id": "Asc", "sign": "Cancer", "lon": 96.5},
        ],
        "angles": [
            {"id": "Asc", "sign": "Cancer", "lon": 96.5},
            {"id": "MC", "sign": "Pisces", "lon": 342.7},
        ],
    },
    # 原版 chartObj 的 lots 在**顶层**（AstroHelper.getObject 读 chartObj.lots + chartObj.chart.objects）
    "lots": [
        {"id": "Pars Fortuna", "sign": "Leo", "lon": 128.9},
        {"id": "Pars Spirit", "sign": "Scorpio", "lon": 212.4},
    ],
}

# 用例定义：(key, startSign, stopLevelIdx, opts, note)
# stopLevelIdx 只取「该 aiMode 打印到的那一层」——原版 `zrNatalParamsStandalone` 恒传 3，
# 但 L1 全列 / L2 / L3 档打印的节点分别只需 depth 0 / 1 / 2；本仓取数层仍恒请求 3（见移植件 R7），
# 该请求值由 web/tests/ai-snapshot-zr.test.ts 的取数器断言，故此处在 fixture 侧按「打印所需最小深度」造数。
CASES = [
    (
        "zr_l1_all_fortuna",
        "Leo",
        0,
        {"basePoint": "Pars Fortuna", "aiMode": "l1_all", "aiL1Idx": 0, "aiL2Idx": 0, "aiL3Idx": 0},
        "默认档：福点(Leo)起、L1 全列（原版 ZR_DEFAULT_OPTS 同值）",
    ),
    (
        "zr_l2_in_l1",
        "Leo",
        1,
        {"basePoint": "Pars Fortuna", "aiMode": "l2_in_l1", "aiL1Idx": 1, "aiL2Idx": 0, "aiL3Idx": 0},
        "第 2 个 L1 下的全部 L2",
    ),
    (
        "zr_l3_in_l2",
        "Leo",
        2,
        {"basePoint": "Pars Fortuna", "aiMode": "l3_in_l2", "aiL1Idx": 1, "aiL2Idx": 2, "aiL3Idx": 0},
        "第 2 个 L1 的第 3 个 L2 下的全部 L3",
    ),
    (
        "zr_l4_in_l3",
        "Leo",
        3,
        {"basePoint": "Pars Fortuna", "aiMode": "l4_in_l3", "aiL1Idx": 1, "aiL2Idx": 2, "aiL3Idx": 3},
        "L4 全列（含 truncated 截断标）",
    ),
    (
        "zr_base_spirit",
        "Scorpio",
        0,
        {"basePoint": "Pars Spirit", "aiMode": "l1_all", "aiL1Idx": 0, "aiL2Idx": 0, "aiL3Idx": 0},
        "精神点起（startSign 由盘面 lot 解析得到 Scorpio）",
    ),
    (
        "zr_base_sign",
        "Aries",
        0,
        {"basePoint": "Aries", "aiMode": "l1_all", "aiL1Idx": 0, "aiL2Idx": 0, "aiL3Idx": 0},
        "基点直接选星座（Aries）——不查盘面天体",
    ),
    (
        "zr_mode_fallback",
        "Leo",
        0,
        {"basePoint": "Pars Fortuna", "aiMode": "no-such-mode", "aiL1Idx": "x", "aiL2Idx": None, "aiL3Idx": -5},
        "坏 aiMode / 坏下标 → 回落 l1_all + 0（原版 ZR_DEFAULT_OPTS 回退语义）",
    ),
]


def main():
    dt = Datetime(BIRTH, BIRTH_TIME, ZONE)
    jd = float(dt.jd)

    chart_obj = json.loads(json.dumps(CHART_OBJ_BASE))
    chart_obj["chart"]["date"] = {
        "date": {"jdn": int(dt.jd + 0.5)},
        "time": {"value": 8.5},
        "utcoffset": {"value": 8.0},
        "jd": jd,
    }

    lists = {}
    cases = {}
    for key, start_sign, stop_level, opts, note in CASES:
        list_ref = "%s/%d" % (start_sign, stop_level)
        if list_ref not in lists:
            lists[list_ref] = zreleasing.compute(_PerChart(dt, ZONE), start_sign, stop_level)
        cases[key] = {
            "note": note,
            "opts": opts,
            "startSign": start_sign,
            "stopLevelIdx": stop_level,
            "listRef": list_ref,
        }

    payload = {
        "_comment": (
            "黄道星释 AI 快照输入 fixture：lists 由原版 astropy/astrostudy/zreleasing.py 的 compute() "
            "真实执行产出（本文件由 scripts/ai-oracle/gen-zr-fixtures.py 生成）；chartObj 为**单一共享**盘面输入，"
            "其 chart.date.jd = 该出生时刻的真实儒略日；各用例只在 opts/startSign/stopLevelIdx 上有别，"
            "期表按 (起始星座, stopLevelIdx) 去重存于 lists、用例以 listRef 引用。"
            "期望值见 ai-zr-oracle.json（不含 fixture 副本，按 key 关联）。"
            "序列化为最小化 JSON（depth-3 期表约 1.6 万节点，缩进会膨胀 8 倍以上）。"
        ),
        "frozenNow": FROZEN_NOW,
        "_source": {
            "generator": "scripts/ai-oracle/gen-zr-fixtures.py",
            "python": "%s %s" % (sys.version.split()[0], sys.implementation.name),
            "files": [
                {"file": "astropy/astrostudy/zreleasing.py", "sha256": sha256_upper(ZRELEASING)},
            ],
            "birth": "%s %s %s" % (BIRTH, BIRTH_TIME, ZONE),
            "natalJd": jd,
            "depthNote": "期表深度按各档「打印所需最小层级」造数；本仓取数层恒请求 stopLevelIdx=3（移植件 R7），"
                         "该请求值由 web/tests/ai-snapshot-zr.test.ts 的取数器断言。",
        },
        "chartObj": chart_obj,
        "lists": lists,
        "cases": cases,
    }

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8", newline="\n") as handle:
        json.dump(payload, handle, ensure_ascii=False, separators=(",", ":"))
        handle.write("\n")
    print("fixture 写入 %s (%.1f KB)" % (os.path.relpath(OUT, REPO), os.path.getsize(OUT) / 1024.0))
    for list_ref, rows in lists.items():
        depth = []
        node = rows
        while node:
            depth.append(len(node))
            node = node[0].get("sublevel") or []
        print("  list %-12s L1=%-2d 层级规模=%s" % (list_ref, len(rows), depth))
    for key, case in cases.items():
        print("  case %-18s start=%-8s stop=%d → %s" % (key, case["startSign"], case["stopLevelIdx"], case["listRef"]))


if __name__ == "__main__":
    main()
