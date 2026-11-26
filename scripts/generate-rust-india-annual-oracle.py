"""Original annual service calls, actual solar/tithi kernels and Tripataki.

The recorder observes build_tajaka's real arguments and forwards every call to
the actual original function. Native production includes no oracle responses.
"""
import argparse
import copy
import datetime as clock_module
from datetime import datetime as RealDatetime
import hashlib
import inspect
import json
from pathlib import Path
import sys
sys.dont_write_bytecode = True

NOW = '2026-10-11 12:34:56.123456'


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--reference-root',type=Path,required=True)
    parser.add_argument('--ephe-path',type=Path,required=True)
    parser.add_argument('--output',type=Path,required=True)
    args=parser.parse_args()
    ref,out=args.reference_root.resolve(),args.output.resolve()
    if out.is_relative_to(ref):
        raise SystemExit('Output must stay outside the read-only source')
    sys.path[:0]=[str(ref/'astropy'),str(ref/'flatlib-ctrad2')]
    import jsonpickle
    import swisseph
    from flatlib import const
    from flatlib.ephem import swe
    from astrostudy.india.india_chart_kernel import IndiaChartKernel
    from astrostudy.india import jyotish_engine, tajaka
    from websrv.webindiasrv import IndiaAstroSrv
    if swisseph.version != '2.10.03':
        raise SystemExit('Wrong Swiss version')
    swe.setPath(str(args.ephe_path.resolve()))

    class FrozenDatetime(RealDatetime):
        @classmethod
        def now(cls,tz=None):
            value=RealDatetime.fromisoformat(NOW)
            return value if tz is None else value.replace(tzinfo=tz)
    clock_module.datetime=FrozenDatetime
    jyotish_engine.datetime=FrozenDatetime

    def encode(value):
        return json.loads(jsonpickle.encode(value,unpicklable=False,make_refs=False))

    original_build=tajaka.build_tajaka
    build_signature=inspect.signature(original_build)
    calls=[]
    def record_build(*pos,**kwargs):
        bound=build_signature.bind(*pos,**kwargs)
        bound.apply_defaults()
        calls.append(encode(dict(bound.arguments)))
        return original_build(*pos,**kwargs)
    tajaka.build_tajaka=record_build

    base={'date':'1973/11/29','time':'21:17:43','zone':'+08:00',
          'lat':47.5615,'lon':-52.7126,'hsys':0,'siderealMode':'lahiri'}
    inputs=[]
    def case(label,**fields):
        inputs.append((label,dict(base,**fields)))
    for year in (1901,1947,1973,1999,2000,2015,2025,2026,2027,2049,2098):
        case(f'solar-{year}',tajakaYear=year)
    for annual_type in ('varsha','tithi','unknown',True,0,''):
        case(f'annual-type-{annual_type}',tajakaYear=2027,annualChartType=annual_type)
    for year in (2025,2026,2028):
        case(f'leap-birth-{year}',date='2000/2/29',time='06:07:08',tajakaYear=year)
        case(f'leap-tithi-{year}',date='2000/2/29',time='06:07:08',tajakaYear=year,annualChartType='tithi')
    case('dash-date',date='1973-11-29',tajakaYear=2026)
    case('relocated-zero',tajakaYear=2027,varshaLat=0,varshaLon=0,annualChartType='tithi')
    case('relocated',tajakaYear=2027,varshaLat=-33.86,varshaLon=151.2)
    case('one-relocation-field',tajakaYear=2027,varshaLat=-33.86)
    case('julian-birth',date='1400/3/1',time='00:00:00',zone=0,tajakaYear=2027)
    case('bc-birth',date='-0043/3/15',time='12:00:00',zone=0,tajakaYear=2027)
    case('polar',lat=78.2,lon=15.6,tajakaYear=2027)
    for mode in ('raman','true_citra','krishnamurti','fagan_bradley'):
        case(f'ayanamsa-{mode}',siderealMode=mode,tajakaYear=2027,annualChartType='tithi')
    for house in (3,5,7,24):
        case(f'house-{house}',hsys=house,tajakaYear=2027)
    # An unbounded year can terminate the original C ephemeris process; keep
    # the service corpus inside representable calendar/ephemeris inputs.
    for year in (None,0,False,'','２０２７',' 2_0_2_7 ',2027.9,'bad','nan',0.01,-1,10000):
        case(f'year-grammar-{len(inputs)}',tajakaYear=year)
    case('blockers',tajakaYear=2027,dashaVariants={'vedhaBlockers':'exclude_nodes'})
    case('annual-schools',tajakaYear=2027,dashaVariants={'tajakaYearBasis':'tropical',
         'varshaLordRule':'panchavargiya','patyayiniLagnaPoint':'longitude'})

    srv=IndiaAstroSrv()
    records=[]
    for label,data in inputs:
        natal=IndiaChartKernel(data)
        engine=jyotish_engine.JyotishEngine(natal,chartnum=1)
        natal_jyotish={'dasha':{'vimshottari':engine.vimshottari()}}
        calls.clear()
        annual=srv._compute_tajaka(copy.deepcopy(data),natal,natal_jyotish=natal_jyotish)
        annual_inputs=calls[-1] if calls else None
        meta={k:annual[k] for k in ('tajakaYear','annualType','anniversaryAdjusted',
              'praveshMoment','annualTypeNote') if isinstance(annual,dict) and k in annual}
        tripataki=srv._compute_tripataki(copy.deepcopy(data),natal)
        solar=None
        try:
            year=int(data.get('tajakaYear') or 2026)
            parts=str(data['date']).lstrip('-').replace('/','-').split('-')
            def build_at(ds,ts):
                p=dict(data,date=ds,time=ts)
                p.pop('chartnum',None)
                return IndiaChartKernel(p)
            moment,adjusted=srv._solar_return_moment(build_at,year,parts[1],parts[2],natal.chart.getObject(const.SUN).lon)
            solar={'moment':moment.isoformat(' '),'adjusted':adjusted}
        except Exception:
            pass
        records.append({'id':label,'params':data,'nowLocal':NOW,'natal':encode(natal.to_response(data)),
            'natalJyotish':encode(natal_jyotish),'annualInputs':annual_inputs,'annualMeta':encode(meta),
            'annualResult':encode(annual),'tripataki':encode(tripataki),'solar':solar})

    helpers=[]
    def helper(method,params,fn):
        row={'method':method,'params':params}
        try: row['expected']=encode(fn())
        except Exception as exc: row['error']=str(exc)
        helpers.append(row)
    for jd in (0,2440587.5,2451545.0,2461324.5,-1e20,1e20,1e300):
        for zone in (-14,-5.5,0,5.5,8,14):
            helper('weekday',{'jd':jd,'zone':zone},lambda jd=jd,zone=zone:srv._weekday_from_jd_local(jd,zone))
    for key in ('sun',None,'',False,{},['moon']):
        for ratio in (None,0,1,.125,-.01,1.01,' ０.２_５ ',True,'bad',{},[]):
            params={'dasha':{'vimshottari':{'firstLord':{'key':key},'moonNakshatra':{'remainingRatio':ratio,'progress':.4}}}}
            helper('mudda',params,lambda params=params:srv._natal_mudda_inputs(params))
    for value in (None,'sun',[],{'dasha':{}},{'dasha':{'vimshottari':{'firstLord':'moon','moonNakshatra':{'progress':.7}}}}):
        helper('mudda',value,lambda value=value:srv._natal_mudda_inputs(value))
    for kind in ('linear','hole','missing','constant','curved'):
        for half in (0,2,20,40):
            for target in (0,5,180,359.9999):
                params={'kind':kind,'halfDays':half,'target':target,'anchor':2451545.123456}
                def elong(jd,kind=kind):
                    if kind=='missing' or (kind=='hole' and abs(jd-2451545.123456)<.25):return None
                    if kind=='constant':return 5.0
                    delta=jd-2451545.123456
                    return (123.45+delta*12.1907+(0.005*delta*delta if kind=='curved' else 0))%360.0
                helper('tithiRoot',params,lambda elong=elong,target=target,half=half:tajaka.tithi_pravesh_moment(elong,target,2451545.123456,search_half_days=half))
    sources=['astropy/websrv/webindiasrv.py','astropy/astrostudy/india/tajaka.py',
             'astropy/astrostudy/india/tripataki.py','astropy/astrostudy/india/jyotish_engine.py',
             'astropy/astrostudy/india/india_chart_kernel.py','flatlib-ctrad2/flatlib/ephem/swe.py']
    result={'generator':Path(__file__).name,'sources':[{ 'file':p,'sha256':hashlib.sha256((ref/p).read_bytes()).hexdigest()} for p in sources],
            'cases':records,'helpers':helpers}
    out.parent.mkdir(parents=True,exist_ok=True)
    out.write_text(json.dumps(result,ensure_ascii=False,allow_nan=False),encoding='utf8',newline='\n')
    print(f'Recorded {len(records)} original annual services and {len(helpers)} helpers; {out.stat().st_size} bytes')


if __name__=='__main__':main()
