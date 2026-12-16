"""Verify the account release carries what the management migration needs."""

import contextlib
import importlib.util
import io
import os
import tarfile
import tempfile
import unittest
from pathlib import Path


REPOSITORY = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location(
    "cloud_account_release", REPOSITORY / "deploy/cloud-account/package_release.py"
)
release = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(release)

MIGRATIONS = (
    "1700000000000_baseline.sql",
    "1700000000010_ai_jobs.sql",
    "console/001_console.sql",
    "quality/001_quality.sql",
    "quality/002_commands.sql",
    "ai/202611100001_chat_quota.sql",
    "ai/202611100002_auth_throttle.sql",
    "ai/202611110001_trial.sql",
    "console/002_product_version.sql",
    "console/003_model_policy.sql",
    "console/004_ai_providers.sql",
    "console/005_ai_commerce.sql",
    "console/006_ai_gateway.sql",
    "console/007_ai_requests.sql",
    "console/008_ai_capability_authority.sql",
    "console/009_console_email_mfa.sql",
    "console/010_console_password_recovery.sql",
    "console/011_ai_redemption_and_free_weights.sql",
    "console/012_admin_operations_and_announcements.sql",
    "console/013_credits_and_cloud_drive.sql",
    "console/016_order_recovery.sql",
    "console/017_chat_accounting.sql",
    "console/018_cloud_drive_cleanup.sql",
    "archives/001_cloud_archives.sql",
    "archives/002_allowed_chart_projections.sql",
    "auth/001_oauth.sql",
    "auth/002_email_verification.sql",
    "auth/003_google_oauth.sql",
    "auth/004_account_avatars.sql",
    "auth/005_discord_oauth.sql",
    "auth/006_qq_oauth.sql",
    "auth/007_linuxdo_oauth.sql",
    "auth/008_account_merge.sql",
    "auth/009_email_account_security.sql",
    "auth/010_usernames.sql",
    "auth/011_session_devices.sql",
)
REQUIRED = (
    "backend/cloud-go/go.mod",
    "deploy/cloud-account/node-entry.mjs",
    "deploy/cloud-account/console-entry.mjs",
    "deploy/cloud-account/secret-files.mjs",
    "deploy/cloud-account/compose.yaml",
    "deploy/cloud-account/initialize-auth-security.sh",
    "deploy/cloud-account/compose.admin.yaml",
    "deploy/cloud-account/compose.oauth.yaml",
    "deploy/cloud-account/compose.oauth-google.yaml",
    "deploy/cloud-account/compose.oauth-discord.yaml",
    "deploy/cloud-account/compose.oauth-qq.yaml",
    "deploy/cloud-account/compose.oauth-linuxdo.yaml",
    "deploy/cloud-account/enter-github-oauth.py",
    "deploy/cloud-account/compose.email.yaml",
    "deploy/cloud-account/compose.email-resend.yaml",
    "deploy/cloud-account/compose.email-brevo-fallback.yaml",
    "deploy/cloud-account/compose.admin-email-resend.yaml",
    "deploy/cloud-account/compose.admin-email-brevo-fallback.yaml",
    "deploy/cloud-account/enter-email-sending.py",
    "deploy/cloud-account/compose.trial.yaml",
    "deploy/cloud-account/enter-trial-secret.py",
    "deploy/cloud-account/check-trial-secret.mjs",
    "deploy/cloud-account/TRIAL-OPERATIONS.md",
    "deploy/cloud-account/enter-axonhub-key.py",
    "deploy/cloud-account/enter-cloudflare-token.py",
    "deploy/cloud-account/public-gateway.conf",
    "deploy/cloud-account/gateway-health.py",
    "deploy/cloud-account/internal-nginx.conf",
    "deploy/cloud-account/backup.py",
    "deploy/cloud-account/BACKUP.md",
    "deploy/cloud-account/xuanyu-cloud-backup.service",
    "deploy/cloud-account/xuanyu-cloud-backup.timer",
    "pnpm-workspace.yaml",
    "shared/ai/subscription-presets.mjs",
    "shared/api/cloud-archive.mjs",
    "shared/api/public-cloud-v2.mjs",
    "docs/contract/openapi.v1.json",
    "pc-contract/operations.v1.json",
    "scripts/initialize-ai-postgres.sql",
)


class CloudAccountReleaseTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.original = release.ROOT, release.OUTPUT
        release.ROOT = self.root
        release.OUTPUT = self.root / "output/release.tar"
        release.OUTPUT.parent.mkdir()
        for path in REQUIRED:
            self.write(path, path)
        self.write("backend/cloud-go/go.mod", "module github.com/xuanyu/cloud-go\n")
        self.write("backend/cloud-go/dist/xuanyu-cloud", "binary startup")
        self.write("backend/cloud-go/.env", "must not be archived")
        self.write("deploy/cloud-account/secrets/cloudflare-email-token", "must not be archived")
        self.write("deploy/cloud-account/secrets/email-resend-token", "must not be archived")
        self.write("deploy/cloud-account/secrets/email-otp-hmac", "must not be archived")
        self.write("deploy/cloud-account/secrets/google-client-secret", "must not be archived")
        self.write("deploy/cloud-account/secrets/discord-client-secret", "must not be archived")
        self.write("deploy/cloud-account/secrets/qq-client-secret", "must not be archived")
        self.write("deploy/cloud-account/secrets/linuxdo-client-secret", "must not be archived")
        self.write("deploy/cloud-account/secrets/turnstile", "must not be archived")
        self.write("deploy/cloud-account/secrets/trial-hmac", "must not be archived")
        self.write("deploy/cloud-account/backup-encrypted.env", "must not be archived")
        for path in MIGRATIONS:
            self.write(f"backend/cloud-go/migrations/{path}", path)

    def tearDown(self):
        release.ROOT, release.OUTPUT = self.original
        self.tmp.cleanup()

    def write(self, path, contents):
        target = self.root / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(contents, encoding="utf-8")

    def test_release_contains_all_migration_sources_and_no_environment_file(self):
        with contextlib.redirect_stdout(io.StringIO()):
            release.main()
        with tarfile.open(release.OUTPUT) as archive:
            names = set(archive.getnames())
            for migration in MIGRATIONS:
                path = f"repo/backend/cloud-go/migrations/{migration}"
                self.assertIn(path, names)
                self.assertEqual(archive.extractfile(path).read().decode(), migration)
            self.assertIn("repo/backend/cloud-go/dist/xuanyu-cloud", names)
            self.assertIn("repo/backend/cloud-go/console-entry.mjs", names)
            self.assertIn("repo/backend/cloud-go/secret-files.mjs", names)
            self.assertIn("repo/shared/ai/subscription-presets.mjs", names)
            self.assertIn("repo/shared/api/cloud-archive.mjs", names)
            self.assertIn("repo/shared/api/public-cloud-v2.mjs", names)
            for path in ("compose.oauth.yaml", "compose.oauth-google.yaml", "compose.oauth-discord.yaml", "compose.oauth-qq.yaml",
                         "compose.oauth-linuxdo.yaml", "enter-github-oauth.py", "compose.email.yaml",
                         "compose.email-resend.yaml", "compose.email-brevo-fallback.yaml", "compose.admin-email-resend.yaml",
                         "compose.admin-email-brevo-fallback.yaml", "enter-email-sending.py", "public-gateway.conf", "gateway-health.py",
                         "compose.yaml", "initialize-auth-security.sh", "compose.admin.yaml", "internal-nginx.conf",
                         "compose.trial.yaml", "enter-trial-secret.py", "check-trial-secret.mjs", "TRIAL-OPERATIONS.md",
                         "enter-axonhub-key.py", "enter-cloudflare-token.py",
                         "backup.py", "BACKUP.md", "xuanyu-cloud-backup.service", "xuanyu-cloud-backup.timer"):
                self.assertIn(f"repo/deploy/cloud-account/{path}", names)
            self.assertFalse(any(name.endswith("/.env") for name in names))
            self.assertFalse(any(name.endswith("/backup-encrypted.env") for name in names))
            self.assertFalse(any("/secrets/" in name for name in names))

    def test_deployable_migrations_are_all_listed_and_present_once(self):
        migration_root = REPOSITORY / "backend/cloud-go/migrations"
        checked_in = {path.relative_to(migration_root).as_posix() for path in migration_root.rglob("*.sql")}
        self.assertCountEqual(release.MIGRATION_FILES, list(checked_in))

    def test_fresh_database_initializes_account_security_and_usernames(self):
        deployment = REPOSITORY / "deploy/cloud-account"
        compose = (deployment / "compose.yaml").read_text(encoding="utf-8")
        self.assertIn(
            "./release/repo/deploy/cloud-account/initialize-auth-security.sh:"
            "/docker-entrypoint-initdb.d/12-xuanyu-auth-security.sh:ro",
            compose,
        )
        self.assertIn("./release/repo/backend/cloud-go/migrations/auth:/xuanyu-auth-migrations:ro", compose)
        for migration in ("auth/009_email_account_security.sql", "auth/010_usernames.sql"):
            self.assertNotIn(f"{migration}:/docker-entrypoint-initdb.d/", compose)
        initializer = (deployment / "initialize-auth-security.sh").read_text(encoding="utf-8")
        self.assertLess(initializer.index("009_email_account_security.sql"), initializer.index("010_usernames.sql"))
        self.assertIn("-- Down Migration", initializer)
        self.assertIn("--single-transaction", initializer)

    def test_package_creation_rejects_uncovered_migrations_and_missing_go_manifest(self):
        migration = "backend/cloud-go/migrations/auth/unreviewed.sql"
        self.write(migration, "synthetic migration")
        with self.assertRaisesRegex(RuntimeError, "unreviewed\\.sql"):
            release.release_entries(None)
        (self.root / migration).unlink()
        (self.root / "backend/cloud-go/go.mod").unlink()
        with self.assertRaisesRegex(RuntimeError, "go\\.mod"):
            release.release_entries(None)

    def test_gateway_failure_logging_never_uses_raw_request_data(self):
        gateway = (REPOSITORY / "deploy/cloud-account/public-gateway.conf").read_text(encoding="utf-8")
        self.assertRegex(gateway, r"server \{\s*listen 127\.0\.0\.1:18094;\s*error_log /dev/null crit;")
        self.assertIn("access_log /dev/stdout public_api_failure if=$log_public_api_failure;", gateway)
        record = gateway.split("log_format public_api_failure escape=json")[1].split(";", 1)[0]
        self.assertRegex(record, r'"\w+":\$status')
        self.assertIn('"route":"$public_api_group"', record)
        for variable in ("$request\"", "$request_uri", "$args", "$http_", "$remote_addr", "$visitor_ip", "$uri"):
            self.assertNotIn(variable, record)

    def test_release_declares_runtime_directory_permissions_for_restrictive_umask(self):
        with contextlib.redirect_stdout(io.StringIO()):
            release.main()
        with tarfile.open(release.OUTPUT) as archive:
            for path in ("repo", "repo/backend", "repo/backend/cloud-go", "repo/backend/cloud-go/migrations/auth", "repo/docs/contract"):
                entry = archive.getmember(path)
                self.assertTrue(entry.isdir())
                self.assertEqual(entry.mode, 0o755)

    def test_missing_migration_does_not_leave_a_release_or_partial_archive(self):
        (self.root / "backend/cloud-go/migrations/console/003_model_policy.sql").unlink()
        with self.assertRaises(RuntimeError):
            release.main()
        self.assertFalse(release.OUTPUT.exists())
        self.assertFalse(release.OUTPUT.with_suffix(".tar.partial").exists())

    def test_missing_recent_migration_does_not_leave_a_release_or_partial_archive(self):
        for migration in MIGRATIONS[-6:]:
            with self.subTest(migration=migration):
                source = self.root / "backend/cloud-go/migrations" / migration
                release.OUTPUT = self.root / "output" / f"{source.stem}.tar"
                source.unlink()
                try:
                    with self.assertRaises(RuntimeError):
                        release.main()
                    self.assertFalse(release.OUTPUT.exists())
                    self.assertFalse(release.OUTPUT.with_suffix(".tar.partial").exists())
                finally:
                    self.write(f"backend/cloud-go/migrations/{migration}", migration)

    def test_existing_release_is_never_overwritten(self):
        release.OUTPUT.write_bytes(b"existing release")
        with self.assertRaises(RuntimeError):
            release.main()
        self.assertEqual(release.OUTPUT.read_bytes(), b"existing release")

    def test_verifier_rejects_old_contract_and_compiled_output(self):
        with contextlib.redirect_stdout(io.StringIO()):
            release.main()
        count, digest = release.verify_release(release.OUTPUT)
        self.assertGreater(count, len(REQUIRED))
        self.assertRegex(digest, "^[a-f0-9]{64}$")
        for path in ("docs/contract/openapi.v1.json", "backend/cloud-go/dist/xuanyu-cloud"):
            with self.subTest(path=path):
                target = self.root / path
                original = target.read_bytes()
                try:
                    target.write_bytes(b"new build source")
                    with self.assertRaisesRegex(RuntimeError, "does not match.*" + target.name):
                        release.verify_release(release.OUTPUT)
                finally:
                    target.write_bytes(original)

    def test_verifier_rejects_unexpected_and_duplicate_archive_members(self):
        for member in ("repo/backend/cloud-go/dist/xuanyu-cloud", "repo/config/.env"):
            with self.subTest(member=member), contextlib.redirect_stdout(io.StringIO()):
                release.OUTPUT = self.root / "output" / (Path(member).name + ".tar")
                release.main()
                with tarfile.open(release.OUTPUT, "a") as archive:
                    content = b"duplicate or unexpected entry"
                    entry = tarfile.TarInfo(member)
                    entry.size = len(content)
                    archive.addfile(entry, io.BytesIO(content))
                with self.assertRaisesRegex(RuntimeError, "Unexpected or duplicate"):
                    release.verify_release(release.OUTPUT)

    def test_missing_compiled_entry_rejects_packaging(self):
        (self.root / "backend/cloud-go/dist/xuanyu-cloud").unlink()
        with self.assertRaisesRegex(RuntimeError, "Missing cloud runtime binary"):
            release.main()
        self.assertFalse(release.OUTPUT.exists())
        self.assertFalse(release.OUTPUT.with_suffix(".tar.partial").exists())

    def test_preserves_another_writer_partial_package(self):
        partial = release.OUTPUT.with_suffix(".tar.partial")
        partial.write_bytes(b"another writer")
        with self.assertRaises(RuntimeError):
            release.main()
        self.assertEqual(partial.read_bytes(), b"another writer")

    def test_unchanged_contents_build_the_same_package_after_a_timestamp_change(self):
        with contextlib.redirect_stdout(io.StringIO()):
            release.main()
            first = release.verify_release(release.OUTPUT)
            os.utime(self.root / "backend/cloud-go/dist/xuanyu-cloud", (1_600_000_000, 1_600_000_000))
            release.OUTPUT = self.root / "output" / "second.tar"
            release.main()
            second = release.verify_release(release.OUTPUT)
        self.assertEqual(first, second)


if __name__ == "__main__":
    unittest.main()
