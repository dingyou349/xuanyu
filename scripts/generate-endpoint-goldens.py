#!/usr/bin/env python3
"""Record endpoint-level golden traces from the legacy Spring BFF (D5a).

Kind-level goldens (rust/server-rs/tests/goldens, 39 kinds / 1,168 cases) only cover
POST /api/v1/charts/calculate. The astro-technique surface reached through
POST /api/v1/predict/pd, POST /api/v1/predict/native and POST /api/v1/pc/operations has
no golden protection at all. This recorder freezes those responses byte for byte.

Design mirrors scripts/generate-bff-goldens.py on purpose (imported, not copied):
  * same loopback-only rule, same 60/min 429 retry, same gzip header (mtime=0) and same
    {generatedAt, coreFingerprint, deterministic, cases} envelope;
  * one golden file per endpoint: rust/server-rs/tests/endpoints/<endpoint>.json.gz.
Deliberate differences:
  * request is stored as {method, path, body, headers} (kind-level stores only the body);
  * volatile fields are pruned before freezing (see VOLATILE_KEYS) so that the file is
    byte-reproducible; the pruned key names are recorded in every file header.

Usage:
  python -X utf8 scripts/generate-endpoint-goldens.py --out .artifacts/d5a/round1
  python -X utf8 scripts/generate-endpoint-goldens.py --endpoints predict-pd --pace 0
"""
import argparse
import importlib.util
import json
import time
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUT = ROOT / 'rust/server-rs/tests/endpoints'
BFF_PATH = ROOT / 'scripts/generate-bff-goldens.py'

# Fields that legitimately differ between two back-to-back calls: the Spring proxy stamps
# receivedAt/coreVersion on /pc/operations, and the planetarium handler reports its own
# timing. They are dropped at any depth before freezing + comparing.
VOLATILE_KEYS = ('receivedAt', 'coreVersion', 'timingMs')
HEADERS = {'Content-Type': 'application/json'}
METHOD = 'POST'

TARGETS = [('2026-10-02', '12:00:00'), ('2000-01-01', '00:00:00'), ('2050-06-15', '18:30:00')]


def load_bff():
    spec = importlib.util.spec_from_file_location('bff_goldens', BFF_PATH)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


BFF = load_bff()
BIRTHS = BFF.BIRTHS
B = BFF.B


def prune(value):
    """Drop volatile fields at any depth (list order preserved)."""
    if isinstance(value, dict):
        return {k: prune(v) for k, v in value.items() if k not in VOLATILE_KEYS}
    if isinstance(value, list):
        return [prune(v) for v in value]
    return value


def birth(bid, **extra):
    _, date, tm, zone, lat, lon, gender = B[bid]
    body = {'date': date, 'time': tm, 'zone': zone, 'latitude': lat,
            'longitude': lon, 'gender': gender}
    body.update(extra)
    return body


def native(cid, method, params, endpoint='astro_predictive_native'):
    body = {'endpoint': endpoint, 'params': params}
    if endpoint == 'astro_predictive_native':
        body['method'] = method
    return cid, {'method': METHOD, 'path': '/api/v1/predict/native', 'body': body,
                 'headers': dict(HEADERS)}


def target_methods():
    return ['solar_return', 'lunar_return', 'planetary_arc', 'profection', 'solar_arc', 'transits']


def target_params(bid, date, tm):
    params = birth(bid, targetDate=date, targetTime=tm)
    return params


def predict_pd_cases():
    cases = []
    for bid, *_ in BIRTHS:
        cases.append((f'{bid}-pd-default',
                      {'method': METHOD, 'path': '/api/v1/predict/pd',
                       'body': birth(bid, pd={}), 'headers': dict(HEADERS)}))
    cases.append(('b01-pd-alchabitius',
                  {'method': METHOD, 'path': '/api/v1/predict/pd',
                   'body': birth('b01', pd={'pdMethod': 'core_alchabitius', 'pdTimeKey': 'Ptolemy',
                                            'pdtype': 0, 'pdaspects': [0, 60, 90, 120, 180]}),
                   'headers': dict(HEADERS)}))
    cases.append(('b01-pd-placidus',
                  {'method': METHOD, 'path': '/api/v1/predict/pd',
                   'body': birth('b01', pd={'pdMethod': 'core_placidus', 'pdtype': 1,
                                            'pdTimeKey': 'Ptolemy', 'pdFrame': 'ecliptic'}),
                   'headers': dict(HEADERS)}))
    return cases


def predict_native_cases():
    cases = []
    # A. chart-only methods across the first six births.
    for bid in ('b01', 'b02', 'b03', 'b04', 'b05', 'b06'):
        for method in ('primary_direction', 'pd_sky_geometry'):
            cases.append(native(f'{bid}-{method}', method, birth(bid)))
    # B. target-driven methods: same chart, three different target dates (time dependence).
    for idx, (date, tm) in enumerate(TARGETS):
        for method in target_methods():
            if method == 'transits':
                params = birth('b01', datetime=f'{date} {tm}', dirLat=39.9, dirLon=116.4)
            elif method == 'planetary_arc':
                params = dict(target_params('b01', date, tm), arcSource='Moon')
            else:
                params = target_params('b01', date, tm)
            cases.append(native(f'b01-t{idx}-{method}', method, params))
    # C. same target methods on a southern-hemisphere and a western-longitude chart.
    for bid, idx in (('b08', 0), ('b09', 1)):
        date, tm = TARGETS[idx]
        for method in target_methods():
            if method == 'transits':
                _, _, _, _, lat, lon, _g = B[bid]
                params = birth(bid, datetime=f'{date} {tm}', dirLat=lat, dirLon=lon)
            elif method == 'planetary_arc':
                params = dict(target_params(bid, date, tm), arcSource='Moon')
            else:
                params = target_params(bid, date, tm)
            cases.append(native(f'{bid}-t{idx}-{method}', method, params))
    # D. solar_lunar_return dispatch: one method, two core endpoints.
    for kind in ('lunar', 'solar'):
        params = dict(target_params('b01', *TARGETS[0]), returnType=kind)
        cases.append(native(f'b01-solar_lunar_return-{kind}', 'solar_lunar_return', params))
    # E. planet returns: three bodies, two counts, plus a southern chart.
    for bid, body_key, count in (('b01', 'Saturn', 3), ('b01', 'Jupiter', 1),
                                 ('b01', 'Moon', 3), ('b08', 'Saturn', 3)):
        cases.append(native(f'{bid}-planetreturn-{body_key.lower()}',
                            'planetreturn', birth(bid, body=body_key, count=count)))
    # F. primary directed chart: two event dates on the same chart.
    for tag, (date, tm) in (('2026', TARGETS[0]), ('2050', TARGETS[2])):
        cases.append(native(f'b01-pdchart-{tag}', 'primary_directed_chart',
                            birth('b01', datetime=f'{date} {tm}', dirZone='+08:00')))
    # G. ephemeris / progressions across three births.
    for bid in ('b01', 'b02', 'b05'):
        for endpoint in ('astroextra/ephemeris', 'astroextra/progressions'):
            params = birth(bid, targetDate=TARGETS[0][0])
            cases.append(native(f'{bid}-{endpoint.split("/")[-1]}', '', params, endpoint=endpoint))
    # H. chart3d state: orbit density and centre driven by lat/lon (missing lat/lon => 502).
    for cid, extra in (('b01-geo24', {'center': 'geo', 'includeMoon': True, 'orbitSamples': 24}),
                       ('b01-helio96', {'center': 'helio', 'includeMoon': False, 'orbitSamples': 96}),
                       ('b08-geo24', {'center': 'geo', 'includeMoon': True, 'orbitSamples': 24})):
        bid = cid.split('-')[0]
        params = {'date': B[bid][1], 'time': B[bid][2], 'zone': B[bid][3],
                  'lat': B[bid][4], 'lon': B[bid][5]}
        params.update(extra)
        cases.append(native(cid, '', params, endpoint='chart3d'))
    # I. planetarium state: lightweight vs overlays/traditions, plus a southern observer.
    base = {'hsys': 1, 'startLimit': 0}
    for cid, bid, extra in (('b01-light', 'b01', {'starLimit': 0, 'includeOverlays': False,
                                                  'includeTraditions': False}),
                            ('b01-layers', 'b01', {'starLimit': 0, 'includeOverlays': True,
                                                   'includeTraditions': True}),
                            ('b08-light', 'b08', {'starLimit': 0, 'includeOverlays': False,
                                                  'includeTraditions': False})):
        params = {'date': B[bid][1], 'time': B[bid][2], 'zone': B[bid][3],
                  'lat': B[bid][4], 'lon': B[bid][5]}
        params.update(base)
        params.update(extra)
        cases.append(native(cid, '', params, endpoint='astro/secondary-source'))
    return cases


def pc_operations_cases():
    fixtures = json.loads((ROOT / 'pc-contract/fixtures/source-requests.json').read_text(encoding='utf-8'))
    cases = []
    for entry in fixtures['cases']:
        cases.append((entry['id'], {'method': METHOD, 'path': '/api/v1/pc/operations',
                                    'body': entry['request'], 'headers': dict(HEADERS)}))
    return cases


ENDPOINTS = {
    'predict-pd': predict_pd_cases,
    'predict-native': predict_native_cases,
    'pc-operations': pc_operations_cases,
}


def canonical(value):
    return BFF.digest(prune(value))


def record(endpoint, cases, api, pace):
    recorded = []
    for cid, request in cases:
        status, body = BFF.post(api + request['path'], request['body'])
        recorded.append({'id': cid, 'request': request, 'status': status,
                         'response': prune(body) if body is not None else None})
        time.sleep(pace)
    first = recorded[0]
    status, again = BFF.post(api + first['request']['path'], first['request']['body'])
    deterministic = status == first['status'] and canonical(again) == canonical(first['response'])
    time.sleep(pace)
    return {'endpoint': endpoint, 'coreFingerprint': None, 'generatedAt': None,
            'deterministic': deterministic, 'volatileKeys': list(VOLATILE_KEYS), 'cases': recorded}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--api', default='http://127.0.0.1:8088')
    ap.add_argument('--out', default=str(DEFAULT_OUT))
    ap.add_argument('--endpoints', default='')
    ap.add_argument('--pace', type=float, default=1.05, help='seconds between requests (60/min limit)')
    args = ap.parse_args()
    api = BFF.local_base(args.api)
    with BFF.OPENER.open(api + '/api/v1/health', timeout=30) as r:
        health = json.loads(r.read())
    if not health.get('coreConfigured'):
        raise SystemExit('legacy core not configured: ' + BFF.compact(health))
    names = list(ENDPOINTS)
    if args.endpoints:
        wanted = args.endpoints.split(',')
        unknown = [n for n in wanted if n not in ENDPOINTS]
        if unknown:
            raise SystemExit(f'unknown endpoints: {unknown}')
        names = wanted
    out = Path(args.out).resolve()
    out.mkdir(parents=True, exist_ok=True)
    summary = []
    started = time.perf_counter()
    for name in names:
        payload = record(name, ENDPOINTS[name](), api, args.pace)
        payload['coreFingerprint'] = health.get('coreVersion')
        payload['generatedAt'] = datetime.now(timezone.utc).isoformat()
        path = out / f'{name}.json.gz'
        BFF.write_gz(path, payload)
        counts = {}
        for case in payload['cases']:
            counts[case['status']] = counts.get(case['status'], 0) + 1
        summary.append({'endpoint': name, 'cases': len(payload['cases']), 'status': counts,
                        'deterministic': payload['deterministic'],
                        'gzBytes': path.stat().st_size})
        print(BFF.compact(summary[-1]), flush=True)
    elapsed = round(time.perf_counter() - started, 1)
    summary_path = out / 'SUMMARY.json'
    merged = {}
    if summary_path.exists():
        merged = {e['endpoint']: e for e in json.loads(summary_path.read_text(encoding='utf-8'))['endpoints']}
    merged.update({e['endpoint']: e for e in summary})
    summary_path.write_text(json.dumps(
        {'coreFingerprint': health.get('coreVersion'),
         'generatedAt': datetime.now(timezone.utc).isoformat(),
         'recordedInSeconds': elapsed,
         'volatileKeys': list(VOLATILE_KEYS),
         'totalCases': sum(e['cases'] for e in merged.values()),
         'totalGzBytes': sum(e['gzBytes'] for e in merged.values()),
         'endpoints': [merged[k] for k in sorted(merged)]},
        ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(BFF.compact({'summary': str(summary_path), 'endpoints': len(names),
                       'seconds': elapsed, 'totalCases': sum(s['cases'] for s in summary)}), flush=True)


if __name__ == '__main__':
    main()
