"""Execute original longevity wrappers and Harana pipeline; no runtime oracle use."""
import argparse
import ast
import copy
import itertools
import inspect
import json
import math
from pathlib import Path
import random
import sys
sys.dont_write_bytecode=True
from importlib.util import spec_from_file_location, module_from_spec
_spec=spec_from_file_location('yoga_test_tools',Path(__file__).with_name('generate-rust-india-yogas-oracle.py'))
_tools=module_from_spec(_spec)
_spec.loader.exec_module(_tools)


def export_tables(ref,path):
    from astrostudy.india import jyotish_engine as src
    def static(node):
        if isinstance(node,ast.Dict):
            return {ast.literal_eval(k):static(v) for k,v in zip(node.keys,node.values) if isinstance(k,ast.Constant)}
        if isinstance(node,(ast.List,ast.Tuple)):
            return [static(n) for n in node.elts]
        try: return ast.literal_eval(node)
        except (ValueError,TypeError): return None
    tables={'provenance':'Original fixed metadata only; no chart answers',
        'sourceHashes':_tools.source_hashes(ref),'fullYears':src.JyotishEngine.PINDAYU_FULL,
        'exaltLongitudes':src.JyotishEngine.PINDAYU_EXALT_LON,'naturalYears':src.JyotishEngine.NISARGAYU_YEARS}
    for name in ('ayurdaya','ayurdaya_final','_ayurdaya_harana'):
        tree=ast.parse(Path(inspect.getsourcefile(getattr(src.JyotishEngine,name))).read_text(encoding='utf-8'))
        method=next(n for n in ast.walk(tree) if isinstance(n,ast.FunctionDef) and n.name==name)
        returns=[n.value for n in ast.walk(method) if isinstance(n,ast.Return) and isinstance(n.value,ast.Dict)]
        tables[name]=static(max(returns,key=lambda n:len(n.keys)))
        if name=='_ayurdaya_harana':
            profiles=next(n.value for n in ast.walk(method) if isinstance(n,ast.Assign) and isinstance(n.targets[0],ast.Name) and n.targets[0].id=='profiles')
            tables[name]['profiles']=static(profiles)
    if path.resolve().is_relative_to(ref): raise SystemExit('Tables must stay outside reference')
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_text(json.dumps(tables,ensure_ascii=False,indent=2)+'\n',encoding='utf-8',newline='\n')


def main():
    p=argparse.ArgumentParser()
    for opt in ('reference-root','ephe-path','output','tables-output'): p.add_argument('--'+opt,type=Path,required=True)
    args=p.parse_args()
    ref,encode=_tools.setup(args)
    from flatlib import const
    from astrostudy.india import jyotish_engine as src
    from astrostudy.india.india_chart_kernel import IndiaChartKernel
    from astrostudy.india.varga import apply_varga_chart
    base={'date':'1987/9/4','time':'23:48:51','zone':'+05:30','lat':19.076,'lon':72.8777,
          'indiaHsys':0,'indiaAyanamsa':'lahiri','nodeType':'mean'}
    cases=[]
    coverage=_tools.SourceCoverage([Path(inspect.getsourcefile(src.JyotishEngine.ayurdaya)),Path(inspect.getsourcefile(src.JyotishEngine._jaimini_ayur_tri_pair))],
        {'ayurdaya','ayurdaya_final','_ayurdaya_harana','_score','_final_of','_classify','is_malefic',
         '_jaimini_ayur_tri_pair','_quality','_verdict'})
    def record(label,settings=None,varga=1,mutate=None,helper_kwargs=None):
        params=dict(base,**(settings or {}))
        display=IndiaChartKernel(params)
        d1=copy.deepcopy(display) if varga!=1 else None
        if varga!=1: apply_varga_chart(display,varga,None)
        if mutate: mutate(d1 or display)
        e=src.JyotishEngine(display,chartnum=varga,d1_perchart=d1,dasha_seed=params.get('dashaSeed'),
            dasha_system=params.get('dashaSystem'),dasha_year_days=params.get('dashaYearDays'),
            dasha_variants=params.get('dashaVariants'),karaka_scheme=params.get('karakaScheme'))
        c={'id':label,'params':params,'chartnum':varga,'native':mutate is None,
            'display':_tools.response(display,params,encode),'d1':_tools.response(d1,params,encode) if d1 else None,
            'expected':{'ayurdaya':encode(coverage.call(e.ayurdaya)),'ayurdayaFinal':encode(coverage.call(e.ayurdaya_final))}}
        if helper_kwargs is not None:
            c['helperKwargs']=helper_kwargs
            c['expectedHarana']=encode(coverage.call(e._ayurdaya_harana,**helper_kwargs))
        cases.append(c)
    for varga in (1,2,3,7,9,10,12,24,30,60): record(f'varga-{varga}',varga=varga)
    for h in range(25): record(f'hsys-{h}',{'indiaHsys':h})
    for name,settings in [('bc',{'date':'-43/3/15'}),('julian',{'date':'1400/3/1'}),('polar',{'lat':78.2,'date':'2026/6/21'}),('zero',{'time':0,'zone':0})]: record(name,settings)
    options={'ayurdayaMethod':['auto','pindayu','nisargayu','amsayu'],
        'satruksetraExemption':['retrograde','mars'], 'krurodayaDenominator':['zodiac21600','navamsa108'],
        'nisargayuHarana':['none','pindayu_like'],'amsayuMultiplier':['majority_highest','bphs_literal','saravali_multiply'],
        'ayuClassBoundaries':['bphs_32_64_120','modern_32_70_120']}
    from astrostudy.india.dasha_variants import VARIANT_SPECS
    for key in options: options[key]=list(VARIANT_SPECS[key]['values'])
    for vals in itertools.product(*options.values()):
        record('options-'+str(len(cases)),{'dashaVariants':dict(zip(options,vals))})
    for raw in [None,{},[],True,7,'bad',{'ayurdayaMethod':'bad','amsayuMultiplier':False},
                {'ayurdayaMethod':' AMSAYU ','satruksetraExemption':'MARS'}, {'ayuClassBoundaries':None}]:
        record('grammar-'+str(len(cases)),{'dashaVariants':raw})
    for seed in ['moon','sun','mars','mercury','jupiter','venus','saturn','rahu','ketu','asc','lagna',
                 'bhavalagna','horalagna','ghatikalagna','ghatilagna','sreelagna','gulika','maandi','dhuma',
                 'vyatipata','parivesha','indrachapa','upaketu','bad',False,7]:
        record('seed-'+str(seed),{'dashaSeed':seed})
    for system,year,karaka in itertools.product(['vimshottari','yogini','ashtottari','tribhagi'],[360,365.25,365.2425],[7,8]):
        record('dasha-'+str(len(cases)),{'dashaSystem':system,'dashaYearDays':year,'karakaScheme':karaka})
    rng=random.Random(202610116)
    def relocate_values(values,lagna,retro=()):
        def mutate(chart):
            _tools.relocate(chart.chart.get('Asc'),lagna)
            for i,(pid,lon) in enumerate(zip(src.JYOTISH_PLANETS,values)):
                o=chart.chart.get(pid)
                _tools.relocate(o,lon)
                o.movedir='Retrograde' if i in retro else 'Direct'
        return mutate
    for lagna in range(12):
        for pattern in range(6):
            vals=[((lagna+i+pattern)%12)*30+15.125 for i in range(9)]
            if pattern==0: vals[0]=lagna*30+7.5
            if pattern==1: vals[0]=vals[1]=vals[2]=vals[3]=lagna*30+15
            record(f'lagna-{lagna}-pattern-{pattern}',mutate=relocate_values(vals,lagna*30+12.125,(1,2,3,5)))
    for i in range(120):
        vals=[rng.uniform(-720,1080) for _ in range(9)]
        record(f'random-{i}',mutate=relocate_values(vals,rng.uniform(-720,1080),tuple(i for i in range(7) if rng.random()<.5)))
    for lon in (0,2,5,8,12,20):
        record(f'low-amsayu-{lon}',{'dashaVariants':{'ayurdayaMethod':'amsayu'}},
               mutate=relocate_values([lon]*9,1.0))
    record('krurodaya-waning-moon-not-benefic',mutate=relocate_values([10,210,20,15,40,70,20,90,270],15))
    def missing_benefic_in_krurodaya(chart):
        relocate_values([10,210,20,15,40,70,20,90,270],15)(chart)
        chart.chart.objects.content.pop('Jupiter',None)
    record('krurodaya-missing-benefic',mutate=missing_benefic_in_krurodaya)
    record('variant-json-grammar',{'dashaVariants':'{"ayurdayaMethod":"amsayu","satruksetraExemption":"mars"}'})
    for pid in src.JYOTISH_PLANETS+['Asc']:
        def remove(chart,pid=pid):
            chart.chart.objects.content.pop(pid,None)
            chart.chart.angles.content.pop(pid,None)
        record(f'missing-{pid}',mutate=remove)
        record(f'missing-d1-varga9-{pid}',varga=9,mutate=remove)
    for pid in ('Asc','Sun','Moon','Mercury'):
        for field,value in [('lon','bad'),('lon',None),('sign','unknown'),('signlon','bad')]:
            def corrupt(chart,pid=pid,field=field,value=value): setattr(chart.chart.get(pid),field,value)
            record(f'invalid-{pid}-{field}-{value}',mutate=corrupt)
    for pid in src.JYOTISH_PLANETS[:7]:
        for lon in [0,10,33,95,165,200,267,298,360,-360,720,3.3333333333333335]:
            record(f'harana-{pid}-{lon}',mutate=relocate_values([lon+i*30 for i in range(9)],lon),
                helper_kwargs={'base_map':{pid:lon+30},'apply_krurodaya':False,'neecha_half':True})
    for kwargs in [{'full_table':{}},{'base_map':{}},{'base_map':{'Sun':'bad'}},
                   {'method_label':'custom','raw_total':0,'satruksetra_exemption':'bad'},
                   {'base_map':{p:50.125 for p in src.JYOTISH_PLANETS[:7]},'apply_krurodaya':False,'neecha_half':True}]:
        record('helper-'+str(len(cases)),helper_kwargs=kwargs)
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(json.dumps({'sourceHashes':_tools.source_hashes(ref),'sourceCoverage':coverage.report(ref),'cases':cases},ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8',newline='\n')
    export_tables(ref,args.tables_output)
    print(f'Recorded {len(cases)} longevity pairs; {sum(c["native"] for c in cases)} actual charts; {sum("expectedHarana" in c for c in cases)} pure Harana cases')

if __name__=='__main__': main()
