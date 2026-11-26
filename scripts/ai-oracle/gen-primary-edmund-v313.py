#!/usr/bin/env python3
"""Capture independent installed 3.13 Edmund Jones primary directions."""
import contextlib, hashlib, io, json, os, sys
from pathlib import Path

repo=Path(__file__).resolve().parents[2]
original=Path(os.environ.get('HOROSA_ORIGINAL_ROOT',Path(os.environ['LOCALAPPDATA'])/'Programs/Horosa/resources/rt/project'))
sys.path[:0]=[str(original/'astropy'),str(original/'flatlib-ctrad2'),str(original/'vendor')]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.perchart import PerChart,push_classical_request,pop_classical_request

base={'date':'1990/01/01','time':'02:15:00','zone':'+08:00','lat':'30n00','lon':'120e00','hsys':0,
      'pdMethod':'in_zodiaco_abs','pdProjection':'in_zodiaco_abs','pdFrame':'alcabitius',
      'pdFramework':'aspect','pdtype':0,'pdYears':50,'pdTimeKey':'Ptolemy',
      'pdDirect':1,'pdConverse':1,'pdTradConverse':1}
cases=[('default',{}),('neo',{'pdTradConverse':0}),('direct',{'pdConverse':0}),
       ('converse',{'pdDirect':0}),('neither',{'pdDirect':0,'pdConverse':0}),
       ('right',{'pdAspectSide':1}),('left',{'pdAspectSide':2}),
       ('classic',{'pdGeometry':'classic'}),('classic-left',{'pdGeometry':'classic','pdAspectSide':2}),
       ('only-conjunction',{'pdaspects':[0]}),('no-conjunction',{'pdaspects':[60,90,120,180]}),
       ('extensions',{'pdAntiscia':1,'pdTerms':1,'pdParallel':1,'pdSignificators':['Desc','IC','Spirit','Cusps'],'pdPromissorTypes':['cusps']}),
       ('stars-lots',{'pdSignificators':['Stars','Lots','Syzygy'],'pdPromissorTypes':['stars','lots']}),
       ('stars-left',{'pdPromissorTypes':['stars'],'pdAspectSide':2}),
       ('point-options',{'pdTruePosition':1,'pdLunarParallax':1,'pdIgnoreSigLat':1,'pdIgnorePromLat':1}),
       ('ignore-sig',{'pdIgnoreSigLat':1}),('ignore-prom',{'pdIgnorePromLat':1}),
       ('lunar-parallax',{'pdLunarParallax':1}),('true-position',{'pdTruePosition':1}),
       ('classic-left-options',{'pdGeometry':'classic','pdAspectSide':2,'pdIgnoreSigLat':1,'pdLunarParallax':1,'pdTruePosition':1}),
       ('long',{'pdYears':240,'pdaspects':[0,90]}),
       ('sydney',{'date':'2000/02/29','time':'23:45:30','zone':'+10:00','lat':'33s52','lon':'151e12','southchart':1}),
       ('sidereal',{'zodiacal':1,'siderealAyanamsa':'fagan_bradley'}),
       ('future',{'date':'2024/05/17','time':'11:30:00'}),
       ('bce',{'date':'-44/03/15','time':'12:00:00','zone':'+00:00','lat':'40n00','lon':'10w00','pdTimeKey':'Naibod'}),
       ('solar',{'pdTimeKey':'TrueSolarArc','pdSolarArcRegressive':1}),
       ('matrix-only-conjunction',{'pdaspects':[0]}),('matrix-nonconjunction',{'pdaspects':[0,60,90]}),
       ('prior-southern-future',{})]
out=[]
for name,options in cases:
    params={**base,**options}
    if name.startswith('matrix-'):
        params={'date':'1990/03/15','time':'12:30:00','zone':'+08:00','lat':'39N54','lon':'116E28',
                'hsys':1,'pdtype':0,'pdProjection':'in_zodiaco_abs','pdYears':30,
                'pdDirect':True,'pdConverse':True,**options}
    elif name=='prior-southern-future':
        params={'date':'2024/04/05','time':'05:06:00','zone':'-08:00',
                'lat':'57S52','lon':'124W46','pdProjection':'in_zodiaco_abs','pdYears':100}
    with contextlib.redirect_stdout(io.StringIO()):
        token=push_classical_request(params)
        try:
            predict=PerChart(dict(params)).getPredict()
            rows=predict.getPrimaryDirection()
            sky=predict.getPrimaryDirection3D() if name in ('default','classic','left','extensions','point-options','sydney','stars-lots') else None
        finally:pop_classical_request(token)
    item={'name':name,'params':params,'rows':rows}
    if sky is not None:item.update({k:sky[k] for k in ('points','circles','frame')})
    out.append(item);print(name,len(rows),flush=True)
source=original/'astropy/astrostudy/perpredict.py'
(repo/'rust/horosa-western/test-data/primary-edmund-v313.json').write_text(
    json.dumps({'source':'installed StarQue 3.13 PerPredict','sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'cases':out},ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
