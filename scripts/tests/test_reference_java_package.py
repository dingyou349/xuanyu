"""Exercise the class and resource comparisons used by reference rebuilds."""

import importlib.util
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile, ZipInfo


SCRIPT = Path(__file__).resolve().parents[1] / "audit/reference-java-package.py"
SPEC = importlib.util.spec_from_file_location("reference_java_package", SCRIPT)
AUDIT = importlib.util.module_from_spec(SPEC)


class JavaPackageTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        SPEC.loader.exec_module(AUDIT)

    def test_only_the_reviewed_pair_is_accepted_for_the_same_class_and_release(self):
        shipped = b"class with debug parameter name"
        compiled = b"class with generated parameter name"
        path = "lib/example.jar!/a/Test$1.class"
        one = {path: {"packagedSha256": AUDIT.sha256(shipped),
                      "rebuiltSha256": AUDIT.sha256(compiled),
                      "reason": "known debug name"}}
        result = AUDIT.compare_classes("lib/example.jar", {"a/Test$1.class": shipped},
                                       {"a/Test$1.class": compiled}, one)
        self.assertEqual(result["exact"], 0)
        self.assertEqual([item["path"] for item in result["reviewedDifferences"]], [path])
        self.assertEqual(result["issues"], [])
        drift = AUDIT.compare_classes("lib/example.jar", {"a/Test$1.class": shipped},
                                      {"a/Test$1.class": compiled + b"!"}, one)
        self.assertEqual([item["reason"] for item in drift["issues"]], ["changed class"])
        unreviewed = AUDIT.compare_classes("lib/example.jar", {"a/Test$1.class": shipped},
                                           {"a/Test$1.class": compiled}, {})
        self.assertEqual([item["reason"] for item in unreviewed["issues"]], ["changed class"])

    def test_rejects_a_missing_class_and_a_new_class(self):
        result = AUDIT.compare_classes("boot.jar", {"gone.class": b"1", "stay.class": b"a"},
                                       {"new.class": b"2", "stay.class": b"a"}, {})
        self.assertEqual(result["exact"], 1)
        self.assertEqual([(row["path"], row["reason"]) for row in result["issues"]],
                         [("boot.jar!/gone.class", "class missing from rebuild"),
                          ("boot.jar!/new.class", "class missing from package")])

    def test_resources_track_text_line_endings_and_keep_binary_bytes_exact(self):
        expected = {"data.properties": AUDIT.git_blob(b"a=b\n", "sha1"),
                    "images/data.bin": AUDIT.git_blob(b"\x01\n", "sha1"),
                    "config.xml": AUDIT.git_blob(b"<x/>\n", "sha1")}
        installed = {"data.properties": b"a=b\r\n", "images/data.bin": b"\x01\r\n",
                     "config.xml": b"<x/>\n", "untracked.xml": b"<empty/>"}
        result = AUDIT.compare_resources("boot.jar", installed, expected, "sha1")
        self.assertEqual(result["exact"], 1)
        self.assertEqual([row["path"] for row in result["lineEndings"]], ["boot.jar!/data.properties"])
        self.assertEqual([(row["path"], row["reason"]) for row in result["issues"]],
                         [("boot.jar!/images/data.bin", "changed resource"),
                          ("boot.jar!/untracked.xml", "unexpected resource")])

    def test_rebuilt_jar_preserves_package_directories_order_and_metadata(self):
        with TemporaryDirectory() as folder:
            installed = Path(folder) / "installed.jar"
            rebuilt = Path(folder) / "rebuilt.jar"
            date = (2024, 8, 1, 13, 10, 0)
            with ZipFile(installed, "w") as archive:
                archive.comment = b"original archive"
                archive.writestr("META-INF/MANIFEST.MF", b"Manifest-Version: 1.0\r\n")
                archive.writestr(ZipInfo("spacex/", date), b"")
                archive.writestr("spacex/Existing.class", b"installed class")
                archive.writestr("spacex/old.json", b"installed resource")
                archive.writestr("spacex/Removed.class", b"removed class")

            classes = {"spacex/Existing.class": b"rebuilt class", "spacex/new/Added.class": b"new class"}
            resources = {"spacex/old.json": b"pinned resource"}
            AUDIT.rebuild_jar(installed, rebuilt, classes, resources)

            with ZipFile(rebuilt) as archive:
                self.assertEqual(archive.namelist(), [
                    "META-INF/MANIFEST.MF", "spacex/", "spacex/Existing.class", "spacex/old.json",
                    "spacex/new/", "spacex/new/Added.class",
                ])
                self.assertTrue(archive.getinfo("spacex/").is_dir())
                self.assertEqual(archive.getinfo("spacex/").date_time, date)
                self.assertEqual(archive.comment, b"original archive")
                self.assertEqual(archive.read("META-INF/MANIFEST.MF"), b"Manifest-Version: 1.0\r\n")
            self.assertEqual(AUDIT.jar_payload(rebuilt), (classes, resources))


if __name__ == "__main__":
    unittest.main()
