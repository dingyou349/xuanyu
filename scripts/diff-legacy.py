"""Dev tool: full diff of dump_legacy output vs a golden file.
Usage: python scripts/diff-legacy.py <kind> <dump.json> [max_per_case]
"""
import gzip
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def diff(path, e, a, out):
    if isinstance(e, dict) and isinstance(a, dict):
        for k in e:
            if k not in a:
                out.append(f'{path}/{k}: missing (expected {json.dumps(e[k], ensure_ascii=False)[:160]})')
            else:
                diff(f'{path}/{k}', e[k], a[k], out)
        for k in a:
            if k not in e:
                out.append(f'{path}/{k}: unexpected {json.dumps(a[k], ensure_ascii=False)[:80]}')
    elif isinstance(e, list) and isinstance(a, list):
        if len(e) != len(a):
            out.append(f'{path}: len {len(a)} != expected {len(e)}')
        for i, (x, y) in enumerate(zip(e, a)):
            diff(f'{path}/{i}', x, y, out)
    elif isinstance(e, (int, float)) and isinstance(a, (int, float)) and not isinstance(e, bool) and not isinstance(a, bool):
        if float(e) != float(a):
            out.append(f'{path}: {a!r} != expected {e!r}')
    elif e != a:
        out.append(f'{path}: {json.dumps(a, ensure_ascii=False)[:160]} != expected {json.dumps(e, ensure_ascii=False)[:160]}')


def main():
    kind, dump = sys.argv[1], sys.argv[2]
    limit = int(sys.argv[3]) if len(sys.argv) > 3 else 40
    golden = json.load(gzip.open(ROOT / f'rust/server-rs/tests/goldens/{kind}.json.gz'))
    actual = json.load(open(dump, encoding='utf-8'))
    ok = 0
    for case in golden['cases']:
        out = []
        diff('', case['response'].get('result') if case['status'] == 200 else case['response'], actual.get(case['id']), out)
        if not out:
            ok += 1
            continue
        print(f"== {case['id']} ({len(out)} diffs)")
        for line in out[:limit]:
            print('  ' + line)
    print(f'{ok}/{len(golden["cases"])}')


if __name__ == '__main__':
    main()
