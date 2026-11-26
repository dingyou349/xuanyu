"""Collect synthetic StarQue 3.13.2 directed-figure reference results.

Run with the reference source's astropy directory on PYTHONPATH.  The output
contains no personal data, and omits the optional relocated chart so each
technique's numeric and table results can be compared independently.
"""
import json
import pathlib

from astrostudy import directed_figures as reference

BASE = {
    "date": "1990/01/01", "time": "02:11:00", "zone": "-05:00",
    "lat": "40n43", "lon": "73w45", "hsys": 1,
    "targetDate": "2010/06/01", "targetTime": "12:00:00", "withChart": 0,
}
OTHER = {
    "date": "2000/01/01", "time": "12:00:00", "zone": "+00:00",
    "lat": "33s52", "lon": "151e12", "hsys": 3,
    "targetDate": "2036/05/18", "targetTime": "08:45:00", "withChart": 0,
}

CASES = [
    ("michon_default", "michon", reference.build_michon, BASE, {}),
    ("michon_swap", "michon", reference.build_michon, BASE, {"mzSwap": 1}),
    ("michon_swap_equal", "michon", reference.build_michon, OTHER,
     {"orb": 2.25, "mzSwap": 1, "mzEqual": 1}),
    ("michon_mc_middle", "michon", reference.build_michon, BASE, {"hsys": 8}),
    ("jay_southern_fortuna", "jayprofection", reference.build_jay, OTHER, {"hsys": 24, "southchart": 1}),
    ("neroman_default", "neroman", reference.build_neroman, BASE, {}),
    ("neroman_declination", "neroman", reference.build_neroman, OTHER,
     {"nerK": 260, "nerT0": 1.1, "nerKeepDec": 1, "orb": 2.25, "maxAge": 60}),
    ("bezza_default", "bezzafigure", reference.build_bezza, BASE, {}),
    ("bezza_custom", "bezzafigure", reference.build_bezza, OTHER, {"orb": 2.0}),
    ("jay_default", "jayprofection", reference.build_jay, BASE, {}),
    ("jay_custom", "jayprofection", reference.build_jay, OTHER, {"jayFrom": 5}),
]

cases = []
for name, method, builder, base, options in CASES:
    params = {**base, **options}
    cases.append({"name": name, "method": method, "params": params, "expected": builder(params)})

target = pathlib.Path(__file__).resolve().parents[2] / "rust/horosa-western/test-data/directed-figures-v3132.json"
target.write_text(json.dumps({"source": "StarQue v3.13.2 af88b0de", "cases": cases},
                             ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(target)
