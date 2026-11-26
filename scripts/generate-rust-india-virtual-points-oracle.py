"""Record the real original upagraha/supplementary/seed methods read-only.

Use the pinned Python/Swiss runtime with -B. Chart construction and expected
methods are imported directly from the reference; no expected algorithm is
reimplemented and no service or runtime fixture interception is involved.
"""
import argparse
import copy
import hashlib
import json
import math
from pathlib import Path
import random
import sys
sys.dont_write_bytecode = True

SEEDS = ["moon", "sun", "mars", "mercury", "jupiter", "venus", "saturn", "rahu", "ketu", "asc",
         "bhavaLagna", "horaLagna", "ghatikaLagna", "sreeLagna", "gulika", "maandi",
         "dhuma", "vyatipata", "parivesha", "indrachapa", "upaketu"]
SEED_PROBES = SEEDS + ["lagna", "ghatiLagna", "Kala", "Mrityu", "ArthaPrahara", "YamaGhantaka",
                      "pranapada", "MOON", "SuN", "HORALAGNA", "moon ", " moon", "unknown", "", None,
                      False, True, 0, 1, 7.0, [], {}, ["Moon"], {"seed": "Moon"},
                      1e-6,1e-7,-1e-5,1e20,1e21,["\x00"],["\x1b"],["\b"],["\f"],["\u2028"],{"key":"\x00"}]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference-root", type=Path, required=True)
    parser.add_argument("--ephe-path", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    reference, output = args.reference_root.resolve(), args.output.resolve()
    if output.is_relative_to(reference):
        raise SystemExit("Output must be outside the read-only reference")
    sys.path.insert(0, str(reference / "flatlib-ctrad2"))
    sys.path.insert(0, str(reference / "astropy"))
    import jsonpickle
    import swisseph as swiss
    from flatlib import const
    from flatlib.datetime import Datetime
    from flatlib.ephem import eph, swe
    from astrostudy.india import upagraha as up_source
    from astrostudy.india import supplementary_lagna as sl_source
    from astrostudy.india import jyotish_engine as source
    from astrostudy.india.india_chart_kernel import IndiaChartKernel
    from astrostudy.india.varga import apply_varga_chart, normalize_varga_variants, VARGA_VARIANT_CHOICES
    try:
        from astrostudy.india.varga import get_supported_vargas
    except ImportError:
        from astrostudy.india.varga import VARGA_DEFINITIONS
        def get_supported_vargas():
            return [dict(row, chartnum=number) for number, row in VARGA_DEFINITIONS.items()]
    if swiss.version != "2.10.03":
        raise SystemExit(f"Expected Swiss 2.10.03, got {swiss.version}")
    swe.setPath(str(args.ephe_path.resolve()))
    randomizer = random.Random(202610112)
    cases, pure_cases, exceptions = [], [], []

    def encode(value):
        return json.loads(jsonpickle.encode(value, unpicklable=False, make_refs=False))

    functions = {name: getattr(up_source, name) for name in ("sun_based_upagrahas", "pranapada", "special_lagnas", "time_based_segment", "_segment_index_of_planet")}
    functions.update({name: getattr(sl_source, name) for name in ("sign_index", "offset_sign", "lagna_lord", "chandra_lagna", "paaka_lagna", "karakamsa", "swamsa", "graha_lagnas", "indu_lagna", "varnada_lagna", "compute_supplementary_lagnas")})

    def pure(name, *values):
        try:
            pure_cases.append({"name": name, "args": values, "expected": encode(functions[name](*values))})
        except Exception as error:
            pure_cases.append({"name": name, "args": values, "expectedError": type(error).__name__})

    longitude_probes = [-720.0, -360.0, -1e-14, -0.0, 0.0, 360.0, 720.0]
    for index in range(13):
        for offset in [0.0, -133.0 - 20.0 / 60.0, -16.0 - 40.0 / 60.0]:
            center = 30.0 * index + offset
            longitude_probes.extend([math.nextafter(center, -math.inf), center, math.nextafter(center, math.inf)])
    longitude_probes.extend(randomizer.uniform(-720, 1080) for _ in range(32))
    elapsed_probes = [-1440, -1, -1e-14, 0, 1e-14, 24, 60, 72, 120, 720, 1440, 100000]
    for value in [0, 72, 24, 60, 120, 720, 1440]:
        elapsed_probes.extend([math.nextafter(value, -math.inf), math.nextafter(value, math.inf)])
    for longitude in longitude_probes:
        pure("sun_based_upagrahas", longitude)
        for elapsed in elapsed_probes:
            pure("pranapada", longitude, elapsed)
    for index in range(28):
        center = index * (360.0 / 27.0)
        for longitude in [math.nextafter(center, -math.inf), center, math.nextafter(center, math.inf)]:
            for elapsed in [0, 24, 60, 120, 1440]:
                pure("special_lagnas", longitude, elapsed, 123.456789, longitude, None)
                pure("special_lagnas", longitude, elapsed, 123.456789, longitude, longitude + 0.4995)
    for weekday in range(-8, 16):
        for night in (False, True):
            for name, planet, _ in up_source.TIME_BASED_DEFS:
                pure("time_based_segment", name, weekday, night)
                pure("_segment_index_of_planet", weekday, planet, night)
            pure("time_based_segment", "unknown", weekday, night)
            pure("_segment_index_of_planet", weekday, "Venus", night)
            pure("_segment_index_of_planet", weekday, "North Node", night)
            pure("_segment_index_of_planet", weekday, None, night)
    for offset in [-9223372036854775808, 9223372036854775807]:
        for sign in ["Aries", "Taurus", "Pisces"]:
            pure("offset_sign", sign, offset)

    signs = list(const.LIST_SIGNS)
    for sign in signs + [None, "unknown"]:
        for name in ("sign_index", "lagna_lord", "chandra_lagna", "karakamsa", "swamsa"):
            pure(name, sign)
        for offset in [-25, -12, -1, 0, 1, 2, 9, 12, 13, 25]:
            pure("offset_sign", sign, offset)
        for other in signs + [None, "unknown"]:
            pure("paaka_lagna", sign, other)
            pure("indu_lagna", sign, other)
            pure("varnada_lagna", sign, other)
            positions = {planet: randomizer.choice(signs) for planet in source.JYOTISH_PLANETS}
            pure("compute_supplementary_lagnas", sign, other, randomizer.choice(signs + [None]), positions,
                 randomizer.choice(signs + [None]), randomizer.choice(signs + [None]))
    for _ in range(24):
        positions = {planet: randomizer.choice(signs) for planet in source.JYOTISH_PLANETS}
        pure("graha_lagnas", positions)
    for value in (None, {}, {"Sun": "unknown"}, {"North Node": "Aries"}, {"Moon": None}):
        pure("graha_lagnas", value)

    base = {"date":"1987/09/04", "time":"23:48:51", "zone":"+05:30", "ad":1,
            "lat":19.0760, "lon":72.8777, "indiaAyanamsa":"lahiri", "indiaHsys":0, "nodeType":"mean"}

    def compact(kernel, data, fallback=None):
        try:
            response = encode(kernel.to_response(data))
        except TypeError:
            # A deliberately null longitude cannot be sorted by to_response.
            # The original analysis helpers still receive that live chart;
            # retain its objects and pre-mutation date/geo for helper testing.
            values = list(kernel.chart.objects) + list(kernel.chart.angles)
            if fallback is None or not any(getattr(obj,'lon',0) is None for obj in values):
                raise
            response = copy.deepcopy(fallback)
            response['chart']['objects'] = encode(values)
        response["chart"] = {key: response["chart"][key] for key in ("objects", "date", "geo", "sunrise")}
        return {"params": response["params"], "chart": response["chart"]}

    def record(case_id, params=None, chartnum=1, variant=None, mutate=None):
        data = dict(base, **(params or {}))
        display = IndiaChartKernel(data)
        d1 = copy.deepcopy(display) if chartnum != 1 else None
        if chartnum != 1:
            apply_varga_chart(display, chartnum, variant)
        display_before = compact(display,data) if mutate else None
        d1_before = compact(d1,data) if mutate and d1 is not None else None
        if mutate:
            mutate(display, d1)
        engine = source.JyotishEngine(display, chartnum=chartnum, d1_perchart=d1,
                                     varga_variants=normalize_varga_variants(data.get("vargaVariant")),
                                     karaka_scheme=data.get("karakaScheme"))
        expected = {"upagraha":encode(engine.upagraha()), "supplementaryLagnas":encode(engine.supplementary_lagnas())}
        seeds = []
        for seed in SEED_PROBES:
            engine.dasha_seed = str(seed).lower() if seed else "moon"
            seeds.append({"raw":seed, "seedKey":engine.dasha_seed, "lon":engine._dasha_seed_lon()})
        cases.append({"id":case_id, "params":data, "display":compact(display,data,display_before),
                      "d1":compact(d1,data,d1_before) if d1 is not None else None,
                      "expected":expected, "seeds":seeds, "nativeKernel":mutate is None})

    # Every sidereal mode and every supported original India house mapping.
    from astrostudy.india.india_chart_kernel import INDIA_AYANAMSA_MODES
    for ayanamsa in INDIA_AYANAMSA_MODES:
        record("ayanamsa-" + ayanamsa, {"indiaAyanamsa":ayanamsa})
    for house in [0] + list(range(2,25)):
        record(f"houses-{house}", {"indiaHsys":house, "nodeType":"true" if house%2 else "mean"})
    for row in get_supported_vargas():
        if row["chartnum"] != 1:
            record(f"varga-{row['chartnum']}", {"karakaScheme":"7" if row["chartnum"]%2 else "8"}, row["chartnum"])
    for chartnum, variants in VARGA_VARIANT_CHOICES.items():
        for variant in variants:
            record(f"varga-{chartnum}-{variant}", {"vargaVariant":{str(chartnum):variant}}, chartnum, variant)
    for name, values in [
        ("utc0", {"date":"2001/01/01", "time":"00:00:00", "zone":0, "lat":51.4779, "lon":0}),
        ("midnight-west", {"date":"1973/08/02", "time":"00:05:19", "zone":"-08:00", "lat":37.77, "lon":-122.41}),
        ("southern", {"date":"2023/02/17", "time":"13:17:43", "zone":"+11:00", "lat":-33.8688, "lon":151.2093}),
        ("bce", {"date":"0500/03/21", "time":"14:11:31", "zone":"+02:00", "lat":30.04, "lon":31.24, "ad":-1}),
        ("julian-last", {"date":"1582/10/04", "time":"23:59:57", "zone":"+01:00", "lat":41.9, "lon":12.5}),
        ("gregorian-first", {"date":"1582/10/15", "time":"00:00:02", "zone":"+01:00", "lat":41.9, "lon":12.5}),
        ("polar-summer", {"date":"2024/06/21", "time":"12:34:56", "zone":"+02:00", "lat":78.2232, "lon":15.6469, "indiaHsys":3}),
        ("polar-winter", {"date":"2024/12/21", "time":"01:11:29", "zone":"+01:00", "lat":78.2232, "lon":15.6469, "indiaHsys":4}),
        ("extreme-future", {"date":"4700/05/15", "time":"11:16:31", "zone":"+09:00", "lat":35.7, "lon":139.7}),
        ("historical-unpadded", {"date":"42/1/2", "time":"4:5", "zone":0, "lat":31.2, "lon":29.9}),
    ]:
        record(name, values)
    # Full weekday/day/night coverage including midnight before sunrise.
    for weekday in range(7):
        for hour in [0, 5, 6, 12, 18, 23]:
            record(f"week-{weekday}-hour-{hour}", {"date":f"2024/09/{1+weekday:02d}", "time":f"{hour:02d}:07:31"})
    for index in range(24):
        record(f"random-{index}", {"date":f"{randomizer.randint(1800,2100)}/{randomizer.randint(1,12):02d}/{randomizer.randint(1,28):02d}",
               "time":f"{randomizer.randrange(24):02d}:{randomizer.randrange(60):02d}:{randomizer.randrange(60):02d}",
               "zone":randomizer.choice(["-08:00", "+01:00", "+05:30", "+08:00", "+09:30"]),
               "lat":randomizer.uniform(-60,60), "lon":randomizer.uniform(-175,175),
               "indiaAyanamsa":randomizer.choice(["lahiri", "raman", "krishnamurti", "fagan_bradley", "true_citra"]),
               "karakaScheme":randomizer.choice(["7", "8"]), "nodeType":randomizer.choice(["mean", "true"])})
    # Deliberately controlled date copies execute the original near day/night
    # and weekday rounding boundaries with genuine original chart objects.
    for event in ["sunrise", "sunset", "local-noon-jd", "local-midnight-jd"]:
        for delta in [-1e-8, -1e-10, 0.0, 1e-10, 1e-8]:
            def mutate(display, d1, event=event, delta=delta):
                kernel = d1 or display
                jd, lat, lon = kernel.dateTime.jd, kernel.pos.lat, kernel.pos.lon
                sr = eph.lastSunrise(jd, lat, lon)
                center = sr if event == "sunrise" else eph.nextSunset(sr,lat,lon) if event == "sunset" else round(jd)+(-0.5 if event=="local-midnight-jd" else 0.0)-kernel.dateTime.utcoffset.value/24.0
                kernel.dateTime = Datetime.fromJD(center+delta, kernel.zone)
                kernel.chart.date = kernel.dateTime
                # to_response serializes orgdate; keep the controlled input
                # copy consistent with the method's actual dateTime context.
                kernel.chart.orgdate = kernel.dateTime
            record(f"time-boundary-{event}-{delta}", mutate=mutate)
    for missing in source.JYOTISH_PLANETS + [const.ASC]:
        def mutate(display, d1, missing=missing):
            for kernel in [display] + ([d1] if d1 is not None else []):
                kernel.chart.objects.content = {k:v for k,v in kernel.chart.objects.content.items() if k!=missing}
                kernel.chart.angles.content = {k:v for k,v in kernel.chart.angles.content.items() if k!=missing}
        record("missing-"+missing, mutate=mutate)

    for null_point in [const.MOON, const.ASC]:
        def mutate(display, d1, null_point=null_point):
            for kernel in [display] + ([d1] if d1 is not None else []):
                kernel.chart.get(null_point).lon = None
        record("null-longitude-"+null_point, mutate=mutate)

    source_files = ["astropy/astrostudy/india/upagraha.py", "astropy/astrostudy/india/supplementary_lagna.py",
                    "astropy/astrostudy/india/jyotish_engine.py", "astropy/astrostudy/india/primitives.py",
                    "astropy/astrostudy/india/arudha.py", "astropy/astrostudy/india/varga.py",
                    "astropy/astrostudy/india/india_chart_kernel.py", "flatlib-ctrad2/flatlib/ephem/swe.py",
                    "flatlib-ctrad2/flatlib/ephem/eph.py", "flatlib-ctrad2/flatlib/datetime.py"]
    source_files += [str(path.relative_to(reference)).replace('\\', '/')
                     for path in sorted((reference/'astropy/astrostudy/india/jyotish_parts').glob('*.py'))]
    result = {"generator":Path(__file__).name, "pythonVersion":sys.version.split()[0], "swissephVersion":swiss.version,
              "provenance":"Actual original JyotishEngine and independent pure source helpers, real original charts with explicit boundary copies; production never reads fixtures.",
              "sources":[{"file":name, "sha256":hashlib.sha256((reference/name).read_bytes()).hexdigest()} for name in source_files],
              "cases":cases, "pureCases":pure_cases, "sourceExceptions":exceptions, "uiSeeds":SEEDS}
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes((json.dumps(result,ensure_ascii=False,separators=(",", ":"),allow_nan=False)+"\n").encode("utf-8"))
    print(f"Recorded {len(cases)} original analyses, {sum(c['nativeKernel'] for c in cases)} native charts, "
          f"{sum(len(c['seeds']) for c in cases)} seed cases, {len(pure_cases)} pure helpers; {output.stat().st_size} bytes")


if __name__ == "__main__":
    main()
