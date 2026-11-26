#!/usr/bin/env python
# -*- coding: utf-8 -*-
# task-91 真值包脚本 1/3：参考侧 /predict/givenyear（= method=transits 的真实承载）
# 复跑：workdir=<快照根> && PYTHONDONTWRITEBYTECODE=1 ./python/python.exe <本文件>
# 只读：不写参考工程与快照；输出确定性（无时间戳、无随机、键排序）。
import io, json, os, sys, contextlib

SNAP = os.environ.get('HOROSA_SNAP') or os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '.runtime', 'core', '90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30'))
sys.path[:0] = [os.path.join(SNAP, 'project'), os.path.join(SNAP, 'project', 'flatlib-ctrad2'), os.path.join(SNAP, 'project', 'astropy')]
with contextlib.redirect_stdout(io.StringIO()):   # flatlib 导入期会打印星历路径，抑制掉保输出确定性
    import jsonpickle
    from astrostudy.perchart import PerChart
    from astrostudy.helper import getChartObj
    from flatlib.geopos import GeoPos

# 本命 = 金标 predict-native b01（decimal 39.9/116.4 经 BFF 转成 flatlib 方向串 39n54/116e24）
NATAL = {'date': '1990/01/01', 'time': '12:00:00', 'zone': '+08:00',
         'lat': '39n54', 'lon': '116e24', 'hsys': 0, 'zodiacal': 'Tropical',
         'tradition': False, 'ad': 1}
SAMPLES = [
    ('b01',          '2026-10-02 12:00:00'),
    ('lichun-before','2026-02-04 03:00:00'),
    ('lichun-after', '2026-02-04 05:00:00'),
    ('leap-month',   '2023-03-22 12:00:00'),
]

def encode(obj):
    return json.loads(jsonpickle.encode(obj, unpicklable=False))

def run(dt):
    perchart = PerChart(dict(NATAL))
    predict = perchart.getPredict()
    params = {'date': NATAL['date'], 'time': NATAL['time'], 'zone': NATAL['zone'],
              'lat': NATAL['lat'], 'lon': NATAL['lon'], 'hsys': 0, 'zodiacal': 'Tropical'}
    res = encode(predict.getGivenYear(params, dt, GeoPos(NATAL['lat'], NATAL['lon']), -1))
    # 端点收尾（webpredictsrv.py:186-188）：dirChart = 用 dirParams 二次建盘
    res['dirChart'] = encode(getChartObj(res['dirParams'], PerChart(res['dirParams'])))
    return res

rows = []
for tag, dt in SAMPLES:
    res = run(dt)
    objs = res['chart']['objects']
    sun = next(o for o in objs if o['id'] == 'Sun')
    nl = (res['dirChart']['chart'].get('nongli') or {})
    rows.append({
        'tag': tag,
        'req_datetime': dt,
        'resp_date_echo': res['date'],
        'pos': res['pos'],
        'chart_objects': len(objs),
        'chart_aspects': len(res['chart']['aspects']),
        'sun': {'lon': sun['lon'], 'lat': sun['lat'], 'sign': sun['sign'], 'signlon': sun['signlon']},
        'aspect0_directId': res['chart']['aspects'][0]['directId'],
        'aspect0_first': res['chart']['aspects'][0]['objects'][0],
        'dirParams': {k: res['dirParams'].get(k) for k in ('date','time','zone','lat','lon','hsys','zodiacal','siderealAyanamsa')},
        'lots': len(res['lots']),
        'lot0': {k: res['lots'][0].get(k) for k in ('id','type','lon','sign','house')},
        'dirChart_top_keys': sorted(res['dirChart'].keys()),
        'dirChart_params': {k: res['dirChart']['params'].get(k) for k in ('birth','date','time','zone','lat','lon','hsys','tradition')},
        'dirChart_chart_keys': len(res['dirChart']['chart']),
        'dirChart_objects': len(res['dirChart']['chart']['objects']),
        'dirChart_nongli': {k: nl.get(k) for k in ('year','month','day','leap','jieqi','term') if k in nl},
        'dirChart_nongli_keys': sorted(nl.keys()),
    })
print(json.dumps({'script': 'transits-givenyear', 'samples': rows}, ensure_ascii=False, indent=1, sort_keys=True))