#!/usr/bin/env python3
"""Capture 3.13 Along Ecliptic traditional/nontraditional event tables."""
import contextlib
import hashlib
import io
import json
import os
import sys
from pathlib import Path

repo=Path(__file__).resolve().parents[2]
original=Path(os.environ.get('HOROSA_ORIGINAL_ROOT',Path(os.environ['LOCALAPPDATA'])/'Programs/Horosa/resources/rt/project'))
sys.path[:0]=[str(original/'astropy'),str(original/'flatlib-ctrad2'),str(original/'vendor')]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.perchart import PerChart,push_classical_request,pop_classical_request

base={'date':'1990/01/01','time':'02:15:00','zone':'+08:00','lat':'30n00','lon':'120e00','hsys':0,
      'pdMethod':'in_zodiaco_lon','pdProjection':'in_zodiaco_lon','pdFrame':'alcabitius',
      'pdFramework':'aspect','pdtype':0,'pdYears':50,'pdTimeKey':'Ptolemy',
      'pdDirect':1,'pdConverse':1,'pdTradConverse':0}
cases=[('neo',{}),('traditional',{'pdTradConverse':1}),('direct',{'pdConverse':0}),
       ('converse',{'pdDirect':0}),('neither',{'pdDirect':0,'pdConverse':0}),
       ('side-right',{'pdAspectSide':1}),('side-left',{'pdAspectSide':2}),
       ('extensions',{'pdAntiscia':1,'pdTerms':1,'pdParallel':1,'pdSignificators':['Desc','IC','Spirit','Cusps'],'pdPromissorTypes':['cusps']}),
       ('long',{'pdYears':240,'pdaspects':[0,90]}),
       ('sydney',{'date':'2000/02/29','time':'23:45:30','zone':'+10:00','lat':'33s52','lon':'151e12','southchart':1}),
       ('sidereal',{'zodiacal':1,'siderealAyanamsa':'fagan_bradley'}),
       ('future',{'date':'2024/05/17','time':'11:30:00'}),
       ('bce',{'date':'-44/03/15','time':'12:00:00','zone':'+00:00','lat':'40n00','lon':'10w00','pdTimeKey':'Naibod'}),
       ('solar',{'pdTimeKey':'TrueSolarArc','pdSolarArcRegressive':1}),
       ('only-conjunction',{'pdaspects':[0]}),
       ('without-conjunction',{'pdaspects':[60,90,120,180],'pdAntiscia':1,'pdParallel':1,'pdTerms':1}),
       ('ignored-significator-latitude',{'pdIgnoreSigLat':1}),
       ('ignored-promissor-latitude',{'pdIgnorePromLat':1}),
       ('true-position',{'pdTruePosition':1}),
       ('lunar-parallax',{'pdLunarParallax':1}),
       ('position-combined',{'pdTruePosition':1,'pdLunarParallax':1,'pdIgnoreSigLat':1,'pdIgnorePromLat':1}),
       ('stars-lots',{'pdSignificators':['Stars','Lots','Syzygy'],'pdPromissorTypes':['stars','lots']}),
       ('stars-no-conjunction',{'pdaspects':[60,90,180],'pdPromissorTypes':['stars'],'pdAspectSide':1}),
       ('south-extra-position',{'date':'2000/02/29','time':'23:45:30','zone':'+10:00','lat':'33s52','lon':'151e12','southchart':1,
                               'pdTruePosition':1,'pdLunarParallax':1,'pdSignificators':['Desc','IC','Spirit'],'pdAntiscia':1}),
       ('matrix-only-conjunction',{'pdaspects':[0]}),
       ('matrix-nonconjunction',{'pdaspects':[0,60,90]})]
out=[]
for name,options in cases:
    params={**base,**options}
    if name.startswith('matrix-'):
        params={'date':'1990/03/15','time':'12:30:00','zone':'+08:00','lat':'39N54','lon':'116E28',
                'hsys':1,'pdtype':0,'pdProjection':'in_zodiaco_lon','pdYears':30,
                'pdDirect':True,'pdConverse':True,**options}
    with contextlib.redirect_stdout(io.StringIO()):
        token=push_classical_request(params)
        try:
            predict=PerChart(dict(params)).getPredict()
            rows=predict.getPrimaryDirection()
            sky=predict.getPrimaryDirection3D() if name in ('neo','sydney','extensions','position-combined','stars-lots','stars-no-conjunction','south-extra-position') else None
        finally:
            pop_classical_request(token)
    item={'name':name,'params':params,'rows':rows}
    if sky is not None:
        item['points']=sky['points'];item['circles']=sky['circles'];item['frame']=sky['frame']
    out.append(item)
    print(name,len(rows),flush=True)
source=original/'astropy/astrostudy/perpredict.py'
path=repo/'rust/horosa-western/test-data/primary-along-neo-v313.json'
path.write_text(json.dumps({'source':'installed StarQue 3.13 PerPredict','sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'cases':out},ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
