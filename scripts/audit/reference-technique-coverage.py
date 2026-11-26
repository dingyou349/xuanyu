"""Audit per-technique final HTTP evidence without promoting static inventory status.

Recording completeness and actual candidate execution are separate checks. A
source fixture, helper return, or successful test count cannot stand in for an
executed same-input comparison of the declared final endpoint.
"""
import argparse
import base64
import gzip
import hashlib
import json
import math
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[2]
ANCHORS = ('id', 'language', 'source', 'symbol', 'paths', 'mapping')
KINDS = {'java-direct': 'java', 'python-direct': 'python'}
SCENARIOS = {'default', 'nondefault', 'boundary', 'invalid'}
DYNAMIC_POINTERS = {'/meta/timingMs/total', '/Result/meta/timingMs/total',
                    '/calculatedAt', '/coreVersion'}


def sha256(value):
    return hashlib.sha256(value).hexdigest()


def inventory_anchor_sha256(inventory):
    anchors = [{key: row.get(key) for key in ANCHORS} for row in inventory['entries']]
    return sha256(json.dumps(sorted(anchors, key=lambda x: x['id']), ensure_ascii=False,
                            sort_keys=True, separators=(',', ':')).encode('utf-8'))


def read_workspace_file(path):
    target = (ROOT / path).resolve()
    if not target.is_relative_to(ROOT) or '.data' in target.relative_to(ROOT).parts:
        raise ValueError('Evidence must be inside the workspace outside user data')
    return target.read_bytes()


def audit_coverage(inventory, coverage, read_file=read_workspace_file):
    issues, limitations, expected_cases = [], set(), []

    def fail(code, **values):
        issues.append({'code': code, **values})

    sources = {row['id']: row for row in inventory['entries']}
    required = {key: row for key, row in sources.items()
                if row.get('implementation', {}).get('status') != 'out-of-scope'}
    if coverage.get('schemaVersion') != 1 or not isinstance(coverage.get('entries'), list):
        fail('COVERAGE_FORMAT_INVALID')
    if coverage.get('inventoryAnchorSha256') != inventory_anchor_sha256(inventory):
        fail('INVENTORY_ANCHOR_DRIFT')
    seen, recorded = set(), set()
    cache = {}
    for entry in coverage.get('entries', []):
        source_id = entry.get('sourceId')
        if source_id in seen:
            fail('SOURCE_COVERAGE_DUPLICATE', sourceId=source_id)
            continue
        seen.add(source_id)
        if source_id not in sources:
            fail('SOURCE_COVERAGE_UNKNOWN', sourceId=source_id)
            continue
        if source_id not in required:
            fail('SOURCE_COVERAGE_OUT_OF_SCOPE', sourceId=source_id)
            continue
        entry_start = len(issues)
        source = required[source_id]
        kind = entry.get('referenceKind')
        if kind not in KINDS:
            fail('REFERENCE_KIND_INVALID', sourceId=source_id)
        elif KINDS[kind] != source['language']:
            fail('REFERENCE_LANGUAGE_MISMATCH', sourceId=source_id)
        endpoint = entry.get('referenceEndpoint')
        if (not isinstance(endpoint, str) or not endpoint.startswith('/') or endpoint.startswith('//')
                or '\\' in endpoint or '#' in endpoint or '?' in endpoint
                or source['paths'] and endpoint not in source['paths']):
            fail('REFERENCE_ENDPOINT_MISMATCH', sourceId=source_id)
        candidate = entry.get('candidate', {})
        if (candidate.get('adapter') not in {'native-endpoint', 'pc-operation', 'chart-rpc', 'direct-http'}
                or not isinstance(candidate.get('endpoint'), str) or not candidate['endpoint']
                or candidate['endpoint'].startswith('//') or '\\' in candidate['endpoint']
                or '?' in candidate['endpoint'] or '#' in candidate['endpoint']):
            fail('CANDIDATE_MAPPING_INVALID', sourceId=source_id)
        required_scenarios = entry.get('requiredScenarios')
        if (not isinstance(required_scenarios, list) or not required_scenarios
                or 'default' not in required_scenarios or len(set(required_scenarios)) != len(required_scenarios)
                or set(required_scenarios) - SCENARIOS or not entry.get('scenarioNotes')):
            fail('SCENARIO_POLICY_INVALID', sourceId=source_id)
            required_scenarios = ['default']
        observed_scenarios, case_ids = set(), set()
        cases = entry.get('cases', [])
        if not isinstance(cases, list) or not cases:
            fail('SOURCE_RECORDING_MISSING', sourceId=source_id)
            cases = []
        for item in cases:
            case_id = item.get('id')
            if not isinstance(case_id, str) or not case_id or case_id in case_ids:
                fail('CASE_IDENTITY_INVALID', sourceId=source_id)
                continue
            case_ids.add(case_id)
            scenarios = item.get('scenarios', [])
            if not isinstance(scenarios, list) or not scenarios or set(scenarios) - SCENARIOS:
                fail('CASE_SCENARIOS_INVALID', sourceId=source_id, id=case_id)
            else:
                observed_scenarios.update(scenarios)
            comparison = item.get('comparison', {})
            measurement = comparison.get('measurement')
            measurement_valid = 'measurement' not in comparison
            if isinstance(measurement, dict):
                symbol = source.get('symbol')
                pointer = '/elapsedMs' if kind == 'python-direct' else '/Result/elapsedMs'
                measurement_valid = (symbol == {'python-direct': 'IndiaAstroSrv.rectify',
                                                'java-direct': 'IndiaChartController.rectify'}.get(kind)
                                     and endpoint == '/india/rectify'
                                     and comparison.get('referencePointer') == ''
                                     and measurement == {'kind': 'india-rectify-elapsed-ms', 'pointer': pointer})
            if (comparison.get('mode') != 'full-json' or comparison.get('numericPolicy') != 'exact'
                    or not measurement_valid
                    or comparison.get('referencePointer') not in {'', '/Result'}
                    or comparison.get('candidatePointer') not in {'', '/Result', '/result', '/response'}
                    or not isinstance(comparison.get('excludedPointers'), list)
                    or set(comparison['excludedPointers']) - DYNAMIC_POINTERS
                    or comparison.get('arrayOrder', 'preserve') != 'preserve'):
                fail('COMPARISON_INVALID', sourceId=source_id, id=case_id)
            ref = item.get('recording', {})
            try:
                filename, expected_hash = ref['path'], ref['sha256']
                if filename not in cache:
                    raw = read_file(filename)
                    content = gzip.decompress(raw) if filename.endswith('.gz') else raw
                    cache[filename] = (sha256(raw), json.loads(content))
                file_hash, data = cache[filename]
                if file_hash != expected_hash:
                    fail('RECORDING_HASH_MISMATCH', sourceId=source_id, id=case_id)
                    continue
                meta, rows = data['meta'], data['cases']
                origin = urlparse(meta.get('origin', ''))
                if (meta.get('complete') is not True or meta.get('faults') != 0
                        or meta.get('sourceUnchanged') is not True or meta.get('runtimeUnchanged') is not True
                        or meta.get('inputsUnchanged') is not True or meta.get('planned') != len(rows)
                        or meta.get('caseCount') != len(rows) or not rows
                        or origin.scheme != 'http' or origin.hostname not in {'127.0.0.1', '::1'}
                        or not origin.port or origin.username or origin.password
                        or not meta.get('runtimeJarCandidates', meta.get('runtimeIdentity'))):
                    fail('RECORDING_INCOMPLETE', sourceId=source_id, id=case_id)
                if meta.get('source') != kind:
                    fail('RECORDING_KIND_MISMATCH', sourceId=source_id, id=case_id)
                if meta.get('sourceHashes', {}).get(source['source']['path']) != source['source']['sha256']:
                    fail('REFERENCE_SOURCE_DRIFT', sourceId=source_id, id=case_id)
                if meta.get('sourceBuildVerified') is not True:
                    limitations.add('sourceBuildVerified=false')
                if meta.get('processArtifactIdentityVerified') is not True:
                    limitations.add('processArtifactIdentityVerified=false')
                index = ref['index']
                if type(index) is not int or index < 0 or index >= len(rows):
                    raise ValueError('invalid recording index')
                row = rows[index]
                if row.get('id') != ref.get('id') or row.get('endpoint') != endpoint:
                    fail('RECORDED_CASE_IDENTITY_MISMATCH', sourceId=source_id, id=case_id)
                request_text, decoded_text = row['requestText'], row['decodedText']
                json.loads(request_text)
                decoded = json.loads(decoded_text)
                if measurement is not None and measurement_valid:
                    duration = decoded
                    for key in measurement['pointer'].strip('/').split('/'):
                        duration = duration.get(key) if isinstance(duration, dict) else None
                    if type(duration) not in (int, float) or not math.isfinite(duration) or duration < 0:
                        fail('MEASUREMENT_INVALID', sourceId=source_id, id=case_id)
                if sha256(request_text.encode('utf-8')) != row.get('requestSha256'):
                    fail('REQUEST_HASH_MISMATCH', sourceId=source_id, id=case_id)
                raw_response = base64.b64decode(row['rawBodyBase64'], validate=True)
                if sha256(raw_response) != row.get('rawBodySha256'):
                    fail('RAW_RESPONSE_HASH_MISMATCH', sourceId=source_id, id=case_id)
                if sha256(decoded_text.encode('utf-8')) != row.get('decodedSha256'):
                    fail('DECODED_RESPONSE_HASH_MISMATCH', sourceId=source_id, id=case_id)
                if type(row.get('httpStatus')) is not int or not 100 <= row['httpStatus'] <= 599:
                    fail('HTTP_STATUS_INVALID', sourceId=source_id, id=case_id)
                expected_cases.append({'sourceId': source_id, 'id': case_id,
                                       'requestSha256': row.get('requestSha256'),
                                       'referenceSha256': row.get('decodedSha256'),
                                       'comparisonSha256': sha256(json.dumps(comparison, sort_keys=True,
                                                        separators=(',', ':')).encode('utf-8'))})
            except (KeyError, ValueError, TypeError, OSError, IndexError) as error:
                fail('RECORDING_INVALID', sourceId=source_id, id=case_id, message=str(error))
        if set(required_scenarios) - observed_scenarios:
            fail('SCENARIO_COVERAGE_MISSING', sourceId=source_id,
                 scenarios=sorted(set(required_scenarios) - observed_scenarios))
        if len(issues) == entry_start and cases:
            recorded.add(source_id)
    for source_id in sorted(set(required) - seen):
        fail('SOURCE_COVERAGE_MISSING', sourceId=source_id)
    return {'ok': not issues, 'requiredSources': len(required), 'recordedSources': len(recorded),
            'verifiedSources': 0, 'expectedCases': expected_cases, 'issues': issues,
            'limitations': sorted(limitations)}


def audit_execution(coverage_result, report):
    result = dict(coverage_result)
    result['issues'] = list(result['issues'])
    expected = {(x['sourceId'], x['id']): x for x in result['expectedCases']}
    rows = report.get('cases', [])
    observed = {}
    valid = (coverage_result['ok'] and report.get('status') == 'passed'
             and report.get('complete') is True and report.get('inputSnapshot', {}).get('unchanged') is True)
    identity = report.get('candidateIdentity', {})
    valid = valid and identity.get('beforeVerified') is True and identity.get('afterVerified') is True
    for row in rows:
        key = (row.get('sourceId'), row.get('id'))
        if key in observed or key not in expected or row.get('status') != 'passed':
            valid = False
        elif any(row.get(field) != expected[key][field] for field in
                 ('requestSha256', 'referenceSha256', 'comparisonSha256')):
            valid = False
        observed[key] = row
    counts = report.get('counts', {})
    if (set(observed) != set(expected) or counts.get('collected') != len(expected)
            or counts.get('passed') != len(expected)
            or any(counts.get(key) != 0 for key in ('failed', 'skipped', 'todo', 'cancelled'))):
        valid = False
    if not valid:
        result['issues'].append({'code': 'EXECUTION_INCOMPLETE'})
    result['ok'] = not result['issues']
    result['verifiedSources'] = result['requiredSources'] if result['ok'] else 0
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--inventory', type=Path, default=ROOT / 'docs/verification/reference-backend-inventory.json')
    parser.add_argument('--coverage', type=Path, default=ROOT / 'docs/verification/reference-technique-coverage.json')
    parser.add_argument('--execution', type=Path)
    parser.add_argument('--json', type=Path)
    args = parser.parse_args()
    inventory = json.loads(args.inventory.read_text(encoding='utf-8'))
    coverage = json.loads(args.coverage.read_text(encoding='utf-8'))
    result = audit_coverage(inventory, coverage)
    if args.execution:
        result = audit_execution(result, json.loads(args.execution.read_text(encoding='utf-8')))
    if args.json:
        with args.json.open('x', encoding='utf-8', newline='') as output:
            json.dump(result, output, ensure_ascii=False, indent=2)
            output.write('\n')
    print(json.dumps({key: value for key, value in result.items() if key not in {'issues', 'expectedCases'}}, ensure_ascii=False))
    print('Issues:', len(result['issues']))
    raise SystemExit(0 if result['ok'] else 1)


if __name__ == '__main__':
    main()
