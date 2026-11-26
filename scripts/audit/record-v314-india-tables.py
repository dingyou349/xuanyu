"""Record independent v3.14 Indian tables and transit expectations.

Usage: embedded-python -B record-v314-india-tables.py <reference-root> <output>
No native outputs are read. Production rule descriptors are exported separately.
"""
import contextlib
import hashlib
import io
import json
from pathlib import Path
import random
import sys

sys.dont_write_bytecode = True
sys.stdout.reconfigure(encoding="utf-8")
if len(sys.argv) != 3:
    raise SystemExit(__doc__)
root = Path(sys.argv[1]).resolve()
output = Path(sys.argv[2]).resolve()
if output.is_relative_to(root):
    raise SystemExit("Capture output must not modify the reference checkout")
sys.path[:0] = [str(root / "astropy"), str(root / "flatlib-ctrad2")]
with contextlib.redirect_stdout(io.StringIO()):
    from flatlib import const
    from astrostudy.india import extra_tables as E
    from astrostudy.india import yoga_rule_table as Y
    from astrostudy.india import transit_events as T
    from astrostudy.india.india_chart_kernel import IndiaChartKernel
    from astrostudy.india.jyotish_engine import JyotishEngine
    from astrostudy.india.varga import apply_varga_chart

files = ["astropy/astrostudy/india/" + name for name in (
    "extra_tables.py", "yoga_rule_table.py", "transit_events.py", "india_chart_kernel.py",
    "primitives.py", "varga.py", "jyotish_parts/factors.py")]
files += ["astropy/astrostudy/civil_calendar.py"]
hashes = {name: hashlib.sha256((root / name).read_bytes()).hexdigest() for name in files}
data = {"source": "StarQue v3.14.0 Indian tables", "sourceSha256": hashes,
        "cases": [], "ruleCharts": [], "transits": [], "segments": []}

def serial(value):
    return json.loads(json.dumps(value, default=vars, allow_nan=False))

base = dict(date="1975/02/10", time="21:15:00", zone="-08:00", lat="47n36", lon="122w20",
            hsys=5, zodiacal=1, tradition=False, predictive=False, siderealMode="lahiri")
births = [
    ("seattle", {}),
    ("beijing", dict(date="1990/05/15", time="12:00:00", zone="+08:00", lat="39n54", lon="116e24")),
    ("sydney", dict(date="1962/11/03", time="05:40:00", zone="+10:00", lat="33s52", lon="151e13")),
    ("delhi", dict(date="2004/08/21", time="23:10:00", zone="+05:30", lat="28n37", lon="77e13")),
    ("london", dict(date="1941/01/30", time="03:25:00", zone="+00:00", lat="51n30", lon="0w07")),
    ("quito", dict(date="2018/09/09", time="17:55:00", zone="-05:00", lat="0s13", lon="78w31")),
    ("polar-summer", dict(date="2024/06/21", time="12:00:00", zone="+00:00", lat="80n00", lon="0e00")),
    ("polar-winter", dict(date="2000/12/21", time="12:00:00", zone="+01:00", lat="78n13", lon="15e39")),
    ("sunrise", dict(date="2026/03/21", time="06:25:36", zone="+05:30", lat="28n37", lon="77e13")),
    ("south-day", dict(date="2027/12/27", time="21:16:00", zone="+00:00", lat="28s01", lon="150e00")),
    ("uranus-aquarius", dict(date="2006/03/01", time="12:00:00")),
    ("outer-retro", dict(date="2023/10/15", time="12:00:00")),
    ("reform-before", dict(date="1582/10/04", zone="+00:00")),
    ("reform-after", dict(date="1582/10/15", zone="+00:00")),
    ("bce", dict(date="-44/03/15", time="12:00:00", zone="+01:00", lat="41n54", lon="12e30", ad=-1)),
]
inputs = [(f"{name}-d{varga}", dict(base, **patch), varga) for name, patch in births for varga in (1, 9, 60)]
inputs += [(f"ayanamsa-{mode}", dict(base, siderealMode=mode), 9)
           for mode in ("raman", "krishnamurti", "fagan_bradley")]
for index, (name, params, varga) in enumerate(inputs):
    with contextlib.redirect_stdout(io.StringIO()):
        d1 = IndiaChartKernel(dict(params))
        display = IndiaChartKernel(dict(params))
        if varga != 1:
            apply_varga_chart(display, varga)
        engine = JyotishEngine(display, varga, d1)
        gulika = engine._gulika_lon()
        extra = E.build_extra_tables(d1, gulika)
        yoga = Y.build_yoga_table(display, d1)
        d1_json = serial(d1.to_response(params))
        display_json = serial(display.to_response(params))
    data["cases"].append(dict(name=name, params=dict(params, chartnum=varga), d1=d1_json,
                              display=display_json, gulika=gulika, extra=extra, yoga=yoga))
    if index % 12 == 0:
        print(f"India tables {index + 1}/{len(inputs)}", flush=True)

# Independent table descriptors: expressions and source-generated human text.
rules = []
for item in Y.YOGA_RULES:
    row = dict(item, group=Y.GROUPS[item["group"]], text=Y.describe(item["cond"]))
    if item["classic"] is not None:
        row["classicText"] = Y.describe(item["classic"])
    rules.append(row)
catalog_path = Path(__file__).resolve().parents[2] / "rust/horosa-india/src/india_yoga_rules_v314.json"
catalog_path.write_text(json.dumps(dict(sourceSha256=hashes[files[1]], rules=rules),
                                  ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")

# Vary all lagnas, real-vs-node counts, nested dispositors and directional aspects.
rng = random.Random(314111)
patterns = [[value] * 7 for value in range(12)]
patterns += [list(range(start, start + 7)) for start in range(12)]
patterns += [[0, 3, 6, 9, 0, 3, 6], [2, 5, 8, 11, 2, 5, 8],
             [1, 0, 5, 5, 1, 5, 5], [5, 0, 1, 11, 5, 5, 5],
             [0, 10, 1, 10, 1, 1, 8], [7, 2, 2, 1, 4, 1, 1],
             [7, 5, 2, 1, 4, 1, 1], [5, 5, 5, 3, 0, 5, 5]]
patterns += [[rng.randrange(12) for _ in range(7)] for _ in range(24)]
ids = list(E.SEVEN) + [Y.RA, Y.KE]
for asc in range(12):
    for i, pattern in enumerate(patterns):
        signs = dict(zip(ids, [p % 12 for p in pattern] + [i % 12, (i + 6) % 12]))
        chart = Y.RuleChart(signs, asc, i % 2 == 0)
        data["ruleCharts"].append(dict(signs=signs, asc=asc, diurnal=chart.diurnal,
            hits=[Y.evaluate(item["cond"], chart) for item in Y.YOGA_RULES],
            classic=[Y.evaluate(item["classic"] or item["cond"], chart) for item in Y.YOGA_RULES]))

# Rare rules need deliberately arranged geometry: ordinary chart sampling
# cannot establish that a twelve-body all/any expression is interpreted right.
# These are synthetic placements, not astronomical charts. Outputs still come
# only from the original evaluator; nodes remain excluded from seven-body counts.
targeted = [
    (0, [3, 0, 2, 2, 3, 0, 2], 1),
    (0, [0, 2, 4, 6, 8, 10, 10], 0), (0, [1, 3, 5, 7, 9, 11, 11], 0),
    *[(0, [(n + start) % 12 for n in [0, 0, 1, 1, 2, 2, 3]], 0) for start in (0, 3, 6, 9)],
    (0, [0, 0, 0, 0, 1, 1, 1], 0), (0, [1, 9, 1, 1, 9, 1, 3], 0),
    (0, [1, 6, 2, 1, 2, 0, 2], 0), (0, [8, 1, 1, 1, 1, 9, 4], 0),
    (0, [10, 4, 1, 1, 1, 1, 4], 0), (0, [0, 4, 8, 0, 4, 8, 0], 0),
    (9, [0, 0, 0, 1, 0, 0, 7], 0), (10, [0, 8, 2, 0, 8, 0, 0], 0),
    (5, [0, 0, 3, 0, 3, 0, 9], 0), (0, [4, 10, 0, 0, 0, 10, 0], 0),
    (4, [4, 0, 0, 0, 1, 0, 0], 0), (3, [0, 3, 0, 0, 0, 11, 0], 0),
    (0, [1, 6, 1, 6, 0, 1, 3], 0), (2, [0, 0, 2, 8, 0, 0, 0], 0),
    (0, [0, 11, 1, 0, 0, 3, 0], 0), (0, [8, 8, 1, 0, 1, 4, 1], 0),
    (1, [1, 0, 1, 1, 0, 10, 1], 0),
    (1, [0, 5, 8, 8, 5, 0, 0], 5),
    (4, [11, 0, 0, 8, 1, 11, 0], 1),
]
for asc, seven_signs, rahu in targeted:
    signs = dict(zip(ids, seven_signs + [rahu, (rahu + 6) % 12]))
    for diurnal in (False, True):
        chart = Y.RuleChart(signs, asc, diurnal)
        data["ruleCharts"].append(dict(signs=signs, asc=asc, diurnal=diurnal,
            hits=[Y.evaluate(item["cond"], chart) for item in Y.YOGA_RULES],
            classic=[Y.evaluate(item["classic"] or item["cond"], chart) for item in Y.YOGA_RULES]))
for variant in ("hits", "classic"):
    for index in range(111):
        outcomes = {case[variant][index] for case in data["ruleCharts"]}
        if outcomes != {False, True}:
            raise RuntimeError(f"Missing true/false {variant} witness for rule {index + 1}: {outcomes}")

transit_base = dict(base, date="2024/04/05", time="12:06:00", zone="+00:00")
transit_inputs = []
for planet in E.SEVEN:
    for kind in T.SPANS:
        transit_inputs.append((f"{planet}-{kind}", dict(transit_base, transitPlanet=planet, transitKind=kind, transitDays=90)))
for name, patch in [
    ("all-cap", dict(transitDays=366, transitKind=list(T.SPANS))),
    ("raman", dict(siderealAyanamsa="raman", transitPlanet="Moon", transitKind="nakshatra", transitDays=60)),
    ("local-midnight", dict(zone="+08:00", transitStart="2024/05/01", transitDays=1, transitKind=list(T.SPANS))),
    ("west-half-zone", dict(zone="-03:30", transitStart="2024/04/01", transitDays=30, transitPlanet="Mercury", transitKind="pada")),
    ("east-quarter-zone", dict(zone="+05:45", transitStart="2024/04/01", transitDays=30, transitPlanet="Mercury", transitKind="pada")),
    ("fallback", dict(transitDays="x", transitPlanet="Pluto", transitKind="nope")),
    ("clamp-high", dict(transitDays=99999, transitPlanet="Saturn")),
    ("clamp-low", dict(transitDays=-5, transitPlanet="Saturn")),
    ("reform", dict(date="1582/10/04", transitStart="1582/10/04", transitDays=30, transitPlanet="Moon", transitKind="sign")),
    ("bce", dict(date="-44/03/15", transitStart="-44/03/15", ad=-1, transitDays=30, transitPlanet="Sun", transitKind="sign")),
]:
    transit_inputs.append((name, dict(transit_base, **patch)))
for index, (name, params) in enumerate(transit_inputs):
    with contextlib.redirect_stdout(io.StringIO()):
        result = T.build_transit_events(params)
    data["transits"].append(dict(name=name, params=params, result=result))
    if index % 10 == 0:
        print(f"India transits {index + 1}/{len(transit_inputs)}", flush=True)
for kind, span in T.SPANS.items():
    for boundary in range(T.COUNTS[kind] + 1):
        for delta in (-1e-7, -1e-10, 0, 1e-10, 1e-7):
            lon = boundary * span + delta
            data["segments"].append(dict(kind=kind, lon=lon, index=T.segment(lon, kind)))
output.write_text(json.dumps(serial(data), ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
print(f"Recorded {len(data['cases'])} charts, {len(data['ruleCharts'])} rule geometries, "
      f"{len(data['transits'])} complete transit requests and {len(data['segments'])} boundaries.")
