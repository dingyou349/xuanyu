"""Execute the original Prashna service and complete Tajaka pure layer directly.

Frozen clock and injected root-function callbacks are independent test inputs;
no source code or source calculation function is rewritten. Python is test-only.
"""
import argparse
import ast
import contextlib
import copy
import datetime as clock_module
import hashlib
import io
import itertools
import json
from pathlib import Path
import random
import sys
sys.dont_write_bytecode = True
from importlib.util import module_from_spec, spec_from_file_location
_spec = spec_from_file_location('source_tools', Path(__file__).with_name('generate-rust-india-yogas-oracle.py'))
_tools = module_from_spec(_spec)
_spec.loader.exec_module(_tools)
NOW = '2026-10-11 12:34:56.123456'


def main():
    parser = argparse.ArgumentParser()
    for opt in ('reference-root', 'ephe-path', 'output', 'tajaka-output', 'tables-output'):
        parser.add_argument('--' + opt, type=Path, required=True)
    args = parser.parse_args()
    ref, encode = _tools.setup(args)
    for path in (args.tajaka_output, args.tables_output):
        if path.resolve().is_relative_to(ref):
            raise SystemExit('Outputs must stay outside read-only reference')
    from flatlib import const
    from astrostudy.india import tajaka as tj, prashna as pr, jyotish_engine as jy
    from astrostudy.india.india_chart_kernel import IndiaChartKernel
    from astrostudy.india.varga import apply_varga_chart
    from websrv.webindiasrv import IndiaAstroSrv
    real_datetime = clock_module.datetime

    class FrozenDatetime(real_datetime):
        @classmethod
        def now(cls, tz=None):
            value = real_datetime.fromisoformat(NOW)
            return value if tz is None else value.replace(tzinfo=tz)

    clock_module.datetime = FrozenDatetime
    jy.datetime = FrozenDatetime
    files = ['astropy/websrv/webindiasrv.py'] + ['astropy/astrostudy/india/' + name + '.py' for name in (
        'prashna', 'tajaka', 'kp_system', 'jyotish_engine', 'primitives', 'gochara', 'yoga_engine',
        'upagraha', 'supplementary_lagna', 'dasha_variants', 'india_chart_kernel', 'varga')]
    files += ['astropy/astrostudy/nakshatra.py', 'astropy/astrostudy/civil_calendar.py',
              'astropy/astrostudy/india/jyotish_parts/helpers.py', 'flatlib-ctrad2/flatlib/ephem/eph.py',
              'flatlib-ctrad2/flatlib/ephem/swe.py', 'flatlib-ctrad2/flatlib/datetime.py',
              'flatlib-ctrad2/flatlib/const.py']
    hashes = {f: hashlib.sha256((ref/f).read_bytes()).hexdigest() for f in files}
    trace = _tools.SourceCoverage([ref/'astropy/astrostudy/india/tajaka.py',
                                  ref/'astropy/astrostudy/india/prashna.py',
                                  ref/'astropy/websrv/webindiasrv.py'],
        {n.name for n in ast.walk(ast.parse((ref/'astropy/astrostudy/india/tajaka.py').read_text(encoding='utf8'))) if isinstance(n, ast.FunctionDef)} |
        {n.name for n in ast.walk(ast.parse((ref/'astropy/astrostudy/india/prashna.py').read_text(encoding='utf8'))) if isinstance(n, ast.FunctionDef)} |
        {'_compute_prashna', '_prashna_page_kernel', '_prashna_kp_block', '_prashna_parashari_block', '_prashna_tajika_block', '_weekday_from_jd_local'})
    pure_tj, pure_pr = [], []

    def record(method, params, module=tj):
        target = pure_tj if module is tj else pure_pr
        row = {'id': method + '-' + str(len(target)), 'method': method, 'params': params}
        call_params = copy.deepcopy(params)
        if method == '_resolve_term' and isinstance(call_params['term'], list):
            call_params['term'] = tuple(call_params['term'])
        if method == 'horary_vimshottari_path':
            call_params['question_dt'] = real_datetime.fromisoformat(call_params['question_dt']) if call_params['question_dt'] else None
        if method in ('solve_asc_jd', 'tithi_pravesh_moment'):
            definition = call_params.pop('callback')
            kind = definition['kind']
            def callback(jd):
                if kind == 'missing' or (kind == 'gap' and abs(jd-definition['center']) < .0001):
                    return None
                return ((jd-definition['center']) * definition.get('rate', 360) + definition.get('offset', 0)) % 360
            call_params['asc_fn' if method == 'solve_asc_jd' else 'elong_fn'] = callback
        try:
            row['expected'] = encode(trace.call(getattr(module, method), **call_params))
        except Exception as error:
            row['error'] = str(error)
        target.append(row)

    signs, planets = const.LIST_SIGNS, tj.SEVEN_PLANETS
    rng = random.Random(202610119)
    for sg in signs + [None, 'unknown']:
        record('sign_lord', {'sign': sg})
        for age in (-1, 0, 1, 12, 39, '１_２'):
            record('muntha', {'natal_lagna_sign': sg, 'age_completed': age})
        for other in signs:
            record('tajaka_aspect_type', {'from_sign': sg, 'to_sign': other})
        for day in (False, True):
            record('triraasi_lord', {'lagna_sign': sg, 'day_birth': day})
        for deg in (-31, -6, -0.001, 0, 5.999999, 6, 7, 12, 15, 17, 20, 24, 28, 29.999, 30, 36):
            for scheme in ('egyptian', 'equal6'):
                record('hadda_lord', {'sign': sg, 'signlon': deg, 'scheme': scheme})
    for a, b in itertools.product(planets + ['North Node', 'unknown'], repeat=2):
        record('faster_of', {'a': a, 'b': b})
        for delta in (.5, 1, 6.99999, 7, 12, 28):
            for retro in (False, True):
                record('ithasala_detail', {'a_planet': a, 'a_lon': 1, 'b_planet': b, 'b_lon': 121+delta, 'a_retro': retro})
    for p in planets + ['North Node', 'unknown']:
        record('speed_rank', {'planet': p})
        for sg in signs:
            for deg in (0, 6, 10, 15, 20, 27, 29.999):
                for scheme in ('egyptian', 'equal6'):
                    record('pancha_vargeeya_bala', {'planet': p, 'sign': sg, 'lon': signs.index(sg)*30+deg,
                        'd3_sign': signs[(signs.index(sg)+4)%12], 'd9_sign': signs[(signs.index(sg)+8)%12], 'hadda_scheme': scheme})
    for a, b, c, day, inv in itertools.product([0, 30, 359, None], [0, 120, None], [0, 60, 300, None], (False, True), (False, True)):
        record('compute_saham', dict(a=a, b=b, c=c, day_birth=day, day_night_invariant=inv))
    for index in range(72):
        lons = {p: rng.uniform(-720, 1080) for p in planets}
        if index < 12:
            lons = {p: (index*30 + j*60 + (j%2)*.5) % 360 for j, p in enumerate(planets)}
        pos = {p: {'lon': v, 'sign': signs[int(v%360//30)]} for p, v in lons.items()}
        ps = {p: v['sign'] for p, v in pos.items()}
        retro = {p: rng.random() < .35 for p in planets}
        for method in ('planet_aspects', 'detect_pairwise_yogas', 'detect_higher_yogas'):
            params = dict(planet_signs=ps, planet_lons=lons)
            if method != 'planet_aspects': params['retro'] = retro
            record(method, params)
        higher = tj.detect_higher_yogas(ps, lons, retro)
        for lord_a, lord_b in [('Sun', 'Moon'), ('Moon', 'Sun'), ('Venus', 'Jupiter'), ('Saturn', 'Saturn')]:
            record('higher_yogas_for_pair', dict(higher=higher, lord_a=lord_a, lord_b=lord_b))
        for day in (False, True):
            record('harsha_bala', dict(planet_signs=ps, planet_lons=lons, annual_lagna_sign=signs[index%12], day_birth=day))
            record('all_sahams', dict(planet_lons=lons, lagna_lon=index*30+15.5, lagna_sign=signs[index%12], day_birth=day))
            record('build_tajaka', dict(annual_positions=pos, natal_lagna_sign=signs[(index+3)%12], annual_lagna_lon=index*30+15.5,
                age_completed=index, day_birth=day, retro=retro, d3_signs=ps, d9_signs=ps,
                natal_first_vimshottari_key=['Moon', 'Rahu', 'Venus'][index%3], natal_moon_remaining_ratio=.375,
                node_positions={'North Node': {'lon': 12.5, 'sign': 'Aries'}, 'South Node': {'lon':192.5,'sign':'Libra'}},
                variants={'haddaScheme': ['egyptian', 'equal6'][index%2],
                    'patyayiniYearConstant':['gregorian365_2425','d365','sidereal365_2563','savana360'][index%4],
                    'patyayiniLagnaPoint':['degree','cusp'][index%2], 'annualNakYearBasis':['classical360','julian365_25'][index%2]}))
        record('detect_position_yogas', dict(planet_signs=ps, annual_lagna_sign=signs[index%12]))
        record('patyayini_dasa', dict(planet_lons=lons, lagna_lon=index*30+10.5, year_days=360, lagna_point='cusp' if index%2 else 'degree'))
        record('tripataki_nakshatra', dict(annual_positions=pos))
    for missing in [None] + planets:
        pos = {p: {'lon': i*30+10, 'sign': signs[i]} for i,p in enumerate(planets) if p != missing}
        record('build_tajaka', dict(annual_positions=pos, natal_lagna_sign='Aries', annual_lagna_lon=0,
                                  age_completed=0, day_birth=True))
    for lon in [None, 'bad', [], {}, False, True] + [x*(360/27)+eps for x in range(28) for eps in (0, -1e-10, 1e-10)]:
        record('annual_yogini_dasa', dict(annual_moon_lon=lon, year_basis_days=365.25))
    for key in ['Sun','Moon','Mars','Rahu','Jupiter','Saturn','Mercury','Ketu','Venus',None,'unknown']:
        for age in (-27, 0, 1, 9, 39, '１_２'):
            record('mudda_first_lord', dict(natal_first_vimshottari_key=key, years_completed=age))
            record('mudda_dasa', dict(natal_first_vimshottari_key=key, years_completed=age, natal_moon_remaining_ratio=.375, year_basis_days=365.25))
    for kind,offset,rate,half in itertools.product(('linear','missing','gap'),(0,180,359),(12.19,-12.19),(0,1,20,50)):
        record('tithi_pravesh_moment', dict(callback=dict(kind=kind,center=2451545,rate=rate,offset=offset),
                                            natal_elongation=43,anchor_jd=2451545,search_half_days=half))
    for n in range(1,250):
        record('horary_segment', dict(number=n), pr)
        record('horary_target_lon', dict(number=n), pr)
    for n in [None, False, True, [], {}, 0, 250, -1, 1.999, '１_２', 'bad']:
        record('horary_segment', dict(number=n), pr)
    for matter in list(pr.PRASHNA_HOUSE_GROUPS)+['unknown']:
        for hs in ([], [1], [2], [6], [7,10], [2,6,10,11], list(range(1,13))):
            record('judge_matter', dict(matter=matter, primary_csl_houses=hs), pr)
    for moon in [None]+[x*360/27+eps for x in range(27) for eps in (0,.0001,13.333333333)]:
        for year in (360,365.25,365.2425):
            record('horary_vimshottari_path', dict(moon_lon=moon, question_dt='2026-10-11 12:34:56', year_days=year), pr)
    for kind,rate,target in itertools.product(('linear','missing','gap'),(360,-360),(0,43,180,359)):
        record('solve_asc_jd', dict(callback=dict(kind=kind,center=2451545,rate=rate),target_lon=target,jd_center=2451545),pr)
    srv = IndiaAstroSrv()
    base = dict(date='1987/9/4', time='23:48:51', zone='+05:30', lat=19.076, lon=72.8777,
                indiaHsys=0, indiaAyanamsa='lahiri', nodeType='mean', tradition=False,predictive=False,zodiacal=1,
                prashnaTime='2026-10-11 12:34:56',prashnaNumber=127,prashnaSchools='kp,parashari,tajika')
    cases = []

    def service(label, custom=None, varga=1, missing_moon=False, natal_absent=False):
        data = dict(base, **(custom or {}))
        natal = IndiaChartKernel(base)
        if varga != 1: apply_varga_chart(natal, varga)
        if missing_moon: natal.chart.objects.content.pop('Moon',None)
        if natal_absent: natal = None
        stderr = io.StringIO()
        with contextlib.redirect_stderr(stderr):
            expected = encode(trace.call(srv._compute_prashna, data, natal))
        cases.append(dict(id=label,data=data,chartnum=varga,native=not missing_moon,
            natal=encode(natal.to_response(base)) if natal else None,nowLocal=NOW,expected=expected,
            caughtTraceback=stderr.getvalue()))
    for number in range(1,250):
        service('number-'+str(number),dict(prashnaSchools='kp',prashnaNumber=number))
    for matter, mode in itertools.product(list(pr.PRASHNA_HOUSE_GROUPS)+['unknown'], pr.CUSP_MODES+('bad',)):
        service('matter-'+matter+'-'+mode,dict(prashnaMatter=matter,prashnaCuspMode=mode))
    for varga in (1,2,3,9,30,60): service('natal-varga-'+str(varga),varga=varga)
    for h in range(25): service('hsys-'+str(h),dict(indiaHsys=h))
    for ayan in ('raman','krishnamurti','fagan_bradley','true_citra','true_revati'):
        service('ayan-'+ayan,dict(indiaAyanamsa=ayan))
    for value in [None,False,0,'','bad',[],{},1,True,'2026-10-11','2026/10/11 12:34','2026/10/11  12:34:56',
                  '-43/3/15 12:00:00','0000/1/1','10000/1/1','1400/3/1','2026/2/29','2026/10/11T12:34:56',' 2026/10/11 12:34:56 ',
                  '2026/10/11 24:00:00','２０２６/１０/１１ １２:３４:５６']:
        service('time-'+str(len(cases)),dict(prashnaTime=value))
    for key,values in {
        'prashnaNumber':[None,False,True,0,-1,250,1.999,'１_２','٢٤٩','1_2','bad',[],{}],
        'prashnaSchools':[None,'','KP',' kp','kp, kp,parashari','tajika','parashari','kp,,unknown,',[],{},7],
        'prashnaMatter':[None,'','BAD',[],{},7],
        'prashnaPrimaryHouse':[None,False,True,0,-1,13,1.99,'１_２','bad',[],{}],
        'dashaYearLength':[None,0,365.25,365.2425,360,365.2422,365.2563,365,'bad',[],{}],
        'zone':[0,'+00:00','-05:30','+14:00','8.5'],
        'lat':[0,66.5,78.2,89.9,91,-78.2],
        'lon':[0,179.9,-179.9],
    }.items():
        for value in values: service('grammar-'+key+'-'+str(len(cases)),{key:value})
    for label, stamp in [('bc-boundary','-0001/12/31 23:59:59'), ('ad-boundary','0001/01/01 00:00:00'),
                         ('julian-leap','1500/02/29 05:06:07'), ('last-julian','1582/10/04 23:59:59'),
                         ('first-gregorian','1582/10/15 00:00:00'), ('reform-gap','1582/10/10 12:00:00')]:
        service('civil-'+label, dict(prashnaTime=stamp))
    service('question-resets-birth-bc-flag', dict(ad=-1))
    service('missing-natal-moon',missing_moon=True)
    service('absent-natal',natal_absent=True)
    tables={'provenance':'Original fixed constants only; no chart answers','sourceHashes':hashes}
    for name in ('DEEPTAMSA','EXALTATION','HADDA_LORDS','TRIRAASI_LORDS','SAHAM_DEFS','TAJAKA_YOGA_CATALOG','MUDDA_SEQUENCE',
                 'TARA_NAMES','TARA_CN','TARA_GOOD','_ANNUAL_YOGINI_SEQ','_YOGINI_CN','_HARSHA_HOUSE'):
        tables[name]=encode(list(getattr(tj,name)) if isinstance(getattr(tj,name),set) else getattr(tj,name))
    tables['PRASHNA_HOUSE_GROUPS']=encode(pr.PRASHNA_HOUSE_GROUPS)
    for output,value in [(args.output,dict(sourceHashes=hashes,sourceCoverage=trace.report(ref),nowLocal=NOW,pureCases=pure_pr,cases=cases)),
                         (args.tajaka_output,dict(sourceHashes=hashes,sourceCoverage=trace.report(ref),pureCases=pure_tj)),
                         (args.tables_output,tables)]:
        output.parent.mkdir(parents=True,exist_ok=True)
        output.write_text(json.dumps(value,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8',newline='\n')
    print(f'Recorded {len(cases)} service cases, {len(pure_pr)} Prashna pure cases, {len(pure_tj)} Tajaka pure cases')


if __name__ == '__main__': main()
