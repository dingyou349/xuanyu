"""The current release must own every request, anchor and comparison."""
import importlib
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'audit'))
current = importlib.import_module('current-reference')


class CurrentReferenceTests(unittest.TestCase):
    def setUp(self):
        self.entries = [{'id': 'p', 'paths': ['/p'], 'language': 'python', 'symbol': 'p'},
                        {'id': 'q', 'paths': ['/q'], 'language': 'python', 'symbol': 'q'}]
        self.roles = {'p': {'status': 'identified'}, 'q': {'status': 'out-of-scope'}}
        self.coverage = {'entries': [{'sourceId': 'p', 'referenceKind': 'python-direct',
                                     'referenceEndpoint': '/p', 'cases': [{'id': 'one'}]}]}

    def test_require_all_reviewed_declarations(self):
        result = current.classify(self.entries, self.roles, self.coverage)
        self.assertEqual('out-of-scope', result[1]['implementation']['status'])
        self.assertNotIn('implementation', self.entries[1])
        for changed in (self.entries[:1], self.entries * 2, self.entries + [{'id': 'r'}]):
            with self.assertRaises(ValueError):
                current.classify(changed, self.roles, self.coverage)

    def test_reject_unmapped_or_duplicate_sources_and_cases(self):
        for key, value in [('sourceId', 'q'), ('referenceKind', 'java-direct'), ('referenceEndpoint', '/q'),
                           ('cases', []), ('cases', [{'id': 'one'}, {'id': 'one'}])]:
            with self.subTest(key=key), self.assertRaises(ValueError):
                current.classify(self.entries, self.roles, {'entries': [{**self.coverage['entries'][0], key: value}]})
        with self.assertRaises(ValueError):
            current.classify(self.entries, self.roles, {'entries': self.coverage['entries'] * 2})

    def test_reject_wrong_request_order_or_digest(self):
        request = {'id': 'one', 'formalRequestSha256': 'a' * 64}
        entry = self.coverage['entries'][0]
        row = dict(index=0, fullIndex=0, caseId='one', sourceId='p', kind='python-direct',
                   endpoint='/p', requestSha256='a' * 64, evidence='responses/00000.json.gz')
        current.bind_row(0, entry, request, row)
        for key, value in [('index', 1), ('fullIndex', 1), ('sourceId', 'q'), ('caseId', 'two'),
                           ('endpoint', '/q'), ('kind', 'java-direct'), ('evidence', '../outside'),
                           ('requestSha256', 'b' * 64)]:
            with self.subTest(key=key), self.assertRaises(ValueError):
                current.bind_row(0, entry, request, {**row, key: value})


if __name__ == '__main__':
    unittest.main()
