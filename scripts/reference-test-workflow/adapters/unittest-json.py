"""Run explicit unittest files and emit a complete structured observation."""
import argparse
import json
import os
from pathlib import Path
import sys
import traceback
import unittest


class Result(unittest.TextTestResult):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.cases = []
        self.current = {}

    def startTest(self, test):
        super().startTest(test)
        row = {"name": test.id(), "status": "pending"}
        self.cases.append(row)
        self.current[id(test)] = row

    def _mark(self, test, status, detail=None):
        row = self.current.get(id(test))
        if row is None:
            row = {"name": test.id(), "status": "pending"}
            self.cases.append(row)
        row["status"] = status
        if detail:
            row["detail"] = str(detail)

    def addSuccess(self, test):
        super().addSuccess(test)
        self._mark(test, "passed")

    def addFailure(self, test, err):
        super().addFailure(test, err)
        self._mark(test, "failed", self._exc_info_to_string(err, test))

    def addError(self, test, err):
        super().addError(test, err)
        self._mark(test, "failed", self._exc_info_to_string(err, test))

    def addSkip(self, test, reason):
        super().addSkip(test, reason)
        self._mark(test, "skipped", reason)

    def addExpectedFailure(self, test, err):
        super().addExpectedFailure(test, err)
        self._mark(test, "todo", self._exc_info_to_string(err, test))

    def addUnexpectedSuccess(self, test):
        super().addUnexpectedSuccess(test)
        self._mark(test, "failed", "unexpected success")

    def addSubTest(self, test, subtest, err):
        super().addSubTest(test, subtest, err)
        if err is not None:
            self._mark(test, "failed", self._exc_info_to_string(err, test))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', required=True)
    parser.add_argument('files', nargs='+')
    args = parser.parse_args()
    suite = unittest.TestSuite()
    loader = unittest.TestLoader()
    for name in args.files:
        path = Path(name)
        if path.is_absolute() or '..' in path.parts or not path.name.startswith('test_') or path.suffix != '.py':
            raise ValueError('invalid unittest path')
        suite.addTests(loader.discover(str(path.parent), pattern=path.name))
    collected = suite.countTestCases()
    result = unittest.TextTestRunner(verbosity=2, resultclass=Result).run(suite)
    counts = {"collected": collected, "passed": 0, "failed": 0, "skipped": 0, "todo": 0, "cancelled": 0}
    for case in result.cases:
        if case['status'] in counts:
            counts[case['status']] += 1
    report = {"version": 1, "complete": True, "testsRun": result.testsRun,
              "counts": counts, "cases": result.cases, "success": result.wasSuccessful(),
              "loaderErrors": loader.errors}
    with open(args.output, 'x', encoding='utf-8') as out:
        json.dump(report, out, ensure_ascii=False)
        out.write('\n')
    return 0 if result.wasSuccessful() else 1


if __name__ == '__main__':
    try:
        sys.exit(main())
    except Exception:
        traceback.print_exc()
        sys.exit(1)
