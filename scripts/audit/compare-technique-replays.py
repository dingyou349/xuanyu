"""Compare two completed reference-techniques runs or direct developer reports."""
import argparse
from collections import Counter, defaultdict
import importlib
import json
from pathlib import Path
import re
import sys

if __name__ == '__main__':
    sys.dont_write_bytecode = True

coverage = importlib.import_module('reference-technique-coverage')
identity_key = importlib.import_module('inspect-reference-recording-order').process_key
AUDITED = (*coverage.CASE_HASH_FIELDS, 'candidateRoute')
CATEGORIES = ('added', 'removed', 'changedDefinition', 'newlyFailed', 'fixed',
              'changedFailure', 'unchangedFailure', 'responseChanged')
SHA = re.compile(r'[a-f0-9]{64}').fullmatch
COMMIT = re.compile(r'(?:[a-f0-9]{40}|[a-f0-9]{64})').fullmatch


def check(condition, message):
    if not condition:
        raise ValueError(message)


def snapshot(obj):
    check(obj.get('unchanged') is True and obj.get('before') and obj['before'] == obj.get('after'),
          'Input snapshots are missing or unequal')
    return obj['before']


def index(rows):
    result = {}
    for row in rows:
        key = row['sourceId'], row['id']
        check(all(isinstance(x, str) and x for x in key) and key not in result, f'Invalid or duplicate case {key}')
        result[key] = row
    return result


def verified(summary, audit):
    snapshots = snapshot(summary['inputSnapshot'])
    check(SHA(snapshots['sha256']) and COMMIT(snapshots['head']) and snapshots['problem'] is None,
          'Workflow input snapshot lacks a source or digest')
    gates = [g for g in summary['gates'] if g['id'] == 'reference-techniques']
    check(len(gates) == 1, 'Expected exactly one reference-techniques gate')
    gate = gates[0]
    check(summary.get('collection', {}).get('ok') is True and gate.get('complete') is True,
          'Incomplete or unverified workflow gate')
    return verified_replay(gate, audit)


def verified_replay(gate, audit):
    revision = gate['referenceRevision']
    ident = gate['identityBefore']['observed']
    check(COMMIT(revision) and identity_key(ident) and identity_key(ident) == identity_key(gate['identityAfter']['observed']),
          'Reference revision or candidate process identity is missing or inconsistent')
    check(coverage.completed_replay_gate(gate, revision, ident['sha256']) is not None, 'Incomplete or unverified gate')
    check(all(SHA(v) for v in snapshot(gate['inputSnapshot']).values()), 'Gate input hashes are invalid')
    selection = gate.get('selection')
    rows, declared = index(gate['cases']), index(audit['expectedCases'])
    sources = {key[0] for key in rows}
    check(selection is None or (isinstance(selection, list) and len(selection) == len(sources)
                                and set(selection) == sources), 'Declared scope differs from recorded sources')
    check(audit['ok'] is True and audit['issues'] == [] and audit.get('selection') == selection
          and audit['referenceRevision'] == revision and rows.keys() == declared.keys()
          and audit['requiredSources'] == audit['recordedSources'] == len(sources),
          'Coverage audit does not match the gate or its scope')
    for key, row in rows.items():
        check(all(declared[key].get(k) == row.get(k) for k in (*AUDITED, 'upstreamTest'))
              and all(SHA(row[k]) for k in coverage.CASE_HASH_FIELDS), f'Changed audited definition: {key}')
        route = row['candidateRoute']
        check(route['adapter'] in ('native-endpoint', 'direct-http') and isinstance(route['endpoint'], str)
              and route['endpoint'], f'Invalid candidate route: {key}')
        check('error' not in row and type(row.get('httpStatus')) is int and 100 <= row['httpStatus'] <= 599
              and all(isinstance(row.get(k), str) and SHA(row[k]) for k in ('candidateRequestSha256', 'candidateResponseSha256')),
              f'Missing HTTP response or request evidence: {key}')
        diffs, assertion = row['differences'], row.get('referenceAssertion')
        check(isinstance(diffs, list) and all(isinstance(d.get('path'), str) and isinstance(d.get('reason'), str)
                                               for d in diffs), f'Invalid difference evidence: {key}')
        check(('upstreamTest' in row) == (assertion is not None)
              and (assertion is None or assertion.get('status') in ('passed', 'failed')),
              f'Missing or invalid upstream assertion: {key}')
        failed = bool(diffs) or (assertion is not None and assertion['status'] == 'failed')
        check(failed == (row['status'] == 'failed'), f'Case status contradicts its comparisons: {key}')
    return {'referenceRevision': revision, 'candidateSha256': ident['sha256'],
            'selection': sorted(selection) if selection is not None else None, 'counts': gate['counts'],
            'limitations': gate.get('limitations', []), 'rows': rows}


def load(path):
    if path.is_dir():
        summary = path / 'summary.json'
        path = summary if summary.is_file() else path / 'report.json'
    report = json.loads(path.read_bytes())
    if 'gates' in report:
        audit = path.parent / 'reference-techniques' / 'audit' / 'coverage.json'
        return verified(report, json.loads(audit.read_bytes()))
    audit = path.parent / 'audit' / 'coverage.json'
    return verified_replay(report, json.loads(audit.read_bytes()))


def canonical(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'), allow_nan=False)


def differences_by_path(row):
    diagnostics = defaultdict(Counter)
    for item in row['differences']:
        diagnostics[item['path']][canonical(item)] += 1
    return diagnostics


def compare(before, after):
    check(before['selection'] == after['selection'], 'The two technique selection scopes differ')
    left, right = before['rows'], after['rows']
    changes = {label: [] for label in CATEGORIES}
    passing = 0
    for key in sorted(left.keys() | right.keys()):
        a, b = left.get(key), right.get(key)
        details = {'sourceId': key[0], 'id': key[1]}
        if a is None or b is None:
            label = 'added' if a is None else 'removed'
            details['status'] = (b if a is None else a)['status']
        else:
            changed = [k for k in (*AUDITED, 'candidateRequestSha256', 'upstreamTest')
                       if canonical(a.get(k)) != canonical(b.get(k))]
            if changed:
                label = 'changedDefinition'
                details.update(changed=changed, beforeStatus=a['status'], afterStatus=b['status'])
            elif a['status'] != b['status']:
                label = 'newlyFailed' if b['status'] == 'failed' else 'fixed'
            elif a['status'] == 'passed':
                passing += 1
                continue
            else:
                # Compare the multiset of complete diagnostics, including values and JSON types.
                old, new = differences_by_path(a), differences_by_path(b)
                if old != new or a['httpStatus'] != b['httpStatus'] or a.get('referenceAssertion') != b.get('referenceAssertion'):
                    label = 'changedFailure'
                    details.update(removedPaths=sorted(old.keys() - new.keys()), addedPaths=sorted(new.keys() - old.keys()),
                                   changedPaths=sorted(p for p in old.keys() & new.keys() if old[p] != new[p]),
                                   beforeHttp=a['httpStatus'], afterHttp=b['httpStatus'])
                elif a['candidateResponseSha256'] != b['candidateResponseSha256']:
                    # Some diagnostics report only the changed type or field. Different wire bytes
                    # cannot prove the failure is identical, or that its underlying value changed.
                    label = 'responseChanged'
                else:
                    label = 'unchangedFailure'
        changes[label].append(details)
    return {'before': {k:v for k,v in before.items() if k != 'rows'},
            'after': {k:v for k,v in after.items() if k != 'rows'},
            'counts': {**{k:len(v) for k,v in changes.items()}, 'stillPassed': passing}, 'changes': changes}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('before', type=Path)
    parser.add_argument('after', type=Path)
    args = parser.parse_args()
    try:
        delta = compare(load(args.before), load(args.after))
    except (ValueError, TypeError, AttributeError, KeyError, OSError) as error:
        parser.exit(2, f'Cannot compare replay evidence: {error}\n')
    json.dump(delta, sys.stdout, ensure_ascii=False, indent=2)
    print()


if __name__ == '__main__':
    main()
