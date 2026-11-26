#!/usr/bin/env python3
"""Capture installed StarQue 3.13 In Mundo Porphyry and ecliptic equal tables."""
import contextlib, hashlib, io, json, os, sys
from pathlib import Path
repo=Path(__file__).resolve().parents[2]
original=Path(os.environ.get('HOROSA_ORIGINAL_ROOT',Path(os.environ.get('LOCALAPPDATA',''))/'Programs/Horosa/resources/rt/project'))
sys.path[:0]=[str(original/'astropy'),str(original/'flatlib-ctrad2'),str(original/'vendor')]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.perchart import PerChart, push_classical_request, pop_classical_request
births={
 'hangzhou':{'date':'1990/01/01','time':'02:15:00','zone':'+08:00','lat':'30n00','lon':'120e00','hsys':0},
 'sydney':{'date':'2000/02/29','time':'23:45:30','zone':'+10:00','lat':'33s52','lon':'151e12','hsys':0},
 'sidereal':{'date':'1990/03/15','time':'12:30:00','zone':'+08:00','lat':'39n54','lon':'116e28','hsys':1,'zodiacal':1,'siderealAyanamsa':'fagan_bradley'},
 'future':{'date':'2024/05/17','time':'11:30:00','zone':'+10:00','lat':'33s52','lon':'151e12','hsys':0},
 'bce':{'date':'-44/03/15','time':'12:00:00','zone':'+00:00','lat':'40n00','lon':'10w00','hsys':0},
 'seconds':{'date':'1990/01/01','time':'02:15:00','zone':'+08:00','lat':'30n00:30','lon':'120e00:30','hsys':0},
}
base={'pdProjection':'ptolemy','pdFramework':'aspect','pdtype':1,'pdYears':50,'pdTimeKey':'Ptolemy','pdDirect':1,'pdConverse':1}
variants=[
 ('default-hangzhou','hangzhou',{}),('default-sydney','sydney',{}),('sidereal','sidereal',{}),('future','future',{}),('bce','bce',{}),('seconds','seconds',{}),
 ('conjunction','hangzhou',{'pdaspects':[0]}),('direct','hangzhou',{'pdDirect':1,'pdConverse':0,'pdaspects':[0,90]}),
 ('converse','sydney',{'pdDirect':0,'pdConverse':1,'pdaspects':[0,90]}),('right','hangzhou',{'pdAspectSide':1,'pdaspects':[0,90,180]}),
 ('left','sydney',{'pdAspectSide':2,'pdaspects':[0,90,180]}),('neo','hangzhou',{'pdTradConverse':0,'pdaspects':[0,90]}),
 ('classic','sydney',{'pdGeometry':'classic','pdaspects':[0,90],'pdAntiscia':1}),('ignore-prom','hangzhou',{'pdIgnorePromLat':1,'pdaspects':[0,90]}),
 ('ignore-sig','sydney',{'pdIgnoreSigLat':1,'pdaspects':[0,90]}),('true-parallax','hangzhou',{'pdTruePosition':1,'pdLunarParallax':1,'pdaspects':[0,90]}),
 ('extra-cusps','hangzhou',{'pdYears':20,'pdaspects':[0],'pdSignificators':['Desc','IC','Spirit','Cusps'],'pdPromissorTypes':['cusps']}),
 ('mirrors-terms','hangzhou',{'pdYears':20,'pdaspects':[0],'pdAntiscia':1,'pdTerms':1}),
 ('parallel','hangzhou',{'pdYears':12,'pdaspects':[0],'pdParallel':1}),
 ('parallel-classic','sydney',{'pdYears':12,'pdaspects':[0],'pdParallel':1,'pdGeometry':'classic'}),
 ('rapt','hangzhou',{'pdYears':12,'pdaspects':[0],'pdRaptParallel':1}),
 ('parallels-options','sydney',{'pdYears':12,'pdaspects':[0],'pdParallel':1,'pdRaptParallel':1,'pdTruePosition':1,'pdLunarParallax':1,'pdIgnoreSigLat':1}),
 ('stars','hangzhou',{'pdYears':12,'pdaspects':[0,90],'pdSignificators':['Stars'],'pdPromissorTypes':['stars']}),
 ('lots','hangzhou',{'pdYears':12,'pdaspects':[0],'pdSignificators':['Lots','Syzygy'],'pdPromissorTypes':['lots']}),
 ('neo-solar-key','hangzhou',{'pdTradConverse':0,'pdTimeKey':'TrueSolarArc','pdSolarArcRegressive':1,'pdaspects':[0,90]}),
 ('neo-direct','hangzhou',{'pdTradConverse':0,'pdDirect':1,'pdConverse':0,'pdaspects':[0,90]}),
 ('neo-converse','sydney',{'pdTradConverse':0,'pdDirect':0,'pdConverse':1,'pdaspects':[0,90]}),
 ('neo-parallels','hangzhou',{'pdTradConverse':0,'pdYears':12,'pdaspects':[0],'pdParallel':1,'pdRaptParallel':1}),
 ('neo-long','hangzhou',{'pdTradConverse':0,'pdYears':390,'pdaspects':[0],'pdTimeKey':'TrueSolarArc','pdSolarArcRegressive':1}),
 ('core-method','hangzhou',{'pdMethod':'core_alchabitius','pdaspects':[0,90]}),
 ('no-conjunction-mirrors','hangzhou',{'pdYears':20,'pdaspects':[90],'pdAntiscia':1,'pdParallel':1}),
]
sky_names={'default-hangzhou','true-parallax','extra-cusps','stars','lots','seconds','no-conjunction-mirrors','neo','neo-parallels'}
cases=[]
for frame in ('porphyry','equal'):
 for name,birth,options in variants:
  params={**births[birth],**base,'pdMethod':('equal_ecliptic' if frame=='equal' else frame),'pdFrame':frame,**options}
  with contextlib.redirect_stdout(io.StringIO()):
   token=push_classical_request(params)
   try:
    predict=PerChart(dict(params)).getPredict();rows=predict.getPrimaryDirection()
    if name in sky_names:
     sky=predict.getPrimaryDirection3D()
     assert [[r['arc'],r['prom'],r['sig'],r['cat'],r['date']] for r in sky['rows']]==rows
   finally:pop_classical_request(token)
  case={'name':frame+'-'+name,'params':params,'rows':rows}
  if name in sky_names:case.update(points=sky['points'],circles=sky['circles'])
  cases.append(case);print(case['name'],len(rows),flush=True)
sources=('perpredict.py','pd_mundane.py','pd_classic.py','pd_semiarc_pole.py','pd_engine.py')
out={'source':'installed StarQue 3.13 PerPredict In Mundo Porphyry and ecliptic equal',
     'sourceSha256':{s:hashlib.sha256((original/'astropy/astrostudy'/s).read_bytes()).hexdigest() for s in sources},'cases':cases}
path=repo/'rust/horosa-western/test-data/primary-mundane-ecliptic-v313.json'
path.write_bytes((json.dumps(out,ensure_ascii=False,separators=(',',':'))+'\n').encode('utf8'))
print('Wrote',len(cases),'cases to',path)
