#!/usr/bin/env python
"""C3 闰月编码探针：读金标 gz 里的 b17/b18 请求，原样重放给 live legacy，逐字段打印闰月相关字段。

用法（需先起 legacy 栈：pwsh ./scripts/start-local.ps1 -SkipBuild -SkipCoreVerification）：
    python -X utf8 scripts/parity/probe-leap-month.py
    python -X utf8 scripts/parity/probe-leap-month.py --api http://127.0.0.1:8088 --out .artifacts/parity/leap-probe.json

输出：终端逐 kind 表格 + JSON 落盘（含 golden 值与 live 值、是否逐字段相等）。
本脚本只读：不改金标、不改源码；429 退避与 pace 口径同 scripts/generate-bff-goldens.py:178-195。
"""

import argparse
import gzip
import importlib.util
import json
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
GOLD_DIR = ROOT / 'rust' / 'server-rs' / 'tests' / 'goldens'
BFF_SCRIPT = ROOT / 'scripts' / 'generate-bff-goldens.py'

CASES = {'b17': '闰二月初一 2023-03-22', 'b18': '闰四月初一 2020-05-23'}
KINDS = ['nongli', 'calendar', 'wuzhao', 'taiyi', 'ziwei']

# 闰月相关字段；calendar 另有按日期挑天的处理（见 extract_calendar）
FIELDS = {
    'nongli': ['result.nongli.month', 'result.nongli.monthInt', 'result.nongli.leap',
               'result.nongli.day', 'result.nongli.dayInt',
               'result.nongli.moonTime', 'result.nongli.moonJdn'],
    'wuzhao': ['result.lunarDate.raw.月', 'result.lunarDate.raw.農曆月',
               'result.lunarDate.text', 'result.lunarDate.month'],
    'taiyi': ['result.lunarText', 'result.raw.農曆'],
}

CAL_DATES = {'b17': ['2023-03-21', '2023-03-22', '2023-03-23', '2023-04-20'],
             'b18': ['2020-05-22', '2020-05-23', '2020-05-24', '2020-06-21']}


def http_get(url):
    """GET 一个 JSON（health 用；post() 只做 POST，不适合这里）。"""
    with urllib.request.urlopen(url, timeout=30) as r:
        return json.loads(r.read())


def load_bff():
    spec = importlib.util.spec_from_file_location('bff_goldens', BFF_SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)  # 只读导入：不调用 main()
    return mod


def read_gz(path):
    with gzip.open(path, 'rt', encoding='utf-8') as fh:
        return json.load(fh)


def dig(obj, dotted):
    cur = obj
    for part in dotted.split('.'):
        if not isinstance(cur, dict) or part not in cur:
            return '<missing>'
        cur = cur[part]
    return cur


def extract_calendar(resp, cid):
    out = {}
    days = dig(resp, 'result.days')
    if not isinstance(days, list):
        return {'result.days': days}
    for d in days:
        if isinstance(d, dict) and d.get('date') in CAL_DATES[cid]:
            out['days[%s].month' % d['date']] = d.get('month')
            out['days[%s].monthInt' % d['date']] = d.get('monthInt')
            out['days[%s].leap' % d['date']] = d.get('leap')
    return out


def extract_ziwei(resp):
    pats = dig(resp, 'result.patterns')
    if not isinstance(pats, list):
        return {'result.patterns': pats}
    names = [p.get('name') if isinstance(p, dict) else p for p in pats]
    hit = [p for p in pats if isinstance(p, dict) and p.get('name') == '马落空亡']
    return {
        'patterns.count': len(pats),
        'patterns.names': names,
        'patterns.has_maluokongwang': bool(hit),
        'patterns.maluokongwang.conditions': hit[0].get('conditions') if hit else None,
    }


def extract(kind, resp, cid):
    if kind == 'calendar':
        return extract_calendar(resp, cid)
    if kind == 'ziwei':
        return extract_ziwei(resp)
    return {f: dig(resp, f) for f in FIELDS[kind]}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--api', default='http://127.0.0.1:8088')
    ap.add_argument('--out', default=str(ROOT / '.artifacts' / 'parity' / 'leap-probe.json'))
    ap.add_argument('--pace', type=float, default=1.05)
    args = ap.parse_args()

    bff = load_bff()
    base = bff.local_base(args.api)  # 只允许 loopback http

    # 健康检查：要求 coreConfigured，否则响应不含 coreVersion，判定无意义
    health = http_get(base + '/api/v1/health')
    if not str(health.get('status', '')).upper() == 'UP':
        sys.exit('health not UP: %r' % (health,))
    print('health coreVersion=%s coreConfigured=%s' % (health.get('coreVersion'), health.get('coreConfigured')))

    report = {'api': base, 'coreVersion': health.get('coreVersion'),
              'cases': CASES, 'kinds': {}, 'mismatches': []}

    for kind in KINDS:
        golden = read_gz(GOLD_DIR / ('%s.json.gz' % kind))
        by_id = {c['id']: c for c in golden['cases']}
        kinds_out = {}
        for cid in CASES:
            case = by_id.get(cid)
            if case is None:
                report['mismatches'].append('%s/%s: golden case missing' % (kind, cid))
                continue
            status, body = bff.post(base + '/api/v1/charts/calculate', case['request'])
            live = body if isinstance(body, dict) else {'_raw': body}
            g_vals = extract(kind, case['response'], cid)
            l_vals = extract(kind, live, cid) if status == 200 else {'_status': status}
            diff = {k: {'golden': g_vals.get(k), 'live': l_vals.get(k)}
                    for k in g_vals if g_vals.get(k) != l_vals.get(k)}
            if status != case.get('status'):
                diff['__status__'] = {'golden': case.get('status'), 'live': status}
            kinds_out[cid] = {'status': status, 'diff': diff,
                              'golden': g_vals, 'live': l_vals}
            tag = 'IDENTICAL' if not diff else 'DIFF(%d)' % len(diff)
            print('[%s %s] %s  %s' % (kind, cid, CASES[cid], tag))
            for k, v in diff.items():
                print('    %-38s golden=%r live=%r' % (k, v.get('golden'), v.get('live')))
                report['mismatches'].append('%s/%s/%s' % (kind, cid, k))
            time.sleep(args.pace)
        report['kinds'][kind] = kinds_out

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    with out.open('w', encoding='utf-8', newline='\n') as fh:
        json.dump(report, fh, ensure_ascii=False, indent=2, sort_keys=True)
        fh.write('\n')
    print('WROTE %s  mismatches=%d' % (out, len(report['mismatches'])))
    print('EXIT=%d' % (0 if not report['mismatches'] else 1))
    return 0 if not report['mismatches'] else 1


if __name__ == '__main__':
    sys.exit(main())
