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
from unittest.mock import patch


SCRIPT = Path(__file__).resolve().parents[1] / "clean-dev-artifacts.py"
DAY = 24 * 60 * 60


class DevArtifactCleanupTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if SCRIPT.is_file():
            spec = importlib.util.spec_from_file_location("dev_artifact_cleanup", SCRIPT)
            cls.cleaner = importlib.util.module_from_spec(spec)
            sys.modules[spec.name] = cls.cleaner
            with patch.object(sys, "path", [str(SCRIPT.parent), *sys.path]):
                spec.loader.exec_module(cls.cleaner)

    def setUp(self):
        self.assertTrue(SCRIPT.is_file(), "The dev-artifact cleanup command is missing")
        temp = tempfile.TemporaryDirectory(prefix="xuanyu-cleanup-test-")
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

    def make_incremental_session(self, crate_name, crate_hash, session_id, session_hash, *, days, extra_name=None):
        crate_dir = self.root / f"target/debug/incremental/{crate_name}-{crate_hash}"
        session = crate_dir / f"{session_id}-{session_hash}"
        lock = self.file(crate_dir / f"{session_id}.lock", days=days, content="")
        dep = self.file(session / "dep-graph.bin", days=days)
        obj = self.file(session / ("a" * 25 + ".o"), days=days)
        created = [dep, obj]
        if extra_name:
            created.append(self.file(session / extra_name, days=days))
        timestamp = self.now - days * DAY
        os.utime(session, (timestamp, timestamp))
        os.utime(crate_dir, (timestamp, timestamp))
        return session, lock, created

    def make_tree(self, relative, *, days, filenames=("report.json",)):
        base = self.root / relative
        timestamp = self.now - days * DAY
        files = []
        for name in filenames:
            path = self.file(base / name, days=days)
            files.append(path)
        for directory in sorted({p.parent for p in files} | {base}, key=lambda p: len(p.parts), reverse=True):
            os.utime(directory, (timestamp, timestamp))
        return base, files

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
        program = self.make_test_output("4444444444444444", days=30, marker="bin-xuanyu-service")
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

    def test_incremental_sessions_rotate_per_crate_and_respect_compilers(self):
        older_session, older_lock, _ = self.make_incremental_session(
            "xuanyu_service", "0ohd9kppf25tf", "s-abc123-def456", "b" * 25, days=3,
        )
        latest_session, latest_lock, _ = self.make_incremental_session(
            "xuanyu_service", "17tom0tkya17l", "s-xyz789-uvw012", "c" * 25, days=2,
        )
        unfamiliar_session, _, _ = self.make_incremental_session(
            "xuanyu_service", "255ckb5v9tr03", "s-unk111-222333", "d" * 25, days=10, extra_name="unknown.dat",
        )

        # Compiler running blocks incremental cleanup
        blocked = self.cleanup_run(apply=True, processes=[{"Name": "rustc.exe"}])
        self.assertEqual(blocked["removed"]["files"], 0)
        self.assertTrue(older_session.exists())

        # Routine keeps latest 1 per crate (age < 7d), removes older duplicate (age >= 2d), keeps lock & unfamiliar
        routine = self.cleanup_run(apply=True)
        self.assertFalse(older_session.exists())
        self.assertTrue(older_lock.exists())
        self.assertTrue(latest_session.exists() and latest_lock.exists())
        self.assertTrue(unfamiliar_session.exists())
        self.assertEqual(routine["removed"]["files"], 2)
        self.assertEqual(routine["removed"]["directories"], 1)

        # Deep mode removes remaining latest session older than 1 day
        deep = self.cleanup_run(apply=True, deep=True)
        self.assertFalse(latest_session.exists())
        self.assertTrue(latest_lock.exists())
        self.assertTrue(unfamiliar_session.exists())
        self.assertEqual(deep["removed"]["files"], 2)

    def test_workspace_test_artifacts_rotate_and_protect_active_recordings(self):
        old_consumer, _ = self.make_tree("target/workspace-test-artifacts/technique-consumers/browser-old", days=3)
        new_consumer, _ = self.make_tree("target/workspace-test-artifacts/technique-consumers/browser-new", days=0.5)
        old_raw, _ = self.make_tree("target/workspace-test-artifacts/source-packs/v315-old.json.raw", days=1.5)
        new_raw, _ = self.make_tree("target/workspace-test-artifacts/source-packs/v315-new.json.raw", days=0.2)
        runs = [
            self.make_tree(f"target/workspace-test-artifacts/reference-test-workflow/runs/run-{i}", days=5 - i)[0]
            for i in range(4)
        ]
        old_ipc = self.file("target/workspace-test-artifacts/desktop-ipc-old.json", days=4)
        new_ipc = self.file("target/workspace-test-artifacts/desktop-ipc-new.json", days=0.5)
        pinned_gate = self.file("target/workspace-test-artifacts/release-assurance-desktop-ipc.json", days=30)
        ref_gz = self.file("target/workspace-test-artifacts/backend-source-cases/v315-signed-01.json.gz", days=30)
        ref_cov = self.file("target/workspace-test-artifacts/backend-source-cases/v315-all.coverage.json", days=30)
        manifest_protected, _ = self.make_tree(
            "target/workspace-test-artifacts/http-behaviors/pinned-by-manifest", days=30,
        )
        self.file(
            "scripts/audit/manifests/backend-active-release.json",
            days=10,
            content=json.dumps({
                "coverage": "target/workspace-test-artifacts/backend-source-cases/v315-all.coverage.json",
                "extra": "target/workspace-test-artifacts/http-behaviors/pinned-by-manifest/report.json",
            }),
        )

        # Active replay runner blocks workspace artifact cleanup
        blocked = self.cleanup_run(
            apply=True,
            processes=[{"Name": "node.exe", "CommandLine": "node scripts/audit/replay-technique-consumers.mjs --lane browser"}],
        )
        self.assertEqual(blocked["removed"]["files"], 0)
        self.assertTrue(old_consumer.exists() and old_raw.exists())

        # Unrelated process mentioning generic word 'final' does NOT block unrelated runs
        routine = self.cleanup_run(
            apply=True,
            processes=[{"Name": "xuanyu-service.exe", "ExecutablePath": str(self.root / "target/debug/xuanyu-service.exe")}],
        )
        self.assertFalse(old_consumer.exists())
        self.assertTrue(new_consumer.exists())
        self.assertFalse(old_raw.exists())
        self.assertTrue(new_raw.exists())
        # runs: keep latest 3 (run-1, run-2, run-3), remove run-0 (5 days old)
        self.assertFalse(runs[0].exists())
        self.assertTrue(all(run.exists() for run in runs[1:]))
        self.assertFalse(old_ipc.exists())
        self.assertTrue(new_ipc.exists())
        # Protected assets remain intact even in deep mode
        self.cleanup_run(apply=True, deep=True)
        self.assertTrue(all(p.exists() for p in (pinned_gate, ref_gz, ref_cov, manifest_protected)))
        self.assertEqual(routine["errors"], [])
