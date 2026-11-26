"""Record actual original KP and Muhurta outputs, never write reference files.

This script is test-only: native production neither invokes Python nor reads
the generated fixture. Boundary expectations come from the original functions.
"""
import argparse
import copy
import hashlib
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
    args = parser.parse_args()
    reference, output = args.reference_root.resolve(), args.output.resolve()
    if output.is_relative_to(reference):
        raise SystemExit('Output must be outside read-only reference')
    sys.path.insert(0, str(reference / 'flatlib-ctrad2'))
    sys.path.insert(0, str(reference / 'astropy'))
    import jsonpickle
    import swisseph
    from flatlib import const
    from flatlib.datetime import Datetime
    from flatlib.ephem import eph, swe
    from astrostudy.india import jyotish_engine as source
    from astrostudy.india import kp_system as kp
    from astrostudy.india import muhurta_day as md
    from astrostudy.india.india_chart_kernel import IndiaChartKernel, INDIA_AYANAMSA_MODES
    from astrostudy.india.varga import apply_varga_chart, VARGA_VARIANT_CHOICES, VARGA_DEFINITIONS
    assert swisseph.version == '2.10.03'
    swe.setPath(str(args.ephe_path.resolve()))
    encode = lambda v: json.loads(jsonpickle.encode(v, unpicklable=False, make_refs=False))
    adjacent = lambda v: [math.nextafter(v, -math.inf), v, math.nextafter(v, math.inf)]
    cases, pure_cases = [], []
    functions = {name: getattr(kp, name) for name in (
        'kp_subdivide','kp_levels','kp_249_table','cuspal_sublords',
        'significators','sign_lord','ruling_planets','ruling_planets_extended')}
    functions.update({name: getattr(md, name) for name in (
        'birth_muhurta','day_muhurtas','night_muhurtas','all_muhurtas')})
    functions['kp_sublord'] = lambda lon: source.JyotishEngine.kp_sublord(None, lon)
    def pure(name, *values, **kwargs):
        row = {'name':name,'args':values,'kwargs':kwargs}
        try:
            row['expected'] = encode(functions[name](*values, **kwargs))
        except Exception as exc:
            row['expectedError'] = type(exc).__name__
        pure_cases.append(row)

    # Exact subdivision cuts at each of all six depths, nextafter on both
    # sides, and unnormalized longitudes catch original legacy/new differences.
    probes = set([-720.0,-360.0,-1e-14,0.0,360.0,720.0])
    for nak_i in range(27):
        start = nak_i * kp.NAK_SPAN
        lord = kp.DASHA_ORDER[nak_i%9]
        width = kp.NAK_SPAN
        probes.update(adjacent(start))
        for depth in range(1,6):
            idx = kp.DASHA_ORDER.index(lord)
            cursor = 0.0
            for k in range(9):
                candidate = kp.DASHA_ORDER[(idx+k)%9]
                part = width * kp.DASHA_YEARS[candidate]/120
                probes.update(adjacent(start+cursor))
                cursor += part
            # Descend along a nonzero-index branch so deeper offsets are real.
            chosen = (nak_i+depth)%9
            skip = sum(width * kp.DASHA_YEARS[kp.DASHA_ORDER[(idx+k)%9]]/120 for k in range(chosen))
            start += skip
            lord = kp.DASHA_ORDER[(idx+chosen)%9]
            width *= kp.DASHA_YEARS[lord]/120
    for lon in sorted(probes):
        pure('kp_sublord',lon)
        pure('kp_levels',lon,6)
        pure('kp_subdivide',lon,6)
    for depth in [-9,0,1,2,3,4,5,6,7,20]:
        pure('kp_subdivide',119.083333,depth)
        pure('kp_levels',119.083333,depth)
    for depth in [None,'2','bad',True,False,0.5,2.5,6.5]:
        pure('kp_subdivide',119.083333,depth)
        pure('kp_levels',119.083333,depth)
    for lon in [None,'bad','119.0833','１_２.３４',True,False]:
        pure('kp_sublord',lon)
        pure('kp_levels',lon)
    pure('kp_249_table')
    for lons in [[],[None],[None,0,30,-30,360,119.0833],list(range(0,360,30))]:
        pure('cuspal_sublords',lons)
    for sign in range(-14,27):
        pure('sign_lord',sign)
    for wd in range(-8,15):
        pure('ruling_planets',1,'Ketu',4,'Moon',wd)
        pure('ruling_planets_extended',12,'Mercury',5,'Sun',wd,'Saturn','Rahu')
        pure('ruling_planets_extended',1,None,4,None,wd)
    pure('ruling_planets',1,'Ketu',None,None,1)
    pdata={'Sun':{'house':1,'starLord':'Moon','ownHouses':[5]},
           'Moon':{'house':2,'starLord':'Sun','ownHouses':[4]},
           'Mercury':{'house':2,'starLord':'Sun','ownHouses':[3,6,3,None]},
           'North Node':{'house':None,'starLord':'unknown','ownHouses':None}}
    pure('significators',{})
    pure('significators',pdata)
    pure('significators',pdata,{'unknown':12})
    pure('significators',{'Sun':{'house':1.25,'starLord':'Moon','ownHouses':[True,1,3.25,None]},
                         'Moon':{'house':False,'starLord':'Sun','ownHouses':[2,2.5,2.0]}})
    pure('significators',{'Sun':{'house':'z','starLord':'Moon','ownHouses':['a','b']},
                         'Moon':{'house':'a','starLord':'Sun','ownHouses':['b','c']}})
    pure('significators',{'Sun':{'house':1,'starLord':'Moon','ownHouses':[1,'2']},'Moon':{}})
    pure('significators',{'Sun':{'house':[],'starLord':'Sun'}})
    for sign in ['１_２','+1_2',True,False,1.5,None,'1.0','bad']:
        pure('sign_lord',sign)
    for key in ['day_muhurtas','night_muhurtas','all_muhurtas']:
        pure(key)
    for center in [99.0,100.0,100.5,101.0,101.5]+[100+i/30 for i in range(31)]:
        for birth in adjacent(center):
            pure('birth_muhurta',birth,100.0,100.5,101.0)
    for args4 in [(None,100,100.5,101),(100,None,100.5,101),(100,100,None,101),
                  (100,100,100.5,None),(100,100,100,101),(100,100,100.5,100.4),
                  ('bad',100,100.5,101),('100.1','100','100.5','101')]:
        pure('birth_muhurta',*args4)
    pure('kp_sublord',lon=119.0833)
    pure('kp_subdivide',lon=119.0833,depth=3)
    pure('kp_levels',lon=119.0833,depth=4)
    pure('cuspal_sublords',cusp_lons=[0,None,120])
    pure('sign_lord',sign_no=5)
    pure('significators',planet_data=pdata,house_occupancy={'unknown':9})
    pure('ruling_planets',lagna_sign=4,lagna_nak_lord='Saturn',moon_sign=1,moon_nak_lord='Ketu',weekday=0)
    pure('ruling_planets_extended',lagna_sign=4,lagna_nak_lord='Saturn',moon_sign=1,moon_nak_lord='Ketu',weekday=0,lagna_sub_lord='Rahu')
    pure('birth_muhurta',birth_jd=100.25,sunrise_jd=100,sunset_jd=100.5,next_sunrise_jd=101)
    for fn in ['kp_249_table','day_muhurtas','night_muhurtas','all_muhurtas']:
        pure(fn,bogus=1)
        pure(fn,1)
    pure('kp_levels',119.0833,lon=119.0833)
    pure('kp_levels',119.0833,unknown=2)
    pure('kp_subdivide',119.0833,2,3)
    pure('ruling_planets',1,'Ketu',1,'Ketu')

    base={'date':'1987/09/04','time':'23:48:51','zone':'+05:30','ad':1,
          'lat':19.076,'lon':72.8777,'indiaAyanamsa':'lahiri','indiaHsys':0,'nodeType':'mean'}
    def compact(kernel,data):
        response=encode(kernel.to_response(data))
        return {'params':response['params'],'chart':{k:response['chart'][k] for k in ('objects','date','geo','isDiurnal')}}
    def record(case_id,params=None,chartnum=1,variant=None,mutate=None):
        data=dict(base,**(params or {}))
        display=IndiaChartKernel(data)
        d1=copy.deepcopy(display) if chartnum!=1 else display
        if chartnum!=1:
            apply_varga_chart(display,chartnum,variant)
        if mutate:
            mutate(display,d1)
        engine=source.JyotishEngine(display,chartnum=chartnum,d1_perchart=d1 if chartnum!=1 else None)
        row={'id':case_id,'params':data,'display':compact(display,data),'d1':compact(d1,data),'nativeKernel':mutate is None}
        try:
            row['expected']=encode({'kp':engine.kp(),'muhurta':engine.muhurta()})
            row['placidusCusps']=engine._kp_placidus_cusps()
        except Exception as exc:
            row['expectedError']=type(exc).__name__
        cases.append(row)
    for ayanamsa in INDIA_AYANAMSA_MODES:
        record('ayanamsa-'+ayanamsa,{'indiaAyanamsa':ayanamsa})
    for house in [0]+list(range(2,25)):
        record(f'house-{house}',{'indiaHsys':house})
    for varga in [dict({'chartnum': cn}, **definition) for cn, definition in VARGA_DEFINITIONS.items()]:
        if varga['chartnum']!=1:
            record(f'varga-{varga["chartnum"]}',chartnum=varga['chartnum'])
    for varga,variants in VARGA_VARIANT_CHOICES.items():
        for variant in variants:
            record(f'varga-{varga}-{variant}',{'vargaVariant':{str(varga):variant}},varga,variant)
    for name,params in [
        ('utc',{'date':'2001/01/01','time':'00:00:00','zone':0,'lat':51.4779,'lon':0}),
        ('southern',{'date':'2023/02/17','time':'13:17:43','zone':'+11:00','lat':-33.8688,'lon':151.2093}),
        ('bce',{'date':'0500/03/21','time':'14:11:31','zone':'+02:00','lat':30.04,'lon':31.24,'ad':-1}),
        ('extreme-bce',{'date':'6000/03/21','time':'14:11:31','zone':'+02:00','lat':30.04,'lon':31.24,'ad':-1}),
        ('julian-last',{'date':'1582/10/04','time':'23:59:57','zone':'+01:00','lat':41.9,'lon':12.5}),
        ('gregorian-first',{'date':'1582/10/15','time':'00:00:02','zone':'+01:00','lat':41.9,'lon':12.5}),
        ('polar-summer',{'date':'2024/06/21','time':'12:34:56','zone':'+02:00','lat':78.2232,'lon':15.6469,'indiaHsys':3}),
        ('polar-winter',{'date':'2024/12/21','time':'01:11:29','zone':'+01:00','lat':78.2232,'lon':15.6469,'indiaHsys':4}),
        ('ancient',{'date':'42/1/2','time':'4:5','zone':0,'lat':31.2,'lon':29.9}),
        ('future',{'date':'4700/05/15','time':'11:16:31','zone':'+09:00','lat':35.7,'lon':139.7}),
        ('far-future',{'date':'12000/05/15','time':'11:16:31','zone':'+09:00','lat':35.7,'lon':139.7}),
        ('input-null',{'indiaAyanamsa':None,'indiaHsys':None,'nodeType':None}),
    ]:
        record(name,params)
    for weekday in range(7):
        for hour in [0,5,6,12,18,23]:
            record(f'weekday-{weekday}-{hour}',{'date':f'2024/09/{1+weekday:02d}','time':f'{hour:02d}:07:31'})
    rng=random.Random(202610116)
    for i in range(20):
        record(f'random-{i}',{'date':f'{rng.randint(1800,2100)}/{rng.randint(1,12):02d}/{rng.randint(1,28):02d}',
               'time':f'{rng.randrange(24):02d}:{rng.randrange(60):02d}:{rng.randrange(60):02d}',
               'zone':rng.choice(['-08:00','+01:00','+05:30','+08:00','+09:30']),
               'lat':rng.uniform(-60,60),'lon':rng.uniform(-175,175),'nodeType':rng.choice(['mean','true'])})
    for missing in source.JYOTISH_PLANETS+[const.ASC]:
        def mutate(display,d1,missing=missing):
            display.chart.objects.content={k:v for k,v in display.chart.objects.content.items() if k!=missing}
            display.chart.angles.content={k:v for k,v in display.chart.angles.content.items() if k!=missing}
        record('missing-'+missing,mutate=mutate)
    for lat in [90.0,-90.0,91.0,-91.0]:
        def mutate(display,d1,lat=lat):
            display.pos.lat=lat
        record(f'geo-lat-{lat}',mutate=mutate)
    for target in [const.ASC,const.MOON,const.NORTH_NODE]:
        for longitude in [v for c in [0.0,30.0,120.0,276+40/60,280+53/60+20/3600] for v in adjacent(c)]:
            def mutate(display,d1,target=target,longitude=longitude):
                display.chart.get(target).relocate(longitude%360.0)
            record(f'longitude-{target}-{longitude}',mutate=mutate)
    for event in ['sunrise','sunset','midday','next-sunrise']:
        for delta in [-1e-8,0.0,1e-8]:
            def mutate(display,d1,event=event,delta=delta):
                sr=eph.lastSunrise(display.dateTime.jd,display.pos.lat,display.pos.lon)
                ss=eph.nextSunset(sr,display.pos.lat,display.pos.lon)
                ns=eph.nextSunrise(ss,display.pos.lat,display.pos.lon)
                jd={'sunrise':sr,'sunset':ss,'midday':sr+(ss-sr)/2,'next-sunrise':ns}[event]+delta
                display.dateTime=Datetime.fromJD(jd,display.zone)
                display.chart.date=display.dateTime
                display.chart.orgdate=display.dateTime
            record(f'time-{event}-{delta}',mutate=mutate)
    files=['astropy/astrostudy/india/'+f for f in ['jyotish_engine.py','kp_system.py','muhurta_day.py','india_chart_kernel.py','rasi_dasha.py','varga.py']]
    files += ['astropy/astrostudy/nakshatra.py'] + ['flatlib-ctrad2/flatlib/'+f for f in ['datetime.py','angle.py','ephem/eph.py','ephem/swe.py']]
    files += [str(path.relative_to(reference)).replace('\\', '/') for path in sorted((reference/'astropy/astrostudy/india/jyotish_parts').glob('*.py'))]
    payload={'generator':Path(__file__).name,'swissephVersion':swisseph.version,
             'provenance':'Actual original KP/Muhurta wrappers and pure helpers; no runtime oracle lookup.',
             'sources':[{'file':f,'sha256':hashlib.sha256((reference/f).read_bytes()).hexdigest()} for f in files],
             'cases':cases,'pureCases':pure_cases}
    output.parent.mkdir(parents=True,exist_ok=True)
    output.write_bytes((json.dumps(payload,ensure_ascii=False,separators=(',',':'),allow_nan=False)+'\n').encode('utf-8'))
    print(f'Recorded {len(cases)} wrappers ({sum(c["nativeKernel"] for c in cases)} native), {len(pure_cases)} pure cases; {output.stat().st_size} bytes')


if __name__=='__main__':
    main()
