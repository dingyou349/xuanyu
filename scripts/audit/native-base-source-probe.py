"""Record current reference answers for the eight observed native failures.

Run by the main agent, after its other source calculations. This reads existing
fixture inputs and reference code, never writes in the reference tree, and does
not use Rust results as expectations. Output is a diagnostic probe, not a full
replacement for the wider historical test corpora.
"""
import argparse
import copy
import datetime as clock_module
from datetime import datetime as RealDatetime
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import traceback
from types import ModuleType, SimpleNamespace
import unicodedata

sys.dont_write_bytecode = True
WORKSPACE = Path(__file__).resolve().parents[2]
PROBE_DIR = Path(__file__).resolve().parent


def cases(path):
    return {case['id']: case for case in json.loads((WORKSPACE / path).read_text(encoding='utf-8'))['cases']}


def install_cherry_transport():
    """Stand in for CherryPy request/response plumbing, never source calculations."""
    cherry = ModuleType('cherrypy')
    cherry.request = SimpleNamespace(method='POST', json=None)
    cherry.response = SimpleNamespace(headers={})
    cherry.expose = lambda fn: fn
    cherry.config = lambda **_: (lambda fn: fn)
    cherry.tools = SimpleNamespace(json_in=lambda: (lambda fn: fn))
    sys.modules['cherrypy'] = cherry
    return cherry


def full_main(args, reference, output):
    """Collect the same original inputs, without replacing the old fixtures."""
    sys.path[:0] = [str(reference / 'astropy'), str(reference / 'flatlib-ctrad2')]
    import swisseph
    from flatlib import const
    from flatlib.chart import Chart
    from flatlib.ephem import swe
    from flatlib.lists import ObjectList, HouseList
    from flatlib.object import GenericObject, House
    from flatlib.tools import arabicparts
    from astrostudy.perchart import PerChart, push_classical_request, pop_classical_request, _optional_float
    if swisseph.version != '2.10.03':
        raise SystemExit(f'Expected Swiss 2.10.03; got {swisseph.version}')

    files = {
        'ephemeris': 'web/src-tauri/test-data/ephemeris-oracle.json',
        'objects': 'web/src-tauri/test-data/western-objects-oracle.json',
        'lots': 'rust/horosa-western/test-data/western-lots-oracle.json',
        'india': 'rust/horosa-india/test-data/india-coordinator-oracle.json',
        'bazi': 'web/src-tauri/test-data/bazi-calendar-oracle.json',
    }
    families = list(files) if args.family == 'all' else [args.family]
    observations = {}
    failures = []

    def load(family):
        return json.loads((WORKSPACE / files[family]).read_text(encoding='utf-8'))

    def point(obj):
        keys = ('id', 'type', 'lon', 'lat', 'ra', 'decl', 'sign', 'signlon',
                'lonspeed', 'latspeed', 'raspeed', 'declspeed', 'azimuth',
                'altitudeTrue', 'altitudeAppa', 'house', 'size', 'hsys', 'hsysFallback')
        return {key: getattr(obj, key) for key in keys if hasattr(obj, key)}

    def snapshot(chart):
        helpers = {'Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Syzygy', 'Pars Fortuna'}
        keep = ('id', 'type', 'lon', 'lat', 'ra', 'decl', 'sign', 'signlon', 'size', 'hsys')
        def limited(obj):
            return {key: getattr(obj, key) for key in keep if hasattr(obj, key)}
        return {'objects': sorted((limited(o) for o in chart.objects if o.id in helpers), key=lambda o: o['lon']),
                'angles': sorted((limited(o) for o in chart.angles), key=lambda o: o['lon']),
                'houses': sorted((limited(o) for o in chart.houses), key=lambda o: o['lon']),
                'geo': {'lat': chart.pos.lat, 'lon': chart.pos.lon}}

    def chart(params):
        swisseph.close()
        swe.setPath(str(args.ephe_path.resolve()))
        token = push_classical_request(params)
        try:
            return PerChart(copy.deepcopy(params))
        finally:
            pop_classical_request(token)

    def each(family, label, rows, capture, expect_error=False):
        out = []
        for index, case in enumerate(rows, 1):
            case_id = case['id']
            print(f'{family}/{label} {index}/{len(rows)} {case_id}', file=sys.stderr, flush=True)
            try:
                value = capture(case)
                out.append({'id': case_id, 'params': case.get('params'), 'sourceSucceeded': True, 'value': value})
            except Exception as exc:
                out.append({'id': case_id, 'params': case.get('params'), 'sourceSucceeded': False,
                            'errorType': type(exc).__name__, 'error': str(exc), 'traceback': traceback.format_exc()})
                if not expect_error:
                    failures.append(f'{family}/{label}/{case_id}')
        return out

    if 'ephemeris' in families:
        def ephemeris_case(case):
            per = chart(case['params'])
            objects = {obj.id: obj for obj in per.chart.objects}
            planets = []
            for old in case['planets']:
                if old['id'] not in objects:
                    raise LookupError(f"missing reference object {old['id']}")
                planets.append(point(objects[old['id']]))
            return {'jd': per.chart.date.jd, 'jdn': per.chart.date.date.jdn,
                    'isDiurnal': per.isDiurnal, 'planets': planets,
                    'houses': [point(o) for o in per.chart.houses],
                    'axes': [point(o) for o in per.chart.angles], 'hsys': per.chart.hsys,
                    'fortuna': per.chart.getObject(const.PARS_FORTUNA).lon}
        observations['ephemeris'] = {'cases': each('ephemeris', 'cases', load('ephemeris')['cases'], ephemeris_case)}

    if 'objects' in families:
        data = load('objects')
        def object_case(case):
            per = chart(case['params'])
            objects = [obj for obj in per.chart.objects if not ((obj.id == const.SUN and not per.hasSun)
                       or (obj.id == const.MOON and not per.hasMoon))] + list(per.chart.angles)
            objects.sort(key=lambda obj: obj.lon)
            return {'jd': per.chart.date.jd, 'isDiurnal': per.isDiurnal,
                    'objects': [point(o) for o in objects],
                    'houses': [point(o) for o in sorted(per.chart.houses, key=lambda h: h.lon)]}
        observations['objects'] = {'cases': each('objects', 'cases', data['cases'], object_case),
            'rejectedCases': each('objects', 'rejectedCases', data['rejectedCases'], object_case, expect_error=True)}

    if 'lots' in families:
        data = load('lots')
        original_init = Chart.__init__
        original_topo = PerChart._applyTopoMoon
        original_variants = PerChart._applyLotVariants

        def observed_init(obj, *pargs, **kwargs):
            original_init(obj, *pargs, **kwargs)
            obj._lots_initial = snapshot(obj)
            obj._lots_initial_day = obj.isDiurnal()
            obj._lots_initial_parts = [{'id': p.id, 'house': getattr(p, 'house', None)} for p in obj.pars]

        def observed_topo(per):
            per.chart._lots_before_topo = snapshot(per.chart)
            original_topo(per)
            per.chart._lots_after_topo = snapshot(per.chart)

        def observed_variants(per):
            per.chart._lots_formula = snapshot(per.chart)
            original_variants(per)

        def lot_case(case):
            per = chart(case['params'])
            current = snapshot(per.chart)
            current['_lotsInitialChart'] = per.chart._lots_initial
            current['_lotsTopoChart'] = per.chart._lots_formula
            return {'chart': current, 'isDiurnal': per.isDiurnal,
                    'initialIsDiurnal': per.chart._lots_initial_day,
                    'initialParts': per.chart._lots_initial_parts,
                    'beforeTopo': {'houses': per.chart._lots_before_topo['houses']},
                    'expected': [copy.deepcopy(p.__dict__) for p in per.getPars(per.chart)]}

        try:
            Chart.__init__ = observed_init
            PerChart._applyTopoMoon = observed_topo
            PerChart._applyLotVariants = observed_variants
            lot_rows = each('lots', 'cases', data['cases'], lot_case)
            rejected = each('lots', 'rejectedCases', data['rejectedCases'], lot_case, expect_error=True)
        finally:
            Chart.__init__ = original_init
            PerChart._applyTopoMoon = original_topo
            PerChart._applyLotVariants = original_variants

        def boundary_case(case):
            raw = case['chart']['_lotsInitialChart']
            source_chart = Chart.__new__(Chart)
            source_chart.pos = SimpleNamespace(**raw['geo'])
            source_chart.objects = ObjectList([GenericObject.fromDict(p) for p in raw['objects']])
            source_chart.angles = ObjectList([GenericObject.fromDict(p) for p in raw['angles']])
            source_chart.houses = HouseList([House.fromDict(p) for p in raw['houses']])
            # The synthetic boundary fixture supplies sect but has no date or
            # sidereal context. Keep its explicit sect as the formula input;
            # current Chart.isDiurnal requires a date and would invent one.
            source_chart.isDiurnal = lambda: case['isDiurnal']
            params = copy.deepcopy(case['params'])
            token = push_classical_request(params)
            try:
                source_chart.pars = ObjectList([arabicparts.getPart(pid, source_chart) for pid in arabicparts.LIST_PARS])
                per = PerChart.__new__(PerChart)
                per.chart, per.data, per.isDiurnal = source_chart, params, source_chart.isDiurnal()
                per._sunPosBeams = params['underBeamsOrb']
                original_variants(per)
                current = snapshot(source_chart)
                current['_lotsInitialChart'] = raw
                current['_lotsTopoChart'] = raw
                return {'chart': current, 'isDiurnal': per.isDiurnal,
                        'sectBasis': 'existing boundary input; no synthetic date',
                        'expected': [copy.deepcopy(p.__dict__) for p in source_chart.pars]}
            finally:
                pop_classical_request(token)

        boundary = each('lots', 'boundaryCases', data['boundaryCases'], boundary_case)
        float_rows = []
        import math
        for old in data['floatParsing']:
            raw = old[0]
            value = _optional_float(raw)
            kind = ('none' if value is None else 'nan' if math.isnan(value) else 'positiveInf' if value == math.inf
                    else 'negativeInf' if value == -math.inf else 'finite')
            float_rows.append([raw, kind, value if kind == 'finite' else None])
        observations['lots'] = {'cases': lot_rows, 'rejectedCases': rejected,
            'boundaryCases': boundary, 'floatParsing': float_rows, 'pythonUnicodeVersion': unicodedata.unidata_version}

    if 'india' in families:
        cherrypy = install_cherry_transport()
        from astrostudy.india import jyotish_engine as source
        from astrostudy.india.jyotish_parts import dashas as source_dashas
        from websrv.webindiasrv import IndiaAstroSrv
        def india_case(case):
            class FrozenDatetime(RealDatetime):
                @classmethod
                def now(cls, tz=None):
                    if tz is not None:
                        raise RuntimeError('Unexpected aware clock')
                    return RealDatetime.fromisoformat(case['nowLocal'])
            source.datetime = FrozenDatetime
            clock_module.datetime = FrozenDatetime
            # dashas.py imported this clock function directly before the global
            # datetime patch; inject the same requested local wall time there.
            source_dashas.now_at_zone = lambda _offset: RealDatetime.fromisoformat(case['nowLocal'])
            raw = case['params']
            data = dict(raw.get('options') or {}, **{k: v for k, v in raw.items() if k != 'options'})
            data.setdefault('lat', data.get('latitude'))
            data.setdefault('lon', data.get('longitude'))
            swisseph.close()
            swe.setPath(str(args.ephe_path.resolve()))
            cherrypy.request.json = copy.deepcopy(data)
            response = json.loads(IndiaAstroSrv().chart())
            return {'nowLocal': case['nowLocal'], 'normalizedParams': data,
                    'serviceSucceeded': 'err' not in response, 'response': response}
        india_rows = load('india')['cases'] if args.all else load('india')['cases'][:3]
        india_results = each('india', 'cases', india_rows, india_case)
        failures.extend(f"india/cases/{row['id']}/service" for row in india_results
                        if row['sourceSucceeded'] and not row['value']['serviceSucceeded'])
        observations['india'] = {'cases': india_results,
            'transport': 'CherryPy request/response/decorator shim; real jsonpickle and source service calculations',
            'clockBasis': 'service datetime.now and dashas.now_at_zone frozen to each existing nowLocal'}

    if 'bazi' in families:
        print('bazi/direct: starting Java source-service recorder', file=sys.stderr, flush=True)
        proc = subprocess.run(['node', str(PROBE_DIR / 'native-base-java-probe.mjs'), str(reference),
                               str(args.java_artifact.resolve()), '--all'], stdout=subprocess.PIPE,
                              text=True, encoding='utf-8', timeout=7200)
        if proc.returncode:
            failures.append(f'bazi recorder exit {proc.returncode}')
            observations['bazi'] = {'recorderError': f'exit {proc.returncode}'}
        else:
            observations['bazi'] = json.loads(proc.stdout)
            failures.extend(f"bazi/{row['id']} transport" for row in observations['bazi']['cases'] if 'transportError' in row)

    source_files = [
        'astropy/astrostudy/perchart.py', 'astropy/astrostudy/perchart_parts/lots.py',
        'astropy/astrostudy/perchart_parts/houses.py', 'astropy/astrostudy/perchart_parts/planets.py',
        'astropy/astrostudy/perchart_parts/aspects.py', 'astropy/astrostudy/perchart_parts/timing.py',
        'astropy/astrostudy/india/india_chart_kernel.py', 'astropy/astrostudy/india/jyotish_engine.py',
        'astropy/astrostudy/india/jyotish_parts/factors.py', 'astropy/astrostudy/india/primitives.py',
        'astropy/astrostudy/nakshatra.py', 'astropy/astrostudy/india/nakshatra_data.py',
        'astropy/astrostudy/india/varga.py', 'astropy/astrostudy/india/dasha_variants.py',
        'astropy/astrostudy/india/gochara.py', 'astropy/astrostudy/india/sarvatobhadra.py',
        'astropy/astrostudy/india/yoga_engine.py', 'astropy/astrostudy/civil_calendar.py',
        'astropy/websrv/webindiasrv.py', 'flatlib-ctrad2/flatlib/chart.py',
        'flatlib-ctrad2/flatlib/ephem/swe.py', 'flatlib-ctrad2/flatlib/ephem/eph.py',
        'flatlib-ctrad2/flatlib/ephem/ephem.py', 'flatlib-ctrad2/flatlib/ephem/tools.py',
        'flatlib-ctrad2/flatlib/tools/arabicparts.py', 'flatlib-ctrad2/flatlib/object.py',
        'flatlib-ctrad2/flatlib/lists.py', 'flatlib-ctrad2/flatlib/utils.py',
        'flatlib-ctrad2/flatlib/angle.py', 'flatlib-ctrad2/flatlib/const.py', 'flatlib-ctrad2/flatlib/datetime.py'
    ]
    hashes = {name: hashlib.sha256((reference / name).read_bytes()).hexdigest() for name in source_files}
    input_hashes = {files[family]: hashlib.sha256((WORKSPACE / files[family]).read_bytes()).hexdigest() for family in families}
    result = {'scope': 'current reference on existing inputs; old oracles retained; inspect each source result',
              'sampleOnly': not args.all,
              'families': families, 'pythonVersion': sys.version, 'swissephVersion': swisseph.version, 'referenceRoot': str(reference),
              'ephemerisPath': str(args.ephe_path.resolve()), 'sourceHashes': hashes, 'inputHashes': input_hashes,
              'probeHashes': {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in
                              [PROBE_DIR / 'native-base-source-probe.py', PROBE_DIR / 'native-base-java-probe.mjs']},
              'failures': failures, 'observations': observations}
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(result, ensure_ascii=False, indent=2, allow_nan=False) + '\n', encoding='utf-8')
    print(f'Recorded {output}; observations with errors: {len(failures)}', file=sys.stderr, flush=True)
    return bool(failures)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--reference-root', required=True, type=Path)
    parser.add_argument('--ephe-path', required=True, type=Path)
    parser.add_argument('--java-artifact', required=True, type=Path)
    parser.add_argument('--output', required=True, type=Path)
    parser.add_argument('--all', action='store_true', help='record every existing input, not only the first failures')
    parser.add_argument('--family', choices=['all', 'ephemeris', 'objects', 'lots', 'india', 'bazi'], default='all',
                        help='with --all collect one full family; india without --all collects its first three cases')
    args = parser.parse_args()
    reference, output = args.reference_root.resolve(), args.output.resolve()
    if output.is_relative_to(reference):
        raise SystemExit('Output must be outside the read-only reference')
    if output.exists():
        raise SystemExit('Output already exists; choose a new diagnostic path')
    if not args.all and args.family not in ('all', 'india'):
        raise SystemExit('--family other than india requires --all')
    if args.all or args.family == 'india':
        return full_main(args, reference, output)
    sys.path[:0] = [str(reference / 'astropy'), str(reference / 'flatlib-ctrad2')]
    import swisseph
    from flatlib.ephem import swe
    from astrostudy.perchart import PerChart, push_classical_request, pop_classical_request
    from astrostudy.india.primitives import classify_dignity
    if swisseph.version != '2.10.03':
        raise SystemExit(f'Expected Swiss 2.10.03; got {swisseph.version}')

    def chart(params):
        swisseph.close()
        swe.setPath(str(args.ephe_path.resolve()))
        token = push_classical_request(params)
        try:
            return PerChart(copy.deepcopy(params))
        finally:
            pop_classical_request(token)

    def point(obj):
        keys = ('id', 'type', 'lon', 'lat', 'ra', 'decl', 'sign', 'signlon',
                'lonspeed', 'latspeed', 'raspeed', 'declspeed', 'azimuth',
                'altitudeTrue', 'altitudeAppa', 'house', 'size', 'hsys')
        return {key: getattr(obj, key) for key in keys if hasattr(obj, key)}

    def observe(label, fn):
        print(f'Observing {label}', file=sys.stderr, flush=True)
        try:
            return {'ok': True, 'value': fn()}
        except Exception as exc:
            return {'ok': False, 'errorType': type(exc).__name__, 'error': str(exc),
                    'traceback': traceback.format_exc()}

    ephemeris = cases('web/src-tauri/test-data/ephemeris-oracle.json')
    wanted = ['tropical-house-0', 'tropical-house-3', 'sidereal-raman',
              'sidereal-true_citra', 'topocentric-moon', 'user-ayanamsa']

    def ephemeris_case(case):
        per = chart(case['params'])
        objects = {o.id: o for o in per.chart.objects}
        planets = []
        for expected in case['planets']:
            obj = objects.get(expected['id'])
            if obj is None:
                raise LookupError(f"missing reference object {expected['id']}")
            planets.append(point(obj))
        return {'params': case['params'], 'jd': per.chart.date.jd,
                'isDiurnal': per.isDiurnal, 'planets': planets,
                'houses': [point(o) for o in per.chart.houses],
                'axes': [point(o) for o in per.chart.angles],
                'fortuna': per.chart.getObject('Pars Fortuna').lon}

    observations = {'ephemeris': {key: observe(key, lambda c=ephemeris[key]: ephemeris_case(c)) for key in wanted}}
    object_case = cases('web/src-tauri/test-data/western-objects-oracle.json')['default']

    def object_probe():
        per = chart(object_case['params'])
        objects = list(per.chart.objects) + list(per.chart.angles)
        objects.sort(key=lambda item: item.lon)
        return {'params': object_case['params'], 'jd': per.chart.date.jd,
                'isDiurnal': per.isDiurnal, 'objects': [point(o) for o in objects],
                'houses': [point(o) for o in sorted(per.chart.houses, key=lambda h: h.lon)]}

    observations['westernObjects'] = observe('western objects default', object_probe)
    lot_case = cases('rust/horosa-western/test-data/western-lots-oracle.json')['random-21']

    def lot_probe():
        per = chart(lot_case['params'])
        return {'params': lot_case['params'], 'isDiurnal': per.isDiurnal,
                'lots': [copy.deepcopy(part.__dict__) for part in per.getPars(per.chart)]}

    observations['westernLots'] = observe('western lots random-21', lot_probe)

    def india_probes():
        cherrypy = install_cherry_transport()
        from astrostudy.india import jyotish_engine as source
        from astrostudy.india.jyotish_parts import dashas as source_dashas
        from websrv.webindiasrv import IndiaAstroSrv

        rows = cases('rust/horosa-india/test-data/india-coordinator-oracle.json')
        out = {}
        for label in ('display-d1', 'display-d2', 'display-d3'):
            case = rows[label]
            class FrozenDatetime(RealDatetime):
                @classmethod
                def now(cls, tz=None):
                    if tz is not None:
                        raise RuntimeError('Unexpected aware clock')
                    return RealDatetime.fromisoformat(case['nowLocal'])
            source.datetime = FrozenDatetime
            clock_module.datetime = FrozenDatetime
            source_dashas.now_at_zone = lambda _offset: RealDatetime.fromisoformat(case['nowLocal'])
            swisseph.close()
            swe.setPath(str(args.ephe_path.resolve()))
            cherrypy.request.json = copy.deepcopy(case['params'])
            response = json.loads(IndiaAstroSrv().chart())
            if 'err' in response:
                raise RuntimeError(f'{label}: {response["err"]}')
            out[label] = {'params': case['params'], 'nowLocal': case['nowLocal'], 'response': response}
        return out

    observations['india'] = observe('India service display-d1/d2/d3', india_probes)

    def dignity_probe():
        rows = []
        for planet in ('North Node', 'South Node'):
            for degree in (None, 'bad', 0):
                try:
                    rows.append({'planet': planet, 'sign': '', 'degree': degree,
                                 'result': classify_dignity(planet, '', degree)})
                except Exception as exc:
                    rows.append({'planet': planet, 'sign': '', 'degree': degree,
                                 'errorType': type(exc).__name__, 'error': str(exc)})
        for value in ('\0', '\x1f', '\u200b'):
            try:
                float(value)
            except ValueError as exc:
                rows.append({'float': value, 'errorType': type(exc).__name__, 'error': str(exc)})
        return rows

    observations['dignityAndFloat'] = observe('dignity and float boundaries', dignity_probe)

    def java_probe():
        proc = subprocess.run(['node', str(PROBE_DIR / 'native-base-java-probe.mjs'), str(reference),
                               str(args.java_artifact.resolve())], capture_output=True, text=True, encoding='utf-8', timeout=120)
        if proc.returncode:
            raise RuntimeError(f'Java probe exited {proc.returncode}: {proc.stderr}')
        return json.loads(proc.stdout)

    observations['javaBazi'] = observe('Java bazi julian-before-lichun', java_probe)
    source_files = [
        'astropy/astrostudy/perchart.py', 'astropy/astrostudy/perchart_parts/lots.py',
        'astropy/astrostudy/india/india_chart_kernel.py', 'astropy/astrostudy/india/jyotish_engine.py',
        'astropy/astrostudy/india/jyotish_parts/factors.py', 'astropy/astrostudy/india/primitives.py',
        'astropy/astrostudy/nakshatra.py', 'astropy/astrostudy/india/nakshatra_data.py',
        'astropy/websrv/webindiasrv.py', 'flatlib-ctrad2/flatlib/chart.py',
        'flatlib-ctrad2/flatlib/ephem/swe.py', 'flatlib-ctrad2/flatlib/ephem/ephem.py',
        'flatlib-ctrad2/flatlib/ephem/tools.py', 'flatlib-ctrad2/flatlib/tools/arabicparts.py'
    ]
    hashes = {name: hashlib.sha256((reference / name).read_bytes()).hexdigest() for name in source_files}
    inputs = [WORKSPACE / path for path in ('web/src-tauri/test-data/ephemeris-oracle.json',
        'web/src-tauri/test-data/western-objects-oracle.json', 'web/src-tauri/test-data/bazi-calendar-oracle.json',
        'rust/horosa-western/test-data/western-lots-oracle.json', 'rust/horosa-india/test-data/india-coordinator-oracle.json')]
    data = {'scope': 'same-input diagnostic samples; not full source corpora', 'pythonVersion': sys.version, 'swissephVersion': swisseph.version,
            'referenceRoot': str(reference), 'ephemerisPath': str(args.ephe_path.resolve()),
            'sourceHashes': hashes, 'inputHashes': {str(p.relative_to(WORKSPACE)): hashlib.sha256(p.read_bytes()).hexdigest() for p in inputs},
            'probeHashes': {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in
                            [PROBE_DIR / 'native-base-source-probe.py', PROBE_DIR / 'native-base-java-probe.mjs']},
            'observations': observations}
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + '\n', encoding='utf-8')
    failed = [key for key, value in observations.items() if key != 'ephemeris' and not value['ok']]
    failed += [f'ephemeris/{key}' for key, value in observations['ephemeris'].items() if not value['ok']]
    print(f'Recorded {output}; failed probes: {failed}', file=sys.stderr, flush=True)
    return bool(failed)


if __name__ == '__main__':
    raise SystemExit(main())
