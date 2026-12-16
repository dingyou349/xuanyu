"""Compare complete recorded gates without starting a backend."""
import copy
import importlib
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

with patch.object(sys, 'path', [str(Path(__file__).resolve().parents[1] / 'audit'), *sys.path]):
    tool = importlib.import_module('compare-technique-replays')

A, B = 'a' * 64, 'b' * 64
REV = 'c' * 40


def case(name, *, failed=False, source='one'):
    return {'sourceId': source, 'id': name, 'candidateRoute': {'adapter': 'native-endpoint', 'endpoint': 'chart'},
            'comparisonSha256': A, 'requestSha256': A, 'referenceSha256': A, 'candidateRequestSha256': A,
            'candidateResponseSha256': A, 'httpStatus': 200, 'status': 'failed' if failed else 'passed',
            'differences': [{'path': '/v', 'reason': 'value differs', 'expected': 1, 'actual': 2}] if failed else []}


def report(rows, *, selected=None, revision=REV, binary=A):
    identity = {'pid': 1, 'port': 8900, 'startTicks': '17', 'executablePath': 'C:/test.exe', 'sha256': binary,
                'listeners': [{'pid': 1, 'port': 8900, 'address': '127.0.0.1'}]}
    count = sum(r['status'] == 'failed' for r in rows)
    gate = {'id': 'reference-techniques', 'referenceRevision': revision, 'status': 'failed' if count else 'passed',
            'complete': True, 'diagnostics': [], 'cases': rows,
            'counts': {'collected': len(rows), 'passed': len(rows)-count, 'failed': count, 'skipped': 0, 'cancelled': 0, 'todo': 0},
            'candidateIdentity': {'beforeVerified': True, 'afterVerified': True},
            'inputSnapshot': {'before': {'fixture': A}, 'after': {'fixture': A}, 'unchanged': True},
            'identityBefore': {'ok': True, 'issues': [], 'observed': identity},
            'identityAfter': {'ok': True, 'issues': [], 'observed': copy.deepcopy(identity)}}
    before = {'head': REV, 'sha256': A, 'problem': None}
    summary = {'collection': {'ok': True}, 'inputSnapshot': {'before': before, 'after': before.copy(), 'unchanged': True},
               'gates': [gate]}
    sources = len({r['sourceId'] for r in rows})
    audit = {'ok': True, 'issues': [], 'referenceRevision': revision, 'recordedSources': sources,
             'requiredSources': sources, 'expectedCases': [{k:r[k] for k in ('sourceId', 'id', *tool.AUDITED, 'upstreamTest') if k in r} for r in rows]}
    if selected is not None:
        gate['selection'] = audit['selection'] = selected
    return summary, audit


class ReplayDelta(unittest.TestCase):
    def load(self, rows, **opts):
        return tool.verified(*report(rows, **opts))

    def test_classifies_transitions_and_definition_changes(self):
        old = [case('removed'), case('new-failure'), case('fixed', failed=True), case('ref'), case('definition'),
               case('fields', failed=True), case('values', failed=True), case('same', failed=True), case('ok')]
        new = copy.deepcopy(old[1:]) + [case('added', source='two')]
        new[0], new[1] = case('new-failure', failed=True), case('fixed')
        new[2]['referenceSha256'] = B
        new[3]['requestSha256'] = B
        new[4]['differences'][0]['path'] = '/changed'
        new[5]['differences'][0]['actual'] = True
        new[-2]['elapsedMs'] = 42
        delta = tool.compare(self.load(old), self.load(new, binary=B, revision='d'*40))
        self.assertEqual(delta['counts'], dict(added=1, removed=1, changedDefinition=2, newlyFailed=1,
                         fixed=1, changedFailure=2, unchangedFailure=1, responseChanged=0, stillPassed=1))
        changes = {row['id']: row for row in delta['changes']['changedFailure']}
        self.assertEqual(changes['fields']['addedPaths'], ['/changed'])
        self.assertEqual(changes['fields']['removedPaths'], ['/v'])
        self.assertEqual(changes['values']['changedPaths'], ['/v'])
        self.assertEqual(delta['before']['candidateSha256'], A)
        self.assertEqual(delta['after']['referenceRevision'], 'd'*40)
        self.assertEqual({tuple(r['changed']) for r in delta['changes']['changedDefinition']},
                         {('requestSha256',), ('referenceSha256',)})

    def test_independent_sources_same_id_and_unordered_differences(self):
        a = case('same', failed=True)
        a['differences'].append({'reason':'unexpected field','path':'/x'})
        b = copy.deepcopy(a)
        b['differences'].reverse()
        delta = tool.compare(self.load([a, case('same', source='two')]), self.load([b, case('same', source='two')]))
        self.assertEqual(delta['counts']['unchangedFailure'], 1)
        b['candidateResponseSha256'] = B
        delta = tool.compare(self.load([a]), self.load([b]))
        self.assertEqual(delta['counts']['responseChanged'], 1)
        self.assertEqual(delta['counts']['unchangedFailure'], 0)

    def test_rejects_incomplete_or_conflicting_evidence(self):
        for mutate in (lambda g: g.update(complete=False), lambda g: g['counts'].update(skipped=1),
                       lambda g: g['inputSnapshot']['after'].update(fixture=B),
                       lambda g: g['identityAfter']['observed'].update(startTicks='234'),
                       lambda g: g['cases'][0].pop('candidateResponseSha256'),
                       lambda g: g['cases'][0].update(error='timeout'),
                       lambda g: g['cases'][0].update(requestSha256=B),
                       lambda g: g['cases'][0].update(status='failed')):
            s, audit = report([case('one')])
            mutate(s['gates'][0])
            with self.subTest(mutate=mutate), self.assertRaises(ValueError):
                tool.verified(s, audit)
        for rows in ([case('dup'), case('dup')], []):
            with self.assertRaises(ValueError):
                self.load(rows)
        s, audit = report([case('one')])
        s['inputSnapshot']['after']['sha256'] = B
        with self.assertRaises(ValueError):
            tool.verified(s, audit)

    def test_selection_must_match_even_if_entire_run_contains_same_rows(self):
        with self.assertRaisesRegex(ValueError, 'scope'):
            tool.compare(self.load([case('one')]), self.load([case('one')], selected=['one']))

    def test_reads_a_finished_direct_developer_report_without_a_workflow_summary(self):
        summary, audit = report([case('one')])
        direct = {key: value for key, value in summary['gates'][0].items() if key not in ('id', 'complete')}
        with tempfile.TemporaryDirectory() as folder:
            directory = Path(folder)
            (directory / 'audit').mkdir()
            (directory / 'audit' / 'coverage.json').write_text(json.dumps(audit), encoding='utf-8')
            report_path = directory / 'report.json'
            report_path.write_text(json.dumps(direct), encoding='utf-8')
            self.assertEqual(tool.load(report_path), tool.verified(summary, audit))
            self.assertEqual(tool.load(directory), tool.verified(summary, audit))
            for changed in ({'orderedPrefix': {'count': 1, 'total': 2}},
                            {'complete': False}, {'counts': {**direct['counts'], 'cancelled': 1}}):
                report_path.write_text(json.dumps({**direct, **changed}), encoding='utf-8')
                with self.subTest(changed=changed), self.assertRaises(ValueError):
                    tool.load(report_path)

    def test_upstream_assertions_are_part_of_the_report(self):
        a = case('one')
        a.update(upstreamTest={'name':'upstream'}, referenceAssertion={'status':'passed'})
        b = copy.deepcopy(a)
        b.update(status='failed', referenceAssertion={'status':'failed', 'error':'assertion'})
        self.assertEqual(tool.compare(self.load([a]), self.load([b]))['counts']['newlyFailed'], 1)
        b.pop('referenceAssertion')
        with self.assertRaises(ValueError):
            self.load([b])


if __name__ == '__main__':
    unittest.main()
