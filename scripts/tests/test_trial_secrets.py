import importlib.util
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

SCRIPT = Path(__file__).resolve().parents[2] / "deploy" / "cloud-account" / "enter-trial-secret.py"
spec = importlib.util.spec_from_file_location("trial_secret_helper", SCRIPT)
helper = importlib.util.module_from_spec(spec)
spec.loader.exec_module(helper)


class TrialSecretsTest(unittest.TestCase):
    def test_rotation_keeps_the_quota_key_and_replaces_only_verification_secret(self):
        with tempfile.TemporaryDirectory() as directory, \
             patch.object(os, "fchmod", create=True), patch.object(os, "fchown", create=True), \
             patch.object(helper, "quota_key_permissions_safe", return_value=True):
            helper.save_secrets(directory, "synthetic-first")
            quota_key = (Path(directory) / "trial-hmac").read_bytes()
            self.assertEqual(len(quota_key), 64)
            helper.save_secrets(directory, "synthetic-second")
            self.assertEqual((Path(directory) / "trial-hmac").read_bytes(), quota_key)
            self.assertEqual((Path(directory) / "turnstile").read_text(), "synthetic-second")

    def test_rejects_bad_input_and_an_invalid_existing_quota_key(self):
        with tempfile.TemporaryDirectory() as directory, \
             patch.object(os, "fchmod", create=True), patch.object(os, "fchown", create=True), \
             patch.object(helper, "quota_key_permissions_safe", return_value=True):
            with self.assertRaises(SystemExit):
                helper.save_secrets(directory, "bad secret")
            self.assertFalse((Path(directory) / "trial-hmac").exists())
            (Path(directory) / "trial-hmac").write_bytes(b"partial")
            with self.assertRaises(SystemExit):
                helper.save_secrets(directory, "synthetic-key")
            self.assertFalse((Path(directory) / "turnstile").exists())


if __name__ == "__main__":
    unittest.main()
