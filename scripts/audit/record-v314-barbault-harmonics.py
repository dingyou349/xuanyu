"""Capture independent 3.14 Barbault harmonics; never imports native outputs."""
import contextlib
import hashlib
import io
import json
from pathlib import Path
import sys

sys.dont_write_bytecode = True
sys.stdout.reconfigure(encoding='utf-8')
reference, output = map(lambda p: Path(p).resolve(), sys.argv[1:3])
if output.is_relative_to(reference):
    raise SystemExit('Do not modify the reference checkout')
sys.path[:0] = [str(reference / 'astropy'), str(reference / 'flatlib-ctrad2')]
with contextlib.redirect_stdout(io.StringIO()):
    import swisseph
    import flatlib.ephem.swe  # The application registers its bundled Swiss files at startup.
    from astrostudy.astroextra_parts.cycles import compute_barbault

cases = []
for names in [['Jupiter', 'Saturn'], ['Uranus', 'Neptune', 'Pluto'], ['Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto']]:
    for harmonic in range(1, 13):
        cases.append(dict(startYear=1999, endYear=2001, stepMonths=3, planets=names, harm=harmonic))
for harmonic in [None, 0, 13, 99, -1, '3', '3.0', 2.9, True, False]:
    cases.append(dict(startYear=2000, endYear=2000, stepMonths=12, harm=harmonic))
for start, end, center in [(-1, 1, 'geo'), (1500, 1501, 'geo'), (2000, 2001, 'helio')]:
    for harmonic in [1, 2, 3, 4]:
        cases.append(dict(startYear=start, endYear=end, stepMonths=6, center=center, harm=harmonic))
source = 'astropy/astrostudy/astroextra_parts/cycles.py'
data = dict(source='StarQue 3.14 independent Barbault harmonics',
            sourceSha256={source: hashlib.sha256((reference / source).read_bytes()).hexdigest()},
            initialization='flatlib.ephem activates the same bundled Swiss files as the application', cases=[])
jd=swisseph.julday(2000, 10, 1, 0)
data['witnesses']={str(flags):[dict(longitude=swisseph.calc_ut(jd,p,flags)[0][0],returnedFlags=swisseph.calc_ut(jd,p,flags)[1]) for p in [5,6]] for flags in [258,260]}
if any(not row['returnedFlags'] & swisseph.FLG_SWIEPH for row in data['witnesses']['258']):
    raise RuntimeError('Reference application Swiss ephemeris data is unavailable')
for i, params in enumerate(cases):
    swisseph.close()
    with contextlib.redirect_stdout(io.StringIO()):
        result = compute_barbault(params)
    data['cases'].append(dict(name=f'harmonic-{i}', params=params, result=result))
output.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':'))+'\n', encoding='utf-8')
print(f'Captured {len(cases)} independent complete harmonic responses')
