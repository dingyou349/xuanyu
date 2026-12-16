import importlib.util
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from _loader import load_script_module

SCRIPT = Path(__file__).resolve().parents[2] / "deploy/cloud-account/enter-email-sending.py"
helper = load_script_module("email_sending_secrets", SCRIPT)

ACCOUNT_ID = "0123456789abcdef0123456789abcdef"
FAKE_HMAC = "a" * 64

class EmailSendingSecretsTest(unittest.TestCase):
    def test_resend_token_can_rotate_with_the_same_hmac_as_cloudflare(self):
        with tempfile.TemporaryDirectory() as tmp, \
             patch.object(os, "fchmod", create=True), patch.object(os, "fchown", create=True), \
             patch.object(helper, "key_permissions_safe", return_value=True), \
             patch.object(helper.secrets, "token_hex", return_value=FAKE_HMAC) as generate:
            directory = Path(tmp)
            helper.save_resend_secret(directory, "re_synthetic-first")
            helper.save_secrets(directory, ACCOUNT_ID, "synthetic-cloudflare-token")
            with self.assertRaises(SystemExit):
                helper.save_resend_secret(directory, "re_bad\ntoken")
            self.assertEqual((directory / "email-resend-token").read_text("ascii"), "re_synthetic-first")
            helper.save_resend_secret(directory, "re_synthetic-second")
            generate.assert_called_once_with(32)
            self.assertEqual((directory / "email-otp-hmac").read_text("ascii"), FAKE_HMAC)
            self.assertEqual((directory / "email-resend-token").read_text("ascii"), "re_synthetic-second")
            self.assertEqual((directory / "cloudflare-email-token").read_text("ascii"), "synthetic-cloudflare-token")

    def test_token_rotation_preserves_the_hmac_key(self):
        with tempfile.TemporaryDirectory() as tmp, \
             patch.object(os, "fchmod", create=True), patch.object(os, "fchown", create=True), \
             patch.object(helper, "key_permissions_safe", return_value=True), \
             patch.object(helper.secrets, "token_hex", return_value=FAKE_HMAC) as generate:
            directory = Path(tmp)
            helper.save_secrets(directory, ACCOUNT_ID, "synthetic-token-first")
            helper.save_secrets(directory, ACCOUNT_ID, "synthetic-token-second")
            generate.assert_called_once_with(32)
            self.assertEqual((directory / "email-otp-hmac").read_text("ascii"), FAKE_HMAC)
            self.assertEqual((directory / "cloudflare-email-account").read_text("ascii"), ACCOUNT_ID)
            self.assertEqual((directory / "cloudflare-email-token").read_text("ascii"), "synthetic-token-second")

    def test_invalid_credentials_and_corrupt_hmac_leave_the_token_intact(self):
        with tempfile.TemporaryDirectory() as tmp, \
             patch.object(os, "fchmod", create=True), patch.object(os, "fchown", create=True), \
             patch.object(helper, "key_permissions_safe", return_value=True):
            directory = Path(tmp)
            token = directory / "cloudflare-email-token"
            token.write_text("synthetic-existing-token", encoding="ascii")
            for account, candidate in [(ACCOUNT_ID, "malformed\ntoken"), ("../other", "synthetic-token")]:
                with self.assertRaises(SystemExit):
                    helper.save_secrets(directory, account, candidate)
                self.assertFalse((directory / "email-otp-hmac").exists())
                self.assertEqual(token.read_text("ascii"), "synthetic-existing-token")
            (directory / "email-otp-hmac").write_text("partial", encoding="ascii")
            with self.assertRaises(SystemExit):
                helper.save_secrets(directory, ACCOUNT_ID, "synthetic-new-token")
            self.assertEqual(token.read_text("ascii"), "synthetic-existing-token")

    def test_brevo_and_smtp_secrets_validate_and_reuse_hmac(self):
        with tempfile.TemporaryDirectory() as tmp, \
             patch.object(os, "fchmod", create=True), patch.object(os, "fchown", create=True), \
             patch.object(helper, "key_permissions_safe", return_value=True), \
             patch.object(helper.secrets, "token_hex", return_value=FAKE_HMAC) as generate:
            directory = Path(tmp)
            helper.save_brevo_secret(directory, "xkeysib-0123456789abcdef0123456789abcdef")
            with self.assertRaises(SystemExit):
                helper.save_brevo_secret(directory, "not-a-brevo-key")
            helper.save_smtp_secrets(directory, "no-reply@example.com", "smtp-pass-123")
            with self.assertRaises(SystemExit):
                helper.save_smtp_secrets(directory, "bad\nuser", "smtp-pass-123")
            generate.assert_called_once_with(32)
            self.assertEqual((directory / "email-brevo-key").read_text("utf-8"), "xkeysib-0123456789abcdef0123456789abcdef")
            self.assertEqual((directory / "email-smtp-user").read_text("utf-8"), "no-reply@example.com")
            self.assertEqual((directory / "email-smtp-pass").read_text("utf-8"), "smtp-pass-123")

if __name__ == "__main__":
    unittest.main()
