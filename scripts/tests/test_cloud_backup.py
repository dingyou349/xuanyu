"""Regression checks for the cloud account backup copy."""

import importlib.util
import io
import json
import os
import re
import stat
import subprocess
import sys
import tempfile
import time
import unittest
from contextlib import contextmanager
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4


REPOSITORY = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location(
    "cloud_backup", REPOSITORY / "deploy/cloud-account/backup.py"
)
backup = importlib.util.module_from_spec(SPEC)
if os.name == "posix":
    SPEC.loader.exec_module(backup)
else:
    with patch.dict(sys.modules, {"fcntl": SimpleNamespace()}):
        SPEC.loader.exec_module(backup)

RECIPIENT = "age1" + "q" * 58
CIPHERTEXT = b"age-encryption.org/v1\n" + b"encrypted test payload" * 10
FIXTURE_DATA = b"""
    INSERT INTO accounts(id, email, password_hash) VALUES
      ('backup-fixture', 'backup@example.invalid', 'fixture-password-hash');
    INSERT INTO auth_oauth_identities(provider, provider_subject, account_id) VALUES
      ('github', '1234', 'backup-fixture');
    INSERT INTO saved_charts(id, user_id, revision, result_json) VALUES
      ('chart-fixture', 'backup-fixture', 4, '{"label":"fixture chart"}');
    INSERT INTO ai_chat_conversations(owner_id, conversation_id, revision, payload) VALUES
      ('backup-fixture', 'chat-fixture', 2, '{"text":"fixture conversation"}');
    INSERT INTO ai_trial_usage(scope, subject, request_count) VALUES ('global', 'fixture-trial', 3);
    INSERT INTO ai_chat_daily_usage(quota_day, owner_id, request_count) VALUES ('2026-11-25', 'backup-fixture', 2);
    INSERT INTO auth_rate_usage(scope, bucket, subject, attempts) VALUES ('login', 90, 'fixture-throttle', 4);
"""
READ_FIXTURE = """
    SELECT a.email, o.provider_subject, c.revision, c.result_json->>'label', v.payload->>'text',
        (SELECT request_count FROM ai_trial_usage WHERE scope = 'global' AND subject = 'fixture-trial'),
        (SELECT request_count FROM ai_chat_daily_usage WHERE quota_day = '2026-11-25' AND owner_id = a.id),
        (SELECT attempts FROM auth_rate_usage WHERE scope = 'login' AND bucket = 90 AND subject = 'fixture-throttle')
    FROM accounts a
    JOIN auth_oauth_identities o ON o.account_id = a.id
    JOIN saved_charts c ON c.user_id = a.id
    JOIN ai_chat_conversations v ON v.owner_id = a.id
    WHERE a.id = 'backup-fixture';
"""
EXPECTED_FIXTURE = "backup@example.invalid|1234|4|fixture chart|fixture conversation|3|2|4"
POSTGRES_LOCALE = ["UTF8", "c", "en_US.utf8", "en_US.utf8", None, None]


def fixture_schema_files():
    migrations = REPOSITORY / "backend/cloud-node/migrations"
    return [REPOSITORY / "scripts/initialize-ai-postgres.sql",
            migrations / "archives/001_cloud_archives.sql", *sorted((migrations / "auth").glob("*.sql"))]


class CloudBackupTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name).resolve()
        self.copy_dir = self.root / "offsite"
        self.copy_dir.mkdir()
        self.key = self.root / "recipients.txt"
        self.key.write_text("# backup public key\n" + RECIPIENT + "\n", encoding="utf-8")
        self.source = self.root / "horosa-20261125T000000Z-454702a4.dump"
        self.source.write_bytes(b"PGDMP synthetic archive")
        self.environment = {
            "HOROSA_BACKUP_ENCRYPTED_DIR": str(self.copy_dir),
            "HOROSA_BACKUP_AGE_RECIPIENTS": str(self.key),
        }

    def test_copy_settings_are_optional_and_require_both_paths(self):
        with patch.dict(os.environ, clear=True):
            self.assertIsNone(backup.encrypted_backup_settings())
            os.environ["HOROSA_BACKUP_ENCRYPTED_DIR"] = str(self.copy_dir)
            with self.assertRaisesRegex(RuntimeError, "both"):
                backup.encrypted_backup_settings()

    def test_copy_must_target_a_private_mounted_filesystem(self):
        with patch.dict(os.environ, self.environment, clear=True), patch.object(backup, "BACKUP_DIR", self.root), \
             patch.object(Path, "lstat", return_value=SimpleNamespace(st_uid=0, st_mode=stat.S_IFDIR | 0o700, st_dev=7)), \
             patch.object(Path, "resolve", return_value=self.copy_dir), \
             patch.object(Path, "stat", return_value=SimpleNamespace(st_dev=7)):
            with self.assertRaisesRegex(RuntimeError, "separate filesystem"):
                backup.encrypted_backup_settings()

    def test_recipients_cannot_be_writable_by_other_users_or_contain_an_identity(self):
        def file_info(path):
            if path == self.copy_dir:
                return SimpleNamespace(st_uid=0, st_mode=stat.S_IFDIR | 0o700, st_dev=7)
            return SimpleNamespace(st_uid=0, st_mode=recipient_mode)

        recipient_mode = stat.S_IFREG | 0o664
        with patch.dict(os.environ, self.environment, clear=True), patch.object(backup, "BACKUP_DIR", self.root), \
             patch.object(Path, "lstat", autospec=True, side_effect=file_info), \
             patch.object(Path, "resolve", return_value=self.copy_dir), \
             patch.object(Path, "stat", return_value=SimpleNamespace(st_dev=1)):
            with self.assertRaisesRegex(RuntimeError, "protected from other writers"):
                backup.encrypted_backup_settings()
            recipient_mode = stat.S_IFREG | 0o644
            self.assertEqual(backup.encrypted_backup_settings(), (self.copy_dir, [RECIPIENT]))
            self.key.write_text("AGE-SECRET-KEY-fixture", encoding="utf-8")
            with self.assertRaisesRegex(RuntimeError, "public recipients"):
                backup.encrypted_backup_settings()

    def test_ciphertext_is_published_without_overwriting_a_copy(self):
        dest = self.copy_dir / (self.source.name + ".age")

        def age_encrypt(command, **options):
            self.assertEqual(command, ["age", "--encrypt", "-r", RECIPIENT])
            self.assertEqual(options["stdin"].read(), self.source.read_bytes())
            self.assertFalse(dest.exists())
            self.assertIs(options["stderr"], subprocess.DEVNULL)
            options["stdout"].write(CIPHERTEXT)

        with patch.object(backup.subprocess, "run", side_effect=age_encrypt), \
             patch.object(backup, "sync_directory"):
            self.assertEqual(backup.encrypt_archive(self.source, self.copy_dir, [RECIPIENT]), dest)
        self.assertEqual(dest.read_bytes(), CIPHERTEXT)
        self.assertEqual(list(self.copy_dir.iterdir()), [dest])
        with patch.object(backup, "sync_directory"), \
             patch.object(backup.subprocess, "run", side_effect=lambda *args, **kw: kw["stdout"].write(CIPHERTEXT + b"new")):
            with self.assertRaises(FileExistsError):
                backup.encrypt_archive(self.source, self.copy_dir, [RECIPIENT])
        self.assertEqual(dest.read_bytes(), CIPHERTEXT)
        self.assertEqual(list(self.copy_dir.iterdir()), [dest])

    def test_failed_encryption_never_publishes_plaintext_or_a_partial_copy(self):
        original = self.source.read_bytes()

        def fail_after_partial_write(*args, **options):
            options["stdout"].write(CIPHERTEXT)
            raise subprocess.CalledProcessError(1, ["age"])

        for outcome in (fail_after_partial_write, lambda *args, **kw: kw["stdout"].write(original)):
            with patch.object(backup.subprocess, "run", side_effect=outcome):
                with self.assertRaisesRegex(RuntimeError, "Encrypted backup|ciphertext"):
                    backup.encrypt_archive(self.source, self.copy_dir, [RECIPIENT])
            self.assertEqual(list(self.copy_dir.iterdir()), [])
            self.assertEqual(self.source.read_bytes(), original)

    def test_restore_checks_daily_trial_and_auth_quota_columns(self):
        intact = {
            table + "|" + column for table, cols in backup.RESTORE_COLUMNS.items() for column in cols
        }
        for missing in ("ai_chat_daily_usage|quota_day", "ai_trial_usage|request_count", "auth_rate_usage|bucket"):
            with self.subTest(missing=missing):
                columns = "\n".join(sorted(intact - {missing}))
                with patch.object(backup.subprocess, "run", return_value=SimpleNamespace(stdout=columns)):
                    with self.assertRaisesRegex(RuntimeError, missing.replace("|", r"\.")):
                        backup.verify_restored_schema("horosa_recovery_fixture")
        without_trial = "\n".join(sorted(line for line in intact if not line.startswith("ai_trial_usage|")))
        with patch.object(backup.subprocess, "run", return_value=SimpleNamespace(stdout=without_trial)):
            backup.verify_restored_schema("horosa_older_fixture", include_trial=False)

    def test_preflight_dump_preserves_scheduled_backups(self):
        dump = SimpleNamespace(stdout=io.BytesIO(b"PGDMP synthetic current archive"), wait=lambda: 0, poll=lambda: 0)
        with patch.object(backup, "BACKUP_DIR", self.root), patch.object(backup, "KEEP", 1), \
             patch.object(backup, "FREE_RESERVE", 0), patch.object(backup, "check_archive"), \
             patch.object(backup, "encrypted_backup_settings", return_value=None), patch.object(backup, "sync_directory"), \
             patch.object(backup.subprocess, "Popen", return_value=dump) as start_dump:
            backup.create(keep_existing=True)
            self.assertIn(self.source, backup.existing_backups())
            self.assertEqual(len(backup.existing_backups()), 2)
            with self.assertRaisesRegex(RuntimeError, "preflight backup already exists"):
                backup.create(keep_existing=True)
            start_dump.assert_called_once()

    def test_candidate_requires_both_enabled_merge_guards(self):
        with patch.object(backup.subprocess, "run", return_value=SimpleNamespace(stdout="lock_cloud_archive_owner\n")):
            with self.assertRaisesRegex(RuntimeError, "keep_merged_accounts_closed"):
                backup.verify_merge_guards(backup.DATABASE, backup.docker)

    def test_candidate_rejects_unpinned_image_before_contacting_docker(self):
        with patch.object(backup.subprocess, "run") as run:
            for image in ("postgres:16-alpine", "example.invalid/postgres@sha256:" + "a" * 64,
                          "postgres@sha256:broken", "../postgres@sha256:" + "a" * 64):
                with self.subTest(image=image), self.assertRaisesRegex(RuntimeError, "digest"):
                    backup.verify_image(image)
            run.assert_not_called()

    def test_real_backups_require_a_local_docker_socket(self):
        with patch.dict(os.environ, {"DOCKER_HOST": "ssh://test.invalid"}, clear=True), \
             patch.object(backup.subprocess, "run") as run:
            with self.assertRaisesRegex(RuntimeError, "local Docker context"):
                backup.local_docker_endpoint()
            run.assert_not_called()
        with patch.dict(os.environ, clear=True), patch.object(backup.subprocess, "run") as run:
            run.return_value.stdout = "tcp://test.invalid:2376\n"
            with self.assertRaisesRegex(RuntimeError, "local Docker socket"):
                backup.local_docker_endpoint()
            run.return_value.stdout = "unix:///var/run/docker.sock\n"
            self.assertEqual(backup.local_docker_endpoint(), ("docker", "--host", "unix:///var/run/docker.sock"))

    def test_candidate_checks_capacity_before_using_the_restore_container(self):
        with self.assertRaisesRegex(RuntimeError, "available memory"):
            backup.candidate_capacity(30 * 1024 ** 2, 128 * 1024 ** 2)
        self.assertEqual(backup.candidate_capacity(12 * 1024 ** 2, 512 * 1024 ** 2), (128, 320))

    def test_candidate_rejects_older_and_other_major_versions_before_restoring(self):
        image = "postgres@sha256:" + "a" * 64
        source = {"version": 160015, "size": 12 * 1024 ** 2, "trial": True, "locale": POSTGRES_LOCALE}
        for version in (150020, 160014, 170012):
            with self.subTest(version=version), patch.object(backup, "candidate_restore_container"), \
                 patch.object(backup.subprocess, "run", return_value=SimpleNamespace(returncode=0, stdout=f"{version}|\n")), \
                 patch.object(backup, "restore_archive") as restore:
                with self.assertRaisesRegex(RuntimeError, "same major"):
                    backup.verify_candidate_restore(image, None, source, available_bytes=512 * 1024 ** 2)
                restore.assert_not_called()

    def test_candidate_rejects_host_swap_before_restoring_a_real_backup(self):
        image = "postgres@sha256:" + "a" * 64
        source = {"version": 160015, "size": 12 * 1024 ** 2, "trial": True, "locale": POSTGRES_LOCALE}
        with patch.object(Path, "read_text", return_value="MemAvailable: 524288 kB\nSwapTotal: 1048576 kB\n"), \
             patch.object(backup, "candidate_restore_container") as restore:
            with self.assertRaisesRegex(RuntimeError, "swap"):
                backup.verify_candidate_restore(image, None, source)
            restore.assert_not_called()


@unittest.skipUnless(os.environ.get("HOROSA_TEST_BACKUP_RESTORE") == "1",
                     "optional encrypted PostgreSQL restore in an isolated container")
class EncryptedRestoreTest(unittest.TestCase):
    def test_encrypted_copy_restores_account_identity_archive_and_conversation(self):
        mount = Path("/run/horosa-backup-copy")
        if os.name != "posix" or not Path("/.dockerenv").is_file() or os.geteuid() != 0 or not mount.is_mount():
            self.fail("Use the isolated PostgreSQL restore container and its temporary copy filesystem")

        with tempfile.TemporaryDirectory(prefix="horosa-backup-fixture-") as directory, \
             tempfile.TemporaryDirectory(dir=mount) as copy:
            root, copy_dir = Path(directory), Path(copy)
            root.chmod(0o711)
            data = root / "database"
            data.mkdir(mode=0o700)
            subprocess.run(["chown", "postgres", str(data)], check=True)
            socket = root / "socket"
            socket.mkdir(mode=0o700)
            subprocess.run(["chown", "postgres", str(socket)], check=True)

            def pg(*args, interactive=False):
                return ["gosu", "postgres", "env", "PGHOST=" + str(socket), *args]

            def psql(database, *args, **kwargs):
                return subprocess.run(pg("psql", "-X", "-A", "-t", "-v", "ON_ERROR_STOP=1",
                                         "-U", backup.DB_USER, "-p", backup.PORT, "-d", database, *args),
                                      check=True, **kwargs)

            subprocess.run(pg("initdb", "-D", str(data), "-U", backup.DB_USER, "--no-locale",
                              "--encoding=UTF8", "--auth-local=trust", "--auth-host=reject"),
                           check=True, stdout=subprocess.DEVNULL)
            subprocess.run(pg("pg_ctl", "-D", str(data), "-o",
                              f"-k {socket} -p {backup.PORT} -h ''", "-l", str(data / "postgres.log"), "-w", "start"),
                           check=True, stdout=subprocess.DEVNULL)
            try:
                subprocess.run(pg("createdb", "-U", backup.DB_USER, "-p", backup.PORT, backup.DATABASE), check=True)
                for source in fixture_schema_files():
                    psql(backup.DATABASE, "-f", str(source), capture_output=True)
                psql(backup.DATABASE, input=FIXTURE_DATA, capture_output=True)

                key = root / "recovery-identity"
                subprocess.run(["age-keygen", "-o", str(key)], check=True, stderr=subprocess.DEVNULL)
                recipients = root / "public-recipients"
                recipients.write_bytes(subprocess.check_output(["age-keygen", "-y", str(key)]))
                settings = {
                    "HOROSA_BACKUP_ENCRYPTED_DIR": str(copy_dir),
                    "HOROSA_BACKUP_AGE_RECIPIENTS": str(recipients),
                }
                primary = root / "backups"
                with patch.dict(os.environ, settings), patch.object(backup, "BACKUP_DIR", primary), \
                     patch.object(backup, "docker", pg), patch.object(backup, "FREE_RESERVE", 0):
                    backup.private_directory()
                    fd = backup.lock()
                    try:
                        backup.create()
                        plain = backup.latest_backup()
                        backup.verify()
                    finally:
                        os.close(fd)

                encrypted = copy_dir / (plain.name + ".age")
                self.assertEqual(list(copy_dir.iterdir()), [encrypted])
                self.assertEqual(stat.S_IMODE(encrypted.stat().st_mode), 0o600)
                with encrypted.open("rb") as source:
                    self.assertEqual(source.read(len(backup.AGE_HEADER)), backup.AGE_HEADER)
                decrypt = ["age", "--decrypt", "-i", str(key)]
                decrypted = subprocess.check_output([*decrypt, str(encrypted)])
                self.assertEqual(decrypted, plain.read_bytes())
                corrupted = bytearray(encrypted.read_bytes())
                corrupted[-1] ^= 1
                rejected = subprocess.run(decrypt, input=corrupted, capture_output=True)
                self.assertNotEqual(rejected.returncode, 0)

                recovery = "horosa_recovery_fixture"
                subprocess.run(pg("createdb", "-U", backup.DB_USER, "-p", backup.PORT, recovery), check=True)
                subprocess.run(pg("pg_restore", "-U", backup.DB_USER, "-p", backup.PORT, "-d", recovery,
                                  "--single-transaction", "--no-owner", "--no-privileges"),
                               input=decrypted, check=True)
                actual = psql(recovery, "-c", READ_FIXTURE, capture_output=True, text=True).stdout.strip()
                self.assertEqual(actual, EXPECTED_FIXTURE)
                temp_count = psql("postgres", "-c",
                                  "SELECT count(*) FROM pg_database WHERE datname LIKE 'horosa_restore_check_%'",
                                  capture_output=True, text=True).stdout.strip()
                self.assertEqual(temp_count, "0")

                unmounted = root / "missing-mount"
                unmounted.mkdir(mode=0o700)
                with patch.dict(os.environ, {**settings, "HOROSA_BACKUP_ENCRYPTED_DIR": str(unmounted)}), \
                     patch.object(backup, "BACKUP_DIR", primary), patch.object(backup, "docker", pg), \
                     patch.object(backup, "FREE_RESERVE", 0):
                    with self.assertRaisesRegex(RuntimeError, "separate filesystem"):
                        backup.create()
                    self.assertEqual(len(backup.existing_backups()), 2)
                    backup.check_archive(backup.latest_backup())
                self.assertEqual(list(unmounted.iterdir()), [])
                self.assertEqual(list(copy_dir.iterdir()), [encrypted])
            finally:
                subprocess.run(pg("pg_ctl", "-D", str(data), "-m", "fast", "-w", "stop"),
                               check=True, stdout=subprocess.DEVNULL)


@unittest.skipUnless(os.environ.get("HOROSA_TEST_POSTGRES_UPGRADE_FROM"), "optional PostgreSQL minor update rehearsal")
class PostgresUpgradeTest(unittest.TestCase):
    def docker(self, *args, check=True, input=None, timeout=90):
        return subprocess.run(["docker", *args], check=check, input=input, capture_output=True, timeout=timeout)

    @contextmanager
    def start_postgres(self, image, volume, phase, nonce):
        container = f"{volume}-{phase}"
        try:
            self.docker("run", "--rm", "--detach", "--name", container, "--label", "horosa.test=" + nonce,
                        "--pull", "never", "--network", "none", "--security-opt", "no-new-privileges",
                        "--memory", "400m", "--pids-limit", "100", "--env", "POSTGRES_USER=" + backup.DB_USER,
                        "--env", "POSTGRES_DB=" + backup.DATABASE, "--env", "POSTGRES_HOST_AUTH_METHOD=trust",
                        "--env", "POSTGRES_INITDB_ARGS=--locale=en_US.utf8 --encoding=UTF8",
                        "--mount", f"type=volume,source={volume},target=/var/lib/postgresql/data",
                        image, "postgres", "-c", "listen_addresses=", "-p", backup.PORT)

            def execute(*args, input=None, check=True, timeout=90):
                return self.docker("exec", "-i", "-u", "postgres", container, *args, input=input, check=check, timeout=timeout)

            deadline = time.monotonic() + 45
            while time.monotonic() < deadline:
                pid1 = execute("cat", "/proc/1/comm", check=False, timeout=5)
                if pid1.stdout.strip() == b"postgres" and execute("pg_isready", "-p", backup.PORT, "-U", backup.DB_USER,
                                                                  "-d", backup.DATABASE, check=False, timeout=5).returncode == 0:
                    break
                time.sleep(0.3)
            else:
                self.fail("Isolated PostgreSQL container did not finish starting")
            yield execute
        finally:
            identity = self.docker("container", "inspect", "--format", '{{.Id}}|{{index .Config.Labels "horosa.test"}}',
                                   container, check=False)
            if identity.returncode == 0:
                container_id, label = identity.stdout.decode().strip().split("|")
                self.assertEqual(label, nonce)
                self.docker("stop", "--time", "10", container_id, check=False)
                if self.docker("container", "inspect", container_id, check=False).returncode == 0:
                    self.docker("container", "rm", "--force", container_id)
                self.assertNotEqual(self.docker("container", "inspect", container_id, check=False).returncode, 0,
                                    "Test container still exists")

    def test_same_major_update_preserves_data_and_loads_the_old_dump(self):
        image_pattern = r"postgres(?::[0-9a-z.-]+)?@sha256:[a-f0-9]{64}"
        previous = os.environ["HOROSA_TEST_POSTGRES_UPGRADE_FROM"]
        self.assertRegex(previous, r"^" + image_pattern + r"$")
        compose = (REPOSITORY / "deploy/cloud-account/compose.yaml").read_text(encoding="utf-8")
        images = re.findall(r"^    image: (" + image_pattern + r")$", compose, re.MULTILINE)
        self.assertEqual(len(images), 1)
        candidate = images[0]
        self.assertNotEqual(previous.split('@')[-1], candidate.split('@')[-1])
        nonce = uuid4().hex
        volume = "horosa-pg-upgrade-" + nonce
        try:
            self.docker("volume", "create", "--label", "horosa.test=" + nonce, volume)
            base = ("-U", backup.DB_USER, "-p", backup.PORT)
            query = ("psql", *base, "-XAt", "-v", "ON_ERROR_STOP=1", "-d")
            with self.start_postgres(previous, volume, "previous", nonce) as pg:
                old_version = int(pg(*query, backup.DATABASE, "-c", "SHOW server_version_num").stdout)
                for source in fixture_schema_files():
                    pg(*query, backup.DATABASE, input=source.read_bytes())
                pg(*query, backup.DATABASE, input=FIXTURE_DATA)
                dump = pg("pg_dump", *base, "-Fc", backup.DATABASE).stdout
                source_metadata = pg(*query, backup.DATABASE, "-c", backup.RESTORE_METADATA).stdout

            with tempfile.TemporaryFile() as stream:
                stream.write(dump)
                stream.seek(0)
                isolated = backup.verify_candidate_restore(candidate, stream, json.loads(source_metadata),
                                                           available_bytes=512 * 1024 ** 2)
                self.assertEqual(isolated["source_version"], old_version)
                self.assertEqual(isolated["locale"], POSTGRES_LOCALE)
                self.assertEqual(isolated["verified_columns"], sum(map(len, backup.RESTORE_COLUMNS.values())))
                self.assertEqual(isolated["verified_merge_guards"], 2)

            with patch.object(backup, "CANDIDATE_LIFETIME", "2s"):
                with backup.candidate_restore_container(candidate, 128, 320, ("docker",)) as command:
                    container = command("pg_isready")[-2]
                    deadline = time.monotonic() + 9
                    while self.docker("container", "inspect", "--format", "{{.Id}}", container, check=False).returncode == 0:
                        if time.monotonic() >= deadline:
                            self.fail("Candidate did not expire before the verifier released it")
                        time.sleep(0.25)

            with self.start_postgres(candidate, volume, "candidate", nonce) as pg:
                new_version = int(pg(*query, backup.DATABASE, "-c", "SHOW server_version_num").stdout)
                self.assertEqual(old_version // 10000, new_version // 10000)
                self.assertGreater(new_version, old_version)
                self.assertEqual(new_version, isolated["candidate_version"])
                self.assertEqual(pg(*query, backup.DATABASE, "-c", READ_FIXTURE).stdout.decode().strip(), EXPECTED_FIXTURE)
                recovery = "horosa_upgrade_restore_fixture"
                pg("createdb", *base, "--template=template0", recovery)
                pg("pg_restore", *base, "-d", recovery, "--single-transaction", "--no-owner", "--no-privileges", input=dump)
                self.assertEqual(pg(*query, recovery, "-c", READ_FIXTURE).stdout.decode().strip(), EXPECTED_FIXTURE)
                print(f"Storage and dump restore verified for PostgreSQL {old_version} to {new_version}")

            with self.start_postgres(previous, volume, "rollback", nonce) as pg:
                self.assertEqual(int(pg(*query, backup.DATABASE, "-c", "SHOW server_version_num").stdout), old_version)
                self.assertEqual(pg(*query, backup.DATABASE, "-c", READ_FIXTURE).stdout.decode().strip(), EXPECTED_FIXTURE)
                print(f"The same volume reopened on PostgreSQL {old_version} for rollback")
        finally:
            label = self.docker("volume", "inspect", "--format", '{{ index .Labels "horosa.test" }}', volume, check=False)
            if label.returncode == 0:
                self.assertEqual(label.stdout.decode().strip(), nonce)
                self.docker("volume", "rm", volume)


if __name__ == "__main__":
    unittest.main()
