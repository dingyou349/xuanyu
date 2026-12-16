"""Guard the original default-value capture and exact HTTP comparison at both boundaries."""
import importlib
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

AUDIT = Path(__file__).resolve().parents[1] / 'audit'
with patch.object(sys, 'path', [str(AUDIT), *sys.path]):
    runner = importlib.import_module('replay-upstream-geomancy-defaults')


class OriginalInputs(unittest.TestCase):
    def capture(self, *, change=None, bad_assertion=False):
        namespace = {'PROFILE_IDS': ['school'], 'QTYPES': ['question'], 'rows': [], 'fails': []}
        bare = {'cast_method': 'manual', 'seed': 0}
        explicit = {**dict.fromkeys(runner.KEYS), **bare, 'wrap_houses': False}
        calls = [bare, explicit]
        if change:
            change(calls)
        witnessed = []
        def original(q, p, **options):
            witnessed.append(options)
            return {'reading': 'original'}
        def upstream():
            for options in calls:
                self.assertEqual(namespace['compute_reading']('question', 'school', **options), {'reading': 'original'})
            namespace['rows'].append(['PASS'])
            if bad_assertion:
                namespace['fails'].append('original assertion failure')
        namespace.update(zero_regression=upstream, compute_reading=original)
        try:
            return runner.collect(namespace), witnessed
        finally:
            self.assertIs(namespace['compute_reading'], original)

    def test_default_and_explicit_preserve_omission_null_false_and_zero(self):
        captured, calls = self.capture()
        bare, explicit = captured['requests']
        self.assertEqual(len(calls), 2)
        self.assertEqual(bare, {'questionType': 'question', 'tradition': 'school', 'castMethod': 'manual', 'seed': 0})
        self.assertIsNone(explicit['chartMode'])
        self.assertIs(explicit['wrapHouses'], False)

    def test_unknown_upstream_parameter_requires_review(self):
        with self.assertRaisesRegex(ValueError, 'Unreviewed.*new_option'):
            self.capture(change=lambda calls: calls[1].update(new_option='x'))

    def test_original_recorded_failures_fail_even_when_the_function_returns(self):
        with self.assertRaisesRegex(ValueError, 'original assertion failure'):
            self.capture(bad_assertion=True)

    def test_missing_duplicate_empty_or_misaligned_pairs_fail(self):
        for change in (lambda calls: calls.pop(), lambda calls: calls.extend(calls[:]), lambda calls: calls.clear(),
                       lambda calls: calls[1].update(seed=False), lambda calls: calls[1].pop('direction')):
            with self.subTest(change=change), self.assertRaises(ValueError):
                self.capture(change=change)
        captured, _ = self.capture()
        with self.assertRaisesRegex(ValueError, 'omitted'):
            runner.validate_calls(captured['requests'], ['school', 'new-school'], ['question'])


class HttpParity(unittest.TestCase):
    @staticmethod
    def replay(source, native):
        def responder(values):
            values = iter(values)
            return lambda _: next(values)
        return runner.compare_requests([{'index': i} for i in range(len(source))],
                                       responder(source), responder(native))

    @staticmethod
    def value(fragment):
        return 200, b'{"ResultCode":0,"Result":{"reading":{"value":' + fragment + b'}}}'

    def test_json_data_types_array_order_and_decimal_precision(self):
        for left, right, same in ((b'1', b'1.0', True), (b'1', b'true', False),
                                  (b'[1,2]', b'[2,1]', False),
                                  (b'0.1000000000000000001', b'0.1', False)):
            with self.subTest(left=left, right=right):
                report = self.replay([self.value(left)]*2, [self.value(right)]*2)
                self.assertEqual(report['passed'], same)
                self.assertEqual(report['parityCount'], 2 if same else 0)

    def test_compares_full_envelope_and_each_implementation_with_its_own_defaults(self):
        raw = self.value(b'1')
        other = (200, raw[1][:-1] + b',"extra":true}')
        self.assertFalse(self.replay([raw, raw], [other, other])['passed'])
        report = self.replay([raw, other], [raw, other])
        self.assertFalse(report['passed'])
        self.assertEqual((report['parityCount'], report['equalSourcePairs'], report['equalNativePairs']), (2, 0, 0))
        self.assertEqual({e['comparison'] for e in report['mismatchExamples']}, {'source defaults', 'native defaults'})

    def test_identical_error_invalid_json_and_bad_status_cannot_pass(self):
        for reply in ((200, b'{}'), (200, b'{"ResultCode":false,"Result":{"reading":{}}}'),
                      (200, b'{"ResultCode":1,"Result":{"reading":{}}}'), (500, self.value(b'1')[1]),
                      self.value(b'NaN'), self.value(b'{"a":1,"a":2}'), (200, b'invalid')):
            with self.subTest(reply=reply):
                report = self.replay([reply]*6, [reply]*6)
                self.assertFalse(report['passed'])
                self.assertEqual(report['parityCount'], 0)
                self.assertTrue(0 < len(report['mismatchExamples']) <= 4)


if __name__ == '__main__':
    unittest.main()
