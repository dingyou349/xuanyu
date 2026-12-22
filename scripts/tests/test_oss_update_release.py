import base64
import gzip
import hashlib
import http.server
import json
import os
import random
import shutil
import socketserver
import subprocess
import sys
import tempfile
import threading
import unittest
import urllib.request
from pathlib import Path
from unittest.mock import patch

from _loader import load_script_module


def load_oss_release():
    path = Path(__file__).resolve().parents[2] / "scripts/release/prepare-oss-update.py"
    return load_script_module("prepare_oss_update", path)


@unittest.skipUnless(shutil.which("zstd.exe") or shutil.which("zstd"), "Zstandard CLI required")
class OssIncrementalReleaseTests(unittest.TestCase):
    def setUp(self):
        self.mod = load_oss_release()

    def test_windows_and_android_signed_delta_feeds_end_to_end_loopback(self):
        if not self.mod.TAURI_CLI.is_file():
            self.skipTest("Tauri CLI dependencies are not installed")

        with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ):
            os.environ.pop("TAURI_SIGNING_PRIVATE_KEY_PASSWORD", None)
            root = Path(tmp)
            key = root / "oss-test.key"
            subprocess.run(
                ["node", str(self.mod.TAURI_CLI), "signer", "generate", "--ci", "--write-keys", str(key)],
                env=self.mod.release_environment(dict(os.environ)),
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            pub_file = key.with_suffix(".key.pub")
            pub_b64 = self.mod.read_public_key_base64(pub_file)

            seed = random.Random(20261222).randbytes(512 * 1024)
            old_exe = root / "old.exe"
            new_exe = root / "new.exe"
            old_exe.write_bytes(seed)
            new_exe.write_bytes(seed[:81920] + b"XUANYU-WIN-0.3.1" + seed[81920:])

            old_apk = root / "old.apk"
            new_apk = root / "new.apk"
            old_apk.write_bytes(seed)
            new_apk.write_bytes(seed[:120000] + b"XUANYU-ANDROID-0.3.1" + seed[120000:])

            out_dir = root / "release-feed"
            win_summary = self.mod.build_signed_release(
                platform="windows",
                version="0.3.1",
                installer=new_exe,
                output_dir=out_dir,
                private_key_file=key,
                public_key_b64=pub_b64,
                previous_items=[("0.3.0", old_exe)],
                release_notes="- 新增开源自动增量更新\n- 解锁全部典藏外观",
            )
            and_summary = self.mod.build_signed_release(
                platform="android",
                version="0.3.1",
                installer=new_apk,
                output_dir=out_dir,
                private_key_file=key,
                public_key_b64=pub_b64,
                previous_items=[("0.3.0", old_apk)],
                release_notes="- Android 端新增 APK 级 Zstd 差量更新",
            )

            self.assertEqual(len(win_summary["deltas"]), 1)
            self.assertEqual(len(and_summary["deltas"]), 1)
            self.assertLess(win_summary["deltas"][0]["payload"]["size"], win_summary["full"]["size"] // 10)
            self.assertLess(and_summary["deltas"][0]["payload"]["size"], and_summary["full"]["size"] // 10)

            # Serve the generated static feed on loopback HTTP and simulate client fetch + delta restore.
            class QuietHandler(http.server.SimpleHTTPRequestHandler):
                def __init__(self, *args, **kwargs):
                    super().__init__(*args, directory=str(out_dir), **kwargs)

                def log_message(self, format, *args):
                    pass

            with socketserver.TCPServer(("127.0.0.1", 0), QuietHandler) as httpd:
                port = httpd.server_address[1]
                thread = threading.Thread(target=httpd.serve_forever, daemon=True)
                thread.start()
                try:
                    for feed_name, base_file, expected_file, expected_target in [
                        ("windows-x64-latest.json", old_exe, new_exe, "windows-x86_64-nsis"),
                        ("android-latest.json", old_apk, new_apk, "android-universal-apk"),
                    ]:
                        with urllib.request.urlopen(f"http://127.0.0.1:{port}/{feed_name}") as resp:
                            envelope = json.loads(resp.read().decode("utf-8"))
                        manifest_bytes = base64.b64decode(envelope["manifest"])
                        self.mod.verify_minisign_key_match(envelope["signature"], pub_b64)
                        manifest = json.loads(manifest_bytes.decode("utf-8"))
                        self.assertEqual(manifest["target"], expected_target)
                        self.assertEqual(manifest["version"], "0.3.1")
                        delta = manifest["deltas"][0]
                        patch_file = root / f"dl-{expected_target}.delta"
                        with urllib.request.urlopen(f"http://127.0.0.1:{port}/{delta['payload']['file']}") as resp:
                            patch_bytes = resp.read()
                        self.assertEqual(hashlib.sha256(patch_bytes).hexdigest(), delta["payload"]["sha256"])
                        patch_file.write_bytes(patch_bytes)

                        restored = root / f"restored-{expected_target}.bin"
                        subprocess.run(
                            [self.mod.find_zstd(), "-q", "-d", f"--patch-from={base_file}", str(patch_file), "-o", str(restored)],
                            check=True,
                        )
                        self.assertEqual(restored.read_bytes(), expected_file.read_bytes())
                        self.assertEqual(
                            hashlib.sha256(restored.read_bytes()).hexdigest(),
                            manifest["installer"]["sha256"],
                        )

                    # Also verify Windows full .exe.gz fallback matches exact installer bytes.
                    win_full_file = win_summary["full"]["file"]
                    with urllib.request.urlopen(f"http://127.0.0.1:{port}/{win_full_file}") as resp:
                        self.assertEqual(gzip.decompress(resp.read()), new_exe.read_bytes())
                finally:
                    httpd.shutdown()


if __name__ == "__main__":
    unittest.main()
