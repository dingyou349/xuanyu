"""Independent actual-source Rasi dasha oracle and authoritative static tables.

Python is test tooling only. Production embeds the source's fixed tables, never
the expected outputs. Reference imports use -B and every imported source is hashed.
"""
import argparse
import copy
import hashlib
import itertools
import json
import math
from pathlib import Path
import random
import sys
sys.dont_write_bytecode = True


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--reference-root', type=Path, required=True)
    parser.add_argument('--ephe-path', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--tables-output', type=Path, required=True)
    args = parser.parse_args()
    reference = args.reference_root.resolve()
    for output in (args.output, args.tables_output):
        if output.resolve().is_relative_to(reference):
            raise SystemExit('Cannot write in read-only reference')
    sys.path.insert(0, str(reference / 'flatlib-ctrad2'))
    sys.path.insert(0, str(reference / 'astropy'))
    import jsonpickle
    import swisseph
    from flatlib import const
    from flatlib.ephem import swe
    from astrostudy.india import jyotish_engine as engine_source
    from astrostudy.india import rasi_dasha as source
    from astrostudy.india import dasha_extended as extended
    from astrostudy.india.dasha_variants import VARIANT_SPECS
    from astrostudy.india.india_chart_kernel import IndiaChartKernel, INDIA_AYANAMSA_MODES
    from astrostudy.india.varga import apply_varga_chart, VARGA_VARIANT_CHOICES
    if swisseph.version != '2.10.03':
        raise SystemExit('Swiss version mismatch')
    swe.setPath(str(args.ephe_path.resolve()))
    files=['astropy/astrostudy/india/'+name for name in ('jyotish_engine.py','rasi_dasha.py','dasha_extended.py','dasha_variants.py','primitives.py','supplementary_lagna.py','india_chart_kernel.py','varga.py')]
    files+=['astropy/astrostudy/nakshatra.py','flatlib-ctrad2/flatlib/ephem/eph.py','flatlib-ctrad2/flatlib/ephem/swe.py','flatlib-ctrad2/flatlib/chart.py','flatlib-ctrad2/flatlib/utils.py']
    files += [str(path.relative_to(reference)).replace('\\', '/')
              for path in sorted((reference/'astropy/astrostudy/india/jyotish_parts').glob('*.py'))]
    source_hashes_before={name:hashlib.sha256((reference/name).read_bytes()).hexdigest() for name in files}
    chara_variant_before=extended.CHARA_VARIANT
    def encode(value):
        return json.loads(jsonpickle.encode(value, unpicklable=False, make_refs=False))
    cases, pure_cases = [], []
    def pure(name, *values, **kwargs):
        row = {'name': name, 'args': values, 'kwargs': kwargs}
        proxy_kind=kwargs.pop('_strength_proxy_kind',None)
        if proxy_kind is not None:
            row['strengthProxy']=proxy_kind
            def proxy(sign,planet_signs):
                if proxy_kind=='flat': return 0.0
                if proxy_kind=='occupants': return float(len(source._occupants_of_sign(sign,planet_signs)))
                index=float(source.index_of(sign))
                return -index if proxy_kind=='negative_index' else index
            runtime_kwargs=dict(kwargs,strength_proxy=proxy)
        else: runtime_kwargs=kwargs
        try:
            fn = getattr(extended if name.startswith('chara_') and name != 'chara_sthira_paryaya' else source, name)
            row['expected'] = encode(fn(*values, **runtime_kwargs))
        except Exception as exc:
            row['expectedError'] = type(exc).__name__
        pure_cases.append(row)
    randomizer = random.Random(2026101112)
    def adjacent(center):
        return (math.nextafter(center, -math.inf), center, math.nextafter(center, math.inf))
    signs = {pid: const.LIST_SIGNS[(i*2+1)%12] for i, pid in enumerate(engine_source.JYOTISH_PLANETS)}
    lons = {pid: 30*const.LIST_SIGNS.index(signs[pid])+i*3.01 for i, pid in enumerate(signs)}
    for seed in const.LIST_SIGNS:
        for variant in ('self', 'pitri', 'bhratri', 'matri', 'dara', 'putra', 'unknown'):
            pure('shoola_dasha', seed, signs, variant=variant, planet_lons=lons)
        pure('shoola_sub_periods', seed)
        pure('sthira_dasha', seed)
        for strength_order in ('standard', 'ak_first', 'ak_first_7'):
            pure('build_rasi_dashas', {'lagna_sign':seed,'planet_signs':signs,'planet_lons':lons,
                'dashaVariants':{'jaiminiStrengthOrder':strength_order}, 'sthira_start':'brahma'})
        for variant, direction, dignity, antar in itertools.product(('classic','stronger'),('lagna_parity_sign','ninth_foot'),('plus_minus_one','none'),('dasa_sign_first','dasa_sign_last')):
            pure('chara_dasha', seed, signs, lons, variant=variant, direction_rule=direction,
                 dignity_rule=dignity, antar_first=antar)
    for seed in const.LIST_SIGNS+['unknown']:
        for name in ('sign_lords','shoola_sub_periods','sthira_dasha','manduka_dasha','kalachakra_period_years'):
            pure(name,seed)
        pure('drigdasa',seed,signs,planet_lons=lons)
        pure('niryana_shoola_dasha',seed,signs,planet_lons=lons)
        pure('shoola_dasha',seed,signs,planet_lons=lons)
        pure('tara_lagna_dasha',seed,20.01)
        pure('sudasa_dasha',seed,17.0,signs,planet_lons=lons)
        pure('varnada_dasha',seed,signs,planet_lons=lons)
        pure('chara_dasha',seed,signs,lons)
        for pid in engine_source.JYOTISH_PLANETS+['unknown']:
            for name in ('is_exalted_in','is_debilitated_in','is_own_sign'):
                pure(name,pid,seed)
            pure('narayana_period_years',seed,signs,planet_lons=lons)
            pure('chara_period_years',seed,signs,lons)
        for direction in (-1,1):
            pure('_brahma_order',seed,direction)
            pure('_kendradi_order',seed,direction)
    for missing in (None,'unknown'):
        for pid in engine_source.JYOTISH_PLANETS+['unknown']:
            for name in ('is_exalted_in','is_debilitated_in','is_own_sign'):
                pure(name,pid,missing)
    for y in (-1,0,1,3,7,9,12,13,24): pure('second_cycle_years',y)
    for moon in [value for center in range(-360,721,10) for value in adjacent(float(center))]: pure('_within_pada_fraction',moon)
    for seed in const.LIST_SIGNS:
        for col in ('normal','sat','ketu'): pure('_narayana_table_order',seed,col)
    pure('_validate_narayana_table')
    # Strength chains: empty, missing degrees, exact ties, dignities, conjunction,
    # rasi aspects, AK precedence, reversed node degree, and deterministic random maps.
    for index in range(160):
        ps = {pid:randomizer.choice(const.LIST_SIGNS) for pid in engine_source.JYOTISH_PLANETS if randomizer.random()>.1}
        pl = {pid:30*const.LIST_SIGNS.index(sign)+randomizer.choice([0.0,1.0,15.0,29.0]) for pid,sign in ps.items()}
        if index%11==0: ps={}
        if index%7==0: pl=None
        a,b=randomizer.sample(const.LIST_SIGNS,2)
        pa,pb=randomizer.sample(engine_source.JYOTISH_PLANETS,2)
        for order in ('standard','ak_first','ak_first_7'):
            pure('sign_strength_compare',a,b,ps,pl,order=order)
            pure('planet_strength_compare',pa,pb,ps,pl,order=order)
        pure('build_rasi_dashas',{'lagna_sign':a,'planet_signs':ps,'planet_lons':pl,'sthira_start':'brahma'})
    for inputs in ({}, {'lagna_sign':None}, {'lagna_sign':'unknown'}, {'lagna_sign':0},
                   {'lagna_sign':'Aries','planet_signs':{'Mars':None}},
                   {'lagna_sign':'Aries','planet_lons':{'Mars':None}},
                   {'lagna_sign':'Aries','dashaVariants':'bad'},
                   {'lagna_sign':'Aries','sree_lagna_sign':'Taurus','sree_lagna_signlon':'bad'},
                   {'lagna_sign':'Aries','moon_nak_name':'Ashwini','moon_pada':'bad'}):
        pure('build_rasi_dashas', inputs)
    for planet in engine_source.JYOTISH_PLANETS:
        for field in ('planet_signs','planet_lons'):
            for value in (None,'bad',False,3,[],{}):
                inputs={'lagna_sign':'Aries','planet_signs':dict(signs),'planet_lons':dict(lons)}
                inputs[field][planet]=value
                pure('build_rasi_dashas',inputs)
    pure('build_rasi_dashas',{'lagna_sign':'Aries','moon_nak_name':'Ashwini','moon_pada':1})
    pure('build_rasi_dashas',{'lagna_sign':'unknown','planet_signs':{p:'Libra' for p in signs},'planet_lons':lons})
    pure('build_rasi_dashas',{'lagna_sign':'unknown','planet_signs':{'Sun':'unknown','Moon':'unknown'},'planet_lons':lons})
    for seed in const.LIST_SIGNS:
        for exceptional in ('Saturn','South Node','both','none'):
            planets={pid:'Pisces' for pid in engine_source.JYOTISH_PLANETS}
            planets['Sun']=seed
            if exceptional in ('Saturn','both'): planets['Saturn']=seed
            if exceptional in ('South Node','both'): planets['South Node']=seed
            pure('build_rasi_dashas',{'lagna_sign':seed,'planet_signs':planets,'planet_lons':lons,
                  'sree_lagna_sign':seed,'sree_lagna_signlon':29.99999,'varnada_lagna_sign':seed,
                  'd9_lagna_sign':seed,'d9_planet_signs':planets,'d9_planet_lons':lons})
    for seed,proxy_kind,order in itertools.product(const.LIST_SIGNS,('flat','index','negative_index','occupants'),('standard','ak_first')):
        pure('build_rasi_dashas',{'lagna_sign':seed,'planet_signs':signs,'planet_lons':lons,'sthira_start':'brahma',
              'sree_lagna_sign':seed,'sree_lagna_signlon':17.1,'varnada_lagna_sign':seed,
              'd9_lagna_sign':seed,'d9_planet_signs':signs,'d9_planet_lons':lons,
              'chara_result':extended.chara_dasha(seed,signs,lons,with_antardashas=False),
              'dashaVariants':{'jaiminiStrengthOrder':order}},_strength_proxy_kind=proxy_kind)
    for nak in source.KALACHAKRA_GROUPS.values():
        for name in nak:
            for pada in range(1,5):
                pure('kalachakra_pada_sequence',name,pada)
                for cycle in ('carry','repeat','same_nak_carry','reset'):
                    pure('kalachakra_dasha',None,name,pada,cycle_method=cycle)
    for name,pada in [('unknown',1),('Ashwini',0),('Ashwini',5),('Ashwini',None),('Ashwini','bad')]:
        pure('kalachakra_pada_sequence',name,pada)
        pure('kalachakra_dasha',0.0,name,pada)
    for pada in ('１２','١','+2','3_0','\u2003２\u00a0','-1',1.9):
        pure('kalachakra_pada_sequence','Ashwini',pada)
        pure('kalachakra_dasha',0.0,'Ashwini',pada)
    for seed in ('','unknown'):
        pure('build_rasi_dashas',{'lagna_sign':'Aries','planet_signs':signs,'planet_lons':lons,'sree_lagna_sign':seed,'sree_lagna_signlon':15.0})
        pure('build_rasi_dashas',{'lagna_sign':'Aries','planet_signs':signs,'planet_lons':lons,'d9_lagna_sign':seed,'d9_planet_signs':{p:'Libra' for p in signs}})
    for rule,is_day,lagna_lord,moon_lord in itertools.product(('bphs','reversed'),(False,True),('',None),('',None)):
        pure('chakra_dasha_parashara','Aries',lagna_lord,'Taurus',moon_lord_sign=moon_lord,is_day=is_day,day_start_rule=rule)
    for center in [0,1/4,1/2,3/4,1]:
        for value in adjacent(center):
            pure('kalachakra_dasha',0.0,'Ashwini',1,nak_progress=value)
    for sign in const.LIST_SIGNS:
        for value in [None,'bad',0,15,30]:
            pure('chakra_dasha_parashara',sign,'Taurus','Gemini',moon_lord_sign='Leo',is_day=None,lagna_signlon=value)
    pure('paryaya_extension',[{'rasi':'Aries','years':12,'antardashas':[]},{'rasi':'Taurus','years':9},{'rasi':'Gemini','years':None},{}])
    base={'date':'1987/09/04','time':'23:48:51','zone':'+05:30','ad':1,'lat':19.076,'lon':72.8777,
          'indiaAyanamsa':'lahiri','indiaHsys':0,'nodeType':'mean'}
    def compact(kernel,params):
        data=encode(kernel.to_response(params))
        data['chart']={key:data['chart'][key] for key in ('objects','date','geo','isDiurnal')}
        return {'params':data['params'],'chart':data['chart']}
    def record(case_id,params=None,chartnum=1,variant=None,mutate=None):
        params=dict(base,**(params or {}))
        display=IndiaChartKernel(params)
        d1=copy.deepcopy(display) if chartnum!=1 else display
        if chartnum!=1: apply_varga_chart(display,chartnum,variant)
        display_compact,d1_compact=compact(display,params),compact(d1,params)
        if mutate:
            mutate(display,d1)
            # Preserve malformed fields as actual object attributes. Source's
            # serializer sorting is outside rasi_dashas and would reject null
            # longitudes before this method can demonstrate its own behavior.
            display_compact['chart']['objects']=encode(list(display.chart.objects)+list(display.chart.angles))
            d1_compact['chart']['objects']=encode(list(d1.chart.objects)+list(d1.chart.angles))
            display_compact['chart']['geo']=encode(display.chart.pos)
            d1_compact['chart']['geo']=encode(d1.chart.pos)
        engine=engine_source.JyotishEngine(display,chartnum=chartnum,d1_perchart=d1 if chartnum!=1 else None,
             karaka_scheme=params.get('karakaScheme'),sthira_start=params.get('sthiraStart'),dasha_variants=params.get('dashaVariants'))
        row={'id':case_id,'params':params,'display':display_compact,'d1':d1_compact,'nativeKernel':mutate is None,'chartnum':chartnum,'variant':variant}
        try: row['expected']=encode(engine.rasi_dashas())
        except Exception as exc: row['expectedError']=type(exc).__name__
        cases.append(row)
    record('default')
    for key,spec in VARIANT_SPECS.items():
        for value in spec['values']:
            record(f'variant-{key}-{value}',{'dashaVariants':{key:value}})
    for ayan in INDIA_AYANAMSA_MODES: record('ayan-'+ayan,{'indiaAyanamsa':ayan})
    for house in range(8): record(f'house-{house}',{'indiaHsys':house})
    for chartnum in (2,3,9,24,30,60): record(f'D{chartnum}',chartnum=chartnum)
    for chartnum,variants in VARGA_VARIANT_CHOICES.items():
        for variant in variants: record(f'D{chartnum}-{variant}',chartnum=chartnum,variant=variant)
    for scheme,start,strength,direction,dignity in itertools.product(('7','8'),('lagna','brahma'),('standard','ak_first'),('lagna_parity_sign','ninth_foot'),('plus_minus_one','none')):
        record(f'options-{scheme}-{start}-{strength}-{direction}-{dignity}',{'karakaScheme':scheme,'sthiraStart':start,'dashaVariants':{'jaiminiStrengthOrder':strength,'charaDirection':direction,'charaDignity':dignity}},chartnum=9)
    for label,params in [('polar',{'lat':78.2232,'lon':15.6469,'date':'2024/06/21','time':'12:00:00'}),('south-polar',{'lat':-78,'date':'2024/12/21'}),('BC',{'date':'0500/01/01','ad':-1}),('julian',{'date':'1500/02/19','calendar':'julian'}),('zero',{'time':'00:00:00','zone':'+00:00'})]: record(label,params)
    for i in range(24):
        record(f'random-{i}',{'date':f'{randomizer.randint(1800,2100)}/{randomizer.randint(1,12):02d}/{randomizer.randint(1,28):02d}',
               'time':f'{randomizer.randrange(24):02d}:{randomizer.randrange(60):02d}:17','lat':randomizer.uniform(-60,60),'lon':randomizer.uniform(-170,170),'nodeType':randomizer.choice(['mean','true'])})
    for idx in range(109):
        for moon_lon in adjacent(idx*(360.0/108.0)):
            def mutate(display,d1,moon_lon=moon_lon): d1.chart.get(const.MOON).relocate(moon_lon%360)
            record(f'moon-boundary-{idx}-{moon_lon!r}',mutate=mutate)
    for idx in range(13):
        for asc_lon in adjacent(idx*30.0):
            def mutate(display,d1,asc_lon=asc_lon): d1.chart.get(const.ASC).relocate(asc_lon%360)
            record(f'asc-boundary-{idx}-{asc_lon!r}',mutate=mutate)
    for missing in engine_source.JYOTISH_PLANETS+[const.ASC]:
        def mutate(display,d1,missing=missing):
            d1.chart.objects.content={k:v for k,v in d1.chart.objects.content.items() if k!=missing}
            d1.chart.angles.content={k:v for k,v in d1.chart.angles.content.items() if k!=missing}
        record('missing-'+missing,mutate=mutate)
    for planet in engine_source.JYOTISH_PLANETS+[const.ASC,const.MC]:
        for field in ('lon','sign','signlon','lat'):
            for label,value in [('null',None),('bad','bad'),('number-text','33.5')]:
                def mutate(display,d1,planet=planet,field=field,value=value): setattr(d1.chart.get(planet),field,value)
                record(f'malformed-{planet}-{field}-{label}',mutate=mutate)
    for field in ('lat','lon'):
        for label,value in [('null',None),('bad','bad'),('number-text','33.5')]:
            def mutate(display,d1,field=field,value=value): setattr(d1.pos,field,value)
            record(f'malformed-geo-{field}-{label}',mutate=mutate)
    for scheme in (None,False,7,7.0,'7','bad'):
        record(f'karaka-input-{scheme!r}',{'karakaScheme':scheme,'dashaVariants':{'jaiminiStrengthOrder':'ak_first'}})
    for variants in (None,False,[],{},'bad','{"kalachakraCycle":"reset","jaiminiStrengthOrder":"ak_first"}'):
        record(f'variants-input-{variants!r}',{'dashaVariants':variants})
    hashes=[{'file':name,'sha256':hashlib.sha256((reference/name).read_bytes()).hexdigest()} for name in files]
    if {row['file']:row['sha256'] for row in hashes}!=source_hashes_before:
        raise SystemExit('Reference source hashes changed during recording')
    if extended.CHARA_VARIANT!=chara_variant_before:
        raise SystemExit('Original Chara variant leaked between independent calls')
    result={'generator':Path(__file__).name,'pythonVersion':sys.version.split()[0],'swissephVersion':swisseph.version,
            'provenance':'Actual original JyotishEngine.rasi_dashas and pure functions; no production fixture interception',
            'sources':hashes,'sourceHashesVerifiedAfterRecording':True,
            'coldState':{'independentKernelPerCase':True,'charaVariantBefore':chara_variant_before,'charaVariantAfter':extended.CHARA_VARIANT,'referenceBytecodeWritesDisabled':sys.dont_write_bytecode},
            'cases':cases,'pureCases':pure_cases}
    tables={'provenance':'Authoritative fixed tables from actual source; excludes calculated outputs',
            'sourceSha256':hashlib.sha256((reference/'astropy/astrostudy/india/rasi_dasha.py').read_bytes()).hexdigest(),
            'narayana':source._NARAYANA_ORDER,'tokens':source._NARAYANA_TOKEN,'kalachakraGroups':source.KALACHAKRA_GROUPS,'kalachakraPada':source.KALACHAKRA_PADA_TABLE}
    for output,value in ((args.output,result),(args.tables_output,tables)):
        output.parent.mkdir(parents=True,exist_ok=True)
        output.write_text(json.dumps(value,ensure_ascii=False,separators=(',',':'),allow_nan=False)+'\n',encoding='utf-8')
    print(f'Recorded {len(cases)} wrappers ({sum(c["nativeKernel"] for c in cases)} actual kernels), {len(pure_cases)} pure functions, {len(hashes)} hashes')


if __name__=='__main__': main()
