"""Read-only original-source oracle for India primitives and basic analyses.

Use the pinned Python runtime with -B. Production Rust never reads this oracle.
Chart inputs are real original IndiaChartKernel responses; synthetic boundary
cases call the same original analysis methods on controlled chart copies.
"""
import argparse
import copy
import hashlib
import json
import math
import os
from pathlib import Path
import random
import re
import sys

sys.dont_write_bytecode = True


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference-root", type=Path, required=True)
    parser.add_argument("--ephe-path", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    reference, output = args.reference_root.resolve(), args.output.resolve()
    if output.is_relative_to(reference):
        raise SystemExit("Oracle must stay outside the read-only reference")
    os.environ["HOROSA_SWISSEPH_PATH"] = str(args.ephe_path.resolve())
    os.environ["HOROSA_SWISSEPH_MODE"] = "SWIEPH"
    sys.path.insert(0, str(reference / "flatlib-ctrad2"))
    sys.path.insert(0, str(reference / "astropy"))
    import jsonpickle
    import swisseph as swiss
    from flatlib import const
    from flatlib.ephem import swe
    from astrostudy.india import primitives as primitive
    from astrostudy.india import jyotish_engine as source
    from astrostudy.india import arudha as arudha_source
    from astrostudy.india import nakshatra_data as nak_data
    from astrostudy.india.india_chart_kernel import IndiaChartKernel
    from astrostudy.india.varga import apply_varga_chart, normalize_varga_variants, VARGA_VARIANT_CHOICES
    try:
        from astrostudy.india.varga import get_supported_vargas
    except ImportError:
        from astrostudy.india.varga import VARGA_DEFINITIONS
        def get_supported_vargas():
            return [dict(row, chartnum=number) for number, row in VARGA_DEFINITIONS.items()]
    from astrostudy.india.shadbala_bphs import sodhana, trikona_sodhana, ekadhipatya_sodhana
    if swiss.version != "2.10.03":
        raise SystemExit(f"Expected Swiss 2.10.03, got {swiss.version}")
    swe.setPath(str(args.ephe_path.resolve()))

    def encode(value):
        return json.loads(jsonpickle.encode(value, unpicklable=False, make_refs=False))

    primitive_cases = []
    dignity_cases = []
    cases = []
    method_cases = []
    failures = []
    functions = {name: getattr(primitive, name) for name in dir(primitive) if callable(getattr(primitive, name))}
    functions.update({"sodhana": sodhana, "trikona_sodhana": trikona_sodhana, "ekadhipatya_sodhana": ekadhipatya_sodhana})
    functions.update({"arudha_pada": arudha_source._pada_from_signs, "argala_signs": arudha_source.argala_signs})

    def prim(name, *values):
        try:
            expected = functions[name](*values)
            # friend_signs is a mathematical set. Canonical zodiac ordering
            # here does not change the ordered rasi_drishti result.
            if isinstance(expected, set):
                expected = [sign for sign in primitive.SIGNS if sign in expected]
            primitive_cases.append({"name": name, "args": values, "expected": encode(expected)})
        except Exception as error:
            primitive_cases.append({"name": name, "args": values, "expectedError": type(error).__name__})

    signs = list(primitive.SIGNS)
    for sign in signs + ["unknown"]:
        for name in ("quality", "is_odd", "index_of", "rasi_drishti", "rudra_8th", "rudra_candidate_signs", "trishoola"):
            prim(name, sign)
        for offset in (-26, -13, 0, 1, 2, 5, 7, 9, 12, 13, 26):
            prim("offset_sign", sign, offset)
        for reverse in (False, True):
            prim("argala_signs", sign, reverse)
    for index in range(-26, 27):
        prim("sign_at", index)
    for left in signs:
        for right in signs:
            prim("house_distance", left, right)
            prim("rasi_aspects", left, right)
            prim("arudha_pada", left, right)

    ids = list(source.JYOTISH_PLANETS) + ["Uranus", "unknown"]
    for left in ids:
        for right in ids:
            prim("natural_relation", left, right)
            for distance in range(12):
                positions = {left: signs[0], right: signs[distance]}
                for name in ("tatkalika_relation", "compound_relation", "compound_friendly"):
                    prim(name, left, right, positions)
            for missing in ({}, {left: signs[0]}, {left: None, right: signs[1]}):
                for name in ("tatkalika_relation", "compound_relation", "compound_friendly"):
                    prim(name, left, right, missing)
    randomizer = random.Random(202610111)
    for _ in range(24):
        positions = {pid: randomizer.choice(signs) for pid in source.JYOTISH_PLANETS}
        for pid in ids:
            prim("friend_signs", pid, positions)
    for pid in ids:
        prim("friend_signs", pid, {})

    probes = [0.0, -0.0, -1e-14, -360.0, 360.0, 720.0, -720.0]
    for boundary in range(13):
        lon = 30.0 * boundary
        probes.extend([math.nextafter(lon, -math.inf), lon, math.nextafter(lon, math.inf)])
    probes.extend([randomizer.uniform(-720, 1080) for _ in range(36)])
    vargas = [row["chartnum"] for row in get_supported_vargas()] + [0, -7, 15, 150]
    for longitude in probes:
        prim("sign_of_lon", longitude)
        for varga in vargas:
            prim("varga_sign", longitude, varga)
            prim("is_vargottama", longitude, varga)
        for group in list(primitive.VARGA_GROUPS) + ["unknown"]:
            prim("varga_signs", longitude, group)

    for scheme in ("7", "8", 7, 8, 7.0, None, " 7 ", "bad"):
        for pattern in [dict.fromkeys(primitive.KARAKA_PLANETS, 15),
                        dict.fromkeys(primitive.KARAKA_PLANETS, 0),
                        {p: i * 30.0 + 0.12345 for i, p in enumerate(primitive.KARAKA_PLANETS)},
                        {p: (8 - i) * 4.321987654 for i, p in enumerate(primitive.KARAKA_PLANETS)},
                        {p: randomizer.uniform(-360, 720) for p in primitive.KARAKA_PLANETS}, {}]:
            prim("chara_karakas", pattern, scheme)
    for missing in primitive.KARAKA_PLANETS:
        prim("chara_karakas", {p: i * 30.0 + 7.98765 for i, p in enumerate(primitive.KARAKA_PLANETS) if p != missing})
    for pid in ids:
        for lon in [-1e-14, 0, 1e-14, 29.999999999999996, 30, 30.000000000000004, 359.987654321]:
            prim("_karaka_degree", pid, lon)
    for bad in ({"Sun": None}, {"Sun": "bad"}):
        prim("chara_karakas", bad)

    for group in list(primitive.VARGA_GROUPS) + ["unknown"]:
        for count in range(-2, 20):
            prim("amsa_name", group, count)
        members = list(primitive.VARGA_GROUPS.get(group, []))
        for count in range(len(members) + 1):
            prim("amsa_bala", members[:count] + members[:count] + [99, -1], group)
        for _ in range(24):
            prim("amsa_bala", randomizer.sample(list(range(1, 65)), 16), group)
    for pid in ids:
        for retrograde in (False, True):
            orb = primitive._COMBUST_ORB_RETRO.get(pid, primitive._COMBUST_ORB.get(pid, 1)) if retrograde else primitive._COMBUST_ORB.get(pid, 1)
            for sun in (0, 123.456789, 359.999999):
                for sep in (-orb, orb):
                    for value in (math.nextafter(sep, -math.inf), sep, math.nextafter(sep, math.inf)):
                        prim("is_combust", pid, sun + value, sun, retrograde)
    for sign in signs + ["unknown"]:
        for boundary in (-6, 0, 6, 12, 18, 24, 30, 36):
            for degree in (math.nextafter(boundary, -math.inf), boundary, math.nextafter(boundary, math.inf)):
                prim("baladi_avastha", sign, degree)
    for lon in [0, -1e-14, 360, nak_data.ABHIJIT_ENTRY["rangeStart"], nak_data.ABHIJIT_ENTRY["rangeEnd"]]:
        for probe in (math.nextafter(lon, -math.inf), lon, math.nextafter(lon, math.inf)):
            prim("is_abhijit", probe)
            for index in (0, 1, 21, 22, 23, 27):
                prim("nakshatra_number_28", probe, index)
    for _ in range(90):
        values = [randomizer.randint(0, 8) for _ in range(12)]
        occupied = randomizer.sample(list(range(12)), randomizer.randrange(13))
        for name in ("sodhana", "ekadhipatya_sodhana"):
            prim(name, values, occupied)
        prim("trikona_sodhana", values)

    shell = source.JyotishEngine.__new__(source.JyotishEngine)
    for pid in ids:
        for sign in signs:
            for boundary in (0, 1, 3, 4, 5, 6, 10, 11, 12, 15, 16, 20, 21, 27, 28, 30):
                for degree in (math.nextafter(boundary, -math.inf), boundary, math.nextafter(boundary, math.inf)):
                    dignity_cases.append({"id": pid, "sign": sign, "degree": degree,
                                          "expected": shell.dignity(pid, sign, degree)})

    method_map = [("panchanga", "panchanga"), ("nakshatras", "nakshatras"),
                  ("grahaDrishti", "graha_drishti"), ("nodeRasiDrishti", "node_rasi_drishti"),
                  ("ashtakavarga", "ashtakavarga"), ("jaimini", "jaimini"), ("arudha", "arudha"),
                  ("grahaYuddha", "graha_yuddha"), ("grahaMaitri", "graha_maitri")]
    base = {"date": "1987/09/04", "time": "23:48:51", "zone": "+05:30", "lat": 19.0760,
            "lon": 72.8777, "ad": 1, "indiaAyanamsa": "lahiri", "indiaHsys": 0, "nodeType": "mean"}

    def compact(kernel, data):
        response = encode(kernel.to_response(data))
        response["chart"] = {key: response["chart"][key] for key in ("objects", "date", "geo", "sunrise")}
        return {"params": response["params"], "chart": response["chart"]}

    def engine_of(display, d1, data, chartnum):
        return source.JyotishEngine(display, chartnum=chartnum, d1_perchart=d1,
                                   varga_variants=normalize_varga_variants(data.get("vargaVariant")),
                                   karaka_scheme=data.get("karakaScheme"), yuddha_criterion=data.get("yuddhaCriterion"))

    def record(case_id, data=None, chartnum=1, variant=None, mutate=None, only=None):
        data = dict(base, **(data or {}))
        options = dict(data.get("options") or {})
        options.update(data)
        data = options
        display = IndiaChartKernel(data)
        d1 = copy.deepcopy(display) if chartnum != 1 else None
        if chartnum != 1:
            apply_varga_chart(display, chartnum, variant)
        if mutate:
            mutate(display, d1)
        engine = engine_of(display, d1, data, chartnum)
        expected, errors = {}, []
        for key, name in method_map:
            if only is not None and key not in only:
                continue
            try:
                expected[key] = encode(getattr(engine, name)())
            except Exception as error:
                expected[key] = None
                errors.append(key)
                failures.append({"case": case_id, "method": key, "type": type(error).__name__, "message": str(error)})
        if errors:
            expected["partialErrors"] = errors
        row = {"id": case_id, "params": data, "display": compact(display, data),
               "d1": compact(d1, data) if d1 is not None else None, "expected": expected}
        if only is not None:
            row["methods"] = only
            method_cases.append(row)
        else:
            row["planetSignMap"] = encode(engine.planet_sign_map())
            planets = []
            for pid in source.JYOTISH_PLANETS:
                obj = source.safe_get(display.chart, pid)
                if obj is not None:
                    planets.append({"id": pid, "label": source.PLANET_CN[pid],
                                    "dignity": engine.dignity(pid, obj.sign, obj.signlon)})
            row["vargaDignityInput"] = planets
            row["vargaDignity"] = encode(engine.varga_dignity(planets))
            cases.append(row)

    # Six actual UI school presets; these names are not backend algorithm switches.
    ui = (reference / "astrostudyui/src/constants/AstroConst.js").read_text(encoding="utf-8")
    school_section = ui.split("export const INDIA_SCHOOL_DEFAULTS = {", 1)[1].split("\n};", 1)[0]
    schools = re.findall(r"^\s*(\w+): \{ ayanamsa: '([^']+)', hsys: (\d+)", school_section, re.M)
    if len(schools) != 6:
        raise SystemExit(f"Expected six source UI school presets, found {schools}")
    for school, ayanamsa, house in schools:
        record("school-preset-" + school, {"indiaSchool": school, "indiaAyanamsa": ayanamsa, "indiaHsys": int(house)})
        record("school-name-only-" + school, {"indiaSchool": school})
    for house in [0] + list(range(2, 25)):
        record(f"houses-{house}", {"indiaHsys": house, "nodeType": "true" if house % 2 else "mean"})
    for row in get_supported_vargas():
        if row["chartnum"] != 1:
            record(f"varga-{row['chartnum']}", {"karakaScheme": "7" if row["chartnum"] % 2 else "8"}, row["chartnum"])
    for chartnum, variants in VARGA_VARIANT_CHOICES.items():
        for variant in variants:
            record(f"varga-{chartnum}-{variant}", {"vargaVariant": {str(chartnum): variant}, "yuddhaCriterion": "longitude"}, chartnum, variant)
    for name, data in [
        ("midday-south", {"date":"2023/02/17","time":"13:17:43","zone":"+11:00","lat":-33.8688,"lon":151.2093}),
        ("utc-midnight", {"date":"1973/08/02","time":"00:05:19","zone":"+12:45","lat":-41.2865,"lon":174.7762}),
        ("pre-sunrise", {"date":"1990/01/01","time":"05:00:00","zone":"+08:00","lat":39.9,"lon":116.4}),
        ("bce", {"date":"0500/03/21","time":"14:11:31","zone":"+02:00","lat":30.0444,"lon":31.2357,"ad":-1}),
        ("julian", {"date":"1401/02/29","time":"04:57:17","zone":"+01:00","lat":48.8566,"lon":2.3522}),
        ("julian-last", {"date":"1582/10/04","time":"23:59:57","zone":"+01:00","lat":41.9028,"lon":12.4964}),
        ("gregorian-first", {"date":"1582/10/15","time":"00:00:02","zone":"+01:00","lat":41.9028,"lon":12.4964}),
        ("polar-summer", {"date":"2024/06/21","time":"12:34:56","zone":"+02:00","lat":78.2232,"lon":15.6469,"indiaHsys":3}),
        ("polar-winter", {"date":"2024/12/21","time":"01:11:29","zone":"+01:00","lat":78.2232,"lon":15.6469,"indiaHsys":4}),
        ("extreme-future", {"date":"4700/05/15","time":"11:16:31","zone":"+09:00","lat":35.6762,"lon":139.6503}),
        ("historical-unpadded", {"date":"42/1/2","time":"4:5","zone":0,"lat":31.2,"lon":29.9}),
        ("bad-enums", {"karakaScheme":" 7 ", "yuddhaCriterion":"LONGITUDE", "vargaVariant":"bad"}),
        ("karaka-numeric7", {"karakaScheme":7}),
        ("karaka-float7", {"karakaScheme":7.0}),
    ]:
        record(name, data)
    for index in range(24):
        record(f"random-{index}", {"date":f"{randomizer.randint(1800,2100)}/{randomizer.randint(1,12):02d}/{randomizer.randint(1,28):02d}",
               "time":f"{randomizer.randrange(24):02d}:{randomizer.randrange(60):02d}:{randomizer.randrange(60):02d}",
               "zone":randomizer.choice(["-08:00","+01:00","+05:30","+08:00","+09:30"]),
               "lat":randomizer.uniform(-60,60),"lon":randomizer.uniform(-175,175),
               "indiaAyanamsa":randomizer.choice(["lahiri","raman","krishnamurti","fagan_bradley","true_citra"]),
               "nodeType":randomizer.choice(["mean","true"]),"karakaScheme":randomizer.choice(["7","8"]),
               "yuddhaCriterion":randomizer.choice(["latitude","longitude"])})

    def relocate(obj, lon):
        obj.lon = lon
        obj.sign = const.LIST_SIGNS[int((lon % 360.0) / 30.0) % 12]
        obj.signlon = lon % 30.0

    for boundary in range(61):
        # Every karana boundary includes all tithi boundaries; yoga and nak
        # boundaries are independently covered below.
        for offset in (-1e-10, 0, 1e-10):
            lon = boundary * 6.0 + offset
            def mutate(kernel, d1, lon=lon):
                relocate(kernel.chart.get(const.SUN), 0.0)
                relocate(kernel.chart.get(const.MOON), lon)
            record(f"panchanga-angle-{boundary}-{offset}", mutate=mutate, only=["panchanga"])
    for boundary in range(28):
        for offset in (-1e-10, 0, 1e-10):
            lon = boundary * (360.0 / 27.0) + offset
            def mutate(kernel, d1, lon=lon):
                relocate(kernel.chart.get(const.SUN), 0.0)
                relocate(kernel.chart.get(const.MOON), lon)
            record(f"panchanga-yoga-nak-{boundary}-{offset}", mutate=mutate, only=["panchanga"])
    for nak in range(27):
        def mutate(kernel, d1, nak=nak):
            for index, pid in enumerate(source.JYOTISH_PLANETS + [const.ASC]):
                relocate(kernel.chart.get(pid), ((nak + index * 3) % 27 + 0.4321) * (360 / 27))
        record(f"nak-rich-{nak}", mutate=mutate, only=["nakshatras"])

    for criterion in ("latitude", "longitude"):
        for separation in [0, math.nextafter(1.0,-math.inf), 1.0, math.nextafter(1.0,math.inf), -0.0005, 0.9995]:
            for latitude in (-1, 0, 1):
                def mutate(kernel, d1, separation=separation, latitude=latitude):
                    for index, pid in enumerate([const.MARS,const.MERCURY,const.JUPITER,const.VENUS,const.SATURN]):
                        relocate(kernel.chart.get(pid), 45.0 + index * 0.1 * separation)
                        kernel.chart.get(pid).lat = latitude if index % 2 else 0.0
                    relocate(kernel.chart.get(const.MERCURY), 45.0 + separation)
                record(f"war-{criterion}-{separation}-{latitude}", {"yuddhaCriterion":criterion}, mutate=mutate, only=["grahaYuddha"])
    for missing in source.JYOTISH_PLANETS + [const.ASC]:
        def mutate(kernel, d1, missing=missing):
            # The source chart uses separate angle and object lists.
            kernel.chart.objects.content = {key:value for key,value in kernel.chart.objects.content.items() if key != missing}
            kernel.chart.angles.content = {key:value for key,value in kernel.chart.angles.content.items() if key != missing}
        record("missing-" + missing, mutate=mutate)

    source_files = ["astropy/astrostudy/india/primitives.py", "astropy/astrostudy/india/jyotish_engine.py",
                    "astropy/astrostudy/india/arudha.py", "astropy/astrostudy/india/nakshatra_data.py",
                    "astropy/astrostudy/india/shadbala_bphs.py", "astropy/astrostudy/india/varga.py",
                    "astropy/astrostudy/nakshatra.py", "astropy/astrostudy/india/india_chart_kernel.py",
                    "flatlib-ctrad2/flatlib/ephem/eph.py", "flatlib-ctrad2/flatlib/ephem/swe.py",
                    "flatlib-ctrad2/flatlib/datetime.py", "astrostudyui/src/constants/AstroConst.js"]
    source_files += [str(path.relative_to(reference)).replace("\\", "/")
                     for path in sorted((reference / "astropy/astrostudy/india/jyotish_parts").glob("*.py"))]
    result = {"generator":Path(__file__).name, "pythonVersion":sys.version.split()[0], "swissephVersion":swiss.version,
              "provenance":"Actual original primitive and Jyotish methods; real kernel chart responses and explicitly controlled chart boundary copies; no runtime production fixtures.",
              "sources":[{"file":name,"sha256":hashlib.sha256((reference/name).read_bytes()).hexdigest()} for name in source_files],
              "primitiveCases":primitive_cases,"dignityCases":dignity_cases,"cases":cases,"methodCases":method_cases,
              "sourceExceptions":failures,"schoolPresets":[{"school":s,"ayanamsa":a,"hsys":int(h)} for s,a,h in schools],
              "nakshatraRichTable":nak_data.NAKSHATRA_DATA, "beneficHouses":source.BENEFIC_HOUSES}
    output.parent.mkdir(parents=True,exist_ok=True)
    output.write_bytes((json.dumps(result,ensure_ascii=False,separators=(",",":"),allow_nan=False)+"\n").encode("utf-8"))
    print(f"Recorded {len(cases)} full analyses, {len(method_cases)} boundary/method cases, {len(primitive_cases)} primitives, "
          f"{len(dignity_cases)} dignity, {len(failures)} source exceptions; {output.stat().st_size} bytes")


if __name__ == "__main__":
    main()
