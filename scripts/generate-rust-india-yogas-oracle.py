"""Execute original YogaEngine; fixed catalog text is exported independently.

Never writes inside the source snapshot. Python is test tooling only.
"""
import argparse
import ast
import copy
import hashlib
import json
import math
from pathlib import Path
import random
import sys
sys.dont_write_bytecode = True


def setup(args):
    ref = args.reference_root.resolve()
    if args.output.resolve().is_relative_to(ref):
        raise SystemExit('Output must be outside reference')
    sys.path[:0] = [str(ref/'astropy'), str(ref/'flatlib-ctrad2')]
    import jsonpickle
    import swisseph
    from flatlib.ephem import swe
    if swisseph.version != '2.10.03':
        raise SystemExit('Expected Swiss 2.10.03')
    swe.setPath(str(args.ephe_path.resolve()))
    return ref, lambda x: json.loads(jsonpickle.encode(x, unpicklable=False, make_refs=False))


def source_hashes(ref):
    files = ['astropy/astrostudy/india/'+s+'.py' for s in
             ('jyotish_engine','yoga_engine','primitives','varga','rasi_dasha',
              'india_chart_kernel','dasha_variants')]
    files += ['astropy/astrostudy/nakshatra.py','flatlib-ctrad2/flatlib/const.py',
              'flatlib-ctrad2/flatlib/ephem/eph.py']
    files += [str(path.relative_to(ref)).replace('\\', '/')
              for path in sorted((ref/'astropy/astrostudy/india/jyotish_parts').glob('*.py'))]
    return {f:hashlib.sha256((ref/f).read_bytes()).hexdigest() for f in files}


class SourceCoverage:
    """Trace the imported source directly; never replaces or rewrites code."""
    def __init__(self, paths, names=None):
        self.paths={str(p.resolve()).replace('\\','/').casefold():p for p in paths}
        self.names=names
        self.lines={str(p):set() for p in paths}
    def trace(self,frame,event,arg):
        if event=='call':
            path=self.paths.get(frame.f_code.co_filename.replace('\\','/').casefold())
            if path is None or (self.names and frame.f_code.co_name not in self.names): return None
            return self.trace
        if event=='line':
            path=self.paths.get(frame.f_code.co_filename.replace('\\','/').casefold())
            if path is not None: self.lines[str(path)].add(frame.f_lineno)
        return self.trace
    def call(self,fn,*args,**kwargs):
        previous=sys.gettrace()
        sys.settrace(self.trace)
        try: return fn(*args,**kwargs)
        finally: sys.settrace(previous)
    def report(self,ref):
        report={}
        for path,lines in self.lines.items():
            tree=ast.parse(Path(path).read_text(encoding='utf-8'))
            roots=[n for n in ast.walk(tree) if isinstance(n,ast.FunctionDef) and (not self.names or n.name in self.names)]
            nodes={id(n):n for root in roots for n in ast.walk(root)}.values()
            arms=[]
            call_sites=[]
            for node in nodes:
                if isinstance(node,ast.If):
                    arms.append({'kind':'body','line':node.body[0].lineno,'covered':node.body[0].lineno in lines})
                    if node.orelse: arms.append({'kind':'else','line':node.orelse[0].lineno,'covered':node.orelse[0].lineno in lines})
                if isinstance(node,ast.Call) and isinstance(node.func,ast.Attribute) and node.func.attr=='make_item':
                    call_sites.append({'line':node.lineno,'covered':node.lineno in lines})
            report[str(Path(path).relative_to(ref)).replace('\\','/')]={
                'executedLines':sorted(lines),'explicitBranchArms':arms,'makeItemSites':call_sites}
        return report


def relocate(obj, lon):
    from flatlib import const
    obj.lon = lon
    obj.sign = const.LIST_SIGNS[int((lon % 360.0)/30)%12]
    obj.signlon = lon % 30.0


def response(chart, params, encode):
    # Invalid numeric probes violate the unrelated sorting precondition of
    # getChartObj. Use its real serializer then restore these original values.
    saved=[]
    for obj in list(chart.chart.objects)+list(chart.chart.angles):
        if not isinstance(obj.lon,(int,float)):
            saved.append((obj,obj.lon))
            obj.lon=0.0
    try: value=encode(chart.to_response(params))
    finally:
        for obj,lon in saved: obj.lon=lon
    for obj,lon in saved:
        for row in value['chart']['objects']:
            if row['id']==obj.id: row['lon']=lon
    return value


def export_catalog(ref, path):
    from astrostudy.india import yoga_engine as src
    from flatlib import const
    if path.resolve().is_relative_to(ref):
        raise SystemExit('Tables must be outside reference')
    tree = ast.parse((ref/'astropy/astrostudy/india/yoga_engine.py').read_text(encoding='utf-8'))
    def literal(node):
        if isinstance(node, ast.Attribute) and isinstance(node.value, ast.Name) and node.value.id == 'const':
            return getattr(const,node.attr)
        if isinstance(node, ast.Name) and hasattr(src,node.id):
            return getattr(src,node.id)
        if isinstance(node,(ast.List,ast.Tuple,ast.Set)):
            return [literal(v) for v in node.elts]
        if isinstance(node,ast.Dict):
            return {literal(k):literal(v) for k,v in zip(node.keys,node.values)}
        return ast.literal_eval(node)
    fields = ['id','name','zhName','category','score','evidence','result','planets','houses','sources','modifiers','tags']
    catalog = {}
    for node in ast.walk(tree):
        if isinstance(node,ast.Call) and isinstance(node.func,ast.Attribute) and node.func.attr=='make_item':
            row = {}
            for field,value in zip(fields,node.args):
                try: row[field] = literal(value)
                except (ValueError,TypeError,AttributeError): pass
            catalog[str(node.lineno)] = row
    for node in ast.walk(tree):
        if isinstance(node,ast.Call) and isinstance(node.func,ast.Name) and node.func.id=='add' and node.args and isinstance(node.args[0],ast.Constant):
            key,name,zh,_,result,tags = node.args
            catalog[literal(key)] = {'id':literal(key),'name':literal(name),'zhName':literal(zh),
                'category':'Aakriti','result':literal(result),'tags':['aakriti','shape']+literal(tags),
                'sources':['BPHS','BJ'],'score':next((literal(k.value) for k in node.keywords if k.arg=='score'),46)}
    values={'provenance':'Original fixed text and static catalogs only; contains no chart answers',
            'sourceHashes':{'astropy/astrostudy/india/yoga_engine.py':source_hashes(ref)['astropy/astrostudy/india/yoga_engine.py']},
            'catalog':catalog,'mahapurusha':src.MAHAPURUSHA,'sources':src.SOURCE_REFS}
    for method in ('viparita_raja_yogas','special_association_yogas','nabhasa_yogas'):
        n=next(n for n in ast.walk(tree) if isinstance(n,ast.FunctionDef) and n.name==method)
        for assignment in ast.walk(n):
            if isinstance(assignment,ast.Assign) and isinstance(assignment.targets[0],ast.Name) and assignment.targets[0].id in ('specs','sankhya_names'):
                values[method]=literal(assignment.value)
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_text(json.dumps(values,ensure_ascii=False,indent=2)+'\n',encoding='utf-8',newline='\n')


def main():
    p=argparse.ArgumentParser()
    p.add_argument('--reference-root',type=Path,required=True)
    p.add_argument('--ephe-path',type=Path,required=True)
    p.add_argument('--output',type=Path,required=True)
    p.add_argument('--tables-output',type=Path,required=True)
    args=p.parse_args()
    ref,encode=setup(args)
    from flatlib import const
    from astrostudy.india import jyotish_engine as src
    from astrostudy.india.india_chart_kernel import IndiaChartKernel
    from astrostudy.india.varga import apply_varga_chart
    base={'date':'1987/9/4','time':'23:48:51','zone':'+05:30','lat':19.076,'lon':72.8777,
          'indiaHsys':0,'indiaAyanamsa':'lahiri','nodeType':'mean'}
    cases=[]
    coverage=SourceCoverage([ref/'astropy/astrostudy/india/yoga_engine.py'])
    def record(label,settings=None,varga=1,mutate=None):
        params=dict(base,**(settings or {}))
        display=IndiaChartKernel(params)
        d1=copy.deepcopy(display) if varga!=1 else None
        if varga!=1: apply_varga_chart(display,varga,None)
        if mutate: mutate(display)
        e=src.JyotishEngine(display,chartnum=varga,d1_perchart=d1)
        cases.append({'id':label,'params':params,'chartnum':varga,'native':mutate is None,
            'display':response(display,params,encode),
            'd1':response(d1,params,encode) if d1 else None,'expected':encode(coverage.call(e.yogas))})
    for varga in (1,2,3,7,9,10,12,24,30,60): record(f'varga-{varga}',varga=varga)
    for h in range(25): record(f'hsys-{h}',{'indiaHsys':h})
    for name,settings in [('bc',{'date':'-43/3/15'}),('julian',{'date':'1400/3/1'}),('polar',{'lat':78.2,'date':'2026/6/21'}),('zero',{'time':0,'zone':0})]: record(name,settings)
    rng=random.Random(202610115)
    def positions(values,lagna=0,house_values=None):
        def mutate(chart):
            relocate(chart.chart.get('Asc'),lagna)
            for i,(pid,lon) in enumerate(zip(src.JYOTISH_PLANETS,values)):
                o=chart.chart.get(pid)
                relocate(o,lon)
                o.house='House'+str(house_values[i] if house_values else ((int(lon%360/30)-int(lagna%360/30))%12)+1)
        return mutate
    # All geometric shape branches, Sankhya counts, modality and benefic/malefic patterns.
    shapes=[[1,7],[4,10],[1,4],[4,7],[7,10],[10,1],[1,5,9],[2,6,10],[3,7,11],[4,8,12],
            [1,4,7,10],[1,2,3,4],[4,5,6,7],[7,8,9,10],[10,11,12,1],
            [1,3,5,7,9,11],[2,4,6,8,10,12],[1],[4],[2,5,8],[3,6,9],
            [1,2,3,4,5,6,7],[4,5,6,7,8,9,10],[7,8,9,10,11,12,1],[10,11,12,1,2,3,4],
            [2,3,4,5,6,7,8],[1,3,6,8,10,12]]
    for lagna in range(12):
        for i,shape in enumerate(shapes):
            vals=[((lagna+h-1)%12)*30+7.125 for h in (shape*7)[:7]]+[90,270]
            record(f'shape-{lagna}-{i}',mutate=positions(vals,lagna*30+11.5))
        # Full 4-corner Vajra/Yava plus mundane-house vs longitude basis conflict.
        for hs in ([4,4,10,1,7,1,10],[1,4,7,4,10,10,1],[1,1,1,7,7,7,7]):
            vals=[((lagna+h-1)%12)*30+13.1 for h in hs]+[110,290]
            record(f'benefic-layout-{lagna}-{hs}',mutate=positions(vals,lagna*30+8))
    for n in range(1,8): record(f'sankhya-{n}',mutate=positions([30*(i%n)+10 for i in range(9)]))
    for i in range(280):
        vals=[rng.uniform(-720,1080) for _ in range(9)]
        record(f'random-{i}',mutate=positions(vals,rng.uniform(0,360)))
    for pid in src.JYOTISH_PLANETS+['Asc']:
        def remove(chart,pid=pid):
            chart.chart.objects.content.pop(pid,None)
            chart.chart.angles.content.pop(pid,None)
        record(f'missing-{pid}',mutate=remove)
    def remove_all(chart):
        for pid in src.JYOTISH_PLANETS: chart.chart.objects.content.pop(pid,None)
    record('missing-all-planets',mutate=remove_all)
    def remove_classical(chart):
        for pid in src.JYOTISH_PLANETS[:7]: chart.chart.objects.content.pop(pid,None)
    record('missing-classical-keep-nodes',mutate=remove_classical)
    def missing_moon_debil_mars(chart):
        chart.chart.objects.content.pop('Moon',None)
        relocate(chart.chart.get('Mars'),95.0)
    record('missing-moon-neecha-branch',mutate=missing_moon_debil_mars)
    for field,value in [('lon','bad'),('lon',None),('signlon','bad'),('sign','unknown'),('house','Housebad'),('house','House0'),('house','House99')]:
        def corrupt(chart,field=field,value=value): setattr(chart.chart.get('Mercury'),field,value)
        record(f'invalid-{field}-{value}',mutate=corrupt)
    for pid in src.JYOTISH_PLANETS[:7]:
        exalt=src.EXALTATION[pid]
        si=const.LIST_SIGNS.index(exalt[0])
        for off in (-1.000000001,-1,-.999999999,0,.999999999,1,1.000000001):
            vals=[si*30+exalt[1]+off]*9
            record(f'dignity-{pid}-{off}',mutate=positions(vals,si*30+3))
    for pid in src.JYOTISH_PLANETS[:7]:
        for scheme,sg in [('exalt',src.EXALTATION[pid][0]),('mt',src.MOOLATRIKONA[pid][0])]:
            for value in ['bad',None,True,[],{},'10']:
                def corrupt(chart,pid=pid,sg=sg,value=value):
                    _=chart.chart.get(pid)
                    _.sign=sg
                    _.signlon=value
                record(f'dignity-type-{pid}-{scheme}-{value}',mutate=corrupt)
    for house in ['House 7','House+7','House-1','House７','House7_0','House 0','House1.0',None,7]:
        def corrupt(chart,house=house): chart.chart.get('Mercury').house=house
        record(f'house-grammar-{house}',mutate=corrupt)
    for pid in ('Asc','Mercury'):
        for value in ['bad',None,True,[],{},' ３６０ ',[1]]:
            def corrupt(chart,pid=pid,value=value): chart.chart.get(pid).lon=value
            record(f'longitude-type-{pid}-{value}',mutate=corrupt)
    from astrostudy.india.yoga_engine import YogaEngine
    helper_chart=IndiaChartKernel(base)
    helper=YogaEngine(helper_chart)
    pure_cases=[{'id':'missing-dignity-helper','display':response(helper_chart,base,encode),
                 'method':'dignity','args':['unknown'],'expected':encode(coverage.call(helper.dignity,'unknown'))}]
    ids=sorted({x['id'].split('_lagna')[0].split('_moon')[0] for c in cases for x in c['expected'].get('items',[])})
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(json.dumps({'sourceHashes':source_hashes(ref),'sourceCoverage':coverage.report(ref),'pureCases':pure_cases,'observedYogaIds':ids,'cases':cases},ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8',newline='\n')
    export_catalog(ref,args.tables_output)
    print(f'Recorded {len(cases)} Yoga wrappers; {sum(c["native"] for c in cases)} actual native charts; {len(ids)} distinct ids')

if __name__=='__main__': main()
