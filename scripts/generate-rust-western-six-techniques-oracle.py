#!/usr/bin/env python3
"""Run six original Windows StarQue astrostudy techniques, unmodified.

Simple mutable chart adapters supply actual input geometry; never emulate the
target algorithms. Swiss/Koch is executed inside the original agepoint.compute.
"""
import copy,hashlib,json,sys,tempfile
from pathlib import Path
ROOT=Path(r'C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c')
sys.path[:0]=[str(Path(tempfile.gettempdir())/'horosa_rectification_oracle_deps'),str(ROOT/'flatlib-ctrad2'),str(ROOT/'astropy')]
from astrostudy import thirteenthchart,symbolicdir,agepoint
from flatlib.ephem import swe as fswe
fswe.setPath(str((Path(__file__).resolve().parents[1]/'web/src-tauri/resources/ephe').resolve()))
class Point:
    def __init__(self,p):
        self.id=p['id'];self.lon=p['lon'];self.house=p.get('house','House1')
        self.relocate(self.lon)
    def relocate(self,lon):
        self.lon=lon%360
        signs=['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces']
        self.sign=signs[int(self.lon//30)%12];self.signlon=self.lon%30
    def data(self):return {'id':self.id,'lon':self.lon,'house':self.house}
class House(Point):
    def __init__(self,i,lon):
        super().__init__({'id':f'House{i}', 'lon':lon})
        self.size=30
    def data(self):return {'id':self.id,'lon':self.lon,'size':self.size,'hsysDerived':getattr(self,'hsysDerived',None)}
class Houses(list):
    def getHouseByLon(self,lon):
        lon=lon%360
        for i,a in enumerate(self):
            b=self[(i+1)%len(self)]
            if (lon-a.lon)%360 < (b.lon-a.lon)%360:
                return a
        return self[0]
class Chart:
    def __init__(self,q):
        self.objects=[Point(x) for x in q['objects']]
        self.pars=[Point(x) for x in q['pars']]
        self.angles=[Point(x) for x in q['angles']]
        self.houses=Houses([House(i+1,h) for i,h in enumerate(q['houses'])])
    def copy(self):return copy.deepcopy(self)
    def getAngle(self,id):return next(x for x in self.angles if x.id==id)
    def getObject(self,id):return next((x for x in self.objects if x.id==id),None)
class Per:
    def __init__(self,q):self.chart=Chart(q)
    def reinit(self):pass
    def getChart(self):return self.chart
class Pos:
    def __init__(self,lat,lon):self.lat=lat;self.lon=lon
def derived(name,q):
    per=Per(q)
    if name=='thirteenth':
        # Original reads Sun/Moon longitude speeds from objects at construction.
        per.chart.getObject('Sun').lonspeed=q['sunSpeed']
        per.chart.getObject('Moon').lonspeed=q['moonSpeed']
        obj=thirteenthchart.ThirteenthChart(per);obj.fractal()
    elif name=='dodecatemoria':thirteenthchart.DodecatemoriaChart(per).apply()
    elif name=='harmonic':thirteenthchart.HarmonicChart(per,q['harmonic']).apply()
    elif name=='draconic':thirteenthchart.DraconicChart(per).apply()
    return {'objects':[x.data() for x in per.chart.objects],
            'pars':[x.data() for x in per.chart.pars],
            'angles':[x.data() for x in per.chart.angles],
            'houses':[x.data() for x in per.chart.houses]}
def symbolic(q):
    c=Chart(q)
    out=symbolicdir.compute(c,q['ageYears'],q['rateKey'],q['asporb'],q['nodeRetrograde'],q['direction'])
    return {'objects':[x.data() for x in out['objects']],
            'pars':[x.data() for x in out['chart'].pars],
            'angles':[x.data() for x in out['chart'].angles],
            'houses':[x.data() for x in out['chart'].houses],
            'aspects':out['aspects']}
def huber(q):
    asc,kc=agepoint._koch_cusps(q['jd'],q['lat'],q['geoLon'])
    base=dict(q)
    base['angles']=[{'id':'Asc','lon':(asc-q['offset'])%360}]
    per=Per(base)
    per.pos=Pos(q['lat'],q['geoLon'])
    per.chart.date=type('Date',(),{'jd':q['jd']})()
    return agepoint.compute(per,q['maxAge'])
def frame(seed):
    lons=[('Sun',119.999),('Moon',359.997),('Mercury',242.25),('Venus',0.2),
        ('Mars',298.8),('Jupiter',75.5),('Saturn',190.3),('North Node',344.25),('South Node',164.25)]
    shift=seed*17.11
    return {'objects':[{'id':id,'lon':(v+shift)%360,'house':f'House{(i%12)+1}'} for i,(id,v) in enumerate(lons)],
        'pars':[{'id':'Fortune','lon':(357.3+shift)%360}],
        'angles':[{'id':id,'lon':(v+shift)%360} for id,v in [('Asc',6.25),('MC',290.1),('Desc',186.25),('IC',110.1)]],
        'houses':[(6.25+shift+i*30)%360 for i in range(12)],
        'sunSpeed':0.986,'moonSpeed':13.04,'harmonic':12}
cases=[]
for k in range(8):
    base=frame(k)
    if k==2:base['harmonic']=1
    elif k==3:base['harmonic']=360
    elif k==4:base['harmonic']=7
    elif k==5:base['harmonic']=400 # original clamp to 360
    elif k==6:base['sunSpeed']=0.99;base['moonSpeed']=11.4
    elif k==7:base['sunSpeed']=0.94;base['moonSpeed']=14.5
    for method in ('thirteenth','dodecatemoria','harmonic','draconic'):
        cases.append({'id':f'{method}-{k}','method':method,'params':base,
            'expected':derived(method,base)})
    for variant in range(3):
        p=dict(base,ageYears=(k+1)*variant*2.5,rateKey=('persian','prophected','naibod')[variant],
            asporb=(0.7,1.5,2.25)[variant],nodeRetrograde=bool(k%2),
            direction=('direct','converse','direct')[variant])
        cases.append({'id':f'symbolic-{k}-{variant}','method':'symbolic','params':p,
            'expected':symbolic(p)})
edge=dict(frame(3),ageYears=11.5,rateKey='unknown',asporb=-1.0,
          nodeRetrograde=True,direction='converse')
cases.append({'id':'symbolic-negative-orb-source','method':'symbolic',
              'params':edge,'expected':symbolic(edge)})
for i,(jd,lat,lon,offset,age) in enumerate([
    (2447043.26309,19.076,72.8777,0.,72),
    (2451545.0,40.71,-74.01,0.,18),
    (2460000.5,-33.86,151.2,18.,90),
    (2458849.5,52.52,13.405,23.56,84),
]):
    base=frame(i)
    base.update(jd=jd,lat=lat,geoLon=lon,offset=offset,maxAge=age)
    cases.append({'id':f'agepoint-{i}','method':'agepoint','params':base,
        'expected':huber(base)})
source_files=['thirteenthchart.py','symbolicdir.py','agepoint.py']
oracle={'source':'Actual Windows StarQue astrostudy original six techniques; chart adapters supply only inputs',
  'sourceSha256':{f:hashlib.sha256((ROOT/'astropy/astrostudy'/f).read_bytes()).hexdigest() for f in source_files},
  'cases':cases}
dest=Path(__file__).resolve().parents[1]/'web/src-tauri/test-data/western-six-techniques-source-oracle.json'
dest.write_text(json.dumps(oracle,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
print('Original StarQue source executed',len(cases),'samples:',{m:sum(c['method']==m for c in cases) for m in ['thirteenth','dodecatemoria','harmonic','draconic','symbolic','agepoint']})
