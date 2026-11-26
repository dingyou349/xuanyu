"""Independent cold PerChart oracle for the complete 33 Greek/Arabic lots.

The original tree is read only. Wrappers only observe original constructor and
relocation phases; every calculation remains in the pinned original methods.
"""
import argparse
import copy
import hashlib
import itertools
import json
import math
from pathlib import Path
import random
import sys
import unicodedata

sys.dont_write_bytecode = True


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference-root", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--cold-only", action="store_true", help="Record actual PerChart requests; retain historical synthetic boundary oracle separately")
    args = parser.parse_args()
    reference, output = args.reference_root.resolve(), args.output.resolve()
    if output.exists():
        raise SystemExit("Output must be new; historical source recordings are immutable")
    if output.is_relative_to(reference):
        raise SystemExit("Output must be outside the read-only reference")
    sys.path[:0] = [str(reference / "astropy"), str(reference / "flatlib-ctrad2")]
    from astrostudy.perchart import PerChart, push_classical_request, pop_classical_request, _optional_float
    from flatlib import const, utils
    from flatlib.chart import Chart
    from flatlib.object import GenericObject, House
    from flatlib.lists import ObjectList, HouseList
    from flatlib.tools import arabicparts as ap
    import swisseph

    def point(obj):
        keys = ("id", "type", "lon", "lat", "ra", "decl", "sign", "signlon", "size", "hsys")
        return {key: getattr(obj, key) for key in keys if hasattr(obj, key)}

    def snapshot(chart):
        helpers = {"Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Syzygy", "Pars Fortuna"}
        return {"objects": sorted((point(o) for o in chart.objects if o.id in helpers), key=lambda o: o["lon"]),
                "angles": sorted((point(o) for o in chart.angles), key=lambda o: o["lon"]),
                "houses": sorted((point(o) for o in chart.houses), key=lambda o: o["lon"]),
                "geo": {"lat": chart.pos.lat, "lon": chart.pos.lon}}

    chart_init = Chart.__init__
    topo_method = PerChart._applyTopoMoon
    variant_method = PerChart._applyLotVariants

    def observed_init(chart, *args, **kwargs):
        chart_init(chart, *args, **kwargs)
        chart._lots_initial = snapshot(chart)
        chart._lots_initial_day = chart.isDiurnal()
        chart._lots_initial_parts = [{"id": p.id, "house": getattr(p, "house", None)} for p in chart.pars]

    def observed_topo(per):
        per.chart._lots_before_topo = snapshot(per.chart)
        topo_method(per)
        per.chart._lots_after_topo = snapshot(per.chart)

    def observed_variants(per):
        per.chart._lots_formula = snapshot(per.chart)
        variant_method(per)

    Chart.__init__ = observed_init
    PerChart._applyTopoMoon = observed_topo
    PerChart._applyLotVariants = observed_variants
    cases, rejected = [], []
    base = {"date": "2000/01/01", "time": "12:34:57", "zone": "+08:00",
            "lat": "26n04", "lon": "119e19", "hsys": 3,
            "objlists": ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Syzygy", "Pars Fortuna"]}

    def add(label, changes):
        params = dict(base, **changes)
        swisseph.close()
        token = push_classical_request(params)
        try:
            per = PerChart(copy.deepcopy(params))
            chart = snapshot(per.chart)
            chart["_lotsInitialChart"] = per.chart._lots_initial
            chart["_lotsTopoChart"] = per.chart._lots_formula
            cases.append({"id": label, "params": params, "chart": chart,
                          "isDiurnal": per.isDiurnal,
                          "initialIsDiurnal": per.chart._lots_initial_day,
                          "initialParts": per.chart._lots_initial_parts,
                          "beforeTopo": {"houses": per.chart._lots_before_topo["houses"]},
                          "expected": [copy.deepcopy(p.__dict__) for p in per.getPars(per.chart)]})
        except Exception as error:
            rejected.append({"id": label, "params": params,
                             "sourceException": type(error).__name__, "message": str(error)})
        finally:
            pop_classical_request(token)

    for time in ("00:34:57", "12:34:57"):
        tag = time[:2]
        add("default-" + tag, {"time": time})
        # Every joint branch of the six independent post-construction switches.
        for bits in itertools.product((0, 1), repeat=6):
            doc, fortune, hermetic, eros, father, projection = bits
            add("matrix-" + tag + "-" + "".join(map(str, bits)), {
                "time": time, "lotsDocReverse": doc, "lotReversal": fortune,
                "hermeticLotsReversal": hermetic, "erosConstruction": "valens" if eros else "paulus",
                "lotFatherCombustAlt": father, "underBeamsOrb": 180,
                "lotProjection": "sign" if projection else "degree"})
        for key, values in {
            "lotsDocReverse": [None, False, True, "true", "True", "false", "1", 1.0, "TRUE", 2],
            "lotReversal": [None, False, True, "false", "False", "0", 0.0, "FALSE", 2],
            "hermeticLotsReversal": [None, False, True, "false", "False", "0", 0.0, "FALSE", 2],
            "lotFatherCombustAlt": [None, False, True, "true", "True", "1", 1.0, "TRUE", 2],
            "lotFortuneVariant": [None, "standard", "moonAboveNight", "bogus"],
            "underBeamsOrb": [None, "", "bad", 0, 17, "17", 180, -5, "1_80", "١٨٠", "１８０",
                              " \t+1.8e2\n", "1__80", "1_8.0_0E1", "1_8.0_0e+1", "0xB4", "1e_2",
                              "+inf", "Infinity", "inF", "nan", "NaN", "1e9999", "\u001c180", "²"],
        }.items():
            for index, value in enumerate(values):
                add(f"parse-{tag}-{key}-{index}", {"time": time, key: value,
                    "lotFatherCombustAlt": value if key == "lotFatherCombustAlt" else 1})
        for hsys in range(25):
            add(f"house-{tag}-{hsys}", {"time": time, "hsys": hsys})
        for hsys, advance in itertools.product((0, 3, 8, 24), (0, 1, 3, 5, "3", "bad")):
            add(f"advance-{tag}-{hsys}-{advance}", {"time": time, "hsys": hsys, "houseCuspAdvance": advance})
        for hsys, sect, topo, projection in itertools.product((0, 3, 8, 24), ("geo", "ptolemy5", "apparent"), (0, 1), ("degree", "sign")):
            add(f"context-{tag}-{hsys}-{sect}-{topo}-{projection}", {"time": time, "hsys": hsys,
                "sectBuffer": sect, "topocentricMoon": topo, "lotProjection": projection,
                "lotFortuneVariant": "moonAboveNight", "erosConstruction": "valens",
                "hermeticLotsReversal": 0, "lotsDocReverse": 1})

    for value in (False, True, None, 0, 1):
        add("needpars-key-" + str(value), {"needpars": value})
    # Force actual sect flips around sunrise/sunset, not merely parameter names.
    for time, sect, topo, hsys, projection in itertools.product(
        ("06:40:00", "06:50:00", "06:55:00", "07:00:00", "17:00:00", "17:15:00", "17:20:00", "17:25:00"),
        ("geo", "ptolemy5", "apparent"), (0, 1), (3, 24), ("degree", "sign")
    ):
        add(f"horizon-{time}-{sect}-{topo}-{hsys}-{projection}", {"time": time,
            "sectBuffer": sect, "topocentricMoon": topo, "hsys": hsys, "lotProjection": projection,
            "hermeticLotsReversal": 0, "erosConstruction": "valens", "lotFatherCombustAlt": 1,
            "underBeamsOrb": 180, "lotFortuneVariant": "moonAboveNight", "lotsDocReverse": 1})
    for latitude in (-79.0, 79.0):
        for hsys in (0, 3, 24):
            add(f"polar-{latitude}-{hsys}", {"lat": latitude, "lon": 30, "hsys": hsys,
                "sectBuffer": "apparent", "topocentricMoon": 1, "lotProjection": "sign", "erosConstruction": "valens"})
    for index, selected in enumerate(([], ["Mercury"], ["Sun", "Moon", "Mars", "Jupiter", "Saturn", "Syzygy"],
                                     ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"],
                                     ["Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Syzygy", "Pars Fortuna"])):
        add(f"selected-{index}", {"objlists": selected})
    add("no-selected-fortuna-bypasses-post-variants", {"objlists": base["objlists"][:-1],
        "lotProjection": "sign", "hermeticLotsReversal": 0, "erosConstruction": "valens",
        "lotFatherCombustAlt": 1, "underBeamsOrb": 180, "lotsDocReverse": 1})
    add("hidden-moon-helper", {"objlists": [p for p in base["objlists"] if p != "Moon"], "topocentricMoon": 1})
    add("hidden-both-luminary-helpers", {"objlists": [p for p in base["objlists"] if p not in ("Sun", "Moon")],
        "topocentricMoon": 1, "lotProjection": "sign", "lotFortuneVariant": "moonAboveNight"})
    rng = random.Random(0x4C4F5453)
    for index in range(50):
        add(f"random-{index}", {"date": f"{rng.randrange(1850, 2250)}/07/13",
            "time": f"{rng.randrange(24):02d}:{rng.randrange(60):02d}:{rng.randrange(60):02d}",
            "lat": rng.uniform(-66, 66), "lon": rng.uniform(-179, 179), "zone": "+00:00",
            "hsys": index % 25, "zodiacal": index % 2,
            "siderealAyanamsa": ("lahiri", "raman", "true_citra")[index % 3],
            "southchart": index % 5 == 1, "topocentricMoon": index % 3 == 2,
            "lotsDocReverse": index % 3 == 1, "lotFortuneVariant": "moonAboveNight",
            "lotReversal": index % 4 != 0, "hermeticLotsReversal": index % 3,
            "erosConstruction": "valens" if index % 3 else "paulus",
            "lotFatherCombustAlt": index % 2, "underBeamsOrb": 180 if index % 4 else 17,
            "lotProjection": "sign" if index % 2 else "degree", "houseCuspAdvance": (0, 1, 3, 5)[index % 4]})

    # Independent original functions on boundary charts, without replacing any formula.
    boundaries = []
    from types import SimpleNamespace
    for index in range(0 if args.cold_only else 240):
        chart = Chart.__new__(Chart)
        chart.pos = SimpleNamespace(lat=(-65.0, 0.0, 65.0)[index % 3], lon=119.0)
        angle_lons = {"Asc": (index % 12) * 30 + (0, 1e-9, 29.999999999)[index % 3],
                      "MC": (index * 71.371) % 360}
        angle_lons.update(Desc=(angle_lons["Asc"] + 180) % 360, IC=(angle_lons["MC"] + 180) % 360)
        chart.angles = ObjectList([])
        for pid, lon in angle_lons.items():
            obj = GenericObject(); obj.id = pid; obj.relocate(lon)
            obj.ra, obj.decl = utils.eqCoords(lon, 0)
            chart.angles.add(obj)
        chart.objects = ObjectList([])
        for pindex, pid in enumerate(base["objlists"]):
            obj = GenericObject(); obj.id = pid
            lon = ((index + pindex * 3) % 12) * 30 + (0, 1e-9, 29.999999999, 15)[(index + pindex) % 4]
            obj.relocate(lon)
            obj.ra, obj.decl = utils.eqCoords(lon, 0)
            chart.objects.add(obj)
        chart.houses = HouseList([])
        for number in range(1, 13):
            house = House(); house.id = f"House{number}"; house.relocate((number - 1) * 30)
            house.hsys = "Whole Sign" if index % 2 else "Placidus"
            chart.houses.add(house)
        params = {"lotsDocReverse": index % 2, "lotReversal": index % 3 != 0,
                  "hermeticLotsReversal": index % 3, "erosConstruction": "valens" if index % 4 else "paulus",
                  "lotFatherCombustAlt": 1, "underBeamsOrb": (0, 17, 180)[index % 3],
                  "lotProjection": "sign" if index % 2 else "degree", "houseCuspAdvance": (0, 1, 3, 5)[index % 4]}
        token = push_classical_request(params)
        try:
            raw = snapshot(chart)
            chart.pars = ObjectList([ap.getPart(pid, chart) for pid in ap.LIST_PARS])
            day = chart.isDiurnal()
            father_distance = abs(((chart.getObject("Saturn").lon - chart.getObject("Sun").lon + 180) % 360) - 180)
            # Float-neighbour threshold probes distinguish strict < from <=.
            params["underBeamsOrb"] = (math.nextafter(father_distance, -math.inf), father_distance,
                                        math.nextafter(father_distance, math.inf))[index % 3]
            per = PerChart.__new__(PerChart)
            per.chart = chart; per.data = params; per.isDiurnal = day
            per._sunPosBeams = params["underBeamsOrb"]
            variant_method(per)
            final = snapshot(chart)
            final["_lotsInitialChart"] = raw
            final["_lotsTopoChart"] = raw
            boundaries.append({"id": f"boundary-{index}", "params": params, "chart": final,
                               "isDiurnal": day, "expected": [copy.deepcopy(p.__dict__) for p in chart.pars]})
        finally:
            pop_classical_request(token)

    paths = ["astropy/astrostudy/perchart.py", "flatlib-ctrad2/flatlib/tools/arabicparts.py",
             "flatlib-ctrad2/flatlib/chart.py", "flatlib-ctrad2/flatlib/object.py", "flatlib-ctrad2/flatlib/lists.py",
             "flatlib-ctrad2/flatlib/dignities/essential.py", "flatlib-ctrad2/flatlib/dignities/tables.py",
             "flatlib-ctrad2/flatlib/utils.py", "flatlib-ctrad2/flatlib/angle.py", "flatlib-ctrad2/flatlib/const.py",
             "flatlib-ctrad2/flatlib/ephem/tools.py"]
    float_inputs = [None, "", True, False, [], {}, 0, -0.0, 1.0, -180, "1_80", "1_8.0_0e+1",
                    "1__80", "_180", "180_", "1e_2", "1_e2", "1e+_2", "0xB4", "²", "1.2.3",
                    "nan", "NaN", "-nAn", "+inf", "Infinity", "-inF", "-INFINITY", "1e9999", "-1e9999",
                    "0_0", ".1", "-.1", "1.", "1e-4000", "4.9406564584124654e-324", "1e-323"]
    digit_zeros = [cp for cp in range(0x110000) if unicodedata.category(chr(cp)) == "Nd"
                   and unicodedata.decimal(chr(cp)) == 0]
    for zero in digit_zeros:
        for number in ("180", "+1_8.0_0e+1", "-0.05", ".125", "1e-323"):
            float_inputs.append("".join(chr(zero + int(ch)) if ch.isascii() and ch.isdigit() else ch for ch in number))
    for cp in list(range(33)) + [0x85, 0xa0, 0x1680, *range(0x2000, 0x200c), 0x2028, 0x2029, 0x202f, 0x205f, 0x3000]:
        float_inputs.append(chr(cp) + "180" + chr(cp))
    float_parsing = []
    for raw in float_inputs:
        value = _optional_float(raw)
        kind = "none" if value is None else "nan" if math.isnan(value) else "positiveInf" if value == math.inf else "negativeInf" if value == -math.inf else "finite"
        float_parsing.append([raw, kind, value if kind == "finite" else None])
    result = {"generator": Path(__file__).name, "scope": "cold PerChart only; original synthetic formula boundary recordings retained independently" if args.cold_only else "cold PerChart and synthetic boundaries", "swissephVersion": swisseph.version,
              "referenceStateIsolation": "swisseph.close before every actual PerChart request",
              "lots": ap.LIST_PARS, "seed": 0x4C4F5453, "pythonUnicodeVersion": unicodedata.unidata_version,
              "sources": [{"file": p, "sha256": hashlib.sha256((reference / p).read_bytes()).hexdigest()} for p in paths],
              "cases": cases, "boundaryCases": boundaries, "rejectedCases": rejected, "floatParsing": float_parsing}
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes((json.dumps(result, ensure_ascii=False, indent=2, allow_nan=False) + "\n").encode("utf-8"))
    print(f"Generated {len(cases)} cold actual PerChart cases, {len(boundaries)} original-function boundary charts, {len(rejected)} source errors")


if __name__ == "__main__":
    main()
