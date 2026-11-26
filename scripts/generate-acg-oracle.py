"""占星地图 / ACG 线数据金标生成 —— 执行**未改动**的原版后端 Python 引擎。

原版链路: astrostudysrv AcgController#/location/acg → AstroHelper.getAcg → astropy/astrostudy/acg/ACGraph.py
（flatlib + Swiss Ephemeris）。本脚本直接 import 该文件（不复制、不修改），按不同出生时刻 /
经纬度 / 黄道制批量 compute()，落盘为 web/tests/fixtures/acg-original-source-oracle.json 的
acgBackend 段（由 scripts/generate-acg-oracle.cjs 调用并合并）。

用法: python scripts/generate-acg-oracle.py <astropyRoot> <outJson>

铁律: 本脚本只搬运原版引擎的真实返回值；不重算、不近似、不填补任何缺失字段。
"""

import hashlib
import json
import math
import sys
import os
import time

LAT_STEP_NOTE = "0.5°"          # 原版 ACG_LAT_STEP，供采样点解释
SAMPLE_STEP = 8                 # 每 8 个原始点取 1（=4° 纬度），另含首末点；完整曲线另存 sha256

MOMENTS = [
    ("1900/01/01", "00:00:00", "+00:00"),
    ("1926/11/23", "05:40:00", "+08:00"),
    ("1949/10/01", "15:00:00", "+08:00"),
    ("1969/07/20", "20:17:40", "-04:00"),
    ("1970/01/01", "00:00:00", "+00:00"),
    ("1987/06/15", "12:34:56", "+08:00"),
    ("1999/12/31", "23:59:59", "+09:00"),
    ("2000/02/29", "00:30:00", "+05:30"),
    ("2004/05/04", "11:11:11", "+12:00"),
    ("2020/04/23", "06:00:00", "-11:00"),
    ("2026/07/18", "08:20:00", "+08:00"),
    ("2031/12/31", "23:45:00", "+14:00"),
]

LOCATIONS = [
    ("39n54", "116e24"),   # 北京
    ("64n09", "21w56"),    # 雷克雅未克
    ("33s55", "18e25"),    # 开普敦
    ("33s52", "151e12"),   # 悉尼
    ("00s13", "78w30"),    # 基多
    ("69n39", "18e57"),    # 特罗姆瑟（高纬：升落曲线截断）
]

# 「黄道制 / 口径」变体（原版 /location/acg 的参数，逐档轮换到每个经纬度上）。
EXTRA_VARIANTS = [
    {},
    {"coord": "helio"},
    {"horizon": "apparent"},
    {"hsys": "whole", "cuspLines": "1"},
    {"harmonic": "5"},
    {"draconic": "mean"},
]


def norm_deg(v):
    return ((v + 180.0) % 360.0 + 360.0) % 360.0 - 180.0


def sha256_text(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def sample_curve(arr):
    """采样登记：完整曲线的 sha256（保留 6 位）+ 每 SAMPLE_STEP 点（4 位）+ 首末点。"""
    n = len(arr)
    dense = json.dumps([[round(p["lat"], 6), round(p["lon"], 6)] for p in arr], separators=(",", ":"))
    if n == 0:
        return {"n": 0, "step": SAMPLE_STEP, "sha": sha256_text(dense), "pts": []}
    idxs = list(range(0, n, SAMPLE_STEP))
    if idxs[-1] != n - 1:
        idxs.append(n - 1)
    flat = []
    for i in idxs:
        flat.append(round(arr[i]["lat"], 4))
        flat.append(round(arr[i]["lon"], 4))
    return {"n": n, "step": SAMPLE_STEP, "sha": sha256_text(dense), "pts": flat}


def full_curve(arr):
    return [{"lat": round(p["lat"], 6), "lon": round(p["lon"], 6)} for p in arr]


def compact_case(params, result, extra):
    planets = {}
    for pid, p in result["planets"].items():
        lines = p.get("lines") or {}
        mc = (lines.get("mc") or {}).get("lon")
        ic = (lines.get("ic") or {}).get("lon")
        planets[pid] = {
            "ra": round(p["ra"], 6) if isinstance(p["ra"], (int, float)) else p["ra"],
            "decl": round(p["decl"], 6) if isinstance(p["decl"], (int, float)) else p["decl"],
            "lon": round(p["lon"], 6) if isinstance(p["lon"], (int, float)) else p["lon"],
            "lat": round(p["lat"], 6) if isinstance(p["lat"], (int, float)) else p["lat"],
            "sidLon": (round(p["sidLon"], 4) if isinstance(p.get("sidLon"), (int, float)) else None),
            "oob": bool(p.get("oob")),
            "lines": {
                "mc": {"lon": round(mc, 6) if isinstance(mc, (int, float)) else None},
                "ic": {"lon": round(ic, 6) if isinstance(ic, (int, float)) else None},
                "asc": sample_curve(lines.get("asc") or []),
                "desc": sample_curve(lines.get("desc") or []),
            },
        }
    meta = result["meta"]
    return {
        "input": params,
        "variant": extra,
        "meta": {
            "gmst": meta["gmst"],
            "obliquity": meta["obliquity"],
            "jd": meta["jd"],
            "birth": meta["birth"],
            "mode": meta["mode"],
            "coord": meta["coord"],
            "posType": meta["posType"],
            "horizon": meta["horizon"],
            "lsMode": meta["lsMode"],
            "geodetic": meta["geodetic"],
            "geodeticVar": meta["geodeticVar"],
            "nodeType": meta["nodeType"],
            "lilithType": meta["lilithType"],
            "draconic": meta["draconic"],
            "harmonic": meta["harmonic"],
            "ayanamsa": meta["ayanamsa"],
            "ayanVal": meta["ayanVal"],
            "relMode": meta["relMode"],
        },
        "planets": planets,
        "geo": {
            k: [{"lat": round(p["lat"], 4), "lon": round(p["lon"], 4)} for p in (result["geo"][k] or [])]
            for k in ("equator", "ecliptic", "tropicN", "tropicS")
        },
        "paransCount": len(result.get("parans") or []),
    }


def full_case(params, result):
    planets = {}
    for pid, p in result["planets"].items():
        lines = p.get("lines") or {}
        planets[pid] = {
            "ra": p["ra"],
            "decl": p["decl"],
            "lon": p["lon"],
            "lat": p["lat"],
            "sidLon": p.get("sidLon"),
            "oob": bool(p.get("oob")),
            "zenith": p.get("zenith"),
            "lines": {
                "mc": lines.get("mc"),
                "ic": lines.get("ic"),
                "asc": full_curve(lines.get("asc") or []),
                "desc": full_curve(lines.get("desc") or []),
                "ls": full_curve(lines.get("ls") or []),
                "ep": lines.get("ep"),
                "wp": lines.get("wp"),
                "geodetic": lines.get("geodetic"),
            },
        }
    return {
        "input": params,
        "data": {
            "meta": result["meta"],
            "planets": planets,
            "geo": result["geo"],
            "parans": [
                {"a": q["a"], "b": q["b"], "lat": round(q["lat"], 4),
                 "aEvent": q.get("aEvent"), "bEvent": q.get("bEvent"), "type": q.get("type")}
                for q in (result.get("parans") or [])
            ],
            "midpoints": [
                {
                    "a": m.get("a"), "b": m.get("b"), "deg": m.get("deg"),
                    "lon": round(m["lon"], 4) if isinstance(m.get("lon"), (int, float)) else None,
                    "ic": {"lon": round(m["ic"]["lon"], 4)} if isinstance((m.get("ic") or {}).get("lon"), (int, float)) else None,
                    "asc": sample_curve(m.get("asc") or []),
                    "desc": sample_curve(m.get("desc") or []),
                }
                for m in (result.get("midpoints") or [])
            ],
        },
    }


def main():
    if len(sys.argv) != 3:
        print(__doc__)
        return 2
    astropy_root, out_path = sys.argv[1], sys.argv[2]
    acg_file = os.path.join(astropy_root, "astrostudy", "acg", "ACGraph.py")
    if not os.path.isfile(acg_file):
        raise SystemExit("原版 ACGraph.py 未找到: " + acg_file)
    engine_sha = sha256_text(open(acg_file, "rb").read().decode("utf-8"))

    sys.path.insert(0, astropy_root)
    from astrostudy.acg.ACGraph import ACGraph  # noqa: E402
    import swisseph  # noqa: E402

    cases = []
    full = []
    t0 = time.time()
    index = 0
    for mi, (date, time_, zone) in enumerate(MOMENTS):
        for li, (lat, lon) in enumerate(LOCATIONS):
            for variant_name, extra in (("base", {}), ("zodiac", {"mode": "zodiac"}), ("extra", EXTRA_VARIANTS[(mi + li) % len(EXTRA_VARIANTS)])):
                params = {"date": date, "time": time_, "zone": zone, "lat": lat, "lon": lon}
                params.update(extra)
                result = ACGraph(params).compute()
                cases.append(compact_case(params, result, {"name": variant_name, **extra}))
                # 完整盘：第一组 base 与 zodiac 各留一份，供面板渲染完整升落曲线/交映
                if (mi == 5 and li == 0 and variant_name in ("base", "zodiac")) or (mi == 0 and li == 5 and variant_name == "extra"):
                    full.append(full_case(params, result))
                index += 1

    payload = {
        "engine": {
            "source": "astropy/astrostudy/acg/ACGraph.py",
            "sha256": engine_sha,
            "module": "astrostudy.acg.ACGraph",
            "entry": "ACGraph(params).compute()",
            "backendRoute": "/location/acg → AcgController.chart() → AstroHelper.getAcg → websrv/webacgsrv.py AcgSrv.acg",
            "deps": "flatlib + Swiss Ephemeris (swisseph %s)" % getattr(swisseph, "version", "?"),
            "python": sys.version.split()[0],
        },
        "note": "ACG 行星线（上升/下降/天顶/天底 四线、地理参考线）由原版后端计算；本仓未移植该引擎，移动端面板 fail-closed 显式「未取数」。",
        "latStep": LAT_STEP_NOTE,
        "sampleStep": SAMPLE_STEP,
        "caseCount": len(cases),
        "caseRule": "12 出生时刻 × 6 经纬度 × {base, zodiac, extra 轮换(日心/视地平/宫尖线/谐波/龙黄道)} = 216",
        "cases": cases,
        "full": full,
    }
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, ensure_ascii=False, separators=(",", ":"))
    print("[acg-oracle][py] %d 组（完整盘 %d）→ %s（%.1fs, %.1fMB）" % (
        len(cases), len(full), out_path, time.time() - t0, os.path.getsize(out_path) / 1048576.0))
    return 0


if __name__ == "__main__":
    sys.exit(main())
