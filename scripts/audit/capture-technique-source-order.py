"""Capture ordered active technique requests on a fresh, verified pair of original Windows services."""

import argparse
from base64 import b64decode
from contextlib import ExitStack
from datetime import datetime, timezone
import gzip
import hashlib
import importlib
import json
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import sys
import tempfile
import time

active = importlib.import_module('replay-active-techniques')
original = importlib.import_module('record-reference-allowedcharts')
clock = importlib.import_module('reference-system-clock')
java_package = importlib.import_module('reference-java-package')
ROOT = active.ROOT
HERE = Path(__file__).resolve().parent
SEQUENCES = HERE / 'manifests/backend-source-sequences.v315.json'
OUTPUT = original.ARTIFACTS / 'technique-source-order'
PROFILE = 'Fast:Off:KeepSwiss'


def digest(value):
    return hashlib.sha256(value).hexdigest()


def timestamp():
    return datetime.now(timezone.utc).isoformat(timespec='milliseconds')


def verify_released(ports, pids=(), *, identities=()):
    # TIME_WAIT is a connection state, not a listener. Check the original PIDs separately.
    expected = ','.join("'" + str(int(v['pid'])) + ':' + str(int(v['startTicks'])) + "'" for v in identities)
    command = ("$ErrorActionPreference='Stop'; $ports=@(" + ','.join(map(str, ports)) + "); "
               "$pidsToCheck=@(" + ','.join(str(int(pid)) for pid in pids) + "); $expected=@(" + expected + "); "
               "$deadline=[datetime]::UtcNow.AddSeconds(20); do { "
               "$listening=@(Get-NetTCPConnection -State Listen | Where-Object {$_.LocalPort -in $ports}); "
               "$remaining=@(Get-Process | Where-Object {$_.Id -in $pidsToCheck} | Where-Object "
               "{ -not $expected.Count -or (('{0}:{1}' -f $_.Id,$_.StartTime.ToUniversalTime().Ticks) -in $expected) }); "
               "if (-not $listening.Count -and -not $remaining.Count) { exit 0 }; "
               "Start-Sleep -Milliseconds 300 } while ([datetime]::UtcNow -lt $deadline); "
               "throw ('Original listeners or processes still active: '+($listening.LocalPort -join ',')+' '+($remaining.Id -join ','))")
    subprocess.run(['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', command], timeout=45, check=True)


def await_rebind(port):
    # run-owned acquires an exclusive socket before launch. Give Windows time to retire our previous connections.
    deadline = time.monotonic() + 250
    while True:
        try:
            with original.reserved(port):
                return
        except OSError as error:
            if error.winerror != 10048 or time.monotonic() >= deadline:
                raise
            time.sleep(1)


def verified_boot(source, runtime, revision, proof=None):
    installed = (runtime / 'rt/bundle/astrostudyboot-exploded/BOOT-INF').resolve(strict=True)
    if proof is None:
        proof = original.ARTIFACTS / 'v315-java-provenance.package.json'
        boot, sources = original.check_release(source, proof, revision)
        if boot != installed:
            raise ValueError('Java proof belongs to a different installed runtime')
        return boot, proof, sources

    package = json.loads(proof.read_bytes())
    if package.get('schemaVersion') != 1 or package.get('revision') != revision or package.get('matching') is not True or package.get('issues') != []:
        raise ValueError('Java package must be independently verified against the target reference revision')
    boot = Path(package['bootInf']).resolve(strict=True)
    if boot != installed and not boot.is_relative_to((ROOT / 'target').resolve(strict=True)):
        raise ValueError('Rebuilt Java BOOT-INF must stay in workspace target')
    if java_package.classpath_hashes(boot) != package['jars']:
        raise ValueError('Original Java classpath differs from the verified proof')
    sources = {name: original.file_hash(source / name) for name in original.SOURCE_FILES}
    return boot, proof, sources


def snapshot(source, runtime, revision, java_proof=None):
    checkout = active.inventory_tool.check_reference_revision(source, revision)
    boot, proof, sources = verified_boot(source, runtime, revision, java_proof)
    executable = runtime / 'rt/python/python.exe'
    package = json.loads(subprocess.check_output([
        executable, '-E', '-s', '-B', '-X', 'utf8', HERE / 'reference-python-package.py', '--reference-root', source,
        '--revision', revision, '--runtime-project', runtime / 'project'], cwd=ROOT, timeout=180))
    if package['revision'] != revision or not package['matching'] or package['issues']:
        raise ValueError('Installed Python project does not match the original release')
    scripts = [Path(__file__), HERE / 'lib/capture-technique-source-order.mjs', HERE / 'run-reference-python.py',
               HERE / 'lib/allowedcharts-decoder.mjs', HERE / 'lib/technique-http.mjs',
               ROOT / 'scripts/reference-test-workflow/adapters/reference-final.mjs', SEQUENCES]
    return {'checkout': checkout, 'sourceHashes': sources, 'pythonPackageSha256': package['packageSha256'],
            'pythonExecutableSha256': package['python']['sha256'], 'javaPackageProofSha256': original.file_hash(proof),
            'javaClassesSha256': original.file_hash(boot / 'horosa-classes.jar'),
            **({'javaBootInf': str(boot), 'javaSourceBuildVerified': True, 'pythonProject': str(runtime / 'project')}
               if java_proof is not None else {}),
            'toolHashes': {p.relative_to(ROOT).as_posix(): original.file_hash(p) for p in scripts}}


def launch(stack, state, runtime, python_port, java_port, database_port, *, boot=None):
    verify_released((python_port, java_port, database_port))
    for port in (python_port, java_port):
        await_rebind(port)
    stack.enter_context(original.reserved(database_port))
    nonce = secrets.token_hex(24)
    project = runtime / 'project'
    ephe = str(project / 'flatlib-ctrad2/flatlib/resources/swefiles')
    env = {**os.environ, 'HOROSA_CHART_PORT': str(python_port), 'XUANYU_MOUNT_PYTHON_STATE': str(state),
           'HOROSA_DATA_DIR': str(state / 'data'),
           'HOROSA_SWISSEPH_PATH': ephe, 'HOROSA_SWEPH_PATH': ephe, 'SE_EPHE_PATH': ephe,
           'HOROSA_DESKTOP_MONGO_OPTIONAL': '1', 'HOROSA_DESKTOP_MONGO_SKIP_PING': '1',
           'HOROSA_MONGO_FALLBACK_DIR': str(state / 'db'), 'HOROSA_LAUNCH_NONCE': nonce,
           'HOROSA_LEDGER_FILE': str(state / 'startup.jsonl'), 'HOROSA_STARTUP_LEDGER': '1',
           'HOROSA_RUN_TAG': 'technique-source-order', 'HOROSA_JAVA_SELF_WARMUP': '1'}
    python = runtime / 'rt/python/python.exe'
    python_args = [python, '-E', '-s', '-B', '-X', 'utf8', HERE / 'run-reference-python.py',
                   '--horosa-reference-project=' + str(project), '--horosa-reference-profile=' + PROFILE]
    python_owner = stack.enter_context(original.service(state, python_port, python_args, env, state / 'python.log'))
    java = runtime / 'rt/java/bin/java.exe'
    boot = boot or runtime / 'rt/bundle/astrostudyboot-exploded/BOOT-INF'
    classes = boot / 'horosa-classes.jar'
    python_origin = f'http://127.0.0.1:{python_port}'
    java_args = [java, '-Duser.language=zh', '-Duser.country=CN', '-Duser.timezone=Asia/Shanghai',
                 '-Duser.home=' + str(state), '-Djava.io.tmpdir=' + str(state), '-Djava.awt.headless=true',
                 '-Dhorosa.desktop.fastPath=true', '-Dhorosa.trustedRuntime=true',
                 '-Dhorosa.mongo.serverSelectionTimeoutMS=180', '-Dhorosa.mongo.connectTimeoutMS=180',
                 '-Dhorosa.mongo.readTimeoutMS=220', '-Dhorosa.log.basedir=' + str(state / 'logs'),
                 '-Dparamhash.cache.local.dir=' + str(state / 'paramhash'), '-Dparamhash.cache.enable=false',
                 '-Dparamhash.cache.redis.enable=false', '-Dparamhash.cache.local.enable=false',
                 '-Dcachehelper.needcache=false', '-Dlog4j2.disable.jmx=true', '-XX:+UseSerialGC', '-Xmx512m',
                 '-cp', str(classes) + os.pathsep + str(boot / 'lib/*'), 'spacex.astrostudyboot.AstroStudyProgram',
                 '--server.address=127.0.0.1', f'--server.port={java_port}', '--astrosrv=' + python_origin,
                 '--mongodb.ip=127.0.0.1', '--mongodb.host=127.0.0.1', f'--mongodb.port={database_port}',
                 '--redis.ip=127.0.0.1', '--redis.ips=', f'--redis.port={database_port}', '--redis.pool.timeout=400',
                 '--cachehelper.needcache=false', '--paramhash.cache.enable=false', '--needtranslog=false',
                 '--spring.main.log-startup-info=false', '--mongo.statement.log=false']
    java_owner = stack.enter_context(original.service(state, java_port, java_args, env, state / 'java.log'))

    def identity():
        original.check_nonce(java_port, nonce)
        py = original.identity(python_owner, python_port, python,
                               ['-ReferencePythonProject', str(project), '-ReadReferencePythonProfile'])
        jvm = original.identity(java_owner, java_port, java,
                                ['-ReferenceJavaClasses', str(classes), '-ReferencePythonOrigin', python_origin])
        if py.get('referencePythonProfile') != PROFILE:
            raise ValueError('Unexpected Python reference launch profile')
        return {'python': py, 'java': jvm}

    return identity


def warmup_evidence(state, java_pid):
    ledger = state / 'startup.jsonl'
    deadline = time.monotonic() + 90
    while time.monotonic() < deadline:
        if ledger.exists():
            for line in ledger.read_text(encoding='utf8').splitlines():
                if '"java.self_warmup"' in line:
                    row = json.loads(line)
                    if row['pid'] == java_pid and row['seg'] == 'java.self_warmup':
                        return {'completedBeforeRequests': True, 'observedUtc': timestamp(), 'ledger': row}
        time.sleep(.2)
    raise TimeoutError('Original Java startup ledger did not confirm its normal self-warmup')


def verify_observations(out, expected, retain_all):
    log = out / 'observations.jsonl'
    changed = retained = count = 0
    with log.open(encoding='utf8') as records:
        for row in map(json.loads, records):
            if count >= len(expected):
                raise ValueError('Source capture has extra requests')
            item = expected[count]
            if row['index'] != count or any(row[key] != value for key, value in item.items()):
                raise ValueError(f'Request order or identity differs at {count}')
            changed += not row['archiveComparison']['ok']
            if row['evidence']:
                retained += 1
                if row['evidence'] != f'responses/{count:05}.json.gz':
                    raise ValueError('Unexpected response evidence path')
                file = out / row['evidence']
                if original.file_hash(file) != row['evidenceSha256']:
                    raise ValueError('Response evidence digest changed')
                response = json.loads(gzip.decompress(file.read_bytes()))
                for key in ('index', 'fullIndex', 'kind', 'endpoint', 'sourceId', 'caseId', 'httpStatus', 'responseHeaders',
                            'encrypted', 'requestSha256', 'rawBodySha256', 'decodedSha256', 'startedUtc', 'finishedUtc'):
                    if row[key] != response[key]:
                        raise ValueError('Source response binding differs: ' + key)
                raw = b64decode(response['rawBodyBase64'], validate=True)
                decoded = response['decodedText'].encode('utf8')
                if (digest(raw) != row['rawBodySha256'] or digest(decoded) != row['decodedSha256'] or
                        digest(response['requestText'].encode('utf8')) != row['requestSha256'] or
                        row['encrypted'] != (row['responseHeaders'].get('encrypted') == '1') or
                        not row['encrypted'] and raw != decoded):
                    raise ValueError('Source response integrity differs')
            elif retain_all or not row['archiveComparison']['ok']:
                raise ValueError('Required original response was not retained')
            count += 1
    if count != len(expected):
        raise ValueError(f'Incomplete source sequence: {count}/{len(expected)}')
    return {'observationsSha256': original.file_hash(log), 'total': count, 'changedFromArchive': changed,
            'retainedResponses': retained}


def capture_run(out, summary, source, runtime, revision, coverage_file, coverage_sha, selection, focus, expected, ports,
                *, paired=False, java_proof=None, seed_revision=None, retain_all=False):
    out.mkdir(parents=True, exist_ok=False)
    print(f"{summary['sequence']} repetition {summary['repetition']}: {len(expected)} original requests at {out}", flush=True)
    temp_dir = ROOT / 'target/tmp'
    temp_dir.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='source-order-', dir=temp_dir) as temp:
        state = Path(temp)
        try:
            with ExitStack() as stack:
                boot = summary['snapshotBefore'].get('javaBootInf')
                identity = launch(stack, state, runtime, *ports, boot=Path(boot) if boot else None)
                summary['listeningUtc'] = timestamp()
                summary['identityBefore'] = identity()
                summary['javaWarmup'] = warmup_evidence(state, summary['identityBefore']['java']['pid'])
                options = {'root': str(ROOT), 'source': str(source), 'revision': revision, 'coveragePath': str(coverage_file),
                           'coverageSha256': coverage_sha, 'selection': selection, 'focus': focus, 'output': str(out),
                           'sequence': summary['sequence'], 'pythonPort': ports[0], 'javaPort': ports[1],
                           'seedRevision': seed_revision or revision, 'retainAll': retain_all}
                plan = state / 'input.json'
                plan.write_bytes(active.encoded(options))
                subprocess.run([shutil.which('node') or 'node', '--max-old-space-size=6144',
                                HERE / 'lib/capture-technique-source-order.mjs', plan], cwd=ROOT, check=True)
                summary['identityAfter'] = identity()
                if summary['identityBefore'] != summary['identityAfter']:
                    raise ValueError('Original service identities changed during sequence')
            pids = [v['pid'] for v in summary['identityAfter'].values()]
            verify_released(ports, pids, identities=summary['identityAfter'].values())
            summary['released'] = list(ports) if paired else {'ports': list(ports), 'pids': pids, 'verifiedUtc': timestamp()}
            after = snapshot(source, runtime, revision, java_proof)
            if summary['snapshotBefore'] != after or original.file_hash(coverage_file) != coverage_sha:
                raise ValueError('Source, runtime package or capture inputs changed during sequence')
            summary.update(verify_observations(out, expected, retain_all or selection is not None),
                           snapshotAfter=after, complete=True, faults=0)
        except BaseException as error:
            summary.update(complete=False, faults=1, error=str(error))
            raise
        finally:
            if paired or summary.get('complete') is not True:
                for log_name in ('python.log', 'java.log', 'startup.jsonl'):
                    if (state / log_name).exists():
                        shutil.copyfile(state / log_name, out / log_name)
            summary['finishedUtc'] = timestamp()
            (out / 'report.json').write_bytes(active.encoded(summary))
    print(f"Verified {summary['total']} original requests, {summary['changedFromArchive']} changed from archive; {out / 'report.json'}", flush=True)


def case_order(coverage):
    return [{'fullIndex': index, 'sourceId': src, 'caseId': case_id} for index, (src, case_id) in enumerate(
        (entry['sourceId'], item['id']) for entry in coverage['entries'] for item in entry['cases'])]


def prepare_target_inputs(seed_release, source, revision, extras):
    active.inventory_tool.check_reference_revision(source, revision)
    baseline, coverage = active.prepare_inputs(seed_release, formal_order=True, recorded=True)
    reviewed = {row['id']: row['implementation'] for row in baseline['entries']}
    rows = active.inventory_tool.extract(source)
    current = {row['id']: row for row in rows}
    if reviewed.keys() - current.keys():
        raise ValueError('Review removed sources before making target-version request seeds')
    if extras:
        if extras.get('schemaVersion') != 1 or extras.get('referenceRevision') != revision:
            raise ValueError('Additional seeds belong to a different reference version')
        def source_id(action):
            identity = f"python:{extras['pythonSource']}:{extras['sourceClass']}.{action}"
            if identity not in current or identity in reviewed:
                raise ValueError(f'Expected a newly reviewed source: {identity}')
            return identity
        for action, seeds in extras['routes'].items():
            identity = source_id(action)
            required = sorted({scenario for _, scenarios, _ in seeds for scenario in scenarios})
            if 'default' not in required or set(required) - active.audit.SCENARIOS:
                raise ValueError(f'Expected reviewed request scenarios for {identity}')
            cases = []
            for key, scenarios, payload in seeds:
                request = json.dumps(payload, ensure_ascii=False, separators=(',', ':'), allow_nan=False)
                comparison = dict(active.FULL_RESPONSE)
                if action == 'search':
                    comparison['measurement'] = {'kind': 'dianji-search-elapsed-ms', 'pointer': '/elapsedMs'}
                cases.append({'id': f'dianji/{action}/{key}', 'scenarios': scenarios, 'comparison': comparison,
                              'requestText': request, 'requestSha256': digest(request.encode('utf-8'))})
            coverage['entries'].append({'sourceId': identity, 'referenceKind': 'python-direct',
                                        'referenceEndpoint': f'/dianji/{action}', 'candidate': {'adapter': 'direct-http',
                                        'endpoint': f'/api/v1/dianji/{action}'}, 'cases': cases,
                                        'requiredScenarios': required,
                                        'scenarioNotes': dict.fromkeys(required, 'Reviewed full Dianji JSON response.')})
            reviewed[identity] = {'status': 'identified'}
        for action in extras['statefulRoutes']:
            reviewed[source_id(action)] = {'status': 'identified', 'replayMode': 'stateful-http'}
    if current.keys() - reviewed.keys():
        raise ValueError('Review new sources before capturing: ' + ', '.join(sorted(current.keys() - reviewed.keys())))
    for row in rows:
        row['implementation'] = reviewed[row['id']]
    inventory = {'schemaVersion': 1, 'sourceRoot': str(source),
                 'notice': 'Reviewed source anchors for the target Windows release.', 'entries': rows}
    return inventory, coverage


def run_metadata(name, repetition, revision, before):
    return {'schemaVersion': 1, 'sequence': name, 'repetition': repetition, 'referenceRevision': revision,
            'snapshotBefore': before, 'checkout': before['checkout'], 'pythonPackageSha256': before['pythonPackageSha256'],
            'javaPackageProofSha256': before['javaPackageProofSha256'], 'startedUtc': timestamp()}


def capture_paired_consumers(args, source, runtime, revision, active_revision):
    target = (ROOT / 'target').resolve(strict=True)
    directory = args.consumer_dir.resolve()
    if not directory.is_relative_to(target) or directory == target or directory == OUTPUT.resolve() or directory.is_relative_to(OUTPUT.resolve()):
        raise ValueError('Use a paired-consumer output beneath target, outside the formal source order')
    # Use the same replay planner as the consumer. The file is kept with both
    # original receipts and cannot be overridden with a hand-written order.
    runner = HERE / 'replay-technique-consumers.mjs'
    command = [shutil.which('node') or 'node', runner, '--lane', args.consumer_lane, '--paired-source-projection']
    if args.paired_scenarios:
        command.append('--paired-scenarios')
    projection = subprocess.check_output(command, cwd=ROOT, timeout=120)
    coverage = json.loads(projection)
    if coverage['lane'] != args.consumer_lane or coverage['schemaVersion'] != 1 or not coverage['entries']:
        raise ValueError('Invalid consumer source projection')
    directory.mkdir(parents=True, exist_ok=True)
    file = directory / 'consumer-projection.json'
    try:
        with file.open('xb') as stream:
            stream.write(projection)
    except FileExistsError:
        if file.read_bytes() != projection:
            raise ValueError('Existing consumer projection differs')
    expected = case_order(coverage)
    coverage_sha = digest(projection)
    name = 'consumer-' + args.consumer_lane
    seed_revision = args.seed_revision or active_revision
    retain_all = args.paired_scenarios or revision != active_revision
    before = snapshot(source, runtime, revision, args.java_proof)
    ports = tuple(range(args.port, args.port + 3))
    for repetition in range(args.first_repetition, args.first_repetition + args.repetitions):
        summary = run_metadata(name, repetition, revision, before)
        summary.update(diagnostic=True, consumerCoverageSha256=coverage_sha,
                       seedRevision=seed_revision, retainAll=retain_all)
        capture_run(directory / f'repetition-{repetition}', summary, source, runtime, revision, file, coverage_sha,
                    None, [], expected, ports, paired=True, java_proof=args.java_proof,
                    seed_revision=seed_revision, retain_all=retain_all)


def capture_target_release(args, source, runtime, seed_release):
    directory = args.capture_dir.resolve()
    target = (ROOT / 'target').resolve(strict=True)
    if directory == target or not directory.is_relative_to(target):
        raise ValueError('Target release evidence must stay in workspace target')
    if args.seed_coverage:
        file = args.seed_coverage.resolve(strict=True)
        if not file.is_relative_to(ROOT) or '.data' in file.relative_to(ROOT).parts:
            raise ValueError('Request seeds must stay in the workspace outside user data')
        raw = file.read_bytes()
        coverage_sha = digest(raw)
        if coverage_sha != args.seed_sha256:
            raise ValueError('Reviewed request seed coverage digest differs')
        coverage = json.loads(raw)
    else:
        coverage = active.effective_coverage(seed_release, formal_order=True)
        file, coverage_sha = active.store_input(active.EVIDENCE, 'coverage', coverage)
    expected = case_order(coverage)
    if not expected or coverage.get('schemaVersion') != 1:
        raise ValueError('Expected reviewed request seeds')
    selection = expected[:args.limit] if args.limit else None
    before = snapshot(source, runtime, args.reference_revision, args.java_proof)
    ports = tuple(range(args.port, args.port + 3))
    seed_revision = args.seed_revision or seed_release['referenceRevision']
    for repetition in range(args.first_repetition, args.first_repetition + args.repetitions):
        summary = run_metadata('full', repetition, args.reference_revision, before)
        summary.update(coverageSha256=coverage_sha, seedRevision=seed_revision, retainAll=True, diagnostic=bool(selection))
        capture_run(directory / f'repetition-{repetition}', summary, source, runtime, args.reference_revision,
                    file, coverage_sha, selection, [], selection or expected, ports,
                    java_proof=args.java_proof, seed_revision=seed_revision, retain_all=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    manifest = json.loads(SEQUENCES.read_bytes())
    parser.add_argument('--scope', choices=('all', 'focused', 'full', *manifest['sequences']), default='all')
    parser.add_argument('--repetitions', type=int, default=2)
    parser.add_argument('--first-repetition', type=int, default=1)
    parser.add_argument('--port', type=int, default=18970, help='Three consecutive dedicated loopback ports')
    parser.add_argument('--consumer-lane', choices=('browser', 'wasm'), help='Capture the full replay order for one consumer')
    parser.add_argument('--consumer-dir', type=Path, help='Paired original receipts beneath target')
    parser.add_argument('--paired-scenarios', action='store_true', help='Capture only the reviewed per-source consumer scenarios')
    parser.add_argument('--reference-revision', help='Exact commit in the designated reference checkout')
    parser.add_argument('--runtime', type=Path, help='Verified installed Windows runtime root')
    parser.add_argument('--java-proof', type=Path, help='Matching reference-java-package.py report for the runtime classpath')
    parser.add_argument('--capture-dir', type=Path, help='Dedicated target directory for a new reference edition')
    parser.add_argument('--seed-revision', help='Exact commit of the archived HTTP request seeds')
    parser.add_argument('--seed-coverage', type=Path, help='Reviewed HTTP request seeds; defaults to the full active order')
    parser.add_argument('--seed-sha256', help='Exact SHA-256 of an explicitly supplied seed coverage file')
    parser.add_argument('--prepare-only', action='store_true', help='Write target source anchors and ordered request seeds without starting either service')
    parser.add_argument('--additional-seeds', type=Path, help='Reviewed new routes for the target reference revision')
    parser.add_argument('--limit', type=int, help='Capture only this many leading cases for diagnosis')
    args = parser.parse_args()
    if not (1 <= args.repetitions and 1 <= args.first_repetition and 1024 <= args.port <= 65533):
        parser.error('Expected positive repetition numbers and three valid loopback ports')
    if bool(args.seed_coverage) != bool(args.seed_sha256) or args.limit is not None and args.limit < 1:
        parser.error('Supply together the seed coverage path and digest, and use a positive limit')
    if args.reference_revision and not args.prepare_only and not args.java_proof:
        parser.error('A target reference revision requires its independently verified Java proof')
    source = active.inventory_tool.reference_project()
    release = json.loads(active.RELEASE.read_bytes())
    if args.paired_scenarios and not args.consumer_lane:
        parser.error('--paired-scenarios requires --consumer-lane and --consumer-dir')
    if args.prepare_only:
        if not args.reference_revision or args.consumer_lane or args.seed_coverage or args.seed_revision or args.limit:
            parser.error('Prepare a target reference revision and optional additional seeds')
        extras = json.loads(args.additional_seeds.read_bytes()) if args.additional_seeds else None
        inventory, coverage = prepare_target_inputs(release, source, args.reference_revision, extras)
        inputs = {'referenceRevision': args.reference_revision, 'seedRevision': release['referenceRevision'],
                  'sourceCount': len(coverage['entries']), 'caseCount': len(case_order(coverage))}
        for key, value in [('inventory', inventory), ('seedCoverage', coverage)]:
            file, sha = active.store_input(active.EVIDENCE, key, value)
            inputs.update({key: file.relative_to(ROOT).as_posix(), key + 'Sha256': sha})
        print(json.dumps(inputs, ensure_ascii=False, indent=2))
        return
    if args.additional_seeds:
        parser.error('--additional-seeds requires --prepare-only')
    runtime = args.runtime.resolve(strict=True) if args.runtime else clock.runtime_root()
    revision = args.reference_revision or release['referenceRevision']
    if bool(args.consumer_lane) != bool(args.consumer_dir) or args.consumer_lane and args.scope != 'all':
        parser.error('Use --consumer-lane and --consumer-dir together, independently of --scope')
    if args.consumer_lane:
        if args.capture_dir or args.seed_coverage or args.limit:
            parser.error('Consumer capture uses its own reviewed request order')
        if args.first_repetition + args.repetitions > 3:
            parser.error('The paired consumer capture supports repetitions 1 and 2')
        capture_paired_consumers(args, source, runtime, revision, release['referenceRevision'])
        return
    if args.reference_revision:
        if args.scope != 'full' or not args.capture_dir:
            parser.error('A target reference edition uses --scope full and --capture-dir')
        capture_target_release(args, source, runtime, release)
        return
    if args.capture_dir or args.seed_revision or args.seed_coverage or args.limit:
        parser.error('Target capture options require --reference-revision')
    if manifest['referenceRevision'] != revision:
        raise ValueError('Focused sequence and active release revisions differ')
    coverage = active.effective_coverage(release)
    file, coverage_sha = active.store_input(active.EVIDENCE, 'coverage', coverage)
    if coverage_sha != release['techniqueReplay']['effectiveInputSha256']['coverage']:
        raise ValueError('Coverage digest differs from active release')
    all_cases = case_order(coverage)
    by_id = {(c['sourceId'], c['caseId']): c for c in all_cases}
    focus = [row for group in manifest['sequences'].values() for row in group]
    groups = {key: value for key, value in manifest['sequences'].items() if args.scope in ('focused', 'all', key)}
    if args.scope in ('all', 'full'):
        groups['full'] = None
    before = snapshot(source, runtime, revision)
    for name, selection in groups.items():
        expected = all_cases if selection is None else [{**by_id[(v['sourceId'], v['caseId'])], **v} for v in selection]
        for repetition in range(args.first_repetition, args.first_repetition + args.repetitions):
            summary = run_metadata(name, repetition, revision, before)
            summary.update(coverageSha256=coverage_sha, orderEvidenceSha256=manifest['orderEvidenceSha256'],
                           orderManifestSha256=original.file_hash(SEQUENCES))
            capture_run(OUTPUT / name / str(repetition), summary, source, runtime, revision, file, coverage_sha,
                        selection, focus, expected, tuple(range(args.port, args.port + 3)))


if __name__ == '__main__':
    sys.exit(main())
