"""Capture synthetic v3.14 transform/zodiac results without native output.

python -B scripts/audit/record-v314-transform-zodiac.py <reference-root> <transform|zodiac> <output> [zodiac-data-output]
"""
import contextlib
import hashlib
import io
import json
from pathlib import Path
import sys

sys.dont_write_bytecode = True
if len(sys.argv) not in (4, 5) or sys.argv[2] not in ("transform", "zodiac"):
    raise SystemExit(__doc__)
source = Path(sys.argv[1]).resolve()
mode = sys.argv[2]
sys.path[:0] = [str(source / "astropy"), str(source / "flatlib-ctrad2")]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.transform_charts import TRANSFORMS, MOMENT_KINDS, build_transform_chart
    from astrostudy.zodiac_systems import (ZODIAC_VERSIONS, build_zodiac_systems,
        IAU_NAMES, GROUP_SIGNS, B1875, J2000, version_start, locate, constellation_of,
        _point_equatorial, thirteen_house_cusps, thirteen_house, galactic_center_lon)
    from astrostudy.zodiac_data import IAU_BLOCKS

files = ["astropy/astrostudy/transform_charts.py", "astropy/astrostudy/zodiac_systems.py",
         "astropy/astrostudy/zodiac_data.py", "astropy/astrostudy/perchart.py"]
output = {"source": "v3.14.0 b22bf2d0", "mode": mode,
          "sourceSha256": {name: hashlib.sha256((source / name).read_bytes()).hexdigest() for name in files},
          "cases": []}
north = dict(date="1975/02/10", time="21:15:00", zone="-08:00", lat="47n36", lon="122w20", hsys=1)
south = dict(date="1962/11/03", time="05:40:00", zone="+10:00", lat="33s52", lon="151e13", hsys=1, southchart=1)
sidereal = dict(north, zodiacal=1, siderealAyanamsa="fagan_bradley", westNodeType="true")
requests = []
if mode == "transform":
    for label, base in [("north", north), ("south", south), ("sidereal", sidereal)]:
        for kind in [*TRANSFORMS, *MOMENT_KINDS]:
            requests.append((f"{label}-{kind}", dict(base, transformKind=kind,
                transformPlanet="Moon", transformHouse=4, transformVariant="improved")))
        for kind in ["inverted", "sunRise", "novien", "nodeHouses"]:
            requests.append((f"{label}-{kind}-classic", dict(base, transformKind=kind, transformVariant="classic")))
        requests.append((f"{label}-superimposed-shift", dict(base, transformKind="superimposed", transformPlanet="Venus", transformShift=1)))
    for label, patch in [("topomoon", {"topocentricMoon": 1}), ("lot-sign", {"lotProjection": "sign", "lotReversal": 0}),
                         ("fortune-houses", {"hsys": 24}), ("polar", {"date": "2000/12/21", "time": "12:00:00", "zone": "+01:00", "lat": "78n13", "lon": "15e39"})]:
        for kind in ["inverted", "nodeHouses", "novien", "geodeticLong"]:
            requests.append((f"{label}-{kind}", dict(north, **patch, transformKind=kind)))
    requests.extend([
        ("persona-sun", dict(north, transformKind="persona", transformPlanet="Sun")),
        ("bce-novien-edge", dict(north, date="0743/09/18", time="04:02:30", ad=-1,
                                zone="+05:00", lat="47n17", lon="69w03", hsys=8, transformKind="novien")),
        ("fallback-kind", dict(north, transformKind="unknown")),
        ("fallback-planet", dict(north, transformKind="superimposed", transformPlanet="unknown", transformShift="0")),
        ("equal-mc-locality", dict(north, hsys=8, transformKind="localityMc")),
        ("epoch-house-invalid-float", dict(north, transformKind="epoch", transformHouse="4.5")),
        ("polar-epoch", dict(north, lat="89n59", transformKind="epoch")),
        ("bce-persona", dict(north, date="0743/09/18", ad=-1, transformKind="persona", transformPlanet="Jupiter")),
    ])
    for hsys in [17, 18]:
        for kind in ["geodeticLong", "geodeticRa", "localityArmc", "localityMc"]:
            requests.append((f"sunshine-{hsys}-{kind}", dict(north, hsys=hsys, transformKind=kind)))
    for kind in ["inverted", "novien", "nodeHouses", "persona"]:
        requests.append((f"traditional-{kind}", dict(north, tradition=True, transformKind=kind)))
        requests.append((f"calibrated-{kind}", dict(sidereal, transformKind=kind,
            topocentricMoon=1, lotProjection="sign", lotReversal=0, termsVariant=4,
            houseCuspAdvance=0, orbScale=0.75, orbs={"Sun": 12, "Moon": 8})))
    builder = build_transform_chart
else:
    for version in ZODIAC_VERSIONS:
        requests.append((version, dict(north, zodiacVersion=version)))
    requests.extend([(label, dict(base, zodiacVersion="z13a")) for label, base in [
        ("south", south), ("sidereal", sidereal),
        ("modern", dict(north, date="2026/11/14", time="12:00:00")),
        ("bce", dict(north, date="0743/09/18", ad=-1)),
    ]])
    builder = build_zodiac_systems

    epochs = [B1875, J2000, 1479200.5, 2461358.5]
    boundaries = {"locations": [], "iau": [], "equatorial": [], "houses13": [], "centers": []}
    for jd in epochs:
        boundaries["centers"].append({"jd": jd, "lon": galactic_center_lon(jd)})
        for key, version in ZODIAC_VERSIONS.items():
            starts = [version_start(version, jd)]
            for length in version["lengths"]:
                starts.append(starts[-1] + length)
            for edge in starts:
                for epsilon in [-1e-7, 0.0, 1e-7]:
                    lon = (edge + epsilon) % 360
                    index, degree, equal = locate(version, lon, jd)
                    boundaries["locations"].append({"version": key, "jd": jd, "lon": lon,
                        "index": index, "deg": degree, "equalDeg": equal})
        for lon in [0.0, 89.99999, 180.0, 270.0, 359.99999]:
            for lat in [-17.0, 0.0, 17.0]:
                ra, dec = _point_equatorial(jd, lon, lat, 23.4392911)
                boundaries["equatorial"].append({"jd": jd, "lon": lon, "lat": lat,
                    "eps": 23.4392911, "ra": ra, "dec": dec})
    for low, high, floor, _ in IAU_BLOCKS:
        for hours, dec in [(low + 1e-6, floor + 1e-5), (high - 1e-6, floor + 1e-5),
                           ((low + high) / 2, floor - 1e-5)]:
            ra, dec = _point_equatorial(B1875, hours * 15.0, dec, 0.0)
            boundaries["iau"].append({"ra": ra, "dec": dec, "con": constellation_of(ra, dec)})
    for asc in [0.0, 149.2, 359.5]:
        cusps = thirteen_house_cusps(asc)
        for cusp in cusps:
            for epsilon in [-1e-7, 0.0, 1e-7]:
                lon = (cusp + epsilon) % 360
                boundaries["houses13"].append({"asc": asc, "lon": lon, "cusps": cusps,
                    "result": thirteen_house(lon, asc)})
    output["boundaries"] = boundaries
    if len(sys.argv) == 5:
        catalog = {"source": output["source"], "sourceSha256": output["sourceSha256"],
            "versions": [{"key": k, **v} for k, v in ZODIAC_VERSIONS.items()],
            "iauBlocks": IAU_BLOCKS, "iauNames": IAU_NAMES, "groups": GROUP_SIGNS}
        Path(sys.argv[4]).write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n",
                                    encoding="utf-8", newline="\n")

for index, (name, request) in enumerate(requests):
    with contextlib.redirect_stdout(io.StringIO()):
        result = builder(request.copy())
    serialized = json.loads(json.dumps(result, default=vars, ensure_ascii=False, allow_nan=False))
    output["cases"].append({"name": name, "params": request, "result": serialized})
    if index % 10 == 0 or index + 1 == len(requests):
        print(f"{mode}: {index + 1}/{len(requests)}", flush=True)
Path(sys.argv[3]).write_text(json.dumps(output, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
                           + "\n", encoding="utf-8", newline="\n")
