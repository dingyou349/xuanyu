import importlib.util
import json
import os
import shutil
import subprocess
import tempfile
import unittest
from unittest.mock import patch
from pathlib import Path


SCRIPT = Path(__file__).resolve().parents[1] / "import-core.py"


class ImportCoreTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.base = Path(self.temp.name)
        self.source = self.base / "desktop-runtime"
        self.workspace = self.base / "new-project"
        self.workspace.mkdir()
        self.destination = self.workspace / ".runtime" / "core"
        fixtures = {
            "project/astropy/websrv/webchartsrv.py": b"engine = 'original'\n",
            "project/flatlib-ctrad2/flatlib/__init__.py": b"flatlib\n",
            "project/vendor/engine.py": b"vendor\n",
            "project/THIRD_PARTY_NOTICES.md": b"licenses\n",
            "rt/python/python.exe": b"python-runtime\n",
            "rt/bundle/astrostudyboot-exploded/BOOT-INF/horosa-uber.jar": b"java-core\n",
        }
        for name, content in fixtures.items():
            path = self.source / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(content)

    def tearDown(self):
        self.temp.cleanup()

    def load(self):
        self.assertTrue(SCRIPT.is_file(), "Independent runtime importer is not implemented")
        spec = importlib.util.spec_from_file_location("import_core", SCRIPT)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module

    def imported(self):
        return self.load().import_runtime(self.source, self.destination, self.workspace)

    def test_imported_engine_remains_independent_after_source_changes(self):
        snapshot = self.imported()
        original = self.source / "project/astropy/websrv/webchartsrv.py"
        original.write_bytes(b"changed after desktop update\n")
        self.assertEqual((snapshot / "project/astropy/websrv/webchartsrv.py").read_bytes(), b"engine = 'original'\n")
        self.assertEqual((snapshot / "java/horosa-core.jar").read_bytes(), b"java-core\n")

    def test_same_source_reuses_verified_snapshot_without_rewriting(self):
        first = self.imported()
        copied = first / "java/horosa-core.jar"
        timestamp = copied.stat().st_mtime_ns
        second = self.imported()
        self.assertEqual(first, second)
        self.assertEqual(copied.stat().st_mtime_ns, timestamp)

    def test_changed_source_creates_new_snapshot_and_preserves_old(self):
        first = self.imported()
        (self.source / "project/vendor/engine.py").write_bytes(b"new engine\n")
        second = self.imported()
        self.assertNotEqual(first, second)
        self.assertEqual((first / "project/vendor/engine.py").read_bytes(), b"vendor\n")

    def test_tampered_existing_snapshot_is_rejected_and_not_overwritten(self):
        first = self.imported()
        copied = first / "java/horosa-core.jar"
        copied.write_bytes(b"corrupted")
        with self.assertRaisesRegex(ValueError, "integrity"):
            self.imported()
        self.assertEqual(copied.read_bytes(), b"corrupted")

    def test_added_executable_source_in_snapshot_fails_verification(self):
        snapshot = self.imported()
        (snapshot / "project/vendor/injected.py").write_bytes(b"unexpected code")
        with self.assertRaisesRegex(ValueError, "inventory"):
            self.load().verify_snapshot(snapshot)

    def test_python_caches_are_excluded_from_identity_and_integrity_inventory(self):
        cache = self.source / "project/astropy/__pycache__/generated.pyc"
        cache.parent.mkdir()
        cache.write_bytes(b"transient")
        snapshot = self.imported()
        self.assertFalse((snapshot / "project/astropy/__pycache__").exists())
        new_cache = snapshot / "project/astropy/__pycache__/new.pyc"
        new_cache.parent.mkdir()
        new_cache.write_bytes(b"new transient")
        self.load().verify_snapshot(snapshot)

    def test_destination_outside_workspace_is_rejected_before_copying(self):
        outside = self.base / "outside"
        with self.assertRaisesRegex(ValueError, "workspace"):
            self.load().import_runtime(self.source, outside, self.workspace)
        self.assertFalse(outside.exists())

    def test_intersecting_source_and_destination_are_rejected(self):
        with self.assertRaisesRegex(ValueError, "intersect"):
            self.load().import_runtime(self.source, self.source / "copies", self.base)

    def test_missing_runtime_component_is_rejected_without_partial_snapshot(self):
        (self.source / "rt/python/python.exe").unlink()
        with self.assertRaisesRegex(ValueError, "missing"):
            self.imported()
        self.assertFalse(self.destination.exists())

    def test_provenance_does_not_invent_a_git_commit_for_installed_artifacts(self):
        snapshot = self.imported()
        manifest = json.loads((snapshot / "manifest.json").read_text(encoding="utf-8"))
        self.assertEqual(manifest["origin"]["type"], "installed-runtime")
        self.assertNotIn("gitCommit", manifest["origin"])
        self.assertEqual(manifest["fingerprint"], snapshot.name)
        self.assertEqual(len(manifest["files"]), 6)

    def test_manifest_traversal_cannot_read_outside_snapshot(self):
        snapshot = self.imported()
        path = snapshot / "manifest.json"
        manifest = json.loads(path.read_text(encoding="utf-8"))
        manifest["files"][0]["path"] = "../../outside"
        path.write_text(json.dumps(manifest), encoding="utf-8")
        with self.assertRaises(ValueError):
            self.load().verify_snapshot(snapshot)

    def test_source_symlink_is_rejected(self):
        link = self.source / "project/vendor/link.py"
        try:
            link.symlink_to(self.source / "project/vendor/engine.py")
        except OSError as exc:
            self.skipTest(f"Host cannot create symlinks: {exc}")
        with self.assertRaisesRegex(ValueError, "link"):
            self.imported()

    def junction(self, relative):
        original = self.source / relative
        outside = self.base / ("external-" + original.name)
        self.assertTrue(original.resolve().is_relative_to(self.base))
        self.assertTrue(outside.resolve().is_relative_to(self.base))
        original.rename(outside)
        if os.name == "nt":
            shell = shutil.which("pwsh") or "powershell"
            lexical = str(original).replace("'", "''")
            target = str(outside).replace("'", "''")
            result = subprocess.run([shell, "-NoProfile", "-NonInteractive", "-Command",
                                     f"New-Item -ItemType Junction -Path '{lexical}' -Target '{target}' | Out-Null"],
                                    capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        else:
            original.symlink_to(outside, target_is_directory=True)

    def test_project_ancestor_junction_is_rejected_before_content_access(self):
        self.junction("project")
        module = self.load()
        with patch.object(module, "sha256_file", side_effect=AssertionError("must reject before opening linked files")):
            with self.assertRaisesRegex(ValueError, "link|junction"):
                module.import_runtime(self.source, self.destination, self.workspace)
        self.assertFalse(self.destination.exists())

    def test_boot_inf_ancestor_junction_is_rejected_before_java_content_access(self):
        self.junction("rt/bundle/astrostudyboot-exploded/BOOT-INF")
        module = self.load()
        original_sha = module.sha256_file
        def safe_sha(path):
            if path.name == "horosa-uber.jar":
                raise AssertionError("must reject before opening external Java runtime")
            return original_sha(path)
        with patch.object(module, "sha256_file", side_effect=safe_sha):
            with self.assertRaisesRegex(ValueError, "link|junction"):
                module.import_runtime(self.source, self.destination, self.workspace)
        self.assertFalse(self.destination.exists())


if __name__ == "__main__":
    unittest.main()
