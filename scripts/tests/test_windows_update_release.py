import base64
import gzip
import hashlib
import importlib.util
import os
import random
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from _loader import load_script_module

def load_release():
    path = Path(__file__).resolve().parents[2] / "deploy/windows-updater/prepare.py"
    release = load_script_module("prepare_windows_update", path)
    return release

class WindowsUpdateConfigurationTests(unittest.TestCase):
    def setUp(self):
        self.release = load_release()

    def test_desktop_build_uses_official_feed_and_verified_key_in_a_clean_environment(self):
        env = self.release.desktop_build_environment("verified-public-key", {
            "PATH": "release-tools", "TAURI_CONFIG": "stale overlay",
            "TAURI_SIGNING_PRIVATE_KEY": "inherited secret",
            "TAURI_SIGNING_PRIVATE_KEY_FILE": "inherited path",
            "TAURI_SIGNING_PRIVATE_KEY_PATH": "inherited path",
            "TAURI_SIGNING_PRIVATE_KEY_PASSWORD": "inherited password",
            "XUANYU_WINDOWS_UPDATE_FEED": "https://stale.example/latest.json",
            "XUANYU_WINDOWS_UPDATE_PUBLIC_KEY": "stale key",
            "XUANYU_WINDOWS_UPDATE_TEST": "1",
        })
        self.assertEqual(env, {
            "PATH": "release-tools",
            "XUANYU_WINDOWS_UPDATE_FEED": "https://xuanyu.app/downloads/windows/x64/latest.json",
            "XUANYU_WINDOWS_UPDATE_PUBLIC_KEY": "verified-public-key",
        })

    def test_signing_config_cannot_override_application_or_updater_bundle(self):
        thumbprint = "AB" * 20
        windows = {"certificateThumbprint": thumbprint, "digestAlgorithm": "sha256",
                   "timestampUrl": "https://timestamp.example", "tsp": True}
        self.assertEqual(self.release.signing_settings({"bundle": {"windows": windows}}), windows)
        self.assertEqual(self.release.signing_settings({"bundle": {"windows": {
            "signCommand": {"cmd": "sign-tool.exe", "args": ["sign", "%1"]},
        }}}), {"signCommand": {"cmd": "sign-tool.exe", "args": ["sign", "%1"]}})
        for invalid in (
            {"identifier": "other.app", "bundle": {"windows": windows}},
            {"bundle": {"windows": {**windows, "nsis": {"compression": "lzma"}}}},
            {"bundle": {"windows": {**windows, "timestampUrl": ""}}},
            {"bundle": {"windows": {"signCommand": "sign-tool.exe --without-file"}}},
        ):
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                self.release.signing_settings(invalid)

    @unittest.skipUnless(sys.platform == "win32" and shutil.which("minisign.exe"), "Windows Minisign CLI")
    def test_signature_must_match_public_key_bytes_even_when_key_id_matches(self):
        if not self.release.TAURI_CLI.is_file():
            self.skipTest("Tauri CLI dependencies are not installed")
        with tempfile.TemporaryDirectory() as temporary, patch.dict(os.environ):
            os.environ.pop("TAURI_SIGNING_PRIVATE_KEY_PASSWORD", None)
            directory = Path(temporary)
            key = directory / "test.key"
            subprocess.run(
                ["node", str(self.release.TAURI_CLI), "signer", "generate", "--ci", "--write-keys", str(key)],
                env=self.release.release_environment(os.environ), check=True,
                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            )
            public_key = key.with_suffix(".key.pub").read_text(encoding="ascii").strip()
            self.assertTrue(self.release.sign_document(b"release manifest", directory, key, public_key))
            comment, body = base64.b64decode(public_key).splitlines()
            changed = bytearray(base64.b64decode(body))
            changed[-1] ^= 1
            wrong_key = base64.b64encode(comment + b"\n" + base64.b64encode(changed) + b"\n").decode("ascii")
            with self.assertRaisesRegex(ValueError, "Minisign could not verify"):
                self.release.sign_document(b"release manifest", directory, key, wrong_key)

@unittest.skipUnless(sys.platform == "win32" and shutil.which("zstd.exe"), "Windows Zstandard CLI")
class WindowsUpdateReleaseTests(unittest.TestCase):
    def setUp(self):
        self.release = load_release()

    def test_smaller_patch_and_full_archive_reconstruct_same_installer(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source = root / "old.exe"
            target = root / "new.exe"
            files = root / "assets"
            files.mkdir()
            seed = random.Random(243).randbytes(512 * 1024)
            source.write_bytes(seed)
            target.write_bytes(seed[:70214] + b"updated" + seed[70214:])
            full = self.release.compress_installer(target, files)
            delta = self.release.create_patch(source, target, files, full["size"])
            self.assertIsNotNone(delta)
            self.assertLess(delta["size"], full["size"] // 10)
            self.assertEqual(
                gzip.decompress((files / full["file"]).read_bytes()), target.read_bytes()
            )
            expected = hashlib.sha256(target.read_bytes()).hexdigest()
            self.assertEqual(self.release.fingerprint(target)["sha256"], expected)
            self.assertEqual(delta["base"], self.release.fingerprint(source))

    def test_omits_patch_when_it_costs_at_least_as_much_as_full_download(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source = root / "old.exe"
            target = root / "new.exe"
            source.write_bytes(b"A" * 100_000)
            target.write_bytes(b"B" * 100_000)
            self.assertIsNone(self.release.create_patch(source, target, root, 10))
            self.assertEqual(list(root.glob("*.delta")), [])

if __name__ == "__main__":
    unittest.main()
