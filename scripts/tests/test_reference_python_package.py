"""Regression coverage for the reference release's Python file provenance."""

import importlib.util
from pathlib import Path
import py_compile
import shutil
import subprocess
import tempfile
import unittest
from _loader import load_script_module

SCRIPT = Path(__file__).resolve().parents[1] / "audit/reference-python-package.py"

def load_audit():
    module = load_script_module("reference_python_package", SCRIPT)
    return module

class ReferencePythonPackageTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        parent = Path(temporary.name)
        repo = parent / "repo"
        self.source = repo / "local/workspace/reference"
        files = {
            "astropy/app.py": b"VALUE = 1\n",
            "flatlib-ctrad2/data.json": b'{ "mode": 1 }\n',
            "vendor/tool.py": b"VALUE = 3\n",
        }
        for name, contents in files.items():
            file = self.source / name
            file.parent.mkdir(parents=True, exist_ok=True)
            file.write_bytes(contents)
        self.git = ["git", "-C", str(repo), "-c", "core.autocrlf=false",
                    "-c", "core.hooksPath=.git/no-hooks", "-c", "user.name=Test",
                    "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false"]
        for command in (["init", "-q"], ["add", "."], ["commit", "-qm", "Pinned release"]):
            self.run_git(*command)
        self.package = parent / "project"
        shutil.copytree(self.source, self.package)

    def report(self):
        return load_audit().audit_package(self.source, "HEAD", self.package)

    def run_git(self, *args):
        return subprocess.run([*self.git, *args], check=True, capture_output=True, text=True).stdout.strip()

    def test_audits_the_nested_git_root_and_keeps_original_byte_hashes(self):
        data = self.package / "flatlib-ctrad2/data.json"
        data.write_bytes(data.read_bytes().replace(b"\n", b"\r\n"))
        module = self.package / "astropy/app.py"
        py_compile.compile(str(module), doraise=True)
        report = self.report()
        self.assertTrue(report["matching"])
        self.assertEqual(report["files"], {"exact": 2, "lineEndingOnly": 1})
        self.assertEqual(report["bytecode"], 1)
        difference, = report["lineEndings"]
        self.assertEqual(difference["path"], "flatlib-ctrad2/data.json")
        self.assertNotEqual(difference["gitBlob"], difference["packageBlob"])
        self.assertEqual(report["packageSha256"], self.report()["packageSha256"])

    def test_checks_the_git_commit_and_rejects_missing_and_extra_runtime_files(self):
        (self.source / "astropy/app.py").write_bytes(b"VALUE = 2\n")
        self.assertTrue(self.report()["matching"])
        (self.package / "astropy/app.py").write_bytes(b"VALUE = 2\n")
        (self.package / "vendor/tool.py").unlink()
        (self.package / "astropy/extra.py").write_bytes(b"VALUE = 4\n")
        report = self.report()
        self.assertFalse(report["matching"])
        self.assertEqual(
            {(row["path"], row["reason"]) for row in report["issues"]},
            {("astropy/app.py", "changed"), ("vendor/tool.py", "missing"),
             ("astropy/extra.py", "unexpected")},
        )

    def test_rejects_a_cache_compiled_from_different_contents(self):
        path = self.package / "astropy/app.py"
        original = path.read_bytes()
        path.write_bytes(b"VALUE = 2\n")
        cached = py_compile.compile(str(path), doraise=True)
        path.write_bytes(original)
        report = self.report()
        self.assertFalse(report["matching"])
        self.assertIn({"path": Path(cached).relative_to(self.package).as_posix(),
                       "reason": "bytecode differs from source"}, report["issues"])

    def test_audits_pinned_content_even_with_a_local_replacement_ref(self):
        revision = self.run_git("rev-parse", "HEAD")
        (self.source / "astropy/app.py").write_bytes(b"VALUE = 2\n")
        self.run_git("commit", "-qam", "Different release")
        self.run_git("replace", revision, "HEAD")
        report = load_audit().audit_package(self.source, revision, self.package)
        self.assertEqual(report["revision"], revision)
        self.assertTrue(report["matching"])

if __name__ == "__main__":
    unittest.main()
