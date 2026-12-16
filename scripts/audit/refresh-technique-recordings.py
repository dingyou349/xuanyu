"""Re-record reviewed Python and Java HTTP cases at a pinned upstream source revision."""
import argparse
import base64
from datetime import datetime
import gzip
from hashlib import file_digest
import importlib.util
import json
from pathlib import Path
import re
import subprocess
import tempfile
from urllib.parse import urlsplit
import zlib


def sibling(name):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(name + '.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


audit = sibling('reference-technique-coverage')
catalogue = sibling('reference-backend-inventory')
upstream = sibling('import-reference-test-cases')
ROOT = audit.ROOT
sha256 = audit.sha256
DIRECT_KINDS = {'python-direct', 'java-direct'}
JAVA_PROTOCOL = {'astrostudyui/src/utils/constants.js', 'astrostudyui/src/utils/rsahelper.js'}
JAVA_CLASSES = Path('rt/bundle/astrostudyboot-exploded/BOOT-INF/horosa-classes.jar')
SHA256 = re.compile(r'[0-9a-f]{64}')


def selected_entries(coverage, source_ids):
    if not source_ids or len(source_ids) != len(set(source_ids)):
        raise ValueError('Select at least one unique source ID')
    entries = {entry['sourceId']: entry for entry in coverage['entries']}
    if any(key not in entries or entries[key]['referenceKind'] not in DIRECT_KINDS for key in source_ids):
        raise ValueError('Refresh requires audited direct source entries')
    selected = [entries[key] for key in source_ids]
    if len({entry['referenceKind'] for entry in selected}) != 1:
        raise ValueError('Select one reference kind per recording')
    return selected


def archived_rows(entries, read_file):
    current_path, rows, current_hash = None, None, None
    for entry in entries:
        for item in entry['cases']:
            ref = item['recording']
            filename = ref['path']
            if filename != current_path:
                file_bytes = read_file(filename)
                current_hash = sha256(file_bytes)
                rows = json.loads(gzip.decompress(file_bytes) if filename.endswith('.gz') else file_bytes)['cases']
                current_path = filename
            old = rows[ref['index']]
            if current_hash != ref['sha256'] or old['id'] != ref['id'] or old['endpoint'] != entry['referenceEndpoint']:
                raise ValueError('Reviewed request changed during plan creation: ' + item['id'])
            yield entry, item, old


def reviewed_cases(inventory, coverage, source_ids, read_file=audit.read_workspace_file):
    entries = selected_entries(coverage, source_ids)
    result = audit.audit_coverage(inventory, coverage, read_file, source_ids=source_ids)
    if not result['ok']:
        raise ValueError('Baseline audit failed: ' + json.dumps(result['issues'][:6], ensure_ascii=False))
    cases, hashes = [], {}
    for entry, item, old in archived_rows(entries, read_file):
        source_id, case_id = entry['sourceId'], item['id']
        ref = item['recording']
        hashes[ref['path']] = ref['sha256']
        case = {'id': f'{source_id}::{case_id}', 'sourceId': source_id, 'caseId': case_id,
                'endpoint': entry['referenceEndpoint'], 'requestText': old['requestText']}
        if 'upstreamCase' in old:
            case['upstreamCase'] = old['upstreamCase']
        cases.append(case)
    return cases, hashes


def reference_context(source_root, revision, runtime_project, source_only, runtime_files):
    def git(*args):
        return subprocess.check_output(['git', '-C', str(source_root), *args], timeout=30)

    repo = Path(git('rev-parse', '--show-toplevel').decode('utf-8').strip()).resolve()
    commit = git('rev-parse', '--verify', '--end-of-options', revision + '^{commit}').decode().strip()
    prefix = source_root.relative_to(repo)
    hashes = {}
    runtime_hashes = {}
    for name in sorted(runtime_files | source_only):
        relative = Path(name)
        working = (source_root / relative).resolve(strict=True)
        if relative.is_absolute() or not working.is_relative_to(source_root) or '..' in relative.parts:
            raise ValueError('Source path must be within the reference checkout: ' + name)
        raw = working.read_bytes()
        tagged = git('show', commit + ':' + (prefix / relative).as_posix()).replace(b'\r\n', b'\n')
        if raw.replace(b'\r\n', b'\n') != tagged:
            raise ValueError('Reference checkout differs from the selected revision: ' + name)
        if name in runtime_files:
            installed = (runtime_project / relative).resolve(strict=True)
            if not installed.is_relative_to(runtime_project):
                raise ValueError('Runtime source is outside the pinned project: ' + name)
            runtime_bytes = installed.read_bytes()
            if runtime_bytes.replace(b'\r\n', b'\n') != tagged:
                raise ValueError('Runtime source differs from the selected revision: ' + name)
            runtime_hashes[str(installed)] = sha256(runtime_bytes)
        hashes[name] = sha256(raw)
    return commit, hashes, runtime_hashes


def read_baselines(args):
    inventory = args.inventory.read_bytes()
    coverage = args.coverage.read_bytes()
    return inventory, coverage


def java_runtime_binding(runtime_project, java_identity, python_identity):
    runtime = runtime_project.parent
    for name, identity, executable in (
        ('Java', java_identity, 'rt/java/bin/java.exe'),
        ('Python', python_identity, 'rt/python/python.exe'),
    ):
        if Path(identity['executablePath']).resolve(strict=True) != (runtime / executable).resolve(strict=True):
            raise ValueError(f'{name} identity executable does not belong to the pinned runtime')
    port = python_identity['port']
    if type(port) is not int or not 1 <= port <= 65535 or port == java_identity['port']:
        raise ValueError('Java and Python must use distinct reference ports')
    classes = (runtime / JAVA_CLASSES).resolve(strict=True)
    libraries = sorted((classes.parent / 'lib').glob('*.jar'))
    if not classes.is_file() or not libraries:
        raise ValueError('Reference Java classpath is incomplete')
    return {'classes': str(classes), 'pythonOrigin': f'http://127.0.0.1:{port}',
            'pythonIdentity': python_identity}, [str(file) for file in [classes, *libraries]]


def build_record_plan(args):
    inventory_bytes, coverage_bytes = read_baselines(args)
    inventory, coverage = json.loads(inventory_bytes), json.loads(coverage_bytes)
    entries = selected_entries(coverage, args.source_id)
    reference_kind = entries[0]['referenceKind']
    identity = json.loads(args.identity.read_bytes())
    origin = urlsplit(args.origin)
    if origin.port != identity['port']:
        raise ValueError('Reference origin and identity use different ports')
    if reference_kind == 'java-direct' and args.python_identity is None:
        raise ValueError('Java refresh requires --python-identity for the paired Python process')
    if reference_kind == 'python-direct' and (args.python_identity is not None or args.extra_java_source):
        raise ValueError('Use --python-identity and --extra-java-source only for Java refresh')
    java_proof = getattr(args, 'java_package', None)
    if java_proof is not None and reference_kind != 'java-direct':
        raise ValueError('Java package evidence requires a signed Java plan')
    cases, hashes = reviewed_cases(inventory, coverage, args.source_id)
    source_root = args.source_root.resolve(strict=True)
    current = {row['id']: row for row in catalogue.extract(source_root)}
    if missing := set(args.source_id) - current.keys():
        raise ValueError('Selected source was removed or renamed: ' + ', '.join(sorted(missing)))
    anchors = [{key: current[source_id][key] for key in catalogue.ANCHORS} for source_id in args.source_id]
    runtime_project = args.runtime_project.resolve(strict=True)
    declarations = {row['source']['path'] for row in anchors}
    source_only = set(args.extra_test)
    runtime_files = set(args.extra_source)
    if reference_kind == 'java-direct':
        source_only |= declarations | JAVA_PROTOCOL | set(args.extra_java_source)
    else:
        runtime_files |= declarations
    commit, source_hashes, runtime_hashes = reference_context(source_root, args.revision,
        runtime_project, source_only, runtime_files)
    java_runtime = {}
    if reference_kind == 'java-direct':
        binding, jars = java_runtime_binding(runtime_project, identity, json.loads(args.python_identity.read_bytes()))
        java_runtime['javaRuntime'] = binding
        if java_proof:
            if not java_proof.resolve(strict=True).is_relative_to(ROOT / 'target/workspace-test-artifacts'):
                raise ValueError('Keep the Java audit report in the workspace test artifacts')
            binding['packageEvidence'] = {'path': upstream.workspace_path(ROOT, java_proof),
                                          'sha256': sha256(java_proof.read_bytes())}
        for name in jars:
            with Path(name).open('rb') as artifact:
                runtime_hashes[name] = file_digest(artifact, 'sha256').hexdigest()
    for path in args.runtime_artifact:
        artifact = path.resolve(strict=True)
        if not artifact.is_relative_to(runtime_project.parent):
            raise ValueError('Extra runtime artifact is outside the pinned runtime: ' + str(path))
        with artifact.open('rb') as data:
            runtime_hashes[str(artifact)] = file_digest(data, 'sha256').hexdigest()
    refs = {
        upstream.workspace_path(ROOT, args.inventory): sha256(inventory_bytes),
        upstream.workspace_path(ROOT, args.coverage): sha256(coverage_bytes),
        **hashes,
    }
    return {
        'version': 1, 'referenceKind': reference_kind, 'referenceRoot': str(source_root),
        'referenceRevision': commit, 'sourcePaths': list(source_hashes), 'sourceInputHashes': source_hashes,
        'runtimeArtifacts': list(runtime_hashes), 'runtimeArtifactHashes': runtime_hashes,
        'runtimeIdentity': identity, **java_runtime,
        'origin': args.origin, 'inputHashes': refs, 'cases': cases,
        'refresh': {'inventorySha256': sha256(inventory_bytes), 'coverageSha256': sha256(coverage_bytes), 'anchors': anchors,
                    **({'orderedSession': True} if getattr(args, 'ordered_session', False) else {})},
    }


def repeat_cases_plan(plan, case_ids, read_file=audit.read_workspace_file):
    refresh, hashes = plan.get('refresh'), plan.get('inputHashes')
    if plan.get('version') != 1 or not isinstance(refresh, dict) or not isinstance(hashes, dict):
        raise ValueError('A complete reviewed refresh plan is required for a diagnostic sequence')
    if not case_ids or len(case_ids) > 64:
        raise ValueError('Select 1 to 64 reviewed cases for the diagnostic sequence')
    selected = []
    for case_id in case_ids:
        matches = [row for row in plan['cases'] if row['id'] == case_id or row['caseId'] == case_id]
        if len(matches) != 1:
            raise ValueError('Reference case is unknown or ambiguous: ' + case_id)
        selected.append(matches[0])

    def baseline(key):
        expected = refresh.get(key)
        paths = [path for path, digest in hashes.items() if digest == expected]
        if len(paths) != 1:
            raise ValueError('Refresh plan must bind one reviewed input for ' + key)
        raw = read_file(paths[0])
        if sha256(raw) != expected:
            raise ValueError('Reviewed baseline file changed: ' + paths[0])
        return json.loads(raw)

    inventory = baseline('inventorySha256')
    coverage = baseline('coverageSha256')
    sources = list(dict.fromkeys(row['sourceId'] for row in selected))
    if selected_entries(coverage, sources)[0]['referenceKind'] != plan.get('referenceKind'):
        raise ValueError('Repeat plan transport differs from audited coverage')
    reviewed, archives = reviewed_cases(inventory, coverage, sources, read_file)
    if any(hashes.get(path) != digest for path, digest in archives.items()):
        raise ValueError('Refresh plan must bind the audited recording files')
    by_id = {row['id']: row for row in reviewed}
    for row in selected:
        if by_id.get(row['id']) != row:
            raise ValueError('Repeat case differs from audited input: ' + row['id'])
    return {'version': 1, 'diagnostic': 'repeated-reference-requests', 'caseIds': [row['id'] for row in selected]}


def build_repeat_plan(args):
    raw = args.record_plan.read_bytes()
    plan = json.loads(raw)
    result = repeat_cases_plan(plan, args.case)
    plan_path = upstream.workspace_path(ROOT, args.record_plan)
    return {**result, 'recordPlan': plan_path, 'recordPlanSha256': sha256(raw)}


def reviewed_worker_recordings(release, receipts, read_file, *, profile='Fast:Observe:KeepSwiss'):
    """Bind every request, response, route and source case before composing recordings."""
    if release.get('version') != 1 or not receipts:
        raise ValueError('A reviewed release with worker recordings is required')

    def pinned(path, digest):
        raw = read_file(path)
        if sha256(raw) != digest:
            raise ValueError(f'Reference evidence checksum mismatch: {path}')
        return raw

    default_coverage = {'path': release['coverage'], 'sha256': release['coverageSha256']}
    catalogues = {}
    for name, receipt in receipts.items():
        anchor = receipt.get('fullCoverage', default_coverage)
        key = (anchor['path'], anchor['sha256'])
        if key not in catalogues:
            coverage = json.loads(pinned(*key))
            catalogues[key] = {entry['sourceId']: entry for entry in coverage['entries']}
        sources = catalogues[key]
        capture = json.loads(gzip.decompress(pinned(receipt['path'], receipt['sha256'])))
        meta = capture['meta']
        kind = meta['source']
        worker = meta['runtimeIdentity']['pairedPython' if kind == 'java-direct' else 'process']
        rows = capture['cases']
        if (kind not in DIRECT_KINDS or meta['referenceRevision'] != release['referenceRevision']
                or meta['diagnostic'] != 'repeated-reference-requests'
                or worker['referencePythonProfile'] != profile
                or not all(meta.get(k) is True for k in ('complete', 'sourceUnchanged', 'runtimeUnchanged', 'inputsUnchanged'))
                or meta['faults'] != 0 or not rows or len(rows) != meta['caseCount'] or len(rows) != meta['planned']
                or meta.get('upstreamAssertions') != {'passed': sum('upstreamCase' in r for r in rows), 'failed': 0}):
            raise ValueError(f'Incomplete or incompatible worker recording: {name}')
        if 'fullCoverage' in receipt:
            reviewed_order = [(src, c['id']) for src, entry in sources.items() for c in entry['cases']]
            if [(r['sourceId'], r['caseId']) for r in rows] != reviewed_order:
                raise ValueError(f'Worker sequence differs from the full reviewed catalogue: {name}')
        entries = [sources[src] for src in dict.fromkeys(r['sourceId'] for r in rows)]
        inputs = {(entry['sourceId'], item['id']): (original['requestText'], original.get('upstreamCase'))
                  for entry, item, original in archived_rows(entries, read_file)}
        cases = []
        for i, row in enumerate(rows, 1):
            src = sources[row['sourceId']]
            reviewed = [c for c in src['cases'] if c['id'] == row['caseId']]
            if inputs.get((row['sourceId'], row['caseId'])) != (row['requestText'], row.get('upstreamCase')):
                raise ValueError(f'Worker input differs from the reviewed request: {name}/{row["id"]}')
            if (len(reviewed) != 1 or src['referenceKind'] != kind or src['referenceEndpoint'] != row['endpoint']
                    or src['candidate']['adapter'] != 'native-endpoint' or row['id'] != f"{i:02}/{row['caseId']}"
                    or row.get('recordingError') or row.get('upstreamAssertionError')
                    or any(sha256(row[key + 'Text'].encode()) != row[key + 'Sha256'] for key in ('request', 'decoded'))):
                raise ValueError(f'Unbound request or response in {name}: {row["id"]}')
            cases.append({**{k: row[k] for k in ('id', 'sourceId', 'caseId', 'endpoint', 'httpStatus',
                                                  'requestText', 'requestSha256', 'decodedText', 'decodedSha256')},
                          'route': src['candidate']['endpoint'], 'comparison': reviewed[0]['comparison']})
            if 'upstreamCase' in row:
                cases[-1]['upstreamCase'] = row['upstreamCase']
        meta_keys = ('referenceRevision', 'source', 'complete', 'faults', 'sourceUnchanged', 'runtimeUnchanged',
                     'inputsUnchanged', 'planned', 'caseCount', 'diagnostic', 'sourceBuildVerified',
                     'processArtifactIdentityVerified', 'upstreamAssertions')
        yield name, {'sha256': receipt['sha256'], 'coverageSha256': anchor['sha256'],
                     'meta': {k: meta[k] for k in meta_keys}, 'cases': cases}, meta


def paired_worker_identity(python, java):
    """Check the captured Python process forwarded to by Java, including its launch configuration."""
    if (python.get('source'), java.get('source')) != ('python-direct', 'java-direct'):
        raise ValueError('Expected a Python capture followed by a Java capture')
    python_runtime, java_runtime = python.get('runtimeIdentity'), java.get('runtimeIdentity')
    if not isinstance(python_runtime, dict) or not isinstance(java_runtime, dict):
        raise ValueError('Missing Python or Java runtime identity')
    worker = python_runtime.get('process')
    paired = java_runtime.get('pairedPython')
    if not isinstance(worker, dict) or worker != paired:
        raise ValueError('Captures must share the same Python process and launch configuration')
    pid, port, ticks = worker.get('pid'), worker.get('port'), worker.get('startTicks')
    if (type(pid) is not int or pid <= 0 or type(port) is not int or not 0 < port < 65536
            or not isinstance(ticks, str) or not re.fullmatch(r'[1-9][0-9]*', ticks)
            or not all(isinstance(worker.get(k), str) and worker[k].strip()
                       for k in ('referencePythonProject', 'executablePath'))
            or not all(isinstance(worker.get(k), str) and re.fullmatch(r'[0-9a-f]{64}', worker[k])
                       for k in ('sha256', 'pythonBootstrapSha256', 'pythonLaunchSha256'))
            or worker.get('referencePythonProfile') != 'Fast:Observe:KeepSwiss'
            or worker.get('listeners') != [{'address': '127.0.0.1', 'port': port, 'pid': pid}]):
        raise ValueError('Incomplete or incompatible Python worker identity')
    times = []
    for meta in (python, java):
        for field in ('startedUtc', 'finishedUtc'):
            value = meta.get(field)
            if not isinstance(value, str) or not value.endswith('Z'):
                raise ValueError(f'Missing capture UTC timestamp: {field}')
            times.append(datetime.fromisoformat(value[:-1] + '+00:00'))
    if times != sorted(times):
        raise ValueError('Paired capture windows are reversed or overlap')
    return sha256(json.dumps(worker, sort_keys=True, ensure_ascii=False, separators=(',', ':')).encode())


def worker_sequence_fixture(release, read_file=audit.read_workspace_file):
    """Keep ordered HTTP bodies portable, including groups that shared one reference worker."""
    sequences = {name: sequence for name, sequence, _ in
                 reviewed_worker_recordings(release, release.get('rawSwissWorkerSequences'), read_file)}
    fixture = {'version': 1, 'referenceRevision': release['referenceRevision'],
               'coverageSha256': release['coverageSha256'], 'sequences': sequences}
    if 'defaultSwissWorkerSequences' in release:
        config = release['defaultSwissWorkerConfig']
        if type(config.get('count')) is not int or config['count'] < 1 or not re.fullmatch(r'[0-9a-f]{64}', config['sha256']):
            raise ValueError('Invalid reviewed default worker configuration')
        fixture['defaultPool'] = {}
        for name, sequence, meta in reviewed_worker_recordings(
                release, release['defaultSwissWorkerSequences'], read_file, profile='Fast:Off:KeepSwiss'):
            if meta.get('sourceHashes', {}).get(config['source']) != config['sha256']:
                raise ValueError(f'Default worker configuration source differs from the recording: {name}')
            fixture['defaultPool'][name] = sequence
    for name, receipts in release.get('pairedSwissWorkerRecordings', {}).items():
        if set(receipts) != DIRECT_KINDS:
            raise ValueError(f'Expected exactly one Python and one Java receipt: {name}')
        recordings = {kind: (seq, meta) for kind, seq, meta in reviewed_worker_recordings(release, receipts, read_file)}
        (first, python), (second, java) = (recordings[k] for k in ('python-direct', 'java-direct'))
        identity = paired_worker_identity(python, java)
        fixture.setdefault('pairs', {})[name] = {'workerIdentitySha256': identity, 'captures': [first, second]}
    return fixture


def check_portable_fixture(args):
    release = json.loads((ROOT / 'scripts/audit/manifests/backend-active-release.json').read_bytes())
    if args.command == 'worker-fixture':
        fixture = worker_sequence_fixture(release)
        filename, pin = 'raw-swiss-workers.json.gz', 'rawSwissFixtureDecodedSha256'
        counts = {'sequences': {k: len(v['cases']) for k, v in fixture['sequences'].items()}}
        if 'defaultPool' in fixture:
            counts['defaultPool'] = {k: len(v['cases']) for k, v in fixture['defaultPool'].items()}
        if 'pairs' in fixture:
            counts['pairs'] = {k: [len(s['cases']) for s in group['captures']] for k, group in fixture['pairs'].items()}
    else:
        fixture = sibling('reference-protocol-fixture').build(release, audit.read_workspace_file)
        filename, pin = 'reference-protocols.json.gz', 'protocolFixtureDecodedSha256'
        counts = {'suites': {}}
        for recording in fixture['fixtures'].values():
            stats = counts['suites'].setdefault(recording['suite'], {'cases': 0, 'changed': 0})
            for rows in recording['cases'].values():
                stats['cases'] += len(rows)
                stats['changed'] += sum('splice' in row for row in rows.values())
    data = json.dumps(fixture, ensure_ascii=False, sort_keys=True, separators=(',', ':')).encode()
    digest = sha256(data)
    if not args.write and digest != release.get(pin):
        raise ValueError(f'{args.command} checksum differs from the reviewed release')
    path = ROOT / 'rust/xuanyu-service/test-data' / filename
    try:
        current = gzip.decompress(path.read_bytes())
    except (FileNotFoundError, gzip.BadGzipFile, EOFError, zlib.error):
        current = None
    if current != data:
        if not args.write:
            raise ValueError(f'Fixture differs from the reviewed recordings. Refresh with {args.command} --write.')
        with tempfile.TemporaryDirectory(dir=path.parent) as directory:
            temporary = Path(directory) / path.name
            temporary.write_bytes(gzip.compress(data, mtime=0))
            temporary.replace(path)
    return {'fixture': path.relative_to(ROOT).as_posix(), 'decodedSha256': digest, **counts}


def batch_plan(plan, coverage, baseline_hashes):
    if plan.get('diagnostic') or not isinstance(plan.get('refresh'), dict):
        raise ValueError('A diagnostic recording cannot replace reviewed production coverage')
    refresh = plan['refresh']
    revision = plan.get('referenceRevision')
    if (plan['version'] != 1 or not revision
            or (refresh['inventorySha256'], refresh['coverageSha256']) != baseline_hashes):
        raise ValueError('The exact reviewed baseline is required')
    source_ids = [anchor['id'] for anchor in refresh['anchors']]
    entries = selected_entries(coverage, source_ids)
    if plan.get('referenceKind') != entries[0]['referenceKind']:
        raise ValueError('Recording source kind does not match the selected source entries')
    identity = [(e['sourceId'], item['id'], e['referenceEndpoint']) for e in entries for item in e['cases']]
    planned = [(c['sourceId'], c['caseId'], c['endpoint']) for c in plan['cases']]
    if refresh.get('sharded') is True:
        subset = set(planned)
        identity = [key for key in identity if key in subset]
    if not identity or planned != identity:
        raise ValueError('Recording or plan is incomplete or reordered')
    updated = {a['id']: {key: a[key] for key in catalogue.ANCHORS} for a in refresh['anchors']}
    if {source_id for source_id, _, _ in planned} != updated.keys():
        raise ValueError('Recording has unused or missing source anchors')
    return revision, updated


def project_batch(plan_bytes, capture_bytes, capture_path, coverage, baseline_hashes, *, plan=None, capture=None):
    plan = json.loads(plan_bytes) if plan is None else plan
    capture = json.loads(gzip.decompress(capture_bytes)) if capture is None else capture
    revision, updated = batch_plan(plan, coverage, baseline_hashes)
    meta = capture['meta']
    if (meta.get('complete') is not True or meta.get('planSha256') != sha256(plan_bytes)
            or meta.get('referenceRevision') != revision):
        raise ValueError('Complete recording of the exact plan and reference revision is required')
    if meta.get('source') != plan['referenceKind']:
        raise ValueError('Recording source kind does not match the selected source entries')
    rows = capture['cases']
    if len(rows) != len(plan['cases']):
        raise ValueError('Recording or plan is incomplete or reordered')
    capture_sha = sha256(capture_bytes)
    recordings = {}
    for i, (wanted, actual) in enumerate(zip(plan['cases'], rows, strict=True)):
        if actual.get('recordingError') or any(actual.get(key) != value for key, value in wanted.items()):
            raise ValueError(f'Recorded request is incomplete or reordered at index {i}')
        recordings[(wanted['sourceId'], wanted['caseId'])] = {
            'path': capture_path, 'sha256': capture_sha, 'index': i, 'id': wanted['id'],
        }
    return revision, updated, recordings


def project_recordings(batches, inventory_bytes, coverage_bytes, *, required_kinds=()):
    inventory = json.loads(inventory_bytes)
    coverage = json.loads(coverage_bytes)
    baseline_hashes = sha256(inventory_bytes), sha256(coverage_bytes)
    revision, updated, recordings = None, {}, {}
    for plan_bytes, capture_bytes, capture_path in batches:
        batch_revision, anchors, observed = project_batch(
            plan_bytes, capture_bytes, capture_path, coverage, baseline_hashes)
        if revision is not None and batch_revision != revision:
            raise ValueError('Recording batch has a different reference revision')
        if duplicate := sorted(recordings.keys() & observed.keys()):
            raise ValueError('Reference case appears in multiple batches: ' + '::'.join(duplicate[0]))
        if any(anchors[key] != updated[key] for key in anchors.keys() & updated.keys()):
            raise ValueError('Recording batches disagree on a source anchor')
        revision = batch_revision
        updated.update(anchors)
        recordings.update(observed)
    if not recordings:
        raise ValueError('Select at least one complete recording batch')
    required = required_sources(inventory)
    if unknown := sorted(updated.keys() - required.keys()):
        raise ValueError('Recording includes an unknown or out-of-scope source: ' + ', '.join(unknown))
    for kind in required_kinds:
        missing = sorted(key for key, language in required.items() if language + '-direct' == kind and key not in updated)
        if missing:
            raise ValueError(f'Required source kind is incomplete ({kind}, {len(missing)} missing): ' + ', '.join(missing[:5]))

    coverage_by_id = {entry['sourceId']: entry for entry in coverage['entries']}
    entries = []
    for source_id in updated:
        entry = coverage_by_id[source_id]
        if missing := [item['id'] for item in entry['cases'] if (source_id, item['id']) not in recordings]:
            raise ValueError(f'Source cases are incomplete ({source_id}, {len(missing)} missing): ' + ', '.join(missing[:5]))
        cases = [{**item, 'recording': recordings[(source_id, item['id'])]} for item in entry['cases']]
        entries.append({**entry, 'cases': cases})

    inventory_entries = []
    for row in inventory['entries']:
        if (anchor := updated.get(row['id'])) is None:
            inventory_entries.append(row)
            continue
        implementation = row['implementation']
        if implementation['status'] == 'verified' and any(row[key] != value for key, value in anchor.items()):
            implementation = {**implementation, 'status': 'identified'}
        inventory_entries.append({**row, **anchor, 'implementation': implementation})
    projected_inventory = {**inventory, 'entries': inventory_entries}
    projected_coverage = {**coverage, 'inventoryAnchorSha256': audit.inventory_anchor_sha256(projected_inventory),
        'entries': entries}
    return projected_inventory, projected_coverage, revision


def required_sources(inventory):
    return {row['id']: row['language'] for row in inventory['entries']
            if audit.requires_technique_replay(row)}


def project_recording(plan_bytes, capture_bytes, capture_path, inventory_bytes, coverage_bytes):
    inventory, coverage, _ = project_recordings(
        [(plan_bytes, capture_bytes, capture_path)], inventory_bytes, coverage_bytes)
    return inventory, coverage


def estimate_cases(plan, coverage, read_file=audit.read_workspace_file):
    source_ids = [anchor['id'] for anchor in plan['refresh']['anchors']]
    entries = selected_entries(coverage, source_ids)
    sizes = []
    for planned, (entry, item, row) in zip(plan['cases'], archived_rows(entries, read_file), strict=True):
        if (planned['sourceId'], planned['caseId']) != (entry['sourceId'], item['id']):
            raise ValueError('Cannot shard a reordered or partial recording plan')
        if row['requestText'] != planned['requestText']:
            raise ValueError('Reviewed request changed before sharding: ' + item['id'])
        raw_size = len(row['rawBodyBase64'])
        decoded_size = len(row['decodedText'].encode('utf-8'))
        sizes.append(raw_size + (decoded_size * 5 // 4) + len(planned['requestText'].encode('utf-8')) + 2048)
    return sizes


def split_record_plan(plan, sizes, max_bytes):
    if max_bytes < 1 or not sizes or len(sizes) != len(plan['cases']) or plan['refresh'].get('sharded'):
        raise ValueError('Sharding requires a complete plan, one size per case and a positive budget')
    parts, cases, buffered = [], [], 0
    anchors = plan['refresh']['anchors']

    def append_part():
        ids = {row['sourceId'] for row in cases}
        parts.append({**plan, 'cases': cases, 'refresh': {**plan['refresh'], 'sharded': True,
                      'anchors': [anchor for anchor in anchors if anchor['id'] in ids]}})

    for case, size in zip(plan['cases'], sizes, strict=True):
        if cases and buffered + size > max_bytes:
            append_part()
            cases, buffered = [], 0
        cases.append(case)
        buffered += size
    if cases:
        append_part()
    return parts


def write_split_plan(args):
    plan = json.loads(args.record_plan.read_bytes())
    coverage = args.coverage.read_bytes()
    if args.max_mib < 1 or args.max_mib > 256 or sha256(coverage) != plan['refresh']['coverageSha256']:
        raise ValueError('Use the reviewed coverage and a budget of 1 to 256 MiB')
    sizes = estimate_cases(plan, json.loads(coverage))
    parts = split_record_plan(plan, sizes, args.max_mib * 1024**2)
    outputs = [Path(f'{args.output_prefix}-{index:03}.record.json') for index in range(1, len(parts) + 1)]
    paths = [upstream.workspace_path(ROOT, path) for path in outputs]
    if any(path.exists() for path in outputs):
        raise ValueError('Use a new output prefix for the split plans')
    for path, part in zip(outputs, parts, strict=True):
        with path.open('x', encoding='utf-8') as out:
            json.dump(part, out, indent=2)
    return {'version': 1, 'cases': len(plan['cases']), 'recordPlans': paths}


def capture_window(meta):
    start, finish = (meta[key] for key in ('startedUtc', 'finishedUtc'))
    if not start.endswith('Z') or not finish.endswith('Z'):
        raise ValueError('Recording capture window must be in UTC')
    start, finish = datetime.fromisoformat(start), datetime.fromisoformat(finish)
    if finish < start:
        raise ValueError('Recording capture window is reversed')
    return start, finish


def verify_encrypted_java(plan, rows):
    source = Path(plan['referenceRoot'])
    catalogue.check_reference_revision(source, plan['referenceRevision'])
    # Use the same release decryptor as the source-order replay. Pass only ciphertext
    # and response digests, and never send captured bodies over the network.
    program = '''
      import { readFileSync } from 'node:fs';
      import { createHash } from 'node:crypto';
      import { loadAllowedChartsDecoder } from './scripts/audit/lib/allowedcharts-decoder.mjs';
      const { source, rows } = JSON.parse(readFileSync(0, 'utf8'));
      const decrypt = await loadAllowedChartsDecoder(source);
      for (const [body, expected] of rows) {
        const decoded = decrypt(Buffer.from(body, 'base64').toString('utf8'));
        if (createHash('sha256').update(decoded).digest('hex') !== expected) process.exit(1);
      }
    '''
    result = subprocess.run(['node', '--input-type=module', '-e', program], cwd=ROOT,
                            input=json.dumps({'source': str(source), 'rows': rows}).encode('utf-8'),
                            capture_output=True, timeout=120)
    if result.returncode:
        raise ValueError('Original Java decoder could not verify the recorded encrypted response bytes')


def check_recovery_capture(plan_path, plan, capture, plan_sha):
    meta, rows = capture['meta'], capture['cases']
    before, after = meta['snapshotBefore'], meta['snapshotAfter']
    head = meta.get('referenceCheckoutHead')
    if (meta.get('diagnostic') or meta.get('snapshotError') is not None or meta.get('faults') != 0
            or meta.get('planned') != len(rows) or meta.get('caseCount') != len(rows)
            or not all(meta.get(key) is True for key in ('sourceUnchanged', 'runtimeUnchanged', 'inputsUnchanged'))
            or before != after or meta.get('origin') != plan['origin']
            or not audit.same_reference_root(plan['referenceRoot'], meta.get('referenceRoot'))
            or (head is not None and not re.fullmatch(r'(?:[0-9a-f]{40}|[0-9a-f]{64})', head))
            or meta.get('upstreamAssertions') != {'passed': sum('upstreamCase' in row for row in plan['cases']), 'failed': 0}):
        raise ValueError('Recording window, checkout or before/after evidence is incomplete')
    origin = urlsplit(plan['origin'])
    runtime, sources, inputs = (before[key] for key in ('runtime', 'sources', 'inputs'))
    process = runtime['process']
    if (origin.scheme != 'http' or origin.hostname not in {'127.0.0.1', '::1'} or origin.port != process['port']
            or origin.username or origin.password or origin.path not in {'', '/'} or origin.query or origin.fragment
            or not (type(process['pid']) is int and process['pid'] > 0)
            or not re.fullmatch(r'[1-9][0-9]*', process.get('startTicks') or '')
            or not SHA256.fullmatch(process.get('sha256') or '')
            or not any(row == {'address': origin.hostname, 'port': process['port'], 'pid': process['pid']}
                       for row in process['listeners'])
            or any(process.get(key) != value for key, value in plan['runtimeIdentity'].items())
            or meta.get('runtimeIdentity') != runtime or sources != plan['sourceInputHashes']
            or sources != meta.get('sourceHashes') or set(sources) != set(plan['sourcePaths'])
            or runtime.get('artifacts') != plan.get('runtimeArtifactHashes')
            or set(runtime['artifacts']) != set(plan['runtimeArtifacts'])
            or any(inputs.get(key) != value for key, value in plan['inputHashes'].items())
            or inputs.get(plan_path) != plan_sha or inputs.get('recorder') != meta.get('recorderSha256')):
        raise ValueError('Recording source, runtime or input snapshot differs from its plan')
    if plan['referenceKind'] == 'java-direct':
        binding = plan['javaRuntime']
        python = runtime['pairedPython']
        if (any(python.get(key) != value for key, value in binding['pythonIdentity'].items())
                or not SHA256.fullmatch(process.get('javaLaunchSha256') or '')
                or runtime.get('javaPackage', {}).get('proofSha256') != binding['packageEvidence']['sha256']):
            raise ValueError('Recording Java package or forwarded Python identity differs from its plan')
    else:
        python = process
    package = runtime['pythonPackage']
    if (package.get('matching') is not True or package.get('issues') != [] or package.get('revision') != plan['referenceRevision']
            or package.get('python', {}).get('sha256') != python.get('sha256')
            or package.get('project') != python.get('referencePythonProject')
            or package['python'].get('executable') != python.get('executablePath')
            or not SHA256.fullmatch(package.get('packageSha256') or '')
            or not re.fullmatch(r'(?:Fast|Fresh):Off:KeepSwiss', python.get('referencePythonProfile') or '')
            or not all(SHA256.fullmatch(python.get(key) or '') for key in ('pythonLaunchSha256', 'pythonBootstrapSha256'))):
        raise ValueError('Recording Python package or production launch profile is incomplete')
    capture_window(meta)
    encrypted = []
    for row in rows:
        raw = base64.b64decode(row['rawBodyBase64'], validate=True)
        flags = [value for name, value in row['responseHeaders'].items() if name.lower() == 'encrypted']
        header = flags[0] if flags else '0'
        if (len(flags) > 1 or header not in ('0', '1') or row.get('encrypted') is not (header == '1')
                or (header == '1' and plan['referenceKind'] != 'java-direct')):
            raise ValueError('Recording encryption differs from the response header or reference transport: ' + row['id'])
        if (row.get('upstreamAssertionError') or type(row.get('httpStatus')) is not int or not 100 <= row['httpStatus'] <= 599
                or any(sha256(row[key + 'Text'].encode('utf-8')) != row[key + 'Sha256'] for key in ('request', 'decoded'))
                or sha256(raw) != row['rawBodySha256'] or (not row['encrypted'] and raw != row['decodedText'].encode('utf-8'))):
            raise ValueError('Recording HTTP bytes, digest or assertion differs: ' + row['id'])
        json.loads(row['decodedText'])
        if row['encrypted']:
            encrypted.append((row['rawBodyBase64'], row['decodedSha256']))
    if encrypted:
        verify_encrypted_java(plan, encrypted)
    return python


def recovery_plan(pairs, inventory_bytes, coverage_bytes, revision, read_file=audit.read_workspace_file, *,
                  ordered_session=False, capture_hashes=None):
    if not re.fullmatch(r'(?:[0-9a-f]{40}|[0-9a-f]{64})', revision):
        raise ValueError('Use the full target reference revision')
    inventory, coverage = json.loads(inventory_bytes), json.loads(coverage_bytes)
    baseline = sha256(inventory_bytes), sha256(coverage_bytes)
    catalog = {entry['sourceId']: entry for entry in coverage['entries']}
    if len(catalog) != len(coverage['entries']) or audit.inventory_anchor_sha256(inventory) != coverage['inventoryAnchorSha256']:
        raise ValueError('Recovery baseline inventory and coverage do not match')
    required = required_sources(inventory)
    paths, observed, source_order, anchors = set(), {}, {}, {}
    capture_hashes = capture_hashes or {}
    shards, remaining, session = [], [], []
    for plan_path, plan_bytes, capture_path, read_capture in pairs:
        if plan_path == capture_path or paths & {plan_path, capture_path}:
            raise ValueError('Duplicate recording plan or capture path')
        paths.update((plan_path, capture_path))
        plan = json.loads(plan_bytes)
        target, updates = batch_plan(plan, coverage, baseline)
        if (target != revision or not audit.same_reference_root(inventory['sourceRoot'], plan['referenceRoot'])
                or updates.keys() - required.keys()):
            raise ValueError('Recording plan revision, source checkout or registered source differs')
        files = plan['inputHashes']
        if not set(baseline) <= set(files.values()) or any(not SHA256.fullmatch(value) for value in files.values()):
            raise ValueError('Recording plan is missing its reviewed baseline input digests')
        ordered_session = ordered_session or plan['refresh'].get('orderedSession') is True
        seed_hashes = {case['recording']['sha256'] for key in updates for case in catalog[key]['cases']}
        if seed_hashes - set(files.values()):
            raise ValueError('Recording plan does not pin all reviewed source request seeds')
        for key, anchor in updates.items():
            if key in anchors and anchors[key] != anchor:
                raise ValueError('Recording plan shards disagree on a source anchor')
            anchors[key] = anchor
            if plan['sourceInputHashes'].get(anchor['source']['path']) != anchor['source']['sha256']:
                raise ValueError('Recording plan does not pin its source anchor')
        for row in plan['cases']:
            key = (row['sourceId'], row['caseId'])
            if key in observed:
                raise ValueError('Duplicate recording case: ' + '::'.join(key))
            observed[key] = row
            source_order.setdefault(plan['referenceKind'], []).append(key)
        plan_sha = sha256(plan_bytes)
        status = 'missing'
        item = {'plan': plan_path, 'planSha256': plan_sha, 'capture': capture_path,
                'referenceKind': plan['referenceKind'], 'caseCount': len(plan['cases']), 'status': status}
        try:
            capture_bytes = read_capture() if callable(read_capture) else read_capture
        except OSError as error:
            capture_bytes = None
            status, item['reason'] = 'invalid', str(error)
        if capture_bytes is not None:
            item['captureSha256'] = sha256(capture_bytes)
            try:
                if capture_path in capture_hashes and item['captureSha256'] != capture_hashes[capture_path]:
                    raise ValueError('Recording archive digest differs from its trusted receipt')
                capture = json.loads(gzip.decompress(capture_bytes))
                project_batch(plan_bytes, capture_bytes, capture_path, coverage, baseline, plan=plan, capture=capture)
                worker = check_recovery_capture(plan_path, plan, capture, plan_sha)
                session.append((worker, capture_window(capture['meta']), capture['meta']['runtimeIdentity']))
                item['referenceCheckoutHead'] = capture['meta'].get('referenceCheckoutHead')
                status = 'complete'
            except (ValueError, TypeError, AttributeError, KeyError, OSError, EOFError, zlib.error, subprocess.SubprocessError) as error:
                status = 'invalid'
                item['reason'] = str(error)
        item['status'] = status
        shards.append(item)
        if status != 'complete':
            output = capture_path if status == 'missing' else capture_path.removesuffix('.json.gz') + '-retry.json.gz'
            identity = plan.get('javaRuntime', {}).get('pythonIdentity', plan.get('runtimeIdentity', {}))
            runtime_project = identity.get('referencePythonProject')
            args = ['node', 'scripts/audit/record-technique-http.mjs', '--plan', plan_path, '--output', output]
            remaining.append({'plan': plan_path, 'output': output, 'caseIds': [row['caseId'] for row in plan['cases']],
                              'argv': [*args, '--runtime-project', runtime_project] if runtime_project else None,
                              'requiresOriginalRuntime': True,
                              'afterRuntimeExit': {'command': 'rebind-plan', 'recordPlan': plan_path}})
    if not shards:
        raise ValueError('Select at least one ordered plan and capture pair')

    for kind, actual in source_order.items():
        sources = list(dict.fromkeys(src for src, _ in actual))
        expected = [(src, item['id']) for src in sources for item in catalog[src]['cases']]
        if set(actual) != set(expected):
            raise ValueError(f'Recording plan case coverage is incomplete ({kind})')
        if actual != expected:
            raise ValueError(f'Recording plan shard cases are not ordered ({kind})')
    for entry, case, row in archived_rows([catalog[key] for key in anchors], read_file):
        seed = {'id': f'{entry["sourceId"]}::{case["id"]}', 'sourceId': entry['sourceId'], 'caseId': case['id'],
                'endpoint': entry['referenceEndpoint'], 'requestText': row['requestText']}
        if 'upstreamCase' in row:
            seed['upstreamCase'] = row['upstreamCase']
        if observed[(entry['sourceId'], case['id'])] != seed:
            raise ValueError('Recording plan differs from the reviewed request seed: ' + seed['id'])

    status = 'resume-required' if remaining else 'complete'
    ordering = {'mode': 'ordered-session' if ordered_session else 'independent-shards',
                'requiresSameWorkerAndRecordedOrder': ordered_session, 'formalOrderEvidenceRequired': ordered_session}
    if ordered_session:
        worker, previous, runtimes = None, None, {}
        for (current, window, runtime), shard in zip(session, (s for s in shards if s['status'] == 'complete'), strict=True):
            kind = shard['referenceKind']
            if ((worker is not None and current != worker) or (previous is not None and previous > window[0])
                    or (kind in runtimes and runtimes[kind] != runtime)):
                ordering['reason'] = 'Capture windows or reference worker/session identities differ'
                break
            worker, previous, runtimes[kind] = current, window[1], runtime
        if remaining or 'reason' in ordering:
            status, remaining = 'restart-ordered-session', []
            ordering.setdefault('reason', 'An ordered session must be recorded from its first shard after an interruption')
    return {'version': 1, 'referenceRevision': revision, 'status': status, 'inventorySha256': baseline[0],
            'coverageSha256': baseline[1], 'caseCount': len(observed), 'ordering': ordering,
            'shards': shards, 'remaining': remaining}


def build_resume_plan(args):
    inventory, coverage = read_baselines(args)
    if len(args.record_plan) != len(args.capture):
        raise ValueError('Provide one --capture path per --record-plan, in the same order')
    paths = [(upstream.workspace_path(ROOT, plan), upstream.workspace_path(ROOT, capture))
             for plan, capture in zip(args.record_plan, args.capture, strict=True)]
    if any(not capture.endswith('.json.gz') for _, capture in paths):
        raise ValueError('Each capture must be a workspace .json.gz file outside user data')
    def read_capture(path):
        try:
            return path.read_bytes()
        except FileNotFoundError:
            return None

    captures = {capture for _, capture in paths}
    pins = json.loads(args.capture_hashes.read_bytes()) if args.capture_hashes else {}
    if not isinstance(pins, dict) or pins.keys() - captures or any(not isinstance(value, str) or not SHA256.fullmatch(value) for value in pins.values()):
        raise ValueError('Capture hashes must map listed workspace capture paths to SHA-256 values')
    pairs = ((plan, (ROOT / plan).read_bytes(), capture, lambda p=ROOT / capture: read_capture(p)) for plan, capture in paths)
    result = recovery_plan(pairs, inventory, coverage, args.revision, ordered_session=args.ordered_session, capture_hashes=pins)
    reserved = {part for pair in paths for part in pair} - {shard['capture'] for shard in result['shards'] if shard['status'] == 'missing'}
    outputs = set()
    for item in result['remaining']:
        output = item['output']
        if (ROOT / output).exists() or output in reserved or output in outputs or not (ROOT / output).parent.is_dir():
            item['argv'] = None
            item['reason'] = 'Choose a fresh output path before repeating the shard'
        outputs.add(output)
    return result


def rebind_record_plan(old_bytes, fresh):
    old = json.loads(old_bytes)
    if any(plan.get('diagnostic') or not isinstance(plan.get('refresh'), dict) or plan['refresh'].get('orderedSession')
           or plan.get('version') != 1 for plan in (old, fresh)):
        raise ValueError('Only independent production recording plans can be rebound')
    fixed = ('referenceKind', 'referenceRoot', 'referenceRevision', 'sourcePaths', 'sourceInputHashes',
             'runtimeArtifacts', 'runtimeArtifactHashes', 'inputHashes')
    if any(old[key] != fresh[key] for key in fixed) or any(old['refresh'][key] != fresh['refresh'][key]
                                                      for key in ('inventorySha256', 'coverageSha256')):
        raise ValueError('Fresh runtime plan differs in revision, source, inputs or build artifacts')
    if old['referenceKind'] == 'java-direct' and any(old['javaRuntime'].get(key) != fresh['javaRuntime'].get(key)
                                                   for key in ('classes', 'packageEvidence')):
        raise ValueError('Fresh Java package binding differs')
    new_anchors = {row['id']: row for row in fresh['refresh']['anchors']}
    if any(new_anchors.get(row['id']) != row for row in old['refresh']['anchors']):
        raise ValueError('Fresh runtime plan has different source anchors')
    ids = {row['id'] for row in old['cases']}
    if [row for row in fresh['cases'] if row['id'] in ids] != old['cases']:
        raise ValueError('Fresh runtime plan changed a reviewed request or its order')

    def worker(plan):
        return plan.get('javaRuntime', {}).get('pythonIdentity', plan['runtimeIdentity'])

    if any(worker(old).get(key) != worker(fresh).get(key) for key in
           ('sha256', 'executablePath', 'referencePythonProject', 'referencePythonProfile', 'pythonBootstrapSha256')):
        raise ValueError('Fresh runtime plan uses a different Python package or launch profile')
    if any(old['runtimeIdentity'].get(key) != fresh['runtimeIdentity'].get(key) for key in ('sha256', 'executablePath')):
        raise ValueError('Fresh runtime plan uses a different executable')
    return {**fresh, 'cases': old['cases'], 'refresh': {**old['refresh'], 'reboundFrom': sha256(old_bytes)}}


def build_rebind_plan(args):
    for path in (args.record_plan, args.fresh_plan, args.output):
        upstream.workspace_path(ROOT, path)
    result = rebind_record_plan(args.record_plan.read_bytes(), json.loads(args.fresh_plan.read_bytes()))
    with tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', dir=args.output.resolve().parent, delete=False) as stream:
        staged = Path(stream.name)
        try:
            json.dump(result, stream, ensure_ascii=False, indent=2)
            stream.close()
            # A hard link publishes complete bytes and refuses to replace an existing plan.
            args.output.hardlink_to(staged)
        finally:
            stream.close()
            staged.unlink(missing_ok=True)
    return {'version': 1, 'recordPlan': upstream.workspace_path(ROOT, args.output), 'caseCount': len(result['cases']),
            'referenceRevision': result['referenceRevision'], 'reboundFrom': result['refresh']['reboundFrom']}


def build_replay_plan(args):
    inventory_bytes, coverage_bytes = read_baselines(args)
    if len(args.record_plan) != len(args.capture):
        raise ValueError('Provide one --capture per --record-plan, in the same order')
    plans = [(path, path.read_bytes()) for path in args.record_plan]
    evidence_paths = [upstream.workspace_path(ROOT, path) for path in args.capture]
    output_inventory = upstream.workspace_path(ROOT, args.inventory_out)
    output_coverage = upstream.workspace_path(ROOT, args.coverage_out)
    if output_inventory == output_coverage or args.inventory_out.exists() or args.coverage_out.exists():
        raise ValueError('Use two new workspace paths for the inventory and coverage projections')
    plan_values = [json.loads(raw) for _, raw in plans]
    session_hashes = {}
    if getattr(args, 'ordered_session', False) or any(row.get('refresh', {}).get('orderedSession') for row in plan_values):
        pairs = ((upstream.workspace_path(ROOT, plan), raw, evidence_path, capture.read_bytes)
                 for (plan, raw), capture, evidence_path in zip(plans, args.capture, evidence_paths, strict=True))
        session = recovery_plan(pairs, inventory_bytes, coverage_bytes, plan_values[0]['referenceRevision'],
                                audit.read_workspace_file, ordered_session=True)
        if session['status'] != 'complete':
            problem = next((shard.get('reason') for shard in session['shards'] if shard.get('reason')), None)
            raise ValueError(session['ordering']['reason'] + (f': {problem}' if problem else ''))
        session_hashes = {shard['capture']: shard['captureSha256'] for shard in session['shards']}

    def approved_batches():
        for (_, raw), capture, evidence_path in zip(plans, args.capture, evidence_paths, strict=True):
            data = capture.read_bytes()
            if session_hashes and sha256(data) != session_hashes[evidence_path]:
                raise ValueError('Ordered capture changed before projection: ' + evidence_path)
            yield raw, data, evidence_path

    inventory, coverage, revision = project_recordings(
        approved_batches(), inventory_bytes, coverage_bytes, required_kinds=args.require_kind)
    identity = json.loads(args.candidate_identity.read_bytes())
    output_hashes = []
    for path, value in ((args.inventory_out, inventory), (args.coverage_out, coverage)):
        raw = (json.dumps(value, ensure_ascii=False, indent=2) + '\n').encode('utf-8')
        with path.open('xb') as output:
            output.write(raw)
        output_hashes.append(sha256(raw))
    source_ids = [entry['sourceId'] for entry in coverage['entries']]
    selection = {} if set(source_ids) == required_sources(inventory).keys() else {'sourceIds': source_ids}
    return {'version': 1, 'origin': args.candidate_origin, 'identity': identity,
            'referenceRevision': revision,
            'inventory': output_inventory, 'inventorySha256': output_hashes[0],
            'coverage': output_coverage, 'coverageSha256': output_hashes[1],
            **selection, 'retainEvidence': 'differences'}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='command', required=True)
    record = commands.add_parser('record-plan')
    record.add_argument('--source-root', required=True, type=Path)
    record.add_argument('--revision', required=True)
    record.add_argument('--runtime-project', required=True, type=Path)
    record.add_argument('--java-package', type=Path, help='pin a verified Java rebuild report')
    record.add_argument('--origin', required=True)
    record.add_argument('--identity', required=True, type=Path)
    record.add_argument('--python-identity', type=Path, help='required paired Python process identity for Java refresh')
    record.add_argument('--source-id', action='append', required=True)
    record.add_argument('--extra-source', action='append', default=[], help='pinned dependency also present in runtime')
    record.add_argument('--extra-java-source', action='append', default=[], help='pinned Java dependency from the source checkout')
    record.add_argument('--extra-test', action='append', default=[], help='pinned upstream test or fixture in the checkout')
    record.add_argument('--runtime-artifact', action='append', type=Path, default=[],
                        help='extra runtime file to fingerprint, such as a native extension or an ephemeris file')
    record.add_argument('--ordered-session', action='store_true', help='keep shards in a single ordered reference session')
    repeat = commands.add_parser('repeat-plan', help='select and repeat reviewed cases for request-order diagnostics')
    repeat.add_argument('--record-plan', required=True, type=Path)
    repeat.add_argument('--case', required=True, action='append', help='append a reviewed case ID in request order')
    for command, description in [('worker-fixture', 'verify the portable raw Swiss worker sequences'),
                                 ('protocol-fixture', 'verify historical HTTP suites against the active release')]:
        fixture = commands.add_parser(command, help=description)
        fixture.add_argument('--write', action='store_true', help='refresh the tracked fixture after reviewing new recordings')
    replay = commands.add_parser('replay-plan')
    replay.add_argument('--record-plan', required=True, action='append', type=Path)
    replay.add_argument('--capture', required=True, action='append', type=Path)
    replay.add_argument('--require-kind', action='append', choices=sorted(DIRECT_KINDS), default=[])
    replay.add_argument('--inventory-out', required=True, type=Path)
    replay.add_argument('--coverage-out', required=True, type=Path)
    replay.add_argument('--candidate-origin', required=True)
    replay.add_argument('--candidate-identity', required=True, type=Path)
    replay.add_argument('--ordered-session', action='store_true', help='also enforce ordered-session evidence for legacy plans without the marker')
    split = commands.add_parser('split-plan')
    split.add_argument('--record-plan', required=True, type=Path)
    split.add_argument('--coverage', type=Path, default=ROOT / 'docs/verification/reference-technique-coverage.json')
    split.add_argument('--output-prefix', required=True, type=Path)
    split.add_argument('--max-mib', type=int, default=160)
    resume = commands.add_parser('resume-plan', help='verify recorded shards and print remaining capture commands')
    resume.add_argument('--revision', required=True, help='full target reference Git revision')
    resume.add_argument('--record-plan', required=True, action='append', type=Path)
    resume.add_argument('--capture', required=True, action='append', type=Path)
    resume.add_argument('--ordered-session', action='store_true',
                        help='requires one reference worker and the original request order; interruption requires a fresh complete session')
    resume.add_argument('--capture-hashes', type=Path, help='optional trusted JSON map of capture paths to archive SHA-256')
    rebind = commands.add_parser('rebind-plan', help='prepare an independent shard for a new process using an equivalent fresh record-plan')
    rebind.add_argument('--record-plan', required=True, type=Path, help='original missing or invalid independent shard plan')
    rebind.add_argument('--fresh-plan', required=True, type=Path, help='record-plan regenerated for the same inputs and a fresh reference runtime')
    rebind.add_argument('--output', required=True, type=Path)
    for subcommand in (record, replay, resume):
        subcommand.add_argument('--inventory', type=Path, default=catalogue.DEFAULT_OUTPUT)
        subcommand.add_argument('--coverage', type=Path, default=ROOT / 'docs/verification/reference-technique-coverage.json')
    args = parser.parse_args()
    result = {'record-plan': build_record_plan, 'replay-plan': build_replay_plan,
              'split-plan': write_split_plan, 'repeat-plan': build_repeat_plan,
              'resume-plan': build_resume_plan, 'rebind-plan': build_rebind_plan,
              'worker-fixture': check_portable_fixture, 'protocol-fixture': check_portable_fixture}[args.command](args)
    print(json.dumps(result, indent=2))


if __name__ == '__main__':
    main()
