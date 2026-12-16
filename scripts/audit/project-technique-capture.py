"""Project two full, ordered original-service witnesses into release recordings."""

import argparse
from collections import defaultdict
from contextlib import ExitStack, contextmanager
import gzip
import hashlib
import importlib
import json
from pathlib import Path
import subprocess
import tempfile

active = importlib.import_module('replay-active-techniques')
historical = importlib.import_module('inspect-reference-recording-order')
formal = importlib.import_module('refresh-formal-technique-baseline')
source_order = importlib.import_module('capture-technique-source-order')
ROOT = active.ROOT
FIELDS = ('endpoint', 'startedUtc', 'finishedUtc', 'requestText', 'requestSha256', 'httpStatus',
          'responseHeaders', 'encrypted', 'rawBodyBase64', 'rawBodySha256', 'decodedText', 'decodedSha256')
CHUNK_BYTES = 96 << 20


def require(condition, message):
    if not condition:
        raise ValueError(message)


def file_sha(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def pin(path, sha):
    data = path.read_bytes()
    require(formal.digest(data) == sha, f'Input digest differs: {path}')
    return json.loads(gzip.decompress(data) if path.suffix == '.gz' else data)


def old_identities(flat, revision):
    """Read archived identities once per shard, retaining no response trees."""
    groups = defaultdict(dict)
    for index, (entry, case) in enumerate(flat):
        if 'recording' in case:
            ref = case['recording']
            groups[(ref['path'], ref['sha256'])].setdefault(ref['index'], []).append((index, entry, case))
    result = {}
    for (name, sha), wanted in groups.items():
        path = (ROOT / name).resolve(strict=True)
        require(path.is_relative_to(ROOT) and '.data' not in path.relative_to(ROOT).parts, 'Invalid seed shard path')
        require(file_sha(path) == sha, f'Seed shard digest differs: {name}')
        opener = gzip.open if path.suffix == '.gz' else open
        with opener(path, 'rt', encoding='utf8') as file:
            reader = historical.Recording(file)
            meta = reader.header()
            require(meta['referenceRevision'] == revision and meta['complete'] is True and meta['faults'] == 0,
                    f'Invalid seed shard provenance: {name}')
            for position in range(max(wanted) + 1):
                if position:
                    reader.punctuation(',')
                row = reader.value()
                for index, entry, case in wanted.get(position, ()):
                    require(row['id'] == case['recording']['id'] and row['endpoint'] == entry['referenceEndpoint']
                            and meta['source'] == entry['referenceKind']
                            and row['requestSha256'] == formal.digest(row['requestText'].encode())
                            and row['decodedSha256'] == formal.digest(row['decodedText'].encode())
                            and case.get('formalRequestSha256', row['requestSha256']) == row['requestSha256'],
                            f'Archived request identity differs at {index}')
                    result[index] = {key: row[key] for key in ('requestText', 'requestSha256', 'httpStatus',
                                     'decodedSha256', 'upstreamCase') if key in row}
    return result


def load_witnesses(directories, revision, seed_revision, seed_sha, total):
    raw = [(d / 'report.json').read_bytes() for d in directories]
    reports = list(map(json.loads, raw))
    formal.verify_original_runs(reports, {'referenceRevision': revision,
        'techniqueReplay': {'effectiveInputSha256': {'coverage': seed_sha}}}, total)
    for folder, report in zip(directories, reports, strict=True):
        require(report['seedRevision'] == seed_revision and report['retainAll'] is True
                and report['diagnostic'] is False and report['retainedResponses'] == total,
                'Full retained source witness required')
        require(report['javaWarmup']['completedBeforeRequests'] is True
                and report['javaWarmup']['ledger']['pid'] == report['identityBefore']['java']['pid'],
                'Unverified source warmup')
        for process in report['identityBefore'].values():
            require(process['port'] in report['released']['ports'] and process['pid'] in report['released']['pids']
                    and process['listeners'] == [{'address': '127.0.0.1', 'pid': process['pid'], 'port': process['port']}],
                    'Unverified original listener or cleanup')
        require(report['identityBefore']['python']['referencePythonProfile'] == source_order.PROFILE
                and report['identityBefore']['python']['sha256'] == report['snapshotBefore']['pythonExecutableSha256'],
                'Unverified Python source executable or launch profile')
        require(file_sha(folder / 'observations.jsonl') == report['observationsSha256'], 'Witness observations differ')
    for kind in ('java', 'python'):
        require(all(reports[0]['identityBefore'][kind][key] == reports[1]['identityBefore'][kind][key]
                    for key in ('executablePath', 'sha256')), 'Witness runtime executable differs')
    return reports, list(map(formal.digest, raw))


def read_case(folder, line, index, entry, case, seed):
    row = json.loads(line)
    expected = {'index': index, 'fullIndex': index, 'sourceId': entry['sourceId'], 'caseId': case['id'],
                'kind': entry['referenceKind'], 'endpoint': entry['referenceEndpoint'], 'recording': case.get('recording'),
                'requestSha256': seed['requestSha256'], 'archivedStatus': seed.get('httpStatus'),
                'archivedDecodedSha256': seed.get('decodedSha256')}
    require(all(row[key] == value for key, value in expected.items()), f'Witness order or request differs at {index}')
    response = formal.read_original(folder, row)
    require(response['requestText'] == seed['requestText'] and type(response['httpStatus']) is int
            and 100 <= response['httpStatus'] <= 599,
            f'Witness request bytes or status differ at {index}')
    require(all(row[key] == response[key] for key in ('kind', 'endpoint', 'encrypted', 'responseHeaders',
            'startedUtc', 'finishedUtc')), f'Witness response binding differs at {index}')
    result = {key: response[key] for key in FIELDS}
    if 'upstreamCase' in seed:
        result['upstreamCase'] = seed['upstreamCase']
    return result


@contextmanager
def comparator(source):
    with subprocess.Popen(['node', Path(__file__).with_name('lib') / 'project-technique-capture.mjs', source],
                          cwd=ROOT, stdin=subprocess.PIPE, stdout=subprocess.PIPE, encoding='utf8') as proc:
        def compare(left, right, policy, entry, encrypted_evidence):
            same = left['httpStatus'] == right['httpStatus'] and left['decodedSha256'] == right['decodedSha256']
            compare_json = not same or policy.get('measurement') or policy.get('sourceSets') or 'upstreamCase' in left
            if not compare_json and not encrypted_evidence:
                return {'strict': {'ok': True}, 'release': {'ok': True}}
            args = {'encryptedEvidence': encrypted_evidence}
            if compare_json:
                args.update(left={k: left[k] for k in ('httpStatus', 'decodedText')},
                            right={k: right[k] for k in ('httpStatus', 'decodedText')}, policy=policy,
                            route=entry['candidate']['endpoint'], endpoint=entry['referenceEndpoint'])
            if 'upstreamCase' in left:
                args['upstreamCase'] = left['upstreamCase']
            proc.stdin.write(json.dumps(args, ensure_ascii=False) + '\n')
            proc.stdin.flush()
            result = json.loads(proc.stdout.readline())
            require('error' not in result, result.get('error'))
            return result

        try:
            yield compare
        finally:
            proc.stdin.close()
        require(proc.wait() == 0, 'Witness comparison process failed')


def write_shard(staging, output, ordinal, rows, report, witnesses, provisional):
    kind = rows[0][0]['referenceKind']
    side = 'java' if kind == 'java-direct' else 'python'
    process = report['identityBefore'][side]
    runtime = {'process': process}
    if side == 'java':
        runtime['pairedPython'] = report['identityBefore']['python']
    snapshot = report['snapshotBefore']
    meta = {'complete': True, 'faults': 0, 'planned': len(rows), 'caseCount': len(rows),
            'sourceUnchanged': True, 'runtimeUnchanged': True, 'inputsUnchanged': True, 'source': kind,
            'sourceBuildVerified': side == 'python' or snapshot.get('javaSourceBuildVerified') is True,
            'processArtifactIdentityVerified': True, 'sourceHashes': {source['path']: source['sha256']
               for _, _, _, source in rows}, 'referenceRevision': report['referenceRevision'],
            'referenceRoot': report['checkout']['sourceRoot'], 'origin': f"http://127.0.0.1:{process['port']}",
            'runtimeIdentity': runtime, 'orderedSourceReports': witnesses, 'seedCoverageSha256': report['coverageSha256'],
            'startedUtc': report['startedUtc'], 'finishedUtc': report['finishedUtc'],
            'upstreamAssertions': {'passed': sum('upstreamCase' in data for _, _, data, _ in rows), 'failed': 0}}
    if provisional:
        meta['diagnostic'] = 'provisional-ordered-capture'
    name = f'techniques-{side}-{ordinal:03}.json.gz'
    path = staging / name
    with path.open('xb') as raw, gzip.GzipFile(filename='', fileobj=raw, mode='wb', compresslevel=2, mtime=0) as packed:
        packed.write(b'{"meta":' + formal.canonical(meta) + b',"cases":[')
        for index, (_, _, data, _) in enumerate(rows):
            if index:
                packed.write(b',')
            packed.write(formal.canonical(data))
        packed.write(b']}\n')
    sha = file_sha(path)
    for i, (_, case, data, _) in enumerate(rows):
        case.pop('requestText', None)
        case.pop('requestSha256', None)
        case['formalRequestSha256'] = data['requestSha256']
        case['recording'] = {'path': (output / name).relative_to(ROOT).as_posix(), 'sha256': sha,
                             'index': i, 'id': data['id']}


def project(args):
    output = args.output.resolve()
    require(output.is_relative_to(ROOT / 'target') and output != ROOT / 'target', 'Use a dedicated target output directory')
    coverage = pin(args.seed_coverage, args.seed_sha256)
    inventory = pin(args.inventory, args.inventory_sha256)
    flat = [(entry, case) for entry in coverage['entries'] for case in entry['cases']]
    expected = {r['id']: r for r in inventory['entries'] if active.audit.requires_technique_replay(r)}
    entries = {entry['sourceId'] for entry in coverage['entries']}
    require(len(entries) == len(coverage['entries']) and entries == expected.keys(),
            f'Reviewed coverage and live inventory differ: missing {sorted(expected.keys() - entries)}, '
            f'extra {sorted(entries - expected.keys())}')
    require(len(flat) == len({(entry['sourceId'], case['id']) for entry, case in flat}), 'Repeated source case')
    directories = [args.witness_first.resolve(), args.witness_second.resolve()]
    reports, hashes = load_witnesses(directories, args.revision, args.seed_revision, args.seed_sha256, len(flat))
    require(active.audit.same_reference_root(inventory['sourceRoot'], reports[0]['checkout']['sourceRoot']),
            'Inventory belongs to a different reference checkout')
    source = Path(inventory['sourceRoot'])
    active.inventory_tool.check_reference_revision(source, args.revision)
    anchors = {r['id']: r for r in active.inventory_tool.extract(source)}
    for key, row in expected.items():
        require(all(row[k] == anchors[key][k] for k in active.audit.ANCHORS), f'Target inventory anchor differs: {key}')
    archived = old_identities(flat, args.seed_revision)
    output.mkdir(parents=True, exist_ok=False)
    differences, archive_changes = [], []
    strict_passed = release_passed = exact_bytes = 0
    with tempfile.TemporaryDirectory(dir=output) as temp, ExitStack() as stack, comparator(source) as compare:
        staging = Path(temp)
        logs = [stack.enter_context((folder / 'observations.jsonl').open(encoding='utf8')) for folder in directories]
        rows, weight, ordinal = [], 0, 0
        for index, ((entry, case), one, two) in enumerate(zip(flat, *logs, strict=True)):
            seed = archived.get(index, case)
            a, b = [read_case(folder, line, index, entry, case, seed)
                    for folder, line in zip(directories, (one, two), strict=True)]
            encrypted = [str(folder / f'responses/{index:05}.json.gz') for folder, response in
                         zip(directories, (a, b), strict=True) if response['encrypted']]
            comparison = compare(a, b, case['comparison'], entry, encrypted)
            exact_bytes += a['httpStatus'] == b['httpStatus'] and a['decodedSha256'] == b['decodedSha256']
            strict_passed += comparison['strict']['ok']
            release_passed += comparison['release']['ok']
            if index in archived and (seed['httpStatus'], seed['decodedSha256']) != (a['httpStatus'], a['decodedSha256']):
                archive_changes.append({'fullIndex': index, 'sourceId': entry['sourceId'], 'caseId': case['id'],
                    'requestSha256': a['requestSha256'], 'oldStatus': seed['httpStatus'], 'newStatus': a['httpStatus'],
                    'oldDecodedSha256': seed['decodedSha256'], 'newDecodedSha256': a['decodedSha256']})
            if not comparison['strict']['ok'] or not comparison['release']['ok']:
                differences.append({'fullIndex': index, 'sourceId': entry['sourceId'], 'caseId': case['id'], **comparison})
            if rows and (weight >= CHUNK_BYTES or rows[0][0]['referenceKind'] != entry['referenceKind']):
                write_shard(staging, output, ordinal, rows, reports[0], hashes, args.allow_provisional)
                rows, weight, ordinal = [], 0, ordinal + 1
            a['id'] = entry['sourceId'] + '::' + case['id']
            rows.append((entry, case, a, expected[entry['sourceId']]['source']))
            weight += sum(len(a[key].encode('utf8')) for key in ('requestText', 'rawBodyBase64', 'decodedText'))
        if rows:
            write_shard(staging, output, ordinal, rows, reports[0], hashes, args.allow_provisional)
        published = release_passed == len(flat) or args.allow_provisional
        summary = {'schemaVersion': 1, 'referenceRevision': args.revision, 'seedRevision': args.seed_revision,
                   'seedCoverageSha256': args.seed_sha256, 'inventorySha256': args.inventory_sha256,
                   'sourceReportSha256': hashes, 'total': len(flat),
                   'strictPassed': strict_passed, 'exactDecodedBytesAndStatus': exact_bytes,
                   'releasePassed': release_passed, 'oldDecodedBytesOrStatusChanged': len(archive_changes),
                   'archiveChanges': archive_changes,
                   'newCases': len(flat) - len(archived), 'differences': differences, 'published': published,
                   'provisional': args.allow_provisional}
        if published:
            coverage['inventoryAnchorSha256'] = active.audit.inventory_anchor_sha256(inventory)
            data = active.encoded(coverage)
            summary['coverageSha256'] = formal.digest(data)
            for path in staging.iterdir():
                path.replace(output / path.name)
            raw_inventory = args.inventory.read_bytes()
            require(formal.digest(raw_inventory) == args.inventory_sha256, 'Target inventory changed during projection')
            (output / 'inventory.json').write_bytes(raw_inventory)
            (output / 'coverage.json').write_bytes(data)
        (output / 'comparison.json').write_bytes(active.encoded(summary))
    return summary


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ('seed-coverage', 'inventory', 'witness-first', 'witness-second', 'output'):
        parser.add_argument('--' + key, required=True, type=Path)
    for key in ('seed-sha256', 'seed-revision', 'inventory-sha256', 'revision'):
        parser.add_argument('--' + key, required=True)
    parser.add_argument('--allow-provisional', action='store_true', help='publish diagnostic-only recordings')
    try:
        result = project(parser.parse_args())
    except (OSError, KeyError, ValueError, TypeError, subprocess.SubprocessError) as error:
        parser.exit(1, f'Cannot project original technique capture: {error}\n')
    print(json.dumps({k: v for k, v in result.items() if k not in {'differences', 'archiveChanges'}}))
    return int(result['releasePassed'] != result['total'])


if __name__ == '__main__':
    raise SystemExit(main())
