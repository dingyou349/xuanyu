"""Synthetic 3.13.2 directed wheel positions, collected from installed source."""
import json
from pathlib import Path
from astrostudy import directed_figures as reference
BASE={'date':'1990/01/01','time':'02:11:00','zone':'-05:00','lat':'40n43','lon':'73w45','hsys':1,'targetDate':'2010/06/01','targetTime':'12:00:00'}
OTHER={'date':'2000/01/01','time':'12:00:00','zone':'+00:00','lat':'33s52','lon':'151e12','hsys':3,'targetDate':'2036/05/18','targetTime':'08:45:00'}
cases=[]
for name,method,fn,params in [('neroman','neroman',reference.build_neroman,BASE),('neroman_dec','neroman',reference.build_neroman,{**OTHER,'nerKeepDec':1}),('bezza','bezzafigure',reference.build_bezza,BASE),('jay','jayprofection',reference.build_jay,OTHER)]:
 chart=fn(params)['chart']
 def rows(items): return [{'id':o.id,'lon':o.lon,'lat':o.lat} for o in items]
 cases.append({'name':name,'method':method,'params':params,'objects':rows(chart['chart']['objects']),'houses':rows(chart['chart']['houses']),'lots':rows(chart['lots'])})
target=Path(__file__).resolve().parents[2]/'rust/horosa-western/test-data/directed-figures-chart-v3132.json'
target.write_text(json.dumps({'source':'StarQue v3.13.2 af88b0de','cases':cases},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(target)
