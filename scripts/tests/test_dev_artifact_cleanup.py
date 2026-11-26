"""Cleanup policy against disposable Git fixtures and real files."""

import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import unittest


SCRIPT = Path(__file__).resolve().parents[1] / "clean-dev-artifacts.py"
DAY = 24 * 60 * 60


class DevArtifactCleanupTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if SCRIPT.is_file():
            spec = importlib.util.spec_from_file_location("dev_artifact_cleanup", SCRIPT)
            cls.cleaner = importlib.util.module_from_spec(spec)
            sys.modules[spec.name] = cls.cleaner
            spec.loader.exec_module(cls.cleaner)

    def setUp(self):
        self.assertTrue(SCRIPT.is_file(), "The dev-artifact cleanup command is missing")
        temp = tempfile.TemporaryDirectory(prefix="horosa-cleanup-test-")
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.now = time.time()
        self.git("init", "--quiet")
        (self.root / ".gitignore").write_text(
            "/target/\n/.artifacts/\n/.data/\nnode_modules/\n", encoding="utf-8"
        )

    def git(self, *args):
        return subprocess.run(
            ["git", *args], cwd=self.root, check=True, capture_output=True
        )

    def file(self, relative, *, days, content="fixture"):
        path = self.root / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8")
        timestamp = self.now - days * DAY
        os.utime(path, (timestamp, timestamp))
        return path

    def make_test_output(self, digest, *, days, package="service", marker="test-integration-test-chart"):
        self.file(
            f"target/debug/.fingerprint/{package}-{digest}/{marker}.json",
            days=days,
            content=json.dumps(dict(rustc=1, features="[]", profile=1, target=1, path=1, compile_kind=0)),
        )
        stem = f"target/debug/deps/{package}-{digest}"
        return [self.file(stem + suffix, days=days) for suffix in (".exe", ".pdb")]

    def cache(self, name, *, days):
        base = self.root / name
        file = self.file(base / "deps/chunk.js", days=days)
        timestamp = self.now - days * DAY
        for directory in (file.parent, base):
            os.utime(directory, (timestamp, timestamp))
        return base

    def cleanup_run(self, **options):
        options.setdefault("processes", [])
        return self.cleaner.clean_workspace(self.root, now=self.now, **options)

    def test_preview_reports_same_candidates_as_apply(self):
        previous = self.make_test_output("1111111111111111", days=4)
        current = self.make_test_output("2222222222222222", days=0.1)
        cache = self.cache("web/node_modules/.liuyao-layout-vite-ABC123", days=9)
        preview = self.cleanup_run()
        self.assertEqual(len(preview["planned"]), 2)
        self.assertEqual(preview["removed"]["files"], 0)
        self.assertTrue(cache.exists() and all(path.exists() for path in previous))

        applied = self.cleanup_run(apply=True)
        self.assertEqual(applied["planned"], preview["planned"])
        self.assertEqual(applied["removed"]["files"], 3)
        self.assertFalse(cache.exists() or any(path.exists() for path in previous))
        self.assertTrue(all(path.exists() for path in current))
        self.assertEqual(self.cleanup_run(apply=True)["removed"]["files"], 0)

    def test_deep_reclaims_dormant_test_outputs_and_preserves_other_outputs(self):
        dormant = self.make_test_output("1111111111111111", days=2)
        recent = self.make_test_output("2222222222222222", days=0.1)
        linked = self.make_test_output("3333333333333333", days=7, package="shared")
        alias = self.root / "target/workspace-test-artifacts/shared.exe"
        alias.parent.mkdir()
        os.link(linked[0], alias)
        program = self.make_test_output("4444444444444444", days=30, marker="bin-horosa-service")
        data = self.file(".data/user.db", days=90)
        evidence = self.file(".artifacts/test-maintenance/runs/old/result.json", days=90)

        self.assertEqual(self.cleanup_run(apply=True)["removed"]["files"], 0)
        self.assertEqual(self.cleanup_run(apply=True, deep=True)["removed"]["files"], 2)
        self.assertFalse(any(path.exists() for path in dormant))
        self.assertTrue(all(path.exists() for path in [*recent, *linked, alias, *program, data, evidence]))

    def test_git_tracked_and_visible_members_protect_their_batch(self):
        tracked = self.make_test_output("1111111111111111", days=30)
        self.git("add", "-f", "--", str(tracked[1]))
        cache = self.cache(".artifacts/test-maintenance/cache-ai-diagnosis", days=30)
        tracked_note = self.file(cache / "retained.json", days=30)
        self.git("add", "-f", "--", str(tracked_note))
        visible = self.make_test_output("2222222222222222", days=30)
        (self.root / ".gitignore").write_text(
            f"/target/debug/.fingerprint/\n/target/debug/deps/*\n!/{visible[0].relative_to(self.root).as_posix()}\n/.artifacts/\n",
            encoding="utf-8",
        )
        self.assertEqual(self.cleanup_run(apply=True, deep=True)["removed"]["files"], 0)
        self.assertTrue(all(path.exists() for path in [*tracked, tracked_note, *visible]))

    def test_live_process_paths_or_builds_protect_their_scope(self):
        live = self.make_test_output("1111111111111111", days=30)
        old = self.make_test_output("2222222222222222", days=30)
        profile = ".artifacts/site-check/chrome-profile"
        browser_cache = self.cache(profile + "/Default/Code Cache", days=30)
        storage = self.file(profile + "/Default/Local Storage/state", days=30)
        processes = [
            {"Name": "cargo.exe"},
            {"Name": live[0].name, "ExecutablePath": str(live[0])},
            {"Name": "chrome.exe", "CommandLine": f'chrome --user-data-dir="{self.root / profile}"'},
        ]
        self.assertEqual(self.cleanup_run(apply=True, deep=True, processes=processes)["removed"]["files"], 0)
        self.assertEqual(self.cleanup_run(apply=True, deep=True, processes=processes[1:])["removed"]["files"], 2)
        self.assertTrue(all(path.exists() for path in [*live, storage, browser_cache]))
        self.assertFalse(any(path.exists() for path in old))
        released = self.cleanup_run(apply=True, deep=True, processes=processes[1:2])
        self.assertEqual(released["removed"]["files"], 1)
        self.assertTrue(storage.exists())

    def test_cache_with_nested_checkout_is_preserved(self):
        cache = self.cache(".artifacts/test-maintenance/cache-help-audit", days=30)
        marker = self.file(cache / "deps/.git", days=30)
        result = self.cleanup_run(apply=True, deep=True)
        self.assertEqual(result["removed"]["files"], 0)
        self.assertIn("Nested checkout", result["skipped"][0]["reason"])
        self.assertTrue(marker.exists())

    def test_symlink_cannot_escape_the_cache_scope(self):
        cache = self.cache(".artifacts/test-maintenance/cache-help-audit", days=30)
        data = self.file(".data/user.db", days=30)
        try:
            (cache / "external").symlink_to(data.parent, target_is_directory=True)
        except OSError as exc:
            self.skipTest(f"symlinks unavailable: {exc}")
        old = self.now - 30 * DAY
        os.utime(cache, (old, old))
        result = self.cleanup_run(apply=True, deep=True)
        self.assertEqual(result["removed"]["files"], 0)
        self.assertIn("Linked path", result["skipped"][0]["reason"])
        self.assertTrue(data.exists() and (cache / "deps/chunk.js").exists())

    @unittest.skipUnless(os.name == "nt", "Windows file sharing")
    def test_open_test_binary_preserves_its_debug_symbols(self):
        binary, symbols = self.make_test_output("1111111111111111", days=30)
        with binary.open("rb"):
            self.assertEqual(self.cleanup_run(apply=True, deep=True)["removed"]["files"], 0)
            self.assertTrue(binary.exists() and symbols.exists())
