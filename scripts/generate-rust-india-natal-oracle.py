"""Actual source natal methods; production tables contain only fixed remedy data."""
import argparse
import copy
import hashlib
import json
import math
from pathlib import Path
import random
import sys
sys.dont_write_bytecode = True

METHODS = {'remedies':'remedies', 'functionalNature':'functional_nature',
           'kartari':'kartari', 'sudarshana':'sudarshana', 'outerPlanets':'outer_planets',
           'compatibility':'compatibility_shell', 'shashtiamsa':'shashtiamsa',
           'sensitivePoints':'sensitive_points', 'nadi':'nadi'}

def main():
    p = argparse.ArgumentParser()
    p.add_argument('--reference-root', type=Path, required=True)
    p.add_argument('--ephe-path', type=Path, required=True)
    p.add_argument('--output', type=Path, required=True)
    p.add_argument('--tables-output', type=Path, required=True)
    a = p.parse_args()
    ref, out, tables = a.reference_root.resolve(), a.output.resolve(), a.tables_output.resolve()
    if out.is_relative_to(ref) or tables.is_relative_to(ref):
        raise SystemExit('Output must stay outside reference')
    sys.path[:0] = [str(ref/'astropy'), str(ref/'flatlib-ctrad2')]
    import jsonpickle
    import swisseph
    from flatlib import const
    from flatlib.ephem import swe
    from astrostudy.india.india_chart_kernel import IndiaChartKernel
    from astrostudy.india import jyotish_engine as source, remedies
    from astrostudy.india.varga import apply_varga_chart
    if swisseph.version != '2.10.03':
        raise SystemExit('Wrong Swiss version')
    swe.setPath(str(a.ephe_path.resolve()))
    def encode(x):
        return json.loads(jsonpickle.encode(x, unpicklable=False, make_refs=False))
    base = {'date':'1987/9/4','time':'23:48:51','zone':'+05:30','lat':19.076,'lon':72.8777,
            'indiaHsys':0,'indiaAyanamsa':'lahiri','nodeType':'mean'}
    cases = []
    def record(label, settings=None, varga=1, mutate=None, methods=None):
        data = dict(base, **(settings or {}))
        display = IndiaChartKernel(data)
        d1 = copy.deepcopy(display) if varga != 1 else None
        if varga != 1:
            apply_varga_chart(display, varga, None)
        if mutate:
            mutate(display, d1)
        engine = source.JyotishEngine(display, chartnum=varga, d1_perchart=d1)
        expected = {}
        for key in (methods or METHODS):
            try:
                expected[key] = encode(getattr(engine, METHODS[key])())
            except Exception:
                expected[key] = None
        cases.append({'id':label, 'params':data, 'chartnum':varga,
                      'display':encode(display.to_response(data)),
                      'd1':encode(d1.to_response(data)) if d1 is not None else None,
                      'expected':expected,'native':mutate is None})
    for varga in (1,2,3,7,9,12,24,30,60):
        record(f'varga-{varga}', varga=varga)
    for hsys in range(25):
        record(f'house-{hsys}', {'indiaHsys':hsys})
    for label, data in [('bc',{'date':'-43/3/15','zone':0,'lat':41.9,'lon':12.5}),
                        ('julian',{'date':'1400/3/1'}), ('polar',{'date':'2026/6/21','lat':78.2}),
                        ('future',{'date':'4700/5/15'}), ('midnight',{'time':'00:00:00','zone':0})]:
        record(label, data)
    def relocate(o, lon):
        o.lon = lon
        o.sign = const.LIST_SIGNS[int((lon % 360.0)/30.0)%12]
        o.signlon = lon % 30.0
    rng = random.Random(202610113)
    for lagna in range(12):
        for pattern in range(4):
            def mutate(display, d1, lagna=lagna, pattern=pattern):
                relocate(display.chart.get(const.ASC), lagna*30.0+7.5)
                for i,pid in enumerate(source.JYOTISH_PLANETS):
                    sign = ((lagna-1 if i%2 else lagna+1) if pattern<2 else (i*3+lagna))%12
                    if pattern == 1:
                        sign = (lagna + (1 if pid in ('Sun','Mars','Saturn','North Node','South Node') else -1))%12
                    relocate(display.chart.get(pid),sign*30.0+7.123456)
            record(f'lagna-{lagna}-pattern-{pattern}', mutate=mutate)
    for boundary in range(121):
        lon = boundary*3.0
        for offset in (-1e-10,0.0,1e-10):
            def mutate(display,d1,lon=lon,offset=offset):
                for i,pid in enumerate(source.JYOTISH_PLANETS+[const.ASC]):
                    relocate(display.chart.get(pid),lon+offset+i*0.5)
            record(f'longitude-{boundary}-{offset}',mutate=mutate,
                   methods=['shashtiamsa','sensitivePoints','outerPlanets','remedies'])
    for edge in (0.0,0.8,1.0,29.0,120.0,120.8,119.2,240.0,240.8,239.2,359.2):
        for lon in (math.nextafter(edge,-math.inf),edge,math.nextafter(edge,math.inf)):
            def mutate(display,d1,lon=lon):
                for pid in source.JYOTISH_PLANETS+[const.ASC]:
                    relocate(display.chart.get(pid),lon)
            record(f'sensitive-seam-{len(cases)}',mutate=mutate,methods=['sensitivePoints'])
    for moon,rahu in [(0,180),(0,180-1e-10),(0,180+1e-10),(359,1),(1,359),(-360,720)]:
        def mutate(display,d1,moon=moon,rahu=rahu):
            relocate(display.chart.get('Moon'),moon)
            relocate(display.chart.get('North Node'),rahu)
        record(f'nadi-short-arc-{len(cases)}',mutate=mutate,methods=['nadi'])
    for k in range(151):
        for offset in (-1e-12,0.0,1e-12):
            def mutate(display,d1,k=k,offset=offset):
                for i,pid in enumerate(source.JYOTISH_PLANETS):
                    relocate(display.chart.get(pid),k*0.2+offset+i*30.0)
            record(f'nadi-d150-{k}-{offset}',mutate=mutate,methods=['nadi'])
    for pid in source.JYOTISH_PLANETS+[const.ASC,'Uranus','Neptune','Pluto']:
        def mutate(display,d1,pid=pid):
            display.chart.objects.content.pop(pid,None)
            display.chart.angles.content.pop(pid,None)
        record(f'missing-{pid}',mutate=mutate)
    for i in range(20):
        lons=[rng.uniform(-720,1080) for _ in range(10)]
        def mutate(display,d1,lons=lons):
            for pid,lon in zip(source.JYOTISH_PLANETS+[const.ASC],lons):
                relocate(display.chart.get(pid),lon)
        record(f'random-{i}',mutate=mutate)
    files = ['astropy/astrostudy/india/'+x+'.py' for x in
             ('jyotish_engine','remedies','functional_nature','kartari','sudarshana',
              'sensitive_points','yoga_engine','varga','primitives','india_chart_kernel','rasi_dasha')]
    files += ['astropy/astrostudy/nakshatra.py','flatlib-ctrad2/flatlib/const.py']
    files += [str(path.relative_to(ref)).replace('\\', '/')
              for path in sorted((ref/'astropy/astrostudy/india/jyotish_parts').glob('*.py'))]
    hashes={f:hashlib.sha256((ref/f).read_bytes()).hexdigest() for f in files}
    out.parent.mkdir(parents=True,exist_ok=True)
    out.write_text(json.dumps({'sourceHashes':hashes,'cases':cases},ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
    tables.write_text(json.dumps({'provenance':'Fixed original remedy constants, independent of any chart',
                                 'sourceHashes':{f:hashes[f] for f in files[:2]},
                                 'gemTable':remedies.gemstone_table(), 'meta':remedies.compute([])['meta']},
                                ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(f'Recorded {len(cases)} analyses ({sum(c["native"] for c in cases)} native charts), {out.stat().st_size} bytes')

if __name__ == '__main__':
    main()
