"""Actual original India service ordering and the migrated Jyotish layers.

The original source is read-only. This fixture is test-only and does not supply
native calculations. Unmigrated Jyotish keys are deliberately outside this
subset; passing it cannot establish complete India service parity.
"""
import argparse
import copy
import datetime as clock_module
from datetime import datetime as RealDatetime
import hashlib
import json
from pathlib import Path
import sys
sys.dont_write_bytecode = True

METHODS = (
    ('panchanga', 'panchanga'), ('nakshatras', 'nakshatras'),
    ('grahaDrishti', 'graha_drishti'), ('nodeRasiDrishti', 'node_rasi_drishti'),
    ('ashtakavarga', 'ashtakavarga'), ('shadbala', 'shadbala'),
    ('shadbalaBphs', 'shadbala_bphs'), ('strengths', 'strengths'),
    ('jaimini', 'jaimini'), ('arudha', 'arudha'),
    ('upagraha', 'upagraha'), ('supplementaryLagnas', 'supplementary_lagnas'),
    ('bhavaBala', 'bhava_bala'), ('grahaYuddha', 'graha_yuddha'),
    ('grahaMaitri', 'graha_maitri'), ('vargaVariants', 'varga_variants'),
    ('kp', 'kp'), ('muhurta', 'muhurta'),
    ('remedies','remedies'), ('functionalNature','functional_nature'),
    ('kartari','kartari'), ('sudarshana','sudarshana'), ('outerPlanets','outer_planets'),
    ('compatibility','compatibility_shell'), ('shashtiamsa','shashtiamsa'),
    ('sensitivePoints','sensitive_points'),
    ('nadi','nadi'), ('prasna','prasna'), ('transit','transit_notes'),
    ('rasiDasha','rasi_dashas'),
    ('yogas','yogas'), ('ayurdaya','ayurdaya'), ('ayurdayaFinal','ayurdaya_final'),
    ('extendedDashas','extended_dashas'),
)
NOW = '2026-10-11 12:34:56.123456'


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--reference-root', type=Path, required=True)
    parser.add_argument('--ephe-path', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    reference, output = args.reference_root.resolve(), args.output.resolve()
    if output.is_relative_to(reference):
        raise SystemExit('Output must be outside the reference')
    sys.path[:0] = [str(reference/'astropy'), str(reference/'flatlib-ctrad2')]
    import jsonpickle
    import swisseph
    from flatlib.ephem import swe
    from astrostudy.india.india_chart_kernel import IndiaChartKernel
    from astrostudy.india import jyotish_engine as source
    from astrostudy.india.varga import apply_varga_chart, normalize_chartnum, normalize_varga_variants
    from websrv.webindiasrv import IndiaAstroSrv
    from websrv import webindiasrv as source_service
    import cherrypy
    if swisseph.version != '2.10.03':
        raise SystemExit('Wrong Swiss version')
    swe.setPath(str(args.ephe_path.resolve()))

    class FrozenDatetime(RealDatetime):
        @classmethod
        def now(cls, tz=None):
            if tz is not None:
                raise RuntimeError('Unexpected aware clock')
            return RealDatetime.fromisoformat(NOW)
    source.datetime = FrozenDatetime
    clock_module.datetime = FrozenDatetime
    # CherryPy response headers are transport only; all calculation calls below
    # execute the actual original service, including its catches and field order.
    source_service.enable_crossdomain = lambda: None

    def encode(value):
        return json.loads(jsonpickle.encode(value, unpicklable=False, make_refs=False))

    def analyses(display, chartnum, d1, data):
        engine = source.JyotishEngine(
            display, chartnum=chartnum, d1_perchart=d1,
            dasha_seed=data.get('dashaSeed'), sthira_start=data.get('sthiraStart'),
            dasha_system=data.get('dashaSystem'), dasha_year_days=data.get('dashaYearLength'),
            dasha_variants=data.get('dashaVariants'),
            varga_variants=normalize_varga_variants(data.get('vargaVariant')),
            karaka_scheme=data.get('karakaScheme'), yuddha_criterion=data.get('yuddhaCriterion'))
        result = {'engine': {'name':'Horosa JyotishEngine', 'version':'0.1.0',
            'ephemeris':'Horosa Swiss Ephemeris / IndiaChartKernel',
            'source':'chart_json_only', 'chartnum':chartnum}}
        for key, name in METHODS:
            try:
                result[key] = getattr(engine, name)()
            except Exception:
                result[key] = None
        dasha = {}
        for key, method in (('vimshottari','vimshottari'), ('yogini','yogini'), ('ashtottari','ashtottari'),
                ('naisargika','naisargika_dasha'), ('tribhagi','tribhagi'), ('mula','mula_dasha'),
                ('sudarshanaChakra','sudarshana_chakra_dasha'), ('taraDasha','tara_dasha'), ('akkg','akkg_dasha')):
            try:
                dasha[key] = getattr(engine, method)()
            except Exception:
                dasha[key] = None
        result['dasha'] = dasha
        return result

    base = {'date':'1993/6/26','time':'08:44:19','zone':'+08:00',
        'lat':39.9,'lon':116.4,'hsys':0,'siderealMode':'lahiri','dashaSystem':'yogini'}
    inputs = []
    def case(label, **options):
        inputs.append((label, dict(base, **options)))
    for chartnum in (1,2,3,9,24,30,60):
        case(f'display-d{chartnum}', chartnum=chartnum)
    for chartnum, variant in ((2,'parivritti'),(2,'kashinatha'),(3,'parivritti'),
                              (3,'jagannatha'),(3,'somanatha'),(24,'correct'),(30,'equal')):
        case(f'variant-d{chartnum}-{variant}',chartnum=chartnum,vargaVariant={str(chartnum):variant})
    for system in ('vimshottari','ashtottari','tribhagi'):
        case(f'dasha-{system}',chartnum=9,dashaSystem=system,dashaSeed='sun')
    case('virtual-seed-and-school',chartnum=30,dashaSeed='gulika',karakaScheme='7',
         yuddhaCriterion='longitude',dashaYearLength=360.0,
         dashaVariants={'ashtottariReckoning':'auto_by_rahu'})
    case('actual-d1-rahu-eligibility',chartnum=9,
         dashaVariants={'ashtottariReckoning':'auto_by_rahu'},
         _dashaContext={'lagnaSign':0,'rahuSign':1})
    case('priority',indiaHsys=3,hsys=0,indiaAyanamsa='raman',ayanamsa='lahiri',
         siderealMode='true_citra',nodeType='true',indiaNodeType='mean',chartnum=9)
    case('zero-clock-zone',time='00:00:00',zone=0,chartnum=1)
    case('julian-birth',date='1400/3/1',zone=0,lat=51.5,lon=-0.12,chartnum=9)
    case('bc-birth',date='-0043/3/15',time='12:00:00',zone=0,lat=41.9,lon=12.5,chartnum=1)
    case('polar-birth',lat=78.2,lon=15.6,date='2026/6/21',time='00:00:00',chartnum=9)
    case('varga-set',chartnum=9,vargaSet='9,1,2,9',vargaVariant={'2':'kashinatha'})
    case('varga-set-normalize',chartnum=1,vargaSet=['bad',150,'３',3,9,True,None])
    case('invalid-settings-default',chartnum='bogus',dashaSystem='bad',dashaYearLength=0,
         karakaScheme=False,yuddhaCriterion='bad',vargaVariant='{"2":"bogus"}')
    case('transit-explicit-full-vimshottari',chartnum=9,transitDate='2027/04/15',dashaSystem='vimshottari',
         vargaSet='1,9,30',dashaVariants={'vedhaBlockers':'exclude_nodes'})
    case('transit-invalid-date',transitDate='bad',chartnum=9)
    case('transit-zero-default',transitDate=0,chartnum=9)
    nested = dict(base)
    nested['latitude'], nested['longitude'] = nested.pop('lat'), nested.pop('lon')
    nested['options'] = {'chartnum':9,'dashaSeed':'asc','dashaYearLength':365.2425,
                         'karakaScheme':'7','hsys':3,'indiaAyanamsa':'true_citra'}
    inputs.append(('mobile-nested-options',nested))

    records = []
    for label, raw in inputs:
        # Mobile request adapter: explicit root keys beat nested form options.
        data = dict(raw.get('options') or {}, **{k:v for k,v in raw.items() if k!='options'})
        data.setdefault('lat', data.get('latitude'))
        data.setdefault('lon', data.get('longitude'))
        data.update(tradition=False,predictive=False,zodiacal=1)
        data['hsys'] = data.get('indiaHsys', data.get('hsys',0))
        data['siderealMode'] = data.get('indiaAyanamsa',data.get('ayanamsa',data.get('siderealMode','lahiri')))
        try:
            chartnum = normalize_chartnum(int(data.get('chartnum',1)))
        except (TypeError,ValueError):
            chartnum = 1
        variants = normalize_varga_variants(data.get('vargaVariant'))
        display = IndiaChartKernel(data)
        d1 = None
        if chartnum != 1:
            d1 = IndiaChartKernel(data)
            apply_varga_chart(display, chartnum, variants.get(chartnum))
        result = analyses(display,chartnum,d1,data)
        if chartnum == 1:
            apply_varga_chart(display,1)
        d1_for_set = d1 if d1 is not None else display
        selected = IndiaAstroSrv._parse_varga_set(data.get('vargaSet'))
        if selected:
            by_varga = {}
            for vnum in selected:
                if vnum == chartnum:
                    by_varga[str(vnum)] = dict(result)
                else:
                    vchart = copy.deepcopy(d1_for_set)
                    if vnum != 1:
                        apply_varga_chart(vchart,vnum,variants.get(vnum))
                    by_varga[str(vnum)] = analyses(vchart,vnum,None if vnum==1 else d1_for_set,data)
            result['jyotishByVarga'] = by_varga
        response = encode(display.to_response(data))
        cherrypy.request.json = copy.deepcopy(data)
        complete_response = json.loads(IndiaAstroSrv().chart())
        if 'err' in complete_response:
            raise RuntimeError(f'{label}: original complete service failed: {complete_response}')
        complete_jyotish = complete_response['jyotish']
        for key in ('gochara','sarvatobhadra'):
            if key in complete_jyotish:
                result[key] = complete_jyotish[key]
        source_kc = (complete_jyotish.get('rasiDasha') or {}).get('kalachakra') or {}
        if 'dehachanchala' in source_kc:
            result['rasiDasha']['kalachakra']['dehachanchala'] = source_kc['dehachanchala']
        missing_service_keys=[key for key in ('gochara','sarvatobhadra') if key not in complete_jyotish]
        records.append({'id':label,'params':raw,'nowLocal':NOW,'response':response,'jyotish':encode(result),
                        'serviceAbsentKeys':missing_service_keys})

    source_paths = ['astropy/websrv/webindiasrv.py','astropy/astrostudy/india/jyotish_engine.py',
        'astropy/astrostudy/india/india_chart_kernel.py','astropy/astrostudy/india/varga.py',
        'astropy/astrostudy/india/dasha_variants.py', 'astropy/astrostudy/india/gochara.py',
        'astropy/astrostudy/india/sarvatobhadra.py', 'astropy/astrostudy/india/yoga_engine.py']
    output.parent.mkdir(parents=True,exist_ok=True)
    output.write_text(json.dumps({'generator':Path(__file__).name,'scope':'service-order-and-migrated-subset',
        'sources':[{'file':str(p),'sha256':hashlib.sha256((reference/p).read_bytes()).hexdigest()} for p in source_paths],
        'cases':records},ensure_ascii=False,allow_nan=False),encoding='utf-8',newline='\n')
    print(f'Recorded {len(records)} source coordinator subsets, {output.stat().st_size} bytes')


if __name__ == '__main__':
    main()
