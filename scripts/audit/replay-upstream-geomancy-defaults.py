"""Replay the original geomancy zero_regression through the reference and native HTTP services."""
import argparse
from contextlib import closing, redirect_stdout
from decimal import Decimal
import gzip
from http.client import HTTPConnection
import importlib
import io
import itertools
import json
from pathlib import Path
import subprocess
import sys
import tempfile
from urllib.request import build_opener, ProxyHandler

TEST = 'astropy/tests/test_geomancy_stress.py'
ROUTE = '/geomancy/reading'


KEYS = {
    'cast_method': 'castMethod', 'seed': 'seed', 'mark_style': 'markStyle',
    'direction': 'direction', 'house_projection': 'houseProjection', 'wrap_houses': 'wrapHouses',
    'reconciler': 'reconciler', 'compound_mode': 'compoundMode', 'number_system': 'numberSystem',
    'chart_mode': 'chartMode',
}
BASE = {'questionType', 'tradition', 'castMethod', 'seed'}
EXPLICIT = BASE.union(KEYS.values())

def collect(ns):
    calls = []
    original = ns['compute_reading']
    def observe(question_type, tradition, **kwargs):
        unknown = kwargs.keys() - KEYS.keys()
        if unknown:
            raise ValueError(f'Unreviewed geomancy HTTP parameter(s): {sorted(unknown)}')
        calls.append({'questionType':question_type, 'tradition':tradition,
                      **{KEYS[key]: value for key, value in kwargs.items()}})
        return original(question_type, tradition, **kwargs)

    ns['compute_reading'] = observe
    try:
        ns['zero_regression']()
    finally:
        ns['compute_reading'] = original
    if ns['fails'] or not ns['rows'] or not all(row[-1] == 'PASS' for row in ns['rows']):
        raise ValueError(f"Original zero_regression failed: {ns['fails'][:3]}")
    validate_calls(calls, ns['PROFILE_IDS'], ns['QTYPES'])
    return {'requests': calls, 'upstreamAssertion': ns['rows'], 'profiles': ns['PROFILE_IDS'], 'questions': ns['QTYPES']}

def validate_calls(calls, profiles, questions):
    if not calls or len(calls) % 2:
        raise ValueError('Expected non-empty pairs of default and explicit requests')
    seen = set()
    seeds = set()
    for bare, explicit in zip(calls[::2], calls[1::2]):
        if (bare.keys() != BASE or explicit.keys() != EXPLICIT or bare['castMethod'] != 'manual'
                or type(bare['seed']) is not int
                or any(type(explicit[k]) is not type(v) or explicit[k] != v for k, v in bare.items())):
            raise ValueError('Missing, inconsistent or unreviewed default pair')
        key = (bare['tradition'], bare['questionType'], bare['seed'])
        if key in seen:
            raise ValueError(f'Duplicate default pair: {key}')
        seen.add(key)
        seeds.add(bare['seed'])
    if seen != set(itertools.product(profiles, questions, seeds)):
        raise ValueError('Original matrix omitted an entire combination')


def decode_reply(status, raw):
    def reject(value):
        raise ValueError(f'Invalid JSON number: {value}')
    def object_pairs(pairs):
        result = dict(pairs)
        if len(result) != len(pairs):
            raise ValueError('Duplicate JSON object key')
        return result
    obj = json.loads(raw, parse_float=Decimal, parse_constant=reject, object_pairs_hook=object_pairs)
    ok = (status == 200 and isinstance(obj, dict) and type(obj.get('ResultCode')) is int
          and obj['ResultCode'] == 0 and isinstance(obj.get('Result'), dict)
          and isinstance(obj['Result'].get('reading'), dict))
    return obj, ok

def compare_requests(requests, original, native):
    rows, examples = [], []
    parity = source_pairs = native_pairs = 0
    def compare(title, left, right, identifiers):
        different = sum(1 for _ in server.differences(left[2], right[2]))
        equal = left[3] and right[3] and not different
        if not equal and len(examples) < 4:
            examples.append({'comparison': title, 'requestIndices': identifiers,
                             'leftStatus': left[0], 'rightStatus': right[0],
                             'leftRaw': left[1].decode('utf-8', 'replace'),
                             'rightRaw': right[1].decode('utf-8', 'replace')})
        return equal, different

    previous = None
    for i, request in enumerate(requests):
        responses = []
        for send in (original, native):
            status, raw = send(request)
            try:
                obj, ok = decode_reply(status, raw)
            except (ValueError, UnicodeDecodeError):
                obj, ok = None, False
            responses.append((status, raw, obj, ok))
        (src, dst) = responses
        ok, diff = compare('source/native', src, dst, [i])
        parity += ok
        row = {'request': request, 'requestSha256': common.digest(active.encoded(request)),
               'originalStatus': src[0], 'nativeStatus': dst[0], 'originalResponseSha256': common.digest(src[1]),
               'nativeResponseSha256': common.digest(dst[1]), 'differingFields': diff, 'parity': ok}
        if previous is not None:
            a, _ = compare('source defaults', previous[0], src, [i-1,i])
            b, _ = compare('native defaults', previous[1], dst, [i-1,i])
            row.update(equalSourcePair=a, equalNativePair=b)
            source_pairs += a
            native_pairs += b
            previous = None
        else:
            previous = responses
        rows.append(row)
    if not rows or previous is not None:
        raise ValueError('Incomplete default/explicit pair')
    return dict(rows=rows, cases=len(rows), pairs=len(rows)//2, parityCount=parity,
                equalSourcePairs=source_pairs, equalNativePairs=native_pairs, mismatchExamples=examples,
                passed=parity==len(rows) and source_pairs==native_pairs==len(rows)//2)


def collect_pinned(original, runtime_project):
    ns = {'__file__': str(runtime_project / TEST), '__name__': 'upstream_geomancy_defaults'}
    with redirect_stdout(io.StringIO()):
        exec(compile(original, ns['__file__'], 'exec'), ns)
        module = sys.modules[ns['compute_reading'].__module__]
        if not Path(module.__file__).resolve().is_relative_to(runtime_project / 'astropy'):
            raise ValueError('Upstream test imported a different Python package')
        return collect(ns)


def release_route(release, history):
    coverage = history.coverage_for(release)
    entries = [e for e in coverage['entries'] if (e['referenceKind'], e['referenceEndpoint']) == ('python-direct', ROUTE)]
    if (len(entries) != 1 or not entries[0]['cases'] or entries[0]['candidate']['adapter'] != 'native-endpoint'
            or any(c['comparison'] != active.FULL_RESPONSE for c in entries[0]['cases'])):
        raise ValueError('Active release has no unambiguous full-response geomancy route')
    entry = entries[0]
    ref = entry['cases'][0]['recording']
    group = {'sha256': ref['sha256'], 'rows': {ref['index']: ref}}
    shard, _ = history.inspect_shard(active.ROOT, ref['path'], group, None, release['referenceRevision'])
    if shard['kind'] != 'python-direct' or not shard['_process']:
        raise ValueError('Missing verified original interpreter identity in the active release recording')
    return entry['candidate']['endpoint'], shard['_process'][4]


def replay(args):
    release = json.loads(active.RELEASE.read_bytes())
    revision = release['referenceRevision']
    endpoint, python_sha = release_route(release, importlib.import_module('inspect-reference-recording-order'))
    source_root = args.source_root.resolve(strict=True)
    rt = args.runtime.resolve(strict=True)
    python = rt / 'rt/python/python.exe'
    binary = args.candidate.resolve(strict=True)
    server.verify_candidate_binary(binary, args.candidate_sha256)
    if common.file_digest(python) != python_sha:
        raise ValueError('Interpreter differs from active reference recording')
    original = subprocess.check_output(['git', '--no-replace-objects', '-C', str(source_root),
                                        'show', f'{revision}:./{TEST}'], timeout=30)
    checkout = (source_root / TEST).read_bytes()
    if original.replace(b'\r\n', b'\n') != checkout.replace(b'\r\n', b'\n'):
        raise ValueError('Original geomancy test changed in the reference checkout')
    isolated = [str(python), '-I', '-B', '-X', 'utf8']
    def runtime_proof():
        raw = subprocess.check_output([*isolated, str(Path(__file__).with_name('reference-python-package.py')),
            '--reference-root', str(source_root), '--revision', revision, '--runtime-project', str(rt/'project')], timeout=90)
        proof = json.loads(raw)
        if not proof['matching'] or proof['revision'] != revision or proof['python']['sha256'] != python_sha:
            raise ValueError('Installed reference package does not match the selected release')
        return proof['packageSha256']

    package_sha = runtime_proof()
    observed = json.loads(subprocess.check_output([*isolated, str(Path(__file__).resolve()), '--collect-original',
                          str(rt/'project')], input=original, timeout=180))
    requests = observed.pop('requests')
    validate_calls(requests, observed['profiles'], observed['questions'])
    state_root = active.ROOT / 'target/tmp'
    if state_root.resolve() != state_root or server.OUTPUT_ROOT.resolve() != server.OUTPUT_ROOT:
        raise ValueError('Expected direct workspace target paths for synthetic state and evidence')
    state_root.mkdir(exist_ok=True, parents=True)
    reference_port, native_port = 18925, 18924
    common.REFERENCE_PORT = reference_port
    server.PORT, server.ORIGIN = native_port, f'http://127.0.0.1:{native_port}'
    opener = build_opener(ProxyHandler({}), server.NoRedirect())
    with tempfile.TemporaryDirectory(dir=state_root, prefix='geomancy-defaults-') as tmp:
        state = Path(tmp)
        native_state = state / 'native'
        native_state.mkdir()
        with (common.reference_python(rt, state) as reference_identity,
              server.isolated_candidate(opener, binary, args.candidate_sha256, native_state) as native_identity,
              closing(HTTPConnection('127.0.0.1', reference_port, timeout=90)) as reference,
              closing(HTTPConnection('127.0.0.1', native_port, timeout=90)) as native):
            if reference_identity['sha256'] != python_sha:
                raise ValueError('Owned reference process does not match the release interpreter')
            results = compare_requests(requests,
                lambda req: common.post(reference, ROUTE, active.encoded(req)),
                lambda req: common.post(native, '/api/v1/predict/native', active.encoded({'endpoint':endpoint, 'params':req})))
    if runtime_proof() != package_sha:
        raise ValueError('Reference runtime changed during the replay')
    report = {**observed, **results, 'test': TEST, 'referenceRevision': revision,
              'upstreamTestSha256': common.digest(original), 'checkoutTestSha256': common.digest(checkout),
              'runtimePackageSha256': package_sha, 'candidateSha256': args.candidate_sha256,
              'referenceProcess': reference_identity, 'candidateProcess': native_identity}
    output = server.OUTPUT_ROOT / 'upstream-geomancy-defaults.latest.json.gz'
    common.atomic_output(output, gzip.compress(active.encoded(report), mtime=0))
    print(json.dumps({key:report[key] for key in ('passed','cases','pairs','parityCount','equalSourcePairs','equalNativePairs')} |
                     {'report':str(output), 'sha256':common.file_digest(output)}))
    return int(not report['passed'])


# The original runs under its own isolated interpreter, without importing the host's audit stack.
if __name__ == '__main__' and sys.argv[1:2] == ['--collect-original']:
    print(json.dumps(collect_pinned(sys.stdin.buffer.read(), Path(sys.argv[2]).resolve(strict=True))))
else:
    common = importlib.import_module('replay-upstream-calendar-junit')
    active, server = common.active, common.server
    if __name__ == '__main__':
        parser = argparse.ArgumentParser(description=__doc__)
        for name in ('source-root', 'runtime', 'candidate'):
            parser.add_argument('--'+name, required=True, type=Path)
        parser.add_argument('--candidate-sha256', required=True)
        sys.exit(replay(parser.parse_args()))
