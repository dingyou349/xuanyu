#!/usr/bin/env python
# -*- coding: utf-8 -*-
# task-91 真值包脚本 3/3：returns timeline（参考侧三口径：/predict/solarreturn 年表模式、
# 单次模式、/astroextra/returns 的 count/startYear 版本）。确定性输出（无时间戳/无随机/键排序）。
# 复跑：workdir=<快照根> && PYTHONDONTWRITEBYTECODE=1 ./python/python.exe <本文件>
import io, json, os, sys, contextlib

SNAP = os.environ.get('HOROSA_SNAP') or os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '.runtime', 'core', '90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30'))
sys.path[:0] = [os.path.join(SNAP, 'project'), os.path.join(SNAP, 'project', 'flatlib-ctrad2'), os.path.join(SNAP, 'project', 'astropy')]
with contextlib.redirect_stdout(io.StringIO()):
    import jsonpickle
    from astrostudy.perchart import PerChart
    from astrostudy.helper import getChartObj
    from astrostudy import astroextra

NATAL = {'date': '1990/01/01', 'time': '12:00:00', 'zone': '+08:00',
         'lat': '39n54', 'lon': '116e24', 'hsys': 0, 'zodiacal': 'Tropical',
         'tradition': False, 'ad': 1}

def enc(o):
    return json.loads(jsonpickle.encode(o, unpicklable=False))

def item_row(it):
    ch = it.get('chart') or {}
    return {
        'date': it.get('date'),
        'keys': sorted(it.keys()),
        'chart_keys': sorted(ch.keys()),
        'chart_objects': len(ch.get('objects') or []),
        'chart_aspects': len(ch.get('aspects') or []),
        'dirParams_keys': sorted((it.get('dirParams') or {}).keys()),
        'dirParams_date': (it.get('dirParams') or {}).get('date'),
        'dirParams_time': (it.get('dirParams') or {}).get('time'),
        'lots': len(it.get('lots') or []),
    }

pc = PerChart(dict(NATAL))
pred = pc.getPredict()
params = {'date': NATAL['date'], 'time': NATAL['time'], 'zone': NATAL['zone'],
          'lat': NATAL['lat'], 'lon': NATAL['lon'], 'hsys': 0, 'zodiacal': 'Tropical'}

# A) 年表模式：webpredictsrv.py:75-77（datetime 为空/缺）→ perpredict.py:2011-2036
timeline = enc(pred.getSolarReturn(dict(params)))
dates = [it['date'] for it in timeline]
A = {
    'mode': 'predict.getSolarReturn(params)  # webpredictsrv.py:77 / perpredict.py:2011',
    'count': len(timeline),
    'year_span': [dates[0][:4], dates[-1][:4]],
    'first_dates': dates[:3],
    'last_dates': dates[-5:],
    'monotonic': all(dates[i] < dates[i + 1] for i in range(len(dates) - 1)),
    'decreasing_steps': [{'at': i, 'prev': dates[i], 'cur': dates[i + 1]} for i in range(len(dates) - 1) if dates[i] >= dates[i + 1]],
    'item_keys': sorted(timeline[0].keys()),
    'item0': item_row(timeline[0]),
    'item_last': item_row(timeline[-1]),
    'has_dirChart': any('dirChart' in it for it in timeline),
}

# B) 单次模式：webpredictsrv.py:79-93（datetime 非空）→ getSolarReturnByDate + 端点补 dirChart
from flatlib.geopos import GeoPos
one = enc(pred.getSolarReturnByDatePos(dict(params), '2026-10-02 12:00:00', GeoPos(NATAL['lat'], NATAL['lon'])))
one['dirChart'] = enc(getChartObj(one['dirParams'], PerChart(one['dirParams'])))
B = {
    'mode': "predict.getSolarReturnByDatePos(params, '2026-10-02 12:00:00', GeoPos)  # webpredictsrv.py:79-83",
    'top_keys': sorted(one.keys()),
    'date': one['date'],
    'pos': one.get('pos'),
    'chart_objects': len(one['chart']['objects']),
    'chart_aspects': len(one['chart']['aspects']),
    'lots': len(one['lots']),
    'dirParams': {k: one['dirParams'].get(k) for k in ('date', 'time', 'zone', 'lat', 'lon', 'hsys', 'zodiacal', 'siderealAyanamsa')},
    'dirParams_keys': sorted(one['dirParams'].keys()),
    'dirChart_keys': sorted(one['dirChart'].keys()),
    'dirChart_objects': len(one['dirChart']['chart']['objects']),
}

# C) 另一口径：/astroextra/returns → astroextra.build_return_timeline（count 缺省 10、clamp 1..40、startYear 缺省取 date 年）
def extra(count=None, start=None):
    data = {'date': '1990/01/01', 'time': '12:00:00', 'zone': '+08:00', 'lat': '39n54', 'lon': '116e24', 'hsys': 0}
    if count is not None: data['count'] = count
    if start is not None: data['startYear'] = start
    rows = enc(astroextra.build_return_timeline(data))['rows']
    return {'count': len(rows), 'first': rows[0], 'last': rows[-1], 'row_keys': sorted(rows[0].keys())}

C = {
    'mode': 'astroextra.build_return_timeline  # webastroextrasrv.py:85 / astroextra.py:1898',
    'default': extra(),
    'count_5': extra(count=5),
    'startYear_2030_count_5': extra(count=5, start=2030),
    'count_99_clamped': extra(count=99)['count'],
}

print(json.dumps({'script': 'returns-timeline', 'A_timeline_89': A, 'B_single_return': B, 'C_astroextra_returns': C}, ensure_ascii=False, indent=1, sort_keys=True))