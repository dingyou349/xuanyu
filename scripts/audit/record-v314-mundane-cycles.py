"""Independent StarQue 3.14 mundane tables/meteorology capture.

Usage: embedded-python -B record-v314-mundane-cycles.py <reference-root> <output>
This script never imports the Rust implementation or reads native outputs.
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
if len(sys.argv) != 3:
    raise SystemExit(__doc__)
reference = Path(sys.argv[1]).resolve()
output = Path(sys.argv[2]).resolve()
repository = Path(__file__).resolve().parents[2]
if output.is_relative_to(reference):
    raise SystemExit('Capture must not modify the reference checkout')
sys.path[:0] = [str(reference / 'astropy'), str(reference / 'flatlib-ctrad2')]
with contextlib.redirect_stdout(io.StringIO()):
    import swisseph
    from astrostudy import mundane_cycles as M, meteorology as W
    from astrostudy import chart_details as C, directed_figures as D
    from astrostudy.perpredict import STATIC_TIME_KEY_SCALES

source_paths = ['astropy/astrostudy/' + name for name in [
    'mundane_cycles.py', 'meteorology.py', 'chart_details.py', 'directed_figures.py',
    'perchart.py', 'perpredict.py', 'pd_engine.py', 'civil_calendar.py',
    'astroextra_parts/common.py']]
source_paths += ['flatlib-ctrad2/flatlib/' + name for name in [
    'datetime.py', 'ephem/swe.py', 'dignities/essential.py']]
hashes = {name: hashlib.sha256((reference / name).read_bytes()).hexdigest() for name in source_paths}
data = dict(source='StarQue v3.14 mundane_cycles and meteorology', sourceSha256=hashes,
            swissVersion=swisseph.version, referenceSession='Swiss close before each independent request',
            cases=[], arithmetic=[], ranges=[], phases=[], weatherConditions=[], terms=[], frames=[], cacheWitnesses=[])
base = dict(date='1975/02/10', time='21:15:00', zone='-08:00', lat='47n36', lon='122w20',
            hsys=3, targetDate='2000/06/15', targetTime='13:45:12')
requests = []


def add(name, table, **patch):
    params = dict(base, table=table)
    chartless = patch.pop('chartless', False)
    params.update(patch)
    if chartless:
        for key in ['date', 'time', 'zone', 'lat', 'lon', 'hsys']:
            params.pop(key, None)
    requests.append((name, params))


for table in M.TABLES:
    for variant in ['improved', 'classic']:
        add(table + '-' + variant, table, variant=variant)
for kind in M.CONJUNCTION_PAIRS:
    for variant in ['improved', 'classic']:
        add('triple-' + kind + '-' + variant, 'conjunctions', conjKind=kind, variant=variant, startYear=1960, endYear=2030)
add('conjunction-window-repeat', 'conjunctions', startYear=1981, endYear=2030)
add('conjunction-window-classic', 'conjunctions', startYear=1981, endYear=2030, variant='classic')
add('conjunctions-bce', 'conjunctions', startYear=-1000, endYear=-990, chartless=True)
add('conjunctions-reform', 'conjunctions', startYear=1581, endYear=1583, chartless=True)
add('conjunctions-reversed', 'conjunctions', startYear=2030, endYear=1960, chartless=True)
for table in M.MEAN_TABLES:
    add('mean-' + table, 'meanConjunctions', meanTable=table, startYear=1000, endYear=1100, chartless=True)
add('mean-negative-index', 'meanConjunctions', meanTable='table7', startYear=-2000, endYear=-1800, chartless=True)
add('mean-capped-range', 'meanConjunctions', startYear=1900, endYear=9000, chartless=True)
for flood in M.FLOODS:
    for year in ['sidereal', 'solar', 'world']:
        add('turns-' + flood + '-' + year, 'turns', flood=flood, cycleYear=year, chartless=True)
for level in ['big', 'middle', 'lesser']:
    for year in ['sidereal', 'solar', 'world']:
        add('firdaria-' + level + '-' + year, 'firdaria', firdariaLevel=level, cycleYear=year, chartless=True)
    add('firdaria-' + level + '-capped', 'firdaria', firdariaLevel=level, firdariaYears=10000, chartless=True)
    add('firdaria-' + level + '-minimum', 'firdaria', firdariaLevel=level, firdariaYears=0, chartless=True)
add('firdaria-lesser-classic', 'firdaria', firdariaLevel='lesser', variant='classic', chartless=True)
for rate in M.PROFECTION_YEARS:
    for variant in ['improved', 'classic']:
        add('rate-' + rate + '-' + variant, 'profections', profRate=rate, variant=variant, targetDate='2026/01/01')
for anchor in ['changeAsc', 'changeMc', 'changeSign', 'greatAsc', 'greatMc', 'greatSign', 'ingress']:
    for variant in ['improved', 'classic']:
        add('anchor-' + anchor + '-' + variant, 'profections', profRate='annual', profBase=anchor,
            variant=variant, targetDate='2000/01/01')
for year in [1900, 2100]:
    for anchor in ['changeAsc', 'changeSign', 'greatSign', 'ingress']:
        add('classic-' + anchor + '-' + str(year), 'profections', profRate='annual', profBase=anchor,
            variant='classic', targetDate=f'{year}/06/15')
for lat, lon in [('47n36', '0e00'), ('47n36', '120e00'), ('33s52', '151e13'), ('78n00', '18e57')]:
    add('geo-asc-' + lat + '-' + lon, 'profections', profBase='greatAsc', profRate='annual', lat=lat, lon=lon)
    add('geo-mc-' + lat + '-' + lon, 'profections', profBase='greatMc', profRate='annual', lat=lat, lon=lon, variant='classic')
for table in ['thousands', 'worldYears', 'dawr', 'era']:
    for year in [-5000, -500, -1, 1701, 1849, 2007]:
        add(table + '-start-' + str(year), table, startYear=year, chartless=True)
add('dawr-start-b', 'dawr', dawrStart='b', chartless=True)
add('era-change', 'era', eraKind='change', chartless=True)
for table in ['parts', 'weather', 'directions']:
    add('chartless-' + table, table, chartless=True)
for point in M.INGRESS_POINTS:
    add('revolution-' + str(int(point)), 'revolution', ingressPoint=point, startYear=2020, chartless=True)
add('revolution-bce', 'revolution', startYear=-300, chartless=True)
add('revolution-reform', 'revolution', startYear=1582, ingressPoint=270, chartless=True)
for label, patch in [
    ('bce', dict(date='-0500/03/10', targetDate='-0300/06/15', zone='+03:00', lat='32n33', lon='44e25')),
    ('cross-era', dict(date='-0001/01/01', targetDate='0001/01/01', zone='+00:00')),
    ('reform', dict(date='1582/10/04', targetDate='1582/10/15', zone='+01:00')),
    ('southern-reading', dict(lat='33s52', lon='151e13', zone='+10:00', southchart=True)),
    ('sidereal-display', dict(zodiacal=1, siderealAyanamsa='lahiri')),
]:
    for table in ['parts', 'lunations', 'profections']:
        add(label + '-' + table, table, **patch)
for variant in ['improved', 'classic']:
    for months in M.WEATHER_MONTHS:
        add(f'weather-{months}-{variant}', 'weather', variant=variant, weatherMonths=months, targetDate='2036/03/08')
    for label, patch in [
        ('equator', dict(lat='0n00', lon='0e00', zone='+00:00', targetDate='2024/01/01')),
        ('southern', dict(lat='33s52', lon='151e13', zone='+10:00', targetDate='2024/06/15')),
        ('polar', dict(lat='78n00', lon='18e57', zone='+02:00', targetDate='2024/06/15')),
        ('bce', dict(date='-0500/03/10', targetDate='-0300/06/15', zone='+03:00', lat='32n33', lon='44e25')),
        ('reform', dict(date='1582/10/04', targetDate='1582/10/15', zone='+01:00')),
    ]:
        add('weather-' + label + '-' + variant, 'weather', variant=variant, weatherMonths=6, **patch)
for key in M.DIRECTION_KEYS:
    add('direction-' + key, 'directions', mpdKey=key, date='2025/03/20', time='09:01:00', lat='51n30', lon='0w07', zone='+00:00')
for label, patch in [
    ('placidus-mundane', dict(pdtype=1, pdProjection='placidus')),
    ('campanus-classic', dict(pdtype=1, pdProjection='campanus', pdFrame='campanus', pdGeometry='classic')),
    ('regiomontanus', dict(pdtype=0, pdProjection='regiomontanus', pdSignificators=['Desc', 'IC', 'Spirit'])),
    ('converse', dict(pdDirect=False, pdConverse=True, pdProjection='ptolemy')),
    ('ignored-extra-keys', dict(pdSignificators=['Sun', 'Moon', 'ASC', 'MC'])),
    ('southern', dict(lat='33s52', lon='151e13', zone='+10:00', southchart=True)),
    ('bce', dict(date='-0500/03/10', zone='+03:00', lat='32n33', lon='44e25')),
]:
    add('direction-' + label, 'directions', **patch)
add('unknown-options-fallback', 'profections', profRate='nope', profBase='nope', cycleYear='nope', variant='nope')
add('unknown-table-fallback', 'nope', conjKind='nope', startYear=2000, endYear=2005, chartless=True)
add('invalid-weather-option', 'weather', weatherMonths=99)
add('invalid-direction-option', 'directions', mpdKey='nope')

for index, (name, params) in enumerate(requests):
    started = time.perf_counter()
    # Adjacent Swiss se1 blocks overlap around astronomical year 0. An old
    # BCE file left open by a preceding request changes low longitude bits.
    # Isolate captures like separate reference processes, without changing
    # the calculation or deriving any expectation from the native result.
    swisseph.close()
    with contextlib.redirect_stdout(io.StringIO()):
        result = M.build_mundane_cycles(params)
    data['cases'].append(dict(name=name, params=params, result=result))
    if index % 16 == 0 or index + 1 == len(requests):
        print(f'Mundane {index + 1}/{len(requests)} {name} {len(result["rows"])} rows {time.perf_counter()-started:.2f}s', flush=True)

for year in [-200000, -100000, -10000, -5000, -500, -1, 0, 1, 1701, 1758, 1759, 1771, 1782, 1837, 1848, 1849, 1859, 1924, 1925, 1938, 1939, 1961, 2007, 2008, 2026, 2400]:
    data['arithmetic'].append(dict(year=year, thousands=M.thousands_row(year), world=M.world_year_row(year),
                                   dawrA=M.dawr_row(year, 1648), dawrB=M.dawr_row(year, 1660),
                                   hijra=M.era_row('hijra', year), change=M.era_row('change', year)))
for label, patch in [('modern', {}), ('bce', dict(date='-0500/03/10')), ('year-zero', dict(date='-0001/01/01')),
                     ('reform', dict(date='1582/10/04')), ('southern', dict(lat='33s52', lon='151e13', southchart=True))]:
    params = dict(base, **patch)
    swisseph.close()
    with contextlib.redirect_stdout(io.StringIO()):
        frame = D._natal_from_request(params)
        view = C.ChartView(frame, 'chaldean')
    data['frames'].append(dict(name=label, params=params,
                              result={key: frame[key] for key in ['jd', 'targetJd', 'phi', 'geolon', 'armc', 'epsTrue', 'epsMean', 'points']},
                              fortune=view.fortune))
cache_params = dict(base, date='-0001/01/01')
with contextlib.redirect_stdout(io.StringIO()):
    swisseph.close()
    cold = D._natal_from_request(cache_params)['points']['Jupiter']['lon']
    swisseph.close()
    D._natal_from_request(dict(base, date='-0500/03/10'))
    warm = D._natal_from_request(cache_params)['points']['Jupiter']['lon']
data['cacheWitnesses'].append(dict(params=cache_params, coldJupiter=cold, afterBceJupiter=warm))
for params in [{}, dict(startYear=0, endYear=9000), dict(startYear=2100, endYear=2000),
               dict(startYear=-5000, endYear=5000), dict(startYear='bad', endYear=None), dict(startYear='1900.75', endYear='1950.9')]:
    data['ranges'].append(dict(params=params, targetYear=2000, result=M._year_range(params, 2000)))
for jd in [1500000.5, 2299159.5, 2451545.0, 2464760.0]:
    for phase in [0., 90., 180., 270.]:
        data['phases'].append(dict(jd=jd, phase=phase, result=M._phase_time(phase, jd)))
for sign, terms in enumerate(W.EGYPTIAN_TERMS):
    for edge in [0] + [entry[0] for entry in terms]:
        for delta in [-1e-8, 0., 1e-8]:
            lon = sign * 30 + edge + delta
            data['terms'].append(dict(lon=lon, lord=W.egyptian_term(lon)))
for jd in [swisseph.julday(2024, 3, 24, 12.), 2464760., 2451545., 2460500., 2460670.]:
    for name in W.MEAN_SPEEDS:
        for classic in [False, True]:
            armc = swisseph.houses_ex(jd, 39.9, 116.4, b'W')[1][2]
            data['weatherConditions'].append(dict(jd=jd, planet=name, lat=39.9, lon=116.4, armc=armc, classic=classic,
                                                   result=W.lord_conditions(name, jd, 39.9, 116.4, armc, classic)))

constants = {key: getattr(M, key) for key in ['CHALDEAN', 'CHALDEAN_NODES', 'FIRDARIA_ORDER', 'FIRDARIA_YEARS',
             'QUARTER_ORDER', 'SIDEREAL_YEAR', 'TROPICAL_YEAR', 'WORLD_YEAR', 'FLOODS', 'TURN_YEARS', 'MAX_RANGE_YEARS',
             'CONJUNCTION_PAIRS', 'CONJUNCTION_STEP', 'TRIPLE_GAP', 'CONJUNCTION_LEAD', 'MEAN_TABLES', 'MEAN_FIRST_ID',
             'LESSER_CLASSIC', 'PROFECTION_YEARS', 'PROFECTION_ROWS', 'CHANGE_WINDOW', 'GREAT_WINDOW', 'ERA_BASE',
             'MERCURY_TERM', 'MUNDANE_PART_FORMULAS', 'DAWR_STARTS', 'TABLES', 'WEATHER_MONTHS', 'SYNODIC_MONTH', 'METONIC_MONTHS']}
constants.update(weatherTerms=W.EGYPTIAN_TERMS, weatherStarLookup=W.STAR_LOOKUP,
                 weatherStarsClassic=list(W.STAR_NATURES.items()), weatherStarsImproved=list(W.star_natures(False).items()),
                 directionKeys={key: STATIC_TIME_KEY_SCALES[key] for key in M.DIRECTION_KEYS}, sourceSha256=hashes)
catalog_path = repository / 'rust/horosa-western/src/mundane-cycles-v314-data.json'
catalog_path.write_text(json.dumps(constants, ensure_ascii=False, separators=(',', ':'), allow_nan=False), encoding='utf-8')
output.parent.mkdir(parents=True, exist_ok=True)
output.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':'), allow_nan=False), encoding='utf-8')
print(json.dumps({key: len(data[key]) for key in ['cases', 'arithmetic', 'ranges', 'phases', 'weatherConditions', 'terms', 'frames']}), flush=True)
print(f'Saved {output.stat().st_size} bytes', flush=True)
