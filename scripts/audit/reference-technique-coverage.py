"""Audit per-technique final HTTP evidence without promoting static inventory status.

Recording completeness and actual candidate execution are separate checks. A
source fixture, helper return, or successful test count cannot stand in for an
executed same-input comparison of the declared final endpoint.
"""
import argparse
import base64
from collections import Counter, defaultdict
import gzip
import hashlib
import importlib
import json
import math
from pathlib import Path, PurePosixPath, PureWindowsPath
import re
import subprocess
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[2]
ANCHORS = ('id', 'language', 'source', 'symbol', 'paths', 'mapping')
KINDS = {'java-direct': 'java', 'python-direct': 'python'}
SCENARIOS = {'default', 'nondefault', 'boundary', 'invalid'}
DYNAMIC_POINTERS = {'/meta/timingMs/total', '/Result/meta/timingMs/total',
                    '/calculatedAt', '/coreVersion'}
CASE_HASH_FIELDS = ('requestSha256', 'referenceSha256', 'comparisonSha256')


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


def same_reference_root(expected, recorded):
    if not isinstance(expected, str) or not isinstance(recorded, str):
        return False
    # Recordings keep their capture host's absolute path during an offline replay.
    path_type = PureWindowsPath if PureWindowsPath(expected).is_absolute() else PurePosixPath
    root = path_type(expected)
    return root.is_absolute() and '..' not in root.parts and root == path_type(recorded)


def requires_technique_replay(row):
    implementation = row.get('implementation', {})
    return (implementation.get('status') != 'out-of-scope'
            and implementation.get('replayMode') != 'stateful-http')


def ordered_prefix(entries, source_id, case_id):
    sources = [entry['sourceId'] for entry in entries]
    if len(sources) != len(set(sources)) or source_id not in sources:
        raise ValueError('Ordered diagnostic source is absent or ambiguous')
    index = sources.index(source_id)
    last = entries[index]
    ids = [item['id'] for item in last['cases']]
    if len(ids) != len(set(ids)) or case_id not in ids:
        raise ValueError('Ordered diagnostic case is absent or ambiguous')
    prefix = [*entries[:index], {**last, 'cases': last['cases'][:ids.index(case_id) + 1]}]
    metadata = {'sourceId': source_id, 'caseId': case_id,
                'count': sum(len(entry['cases']) for entry in prefix),
                'total': sum(len(entry['cases']) for entry in entries)}
    return prefix, metadata


def audit_coverage(inventory, coverage, read_file=read_workspace_file, *, source_ids=None, reference_revision=None,
                   through_case=None):
    issues, limitations, expected_cases = [], set(), []
    if reference_revision is not None and not re.fullmatch(r'(?:[0-9a-f]{40}|[0-9a-f]{64})', reference_revision):
        raise ValueError('Expected the full reference Git commit')

    def fail(code, **values):
        issues.append({'code': code, **values})

    sources = {row['id']: row for row in inventory['entries']}
    required = {key: row for key, row in sources.items() if requires_technique_replay(row)}
    if coverage.get('schemaVersion') != 1 or not isinstance(coverage.get('entries'), list):
        fail('COVERAGE_FORMAT_INVALID')
    if coverage.get('inventoryAnchorSha256') != inventory_anchor_sha256(inventory):
        fail('INVENTORY_ANCHOR_DRIFT')
    entries, prefix = coverage.get('entries', []), None
    if through_case is not None:
        if source_ids is not None:
            raise ValueError('A formal prefix cannot select other sources')
        entries, prefix = ordered_prefix(entries, *through_case)
        selection = [entry['sourceId'] for entry in entries]
    else:
        selection = None if source_ids is None else list(source_ids)
    selected = None if selection is None else set(selection)
    if selected is not None:
        if not selected or len(selection) != len(selected) or selected - required.keys():
            raise ValueError('Empty selection or unknown in-scope source IDs')
        required = {key: row for key, row in required.items() if key in selected}
    seen, recorded = set(), set()
    cache = {}
    for entry in entries:
        source_id = entry.get('sourceId')
        if selected is not None and source_id not in selected:
            continue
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
                if (kind == 'python-direct' and symbol == 'DianJiSrv.search' and endpoint == '/dianji/search'
                        and comparison.get('referencePointer') == comparison.get('candidatePointer') == ''):
                    measurement_valid = measurement == {'kind': 'dianji-search-elapsed-ms', 'pointer': '/elapsedMs'}
            source_sets = comparison.get('sourceSets')
            source_sets_valid = ('sourceSets' not in comparison or
                                 (source_sets == 'predict-dice-v1' and endpoint == '/predict/dice'
                                  and source.get('symbol') == {'python-direct': 'PredictSrv.dice',
                                                               'java-direct': 'PredictiveController.dice'}.get(kind)))
            if (comparison.get('mode') != 'full-json' or comparison.get('numericPolicy') != 'exact'
                    or not source_sets_valid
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
                    # Complete raw/decoded ACG shards are large. Keep the
                    # current shard without retaining all previous JSON trees.
                    cache.clear()
                    raw = read_file(filename)
                    content = gzip.decompress(raw) if filename.endswith('.gz') else raw
                    cache[filename] = (sha256(raw), json.loads(content))
                file_hash, data = cache[filename]
                if file_hash != expected_hash:
                    fail('RECORDING_HASH_MISMATCH', sourceId=source_id, id=case_id)
                    continue
                meta, rows = data['meta'], data['cases']
                if not same_reference_root(inventory.get('sourceRoot'), meta.get('referenceRoot')):
                    fail('REFERENCE_ROOT_MISMATCH', sourceId=source_id, id=case_id)
                if meta.get('diagnostic'):
                    fail('DIAGNOSTIC_RECORDING_NOT_BASELINE', sourceId=source_id, id=case_id)
                origin = urlparse(meta.get('origin', ''))
                if (meta.get('complete') is not True or meta.get('faults') != 0
                        or meta.get('sourceUnchanged') is not True or meta.get('runtimeUnchanged') is not True
                        or meta.get('inputsUnchanged') is not True or meta.get('planned') != len(rows)
                        or meta.get('caseCount') != len(rows) or not rows
                        or origin.scheme != 'http' or origin.hostname not in {'127.0.0.1', '::1'}
                        or not origin.port or origin.username or origin.password
                        or not meta.get('runtimeJarCandidates', meta.get('runtimeIdentity'))):
                    fail('RECORDING_INCOMPLETE', sourceId=source_id, id=case_id)
                if reference_revision is not None and meta.get('referenceRevision') != reference_revision:
                    fail('REFERENCE_REVISION_MISMATCH', sourceId=source_id, id=case_id,
                         observed=meta.get('referenceRevision'))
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
                if 'formalRequestSha256' in item and item['formalRequestSha256'] != row.get('requestSha256'):
                    fail('FORMAL_REQUEST_HASH_MISMATCH', sourceId=source_id, id=case_id)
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
                expected_case = {'sourceId': source_id, 'id': case_id,
                                 'requestSha256': row.get('requestSha256'),
                                 'referenceSha256': row.get('decodedSha256'),
                                 'candidateRoute': entry.get('candidate'),
                                 'comparisonSha256': sha256(json.dumps(comparison, sort_keys=True,
                                                       separators=(',', ':')).encode('utf-8'))}
                if 'upstreamCase' in row:
                    upstream = row['upstreamCase']
                    if (not isinstance(upstream, dict) or not isinstance(upstream.get('test'), str)
                            or not upstream['test']):
                        fail('UPSTREAM_CASE_INVALID', sourceId=source_id, id=case_id)
                    else:
                        expected_case['upstreamTest'] = upstream['test']
                expected_cases.append(expected_case)
            except (KeyError, ValueError, TypeError, OSError, IndexError) as error:
                fail('RECORDING_INVALID', sourceId=source_id, id=case_id, message=str(error))
        if (prefix is None or source_id != prefix['sourceId']) and set(required_scenarios) - observed_scenarios:
            fail('SCENARIO_COVERAGE_MISSING', sourceId=source_id,
                 scenarios=sorted(set(required_scenarios) - observed_scenarios))
        if len(issues) == entry_start and cases:
            recorded.add(source_id)
    for source_id in sorted(set(required) - seen):
        fail('SOURCE_COVERAGE_MISSING', sourceId=source_id)
    return {'ok': not issues, 'requiredSources': len(required), 'recordedSources': len(recorded),
            'verifiedSources': 0, 'expectedCases': expected_cases, 'issues': issues,
            'limitations': sorted(limitations),
            **({'orderedPrefix': prefix} if prefix is not None else {}),
            **({'selection': selection} if selection is not None else {}),
            **({'referenceRevision': reference_revision} if reference_revision is not None else {})}


def matches_case(expected, observed):
    if any(observed.get(field) != expected[field] for field in CASE_HASH_FIELDS):
        return False
    test = expected.get('upstreamTest')
    return test is None or (observed.get('upstreamTest') == test
                            and observed.get('referenceAssertion') == {'status': 'passed'})


def audit_execution(coverage_result, report):
    result = dict(coverage_result)
    result['issues'] = list(result['issues'])
    expected = {(x['sourceId'], x['id']): x for x in result['expectedCases']}
    rows = report.get('cases', [])
    observed = {}
    selection = coverage_result.get('selection')
    revision = coverage_result.get('referenceRevision')
    valid = (coverage_result['ok'] and report.get('status') == 'passed'
             and report.get('selection') == selection
             and (revision is None or report.get('referenceRevision') == revision)
             and report.get('complete') is True and report.get('inputSnapshot', {}).get('unchanged') is True)
    identity = report.get('candidateIdentity', {})
    valid = valid and identity.get('beforeVerified') is True and identity.get('afterVerified') is True
    for row in rows:
        key = (row.get('sourceId'), row.get('id'))
        if key in observed or key not in expected or row.get('status') != 'passed':
            valid = False
        elif not matches_case(expected[key], row):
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


def workflow_gate(report, revision, candidate_sha):
    gates = [gate for gate in report.get('gates', []) if gate.get('id') == 'reference-techniques']
    if (len(gates) != 1 or report.get('collection', {}).get('ok') is not True
            or report.get('inputSnapshot', {}).get('unchanged') is not True):
        return None
    gate = gates[0]
    if gate.get('complete') is not True:
        return None
    return completed_replay_gate(gate, revision, candidate_sha)


def completed_replay_gate(gate, revision, candidate_sha):
    """Validate a finished raw replay with its own input and process snapshots."""
    if ('orderedPrefix' in gate or gate.get('referenceRevision') != revision or gate.get('complete', True) is not True
            or gate.get('diagnostics') != [] or gate.get('inputSnapshot', {}).get('unchanged') is not True):
        return None
    for flag in ('beforeVerified', 'afterVerified'):
        if gate.get('candidateIdentity', {}).get(flag) is not True:
            return None
    for key in ('identityBefore', 'identityAfter'):
        identity = gate.get(key, {})
        if identity.get('ok') is not True or identity.get('observed', {}).get('sha256') != candidate_sha:
            return None
    rows, counts = gate.get('cases', []), gate.get('counts', {})
    statuses = Counter(row.get('status') for row in rows)
    if (not rows or statuses.keys() - {'passed', 'failed'} or counts.get('collected') != len(rows)
            or any(counts.get(k) != statuses[k] for k in ('passed', 'failed', 'skipped', 'todo', 'cancelled'))
            or gate.get('status') != ('failed' if statuses['failed'] else 'passed')):
        return None
    return gate


def pinned_workflow_routes(gate, read_file):
    """Read the exact scoped coverage file that the replay gate audited."""
    snapshot = gate['inputSnapshot']
    before = snapshot['before']
    if not before or before != snapshot['after']:
        raise ValueError('Replay input snapshots do not agree')
    process = gate['process']
    command = process['command']
    if command.count('--coverage') != 1:
        raise ValueError('Expected one coverage input in the gate command')
    argument = command[command.index('--coverage') + 1]
    path_class = PureWindowsPath if PureWindowsPath(argument).drive else PurePosixPath
    path = path_class(argument).relative_to(path_class(process['cwd']))
    if not path.parts or '..' in path.parts:
        raise ValueError('Coverage path escapes the recorded workspace')
    relative = path.as_posix()
    raw = read_file(relative)
    if sha256(raw) != before.get(relative):
        raise ValueError('Replay coverage file does not match its input snapshot')
    entries = json.loads(raw)['entries']
    routes = {entry['sourceId']: entry['candidate'] for entry in entries}
    if len(routes) != len(entries):
        raise ValueError('Replay coverage contains duplicate source IDs')
    return routes


def audit_workflow_executions(coverage_result, reports, candidate_sha, read_file=read_workspace_file):
    """Unite executed shards when every case binds to one audited reference and candidate."""
    revision = coverage_result.get('referenceRevision')
    if not revision or not re.fullmatch(r'[0-9a-f]{64}', candidate_sha or ''):
        raise ValueError('A pinned reference revision and candidate executable SHA-256 are required')
    result = {**coverage_result, 'issues': list(coverage_result['issues'])}
    expected = {(case['sourceId'], case['id']): case for case in coverage_result['expectedCases']}
    expected_by_source = defaultdict(set)
    for source, case in expected:
        expected_by_source[source].add(case)
    observed, passed_by_source = {}, defaultdict(set)
    for index, report in enumerate(reports, 1):
        try:
            gate = workflow_gate(report, revision, candidate_sha)
            if gate is None:
                raise ValueError('Gate did not complete with verified inputs, identity and counts')
            routes = pinned_workflow_routes(gate, read_file)
        except (AttributeError, IndexError, KeyError, OSError, TypeError, ValueError) as error:
            result['issues'].append({'code': 'EXECUTION_BATCH_INVALID', 'batch': index, 'message': str(error)})
            continue
        result['limitations'] = sorted(set(result['limitations']) | set(gate.get('limitations', [])))
        selection = gate.get('selection')
        observed_sources = {row.get('sourceId') for row in gate['cases']}
        if selection is not None and (not isinstance(selection, list) or len(selection) != len(observed_sources)
                                      or set(selection) != observed_sources):
            result['issues'].append({'code': 'EXECUTION_BATCH_INVALID', 'batch': index})
            continue
        for row in gate['cases']:
            key = (row.get('sourceId'), row.get('id'))
            case = expected.get(key)
            if case is None or routes.get(key[0]) != case['candidateRoute'] or not matches_case(case, row):
                result['issues'].append({'code': 'EXECUTION_CASE_MISMATCH', 'sourceId': key[0], 'id': key[1], 'batch': index})
            elif key in observed:
                result['issues'].append({'code': 'EXECUTION_CASE_DUPLICATE', 'sourceId': key[0], 'id': key[1], 'batch': index})
            else:
                observed[key] = row['status']
                if row['status'] == 'passed':
                    passed_by_source[key[0]].add(key[1])
                elif row.get('error'):
                    result['issues'].append({'code': 'EXECUTION_CASE_ERROR', 'sourceId': key[0], 'id': key[1],
                                             'batch': index, 'error': row['error']})
                else:
                    result['issues'].append({'code': 'EXECUTION_DIFFERENCES', 'sourceId': key[0], 'id': key[1],
                                             'batch': index, 'differenceFields': len(row.get('differences', []))})
    for source, case in sorted(expected.keys() - observed.keys()):
        result['issues'].append({'code': 'EXECUTION_CASE_MISSING', 'sourceId': source, 'id': case})
    statuses = Counter(observed.values())
    result['executionCounts'] = {'expected': len(expected), 'observed': len(observed),
                                 'passed': statuses['passed'], 'failed': statuses['failed']}
    result['candidateSha256'] = candidate_sha
    result['ok'] = not result['issues']
    trustworthy = not any(item['code'] not in {'EXECUTION_DIFFERENCES', 'EXECUTION_CASE_MISSING'} for item in result['issues'])
    result['verifiedSources'] = (sum(passed_by_source[key] == cases for key, cases in expected_by_source.items())
                                 if trustworthy else 0)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--inventory', type=Path, default=ROOT / 'docs/verification/reference-backend-inventory.json')
    parser.add_argument('--coverage', type=Path, default=ROOT / 'docs/verification/reference-technique-coverage.json')
    execution = parser.add_mutually_exclusive_group()
    execution.add_argument('--execution', type=Path)
    execution.add_argument('--workflow-execution', type=Path, action='append',
                           help='combine complete reference-techniques passes or failures from workflow summaries')
    parser.add_argument('--candidate-sha256', help='same candidate executable hash across all workflow summaries')
    scope = parser.add_mutually_exclusive_group()
    scope.add_argument('--source-id', action='append', help='diagnostic replay for an exact source ID')
    scope.add_argument('--through-case', nargs=2, metavar=('SOURCE_ID', 'CASE_ID'), help='audit the preceding recorded cases')
    parser.add_argument('--reference-revision', help='require all recordings to match this full Git commit')
    reference = parser.add_mutually_exclusive_group()
    reference.add_argument('--check-reference-checkout', action='store_true', help='compare the active release to the local reference when available')
    reference.add_argument('--check-recorded-reference', action='store_true', help='verify recorded source anchors in the designated reference Git tree')
    parser.add_argument('--json', type=Path)
    args = parser.parse_args()
    if args.through_case and (args.execution or args.workflow_execution):
        parser.error('A formal prefix only audits the selected input sequence')
    if args.workflow_execution and (not args.reference_revision
                                    or not re.fullmatch(r'[0-9a-f]{64}', args.candidate_sha256 or '')):
        parser.error('--workflow-execution requires --reference-revision and --candidate-sha256')
    inventory = json.loads(args.inventory.read_text(encoding='utf-8'))
    coverage = json.loads(args.coverage.read_text(encoding='utf-8'))
    result = audit_coverage(inventory, coverage, source_ids=args.source_id, reference_revision=args.reference_revision,
                            through_case=args.through_case)
    if args.check_recorded_reference:
        source = importlib.import_module('reference-backend-inventory')
        try:
            result['referenceRecording'] = source.check_recorded_reference(
                inventory, args.reference_revision or '', source_ids={entry['sourceId'] for entry in coverage['entries']})
        except (KeyError, TypeError, OSError, ValueError, subprocess.SubprocessError) as error:
            result['ok'] = False
            result['issues'].append({'code': 'RECORDED_REFERENCE_MISMATCH', 'detail': str(error)})
    if args.check_reference_checkout:
        source = importlib.import_module('reference-backend-inventory')
        if source.REFERENCE_CHECKOUT.exists():
            try:
                result['referenceCheckout'] = source.check_reference_revision(
                    Path(inventory['sourceRoot']), args.reference_revision or '')
            except (KeyError, TypeError, OSError, ValueError, subprocess.SubprocessError) as error:
                result['ok'] = False
                result['issues'].append({'code': 'REFERENCE_CHECKOUT_MISMATCH', 'detail': str(error)})
        else:
            result['limitations'].append('referenceCheckoutUnavailable')
    if args.execution:
        result = audit_execution(result, json.loads(args.execution.read_text(encoding='utf-8')))
    if args.workflow_execution:
        reports, evidence = [], []
        for file in args.workflow_execution:
            raw = file.read_bytes()
            reports.append(json.loads(raw))
            evidence.append({'path': str(file), 'sha256': sha256(raw)})
        result = audit_workflow_executions(result, reports, args.candidate_sha256)
        result['workflowReports'] = evidence
    if args.json:
        with args.json.open('x', encoding='utf-8', newline='') as output:
            json.dump(result, output, ensure_ascii=False, indent=2)
            output.write('\n')
    print(json.dumps({key: value for key, value in result.items()
                      if key not in {'issues', 'expectedCases', 'workflowReports'}}, ensure_ascii=False))
    print('Issues:', len(result['issues']))
    raise SystemExit(0 if result['ok'] else 1)


if __name__ == '__main__':
    main()
