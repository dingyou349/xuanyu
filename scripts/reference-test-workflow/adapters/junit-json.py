"""Validate fresh Gradle JUnit XML and emit structured case results."""
import argparse
import json
from pathlib import Path
import sys
import xml.etree.ElementTree as ET


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--directory', required=True)
    parser.add_argument('--output', required=True)
    parser.add_argument('--not-before-ms', required=True, type=int)
    parser.add_argument('--expected-class', action='append', required=True)
    args = parser.parse_args()
    directory = Path(args.directory)
    files = sorted(directory.glob('TEST-*.xml'))
    if not files:
        raise ValueError('no JUnit XML files')
    counts = dict(collected=0, passed=0, failed=0, skipped=0, todo=0, cancelled=0)
    cases = []
    classes = set()
    seen = set()
    for path in files:
        if path.is_symlink() or not path.is_file() or path.stat().st_mtime_ns // 1_000_000 < args.not_before_ms:
            raise ValueError(f'stale or unsafe JUnit XML: {path.name}')
        raw = path.read_bytes()
        if len(raw) > 32 * 1024 * 1024 or b'<!DOCTYPE' in raw.upper() or b'<!ENTITY' in raw.upper():
            raise ValueError(f'unsafe JUnit XML: {path.name}')
        root = ET.fromstring(raw)
        if root.tag != 'testsuite' or not root.attrib.get('name'):
            raise ValueError(f'invalid JUnit suite: {path.name}')
        suite = root.attrib['name']
        classes.add(suite.rsplit('.', 1)[-1])
        elements = root.findall('testcase')
        suite_counts = dict(passed=0, failed=0, skipped=0)
        for item in elements:
            name = item.attrib.get('name')
            class_name = item.attrib.get('classname', suite)
            identity = (class_name, name)
            if not name or identity in seen:
                raise ValueError(f'invalid or duplicate JUnit case in {path.name}')
            seen.add(identity)
            failures = item.findall('failure') + item.findall('error')
            skips = item.findall('skipped')
            if (failures and skips) or len(failures) > 1 or len(skips) > 1:
                raise ValueError(f'conflicting JUnit case in {path.name}')
            status = 'failed' if failures else 'skipped' if skips else 'passed'
            detail = (failures or skips)[0].attrib.get('message', '') if failures or skips else ''
            cases.append(dict(file=path.name, classname=class_name, name=name, status=status, detail=detail))
            suite_counts[status] += 1
        expected = {key: int(root.attrib.get(key, '-1')) for key in ('tests', 'failures', 'errors', 'skipped')}
        if (expected['tests'] != len(elements) or expected['failures'] + expected['errors'] != suite_counts['failed']
                or expected['skipped'] != suite_counts['skipped'] or min(expected.values()) < 0):
            raise ValueError(f'inconsistent JUnit counts in {path.name}')
        counts['collected'] += len(elements)
        for key, value in suite_counts.items():
            counts[key] += value
    if classes != set(args.expected_class):
        raise ValueError(f'JUnit classes differ: expected={sorted(set(args.expected_class))} actual={sorted(classes)}')
    report = dict(version=1, complete=True, counts=counts, cases=cases, files=[path.name for path in files])
    with open(args.output, 'x', encoding='utf-8') as out:
        json.dump(report, out, ensure_ascii=False)
        out.write('\n')
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except Exception as error:
        print(f'junit-json: {error}', file=sys.stderr)
        sys.exit(1)
