"""Execute the pinned read-only IndiaChartKernel to generate native parity tests.

Only --output is written. Use the reference Python runtime with pyswisseph
2.10.03; this script is never a production calculation subprocess.
"""
import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import random
import sys

sys.dont_write_bytecode = True


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference-root", type=Path, required=True)
    parser.add_argument("--ephe-path", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    reference = args.reference_root.resolve()
    output = args.output.resolve()
    if output == reference or reference in output.parents:
        raise SystemExit("Oracle output must stay outside the read-only reference")
    os.environ["HOROSA_SWISSEPH_PATH"] = str(args.ephe_path.resolve())
    os.environ["HOROSA_SWISSEPH_MODE"] = "SWIEPH"
    sys.path.insert(0, str(reference / "flatlib-ctrad2"))
    sys.path.insert(0, str(reference / "astropy"))
    import jsonpickle
    import swisseph as swiss
    from flatlib import const
    from flatlib.dignities import essential, tables
    from flatlib.ephem import swe
    from astrostudy.india.india_chart_kernel import (
        IndiaChartKernel, INDIA_AYANAMSA_MODES, INDIA_AYANAMSA_ALIASES,
        INDIA_HOUSE_SYSTEMS, INDIA_HOUSE_ALIASES, normalize_ayanamsa,
        normalize_house_system,
    )
    from astrostudy.india.varga import apply_varga_chart, VARGA_VARIANT_CHOICES

    if swiss.version != "2.10.03":
        raise SystemExit(f"Expected Swiss Ephemeris 2.10.03, got {swiss.version}")
    swe.setPath(str(args.ephe_path.resolve()))

    def encode(value):
        return json.loads(jsonpickle.encode(value, unpicklable=False, make_refs=False))

    base = {"date": "1987/09/04", "time": "23:48:51", "zone": "+05:30",
            "lat": 19.0760, "lon": 72.8777, "ad": 1,
            "indiaAyanamsa": "lahiri", "indiaHsys": 0,
            "nodeType": "mean", "name": "native-kernel-oracle"}
    cases = []

    def add_case(case_id, updates=None, chartnum=1, variant=None):
        data = dict(base)
        if updates:
            data.update(updates)
        # Direct values have the same priority as flatten_options in the native
        # endpoint; the reference kernel receives the resulting direct request.
        flattened = dict(data.get("options") or {})
        flattened.update(data)
        kernel = IndiaChartKernel(flattened)
        if chartnum != 1 or variant is not None:
            apply_varga_chart(kernel, chartnum, variant)
        response = encode(kernel.to_response(flattened))
        sunrise = encode(kernel.getSunRiseTime())
        cases.append({"id": case_id, "params": data, "chartnum": chartnum,
                      "variant": variant, "expected": response, "sunriseInfo": sunrise,
                      "raw": {"jd": kernel.dateTime.jd,
                              "isDiurnal": kernel.isDiurnal,
                              "angles": encode(list(kernel.chart.angles)),
                              "objects": encode(list(kernel.chart.objects)),
                              "houses": encode(list(kernel.chart.houses)),
                              "pars": encode(list(kernel.chart.pars))}})

    for key in INDIA_AYANAMSA_MODES:
        add_case("ayanamsa-" + key, {"indiaAyanamsa": key})
    for house in sorted(INDIA_HOUSE_SYSTEMS):
        add_case("house-" + str(house), {"indiaHsys": house})
    for key in ("raman", "true_citra", "krishnamurti_vp291"):
        for house in (0, 3, 5, 7, 15, 24):
            add_case(f"node-true-{key}-{house}", {"indiaAyanamsa": key, "indiaHsys": house,
                     "nodeType": "true", "date": "2019/11/23", "time": "03:14:07",
                     "zone": "-03:30", "lat": -23.5505, "lon": -46.6333})
    for chartnum in (9, 30, 60):
        for house in (0, 3, 5, 7):
            add_case(f"varga-{chartnum}-{house}", {"indiaHsys": house}, chartnum)
    for chartnum, variants in VARGA_VARIANT_CHOICES.items():
        for variant in variants:
            add_case(f"varga-{chartnum}-{variant}", {"nodeType": "true"}, chartnum, variant)
    dates = [
        ("midday-south", {"date": "2023/02/17", "time": "13:17:43", "zone": "+11:00", "lat": -33.8688, "lon": 151.2093}),
        ("utc-midnight-crossing", {"date": "1973/08/02", "time": "00:05:19", "zone": "+12:45", "lat": -41.2865, "lon": 174.7762}),
        ("dms-coordinates", {"date": "2008/4/19", "time": "6:7:8", "zone": -4, "lat": "40n42:51", "lon": "74w00:21"}),
        ("decimal-coordinate-strings", {"date": "1998-12-31", "time": "18:04:59", "zone": "+00:00", "lat": "51.5074", "lon": "-0.1278"}),
        ("decimal-direction-strings", {"date": "2024/10/30", "time": "11:31:02", "zone": "+05:45", "lat": "27.7172N", "lon": "85.3240E"}),
        ("bce-ad", {"date": "0500/03/21", "time": "14:11:31", "zone": "+02:00", "lat": 30.0444, "lon": 31.2357, "ad": -1}),
        ("bce-negative", {"date": "-0200/07/11", "time": "21:10:37", "zone": "+00:00", "lat": 37.9838, "lon": 23.7275}),
        ("historical-julian", {"date": "1401/02/29", "time": "04:57:17", "zone": "+01:00", "lat": 48.8566, "lon": 2.3522}),
        ("calendar-julian-last", {"date": "1582/10/04", "time": "23:59:57", "zone": "+01:00", "lat": 41.9028, "lon": 12.4964}),
        ("calendar-gregorian-first", {"date": "1582/10/15", "time": "00:00:02", "zone": "+01:00", "lat": 41.9028, "lon": 12.4964}),
        ("polar-summer-placidus", {"date": "2024/06/21", "time": "12:34:56", "zone": "+02:00", "lat": 78.2232, "lon": 15.6469, "indiaHsys": 3}),
        ("polar-winter-koch", {"date": "2024/12/21", "time": "01:11:29", "zone": "+01:00", "lat": 78.2232, "lon": 15.6469, "indiaHsys": 4}),
        ("high-latitude-night", {"date": "1997/04/13", "time": "01:04:11", "zone": "+03:00", "lat": 64.1466, "lon": -21.9426}),
        ("extreme-future", {"date": "4700/05/15", "time": "11:16:31", "zone": "+09:00", "lat": 35.6762, "lon": 139.6503}),
        ("historical-unpadded", {"date": "42/1/2", "time": "4:5", "zone": 0, "lat": 31.2, "lon": 29.9}),
        ("numeric-time", {"date": "2005/09/03", "time": 11.125, "zone": 5.75, "lat": 27.7, "lon": 85.3}),
        ("signed-angle-lists", {"date": "2013/08/11", "time": ["-", 2, 34, 56], "zone": ["+", 5, 45],
                                "lat": ["+", 27, 43, 1], "lon": ["+", 85, 19, 27]}),
        # angle.toFloat passes any list to slistFloat; numeric first elements
        # are consumed as the sign slot. Record that observed source behavior.
        ("numeric-angle-list-sign-slot", {"date": "2001/03/14", "time": [14, 30, 20], "zone": 0,
                                          "lat": [31, 2, 0], "lon": [121, 30, 0]}),
        ("boolean-time", {"time": True}),
        ("boolean-angle-list", {"time": ["+", True, 0, 0]}),
        ("boolean-zone", {"zone": True}),
        ("extra-valid-time-components", {"time": "12:00:00:99"}),
        ("typed-overflow-date", {"date": "2001/13/40", "time": "25:61:62"}),
        ("large-equal-time-zone", {"time": 1e9, "zone": 1e9}),
    ]
    for case_id, updates in dates:
        add_case(case_id, updates)
    # The source kernel ignores solar-time options; these cases lock that observed
    # behavior instead of inventing an adjustment absent from this module.
    add_case("solar-time-options", {"useTrueSolarTime": True, "trueSolarTime": True,
             "isSunTime": 1, "timeMode": "true_solar", "timeAdjust": 23.5})
    add_case("priority-and-invalid-enums", {"indiaAyanamsa": "NOT-A-MODE", "ayanamsa": "raman",
             "siderealMode": "true_citra", "indiaHsys": "not-a-house", "hsys": 3,
             "nodeType": "not-a-node", "indiaNodeType": "true", "zodiacal": 0,
             "tradition": True, "pdtype": 2, "pdMethod": "test-method", "pdTimeKey": "test-key",
             "showPdBounds": 0})
    add_case("canonical-null-priority", {"indiaAyanamsa": None, "ayanamsa": "raman",
             "indiaHsys": None, "hsys": 3, "nodeType": None, "indiaNodeType": "true"})
    # Remove the base canonical keys to exercise alias and options fallback paths.
    for case_id, updates in [("fallback-aliases", {"ayanamsa": "KP", "hsys": "Bhava_Chalit", "indiaNodeType": " TRUE "}),
                             ("nested-options", {"options": {"ayanamsa": "raman", "hsys": 5, "nodeType": "true"}})]:
        saved = dict(base)
        for key in ("indiaAyanamsa", "indiaHsys", "nodeType"):
            base.pop(key, None)
        add_case(case_id, updates)
        base = saved
    rng = random.Random(0x1D1A2026)
    for index in range(12):
        year = rng.randint(1800, 2100)
        updates = {"date": f"{year}/{rng.randint(1,12):02d}/{rng.randint(1,28):02d}",
                   "time": f"{rng.randrange(24):02d}:{rng.randrange(60):02d}:{rng.randrange(60):02d}",
                   "zone": rng.choice(["-08:00", "+01:00", "+05:30", "+08:00", "+09:30"]),
                   "lat": rng.uniform(-60,60), "lon": rng.uniform(-175,175),
                   "indiaAyanamsa": rng.choice(list(INDIA_AYANAMSA_MODES)),
                   "indiaHsys": rng.choice(list(INDIA_HOUSE_SYSTEMS)),
                   "nodeType": rng.choice(["mean","true"])}
        add_case("seeded-" + str(index), updates)

    rejected = []
    for case_id, updates in [
        ("i64-max-year", {"date": "9223372036854775807/1/1"}),
        ("i64-min-year", {"date": "-9223372036854775808/1/1"}),
        ("i64-min-time", {"time": "-9223372036854775808"}),
        ("i64-max-month", {"date": "2001/9223372036854775807/1"}),
        ("i64-min-month", {"date": "2001/-9223372036854775808/1"}),
        ("i64-max-day", {"date": "2001/1/9223372036854775807"}),
        ("i64-min-day", {"date": "2001/1/-9223372036854775808"}),
        ("huge-finite-time", {"time": 1e308}),
        ("huge-finite-zone", {"zone": -1e308}),
        ("invalid-fourth-time-component", {"time": "12:00:00:garbage"}),
        ("coordinate-missing-leading-digit", {"lat": ".5"}),
        ("coordinate-missing-trailing-digit", {"lat": "19."}),
        ("coordinate-direction-missing-leading-digit", {"lat": ".5N"}),
    ]:
        data = dict(base)
        data.update(updates)
        try:
            IndiaChartKernel(data)
        except Exception as error:
            rejected.append({"id": case_id, "params": data,
                             "exception": type(error).__name__, "message": str(error)})
        else:
            raise RuntimeError(f"Expected actual reference exception for {case_id}")

    ayan_inputs = [None, "", "invalid", 1, True, [], {}, "user", "true_chitra"]
    ayan_inputs += list(INDIA_AYANAMSA_MODES) + list(INDIA_AYANAMSA_ALIASES)
    ayan_inputs += [" " + key.upper() + " " for key in INDIA_AYANAMSA_ALIASES]
    house_inputs = [None, "", "bad", -1, 1, 25, 3.9, True, False, [], {}, "3.0", "03", "+3", "_3", "３", "٨"]
    house_inputs += list(INDIA_HOUSE_SYSTEMS) + list(INDIA_HOUSE_ALIASES)
    house_inputs += [" " + key.upper() + " " for key in INDIA_HOUSE_ALIASES]
    normalizations = {"ayanamsa": [[raw, normalize_ayanamsa(raw)] for raw in ayan_inputs],
                      "house": [[raw, list(normalize_house_system(raw))] for raw in house_inputs]}
    dignity = []
    for sign in const.LIST_SIGNS:
        boundaries = set([0,10,20,30])
        boundaries.update(term[1] for term in tables.EGYPTIAN_TERMS[sign])
        boundaries.update(term[2] for term in tables.EGYPTIAN_TERMS[sign])
        for lon in sorted(boundaries):
            for probe in [math.nextafter(lon,-math.inf),lon,math.nextafter(lon,math.inf)]:
                dignity.append([sign,probe,essential.getInfo(sign,probe)])

    sources = [reference / "astropy/astrostudy/india/india_chart_kernel.py",
               reference / "flatlib-ctrad2/flatlib/chart.py", reference / "flatlib-ctrad2/flatlib/ephem/swe.py",
               reference / "flatlib-ctrad2/flatlib/ephem/eph.py", reference / "flatlib-ctrad2/flatlib/ephem/ephem.py",
               reference / "flatlib-ctrad2/flatlib/ephem/tools.py", reference / "flatlib-ctrad2/flatlib/tools/arabicparts.py",
               reference / "flatlib-ctrad2/flatlib/dignities/essential.py", reference / "flatlib-ctrad2/flatlib/dignities/tables.py",
               reference / "flatlib-ctrad2/flatlib/datetime.py", reference / "flatlib-ctrad2/flatlib/geopos.py",
               reference / "flatlib-ctrad2/flatlib/angle.py"]
    result = {"generator": "generate-rust-india-kernel-oracle.py", "swissephVersion": swiss.version,
              "seed": 0x1D1A2026, "sources": [{"file": str(path.relative_to(reference)),
              "sha256": hashlib.sha256(path.read_bytes()).hexdigest()} for path in sources],
              "normalizations": normalizations, "dignity": dignity, "cases": cases, "rejected": rejected}
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(result,ensure_ascii=False,separators=(",", ":")) + "\n",encoding="utf-8")
    print(f"Generated {len(cases)} full kernel cases / {len(INDIA_AYANAMSA_MODES)} ayanamsas / "
          f"{len(INDIA_HOUSE_SYSTEMS)} house systems / {len(dignity)} dignity boundary probes / "
          f"{len(rejected)} reference exceptions")


if __name__ == "__main__":
    main()
