import importlib.util
from pathlib import Path
import tempfile
import unittest


class ServicePackageTests(unittest.TestCase):
    def module(self):
        path = Path(__file__).parents[1] / "package-rust-service.py"
        spec = importlib.util.spec_from_file_location("package_rust_service", path)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module

    def test_packages_exact_resources_and_licenses_without_overwriting(self):
        module = self.module()
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            source = root / "source.txt"
            source.write_bytes(b"immutable source\r\n")
            output = root / "package"
            module.assemble(output, [(source, "resources/source.txt"), (source, "licenses/SOURCE.txt")])
            self.assertEqual((output / "resources/source.txt").read_bytes(), source.read_bytes())
            self.assertEqual((output / "licenses/SOURCE.txt").read_bytes(), source.read_bytes())
            with self.assertRaises(FileExistsError):
                module.assemble(output, [(source, "resources/source.txt")])

    def test_missing_source_and_escape_are_rejected_before_creating_output(self):
        module = self.module()
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            output = root / "package"
            with self.assertRaises(FileNotFoundError):
                module.assemble(output, [(root / "missing", "file.txt")])
            self.assertFalse(output.exists())
            source = root / "source"
            source.write_bytes(b"source")
            with self.assertRaises(ValueError):
                module.assemble(output, [(source, "../escape")])
            self.assertFalse(output.exists())


if __name__ == "__main__":
    unittest.main()
