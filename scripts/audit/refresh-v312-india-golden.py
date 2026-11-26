"""Record the actual pinned source service at the explicit native replay clock."""
import argparse
import copy
import datetime as clock
from datetime import datetime as RealDatetime, timezone
import gzip
import json
from pathlib import Path
import sys
sys.dont_write_bytecode = True

parser = argparse.ArgumentParser()
parser.add_argument('--reference-root', type=Path, required=True)
parser.add_argument('--ephe-path', type=Path, required=True)
parser.add_argument('--output', type=Path, required=True)
args = parser.parse_args()
reference = args.reference_root.resolve()
output = args.output.resolve()
assert not output.is_relative_to(reference)
sys.path[:0] = [str(reference/'flatlib-ctrad2'), str(reference/'astropy')]
import cherrypy
import swisseph
from flatlib.ephem import swe
from websrv import webindiasrv
from astrostudy.india.jyotish_engine import JyotishEngine

assert swisseph.version == '2.10.03'
swe.setPath(str(args.ephe_path.resolve()))
golden = json.loads(gzip.decompress(output.read_bytes()))
replay_iso = golden.get('replayAt', golden['generatedAt'])
replay = RealDatetime.fromisoformat(replay_iso)
# All native frozen contracts inject the fixed +08 date at midnight.
from datetime import timedelta
replay_date = (replay.astimezone(timezone.utc) + timedelta(hours=8)).date()
now = RealDatetime.combine(replay_date, RealDatetime.min.time())

class FrozenDatetime(RealDatetime):
    @classmethod
    def now(cls, tz=None):
        return now if tz is None else now.replace(tzinfo=tz)

clock.datetime = FrozenDatetime
JyotishEngine._now_local = lambda self: now
webindiasrv.enable_crossdomain = lambda: None

def direction(value, lat):
    minutes = int(abs(value)*60 + 0.5)
    return '%d%s%02d' % (minutes//60, ('s' if value<0 else 'n') if lat else ('w' if value<0 else 'e'), minutes%60)

for item in golden['cases']:
    if item['status'] != 200:
        continue
    p = item['request']['params']
    data = dict(date=p['date'], time=p['time'], zone=p['zone'], lat=direction(p['latitude'], True),
                lon=direction(p['longitude'], False), gender=p['gender']=='male', hsys=p.get('hsys',0),
                zodiacal=p.get('zodiacal',0), ad=1, **p.get('options',{}))
    cherrypy.request.json = copy.deepcopy(data)
    result = json.loads(webindiasrv.IndiaAstroSrv().chart())
    if 'err' in result:
        raise RuntimeError('%s: %s' % (item['id'], result))
    result['params'].setdefault('gpsLat', None)
    result['params'].setdefault('gpsLon', None)
    item['response']['result'] = result
    print(item['id'], 'recorded', flush=True)

golden['replayAt'] = replay_iso
golden['replayNow'] = now.isoformat()
golden['generatedAt'] = RealDatetime.now(timezone.utc).isoformat()
golden['sourceRelease'] = 'v3.12.0'
golden['sourceCommit'] = 'e31e684315804409818fcc9a89f7e7d714b03b19'
output.write_bytes(gzip.compress(json.dumps(golden, ensure_ascii=False, separators=(',',':')).encode('utf-8'), compresslevel=9, mtime=0))
print('Recorded full source service:', len(golden['cases']), 'cases at', now.isoformat())
