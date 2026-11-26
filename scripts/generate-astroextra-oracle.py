"""astroextra 端点金标生成 —— 直接执行**未改动**的原版后端 Python 引擎。

原版链路: astrostudysrv AstroExtraController#/astroextra/analysis → astropy/astrostudy/astroextra.py
          AstroExtraController#/astroextra/ephemeris → 同文件 build_ephemeris()
（flatlib-ctrad2 + Swiss Ephemeris）。本脚本直接 import 该文件（不复制、不修改），按多组输入批量
调用 analyze_chart() / build_ephemeris()，落盘为
  web/tests/fixtures/astroextra-original-source-oracle.json
  web/src-tauri/test-data/astroextra-original-source-oracle.json （供 include_str!）

用法: python scripts/generate-astroextra-oracle.py <astropyRoot> <outJson>

铁律: 本脚本只搬运原版引擎的真实返回值；不重算、不近似、不填补任何缺失字段。
数值一律 round(_, 9)（f64 有效精度以内，供 Rust 侧按位数取容差）。
"""
import hashlib
import json
import math
import os
import sys
import time

ROUND_DIGITS = 9


def rnd(value):
    """递归搬运：float 保留 9 位（f64 有效位数内无损比对），其余原样。"""
    if isinstance(value, float):
        if not math.isfinite(value):
            return None
        return round(value, ROUND_DIGITS)
    if isinstance(value, dict):
        return {str(k): rnd(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [rnd(v) for v in value]
    if isinstance(value, (str, int, bool)) or value is None:
        return value
    raise TypeError("非 JSON 搬运值: %r" % (value,))


# ── analyze_chart 用例（/astroextra/analysis）──────────────────────────────────────
# 出生盘多组输入：普通盘 / 不同宫制 / 南半球 / 高纬 / 恒星轨变体 / 界系变体 / 恒星黄道 /
# 传统集 / 古典口径（voidClassical）/ 行星时制式三档 / 数值化经纬（移动端 chart.params 形态）。
ANALYSIS_BASE = [
    ("1987/06/15", "12:34:56", "+08:00", "39n54", "116e24", 0),
    ("2000/01/01", "00:00:00", "+00:00", "51n30", "0w07", 0),
    ("1900/01/01", "00:00:00", "+00:00", "39n54", "116e24", 3),
    ("2024/02/29", "23:59:59", "+09:00", "35s41", "139e41", 1),
    ("1969/07/20", "20:17:40", "-04:00", "41n23", "81w42", 0),
    ("1776/07/04", "12:00:00", "-05:00", "39n57", "75w09", 0),
    ("2010/12/21", "06:00:00", "-11:00", "33s52", "151e12", 0),
    ("1999/12/31", "23:45:00", "-12:00", "64n09", "21w56", 0),
    ("2026/07/18", "08:20:00", "+08:00", "1n17", "103e51", 0),
    ("1931/09/18", "10:11:12", "+08:00", "31n14", "121e28", 0),
]

ANALYSIS_VARIANTS = [
    ("base", {}),
    ("fixedStarOrb2p5", {"fixedStarOrb": 2.5}),
    ("byMagnitude", {"fixedStarOrbMode": "byMagnitude"}),
    ("starOrb3", {"starOrb": 3.0}),
    ("orbsScale", {"orbs": {"Sun": 12.0, "Moon": 10.0}, "orbScale": 0.5}),
    ("placidusHsys3", {"hsys": 3}),
    ("wholeSignHsys0", {"hsys": 0}),
    ("fortunaWhole24", {"hsys": 24}),
    ("tradition", {"tradition": True}),
    ("siderealLahiri", {"zodiacal": 1}),
    ("termsPtolemy", {"termsVariant": 1}),
    ("termsLilly", {"termsVariant": 2}),
    ("voidClassical", {"voidClassical": "1"}),
    ("hourUnequal", {"planetaryHourMethod": "unequal"}),
    ("hourEqual24", {"planetaryHourMethod": "equal24"}),
    ("numericGeo", {"lat": 39.9, "lon": 116.4}),
    ("lotReversalOff", {"lotReversal": 0}),
    ("topoMoon", {"topocentricMoon": 1}),
]

# ── build_ephemeris 用例（/astroextra/ephemeris）──────────────────────────────────
EPHEMERIS_CASES = [
    ("range2m", {
        "date": "1987/06/15", "time": "12:34:56", "zone": "+08:00", "lat": "39n54", "lon": "116e24",
        "startDate": "2024/01/01", "endDate": "2024/03/01",
        "startTime": "00:00:00", "endTime": "23:59:59",
    }),
    ("singleDay", {
        "date": "1987/06/15", "time": "12:34:56", "zone": "+08:00", "lat": "39n54", "lon": "116e24",
        "startDate": "2024/05/05", "endDate": "2024/05/05",
    }),
    ("dateOnlyFallback", {
        "date": "1987/06/15", "time": "12:34:56", "zone": "+08:00", "lat": "39n54", "lon": "116e24",
        "startDate": "2011/11/11",
    }),
    ("eclipseSyzygy", {
        "date": "1987/06/15", "time": "12:34:56", "zone": "+08:00", "lat": "39n54", "lon": "116e24",
        "startDate": "2024/03/20", "endDate": "2024/04/25",
        "startTime": "00:00:00", "endTime": "23:59:59", "eclipseTimeMode": "syzygy",
    }),
    ("subsetNoTransits", {
        "date": "1987/06/15", "time": "12:34:56", "zone": "+08:00", "lat": "39n54", "lon": "116e24",
        "startDate": "2024/01/01", "endDate": "2024/02/01",
        "planets": ["Sun", "Moon", "Mercury"],
        "includeTransits": False,
    }),
    ("subsetWithTransits", {
        "date": "1987/06/15", "time": "12:34:56", "zone": "+08:00", "lat": "39n54", "lon": "116e24",
        "startDate": "2023/06/01", "endDate": "2023/07/15",
        "planets": ["Sun", "Moon", "Mars", "Jupiter"],
        "natalPoints": ["Sun", "Mars", "Asc"], "aspects": [0, 90, 180],
    }),
    ("dailyTruncated400d", {
        "date": "1987/06/15", "time": "12:34:56", "zone": "+08:00", "lat": "39n54", "lon": "116e24",
        "startDate": "2024/01/01", "endDate": "2025/02/04",
        "planets": ["Sun", "Moon", "Saturn"], "includeTransits": False,
    }),
    ("southHighLatitude", {
        "date": "2010/12/21", "time": "06:00:00", "zone": "-11:00", "lat": "69s39", "lon": "18e57",
        "startDate": "2024/06/01", "endDate": "2024/06/20",
        "planets": ["Sun", "Moon", "Venus"], "includeTransits": False,
    }),
]


def round_trip(value):
    """先 ROUND_DIGITS 搬运、再 JSON 校验（拒绝 NaN/Inf 与非 JSON 类型）。"""
    transported = rnd(value)
    json.dumps(transported, ensure_ascii=False)
    return transported


def main():
    if len(sys.argv) != 3:
        print(__doc__)
        return 2
    astropy_root, out_path = sys.argv[1], sys.argv[2]
    engine_file = os.path.join(astropy_root, "astrostudy", "astroextra.py")
    if not os.path.isfile(engine_file):
        raise SystemExit("原版 astroextra.py 未找到: " + engine_file)
    engine_sha = hashlib.sha256(open(engine_file, "rb").read()).hexdigest()

    sys.path.insert(0, astropy_root)
    from astrostudy import astroextra  # noqa: E402
    import swisseph  # noqa: E402

    t0 = time.time()
    # 全交叉：10 出生时刻 × 18 口径变体（+2 南盘专例）—— 每档口径都在每个基准盘上验证，
    # 避免「变体只碰巧命中友好基准」的假覆盖。
    analysis_cases = []
    for base_index, (date, time_, zone, lat, lon, hsys) in enumerate(ANALYSIS_BASE):
        for variant_name, extra in ANALYSIS_VARIANTS:
            params = {"date": date, "time": time_, "zone": zone, "lat": lat, "lon": lon, "hsys": hsys}
            params.update(extra)
            result = astroextra.analyze_chart(params)
            analysis_cases.append({
                "input": params,
                "variant": variant_name,
                "data": round_trip(result),
            })

    # 南盘（southchart：对象/宫位/恒星 +180 的原版分支）单独补例，确保轮换必覆盖。
    for variant_name, base, extra in [
        ("southChart", ("2010/12/21", "06:00:00", "-11:00", "33s52", "151e12", 0), {"southchart": True}),
        ("southChartNorth", ("1987/06/15", "12:34:56", "+08:00", "39n54", "116e24", 0), {"southchart": True}),
    ]:
        date, time_, zone, lat, lon, hsys = base
        params = {"date": date, "time": time_, "zone": zone, "lat": lat, "lon": lon, "hsys": hsys}
        params.update(extra)
        result = astroextra.analyze_chart(params)
        analysis_cases.append({
            "input": params,
            "variant": variant_name,
            "data": round_trip(result),
        })

    ephemeris_cases = []
    for name, params in EPHEMERIS_CASES:
        result = astroextra.build_ephemeris(params)
        ephemeris_cases.append({
            "input": params,
            "variant": name,
            "data": round_trip(result),
        })

    payload = {
        "engine": {
            "source": "astropy/astrostudy/astroextra.py",
            "sha256": engine_sha,
            "module": "astrostudy.astroextra",
            "entry": "analyze_chart(params) / build_ephemeris(params)",
            "backendRoute": "/astroextra/analysis · /astroextra/ephemeris → "
                            "AstroExtraController → websrv/webastroextrasrv.py AstroExtraSrv",
            "deps": "flatlib-ctrad2 + Swiss Ephemeris (swisseph %s)" % getattr(swisseph, "version", "?"),
            "python": sys.version.split()[0],
        },
        "note": "astroextra 两个端点（analysis/ephemeris）由原版 astroextra.py 直执行产出；"
                "Rust 移植见 web/src-tauri/src/astroextra_engine.rs，逐例逐字段比对见 astroextra_goldens.rs。",
        "roundDigits": ROUND_DIGITS,
        "analysis": {
            "caseRule": "10 出生时刻 × 18 口径变体（恒星轨/宫制/恒星黄道/传统集/界系/行星时制/数值经纬/南盘…）+ 2 南盘专例",
            "caseCount": len(analysis_cases),
            "cases": analysis_cases,
        },
        "ephemeris": {
            "caseRule": "8 组区间（2 月/单日/仅 startDate/日月食 syzygy/子集无行运/子集行运/370 日截断/南半球高纬）",
            "caseCount": len(ephemeris_cases),
            "cases": ephemeris_cases,
        },
    }
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, ensure_ascii=False, separators=(",", ":"))
    print("[astroextra-oracle][py] analysis %d 例 + ephemeris %d 例 → %s（%.1fs, %.1fMB）" % (
        len(analysis_cases), len(ephemeris_cases), out_path,
        time.time() - t0, os.path.getsize(out_path) / 1048576.0))
    return 0


if __name__ == "__main__":
    sys.exit(main())
