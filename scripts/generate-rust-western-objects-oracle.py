"""Run the original PerChart for selected Western object/coordinate contracts.

No service is started; the original tree is read only. This is test data, never
an input to production computation.
"""
import argparse
import copy
import hashlib
import json
from pathlib import Path
import random
import sys

sys.dont_write_bytecode = True


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference-root", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    reference = args.reference_root.resolve()
    output = args.output.resolve()
    if output.is_relative_to(reference):
        raise SystemExit("Output must be outside the read-only reference")
    sys.path[:0] = [str(reference / "astropy"), str(reference / "flatlib-ctrad2")]
    from astrostudy.perchart import PerChart, push_classical_request, pop_classical_request
    from flatlib import const
    import swisseph

    base = {"date": "2000/01/01", "time": "12:34:57", "zone": "+08:00",
            "lat": "26n04", "lon": "119e19", "hsys": 3}
    cases = []
    rejected = []
    fields = ("id", "type", "lon", "lat", "ra", "decl", "sign", "signlon",
              "lonspeed", "latspeed", "raspeed", "declspeed", "azimuth",
              "altitudeTrue", "altitudeAppa", "house")

    def add(label, changes):
        params = dict(base, **changes)
        # Original Swiss asteroid caches can retain a prior request's file
        # context: after year100, year600 Ceres differs by 6.67e-7 degrees from
        # an isolated original PerChart. Native requests reset the same state.
        # Keep expected values independent of which test happened to run first.
        swisseph.close()
        token = push_classical_request(params)
        try:
            per = PerChart(copy.deepcopy(params))
            objects = [o for o in per.chart.objects
                       if not ((o.id == const.SUN and not per.hasSun)
                               or (o.id == const.MOON and not per.hasMoon))]
            objects += list(per.chart.angles)
            objects.sort(key=lambda o: o.lon)
            houses = sorted(per.chart.houses, key=lambda h: h.lon)
            cases.append({"id": label, "params": params,
                          "jd": per.chart.date.jd, "isDiurnal": per.isDiurnal,
                          "objects": [{key: getattr(o, key) for key in fields if hasattr(o, key)}
                                      for o in objects],
                          "houses": [{"id": h.id, "lon": h.lon, "ra": h.ra, "decl": h.decl}
                                     for h in houses],
                          "lots": [{"id": p.id, "lon": p.lon, "house": getattr(p, "house", None)}
                                   for p in per.chart.pars]})
        except Exception as error:
            rejected.append({"id": label, "params": params,
                             "sourceException": type(error).__name__, "message": str(error)})
        finally:
            pop_classical_request(token)

    add("default", {})
    add("explicit-tradition-is-not-a-perchart-switch", {"tradition": True})
    for index, selected in enumerate([
        [], ["Mercury"], ["Sun"], ["Moon"], ["South Node"],
        ["Sun", "Moon", "Ceres", "Cupido"], ["Saturn", "Mars"],
        ["Jupiter", "Venus"], ["North Node", "South Node", "Dark Moon"],
        ["Hades", "Zeus", "Kronos", "Apollon", "Admetos", "Vulcanus", "Poseidon"],
        ["Mercury", "Mercury", "Unknown Object"],
    ]):
        add(f"selected-{index}", {"objlists": selected, "needpars": False})
    for key in ["westNodeType", "guolaoNodeType", "westLilithType", "guolaoLilithType"]:
        for zodiac in [0, 1]:
            add(f"{key}-true-zodiac-{zodiac}", {key: "true", "zodiacal": zodiac,
                "siderealAyanamsa": "raman", "time": "00:04:09"})
    for advance in [0, 1, 3, 5, "bad"]:
        for house in [0, 1, 3, 8, 24]:
            add(f"house-{house}-advance-{advance}", {"houseCuspAdvance": advance, "hsys": house})
    for year in [100, 600, 1500, 3004, 5000, 7310]:
        add(f"physical-domain-{year}", {"date": f"{year:04d}/03/17", "time": "09:32:01"})
    for options in [
        {"sectBuffer": "ptolemy5"}, {"sectBuffer": "apparent"},
        {"lotReversal": 0}, {"lotFortuneVariant": "moonAboveNight"},
        {"lotProjection": "sign"}, {"topocentricMoon": 1},
        {"topocentricMoon": 1, "lotFortuneVariant": "moonAboveNight", "hsys": 24},
    ]:
        add("options-" + "-".join(options), dict(options, date="2026/10/11", time="03:43:57"))
    rng = random.Random(0x57455354)
    for index in range(30):
        add(f"random-{index}", {"date": f"{rng.randrange(1750, 2190)}/07/13",
            "time": f"{rng.randrange(24):02d}:{rng.randrange(60):02d}:{rng.randrange(60):02d}",
            "lat": rng.uniform(-64, 64), "lon": rng.uniform(-179, 179),
            "zone": ["+00:00", "+06:45", "-09:30"][index % 3], "hsys": index % 25,
            "zodiacal": index % 2, "siderealAyanamsa": ["lahiri", "raman", "true_citra"][index % 3],
            "westNodeType": "true" if index % 3 == 1 else "mean",
            "westLilithType": "true" if index % 3 == 2 else "mean",
            "topocentricMoon": index % 2})
    paths = ["astropy/astrostudy/perchart.py", "flatlib-ctrad2/flatlib/const.py",
             "flatlib-ctrad2/flatlib/ephem/eph.py", "flatlib-ctrad2/flatlib/ephem/ephem.py",
             "flatlib-ctrad2/flatlib/ephem/swe.py", "flatlib-ctrad2/flatlib/ephem/tools.py",
             "flatlib-ctrad2/flatlib/tools/arabicparts.py", "flatlib-ctrad2/flatlib/object.py",
             "flatlib-ctrad2/flatlib/lists.py", "flatlib-ctrad2/flatlib/utils.py",
             "flatlib-ctrad2/flatlib/angle.py"]
    result = {"generator": Path(__file__).name, "swissephVersion": swisseph.version,
              "referenceStateIsolation": "swisseph.close before each actual PerChart request",
              "sources": [{"file": p, "sha256": hashlib.sha256((reference / p).read_bytes()).hexdigest()}
                          for p in paths], "cases": cases, "rejectedCases": rejected}
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes((json.dumps(result, ensure_ascii=False, indent=2) + "\n").encode("utf-8"))
    print(f"Generated {len(cases)} original full PerChart object selections, {len(rejected)} source exceptions")


if __name__ == "__main__":
    main()
