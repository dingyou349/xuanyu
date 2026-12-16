"""Record the mounted LiuRen settings with the normal original and candidate HTTP services."""

import argparse
from contextlib import ExitStack
import importlib
import json
import os
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile
from urllib.request import ProxyHandler, build_opener

original = importlib.import_module('capture-technique-source-order')
server = original.active.server
ROOT = original.ROOT


def run(args):
    output = args.output.resolve()
    if not output.parent.is_relative_to(ROOT / 'target/workspace-test-artifacts') or output.exists():
        raise ValueError('Write the new report under target/workspace-test-artifacts')
    output.parent.mkdir(parents=True, exist_ok=True)
    candidate = args.candidate.resolve(strict=True)
    server.verify_candidate_binary(candidate, args.candidate_sha256)
    runtime = args.runtime.resolve(strict=True) if args.runtime else original.clock.runtime_root()
    reference_root = original.clock.REF
    active_revision = json.loads(original.active.RELEASE.read_bytes())['referenceRevision']
    rev = args.reference_revision or active_revision
    if rev != active_revision and args.java_proof is None:
        raise ValueError('A pending reference release needs an independently verified Java proof')
    proof = original.snapshot(reference_root, runtime, rev, args.java_proof)
    boot = Path(proof['javaBootInf']) if args.java_proof else None
    original.verify_released(range(19074, 19078))
    original.await_rebind(19077)
    with tempfile.TemporaryDirectory(prefix='workbench-liuren-', dir=ROOT / 'target/tmp') as directory:
        state = Path(directory)
        (state / 'candidate').mkdir()
        with ExitStack() as stack, (output.parent / 'liuren-candidate.log').open('xb') as log:
            original_identity = original.launch(stack, state, runtime, 19074, 19075, 19076, boot=boot)
            reference_before = original_identity()
            warmup = original.warmup_evidence(state, reference_before['java']['pid'])
            # The original identity helper also sets the shared server module's port.
            server.PORT, server.ORIGIN = 19077, 'http://127.0.0.1:19077'
            candidate_identity = stack.enter_context(server.isolated_candidate(build_opener(ProxyHandler({}), server.NoRedirect()),
                candidate, args.candidate_sha256, state / 'candidate', nonce=secrets.token_hex(16), log=log))
            live = {'referenceBefore': reference_before, 'candidate': candidate_identity, 'warmup': warmup, 'casts': args.casts,
                    'referenceProof': proof, 'runId': args.run_id}
            env = {**os.environ, 'XUANYU_LIUREN_WORKBENCH_OUTPUT': str(output.parent / 'liuren-candidate-rows.json'),
                   'XUANYU_LIUREN_CAST_CASES': '1' if args.casts else '0'}
            cmd = ['node', str(ROOT / 'scripts/audit/replay-technique-workbench-liuren.mjs'), 'capture', str(reference_root),
                   str(output)]
            subprocess.run(cmd, cwd=ROOT, env=env, check=True, timeout=240)
            live['referenceAfter'] = original_identity()
            server.PORT, server.ORIGIN = 19077, 'http://127.0.0.1:19077'
            live['candidateAfter'] = server.candidate_identity(candidate_identity['pid'], args.candidate_sha256)
            if live['referenceBefore'] != live['referenceAfter']:
                raise ValueError('Original workers changed during workbench execution')
        original.verify_released(range(19074, 19078), [v['pid'] for v in (*reference_before.values(), candidate_identity)],
                                identities=(*reference_before.values(), candidate_identity))
        for name in ('java.log', 'python.log'):
            if (state / name).exists():
                (output.parent / ('liuren-' + name)).write_bytes((state / name).read_bytes())
        if proof != original.snapshot(reference_root, runtime, rev, args.java_proof):
            raise ValueError('Original sources changed during workbench execution')
        live['released'] = list(range(19074, 19078))
        receipt = output.parent / 'liuren-processes.json'
        with receipt.open('xb') as stream:
            stream.write(original.active.encoded(live))
    return subprocess.run(['node', str(ROOT / 'scripts/audit/replay-technique-workbench-liuren.mjs'), 'report', str(reference_root),
                           str(output)], cwd=ROOT, check=False, timeout=90).returncode


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--candidate', type=Path, required=True)
    parser.add_argument('--candidate-sha256', required=True)
    parser.add_argument('--run-id', required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--reference-revision', help='Exact target commit in the designated reference checkout')
    parser.add_argument('--runtime', type=Path, help='Verified installed Windows runtime root')
    parser.add_argument('--java-proof', type=Path, help='Verified Java classpath for the selected revision')
    parser.add_argument('--casts', action='store_true', help='also capture every cast selector choice and five archive reopens')
    sys.exit(run(parser.parse_args()))
