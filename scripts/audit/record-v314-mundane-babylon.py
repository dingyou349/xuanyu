"""Record independent v3.14 sky tables; never reads native calculation output.

Usage: embedded-python -B record-v314-mundane-babylon.py <reference-root> <output> babylon
"""
import contextlib
import hashlib
import io
import json
from pathlib import Path
import sys
import time

sys.dont_write_bytecode = True
sys.stdout.reconfigure(encoding='utf-8')
if len(sys.argv) != 4 or sys.argv[3] != 'babylon':
    raise SystemExit(__doc__)
reference = Path(sys.argv[1]).resolve()
output = Path(sys.argv[2]).resolve()
if output.is_relative_to(reference):
    raise SystemExit('Capture output must not modify the reference checkout')
repository = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(reference / 'astropy'), str(reference / 'flatlib-ctrad2')]
with contextlib.redirect_stdout(io.StringIO()):
    import swisseph
    from astrostudy import babylon_tables as B
    from flatlib.datetime import Datetime

source_paths = ['astropy/astrostudy/babylon_tables.py',
                'astropy/astrostudy/astroextra_parts/common.py',
                'astropy/astrostudy/civil_calendar.py',
                'flatlib-ctrad2/flatlib/datetime.py',
                'flatlib-ctrad2/flatlib/ephem/swe.py']
hashes = {name: hashlib.sha256((reference / name).read_bytes()).hexdigest() for name in source_paths}


def serialize(value):
    return json.loads(json.dumps(value, default=vars, allow_nan=False))


base = dict(date='1975/02/10', time='21:15:00', zone='-08:00', lat='47n36', lon='122w20')
inputs = [
    ('seattle-1950', dict(date='1950/01/01', time='00:00:00', zone='+00:00')),
    ('seattle-1975', {}),
    ('beijing-1990', dict(date='1990/01/01', time='12:00:00', zone='+08:00', lat='30n00', lon='120e00')),
    ('sydney-1962', dict(date='1962/11/03', time='05:40:00', zone='+10:00', lat='33s52', lon='151e13')),
    ('leap-2024', dict(date='2024/02/29', time='12:34:56', zone='+03:00', lat='32n33', lon='44e25')),
    ('bce-500', dict(date='-500/03/10', time='12:00:00', zone='+03:00', lat='32n33', lon='44e25')),
    ('cross-era', dict(date='0030/03/10', time='12:00:00', zone='+03:00', lat='32n33', lon='44e25')),
    ('reform-before', dict(date='1582/10/04', time='23:59:59', zone='+01:00', lat='41n54', lon='12e30')),
    ('reform-after', dict(date='1582/10/15', time='00:00:01', zone='+01:00', lat='41n54', lon='12e30')),
    ('helsinki-delayed', dict(date='2024/06/20', time='23:00:00', zone='+03:00', lat='60n10', lon='24e56')),
    ('polar-north', dict(date='2024/06/20', time='23:00:00', zone='+02:00', lat='69n39', lon='18e57')),
    ('polar-south', dict(date='2024/12/21', time='00:00:00', zone='-04:30', lat='78s00', lon='68w00')),
    ('threshold-65', dict(date='2024/06/20', time='23:00:00', zone='+03:00', lat=65.0, lon=24.0)),
    ('threshold-over-65', dict(date='2024/06/20', time='23:00:00', zone='+03:00', lat=65.000001, lon=24.0)),
    ('threshold-minus65', dict(date='2024/12/21', time='23:00:00', zone='-03:00', lat=-65.0, lon=-68.0)),
    ('threshold-under-minus65', dict(date='2024/12/21', time='23:00:00', zone='-03:00', lat=-65.000001, lon=-68.0)),
]
data = dict(source='StarQue v3.14.0 babylon_tables', sourceSha256=hashes,
            swissVersion=swisseph.version, cases=[], paths=[], beru=[], precession=[], heliacal=[])
for index, (name, patch) in enumerate(inputs):
    params = dict(base, **patch)
    started = time.perf_counter()
    with contextlib.redirect_stdout(io.StringIO()):
        result = B.build_babylon_tables(params)
    assert len(result['paths']) == 7 and len(result['ziqpu']['rows']) == 26 and len(result['goalYear']) == 8, name
    assert len(result['phenomena']) == 5, name
    data['cases'].append(dict(name=name, params=params, result=serialize(result)))
    print(f'Babylon {index + 1}/{len(inputs)} {name} {time.perf_counter() - started:.2f}s', flush=True)

for decl in [-90, -23, -17.00000001, -17, -16.99999999, 0, 16.99999999, 17, 17.00000001, 20, 90]:
    path, margin = B.path_of(decl)
    data['paths'].append(dict(decl=decl, path=path, margin=margin))
for degree in [0, 0.3, 0.5, 1.5, 2.5, 29.5, 30, 30.5, 59.5, 90.5, 359.499999, 359.5, 359.8, 360, 720.3]:
    data['beru'].append(dict(degree=degree, result=B._beru(degree)))
for jd in [1500000.5, 2000000.5, 2433282.5, 2451545, 2500000.5]:
    for ra, decl in [(62.165375, 47.7125), (80.440417, 41.804583), (79.17233, 45.99799)]:
        data['precession'].append(dict(jd=jd, ra=ra, decl=decl, result=B._precess(ra, decl, jd)))

# Direct primitive witnesses include both the new reference flags and the
# existing high-precision 1/2 entry, so extending the wrapper cannot alter it.
jd = Datetime(base['date'], base['time'], base['zone']).jd
geo = (-122 - 20 / 60, 47 + 36 / 60, 0.0)
for name in ['Mercury', 'Venus', 'Mars']:
    for kind in ([1, 2, 3, 4] if name in B.INNER else [1, 2]):
        for flags in [B.FLAGS, B.FLAGS | 256] if kind in [1, 2] else [B.FLAGS]:
            value = swisseph.heliacal_ut(jd, geo, B.HELIACAL_ATMO, B.HELIACAL_OBSERVER, name, kind, flags)
            data['heliacal'].append(dict(jd=jd, geo=geo, atmo=B.HELIACAL_ATMO,
                                         observer=B.HELIACAL_OBSERVER, planet=name, event=kind,
                                         flags=flags, result=list(value[:3])))

catalog = dict(sourceSha256=hashes[source_paths[0]], ziqpuStars=B.ZIQPU_STARS, ziqpuIds=B.ZIQPU_IDS,
               goalPeriods=B.GOAL_PERIODS, synodic=B.SYNODIC, sidereal=B.SIDEREAL,
               atmosphere=B.HELIACAL_ATMO, observer=B.HELIACAL_OBSERVER)
catalog_path = repository / 'rust/horosa-western/src/babylon-tables-v314-data.json'
catalog_path.write_text(json.dumps(catalog, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
output.parent.mkdir(parents=True, exist_ok=True)
output.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print(json.dumps(dict(cases=len(data['cases']), paths=len(data['paths']), beru=len(data['beru']),
                     precession=len(data['precession']), heliacal=len(data['heliacal']), bytes=output.stat().st_size)), flush=True)
