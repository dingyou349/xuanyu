"""Record BFF contract goldens from the legacy Spring BFF + pinned core (offline, one-shot).

User decision 2026-10-19: the legacy stack may be run OFFLINE to record goldens that are
committed to the repository; the Rust runtime never calls Java/Python. The acceptance target
for `/api/v1/charts/calculate` is exactly what the legacy BFF returned to the frontend.

Output: rust/server-rs/tests/goldens/<kind>.json.gz (deterministic gzip), each
  {"kind", "coreFingerprint", "generatedAt", "deterministic", "cases":[
     {"id", "request":{kind,name,params}, "status", "response"}]}
`response` is the full API body minus the volatile `calculatedAt` / `coreVersion`.

Usage (legacy stack running via ./scripts/start-local.ps1):
  python scripts/generate-bff-goldens.py [--api http://127.0.0.1:8088] [--kinds bazi,qimen]
"""
import argparse
import copy
import gzip
import hashlib
import io
import ipaddress
import json
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'rust/server-rs/tests/goldens'

# id, date, time, zone, latitude, longitude, gender
BIRTHS = [
    ('b01', '1990-01-01', '12:00:00', '+08:00', 39.9, 116.4, 'male'),       # legacy fixed sample
    ('b02', '1990-05-18', '16:30:25', '+08:00', 39.9, 116.4, 'female'),     # qimen 癸未 day
    ('b03', '1984-02-04', '23:30:00', '+08:00', 31.2, 121.5, 'male'),       # 立春 day, late 子
    ('b04', '1949-10-01', '15:00:00', '+08:00', 39.9, 116.4, 'female'),
    ('b05', '2000-02-29', '00:15:00', '+08:00', 22.3, 114.2, 'male'),       # leap day, early 子
    ('b06', '1976-07-28', '03:42:00', '+08:00', 39.6, 118.2, 'female'),
    ('b07', '2008-08-08', '20:08:00', '+08:00', 39.9, 116.4, 'male'),
    ('b08', '2024-06-21', '05:51:00', '+10:00', -33.87, 151.21, 'female'),  # southern hemisphere
    ('b09', '1969-07-20', '20:17:00', '-05:00', 40.71, -74.0, 'male'),      # western longitude
    ('b10', '1912-02-12', '11:00:00', '+00:00', 51.5, -0.13, 'female'),     # early year, UTC
    ('b11', '2026-10-19', '09:45:30', '+08:00', 30.6, 104.1, 'male'),
    ('b12', '1955-12-22', '23:59:59', '+08:00', 45.8, 126.6, 'female'),     # 冬至 eve, day end
]
B = {b[0]: b for b in BIRTHS}
ALL = [b[0] for b in BIRTHS]
HEAVY = ALL[:8]  # multi-MB responses: bazi / india
BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥']
SIGNS = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio',
         'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces']
TARGETS = [('2026-10-02', '12:00:00'), ('2000-01-01', '00:00:00'), ('2050-06-15', '18:30:00')]
SEEDS = [0, 1, 19900101, 123456789, 2147483647]


def base(bid, hsys=0, zodiacal=0):
    _, date, tm, zone, lat, lon, gender = B[bid]
    return {'date': date, 'time': tm, 'zone': zone, 'latitude': lat, 'longitude': lon,
            'gender': gender, 'hsys': hsys, 'zodiacal': zodiacal}


def case(cid, bid, options=None, hsys=0, zodiacal=0):
    params = base(bid, hsys, zodiacal)
    if options is not None:
        params['options'] = options
    return cid, params


def defaults(births=ALL):
    return [case(b, b) for b in births]


def target_cases(extra=None):
    out = []
    for b in ALL:
        d, t = TARGETS[ALL.index(b) % len(TARGETS)]
        out.append(case(b, b, {'targetDate': d, 'targetTime': t, **(extra or {})}))
    for i, (d, t) in enumerate(TARGETS):
        out.append(case(f'b01-t{i}', 'b01', {'targetDate': d, 'targetTime': t, **(extra or {})}))
    out.append(case('b01-tloc', 'b01', {'targetDate': '2026-10-02', 'targetTime': '12:00:00',
        'targetZone': '-05:00', 'targetLatitude': 40.71, 'targetLongitude': -74.0, **(extra or {})}))
    return out


def astro_variants(births=ALL):
    out = defaults(births)
    for h in (1, 2, 5, 8, 12):
        out.append(case(f'b01-h{h}', 'b01', hsys=h))
    out.append(case('b01-sid', 'b01', zodiacal=1))
    out.append(case('b08-h2-sid', 'b08', hsys=2, zodiacal=1))
    return out


def second(bid):
    _, date, tm, zone, lat, lon, gender = B[bid]
    return {'secondDate': date, 'secondTime': tm, 'secondZone': zone,
            'secondLatitude': lat, 'secondLongitude': lon, 'secondGender': gender}


# --- D4b 扩展样本（2026-10-23 扩录，779 → 1,168 例）-----------------------------------------
# 目标：补「结构之外」的边界与拒绝面。b13–b24 只服务 boundary 簇，不进 B/ALL/BIRTHS，
# 否则 defaults()/target_cases() 等既有分支的例数会跟着变，等于悄悄改历史金标。
# 配额与验收见 docs/parity/2026-10-23-golden-expansion-plan.md / -execution.md。
# id, date, time, zone, latitude, longitude, gender, note
BOUNDARY = [
    ('b13', '2024-02-04', '16:26:00', '+08:00', 39.9, 116.4, 'male', '立春前 1 分钟'),
    ('b14', '2024-02-04', '16:28:00', '+08:00', 39.9, 116.4, 'male', '立春后 1 分钟'),
    ('b15', '2024-12-21', '17:19:00', '+08:00', 39.9, 116.4, 'male', '冬至前 1 分钟'),
    ('b16', '2024-12-21', '17:21:00', '+08:00', 39.9, 116.4, 'male', '冬至后 1 分钟'),
    ('b17', '2023-03-22', '12:00:00', '+08:00', 31.2, 121.5, 'female', '闰二月初一'),
    ('b18', '2020-05-23', '12:00:00', '+08:00', 22.3, 114.2, 'female', '闰四月初一'),
    ('b19', '2024-12-31', '23:59:59', '+08:00', 39.9, 116.4, 'male', '跨年前一秒'),
    ('b20', '2025-01-01', '00:00:00', '+08:00', 39.9, 116.4, 'male', '跨年后第一秒'),
    ('b21', '2024-06-21', '12:00:00', '-03:00', -54.8, -68.3, 'female', '南半球高纬'),
    ('b22', '2024-06-21', '12:00:00', '+01:00', 69.65, 25.0, 'male', '极昼'),
    ('b23', '2024-12-21', '12:00:00', '+01:00', 69.65, 25.0, 'male', '极夜'),
    ('b24', '2024-06-21', '12:00:00', '-07:00', 37.77, -122.42, 'male', '西经 + 负时区'),
]


def birth_params(entry):
    _cid, date, tm, zone, lat, lon, gender, _note = entry
    return {'date': date, 'time': tm, 'zone': zone, 'latitude': lat, 'longitude': lon,
            'gender': gender, 'hsys': 0, 'zodiacal': 0}


BOUNDARY_PARAMS = {e[0]: birth_params(e) for e in BOUNDARY}
BIDX = {e[0]: i for i, e in enumerate(BOUNDARY)}

# 单例体积分档 -> 每 kind 追加的边界例数（H+6 / M+9 / 其余 L+12）
HEAVY_BOUNDARY = {
    'astrology', 'bazi', 'chart3d', 'composite', 'draconic', 'geomancy', 'harmonic', 'india',
    'lunarreturn', 'relocation', 'solarreturn', 'synastry', 'wangji', 'wuzhao'}
MID_BOUNDARY = {'germany', 'planetaryarc', 'qizhengkin', 'solararc', 'xianqin', 'ziwei'}
BOUNDARY_QUOTA = {k: 6 for k in HEAVY_BOUNDARY}
BOUNDARY_QUOTA.update({k: 9 for k in MID_BOUNDARY})

# 每 kind 的最终例数（既有 + 新增）。录制结果与之不符时 cases_for 直接失败，防止静默改配额。
EXPECTED_CASES = {
    'analysis': 31, 'astrology': 25, 'bazi': 18, 'beiji': 24, 'calendar': 24, 'chart3d': 32,
    'chunzi': 24, 'composite': 18, 'draconic': 25, 'fendjing': 24, 'geomancy': 24, 'germany': 28,
    'harmonic': 34, 'india': 14, 'jingjue': 29, 'jinkou': 39, 'liureng-gods': 24, 'lunarreturn': 22,
    'nanji': 24, 'nongli': 24, 'planetaryarc': 31, 'profection': 28, 'qimen': 148, 'qizhengkin': 21,
    'relocation': 20, 'secondary': 29, 'shaozi': 24, 'shenyishu': 24, 'solararc': 25, 'solarreturn': 22,
    'synastry': 18, 'taixuan': 29, 'taiyi': 76, 'tieban': 24, 'wangji': 18, 'wuzhao': 40,
    'xianqin': 21, 'ziwei': 21, 'zodiacalrelease': 42}

for _kind in EXPECTED_CASES:
    BOUNDARY_QUOTA.setdefault(_kind, 12)

TARGET_KINDS = {'secondary', 'profection', 'solararc', 'solarreturn', 'lunarreturn'}
SYN_KINDS = {'synastry', 'composite'}


def event_opts(kind, idx):
    """边界生日要变成合法请求所需的最小 options；不需要则 None。"""
    if kind in TARGET_KINDS:
        return {'targetDate': '2026-10-02', 'targetTime': '12:00:00'}
    if kind == 'planetaryarc':
        return {'targetDate': '2026-10-02', 'targetTime': '12:00:00', 'arcSource': 'Moon'}
    if kind == 'relocation':
        return {'relocationLatitude': 31.2, 'relocationLongitude': 121.5}
    if kind in SYN_KINDS:
        nxt = BOUNDARY_PARAMS[BOUNDARY[(idx + 1) % len(BOUNDARY)][0]]
        return {'secondDate': nxt['date'], 'secondTime': nxt['time'], 'secondZone': nxt['zone'],
                'secondLatitude': nxt['latitude'], 'secondLongitude': nxt['longitude'],
                'secondGender': nxt['gender']}
    return None


def boundary_cases(kind):
    out = []
    for cid, _params, _note in [(e[0], None, e[7]) for e in BOUNDARY[:BOUNDARY_QUOTA[kind]]]:
        params = dict(BOUNDARY_PARAMS[cid])
        opts = event_opts(kind, BIDX[cid])
        if opts is not None:
            params['options'] = opts
        out.append((cid, params))
    return out


def with_opts(params, **opts):
    out = dict(params)
    out['options'] = opts
    return out


B01 = base('b01')
B13, B14, B15, B16 = (BOUNDARY_PARAMS[k] for k in ('b13', 'b14', 'b15', 'b16'))

# 每 kind 的极值 / 负例专例（负例在 legacy 侧期望 400，金标只冻结 status + error code）
SPECIAL = {
    'bazi': [
        ('x-date-1850', birth_params(('x', '1850-01-01', '12:00:00', '+08:00', 39.9, 116.4, 'male', ''))),
        ('x-date-2200', birth_params(('x', '2200-01-01', '12:00:00', '+08:00', 39.9, 116.4, 'male', ''))),
        ('x-lat-90', birth_params(('x', '1990-01-01', '12:00:00', '+08:00', 90.0, 0.0, 'male', ''))),
        ('x-lon-180', birth_params(('x', '1990-01-01', '12:00:00', '+08:00', 0.0, 180.0, 'male', ''))),
    ],
    'chart3d': [
        ('x-n12', with_opts(B01, center='geo', includeMoon=True, orbitSamples=12)),
        ('x-n720', with_opts(B01, center='geo', includeMoon=True, orbitSamples=720)),
    ],
    'harmonic': [
        ('x-n2', with_opts(B01, harmonic=2)),
        ('x-n359', with_opts(B01, harmonic=359)),
        ('x-n0', with_opts(B01, harmonic=0)),
        ('x-n3600', with_opts(B01, harmonic=3600)),
    ],
    'zodiacalrelease': [
        ('x-l4', with_opts(B01, startSign='Aries', stopLevelIdx=4)),
        ('x-l12', with_opts(B01, startSign='Aries', stopLevelIdx=12)),
    ],
    'wuzhao': [
        ('x-n10', with_opts(B01, number=10)),
        ('x-nneg', with_opts(B01, number=-1)),
    ],
    'taiyi': [
        ('x-style6', with_opts(B01, style=6, tn=0)),
        ('x-tn5', with_opts(B01, style=0, tn=5)),
        ('x-b13-s5', with_opts(B13, style=5, tn=0)),
        ('x-b14-s5', with_opts(B14, style=5, tn=0)),
    ],
    'qimen': [
        ('x-badschool', with_opts(B01, qimenMode='hour', qijuMethod='zhirun', school='转盘X')),
        ('x-b13-zhirun', with_opts(B13, qimenMode='hour', qijuMethod='zhirun', school='转盘')),
        ('x-b15-zhirun', with_opts(B15, qimenMode='hour', qijuMethod='zhirun', school='转盘')),
        ('x-b16-zhirun', with_opts(B16, qimenMode='hour', qijuMethod='zhirun', school='转盘')),
    ],
    'secondary': [
        ('x-badtarget', with_opts(B01, targetDate='2024-02-30', targetTime='12:00:00')),
    ],
}


def extra_cases(kind):
    """D4b 新增例：边界簇（按 tier 配额取前 N 个） + 该 kind 的极值/负例，全部 append。"""
    if kind not in BOUNDARY_QUOTA:
        return list(SPECIAL.get(kind, []))
    return boundary_cases(kind) + SPECIAL.get(kind, [])

def cases_for(kind):
    """既有 b01–b12 例 + D4b 扩展（边界簇 b13–b24 + 每 kind 极值/负例）。"""
    out = base_cases(kind) + extra_cases(kind)
    expected = EXPECTED_CASES.get(kind)
    if expected is not None and len(out) != expected:
        raise SystemExit(f'cases_for({kind}): {len(out)} cases != expected {expected}')
    ids = [cid for cid, _params in out]
    if len(set(ids)) != len(ids):
        raise SystemExit(f'cases_for({kind}): duplicate case id')
    return out


def base_cases(kind):
    if kind in ('bazi', 'india'):
        return defaults(HEAVY)
    if kind in ('astrology', 'germany', 'analysis', 'draconic'):
        return astro_variants()
    if kind == 'harmonic':
        return astro_variants() + [case(f'b01-n{n}', 'b01', {'harmonic': n}) for n in (1, 5, 7, 12, 360)]
    if kind == 'relocation':
        out = [case(b, b, {'relocationLatitude': 31.2, 'relocationLongitude': 121.5}) for b in ALL]
        out += [case('b01-syd', 'b01', {'relocationLatitude': -33.87, 'relocationLongitude': 151.21}),
                case('b01-lon', 'b01', {'relocationLatitude': 51.5, 'relocationLongitude': -0.13})]
        return out
    if kind in ('secondary', 'profection', 'solararc', 'solarreturn', 'lunarreturn'):
        return target_cases()
    if kind == 'planetaryarc':
        out = target_cases({'arcSource': 'Moon'})
        out += [case(f'b01-{s}', 'b01', {'targetDate': '2026-10-02', 'targetTime': '12:00:00', 'arcSource': s})
                for s in ('Sun', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn')]
        return out
    if kind == 'zodiacalrelease':
        return (defaults() + [case(f'b01-{s}', 'b01', {'startSign': s, 'stopLevelIdx': 1}) for s in SIGNS]
                + [case(f'b02-l{l}', 'b02', {'startSign': 'Leo', 'stopLevelIdx': l}) for l in range(4)])
    if kind in ('synastry', 'composite'):
        return [case(b, b, second(ALL[(i + 1) % len(ALL)])) for i, b in enumerate(ALL)]
    if kind == 'chart3d':
        out = defaults()
        for c in ('geo', 'helio'):
            for m in (True, False):
                for n in (24, 96, 360):
                    out.append(case(f'b01-{c}-{int(m)}-{n}', 'b01', {'center': c, 'includeMoon': m, 'orbitSamples': n}))
        return out
    if kind == 'qimen':
        out = defaults()
        for bid in ('b01', 'b02', 'b03'):
            for mode in ('hour', 'year', 'minute', 'golden', 'overall'):
                for method in ('zhirun', 'chaibu', 'maoshan', 'wurun'):
                    for school in ('转盘', '飞盘'):
                        out.append(case(f'{bid}-{mode}-{method}-{school}', bid,
                                        {'qimenMode': mode, 'qijuMethod': method, 'school': school}))
        return out
    if kind == 'taiyi':
        out = defaults()
        for bid in ('b01', 'b02'):
            for style in range(6):
                for tn in range(4):
                    out.append(case(f'{bid}-s{style}-t{tn}', bid, {'style': style, 'tn': tn}))
        return out
    if kind == 'jinkou':
        out = defaults() + [case(f'b01-d{d}', 'b01', {'difen': d}) for d in BRANCHES]
        out += [case('b02-yj', 'b02', {'difen': '午', 'yuejiang': '亥'}),
                case('b02-zs', 'b02', {'difen': '午', 'zhanshi': '卯'}),
                case('b02-yjzs', 'b02', {'difen': '寅', 'yuejiang': '申', 'zhanshi': '酉'})]
        return out
    if kind == 'wuzhao':
        return defaults() + [case(f'{b}-n{n}', b, {'number': n}) for b in ('b01', 'b02') for n in range(10)]
    if kind in ('taixuan', 'jingjue'):
        return defaults() + [case(f'b01-s{s}', 'b01', {'seed': s}) for s in SEEDS]
    if kind == 'geomancy':
        return (defaults() + [case(f'b01-s{s}', 'b01', {'seed': s, 'question': ''}) for s in SEEDS]
                + [case('b02-q', 'b02', {'seed': 7, 'question': '事业如何'})])
    return defaults()


def compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'), allow_nan=False)


def local_base(value):
    url = urlsplit(value)
    if url.scheme != 'http' or not url.hostname or url.path not in ('', '/'):
        raise ValueError('API must be a local HTTP origin')
    if url.hostname != 'localhost' and not ipaddress.ip_address(url.hostname).is_loopback:
        raise ValueError('API must be loopback')
    return value.rstrip('/')


def post(url, payload):
    """Return (status, parsed body). Retries only on 429 throttling (60/min/IP window)."""
    data = compact(payload).encode()
    for attempt in range(30):
        req = urllib.request.Request(url, data=data, headers={'Content-Type': 'application/json'})
        try:
            with OPENER.open(req, timeout=180) as r:
                return r.status, json.loads(r.read())
        except urllib.error.HTTPError as e:
            body = e.read()
            if e.code == 429:
                time.sleep(5)
                continue
            try:
                return e.code, json.loads(body) if body else None
            except ValueError:
                return e.code, {'_raw': body.decode('utf-8', 'replace')}
    raise RuntimeError('legacy BFF kept throttling: ' + url)


def strip(body):
    if isinstance(body, dict):
        body = {k: v for k, v in body.items() if k not in ('calculatedAt', 'coreVersion')}
    return body


def digest(value):
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True).encode()).hexdigest()


def write_gz(path, value):
    raw = json.dumps(value, ensure_ascii=False, indent=1, allow_nan=False).encode()
    buf = io.BytesIO()
    with gzip.GzipFile(filename='', mode='wb', fileobj=buf, mtime=0, compresslevel=9) as g:
        g.write(raw)
    path.write_bytes(buf.getvalue())


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--api', default='http://127.0.0.1:8088')
    ap.add_argument('--kinds', default='')
    ap.add_argument('--pace', type=float, default=1.05, help='seconds between requests (60/min limit)')
    args = ap.parse_args()
    api = local_base(args.api)
    with OPENER.open(api + '/api/v1/health', timeout=30) as r:
        health = json.loads(r.read())
    if not health.get('coreConfigured'):
        raise SystemExit('legacy core not configured: ' + compact(health))
    with OPENER.open(api + '/api/v1/modules', timeout=30) as r:
        catalog = json.loads(r.read())
    kinds = [m['kind'] for m in catalog]
    if args.kinds:
        wanted = args.kinds.split(',')
        unknown = set(wanted) - set(kinds)
        if unknown:
            raise SystemExit(f'unknown kinds: {sorted(unknown)}')
        kinds = wanted
    OUT.mkdir(parents=True, exist_ok=True)
    write_gz(OUT / 'modules-catalog.json.gz', catalog)
    url = api + '/api/v1/charts/calculate'
    summary = []
    for kind in kinds:
        cases = []
        for cid, params in cases_for(kind):
            request = {'kind': kind, 'name': f'golden-{kind}-{cid}', 'params': params}
            status, body = post(url, request)
            cases.append({'id': cid, 'request': request, 'status': status, 'response': strip(body)})
            time.sleep(args.pace)
        # Determinism probe: re-run the first case; a mismatch is recorded, never hidden.
        status, again = post(url, cases[0]['request'])
        deterministic = status == cases[0]['status'] and digest(strip(again)) == digest(cases[0]['response'])
        time.sleep(args.pace)
        write_gz(OUT / f'{kind}.json.gz', {
            'kind': kind, 'coreFingerprint': health.get('coreVersion'),
            'generatedAt': datetime.now(timezone.utc).isoformat(), 'deterministic': deterministic,
            'cases': cases})
        counts = {}
        for c in cases:
            counts[c['status']] = counts.get(c['status'], 0) + 1
        summary.append({'kind': kind, 'cases': len(cases), 'status': counts, 'deterministic': deterministic})
        print(compact(summary[-1]), flush=True)
    summary_path = OUT / 'SUMMARY.json'
    merged = {}
    if summary_path.exists():
        merged = {k['kind']: k for k in json.loads(summary_path.read_text(encoding='utf-8'))['kinds']}
    merged.update({k['kind']: k for k in summary})
    summary_path.write_text(json.dumps(
        {'coreFingerprint': health.get('coreVersion'), 'kinds': [merged[k] for k in sorted(merged)]},
        ensure_ascii=False, indent=1) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
