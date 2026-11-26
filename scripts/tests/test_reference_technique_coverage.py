"""Coverage must identify a real final source and an executed same-input comparison."""
import copy
import hashlib
import importlib.util
import json
from pathlib import Path
import unittest

MODULE = Path(__file__).resolve().parents[1] / 'audit/reference-technique-coverage.py'


def sha(value):
    return hashlib.sha256(value).hexdigest()


class TechniqueCoverageTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        spec = importlib.util.spec_from_file_location('reference_technique_coverage', MODULE)
        cls.module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.module)

    def setUp(self):
        self.source = {'id': 'java:controller:Sample.chart', 'language': 'java',
                       'source': {'path': 'controller/Sample.java', 'sha256': 'a' * 64, 'line': 4},
                       'symbol': 'Sample.chart', 'paths': ['/sample/chart'], 'mapping': 'chart',
                       'implementation': {'status': 'identified'}}
        self.inventory = {'entries': [self.source]}
        request_text = '{"date":"1990-01-01","value":9007199254740993}'
        decoded_text = '{"ResultCode":0,"Result":{"value":9007199254740993}}'
        self.recorded = {'id': 'default', 'endpoint': '/sample/chart', 'requestText': request_text,
                         'requestSha256': sha(request_text.encode()), 'httpStatus': 200,
                         'rawBodyBase64': 'e30=', 'rawBodySha256': sha(b'{}'),
                         'decodedText': decoded_text, 'decodedSha256': sha(decoded_text.encode())}
        self.recording = {'meta': {'source': 'java-direct', 'complete': True, 'faults': 0,
                                   'sourceUnchanged': True, 'runtimeUnchanged': True, 'inputsUnchanged': True,
                                   'caseCount': 1, 'planned': 1, 'origin': 'http://127.0.0.1:9999',
                                   'sourceHashes': {'controller/Sample.java': 'a' * 64},
                                   'sourceBuildVerified': False,
                                   'processArtifactIdentityVerified': False,
                                   'runtimeJarCandidates': {'sample.jar': 'b' * 64}},
                          'cases': [self.recorded]}
        self.files = {}
        self.add_recording()
        self.entry = {'sourceId': self.source['id'], 'referenceKind': 'java-direct',
                      'referenceEndpoint': '/sample/chart',
                      'candidate': {'adapter': 'native-endpoint', 'endpoint': 'sample/chart'},
                      'requiredScenarios': ['default'],
                      'scenarioNotes': {'scope': 'Default source request; additional options pending review.'},
                      'cases': [{'id': 'default', 'scenarios': ['default'],
                                 'recording': {'path': 'source.json', 'sha256': sha(self.files['source.json']),
                                               'index': 0, 'id': 'default'},
                                 'comparison': {'mode': 'full-json', 'referencePointer': '',
                                                'candidatePointer': '', 'numericPolicy': 'exact',
                                                'excludedPointers': []}}]}
        self.coverage = {'schemaVersion': 1,
                         'inventoryAnchorSha256': self.module.inventory_anchor_sha256(self.inventory),
                         'entries': [self.entry]}

    def add_recording(self):
        self.files['source.json'] = (json.dumps(self.recording) + '\n').encode()

    def audit(self):
        return self.module.audit_coverage(self.inventory, self.coverage, self.files.__getitem__)

    def assert_issue(self, result, code):
        self.assertFalse(result['ok'], result)
        self.assertIn(code, [x['code'] for x in result['issues']], result)

    def test_complete_recorded_default_is_recorded_not_runtime_verified(self):
        result = self.audit()
        self.assertTrue(result['ok'], result)
        self.assertEqual(result['recordedSources'], 1)
        self.assertEqual(result['verifiedSources'], 0)
        self.assertIn('sourceBuildVerified=false', result['limitations'])

    def test_missing_duplicate_unknown_and_out_of_scope_cannot_count(self):
        self.coverage['entries'] = []
        self.assert_issue(self.audit(), 'SOURCE_COVERAGE_MISSING')
        self.coverage['entries'] = [self.entry, copy.deepcopy(self.entry)]
        self.assert_issue(self.audit(), 'SOURCE_COVERAGE_DUPLICATE')
        self.coverage['entries'] = [dict(self.entry, sourceId='unknown')]
        self.assert_issue(self.audit(), 'SOURCE_COVERAGE_UNKNOWN')
        self.coverage['entries'] = [self.entry]
        self.source['implementation']['status'] = 'out-of-scope'
        self.assert_issue(self.audit(), 'SOURCE_COVERAGE_OUT_OF_SCOPE')

    def test_helper_or_wrong_language_is_not_final_http_evidence(self):
        self.entry['referenceKind'] = 'python-helper'
        result = self.audit()
        self.assert_issue(result, 'REFERENCE_KIND_INVALID')
        self.assertEqual(result['recordedSources'], 0)
        self.entry['referenceKind'] = 'python-direct'
        self.assert_issue(self.audit(), 'REFERENCE_LANGUAGE_MISMATCH')

    def test_source_endpoint_and_source_hash_must_match_inventory(self):
        self.entry['referenceEndpoint'] = '/other'
        self.assert_issue(self.audit(), 'REFERENCE_ENDPOINT_MISMATCH')
        self.entry['referenceEndpoint'] = '/sample/chart'
        self.recording['meta']['sourceHashes']['controller/Sample.java'] = 'c' * 64
        self.add_recording()
        self.entry['cases'][0]['recording']['sha256'] = sha(self.files['source.json'])
        self.assert_issue(self.audit(), 'REFERENCE_SOURCE_DRIFT')

    def test_bytes_input_response_and_recording_counts_are_guarded(self):
        for field, value, code in [('requestSha256', '0' * 64, 'REQUEST_HASH_MISMATCH'),
                                   ('rawBodySha256', '0' * 64, 'RAW_RESPONSE_HASH_MISMATCH'),
                                   ('decodedSha256', '0' * 64, 'DECODED_RESPONSE_HASH_MISMATCH')]:
            with self.subTest(field=field):
                old = self.recorded[field]
                self.recorded[field] = value
                self.add_recording()
                self.entry['cases'][0]['recording']['sha256'] = sha(self.files['source.json'])
                self.assert_issue(self.audit(), code)
                self.recorded[field] = old
        self.recording['meta']['planned'] = 2
        self.add_recording()
        self.entry['cases'][0]['recording']['sha256'] = sha(self.files['source.json'])
        self.assert_issue(self.audit(), 'RECORDING_INCOMPLETE')

    def test_scenario_omissions_and_broad_comparison_relaxations_are_rejected(self):
        self.entry['requiredScenarios'].append('boundary')
        self.assert_issue(self.audit(), 'SCENARIO_COVERAGE_MISSING')
        self.entry['requiredScenarios'] = ['default']
        self.entry['cases'][0]['comparison']['numericPolicy'] = 'global-1e-4'
        self.assert_issue(self.audit(), 'COMPARISON_INVALID')
        self.entry['cases'][0]['comparison']['numericPolicy'] = 'exact'
        self.entry['cases'][0]['comparison']['excludedPointers'] = ['/Result']
        self.assert_issue(self.audit(), 'COMPARISON_INVALID')

    def test_source_id_changed_in_inventory_requires_reviewed_anchor_update(self):
        self.source['source']['line'] += 1
        self.assert_issue(self.audit(), 'INVENTORY_ANCHOR_DRIFT')

    def test_rectification_measurement_policy_is_scoped_to_its_source_and_field(self):
        policy = self.entry['cases'][0]['comparison']
        policy['measurement'] = {'kind': 'india-rectify-elapsed-ms', 'pointer': '/Result/elapsedMs'}
        self.assert_issue(self.audit(), 'COMPARISON_INVALID')
        self.source['symbol'] = 'IndiaChartController.rectify'
        self.source['paths'] = ['/india/rectify']
        self.source['id'] = 'java:controller:IndiaChartController.rectify'
        self.entry['sourceId'] = self.source['id']
        self.entry['referenceEndpoint'] = '/india/rectify'
        self.recorded['endpoint'] = '/india/rectify'
        self.recorded['decodedText'] = '{"ResultCode":0,"Result":{"elapsedMs":5.4,"available":true}}'
        self.recorded['decodedSha256'] = sha(self.recorded['decodedText'].encode())
        self.add_recording()
        self.entry['cases'][0]['recording']['sha256'] = sha(self.files['source.json'])
        self.coverage['inventoryAnchorSha256'] = self.module.inventory_anchor_sha256(self.inventory)
        self.assertTrue(self.audit()['ok'])
        for change in [dict(policy['measurement'], pointer='/Result'),
                       dict(policy['measurement'], kind='any-number')]:
            previous = policy['measurement']
            policy['measurement'] = change
            self.assert_issue(self.audit(), 'COMPARISON_INVALID')
            policy['measurement'] = previous
        policy['excludedPointers'] = ['/Result/elapsedMs']
        self.assert_issue(self.audit(), 'COMPARISON_INVALID')
        policy['excludedPointers'] = []
        self.recorded['decodedText'] = '{"ResultCode":0,"Result":{"elapsedMs":"5.4"}}'
        self.recorded['decodedSha256'] = sha(self.recorded['decodedText'].encode())
        self.add_recording()
        self.entry['cases'][0]['recording']['sha256'] = sha(self.files['source.json'])
        self.assert_issue(self.audit(), 'MEASUREMENT_INVALID')

    def test_a_success_count_or_skipped_report_does_not_prove_execution(self):
        result = self.module.audit_execution(self.audit(), {'status': 'passed',
            'counts': {'collected': 1, 'passed': 1, 'failed': 0, 'skipped': 0, 'todo': 0},
            'cases': [{'sourceId': self.source['id'], 'id': 'default', 'status': 'skipped'}]})
        self.assert_issue(result, 'EXECUTION_INCOMPLETE')

    def test_complete_execution_binds_request_reference_and_comparison_hashes(self):
        audited = self.audit()
        case = dict(audited['expectedCases'][0], status='passed')
        report = {'status': 'passed', 'complete': True, 'inputSnapshot': {'unchanged': True},
                  'candidateIdentity': {'beforeVerified': True, 'afterVerified': True},
                  'counts': {'collected': 1, 'passed': 1, 'failed': 0, 'skipped': 0, 'todo': 0, 'cancelled': 0},
                  'cases': [case]}
        result = self.module.audit_execution(audited, report)
        self.assertTrue(result['ok'], result)
        self.assertEqual(result['verifiedSources'], 1)
        case['requestSha256'] = '0' * 64
        self.assert_issue(self.module.audit_execution(audited, report), 'EXECUTION_INCOMPLETE')
        case['requestSha256'] = audited['expectedCases'][0]['requestSha256']
        report['inputSnapshot']['unchanged'] = False
        self.assert_issue(self.module.audit_execution(audited, report), 'EXECUTION_INCOMPLETE')


if __name__ == '__main__':
    unittest.main()
