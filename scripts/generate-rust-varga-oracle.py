"""Generate varga regression expectations by executing the read-only Python core.

This script writes only its requested output. Run with the reference Python
runtime (which provides pyswisseph), not a production backend subprocess.
"""
import argparse
import hashlib
import importlib.util
import json
import math
from pathlib import Path
import random
import sys
from types import SimpleNamespace
import unicodedata

sys.dont_write_bytecode = True


def load_module(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference-root", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    reference = args.reference_root.resolve()
    output = args.output.resolve()
    if output == reference or reference in output.parents:
        raise SystemExit("Oracle output must stay outside the read-only reference")
    sys.path.insert(0, str(reference / "flatlib-ctrad2"))
    sys.path.insert(0, str(reference / "astropy"))
    from flatlib import const, object as fobject
    from flatlib.lists import ObjectList
    from astrostudy.india import varga
    from astrostudy.india.jyotish_engine import JyotishEngine

    nadi_test_path = reference / "astropy/tests/test_india_nadi_d150.py"
    nadi_reference = load_module("varga_oracle_nadi_reference", nadi_test_path)
    rng = random.Random(0x150D60)
    variants = [None, "standard", "bogus", "", "parivritti", "kashinatha",
                "jagannatha", "somanatha", "parashara", "cyclic", "correct", "equal"]
    positions = []
    for cn in varga.VARGA_DEFINITIONS:
        lons = set()
        for sidx in range(12):
            boundaries = [sidx * 30.0 + i * (30.0 / cn) for i in range(cn + 1)]
            if cn == 30:
                boundaries += [sidx * 30.0 + d for d in (5, 10, 12, 18, 20, 25)]
            for lon in boundaries:
                lons.update((lon - 1e-9, lon, lon + 1e-9,
                             math.nextafter(lon, -math.inf),
                             math.nextafter(lon, math.inf)))
        lons.update((-1080.0, -360.0, -30.0, -0.0001, 0.00005,
                     29.999999999, 359.999999999, 360.0, 720.0))
        lons.update(rng.uniform(-1440, 1440) for _ in range(64))
        for lon in sorted(lons):
            # Exact expectations cover every legal variant, the standard alias,
            # wrong-chart variants, unknown variants, and the empty alias.
            positions.append([cn, lon, [varga.varga_position(lon, cn, v)
                                        for v in variants]])

    normalize_inputs = [None, "", "bad", "d9", "9.0", "9", "09", "+9", " 9 ",
                        "-9", "1_2", False, True, 0, -1, 150, 13, [], {},
                        9.9, 60.9, 24, "45", "_9", "9_", "9__0", "+_9", "²", "９.０"]
    # CPython int uses Unicode decimal digits, including mixed scripts.
    digit_zeros = [cp for cp in range(0x110000)
                   if unicodedata.category(chr(cp)) == "Nd" and unicodedata.decimal(chr(cp)) == 0]
    normalize_inputs.extend(chr(cp + 9) for cp in digit_zeros)
    normalize_inputs.extend(chr(cp + 2) + "_" + chr(cp + 4) for cp in digit_zeros)
    normalization = [[raw, varga.normalize_chartnum(raw)] for raw in normalize_inputs]
    map_inputs = [None, "", "not-json", [], {}, 2, False, "[]", "null",
                  {"2": "parivritti", "3": "standard", "24": "bogus", "x": "equal"},
                  '{"30":"equal","2":"kashinatha"}',
                  {"02": "parivritti", "+3": "somanatha", " 24 ": "correct", "30": "equal"},
                  {"2": "somanatha", "3": "kashinatha", "9": "parivritti", "150": "equal"},
                  {"2": None, "3": True, "24": 0, "30": ["equal"]},
                  '{"2":"kashinatha","02":"parivritti"}',
                  '{"02":"parivritti","2":"kashinatha"}',
                  {"٢": "kashinatha", "３": "somanatha"}, {"2": "Parivritti"}]
    variant_normalization = [[raw, varga.normalize_varga_variants(raw)] for raw in map_inputs]

    nature = []
    nadi = []
    for sidx in range(12):
        for segment in range(61):
            lon = sidx * 30.0 + segment * 0.5
            for probe in (lon - 1e-9, lon, lon + 1e-9):
                nature.append([probe, varga.shashtiamsa_nature(probe)])
        for segment in range(151):
            lon = sidx * 30.0 + segment * 0.2
            for probe in (lon - 1e-9, lon, lon + 1e-9,
                          math.nextafter(lon, -math.inf), math.nextafter(lon, math.inf)):
                plon = probe % 360.0
                psidx = int(plon // 30.0) % 12
                raw = min(int((plon % 30.0) / 0.2), 149)
                nadi.append([probe, {"nadiamsa": nadi_reference.nadiamsa(plon),
                                    "segment": raw + 1, "signIndex": psidx,
                                    "withinSignDeg": round(plon % 30.0, 4),
                                    "startLon": round(psidx * 30.0 + raw * 0.2, 4),
                                    "endLon": round(psidx * 30.0 + raw * 0.2 + 0.2, 4),
                                    "name": None}])
    for _ in range(256):
        probe = rng.uniform(-1440, 1440)
        nature.append([probe, varga.shashtiamsa_nature(probe)])
        plon = probe % 360.0
        psidx = int(plon // 30.0) % 12
        raw = min(int((plon % 30.0) / 0.2), 149)
        nadi.append([probe, {"nadiamsa": nadi_reference.nadiamsa(plon),
                            "segment": raw + 1, "signIndex": psidx,
                            "withinSignDeg": round(plon % 30.0, 4),
                            "startLon": round(psidx * 30.0 + raw * 0.2, 4),
                            "endLon": round(psidx * 30.0 + raw * 0.2 + 0.2, 4),
                            "name": None}])

    geometry = []
    # Minimal flatlib chart objects execute the actual apply_varga_chart, including
    # relocation and eqCoords; they avoid an unrelated ephemeris/kernel dependency.
    for cn in varga.VARGA_DEFINITIONS:
        for variant in variants:
            for house_code in (0, 5):
                asc_lon, mc_lon = 42.123456789, 315.23456789
                angles = ObjectList()
                for pid, lon in ((const.ASC, asc_lon), (const.MC, mc_lon),
                                 (const.DESC, asc_lon + 180), (const.IC, mc_lon + 180)):
                    point = fobject.GenericObject()
                    point.id = pid
                    point.relocate(lon)
                    angles.add(point)
                houses = ObjectList()
                for number in range(1, 13):
                    house = fobject.House()
                    house.id = "House" + str(number)
                    house.relocate((number - 1) * 30.0)
                    houses.add(house)
                objects, pars = ObjectList(), ObjectList()
                for target, pid, lon in ((objects, "Sun", 17.4167),
                                         (objects, "Moon", 47.4167),
                                         (pars, "Fortune", 355.0)):
                    point = fobject.GenericObject()
                    point.id = pid
                    point.relocate(lon)
                    target.add(point)
                chart = SimpleNamespace(getAngle=angles.get, houses=houses,
                                        objects=objects, pars=pars)
                kernel = SimpleNamespace(chart=chart, houseCode=house_code,
                                         house="Whole Sign", reinit=lambda: None)
                varga.apply_varga_chart(kernel, cn, variant)
                expected = {"asc": angles.get(const.ASC).lon, "mc": angles.get(const.MC).lon,
                            "desc": angles.get(const.DESC).lon, "ic": angles.get(const.IC).lon,
                            "vargaChart": kernel.vargaChart,
                            "engineVersion": kernel.vargaEngineVersion,
                            "objects": [point.lon for point in objects],
                            "pars": [point.lon for point in pars]}
                if cn != 1:
                    expected.update(cusps=[h.lon for h in houses],
                                    houseRa=[h.ra for h in houses],
                                    houseDecl=[h.decl for h in houses])
                geometry.append([cn, variant, house_code, asc_lon, mc_lon, expected])

    comparisons = []
    planet_ids = [const.SUN, const.MOON, const.MARS, const.MERCURY, const.JUPITER,
                  const.VENUS, const.SATURN, const.NORTH_NODE, const.SOUTH_NODE]
    for size in (0, 5, 9):
        input_objects = [{"id": pid, "lon": rng.uniform(-720, 720)} for pid in planet_ids[:size]]
        objects = ObjectList()
        for point in input_objects:
            obj = fobject.GenericObject()
            obj.id = point["id"]
            obj.lon = point["lon"]
            objects.add(obj)
        for raw in map_inputs:
            engine = SimpleNamespace(d1_chart=objects, varga_variant_map=varga.normalize_varga_variants(raw))
            expected = JyotishEngine.varga_variants(engine)
            if not expected.get("available"):
                raise RuntimeError(f"Source comparison card failed: {expected}")
            comparisons.append([input_objects, raw, expected])

    sources = [reference / "astropy/astrostudy/india/varga.py", nadi_test_path,
               reference / "astropy/astrostudy/india/jyotish_engine.py",
               reference / "astropy/astrostudy/india/nadi_names.py",
               reference / "flatlib-ctrad2/flatlib/utils.py"]
    result = {"generator": "generate-rust-varga-oracle.py", "seed": 0x150D60,
              "sources": [{"file": str(path.relative_to(reference)),
                           "sha256": hashlib.sha256(path.read_bytes()).hexdigest()} for path in sources],
        "supported": [dict({'chartnum': cn}, **definition) for cn, definition in varga.VARGA_DEFINITIONS.items()], "variants": variants,
              "normalization": normalization, "variantNormalization": variant_normalization,
              "positions": positions, "nature": nature, "nadi": nadi, "geometry": geometry,
              "comparisons": comparisons}
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Generated {len(positions)} position probes x {len(variants)} variants; "
          f"{len(nature)} D60; {len(nadi)} D150; {len(geometry)} chart applications; "
          f"{len(comparisons)} comparison cards")


if __name__ == "__main__":
    main()
