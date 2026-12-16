"""Coverage must identify a real final source and an executed same-input comparison."""
import ast
import base64
import copy
import hashlib
import gzip
import importlib.util
import json
from argparse import Namespace
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch
from _loader import load_script_module

MODULE = Path(__file__).resolve().parents[1] / 'audit/reference-technique-coverage.py'

def sha(value):
    return hashlib.sha256(value).hexdigest()

class TechniqueCoverageTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.module = load_script_module('reference_technique_coverage', MODULE)

    def setUp(self):
        self.source = {'id': 'java:controller:Sample.chart', 'language': 'java',
                       'source': {'path': 'controller/Sample.java', 'sha256': 'a' * 64, 'line': 4},
                       'symbol': 'Sample.chart', 'paths': ['/sample/chart'], 'mapping': 'chart',
                       'implementation': {'status': 'identified'}}
        self.inventory = {'sourceRoot': 'C:/reference/project', 'entries': [self.source]}
        request_text = '{"date":"1990-01-01","value":9007199254740993}'
        decoded_text = '{"ResultCode":0,"Result":{"value":9007199254740993}}'
        self.recorded = {'id': 'default', 'endpoint': '/sample/chart', 'requestText': request_text,
                         'requestSha256': sha(request_text.encode()), 'httpStatus': 200,
                         'rawBodyBase64': 'e30=', 'rawBodySha256': sha(b'{}'),
                         'decodedText': decoded_text, 'decodedSha256': sha(decoded_text.encode())}
        self.recording = {'meta': {'source': 'java-direct', 'complete': True, 'faults': 0,
                                   'sourceUnchanged': True, 'runtimeUnchanged': True, 'inputsUnchanged': True,
                                   'caseCount': 1, 'planned': 1, 'origin': 'http://127.0.0.1:9999',
                                   'referenceRoot': self.inventory['sourceRoot'],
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

    def test_formal_prefix_audits_each_preceding_case_without_reading_later_recordings(self):
        self.entry['requiredScenarios'].append('boundary')
        last = copy.deepcopy(self.entry['cases'][0])
        last.update(id='later', scenarios=['boundary'])
        last['recording']['path'] = 'not-read.json'
        self.entry['cases'].append(last)
        other = {**self.source, 'id': 'unreached'}
        self.inventory['entries'].append(other)
        self.coverage['inventoryAnchorSha256'] = self.module.inventory_anchor_sha256(self.inventory)
        source_id = self.source['id']
        result = self.module.audit_coverage(self.inventory, self.coverage, self.files.__getitem__,
                                            through_case=(source_id, 'default'))
        self.assertTrue(result['ok'], result)
        self.assertEqual(result['orderedPrefix'], {'sourceId': source_id, 'caseId': 'default', 'count': 1, 'total': 2})
        self.assertEqual([row['id'] for row in result['expectedCases']], ['default'])
        self.assert_issue(self.audit(), 'RECORDING_INVALID')
        with self.assertRaisesRegex(ValueError, 'absent'):
            self.module.audit_coverage(self.inventory, self.coverage, self.files.__getitem__,
                                       through_case=(other['id'], 'default'))

    def test_recordings_must_name_the_source_in_the_inventory_even_with_matching_hashes(self):
        for recorded in [None, '', 'project', 'C:/elsewhere/project', 'C:/reference/project/../other']:
            with self.subTest(recorded=recorded):
                self.recording['meta']['referenceRoot'] = recorded
                self.add_recording()
                self.entry['cases'][0]['recording']['sha256'] = sha(self.files['source.json'])
                self.assert_issue(self.audit(), 'REFERENCE_ROOT_MISMATCH')
        self.recording['meta']['referenceRoot'] = r'c:\Reference\PROJECT'
        self.add_recording()
        self.entry['cases'][0]['recording']['sha256'] = sha(self.files['source.json'])
        self.assertTrue(self.audit()['ok'])
        del self.inventory['sourceRoot']
        self.assert_issue(self.audit(), 'REFERENCE_ROOT_MISMATCH')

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

    def test_stateful_sources_require_separate_replay_and_are_not_stateless_cases(self):
        self.source['implementation'].update(status='identified', replayMode='stateful-http')
        self.assert_issue(self.audit(), 'SOURCE_COVERAGE_OUT_OF_SCOPE')
        self.coverage['entries'] = []
        self.assertTrue(self.audit()['ok'])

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

    def test_dice_set_policy_requires_the_source_symbol_and_endpoint(self):
        self.entry['cases'][0]['comparison']['sourceSets'] = 'predict-dice-v1'
        self.assert_issue(self.audit(), 'COMPARISON_INVALID')
        self.source['symbol'] = 'PredictiveController.dice'
        self.source['paths'] = ['/predict/dice']
        self.entry['referenceEndpoint'] = '/predict/dice'
        self.entry['candidate']['endpoint'] = 'reference/java/predict/dice'
        self.recorded['endpoint'] = '/predict/dice'
        self.add_recording()
        self.entry['cases'][0]['recording']['sha256'] = sha(self.files['source.json'])
        self.coverage['inventoryAnchorSha256'] = self.module.inventory_anchor_sha256(self.inventory)
        self.assertTrue(self.audit()['ok'])
        for invalid_policy in ('all-arrays', None, {}):
            self.entry['cases'][0]['comparison']['sourceSets'] = invalid_policy
            self.assert_issue(self.audit(), 'COMPARISON_INVALID')
        self.entry['cases'][0]['comparison']['sourceSets'] = 'predict-dice-v1'
        self.source['symbol'] = 'PredictiveController.pd'
        self.coverage['inventoryAnchorSha256'] = self.module.inventory_anchor_sha256(self.inventory)
        self.assert_issue(self.audit(), 'COMPARISON_INVALID')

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

    def test_upstream_execution_needs_a_passed_reference_assertion(self):
        audited = self.audit()
        audited['expectedCases'][0]['upstreamTest'] = 'source-test'
        row = dict(audited['expectedCases'][0], status='passed')
        report = {'status': 'passed', 'complete': True, 'inputSnapshot': {'unchanged': True},
                  'candidateIdentity': {'beforeVerified': True, 'afterVerified': True},
                  'counts': {'collected': 1, 'passed': 1, 'failed': 0, 'skipped': 0, 'todo': 0, 'cancelled': 0},
                  'cases': [row]}
        self.assert_issue(self.module.audit_execution(audited, report), 'EXECUTION_INCOMPLETE')
        row['referenceAssertion'] = {'status': 'failed', 'error': 'Source not reproducible'}
        self.assert_issue(self.module.audit_execution(audited, report), 'EXECUTION_INCOMPLETE')
        row['referenceAssertion'] = {'status': 'passed'}
        self.assertTrue(self.module.audit_execution(audited, report)['ok'])

    def test_pinned_release_rejects_missing_or_different_recording_revision(self):
        revision = '2' * 40
        def audit():
            return self.module.audit_coverage(self.inventory, self.coverage, self.files.__getitem__,
                                              reference_revision=revision)
        self.assert_issue(audit(), 'REFERENCE_REVISION_MISMATCH')
        for recorded, expected in [('1' * 40, False), (revision, True)]:
            self.recording['meta']['referenceRevision'] = recorded
            self.add_recording()
            self.entry['cases'][0]['recording']['sha256'] = sha(self.files['source.json'])
            result = audit()
            self.assertEqual(result['ok'], expected)
            self.assertEqual(result['referenceRevision'], revision)
        report = {'status': 'passed', 'complete': True, 'inputSnapshot': {'unchanged': True},
                  'candidateIdentity': {'beforeVerified': True, 'afterVerified': True},
                  'counts': {'collected': 1, 'passed': 1, 'failed': 0, 'skipped': 0, 'todo': 0, 'cancelled': 0},
                  'cases': [dict(result['expectedCases'][0], status='passed')]}
        self.assert_issue(self.module.audit_execution(result, report), 'EXECUTION_INCOMPLETE')
        report['referenceRevision'] = revision
        self.assertTrue(self.module.audit_execution(result, report)['ok'])

    def test_unified_execution_requires_every_case_and_the_same_candidate_binary(self):
        revision = '1' * 40
        binary = 'a' * 64
        self.recording['meta']['referenceRevision'] = revision
        self.add_recording()
        self.entry['cases'][0]['recording']['sha256'] = sha(self.files['source.json'])
        audit = self.module.audit_coverage(self.inventory, self.coverage, self.files.__getitem__,
                                           reference_revision=revision)
        first = audit['expectedCases'][0]
        second = dict(first, sourceId='another-source', id='edge')
        audit['expectedCases'].append(second)
        audit.update(requiredSources=2, recordedSources=2)

        def report(case, status='passed'):
            failed = status == 'failed'
            identity = {'ok': True, 'observed': {'sha256': binary}}
            coverage_path = 'batch.coverage.json'
            self.files[coverage_path] = json.dumps({'entries': [
                {'sourceId': row['sourceId'], 'candidate': self.entry['candidate']}
                for row in (first, second)
            ]}).encode()
            before = {coverage_path: sha(self.files[coverage_path])}
            gate = {'id': 'reference-techniques', 'status': status, 'complete': True,
                    'selection': [case['sourceId']], 'referenceRevision': revision, 'diagnostics': [],
                    'candidateIdentity': {'beforeVerified': True, 'afterVerified': True},
                    'identityBefore': copy.deepcopy(identity), 'identityAfter': copy.deepcopy(identity),
                    'process': {'cwd': str(self.module.ROOT),
                                'command': ['python', '--coverage', str(self.module.ROOT / coverage_path)]},
                    'inputSnapshot': {'unchanged': True, 'before': before, 'after': dict(before)},
                    'cases': [dict(case, status=status)],
                    'counts': {'collected': 1, 'passed': int(not failed), 'failed': int(failed),
                               'skipped': 0, 'todo': 0, 'cancelled': 0}}
            return {'gates': [gate], 'collection': {'ok': True}, 'inputSnapshot': {'unchanged': True}}

        def merge(coverage, reports, binary_sha256):
            return self.module.audit_workflow_executions(coverage, reports, binary_sha256, self.files.__getitem__)

        one, two = report(first), report(second)
        final = merge(audit, [one, two], binary)
        self.assertTrue(final['ok'], final)
        self.assertEqual(final['verifiedSources'], 2)
        self.assertEqual(final['executionCounts'], {'expected': 2, 'observed': 2, 'passed': 2, 'failed': 0})
        different = merge(audit, [one, report(second, 'failed')], binary)
        self.assert_issue(different, 'EXECUTION_DIFFERENCES')
        self.assertEqual(different['verifiedSources'], 1)
        self.assertEqual(different['executionCounts']['failed'], 1)
        duplicate = merge(audit, [one, one, two], binary)
        self.assert_issue(duplicate, 'EXECUTION_CASE_DUPLICATE')
        missing = merge(audit, [one], binary)
        self.assert_issue(missing, 'EXECUTION_CASE_MISSING')
        two['gates'][0]['identityAfter']['observed']['sha256'] = 'b' * 64
        self.assert_issue(merge(audit, [one, two], binary), 'EXECUTION_BATCH_INVALID')
        two['gates'][0]['identityAfter']['observed']['sha256'] = binary
        two['gates'][0]['cases'][0]['comparisonSha256'] = 'c' * 64
        self.assert_issue(merge(audit, [one, two], binary), 'EXECUTION_CASE_MISMATCH')
        two['gates'][0]['cases'][0]['comparisonSha256'] = second['comparisonSha256']
        old = self.files['batch.coverage.json']
        self.files['batch.coverage.json'] = old.replace(b'sample/chart', b'other/route')
        self.assert_issue(merge(audit, [one, two], binary), 'EXECUTION_BATCH_INVALID')
        for batch in (one, two):
            snapshot = batch['gates'][0]['inputSnapshot']
            for stage in ('before', 'after'):
                snapshot[stage]['batch.coverage.json'] = sha(self.files['batch.coverage.json'])
        self.assert_issue(merge(audit, [one, two], binary), 'EXECUTION_CASE_MISMATCH')

    def refresh_module(self):
        script = MODULE.with_name('refresh-technique-recordings.py')
        module = load_script_module('refresh_technique_recordings', script)
        return module

    def test_upgrade_impact_replays_forwarded_java_when_shared_python_changes(self):
        inventory = self.refresh_module().catalogue
        current = [
            {'id': 'java-1', 'language': 'java', 'source': {'path': 'astrostudysrv/src/main/java/ChartController.java'}},
            {'id': 'python-1', 'language': 'python', 'source': {'path': 'astropy/websrv/webchartsrv.py'}},
        ]
        shared = 'astropy/astrostudy/clock.py'
        declared = 'astropy/websrv/webchartsrv.py'
        upstream_case = 'astropy/tests/test_clock.py'
        impact = inventory.upgrade_impact([shared, declared, upstream_case, 'astrostudyui/src/App.jsx'], current)
        self.assertEqual(impact['directSources'], ['python-1'])
        self.assertEqual(impact['backendReplaySources'], ['java-1', 'python-1'])
        self.assertEqual(impact['upstreamTestInputs'], [upstream_case])
        self.assertEqual(impact['runtimePaths']['python'], [shared, declared])
        java = inventory.upgrade_impact(['astrostudysrv/a/src/main/resources/service.xml'], current)
        self.assertEqual(java['backendReplaySources'], ['java-1'])
        packaging = inventory.upgrade_impact(['start_xuanyu_local.sh', 'vendor/swisseph.pyd'], current)
        self.assertEqual(packaging['backendReplaySources'], ['java-1', 'python-1'])
        unknown = inventory.upgrade_impact(['launchers/swisseph.toml'], current)
        self.assertEqual(unknown['unclassifiedPaths'], ['launchers/swisseph.toml'])
        self.assertEqual(unknown['backendReplaySources'], ['java-1', 'python-1'])
        data = inventory.upgrade_impact(['astropy/astrostudy/readings/table.md'], current)
        self.assertEqual(data['backendReplaySources'], ['java-1', 'python-1'])
        tests = inventory.upgrade_impact([upstream_case, 'astrostudysrv/a/src/test/java/ChartTest.java'], current)
        self.assertEqual(tests['backendReplaySources'], [])
        self.assertEqual(len(tests['upstreamTestInputs']), 2)

    def test_upgrade_impact_recognizes_vendored_tests_and_preserves_runtime_scope(self):
        inventory = self.refresh_module().catalogue
        sources = [{'id': 'java', 'language': 'java', 'source': {'path': 'controller.java'}},
                   {'id': 'python', 'language': 'python', 'source': {'path': 'controller.py'}}]
        test_inputs = ['vendor/test_month_pillar_boundary.py', 'vendor/kinqimen/test_qimen_calendar.py',
                       'vendor/kinastro/astro/tieban/tests/test_tieban.py',
                       'vendor/kinwangji/tests/data/expected.json', 'flatlib-ctrad2/tests/testchart.py']
        impact = inventory.upgrade_impact(test_inputs, sources)
        self.assertEqual(impact['upstreamTestInputs'], sorted(test_inputs))
        self.assertEqual(impact['backendReplaySources'], [])
        runtime = 'vendor/kinastro/astro/qizheng/financial/backtesting.py'
        impact = inventory.upgrade_impact([runtime, *test_inputs], sources)
        self.assertEqual(impact['runtimePaths']['shared'], [runtime])
        self.assertEqual(impact['backendReplaySources'], ['java', 'python'])

    def test_upgrade_impact_pins_nested_checkout_and_separates_other_backend_review(self):
        inventory = self.refresh_module().catalogue
        with tempfile.TemporaryDirectory() as directory:
            repo = Path(directory)
            source = repo / 'runtime'
            websrv = source / 'astropy/websrv'
            websrv.mkdir(parents=True)
            declaration = websrv / 'webchart.py'
            code = 'class Chart:\n    @cherrypy.expose\n    def index(self):\n        pass\n'
            declaration.write_text(code, encoding='utf-8')
            (websrv / 'webmanual.py').write_text(code.replace('Chart', 'Manual'), encoding='utf-8')
            (websrv / 'webtech.py').write_text(code.replace('Chart', 'Tech'), encoding='utf-8')

            def git(*args):
                return subprocess.check_output(['git', '-C', str(repo), '-c', 'user.name=Tests',
                                                '-c', 'user.email=tests@example.invalid',
                                                '-c', 'core.hooksPath=/dev/null', *args], stderr=subprocess.PIPE).decode().strip()

            git('init', '--quiet')
            tests = source / 'vendor' / 'tests'
            tests.mkdir(parents=True)
            removed = tests / 'test_retired.py'
            updated = tests / 'expected.json'
            removed.write_text('assert True\n', encoding='utf-8')
            updated.write_bytes(b'1')
            git('add', '--all')
            git('commit', '-qm', 'baseline')
            before = git('rev-parse', 'HEAD')
            existing = inventory.extract(source)
            chart, manual, tech = existing
            chart['implementation'].update(status='identified', replayMode='stateful-http',
                                           notes='Separate health contract.')
            manual['implementation'].update(status='out-of-scope', notes='External service review.')
            (repo / 'launcher.ps1').write_text('exit 0\n', encoding='utf-8')
            (websrv / 'webnew.py').write_text(code.replace('Chart', 'New'), encoding='utf-8')
            added = tests / 'test_new.py'
            removed.unlink()
            updated.write_bytes(b'2')
            added.write_text('assert 2 > 1\n', encoding='utf-8')
            git('add', '--all')
            git('commit', '-qm', 'upgrade')
            (websrv / 'webignored.py').write_text(code.replace('Chart', 'Untracked'), encoding='utf-8')
            baseline = {'schemaVersion': 1, 'entries': existing}
            report = inventory.read_upgrade_impact(source, baseline, before, 'HEAD')
            test_changes = {row['path']: row for row in report['upstreamTestChanges']}
            self.assertEqual(sorted(test_changes), report['upstreamTestInputs'])
            for path, status, old, new in [
                (added, 'A', None, git('rev-parse', 'HEAD:runtime/vendor/tests/test_new.py')),
                (updated, 'M', git('rev-parse', before + ':runtime/vendor/tests/expected.json'),
                 git('rev-parse', 'HEAD:runtime/vendor/tests/expected.json')),
                (removed, 'D', git('rev-parse', before + ':runtime/vendor/tests/test_retired.py'), None),
            ]:
                key = path.relative_to(source).as_posix()
                self.assertEqual(test_changes[key], dict(path=key, status=status, beforeObject=old, afterObject=new))
            self.assertEqual(report['outerRepositoryPaths'], ['launcher.ps1'])
            self.assertEqual(report['declarations']['currentCount'], 4)
            self.assertEqual(len(report['declarations']['added']), 1)
            self.assertEqual(report['otherBackendReview'], [
                {'sourceId': chart['id'], 'reason': 'Separate health contract.',
                 'replayMode': 'stateful-http'},
                {'sourceId': manual['id'], 'reason': 'External service review.'}])
            self.assertEqual(self.refresh_module().required_sources(baseline), {tech['id']: 'python'})
            new_source = report['declarations']['added'][0]['id']
            self.assertEqual(report['techniqueReplaySources'], [tech['id']])
            self.assertEqual(report['statefulReplaySources'], [chart['id']])
            self.assertEqual(report['manualReviewSources'], [manual['id']])
            self.assertEqual(report['unclassifiedSources'], [new_source])
            classified = (report['techniqueReplaySources'] + report['statefulReplaySources']
                          + report['manualReviewSources'] + report['unclassifiedSources'])
            self.assertCountEqual(classified, report['backendReplaySources'])
            # The inventory supplies ownership. Git supplies both sides of the version change.
            baseline['entries'][0]['source']['sha256'] = '0' * 64
            same = inventory.read_upgrade_impact(source, baseline, 'HEAD', 'HEAD')
            for kind in ('added', 'removed', 'changed'):
                self.assertEqual(same['declarations'][kind], [])
            (repo / 'README.md').write_text('release notes', encoding='utf-8')
            (websrv / 'webnew.py').unlink()
            git('add', '--all', '--', 'README.md', 'runtime/astropy/websrv/webnew.py')
            git('commit', '-qm', 'retire one route')
            retired = inventory.read_upgrade_impact(source, baseline, report['toRevision'], 'HEAD')
            self.assertEqual([r['id'] for r in retired['declarations']['removed']], [new_source])
            declaration.write_text(code + '# local edit\n', encoding='utf-8')
            committed = inventory.read_upgrade_impact(source, baseline, before, report['toRevision'],
                                                      committed_only=True)
            self.assertEqual(committed['declarations']['added'], report['declarations']['added'])
            self.assertIn(declaration.relative_to(repo).as_posix(), committed['workingTreePaths'])
            self.assertIn('runtime/astropy/websrv/webignored.py', committed['workingTreePaths'])
            with self.assertRaisesRegex(ValueError, 'target declarations'):
                inventory.read_upgrade_impact(source, baseline, before, 'HEAD')

    def prepare_python_refresh(self):
        self.source.update(id='python:controller.py:Sample.chart', language='python',
                           source={'path': 'controller.py', 'sha256': 'a' * 64, 'line': 4})
        self.entry.update(sourceId=self.source['id'], referenceKind='python-direct')
        self.recording['meta'].update(source='python-direct', sourceHashes={'controller.py': 'a' * 64})
        self.recorded['requestText'] = '{ "value": 9007199254740993 }'
        self.recorded['requestSha256'] = sha(self.recorded['requestText'].encode())
        self.add_recording()
        self.entry['cases'][0]['recording']['sha256'] = sha(self.files['source.json'])
        self.coverage['inventoryAnchorSha256'] = self.module.inventory_anchor_sha256(self.inventory)

    def test_refresh_reuses_audited_request_bytes_and_comparison_policy(self):
        refresh = self.refresh_module()
        self.prepare_python_refresh()
        selected = [self.source['id']]
        batch, hashes = refresh.reviewed_cases(self.inventory, self.coverage, selected, self.files.__getitem__)
        self.assertEqual(len(batch), 1)
        self.assertEqual(batch[0]['requestText'], '{ "value": 9007199254740993 }')
        self.assertEqual(batch[0]['caseId'], self.entry['cases'][0]['id'])
        self.assertEqual(hashes, {'source.json': sha(self.files['source.json'])})
        self.files['source.json'] += b' '
        with self.assertRaisesRegex(ValueError, 'RECORDING_HASH_MISMATCH'):
            refresh.reviewed_cases(self.inventory, self.coverage, selected, self.files.__getitem__)

    def test_repeat_plan_keeps_reviewed_bytes_and_cannot_replace_production_coverage(self):
        refresh = self.refresh_module()
        self.prepare_python_refresh()
        case_id = self.entry['cases'][0]['id']
        self.files['inventory.json'] = json.dumps(self.inventory).encode()
        self.files['coverage.json'] = json.dumps(self.coverage).encode()
        hashes = {name: sha(raw) for name, raw in self.files.items()}
        reviewed, _ = refresh.reviewed_cases(self.inventory, self.coverage, [self.source['id']], self.files.__getitem__)
        plan = {'version': 1, 'cases': reviewed, 'referenceKind': 'python-direct', 'inputHashes': hashes,
                'refresh': {'coverageSha256': hashes['coverage.json'], 'inventorySha256': hashes['inventory.json'],
                            'anchors': [self.source]}}
        for change in ({'requestText': '{}'}, {'endpoint': '/elsewhere'}, {'upstreamCase': {'test': 'invented'}}):
            tampered = {**plan, 'cases': [{**reviewed[0], **change}]}
            with self.assertRaisesRegex(ValueError, 'differs from audited input'):
                refresh.repeat_cases_plan(tampered, [case_id], self.files.__getitem__)
        with self.assertRaisesRegex(ValueError, 'transport differs from audited coverage'):
            refresh.repeat_cases_plan({**plan, 'referenceKind': 'java-direct'}, [case_id], self.files.__getitem__)
        capture = refresh.repeat_cases_plan(plan, [case_id, case_id], self.files.__getitem__)
        self.assertEqual(capture['caseIds'], [reviewed[0]['id'], reviewed[0]['id']])
        self.assertNotIn('cases', capture)
        self.assertNotIn('refresh', capture)
        self.assertEqual(capture['diagnostic'], 'repeated-reference-requests')
        with self.assertRaisesRegex(ValueError, 'diagnostic'):
            refresh.project_recording(json.dumps(capture).encode(), gzip.compress(b'{}'),
                                     'target/sample.json.gz', json.dumps(self.inventory).encode(), json.dumps(self.coverage).encode())
        with self.assertRaisesRegex(ValueError, 'unknown or ambiguous'):
            refresh.repeat_cases_plan(plan, ['unrecognized'], self.files.__getitem__)

        self.recording['meta']['diagnostic'] = capture['diagnostic']
        self.add_recording()
        self.entry['cases'][0]['recording']['sha256'] = sha(self.files['source.json'])
        result = self.module.audit_coverage(self.inventory, self.coverage, self.files.__getitem__)
        self.assertFalse(result['ok'])
        self.assertIn('DIAGNOSTIC_RECORDING_NOT_BASELINE', [issue['code'] for issue in result['issues']])

    def test_portable_worker_fixture_preserves_wire_text_and_requires_the_reviewed_worker(self):
        refresh = self.refresh_module()
        profile = {'referencePythonProfile': 'Fast:Observe:KeepSwiss'}
        meta = {**self.recording['meta'], 'referenceRevision': 'reviewed', 'upstreamAssertions': {'passed': 0, 'failed': 0},
                'diagnostic': 'repeated-reference-requests', 'runtimeIdentity': {'pairedPython': profile}}
        row = {**self.recorded, 'id': '01/default', 'sourceId': self.source['id'], 'caseId': 'default'}
        coverage = json.dumps(self.coverage).encode()
        receipt = {'path': 'worker.gz'}
        release = {'version': 1, 'referenceRevision': 'reviewed', 'coverage': 'coverage.json',
                   'coverageSha256': sha(coverage), 'rawSwissWorkerSequences': {'first': receipt}}
        files = {**self.files, 'coverage.json': coverage}

        def pin_capture():
            files['worker.gz'] = gzip.compress(json.dumps({'meta': meta, 'cases': [row]}).encode())
            receipt['sha256'] = sha(files['worker.gz'])

        pin_capture()
        projected = refresh.worker_sequence_fixture(release, files.__getitem__)['sequences']['first']
        self.assertEqual(projected['cases'][0]['decodedText'], row['decodedText'])
        self.assertEqual(projected['cases'][0]['requestText'], row['requestText'])
        self.assertNotIn('runtimeIdentity', projected['meta'])
        self.assertFalse(projected['meta']['sourceBuildVerified'])
        release['defaultSwissWorkerSequences'] = {'pool': receipt}
        config_source = 'astropy/websrv/webchartsrv.py'
        release['defaultSwissWorkerConfig'] = {'source': config_source, 'sha256': 'a' * 64, 'count': 30}
        with self.assertRaisesRegex(ValueError, 'incompatible worker'):
            refresh.worker_sequence_fixture(release, files.__getitem__)
        pool_meta = copy.deepcopy(meta)
        pool_meta['runtimeIdentity']['pairedPython']['referencePythonProfile'] = 'Fast:Off:KeepSwiss'
        pool_meta['sourceHashes'] = {config_source: 'a' * 64}
        files['pool.gz'] = gzip.compress(json.dumps({'meta': pool_meta, 'cases': [row]}).encode())
        release['defaultSwissWorkerSequences']['pool'] = {'path': 'pool.gz', 'sha256': sha(files['pool.gz'])}
        pooled = refresh.worker_sequence_fixture(release, files.__getitem__)['defaultPool']['pool']
        self.assertEqual(pooled['cases'], projected['cases'])
        release['defaultSwissWorkerConfig']['sha256'] = 'b' * 64
        with self.assertRaisesRegex(ValueError, 'worker configuration source'):
            refresh.worker_sequence_fixture(release, files.__getitem__)
        del release['defaultSwissWorkerSequences']
        with self.assertRaisesRegex(ValueError, 'checksum mismatch'):
            refresh.worker_sequence_fixture(release, {**files, 'worker.gz': b'changed'}.__getitem__)
        receipt['fullCoverage'] = {'path': 'coverage.json', 'sha256': sha(coverage)}
        self.assertEqual(refresh.worker_sequence_fixture(release, files.__getitem__)['sequences']['first'], projected)
        extra_case = copy.deepcopy(self.coverage)
        extra_case['entries'][0]['cases'].append({**self.entry['cases'][0], 'id': 'missing-row'})
        files['extra.json'] = json.dumps(extra_case).encode()
        receipt['fullCoverage'] = {'path': 'extra.json', 'sha256': sha(files['extra.json'])}
        with self.assertRaisesRegex(ValueError, 'full reviewed catalogue'):
            refresh.worker_sequence_fixture(release, files.__getitem__)
        del receipt['fullCoverage']
        profile['referencePythonProfile'] = 'Fast:ClearPhasis:ResetSwiss'
        pin_capture()
        with self.assertRaisesRegex(ValueError, 'incompatible worker'):
            refresh.worker_sequence_fixture(release, files.__getitem__)
        profile['referencePythonProfile'] = 'Fast:Observe:KeepSwiss'
        row['requestText'] = '{"different":true}'
        row['requestSha256'] = sha(row['requestText'].encode())
        pin_capture()
        with self.assertRaisesRegex(ValueError, 'reviewed request'):
            refresh.worker_sequence_fixture(release, files.__getitem__)
        row['requestText'], row['requestSha256'] = self.recorded['requestText'], self.recorded['requestSha256']
        row['decodedText'] = '{}'
        pin_capture()
        with self.assertRaisesRegex(ValueError, 'Unbound request or response'):
            refresh.worker_sequence_fixture(release, files.__getitem__)

    def test_worker_pair_requires_the_same_python_process_and_ordered_capture_windows(self):
        refresh = self.refresh_module()
        worker = {'pid': 100, 'port': 18894, 'startTicks': '1234567', 'executablePath': 'C:/ref/python.exe',
                  'sha256': 'a' * 64, 'listeners': [{'address': '127.0.0.1', 'pid': 100, 'port': 18894}],
                  'referencePythonProject': 'C:/ref/project', 'pythonBootstrapSha256': 'b' * 64,
                  'pythonLaunchSha256': 'c' * 64, 'referencePythonProfile': 'Fast:Observe:KeepSwiss'}
        python = {'source': 'python-direct', 'startedUtc': '2026-11-28T14:12:49.490Z',
                  'finishedUtc': '2026-11-28T14:13:05.183Z', 'runtimeIdentity': {'process': worker}}
        java = {'source': 'java-direct', 'startedUtc': '2026-11-28T14:13:05.508Z',
                'finishedUtc': '2026-11-28T14:13:26.844Z', 'runtimeIdentity': {'pairedPython': worker}}
        identity = refresh.paired_worker_identity(python, java)
        self.assertRegex(identity, '^[0-9a-f]{64}$')
        self.assertEqual(refresh.paired_worker_identity(python, copy.deepcopy(java)), identity)
        for change in ({'pid': 101}, {'startTicks': '1234568'}, {'pythonLaunchSha256': 'd' * 64},
                       {'referencePythonProject': 'D:/other'}, {'listeners': []}):
            with self.subTest(change=change), self.assertRaises(ValueError):
                refresh.paired_worker_identity(python, {**java, 'runtimeIdentity': {'pairedPython': {**worker, **change}}})
        for key in worker:
            with self.subTest(missing=key), self.assertRaises(ValueError):
                incomplete = {k: v for k, v in worker.items() if k != key}
                refresh.paired_worker_identity({**python, 'runtimeIdentity': {'process': incomplete}},
                                               {**java, 'runtimeIdentity': {'pairedPython': incomplete}})
        for change in ({'startTicks': int(worker['startTicks'])}, {'sha256': None},
                       {'pythonBootstrapSha256': 42}, {'executablePath': ' '}):
            with self.subTest(malformed=change), self.assertRaises(ValueError):
                invalid = {**worker, **change}
                refresh.paired_worker_identity({**python, 'runtimeIdentity': {'process': invalid}},
                                               {**java, 'runtimeIdentity': {'pairedPython': invalid}})
        with self.assertRaises(ValueError):
            refresh.paired_worker_identity({**python, 'runtimeIdentity': None}, java)
        for change in ({'startedUtc': python['startedUtc']}, {'finishedUtc': python['finishedUtc']},
                       {'startedUtc': '2026-11-28T14:13:05'}, {'source': 'python-direct'}):
            with self.subTest(change=change), self.assertRaises(ValueError):
                refresh.paired_worker_identity(python, {**java, **change})

    def test_protocol_fixture_reconstructs_exact_utf8_and_refuses_ambiguous_recordings(self):
        protocol = self.refresh_module().sibling('reference-protocol-fixture')
        for old, new in [('玄语', '玄星语'), ('星盘10.000000000000001', '星盘10.000000000000002'),
                         ('𠮷', ''), ('', '𠮷'), ('重复', '重复'), ('abcdef', 'abc')]:
            self.assertEqual(protocol.restore(old, protocol.splice(old, new)), new)
        observations = [('old-name', {'decodedSha256': 'a', 'httpStatus': 200}),
                        ('previous/fixed', {'decodedSha256': 'b', 'httpStatus': 200})]
        self.assertEqual(protocol.select('fixed', observations)[0], 'previous/fixed')
        with self.assertRaisesRegex(ValueError, 'Ambiguous'):
            protocol.select('unrelated', observations)
        with self.assertRaisesRegex(ValueError, 'Missing'):
            protocol.select('fixed', [])

    def test_controlled_draw_preserves_the_request_and_echoes_a_replayable_source_seed(self):
        protocol = self.refresh_module().sibling('reference-protocol-fixture')
        original = '{"year":1990,"seed":"bad"}'
        def recorded(params, seed):
            return {'requestText': json.dumps(params), 'decodedText': json.dumps({'ResultCode': 0, 'Result': {'seed': seed}})}
        good = recorded({'year': 1990, 'seed': 42}, 42)
        self.assertEqual(protocol.controlled_request(original, good), good['requestText'])
        for changed in [recorded({'year': 2000, 'seed': 42}, 42),
                        recorded({'year': 1990, 'seed': None}, 'tr1-ab'),
                        recorded({'year': 1990, 'seed': 42}, 41)]:
            with self.assertRaisesRegex(ValueError, 'Controlled draw'):
                protocol.controlled_request(original, changed)

    def test_refresh_reuses_signed_java_request_and_keeps_the_complete_envelope(self):
        refresh = self.refresh_module()
        source_id = self.source['id']
        cases, _ = refresh.reviewed_cases(self.inventory, self.coverage, [source_id], self.files.__getitem__)
        self.assertEqual(cases[0]['requestText'], self.recorded['requestText'])
        inventory_bytes = json.dumps(self.inventory).encode()
        coverage_bytes = json.dumps(self.coverage).encode()
        plan = {'version': 1, 'referenceKind': 'java-direct', 'referenceRevision': '1' * 40, 'cases': cases,
                'refresh': {'inventorySha256': sha(inventory_bytes), 'coverageSha256': sha(coverage_bytes),
                            'anchors': [self.source]}}
        plan_bytes = json.dumps(plan).encode()
        capture = {'meta': {'complete': True, 'source': 'java-direct', 'planSha256': sha(plan_bytes),
                            'referenceRevision': '1' * 40}, 'cases': cases}
        _, coverage = refresh.project_recording(plan_bytes, gzip.compress(json.dumps(capture).encode()),
                                                'target/current.gz', inventory_bytes, coverage_bytes)
        projected = coverage['entries'][0]
        self.assertEqual(projected['referenceKind'], 'java-direct')
        self.assertEqual(projected['cases'][0]['comparison']['referencePointer'], '')
        self.assertEqual(projected['cases'][0]['comparison']['candidatePointer'], '')
        capture['meta']['source'] = 'python-direct'
        with self.assertRaisesRegex(ValueError, 'source kind'):
            refresh.project_recording(plan_bytes, gzip.compress(json.dumps(capture).encode()),
                                      'target/current.gz', inventory_bytes, coverage_bytes)

    def test_refresh_requires_one_transport_per_recording(self):
        refresh = self.refresh_module()
        other = dict(self.entry, sourceId='python:sample.py:Sample.chart', referenceKind='python-direct')
        self.coverage['entries'].append(other)
        with self.assertRaisesRegex(ValueError, 'one reference kind'):
            refresh.selected_entries(self.coverage, [self.source['id'], other['sourceId']])

    def test_refresh_merges_complete_batches_without_weakening_input_coverage(self):
        refresh = self.refresh_module()
        python_source = dict(self.source, id='python:sample.py:Sample.chart', language='python',
                             source={'path': 'sample.py', 'sha256': 'b' * 64, 'line': 4})
        python_entry = dict(self.entry, sourceId=python_source['id'], referenceKind='python-direct')
        self.inventory['entries'].append(python_source)
        self.coverage['entries'].append(python_entry)
        inventory_bytes = json.dumps(self.inventory).encode()
        coverage_bytes = json.dumps(self.coverage).encode()

        def batch(source, kind, revision='1' * 40):
            case = {'id': source['id'] + '::default', 'sourceId': source['id'], 'caseId': 'default',
                    'endpoint': self.recorded['endpoint'], 'requestText': self.recorded['requestText']}
            plan = json.dumps({'version': 1, 'referenceKind': kind, 'referenceRevision': revision, 'cases': [case],
                               'refresh': {'inventorySha256': sha(inventory_bytes),
                                           'coverageSha256': sha(coverage_bytes), 'anchors': [source]}}).encode()
            capture = gzip.compress(json.dumps({'meta': {'complete': True, 'source': kind,
                'planSha256': sha(plan), 'referenceRevision': revision}, 'cases': [case]}).encode())
            return plan, capture, 'target/' + kind + '.json.gz'

        java = batch(self.source, 'java-direct')
        python = batch(python_source, 'python-direct')
        inventory, coverage, revision = refresh.project_recordings(
            iter([java, python]), inventory_bytes, coverage_bytes, required_kinds=['java-direct', 'python-direct'])
        self.assertEqual(revision, '1' * 40)
        self.assertEqual(coverage['inventoryAnchorSha256'], self.module.inventory_anchor_sha256(inventory))
        self.assertEqual([row['cases'][0]['recording']['path'] for row in coverage['entries']], [java[2], python[2]])
        self.assertEqual([row['cases'][0]['id'] for row in coverage['entries']], ['default', 'default'])
        for batches, kinds, error in [
            ([java], ['python-direct'], 'Required source kind is incomplete'),
            ([java, java], [], 'appears in multiple batches'),
            ([java, batch(python_source, 'python-direct', '2' * 40)], [], 'different reference revision'),
        ]:
            with self.subTest(error=error), self.assertRaisesRegex(ValueError, error):
                refresh.project_recordings(iter(batches), inventory_bytes, coverage_bytes, required_kinds=kinds)

    def test_refresh_shards_large_source_at_case_boundaries_and_requires_full_coverage(self):
        refresh = self.refresh_module()
        other = copy.deepcopy(self.entry['cases'][0])
        other['id'] = 'nondefault'
        self.entry['cases'].append(other)
        inventory_bytes = json.dumps(self.inventory).encode()
        coverage_bytes = json.dumps(self.coverage).encode()
        cases = [{'id': self.source['id'] + '::' + row['id'], 'sourceId': self.source['id'],
                  'caseId': row['id'], 'endpoint': self.entry['referenceEndpoint'],
                  'requestText': self.recorded['requestText']} for row in self.entry['cases']]
        plan = {'version': 1, 'referenceKind': 'java-direct', 'referenceRevision': '1' * 40, 'cases': cases,
                'refresh': {'inventorySha256': sha(inventory_bytes), 'coverageSha256': sha(coverage_bytes),
                            'anchors': [self.source]}}
        parts = refresh.split_record_plan(plan, [50, 70], 100)
        self.assertEqual([part['cases'] for part in parts], [[cases[0]], [cases[1]]])
        self.assertNotIn('sharded', plan['refresh'])
        batches = []
        for n, part in enumerate(parts, 1):
            plan_bytes = json.dumps(part).encode()
            capture = gzip.compress(json.dumps({'meta': {'complete': True, 'source': 'java-direct',
                'planSha256': sha(plan_bytes), 'referenceRevision': '1' * 40}, 'cases': part['cases']}).encode())
            batches.append((plan_bytes, capture, f'target/part-{n}.json.gz'))
        _, coverage, _ = refresh.project_recordings(reversed(batches), inventory_bytes, coverage_bytes)
        self.assertEqual([row['recording']['path'] for row in coverage['entries'][0]['cases']],
                         ['target/part-1.json.gz', 'target/part-2.json.gz'])
        with self.assertRaisesRegex(ValueError, 'Source cases are incomplete'):
            refresh.project_recordings(batches[:1], inventory_bytes, coverage_bytes)

    def test_refresh_projection_replaces_only_selected_recordings_and_rejects_partial_captures(self):
        refresh = self.refresh_module()
        self.prepare_python_refresh()
        source_id = self.source['id']
        cases, _ = refresh.reviewed_cases(self.inventory, self.coverage, [source_id], self.files.__getitem__)
        newer = dict(self.source, source=dict(self.source['source'], sha256='b' * 64))
        self.source['implementation']['status'] = 'verified'
        inventory_bytes = json.dumps(self.inventory).encode()
        coverage_bytes = json.dumps(self.coverage).encode()
        plan = {'version': 1, 'referenceKind': 'python-direct', 'referenceRevision': '1' * 40, 'cases': cases,
                'refresh': {'inventorySha256': sha(inventory_bytes), 'coverageSha256': sha(coverage_bytes),
                            'anchors': [newer]}}
        plan_bytes = json.dumps(plan).encode()
        capture = {'meta': {'complete': True, 'source': 'python-direct', 'planSha256': sha(plan_bytes),
                            'referenceRevision': '1' * 40},
                   'cases': cases}
        observed = gzip.compress(json.dumps(capture).encode())
        inventory, coverage = refresh.project_recording(plan_bytes, observed, 'target/current.gz',
                                                        inventory_bytes, coverage_bytes)
        self.assertEqual(inventory['entries'][0]['source']['sha256'], 'b' * 64)
        self.assertEqual(inventory['entries'][0]['implementation']['status'], 'identified')
        item = coverage['entries'][0]['cases'][0]
        self.assertEqual(item['comparison'], self.entry['cases'][0]['comparison'])
        self.assertEqual(item['scenarios'], self.entry['cases'][0]['scenarios'])
        self.assertEqual(item['recording'], {'path': 'target/current.gz', 'sha256': sha(observed),
                                             'index': 0, 'id': cases[0]['id']})
        self.assertEqual(coverage['inventoryAnchorSha256'], self.module.inventory_anchor_sha256(inventory))
        self.assertEqual(self.entry['cases'][0]['recording']['path'], 'source.json')
        capture['cases'] = []
        with self.assertRaisesRegex(ValueError, 'incomplete or reordered'):
            refresh.project_recording(plan_bytes, gzip.compress(json.dumps(capture).encode()),
                                      'target/current.gz', inventory_bytes, coverage_bytes)

    def recovery_fixture(self):
        refresh = self.refresh_module()
        self.prepare_python_refresh()
        first = self.entry['cases'][0]
        second = {**first, 'id': 'next'}
        self.entry['cases'].append(second)
        revision = '1' * 40
        inventory, coverage = (json.dumps(value).encode() for value in (self.inventory, self.coverage))
        revision_paths = {'inventory.json': sha(inventory), 'coverage.json': sha(coverage),
                          'source.json': first['recording']['sha256']}
        identity = {'pid': 11, 'port': 17881, 'startTicks': '123456', 'sha256': '9' * 64,
                    'executablePath': 'C:/reference/rt/python.exe',
                    'listeners': [{'address': '127.0.0.1', 'port': 17881, 'pid': 11}],
                    'referencePythonProject': 'C:/reference/project', 'referencePythonProfile': 'Fast:Off:KeepSwiss',
                    'pythonBootstrapSha256': '7' * 64, 'pythonLaunchSha256': '8' * 64}
        source_file = self.source['source']['path']
        plans, captures = [], []
        for n, item in enumerate((first, second)):
            name = f'shard-{n}.json'
            row = {'id': f'{self.source["id"]}::{item["id"]}', 'sourceId': self.source['id'],
                   'caseId': item['id'], 'endpoint': self.entry['referenceEndpoint'], 'requestText': self.recorded['requestText']}
            plan = {'version': 1, 'referenceKind': 'python-direct', 'referenceRoot': self.inventory['sourceRoot'],
                    'referenceRevision': revision, 'cases': [row], 'origin': 'http://127.0.0.1:17881',
                    'runtimeIdentity': identity, 'sourcePaths': [source_file], 'runtimeArtifacts': [],
                    'sourceInputHashes': {source_file: self.source['source']['sha256']},
                    'runtimeArtifactHashes': {}, 'inputHashes': revision_paths,
                    'refresh': {'inventorySha256': sha(inventory), 'coverageSha256': sha(coverage),
                                'sharded': True, 'anchors': [self.source]}}
            raw = json.dumps(plan).encode()
            before = {'sources': plan['sourceInputHashes'], 'runtime': {'process': identity, 'artifacts': {},
                      'pythonPackage': {'matching': True, 'revision': revision, 'project': identity['referencePythonProject'],
                                        'issues': [], 'packageSha256': 'd' * 64,
                                        'python': {'executable': identity['executablePath'], 'sha256': identity['sha256']}}},
                      'inputs': {name: sha(raw), 'recorder': 'c' * 64, **revision_paths}}
            capture = {'meta': {'complete': True, 'source': 'python-direct', 'planSha256': sha(raw),
                                'referenceRevision': revision, 'referenceRoot': plan['referenceRoot'], 'origin': plan['origin'],
                                'referenceCheckoutHead': revision, 'faults': 0, 'planned': 1, 'caseCount': 1,
                                'sourceUnchanged': True, 'runtimeUnchanged': True, 'inputsUnchanged': True,
                                'upstreamAssertions': {'passed': 0, 'failed': 0}, 'snapshotError': None,
                                'sourceHashes': before['sources'], 'runtimeIdentity': before['runtime'],
                                'snapshotBefore': before, 'snapshotAfter': copy.deepcopy(before), 'recorderSha256': 'c' * 64,
                                'startedUtc': f'2026-12-01T12:00:0{n * 2}.000Z',
                                'finishedUtc': f'2026-12-01T12:00:0{n * 2 + 1}.000Z'},
                       'cases': [{**self.recorded, **row, 'encrypted': False, 'responseHeaders': {},
                                  'rawBodyBase64': base64.b64encode(self.recorded['decodedText'].encode()).decode(),
                                  'rawBodySha256': self.recorded['decodedSha256']}]}
            plans.append((name, raw))
            captures.append((f'shard-{n}.json.gz', capture))
        return refresh, revision, inventory, coverage, plans, captures

    def test_resume_keeps_only_complete_shards_and_reports_safe_recording_argv(self):
        refresh, revision, inventory, coverage, plans, captures = self.recovery_fixture()
        pairs = [(*plan, name, gzip.compress(json.dumps(capture).encode()))
                 for plan, (name, capture) in zip(plans, captures, strict=True)]
        missing = pairs[1][:3] + (None,)
        result = refresh.recovery_plan([pairs[0], missing], inventory, coverage, revision, self.files.__getitem__)
        self.assertEqual(result['status'], 'resume-required')
        self.assertEqual([s['status'] for s in result['shards']], ['complete', 'missing'])
        self.assertEqual(result['shards'][0]['captureSha256'], sha(pairs[0][3]))
        self.assertEqual(result['remaining'][0]['caseIds'], ['next'])
        self.assertEqual(result['remaining'][0]['argv'][-2:], ['--runtime-project', 'C:/reference/project'])
        self.assertEqual(result['remaining'][0]['output'], captures[1][0])
        self.assertEqual(refresh.recovery_plan(pairs, inventory, coverage, revision, self.files.__getitem__)['status'], 'complete')
        pinned = refresh.recovery_plan(pairs, inventory, coverage, revision, self.files.__getitem__,
                                      capture_hashes={captures[0][0]: '0' * 64})
        self.assertRegex(pinned['shards'][0]['reason'], 'archive digest')
        captures[0][1]['cases'][0]['decodedText'] = '{"changed":true}'
        invalid = pairs[0][:3] + (gzip.compress(json.dumps(captures[0][1]).encode()),)
        result = refresh.recovery_plan([invalid, pairs[1]], inventory, coverage, revision, self.files.__getitem__)
        self.assertEqual(result['shards'][0]['status'], 'invalid')
        self.assertNotEqual(result['remaining'][0]['output'], captures[0][0])
        self.assertEqual(result['shards'][1]['status'], 'complete')

    def test_resume_rejects_revision_overlap_gaps_and_changed_request_plans(self):
        refresh, revision, inventory, coverage, plans, captures = self.recovery_fixture()
        pairs = [(*plan, name, gzip.compress(json.dumps(capture).encode()))
                 for plan, (name, capture) in zip(plans, captures, strict=True)]
        for selected, pattern in [(list(reversed(pairs)), 'ordered'), (pairs[:1], 'incomplete'),
                                  ([pairs[0], pairs[0]], 'Duplicate')]:
            with self.subTest(pattern=pattern), self.assertRaisesRegex(ValueError, pattern):
                refresh.recovery_plan(selected, inventory, coverage, revision, self.files.__getitem__)
        with self.assertRaisesRegex(ValueError, 'revision'):
            refresh.recovery_plan(pairs, inventory, coverage, '2' * 40, self.files.__getitem__)
        changed = json.loads(plans[0][1]); changed['cases'][0]['requestText'] = '{}'
        with self.assertRaisesRegex(ValueError, 'reviewed request'):
            refresh.recovery_plan([(pairs[0][0], json.dumps(changed).encode(), *pairs[0][2:]), pairs[1]],
                                  inventory, coverage, revision, self.files.__getitem__)

    def test_resume_ordered_session_never_patches_missing_or_overlapping_swiss_context(self):
        refresh, revision, inventory, coverage, plans, captures = self.recovery_fixture()
        def build():
            return [(*plan, name, gzip.compress(json.dumps(capture).encode()))
                    for plan, (name, capture) in zip(plans, captures, strict=True)]
        def inspect(pairs):
            return refresh.recovery_plan(pairs, inventory, coverage, revision, self.files.__getitem__, ordered_session=True)
        pairs = build()
        self.assertEqual(inspect(pairs)['status'], 'complete')
        result = inspect([pairs[0], pairs[1][:3] + (None,)])
        self.assertEqual(result['status'], 'restart-ordered-session')
        self.assertFalse(result['remaining'])
        self.assertTrue(result['ordering']['formalOrderEvidenceRequired'])
        captures[1][1]['meta']['startedUtc'] = captures[0][1]['meta']['startedUtc']
        self.assertEqual(inspect(build())['status'], 'restart-ordered-session')

    def test_replay_rejects_marked_ordered_session_before_publishing_projections(self):
        refresh, _, inventory, coverage, plans, captures = self.recovery_fixture()
        with tempfile.TemporaryDirectory(dir=refresh.ROOT / 'target') as directory:
            folder = Path(directory)
            inv, cov, first, second, first_capture, second_capture, candidate = (
                folder / name for name in ('inventory.json', 'coverage.json', 'first.json', 'second.json',
                                           'first.json.gz', 'second.json.gz', 'candidate.json'))
            inv.write_bytes(inventory)
            cov.write_bytes(coverage)
            candidate.write_bytes(b'{}')
            for index, (path, capture_path, (_, plan_bytes), (_, capture)) in enumerate(zip(
                    (first, second), (first_capture, second_capture), plans, captures, strict=True)):
                plan = json.loads(plan_bytes)
                plan['refresh']['orderedSession'] = True
                path.write_bytes(json.dumps(plan).encode())
                meta = capture['meta']
                meta['planSha256'] = sha(path.read_bytes())
                for snapshot in ('snapshotBefore', 'snapshotAfter'):
                    meta[snapshot]['inputs'][path.relative_to(refresh.ROOT).as_posix()] = meta['planSha256']
                if index == 1:
                    meta['startedUtc'] = '2026-12-01T12:00:00.000Z'
                capture_path.write_bytes(gzip.compress(json.dumps(capture).encode()))
            args = Namespace(inventory=inv, coverage=cov, record_plan=[first, second], capture=[first_capture, second_capture],
                             inventory_out=folder / 'out-inventory.json', coverage_out=folder / 'out-coverage.json',
                             candidate_identity=candidate, candidate_origin='http://127.0.0.1:18999', require_kind=[])
            with patch.object(refresh.audit, 'read_workspace_file', side_effect=self.files.__getitem__):
                with self.assertRaisesRegex(ValueError, 'Capture windows or reference worker'):
                    refresh.build_replay_plan(args)
            self.assertFalse(args.inventory_out.exists())
            self.assertFalse(args.coverage_out.exists())
            captures[1][1]['meta']['startedUtc'] = '2026-12-01T12:00:02.000Z'
            second_capture.write_bytes(gzip.compress(json.dumps(captures[1][1]).encode()))
            with patch.object(refresh.audit, 'read_workspace_file', side_effect=self.files.__getitem__):
                self.assertEqual(refresh.build_replay_plan(args)['referenceRevision'], '1' * 40)
            self.assertTrue(args.inventory_out.is_file() and args.coverage_out.is_file())

    def test_resume_encryption_flag_must_agree_with_header_and_transport(self):
        refresh, revision, inventory, coverage, plans, captures = self.recovery_fixture()
        for flags in ({'encrypted': True}, {'responseHeaders': {'encrypted': '1'}},
                      {'encrypted': True, 'responseHeaders': {'encrypted': '1'}},
                      {'responseHeaders': {'Encrypted': '1'}}, {'responseHeaders': {'encrypted': '0', 'Encrypted': '1'}}):
            pair = copy.deepcopy(captures)
            pair[0][1]['cases'][0].update(flags)
            pairs = [(*plan, name, gzip.compress(json.dumps(capture).encode()))
                     for plan, (name, capture) in zip(plans, pair, strict=True)]
            with self.subTest(flags=flags):
                result = refresh.recovery_plan(pairs, inventory, coverage, revision, self.files.__getitem__)
                self.assertEqual(result['shards'][0]['status'], 'invalid')
                self.assertRegex(result['shards'][0]['reason'], 'encryption')

    def test_rebind_recreates_missing_shard_on_same_release_without_changing_requests(self):
        refresh, _, _, _, plans, _ = self.recovery_fixture()
        old = json.loads(plans[0][1])
        fresh = copy.deepcopy(old)
        fresh['refresh'].pop('sharded')
        fresh['cases'].extend(json.loads(plans[1][1])['cases'])
        fresh['runtimeIdentity'].update(pid=12, startTicks='123499', port=17882,
                                        listeners=[{'address': '127.0.0.1', 'pid': 12, 'port': 17882}])
        fresh['origin'] = 'http://127.0.0.1:17882'
        result = refresh.rebind_record_plan(plans[0][1], fresh)
        self.assertEqual(result['runtimeIdentity'], fresh['runtimeIdentity'])
        self.assertEqual(result['cases'], old['cases'])
        self.assertEqual(result['refresh']['anchors'], old['refresh']['anchors'])
        self.assertEqual(result['refresh']['reboundFrom'], sha(plans[0][1]))
        for field, value in [('referenceRevision', '2' * 40), ('sourceInputHashes', {}), ('inputHashes', {}),
                             ('runtimeArtifactHashes', {'extra': '1' * 64})]:
            with self.subTest(field=field), self.assertRaises(ValueError):
                refresh.rebind_record_plan(plans[0][1], {**fresh, field: value})
        changed = copy.deepcopy(fresh)
        changed['cases'][0]['requestText'] = '{}'
        with self.assertRaisesRegex(ValueError, 'request'):
            refresh.rebind_record_plan(plans[0][1], changed)
        for special in ({'diagnostic': 'repeated-reference-requests'}, {'refresh': {**old['refresh'], 'orderedSession': True}}):
            with self.assertRaises(ValueError):
                refresh.rebind_record_plan(json.dumps({**old, **special}).encode(), fresh)

FROZEN_TEST = """
def test_frozen_longitudes_all_centers():
    for (jd, center), expected in FROZEN_LON.items():
        st = chart3d.state(center, jd, with_orbits=False)
        assert sorted(_ids_of(st)) == sorted(expected.keys()), (jd, center)
        for body_id, lon in expected.items():
            got = _lon_of(st, body_id)
            assert abs(got - lon) < 1e-6, (jd, center, body_id, got, lon)
"""

class UpstreamCaseImportTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        script = MODULE.with_name('import-reference-test-cases.py')
        cls.module = load_script_module('import_reference_test_cases', script)

    def test_builds_http_requests_for_each_case_from_source_constants(self):
        source = """
JD_1900 = 2415020.0
JD_J2000 = 2451545.0
FROZEN_LON = {
    (JD_1900, 'geo'): {'Sun': 279.643439939},
    (JD_1900, 'moon'): {'Earth': 43.0},
    (JD_J2000, 'geo'): {'Sun': 280.368918670},
}
""" + FROZEN_TEST
        cases = self.module.chart3d_cases(source)
        self.assertEqual([row['id'] for row in cases], [
            'upstream/chart3d/frozen/2415020/geo',
            'upstream/chart3d/frozen/2415020/moon',
            'upstream/chart3d/frozen/2451545/geo',
        ])
        self.assertEqual([json.loads(row['requestText']) for row in cases], [
            {'date': '1899/12/31', 'time': '12:00:00', 'zone': '+00:00', 'center': 'geo'},
            {'date': '1899/12/31', 'time': '12:00:00', 'zone': '+00:00', 'center': 'moon'},
            {'date': '2000/01/01', 'time': '12:00:00', 'zone': '+00:00', 'center': 'geo'},
        ])
        self.assertEqual(cases[0]['upstreamCase']['expectedLongitudes'], {'Sun': 279.643439939})

    def test_rejects_changed_test_shape_and_duplicate_cases_without_executing_source(self):
        base = """
raise SystemExit('must never execute')
JD = 2460310.5
FROZEN_LON = {(JD, 'geo'): {'Sun': 280.0}}
""" + FROZEN_TEST
        self.assertEqual(json.loads(self.module.chart3d_cases(base)[0]['requestText'])['date'], '2024/01/01')
        for changed in (
            base.replace('FROZEN_LON', 'UNRECOGNIZED_TABLE'),
            base.replace('(JD, \x27geo\x27)', '(relative_epoch(), \x27geo\x27)'),
            base.replace("{'Sun': 280.0}", "{'Sun': float('nan')}"),
            base.replace("(JD, 'geo'): {'Sun': 280.0}", "(JD, 'geo'): {'Sun': 280.0}, (JD, 'geo'): {'Sun': 0.0}"),
        ):
            with self.subTest(changed=changed), self.assertRaises(ValueError):
                self.module.chart3d_cases(changed)

    def test_selected_coverage_is_explicit_and_unknown_source_fails(self):
        audit = load_script_module('reference_technique_coverage', MODULE)
        a = {'id': 'a', 'source': {'path': 'a.py', 'sha256': 'a'*64}}
        b = {'id': 'b', 'source': {'path': 'b.py', 'sha256': 'b'*64}}
        inventory = {'entries': [a, b]}
        coverage = {'schemaVersion': 1, 'inventoryAnchorSha256': audit.inventory_anchor_sha256(inventory), 'entries': []}
        result = audit.audit_coverage(inventory, coverage, source_ids=['b'])
        self.assertEqual(result['requiredSources'], 1)
        self.assertEqual(result['issues'], [{'code': 'SOURCE_COVERAGE_MISSING', 'sourceId': 'b'}])
        full = audit.audit_coverage(inventory, coverage)
        self.assertEqual(full['requiredSources'], 2)
        with self.assertRaisesRegex(ValueError, 'unknown'):
            audit.audit_coverage(inventory, coverage, source_ids=['c'])

    def test_replay_overlay_preserves_preexisting_boundary_cases_and_binds_new_recording(self):
        plan = {'referenceRevision': 'a' * 40, 'cases': [
            {'id': 'new', 'endpoint': '/chart3d/state', 'requestText': '{}', 'upstreamCase': {'test': 'frozen'}},
        ]}
        plan_bytes = json.dumps(plan).encode()
        sample = {'meta': {'complete': True, 'planSha256': self.module.sha256(plan_bytes),
                           'referenceRevision': plan['referenceRevision']}, 'cases': [
            dict(plan['cases'][0], decodedText='{}', upstreamAssertionError='failed source assertion'),
        ]}
        entry = {'sourceId': self.module.CHART3D_SOURCE_ID, 'referenceEndpoint': '/chart3d/state',
                 'referenceKind': 'python-direct', 'requiredScenarios': ['default', 'boundary', 'invalid'],
                 'cases': [{'id': 'old', 'scenarios': ['boundary', 'invalid']}]}
        previous = {'entries': [entry, {'sourceId': 'separate'}], 'inventoryAnchorSha256': 'inventory', 'schemaVersion': 1}
        capture = gzip.compress(json.dumps(sample).encode())
        projected = self.module.project_coverage(previous, plan_bytes, capture, 'target/sample.json.gz')
        self.assertEqual(previous['entries'][0]['cases'], entry['cases'])
        self.assertEqual(len(projected['entries']), 1)
        self.assertEqual(projected['entries'][0]['cases'][0], entry['cases'][0])
        case = projected['entries'][0]['cases'][1]
        self.assertEqual(case['scenarios'], ['nondefault'])
        self.assertEqual(case['recording'], {'path': 'target/sample.json.gz',
                         'sha256': self.module.sha256(capture), 'id': 'new', 'index': 0})
        self.assertEqual(case['comparison']['numericPolicy'], 'exact')
        sample['cases'][0]['requestText'] = '{"different":1}'
        with self.assertRaisesRegex(ValueError, 'recorded case differs'):
            self.module.project_coverage(previous, plan_bytes, gzip.compress(json.dumps(sample).encode()), 'target/sample.json.gz')

    def test_rejects_a_changed_upstream_assertion_instead_of_reusing_old_threshold(self):
        source = """
JD = 2451545.0
FROZEN_LON = {(JD, 'geo'): {'Sun': 280.0}}
""" + FROZEN_TEST
        case, = self.module.chart3d_cases(source)
        self.assertEqual(case['upstreamCase']['test'], 'test_frozen_longitudes_all_centers')
        with self.assertRaisesRegex(ValueError, 'assertion changed'):
            self.module.chart3d_cases(source.replace('< 1e-6', '< 1e-5'))

    def test_imports_qizheng_polar_requests_with_a_fixed_reference_clock(self):
        source = '''
def _req(date, time, zone, lat, lon, gender=1):
    return {"date": date, "time": time, "zone": zone, "gpsLat": lat, "gpsLon": lon, "gender": gender}

POLAR = [
    ("北极", _req("1995-06-21", "00:30:00", "+02:00", 78.2232, 15.6267, 0)),
    ("南极", _req("2000-12-21", "06:00:00", "+00:00", -75.0, 0.0)),
]

@pytest.mark.parametrize("label,data", POLAR, ids=[p[0] for p in POLAR])
def test_polar_births_produce_a_full_chart(label, data):
    pan = compute_qizheng_kin_pan(data)
    assert isinstance(pan, dict) and len(pan) >= 15
    assert len(str(pan)) > 20000
'''
        cases = self.module.qizheng_polar_cases(source)
        self.assertEqual(len(cases), 2)
        self.assertNotEqual(cases[0]['id'], cases[1]['id'])
        self.assertEqual([json.loads(row['requestText']) for row in cases], [
            {'date': '1995-06-21', 'time': '00:30:00', 'zone': '+02:00', 'gpsLat': 78.2232,
             'gpsLon': 15.6267, 'gender': 0, 'clientNow': '2026-11-28T00:00:00+08:00'},
            {'date': '2000-12-21', 'time': '06:00:00', 'zone': '+00:00', 'gpsLat': -75.0,
             'gpsLon': 0.0, 'gender': 1, 'clientNow': '2026-11-28T00:00:00+08:00'},
        ])
        self.assertEqual(cases[0]['upstreamCase']['label'], '北极')
        for changed in (source.replace('len(pan) >= 15', 'len(pan) >= 1'),
                        source.replace('"gpsLat": lat', '"gpsLat": lon'),
                        source.replace('78.2232', '__import__("sys").exit()'),
                        source.replace('@pytest', 'POLAR += [("额外用例", _req("2001-01-01", "00:00:00", "+00:00", 72.0, 0.0))]\n\n@pytest'),
                        source.replace('@pytest', 'POLAR.append(("额外用例", _req("2001-01-01", "00:00:00", "+00:00", 72.0, 0.0)))\n\n@pytest')):
            with self.subTest(changed=changed), self.assertRaises(ValueError):
                self.module.qizheng_polar_cases(changed)

        plan = {'suite': 'qizheng-polar', 'referenceRevision': 'a' * 40, 'cases': cases}
        plan_bytes = json.dumps(plan).encode()
        capture = {'meta': {'complete': True, 'referenceRevision': plan['referenceRevision'],
                            'planSha256': self.module.sha256(plan_bytes)}, 'cases': cases}
        entry = {'sourceId': self.module.QIZHENG_SOURCE_ID, 'referenceKind': 'python-direct',
                 'referenceEndpoint': '/qizhengkin/pan', 'cases': [{'id': 'existing'}]}
        overlay = self.module.project_coverage({'entries': [entry]}, plan_bytes,
                                               gzip.compress(json.dumps(capture).encode()), 'test.json.gz')
        self.assertEqual(overlay['entries'][0]['cases'][0], {'id': 'existing'})
        for case in overlay['entries'][0]['cases'][1:]:
            self.assertEqual(case['scenarios'], ['boundary'])
            self.assertEqual(case['comparison']['referencePointer'], '')
            self.assertEqual(case['comparison']['candidatePointer'], '')

    def test_imports_babylon_requests_from_literals_and_shared_fixtures(self):
        source = '''
from astrostudy import babylon_tables as B
BASE = dict(date='1950/01/01', time='00:00:00', zone='+00:00', lat='47n36', lon='122w20')
def test_angles():
    return B.build_babylon_tables(BASE)
def test_polar():
    from astrostudy.babylon_tables import build_babylon_tables
    return build_babylon_tables(dict(BASE, lat='78n00'))
def test_same_inputs():
    return B.build_babylon_tables({'lon':'122w20','lat':'47n36','date':'1950/01/01','time':'00:00:00','zone':'+00:00'})
'''
        def digest(text):
            return sha(ast.dump(ast.parse(text)).encode())

        with patch.object(self.module, 'BABYLON_TEST_AST_SHA256', digest(source)):
            cases = self.module.babylon_table_cases("# equivalent source\n" + source)
            for changed in (
                source.replace('import build_babylon_tables', 'import build_babylon_tables as build_tables')
                      .replace('return build_babylon_tables(', 'return build_tables('),
                source.replace('def test_angles():', 'def test_angles(BASE={}):'),
            ):
                with self.subTest(changed=changed), self.assertRaisesRegex(ValueError, 'structure changed'):
                    self.module.babylon_table_cases(changed)
        self.assertEqual(len(cases), 2)
        self.assertNotEqual(cases[0]['id'], cases[1]['id'])
        self.assertEqual(cases[0]['upstreamCase']['functions'], ['test_angles', 'test_same_inputs'])
        self.assertEqual(cases[1]['upstreamCase']['functions'], ['test_polar'])
        self.assertEqual([json.loads(case['requestText'])['lat'] for case in cases], ['47n36', '78n00'])
        for changed in (
            source.replace('dict(BASE,', 'dict(compute_input(),'),
            source.replace("lat='78n00'", "lat='78n00', **overrides"),
            source + '\nBASE = {}\n',
            source + "\nBASE.update(lat='71n00')\n",
            source + '\nB.build_babylon_tables(BASE)\n',
            source.replace('def test_angles():', 'def test_angles(BASE={}):'),
        ):
            with (self.subTest(changed=changed),
                  patch.object(self.module, 'BABYLON_TEST_AST_SHA256', digest(changed)),
                  self.assertRaises(ValueError)):
                self.module.babylon_table_cases(changed)

    def test_inventory_diff_reports_added_removed_and_same_id_source_changes(self):
        module = MODULE.with_name('reference-backend-inventory.py')
        inventory = load_script_module('reference_backend_inventory', module)

        def row(name, *, line=1, digest='a', status='identified'):
            return {'id': name, 'language': 'python', 'symbol': name, 'paths': [], 'mapping': None,
                    'source': {'path': name + '.py', 'line': line, 'sha256': digest},
                    'implementation': {'status': status}}

        previous = {'schemaVersion': 1, 'entries': [row('gone'), row('shared'), row('excluded', status='out-of-scope')]}
        current = [row('shared', digest='b'), row('new'), row('excluded', line=10, status='pending')]
        result = inventory.diff_anchors(previous, current)
        self.assertEqual([item['id'] for item in result['added']], ['new'])
        self.assertEqual([item['id'] for item in result['removed']], ['gone'])
        self.assertEqual({item['id']: item['fields'] for item in result['changed']},
                         {'excluded': ['source.line'], 'shared': ['source.sha256']})
        self.assertEqual({item['id']: item['previousStatus'] for item in result['changed']},
                         {'excluded': 'out-of-scope', 'shared': 'identified'})
        self.assertEqual(result['currentCount'], 3)
        self.assertEqual(previous['entries'][1]['source']['sha256'], 'a')

if __name__ == '__main__':
    unittest.main()
