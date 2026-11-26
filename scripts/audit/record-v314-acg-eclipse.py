"""Record full v3.14 reference eclipse payloads without using the Rust port.

Usage: reference embedded Python -B this_file.py REFERENCE_ROOT OUTPUT
"""
import hashlib
import json
from pathlib import Path
import sys

root, output = Path(sys.argv[1]), Path(sys.argv[2])
if output.resolve().is_relative_to(root.resolve()):
    raise SystemExit('Capture output must not modify the reference checkout')
sys.path[:0] = [str(root / 'astropy'), str(root / 'flatlib-ctrad2')]
import flatlib.ephem.swe  # noqa: E402,F401: select the application's packaged ephemeris
import swisseph as swe  # noqa: E402
from astrostudy.acg.ACGraph import ACGraph  # noqa: E402
from astrostudy.acg import eclipse_path as eclipse  # noqa: E402

cases = [
    ('total-2017-west-zone', '2017/08/22', '-05:00', 'prenatal', 'any'),
    ('partial-1975', '1975/02/11', '+00:00', 'prenatal', 'any'),
    ('central-skips-partial', '1975/02/11', '+00:00', 'prenatal', 'central'),
    ('annular-north-polar', '2021/06/11', '+05:30', 'prenatal', 'central'),
    ('total-south-polar', '2021/12/05', '+13:00', 'prenatal', 'any'),
    ('total-2003-polar', '2003/11/24', '-03:30', 'prenatal', 'any'),
    ('hybrid-2023', '2023/04/21', '+08:00', 'prenatal', 'any'),
    ('postnatal-2024', '2024/01/01', '+00:00', 'postnatal', 'central'),
    ('no-colon-zone', '1990/03/01', '+0800', 'prenatal', 'any'),
    ('unknown-filter', '1975/02/11', '+00:00', 'prenatal', 'bogus'),
    ('off', '2024/01/01', '+08:00', 'off', 'any'),
    ('unknown-mode', '2024/01/01', '+08:00', 'sideways', 'central'),
    ('reform-1582', '1582/10/16', '+00:00', 'postnatal', 'any'),
    ('bce-44', '-0044/03/15', '+02:00', 'prenatal', 'any'),
    ('integer-zone', '2017/08/22', 8, 'prenatal', 'any'),
    ('numeric-fraction-zone', '2017/08/22', 5.5, 'prenatal', 'any'),
]
rows = []
boundary_cases = []
for name, date, zone, which, filter_ in cases:
    params = dict(date=date, time='00:00:00', zone=zone, lat='30n00', lon='120e00',
                  eclipse=which, eclipseFilter=filter_)
    graph = ACGraph(params)
    result = graph._eclipse()
    rows.append(dict(name=name, params=params, birthJd=graph.jd, expected=result))
    print(name, None if result is None else (result['type'], len(result['track']), len(result['north'])), flush=True)
    if name in ('total-2017-west-zone', 'annular-north-polar', 'total-south-polar'):
        for side in ('north', 'south'):
            for point in result[side][::10]:
                if abs(point['lat']) > 86:
                    continue
                def km(q):
                    import math
                    p1, p2 = map(math.radians, (q['lat'], point['lat']))
                    dl = math.radians(point['lon'] - q['lon'])
                    return math.acos(max(-1, min(1, math.sin(p1)*math.sin(p2)+math.cos(p1)*math.cos(p2)*math.cos(dl))))
                center = min(result['track'], key=km)
                bearing = eclipse._bearing(center, point)
                for shift in (-5.0, 5.0):
                    lat, lon = eclipse._destination(point['lat'], point['lon'], bearing, shift)
                    flag, tret, _ = swe.sol_eclipse_when_loc(result['jd'] - 0.3, (lon, lat, 0.0), eclipse.FLAG, False)
                    inside = bool(flag & eclipse.CENTRAL_KINDS) and abs(tret[0] - result['jd']) < 0.3
                    assert inside == (shift < 0), (name, side, point, shift)
                    boundary_cases.append(dict(name=name, lat=lat, lon=lon, eclipseJd=result['jd'], inside=inside))

files = ['astropy/astrostudy/acg/eclipse_path.py', 'astropy/astrostudy/acg/ACGraph.py',
         'flatlib-ctrad2/flatlib/ephem/swe.py', 'astropy/astrostudy/civil_calendar.py']
payload = dict(meta=dict(reference='starque-v3.14.0', swissVersion=swe.version,
                        files={f: hashlib.sha256((root / f).read_bytes()).hexdigest() for f in files}),
               cases=rows, boundaryCases=boundary_cases)
output.parent.mkdir(parents=True, exist_ok=True)
output.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(f'Recorded {len(rows)} complete payloads and {len(boundary_cases)} independent local-boundary witnesses.', flush=True)
