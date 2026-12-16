"""Worktree cleanup against disposable Git checkouts and Cargo-shaped files."""

import importlib.util
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import unittest
from unittest.mock import patch


SCRIPT = Path(__file__).resolve().parents[1] / "clean-worktree-builds.py"


class WorktreeBuildCleanupTests(unittest.TestCase):
    def setUp(self):
        self.assertTrue(SCRIPT.is_file(), "The worktree build cleanup command is missing")
        spec = importlib.util.spec_from_file_location("worktree_build_cleanup", SCRIPT)
        self.cleaner = importlib.util.module_from_spec(spec)
        with patch.object(sys, "path", [str(SCRIPT.parent), *sys.path]):
            spec.loader.exec_module(self.cleaner)
        temp = tempfile.TemporaryDirectory(prefix="xuanyu-worktree-clean-test-")
        self.addCleanup(temp.cleanup)
        base = Path(temp.name).resolve()
        self.main = base / "main"
        self.main.mkdir()
        self.other = base / "branch 中文"
        self.now = time.time()
        self.git(self.main, "init", "--quiet")
        (self.main / ".gitignore").write_text("/target/\n/.data/\n", encoding="utf-8")
        self.git(self.main, "add", ".gitignore")
        self.git(self.main, "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid",
                 "commit", "--quiet", "-m", "fixture")
        self.git(self.main, "worktree", "add", "--quiet", "--detach", str(self.other))

    def git(self, root, *args):
        return subprocess.run(["git", *args], cwd=root, check=True, capture_output=True)

    def age(self, path, hours=48):
        value = self.now - hours * 3600
        os.utime(path, (value, value))

    def file(self, relative, content="fixture", *, root=None):
        path = (root or self.other) / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8")
        self.age(path)
        return path

    def output(self, *, root=None, crate="example", digest="1111111111111111"):
        stem = f"{crate}-{digest}"
        rel = f"target/debug/deps/lib{stem}.rlib"
        base = root or self.other
        self.file(f"target/debug/deps/{stem}.d", f"{base / rel}: src/lib.rs\n", root=base)
        return self.file(rel, root=base)

    def incremental(self):
        base = Path("target/debug/incremental/example-0rokbdym5gjlf")
        session = base / "s-hojf6ncahf-1o3xfb6-3im2cfpys22gx0t8u7723klqs"
        self.file(base / "s-hojf6ncahf-1o3xfb6.lock")
        self.file(session / "dep-graph.bin")
        return self.file(session / "01i7xu81lfsl9ihdqdvb8zunu.o")

    def mark_checkout_old(self):
        git_dir = Path(os.fsdecode(self.git(self.other, "rev-parse", "--absolute-git-dir").stdout).strip())
        for path in (self.other, self.other / ".git", git_dir / "HEAD", git_dir / "index",
                     git_dir / "logs/HEAD", self.other / "target/debug"):
            if path.exists():
                self.age(path)
        debug = self.other / "target/debug"
        if debug.is_dir():
            for directory, _, _ in os.walk(debug):
                self.age(Path(directory))

    def run_cleanup(self, **options):
        with patch.object(self.cleaner, "windows_processes", return_value=[]):
            return self.cleaner.clean_worktrees(self.main, now=self.now, **options)

    def test_preview_is_read_only_and_apply_reports_exact_paths(self):
        keep = self.output(root=self.main)
        output = self.output()
        self.mark_checkout_old()
        preview = self.run_cleanup()
        self.assertEqual(preview["removed"]["files"], 0)
        self.assertEqual([item["path"] for item in preview["planned"]], [str(output)])
        self.assertTrue(output.exists() and keep.exists())

        applied = self.run_cleanup(apply=True)
        self.assertEqual(applied["planned"], preview["planned"])
        self.assertEqual(applied["removed"]["files"], 1)
        self.assertEqual(applied["removed"]["bytes"], len("fixture"))
        self.assertEqual(applied["removed"]["paths"], [str(output)])
        self.assertTrue(keep.exists())
        self.assertFalse(output.exists())
        self.assertEqual(self.run_cleanup(apply=True)["removed"]["files"], 0)

    def test_age_covers_checkout_activity_and_nested_build_outputs(self):
        output = self.output()
        self.assertEqual(self.run_cleanup(apply=True)["removed"]["files"], 0)
        self.mark_checkout_old()
        self.age(output, hours=4)
        self.assertEqual(self.run_cleanup(apply=True)["removed"]["files"], 0)
        self.assertTrue(output.exists())
        self.assertEqual(self.run_cleanup(apply=True, older_than_hours=2)["removed"]["files"], 1)

    def test_recent_source_edits_keep_the_worktree(self):
        output = self.output()
        self.mark_checkout_old()
        (self.other / ".gitignore").write_text("/target/\n/.data/\n# edited\n", encoding="utf-8")
        self.assertEqual(self.run_cleanup(apply=True)["removed"]["files"], 0)
        self.assertTrue(output.exists())

    def test_active_process_and_unscoped_compiler_keep_the_worktree(self):
        output = self.output()
        self.mark_checkout_old()
        for process in (
            {"Name": "node.exe", "CommandLine": f'node "{self.other / "web" / "vite.js"}"'},
            {"Name": "cargo.exe", "CommandLine": "cargo test"},
        ):
            with self.subTest(process=process), patch.object(
                self.cleaner, "windows_processes", return_value=[process]
            ):
                result = self.cleaner.clean_worktrees(self.main, now=self.now, apply=True)
                self.assertEqual(result["removed"]["files"], 0)
                self.assertTrue(any("process" in item["reason"] for item in result["skipped"]))
                self.assertTrue(output.exists())

    def test_process_start_after_preview_blocks_apply(self):
        output = self.output()
        self.mark_checkout_old()
        with patch.object(self.cleaner, "windows_processes", side_effect=[
            [], [{"Name": "rustc.exe"}],
        ]):
            result = self.cleaner.clean_worktrees(self.main, now=self.now, apply=True)
        self.assertEqual(result["removed"]["files"], 0)
        self.assertTrue(output.exists())

    def test_build_activity_between_scan_and_apply_keeps_the_worktree(self):
        output = self.output()
        self.mark_checkout_old()

        def starts_building():
            (output.parent / "new-build.rmeta").write_bytes(b"new build")
            return []

        snapshots = iter((lambda: [], starts_building))
        with patch.object(self.cleaner, "windows_processes", side_effect=lambda: next(snapshots)()):
            result = self.cleaner.clean_worktrees(self.main, now=self.now, apply=True)
        self.assertEqual(result["removed"]["files"], 0)
        self.assertTrue(output.exists())

    def test_incomplete_process_inventory_reports_error_and_preserves_outputs(self):
        output = self.output()
        self.mark_checkout_old()
        with patch.object(self.cleaner, "windows_processes",
                          side_effect=RuntimeError("Cannot verify running Windows processes")):
            result = self.cleaner.clean_worktrees(self.main, now=self.now, apply=True)
        self.assertEqual(result["removed"]["files"], 0)
        self.assertEqual(result["errors"][0]["path"], str(self.other))
        self.assertTrue(output.exists())

    def test_build_script_dep_info_handles_escaped_worktree_spaces(self):
        directory = Path("target/debug/build/fixture-1111111111111111")
        stem = "build_script_build-1111111111111111"
        output = self.file(directory / (stem + ".exe"))
        self.file(directory / (stem + ".d"), str(output).replace(" ", "\\ ") + ": build.rs\n")
        self.mark_checkout_old()
        self.assertEqual(self.run_cleanup(apply=True)["removed"]["paths"], [str(output)])

    def test_force_added_and_hard_linked_outputs_are_preserved(self):
        tracked = self.output(crate="tracked")
        self.git(self.other, "add", "-f", "--", str(tracked))
        linked = self.output(crate="linked", digest="2222222222222222")
        alias = self.other / "target/debug/user-copy.rlib"
        os.link(linked, alias)
        visible = self.output(crate="visible", digest="3333333333333333")
        (self.other / ".gitignore").write_text(
            f"/target/debug/deps/*\n!/{visible.relative_to(self.other).as_posix()}\n",
            encoding="utf-8",
        )
        self.age(self.other / ".gitignore")
        self.mark_checkout_old()
        result = self.run_cleanup(apply=True)
        self.assertEqual(result["removed"]["files"], 0)
        self.assertEqual({item["path"] for item in result["skipped"]},
                         {str(self.main), str(self.other), str(tracked), str(linked), str(visible)})
        self.assertTrue(all(path.exists() for path in (tracked, linked, alias, visible)))

    def test_junction_or_symlink_cannot_redirect_debug_cleanup(self):
        outside = self.output(root=self.main)
        target = self.other / "target"
        target.mkdir()
        if os.name == "nt":
            result = subprocess.run(
                ["cmd.exe", "/d", "/c", "mklink", "/J", str(target / "debug"), str(outside.parent.parent)],
                capture_output=True,
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            self.addCleanup((target / "debug").rmdir)
        else:
            (target / "debug").symlink_to(outside.parent.parent, target_is_directory=True)
        result = self.run_cleanup(apply=True)
        self.assertEqual(result["removed"]["files"], 0)
        self.assertTrue(any("Linked path" in item["reason"] for item in result["skipped"]))
        self.assertTrue(outside.exists())

    def test_preserves_release_abi_wasm_test_evidence_packages_data_and_unknown_debug(self):
        output = self.output()
        session_file = self.incremental()
        retained = [
            self.file(path) for path in (
                ".data/user.db", "target/release/xuanyu.exe", "target/abi/xuanyu.dll",
                "target/wasm32-unknown-unknown/debug/xuanyu.wasm",
                "target/workspace-test-artifacts/summary.json", "target/debug/bundle/setup.msi",
                "target/debug/xuanyu-updater-acceptance.exe", "target/debug/deps/result.json",
                "target/debug/deps/libexample-1111111111111111.wasm",
                "target/debug/deps/libunknown-1111111111111111.rlib",
                "target/debug/build/example-1111111111111111/out/report.json",
            )
        ]
        self.mark_checkout_old()
        result = self.run_cleanup(apply=True)
        self.assertFalse(result["errors"])
        self.assertFalse(output.exists() or session_file.exists())
        self.assertTrue(all(path.exists() for path in retained))

    def test_locked_worktree_is_preserved(self):
        output = self.output()
        self.mark_checkout_old()
        self.git(self.main, "worktree", "lock", str(self.other))
        result = self.run_cleanup(apply=True)
        self.assertEqual(result["removed"]["files"], 0)
        self.assertTrue(output.exists())

    @unittest.skipUnless(os.name == "nt", "Windows file sharing")
    def test_occupied_output_remains_and_clear_output_is_removed(self):
        occupied = self.output(crate="occupied")
        clear = self.output(crate="clear", digest="2222222222222222")
        self.mark_checkout_old()
        with occupied.open("rb"):
            result = self.run_cleanup(apply=True)
        self.assertEqual(result["removed"]["paths"], [str(clear)])
        self.assertTrue(any(item["path"] == str(occupied) for item in result["skipped"]))
        self.assertTrue(occupied.exists())

    def test_deletion_failure_reports_exact_path_and_actual_partial_counts(self):
        blocked = self.output(crate="blocked")
        clear = self.output(crate="clear", digest="2222222222222222")
        self.mark_checkout_old()
        unlink = Path.unlink

        def fail_one(path):
            if path == blocked:
                raise PermissionError("fixture denial")
            return unlink(path)

        with patch.object(Path, "unlink", fail_one):
            result = self.run_cleanup(apply=True)
        self.assertEqual(result["removed"]["paths"], [str(clear)])
        self.assertEqual(len(result["errors"]), 1)
        self.assertEqual(result["errors"][0]["path"], str(blocked))
        self.assertIn("fixture denial", result["errors"][0]["error"])
        self.assertTrue(blocked.exists())

    def test_default_cli_preview_is_json_and_has_no_side_effects(self):
        output = self.output()
        self.mark_checkout_old()
        with patch.object(self.cleaner, "__file__", str(self.main / "scripts" / SCRIPT.name)), patch.object(
            self.cleaner, "windows_processes", return_value=[]
        ), patch("sys.stdout", new_callable=io.StringIO) as captured:
            self.assertEqual(self.cleaner.main(["--json"]), 0)
        payload = json.loads(captured.getvalue())
        self.assertEqual(payload["olderThanHours"], 24)
        self.assertFalse(payload["apply"])
        self.assertTrue(output.exists())
