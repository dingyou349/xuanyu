import base64
import gzip
import importlib
import json
from pathlib import Path
import sys
import tempfile
import unittest
from types import SimpleNamespace
from unittest.mock import patch

AUDIT = Path(__file__).resolve().parents[1] / 'audit'
sys.path.insert(0, str(AUDIT))
projection = importlib.import_module('project-technique-capture')


class TechniqueProjectionTest(unittest.TestCase):
    def test_pending_consumer_scenarios_keep_active_seeds_and_full_witnesses(self):
        capture = projection.source_order
        coverage = {'schemaVersion': 1, 'lane': 'browser', 'entries': [
            {'sourceId': 'source#consumer:0', 'cases': [{'id': 'first'}]},
        ]}
        before = {'checkout': {}, 'pythonPackageSha256': 'python', 'javaPackageProofSha256': 'java'}
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            target = root / 'target'
            target.mkdir()
            args = SimpleNamespace(consumer_dir=target / 'consumers', consumer_lane='browser', paired_scenarios=True,
                                   java_proof=target / 'java-proof.json', seed_revision=None, port=18984,
                                   first_repetition=1, repetitions=2)
            with (patch.object(capture, 'ROOT', root), patch.object(capture, 'snapshot', return_value=before),
                  patch.object(capture.subprocess, 'check_output', return_value=json.dumps(coverage).encode()) as planner,
                  patch.object(capture, 'capture_run') as record):
                capture.capture_paired_consumers(args, root, root, 'target-version', 'active-version')
            self.assertIn('--paired-scenarios', planner.call_args.args[0])
            self.assertEqual(json.loads((args.consumer_dir / 'consumer-projection.json').read_bytes()), coverage)
            self.assertEqual(record.call_count, 2)
            for repetition, invocation in enumerate(record.call_args_list, start=1):
                self.assertEqual(invocation.args[0].name, f'repetition-{repetition}')
                self.assertEqual(invocation.args[1]['seedRevision'], 'active-version')
                self.assertTrue(invocation.kwargs['retain_all'])
                self.assertEqual(invocation.kwargs['seed_revision'], 'active-version')

    def test_appended_case_requires_the_reviewed_request_bytes_and_wire(self):
        raw = b'{"result":[1,2]}'
        request = '{"option":true}'
        request_sha = projection.formal.digest(request.encode())
        response_sha = projection.formal.digest(raw)
        case = {'id': 'default', 'requestText': request, 'requestSha256': request_sha}
        entry = {'sourceId': 'new-source', 'referenceKind': 'java-direct', 'referenceEndpoint': '/new'}
        response = {'index': 0, 'fullIndex': 0, 'sourceId': entry['sourceId'], 'caseId': case['id'],
                    'kind': entry['referenceKind'], 'endpoint': '/new', 'requestText': request,
                    'requestSha256': request_sha, 'httpStatus': 200, 'responseHeaders': {}, 'encrypted': False,
                    'rawBodyBase64': base64.b64encode(raw).decode(), 'decodedText': raw.decode(),
                    'rawBodySha256': response_sha, 'decodedSha256': response_sha,
                    'startedUtc': '2026-12-06T00:00:00Z', 'finishedUtc': '2026-12-06T00:00:01Z'}
        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp)
            evidence = 'responses/00000.json.gz'
            (folder / 'responses').mkdir()
            packed = gzip.compress(json.dumps(response).encode())
            (folder / evidence).write_bytes(packed)
            observation = {**response, 'recording': None, 'archivedStatus': None, 'archivedDecodedSha256': None,
                           'evidence': evidence, 'evidenceSha256': projection.formal.digest(packed)}
            decoded = projection.read_case(folder, json.dumps(observation), 0, entry, case, case)
            self.assertEqual(decoded['rawBodyBase64'], response['rawBodyBase64'])
            with self.assertRaisesRegex(ValueError, 'request bytes'):
                projection.read_case(folder, json.dumps(observation), 0, entry, case, {**case, 'requestText': '{}'})
            (folder / evidence).write_bytes(packed + b'changed')
            with self.assertRaisesRegex(ValueError, 'wire response file'):
                projection.read_case(folder, json.dumps(observation), 0, entry, case, case)

    def test_reviewed_comparator_preserves_array_order(self):
        def response(text):
            return {'httpStatus': 200, 'decodedText': text, 'decodedSha256': projection.formal.digest(text.encode())}

        policy = projection.active.FULL_RESPONSE
        entry = {'candidate': {'endpoint': '/new'}, 'referenceEndpoint': '/new'}
        with projection.comparator(AUDIT) as compare:
            a = response('{"result":[1,2]}')
            reordered = compare(a, response('{"result":[2,1]}'), policy, entry, [])
            self.assertFalse(reordered['strict']['ok'])
            self.assertFalse(reordered['release']['ok'])
            self.assertTrue(compare(a, response('{"result": [1, 2]}'), policy, entry, [])['strict']['ok'])


if __name__ == '__main__':
    unittest.main()
