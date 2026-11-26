"""The five remaining actual Jyotish graha dasha families and their D1/display bases."""
import argparse
import copy
from datetime import datetime as RealDatetime
import hashlib
import json
import math
from pathlib import Path
import random
import sys
sys.dont_write_bytecode = True

METHODS={'naisargika':'naisargika_dasha','mula':'mula_dasha',
         'sudarshanaChakra':'sudarshana_chakra_dasha','taraDasha':'tara_dasha','akkg':'akkg_dasha'}
NOW='2026-10-11 12:34:56.123456'

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--reference-root',type=Path,required=True)
    p.add_argument('--ephe-path',type=Path,required=True)
    p.add_argument('--output',type=Path,required=True)
    a=p.parse_args()
    ref,out=a.reference_root.resolve(),a.output.resolve()
    if out.is_relative_to(ref):
        raise SystemExit('Output must be outside reference')
    sys.path[:0]=[str(ref/'astropy'),str(ref/'flatlib-ctrad2')]
    import jsonpickle
    import swisseph
    from flatlib import const
    from flatlib.ephem import swe
    from astrostudy.india import jyotish_engine as source
    from astrostudy.india.india_chart_kernel import IndiaChartKernel
    from astrostudy.india.varga import apply_varga_chart
    if swisseph.version!='2.10.03':
        raise SystemExit('Wrong Swiss version')
    swe.setPath(str(a.ephe_path.resolve()))
    class FrozenDatetime(RealDatetime):
        frozen=RealDatetime.fromisoformat(NOW)
        @classmethod
        def now(cls,tz=None):
            if tz is not None: raise ValueError('Unexpected source clock zone')
            return cls.frozen
    source.datetime=FrozenDatetime
    def encode(x):
        return json.loads(jsonpickle.encode(x,unpicklable=False,make_refs=False))
    def compact(kernel,data):
        value=encode(kernel.to_response(data))
        return {'params':value['params'],'chart':{'objects':value['chart']['objects']}}
    base={'date':'1987/9/4','time':'23:48:51','zone':'+05:30','lat':19.076,'lon':72.8777,
          'indiaAyanamsa':'lahiri','indiaHsys':0,'nodeType':'mean'}
    cases=[]
    def record(label,settings=None,varga=1,variant=None,mutate=None,now=NOW):
        FrozenDatetime.frozen=RealDatetime.fromisoformat(now)
        data=dict(base,**(settings or {}))
        display=IndiaChartKernel(data)
        d1=copy.deepcopy(display) if varga!=1 else None
        if varga!=1: apply_varga_chart(display,varga,variant)
        if mutate: mutate(display,d1)
        engine=source.JyotishEngine(display,chartnum=varga,d1_perchart=d1,
            dasha_year_days=data.get('dashaYearLength'),dasha_variants=data.get('dashaVariants'),
            karaka_scheme=data.get('karakaScheme'))
        engine._now_local=lambda: FrozenDatetime.frozen
        expected={}
        for key,method in METHODS.items():
            try: expected[key]=encode(getattr(engine,method)())
            except Exception: expected[key]=None
        cases.append({'id':label,'params':data,'chartnum':varga,'variant':variant,'nowLocal':now,
                      'display':compact(display,data),'d1':compact(d1,data) if d1 else None,
                      'expected':expected,'native':mutate is None})
    for varga in (1,2,3,7,9,12,24,30,60):
        for scheme in ('7','8'):
            record(f'varga-{varga}-karaka-{scheme}',{'karakaScheme':scheme},varga)
    for year in (365.25,365.2425,360.0,365.2422,365.2563,'٣٦٠','３６５.２４２２','360.0000005'):
        for order in ('fixed_natural','kendra_strength'):
            record(f'year-{year}-order-{order}',{'dashaYearLength':year,'dashaVariants':{'naisargikaOrder':order}},9)
    for label,data in [('bc',{'date':'-43/3/15','zone':0,'lat':41.9,'lon':12.5}),
        ('julian',{'date':'1400/3/1'}),('year-one',{'date':'1/1/2'}),('year-42',{'date':'42/1/2'}),
        ('datetime-end',{'date':'9999/5/18'}),('future-birth',{'date':'2060/5/18'}),
        ('polar',{'date':'2026/6/21','lat':78.2}),('midnight',{'time':'00:00:00','zone':0}),
        ('invalid-options',{'karakaScheme':7.0,'dashaVariants':'bad','dashaYearLength':0})]:
        record(label,data)
    for now in ('1987-09-04 23:48:50.999999','1987-09-04 23:48:51','1987-09-04 23:48:51.000001',
                '1800-01-01 00:00:00','2200-01-01 00:00:00'):
        record(f'now-{now}',now=now)
    def relocate(o,v):
        o.lon=v
        o.sign=const.LIST_SIGNS[int((v%360.0)/30.0)%12]
        o.signlon=v%30.0
    for lagna in range(12):
        for pattern in range(4):
            def mutate(display,d1,lagna=lagna,pattern=pattern):
                relocate(display.chart.get(const.ASC),lagna*30.0+5)
                for i,pid in enumerate(source.JYOTISH_PLANETS):
                    v=((i*3+lagna)%12)*30.0+(15.0 if pattern<2 else i*2.12345)
                    if pattern==1: v=lagna*30.0+15.0
                    relocate(display.chart.get(pid),v)
            record(f'lagna-{lagna}-pattern-{pattern}',mutate=mutate)
    for pid in source.JYOTISH_PLANETS+[const.ASC]:
        for varga in (1,9):
            def mutate(display,d1,pid=pid):
                display.chart.objects.content.pop(pid,None)
                display.chart.angles.content.pop(pid,None)
                if d1:
                    d1.chart.objects.content.pop(pid,None)
                    d1.chart.angles.content.pop(pid,None)
            record(f'missing-{pid}-d{varga}',varga=varga,mutate=mutate)
    rng=random.Random(202610114)
    for i in range(36):
        values=[rng.uniform(-360,720) for _ in range(10)]
        def mutate(display,d1,values=values):
            for pid,v in zip(source.JYOTISH_PLANETS+[const.ASC],values):
                relocate(display.chart.get(pid),v)
        record(f'random-{i}',{'karakaScheme':str(7+i%2),'dashaVariants':{'naisargikaOrder':'kendra_strength'}},mutate=mutate)
    for sign in range(12):
        for degree in (0.0,1.0,10.0,15.0,20.0,29.999999999):
            def mutate(display,d1,sign=sign,degree=degree):
                for pid in source.JYOTISH_PLANETS+[const.ASC]:
                    relocate(display.chart.get(pid),sign*30.0+degree)
            record(f'dignity-{sign}-{degree}',mutate=mutate)
    files=['astropy/astrostudy/india/'+s+'.py' for s in ('jyotish_engine','dasha_variants','primitives','india_chart_kernel','varga')]
    files+=['astropy/astrostudy/nakshatra.py','flatlib-ctrad2/flatlib/const.py']
    files += [str(path.relative_to(ref)).replace('\\', '/')
              for path in sorted((ref/'astropy/astrostudy/india/jyotish_parts').glob('*.py'))]
    result={'sourceHashes':{f:hashlib.sha256((ref/f).read_bytes()).hexdigest() for f in files},'cases':cases}
    out.parent.mkdir(parents=True,exist_ok=True)
    out.write_text(json.dumps(result,ensure_ascii=False,separators=(',',':'),allow_nan=False)+'\n',encoding='utf-8')
    print(f'Recorded {len(cases)} complete five-family outputs, {sum(c["native"] for c in cases)} native, {out.stat().st_size} bytes')

if __name__=='__main__': main()
