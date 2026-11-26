"""ACG 口径族交叉验证样本生成 —— 直接执行**未改动**的原版后端 Python 引擎。

与 scripts/generate-acg-oracle.py 同法（同一未改动源、同一环境），但**不生成冻结金标 fixture**：
本脚本产出 web/src-tauri/src/acg_extra_families_oracle.json，只覆盖金标 216 例未含的口径族
（vibration/cuspLines/stars/ccg/relMode/lots/ayanamsa/posType/coord/nodeType/lilithType/lsMode/
midpointMode/geodetic/asteroids/harmonic/draconic/mode/horizon/pointReport/findMundaneEvent），
为 Rust 侧 acg_extra_family_goldens.rs 的逐路径比对提供真值来源。

用法: python scripts/generate-acg-extra-oracle.py <astropyRoot> <outJson>

铁律: 只搬运原版引擎真实返回值；不重算、不近似、不填补任何缺失字段。
"""
import hashlib
import json
import os
import sys

astropy_root, out_path = sys.argv[1], sys.argv[2]
sys.path.insert(0, astropy_root)
from astrostudy.acg.ACGraph import ACGraph, findMundaneEvent  # noqa: E402
import swisseph  # noqa: E402

BASE = {"date": "1900/01/01", "time": "00:00:00", "zone": "+00:00", "lat": "39n54", "lon": "116e24"}
REL = {"relDate": "1987/06/15", "relTime": "12:34:56", "relZone": "+08:00", "relLat": "39n54", "relLon": "116e24"}

CORE_NUMS = [
    "meta.gmst", "meta.jd", "meta.obliquity",
    "planets.Sun.lon", "planets.Sun.lines.mc.lon", "planets.Sun.lines.ic.lon",
    "planets.Sun.lines.asc.0.lon", "planets.Sun.lines.asc.@n", "planets.Sun.lines.desc.0.lon",
    "planets.Moon.lines.mc.lon", "planets.Pluto.lines.mc.lon", "planets.Pluto.lon",
    "planets.Sun.lines.ep.lon", "planets.Sun.lines.wp.lon",
    "planets.Sun.lines.antiscia.antiscion.lon", "planets.Sun.lines.antiscia.contra.deg",
    "planets.Sun.lines.geodetic.mc.lon", "planets.Sun.lines.lsAz.az", "planets.Sun.lines.lsAz.alt",
    "planets.Sun.lines.aspects.0.lon", "planets.Sun.lines.aspects.9.lon",
    "planets.Sun.zenith.lat", "planets.Sun.zenith.lon",
    "planets.Purple Clouds.lon", "planets.Dark Moon.lon", "planets.North Node.lat",
    "crossings.@n", "parans.@n", "midpoints.@n", "midpoints.0.deg", "midpoints.0.lon",
    "geo.ecliptic.@n", "planets.Sun.lines.aspects.@n",
]
CORE_COUNTS = ["planets.Sun.lines.vertex.@n", "planets.Sun.lines.antivertex.@n"]
CORE_STRS = ["meta.mode", "meta.coord", "meta.posType", "meta.horizon", "meta.geodetic",
             "meta.geodeticVar", "meta.nodeType", "meta.lilithType", "meta.draconic",
             "meta.harmonic", "meta.vibration"]
CORE_BOOLS = ["lots.day"]

FOCUS = {
    "vibration": {
        "nums": ["planets.Sun.lines.vibration.5.0.deg", "planets.Sun.lines.vibration.5.0.mc.lon",
                 "planets.Sun.lines.vibration.7.3.deg", "planets.Sun.lines.vibration.9.8.lon",
                 "planets.Sun.lines.vibration.5.@n", "planets.Sun.lines.vibration.7.@n",
                 "planets.Sun.lines.vibration.9.@n"],
        "strs": ["meta.vibration"], "bools": ["meta.vibration"],
    },
    "cusp": {
        "nums": ["planets.Sun.lines.cusps.2.@n", "planets.Sun.lines.cusps.2.0.lon",
                 "planets.Sun.lines.cusps.3.@n", "planets.Sun.lines.cusps.5.@n",
                 "planets.Sun.lines.cusps.6.@n", "planets.Sun.lines.cusps.8.@n",
                 "planets.Sun.lines.cusps.9.@n", "planets.Sun.lines.cusps.11.@n",
                 "planets.Sun.lines.cusps.12.@n"],
    },
    "stars": {
        "nums": ["stars.@n", "stars.0.lon", "stars.0.ra", "stars.0.lines.mc.lon",
                 "stars.17.lines.ic.lon", "starParans.@n", "starParans.0.lat"],
        "strs": ["starParans.0.star"],
    },
    "ccg": {
        "nums": ["ccg.jd", "ccg.jdProgressed", "ccg.planets.Sun.lon", "ccg.planets.Sun.lines.mc.lon",
                 "ccg.planets.Pluto.lon"],
        "strs": ["ccg.mix", "ccg.date", "ccg.time", "ccg.planets.Pluto.kind"],
    },
    "rel": {
        "nums": ["second.meta.gmst", "second.planets.Sun.lines.mc.lon", "second.relCrossings.@n",
                 "second.relParans.@n", "second.relCrossings.0.lat", "second.relParans.0.lat",
                 "meta.davison.lat", "meta.davison.lon"],
        "strs": ["meta.relMode", "meta.davison.date", "meta.davison.time"],
        "present": ["second", "meta.davison"],
    },
    "lots": {
        "nums": ["lots.fortune.deg", "lots.fortune.mc.lon", "lots.fortune.ic.lon",
                 "lots.fortune.asc.0.lon", "lots.spirit.deg", "lots.spirit.mc.lon",
                 "lots.classical.eros.deg", "lots.classical.eros.mc.lon",
                 "lots.classical.victory.deg", "lots.classical.necessity.mc.lon",
                 "lots.custom.deg", "lots.custom.mc.lon"],
        "strs": ["lots.custom.formula"],
        "present": ["lots.classical", "lots.custom"],
    },
    "ayanamsa": {
        "nums": ["meta.ayanVal", "planets.Sun.sidLon", "planets.Moon.lon"],
        "strs": ["meta.ayanamsa", "meta.ayanLabel"],
    },
    "posType": {
        "nums": ["planets.Sun.j2000Lon", "planets.Pluto.j2000Lon", "planets.Sun.lon"],
    },
    "nodeType": {"nums": ["planets.North Node.lon", "planets.South Node.lat", "planets.South Node.lon"]},
    "lilith": {
        "nums": ["planets.Dark Moon.lon", "planets.Dark Moon.lines.mc.lon",
                 "planets.Dark Moon.lines.asc.0.lon"],
    },
    "ls": {"nums": ["planets.Sun.lines.ls.@n", "planets.Sun.lines.ls.0.lat", "planets.Sun.lines.ls.60.lon"]},
    "midpoint": {
        "nums": ["midpoints.0.lon", "midpoints.0.ic.lon", "midpoints.0.asc.0.lon",
                 "midpoints.0.asc.@n"],
        "strs": ["meta.midpointMode"],
    },
    "geodetic": {"nums": ["planets.Sun.lines.geodetic.mc.lon", "planets.Sun.lines.geodetic.ic.lon"]},
    "asteroids": {
        "nums": ["planets.Ceres.lon", "planets.Ceres.lines.mc.lon", "planets.Vesta.lon"],
        "present": ["planets.Ceres", "planets.Vesta", "planets.Eris"],
    },
    "harmonic": {"nums": ["planets.Sun.lon", "planets.Sun.lines.mc.lon", "planets.Pluto.lon"]},
    "draconic": {"nums": ["planets.Sun.lon", "planets.Sun.lines.mc.lon", "planets.Pluto.lon"]},
    "helio": {"nums": ["planets.Sun.lon", "planets.Chiron.lon", "planets.Pluto.lon"],
              "present": ["planets.Moon", "planets.Chiron"]},
    "zodiac": {"nums": ["planets.Moon.lon", "planets.Moon.lines.mc.lon",
                        "planets.Moon.lines.asc.0.lon", "planets.Pluto.lon"]},
    "horizon": {"nums": ["planets.Sun.lines.asc.0.lon", "planets.Sun.lines.asc.10.lon",
                         "planets.Moon.lines.asc.0.lon"]},
    "topo": {"nums": ["planets.Moon.lon", "planets.Moon.lines.mc.lon"]},
    "plain": {},
}

CASES = [
    ("base", {}, "plain"),
    ("vibration", {"vibration": "1"}, "vibration"),
    ("cusp-whole", {"cuspLines": "1", "hsys": "whole"}, "cusp"),
    ("cusp-placidus", {"cuspLines": "1", "hsys": "placidus"}, "cusp"),
    ("stars", {"stars": "1"}, "stars"),
    ("ccg-mixed", {"ccgDate": "2026/07/18", "ccgTime": "08:20:00", "ccgMix": "mixed"}, "ccg"),
    ("ccg-progressed", {"ccgDate": "2026/07/18", "ccgTime": "08:20:00", "ccgMix": "progressed"}, "ccg"),
    ("ccg-transit", {"ccgDate": "2026/07/18", "ccgTime": "08:20:00", "ccgMix": "transit"}, "ccg"),
    ("rel-davison", {"relMode": "davison", **REL}, "rel"),
    ("rel-composite", {"relMode": "composite", **REL}, "rel"),
    ("rel-synastry", {"relMode": "synastry", **REL}, "rel"),
    ("lots-custom", {"lotsCustom": "sun,moon,asc,sect"}, "lots"),
    ("lots-default", {}, "lots"),
    ("ayanamsa-lahiri", {"ayanamsa": "lahiri"}, "ayanamsa"),
    ("ayanamsa-kp", {"ayanamsa": "kp"}, "ayanamsa"),
    ("posType-true", {"posType": "true"}, "plain"),
    ("posType-j2000", {"posType": "j2000"}, "posType"),
    ("coord-topo", {"coord": "topo"}, "topo"),
    ("nodeType-true", {"nodeType": "true"}, "nodeType"),
    ("lilith-true", {"lilithType": "true"}, "lilith"),
    ("lilith-intp", {"lilithType": "intp"}, "lilith"),
    ("lilith-body", {"lilithType": "body"}, "lilith"),
    ("ls-rhumb", {"lsMode": "rhumb"}, "ls"),
    ("midpoint-mundo", {"midpointMode": "mundo"}, "midpoint"),
    ("geodetic-ra-johndro", {"geodeticVar": "ra", "geodetic": "johndro"}, "geodetic"),
    ("geodetic-zero", {"geodeticZero": "-30"}, "geodetic"),
    ("asteroids", {"asteroids": "1"}, "asteroids"),
    ("harmonic-9", {"harmonic": "9"}, "harmonic"),
    ("draconic-true", {"draconic": "true"}, "draconic"),
    ("draconic-harmonic", {"draconic": "mean", "harmonic": "7"}, "draconic"),
    ("coord-helio", {"coord": "helio"}, "helio"),
    ("mode-zodiac", {"mode": "zodiac"}, "zodiac"),
    ("horizon-apparent", {"horizon": "apparent"}, "horizon"),
    ("hsys-placidus-nocusp", {"hsys": "placidus"}, "plain"),
]

PRESENT_PATHS = ["planets.Eris", "planets.Ceres", "stars", "starParans", "ccg", "second",
                 "meta.davison", "planets.Sun.lines.cusps", "planets.Sun.lines.vibration",
                 "lots.classical", "lots.custom", "planets.Moon", "planets.Chiron"]


def at(obj, path):
    cur = obj
    try:
        for part in path.split("."):
            if part == "@n":
                cur = len(cur) if isinstance(cur, list) else None
            elif isinstance(cur, list):
                cur = cur[int(part)]
            elif isinstance(cur, dict):
                cur = cur.get(part)
            else:
                return None
            if cur is None:
                return None
    except (IndexError, KeyError, ValueError, TypeError):
        return None
    return cur


out_cases = []
for name, extra, focus_key in CASES:
    params = dict(BASE)
    params.update(extra)
    result = ACGraph(params).compute()
    focus = FOCUS[focus_key]
    nums, strs, bools, counts, present = {}, {}, {}, {}, {}
    for path in CORE_NUMS + focus.get("nums", []):
        value = at(result, path)
        if isinstance(value, (int, float)) and not isinstance(value, bool):
            nums[path] = value
    for path in CORE_COUNTS + focus.get("counts", []):
        value = at(result, path)
        if isinstance(value, int):
            nums[path] = value
    for path in CORE_STRS + focus.get("strs", []):
        value = at(result, path)
        if isinstance(value, str):
            strs[path] = value
    for path in CORE_BOOLS + focus.get("bools", []):
        value = at(result, path)
        if isinstance(value, bool):
            bools[path] = value
    for path in PRESENT_PATHS:
        present[path] = at(result, path) is not None
    out_cases.append({"name": name, "params": params, "nums": nums, "strs": strs,
                      "bools": bools, "counts": counts, "present": present})

POINT_REPORTS = [
    ("beijing", BASE, 39.9, 116.4, 2.0, "whole"),
    ("tromso", BASE, 69.65, 18.95, 3.0, "placidus"),
    ("lahiri", dict(BASE, ayanamsa="lahiri"), -33.87, 151.2, 2.0, "whole"),
]
points = []
for name, params, lat, lon, orb, hsys in POINT_REPORTS:
    result = ACGraph(params).pointReport(lat, lon, orb, hsys)
    hits = result["hits"]
    nums = {
        "relocAngles.MC": result["relocAngles"]["MC"],
        "relocAngles.Asc": result["relocAngles"]["Asc"],
        "sensitive.vertex": result["sensitive"].get("vertex"),
        "sensitive.eastpoint": result["sensitive"].get("eastpoint"),
        "sensitive.polarasc": result["sensitive"].get("polarasc"),
        "sensitive.antiscia_mc": result["sensitive"].get("antiscia_mc"),
        "hits.0.orb": hits[0]["orb"] if hits else None,
        "ayanVal": result.get("ayanVal"),
    }
    strs = {
        "hsys": result["hsys"],
        "hits.0.planet": hits[0]["planet"] if hits else None,
        "hits.0.angle": hits[0]["angle"] if hits else None,
    }
    points.append({
        "name": name, "params": params, "lat": lat, "lon": lon, "orb": orb, "hsys": hsys,
        "nums": {k: v for k, v in nums.items() if isinstance(v, (int, float)) and not isinstance(v, bool)},
        "strs": {k: v for k, v in strs.items() if isinstance(v, str)},
        "counts": {"hits.@n": len(hits), "cusps.@n": len(result["cusps"]) if result["cusps"] else 0},
    })

MUNDANE = [
    ("aries_ingress", "next", 2461041.5), ("aries_ingress", "prev", 2461041.5),
    ("cancer_ingress", "next", 2461041.5), ("cancer_ingress", "prev", 2461041.5),
    ("libra_ingress", "next", 2461041.5), ("libra_ingress", "prev", 2461041.5),
    ("capricorn_ingress", "next", 2461041.5), ("capricorn_ingress", "prev", 2461041.5),
    ("newmoon", "next", 2461041.5), ("newmoon", "prev", 2461041.5),
    ("fullmoon", "next", 2461041.5), ("fullmoon", "prev", 2461041.5),
    ("solar_eclipse", "next", 2461041.5), ("solar_eclipse", "prev", 2461041.5),
    ("lunar_eclipse", "next", 2461041.5), ("lunar_eclipse", "prev", 2461041.5),
]
mundane = [{"kind": kind, "direction": direction, "jdFrom": jd_from,
            "jd": findMundaneEvent(kind, jd_from, direction)}
           for kind, direction, jd_from in MUNDANE]

with open(os.path.join(astropy_root, "astrostudy/acg/ACGraph.py"), "rb") as fh:
    engine_sha = hashlib.sha256(fh.read()).hexdigest()

# 路径表 + 索引化数值（缩短体积；值保留 10 位小数，远超比对容差）
paths = []
path_index = {}


def idx(path):
    if path not in path_index:
        path_index[path] = len(paths)
        paths.append(path)
    return path_index[path]


def compact_nums(nums):
    out = []
    for path in sorted(nums):
        value = nums[path]
        if isinstance(value, bool):
            continue
        out.append([idx(path), round(value, 10) if isinstance(value, float) else value])
    return out


compact_cases = []
for case in out_cases:
    compact_cases.append({
        "name": case["name"], "params": case["params"],
        "nums": compact_nums(case["nums"]),
        "strs": [[idx(k), v] for k, v in sorted(case["strs"].items())],
        "counts": [[idx(k), v] for k, v in sorted(case["counts"].items())],
        "bools": [[idx(k), v] for k, v in sorted(case["bools"].items())],
        "present": [[idx(k), v] for k, v in sorted(case["present"].items())],
    })
compact_points = []
for entry in points:
    compact_points.append({
        "name": entry["name"], "params": entry["params"], "lat": entry["lat"],
        "lon": entry["lon"], "orb": entry["orb"], "hsys": entry["hsys"],
        "nums": [[idx(k), round(v, 10) if isinstance(v, float) else v] for k, v in sorted(entry["nums"].items())],
        "strs": [[idx(k), v] for k, v in sorted(entry["strs"].items())],
        "counts": [[idx(k), v] for k, v in sorted(entry["counts"].items())],
    })

payload = {
    "paths": paths,
    "provenance": {
        "engine": "astropy/astrostudy/acg/ACGraph.py",
        "sha256": engine_sha,
        "python": sys.version.split()[0],
        "swisseph": swisseph.version,
        "note": "直接执行未改动原版引擎的返回值搬运（覆盖金标 216 例未含的口径族）；未重算、未近似。",
    },
    "cases": compact_cases,
    "pointReports": compact_points,
    "mundane": mundane,
}
os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
with open(out_path, "w", encoding="utf-8") as fh:
    json.dump(payload, fh, ensure_ascii=False, separators=(",", ":"))
print("cases", len(out_cases), "points", len(points), "mundane", len(mundane),
      "bytes", os.path.getsize(out_path))
