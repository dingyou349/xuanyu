#!/usr/bin/env python3
"""Private PostgreSQL dumps and an isolated restore check for Horosa Cloud."""

import datetime as dt
import fcntl
import hashlib
import json
import os
import re
import secrets
import shutil
import signal
import stat
import subprocess
import sys
import tempfile
import time
from contextlib import contextmanager
from functools import partial
from pathlib import Path


BACKUP_DIR = Path('/opt/horosa/backups')
CONTAINER = 'horosa-cloud-database-1'
PORT = '18093'
DATABASE = 'horosa'
DB_USER = 'horosa'
KEEP = 7
MIB = 1024 ** 2
GIB = 1024 ** 3
FREE_RESERVE = 4 * GIB
MAX_DUMP = 3 * GIB
ENCRYPTION_OVERHEAD = 2 * 1024 ** 2
AGE_HEADER = b'age-encryption.org/v1\n'
AGE_RECIPIENT = re.compile(r'age1[qpzry9x8gf2tvdw0s3jn54khce6mua7l]{58}')
NAME = re.compile(r'^horosa-\d{8}T\d{6}Z-[0-9a-f]{8}\.dump$')
DB_PREFIX = 'horosa_restore_check_'
POSTGRES_IMAGE = re.compile(r'postgres(?::[0-9a-z.-]+)?@sha256:[a-f0-9]{64}')
CANDIDATE_DATA = '/var/lib/postgresql/data'
CANDIDATE_SOCKET = '/var/run/postgresql'
CANDIDATE_LIFETIME = '35m'
RESTORE_METADATA = (
    "SELECT json_build_object('version', current_setting('server_version_num')::integer, "
    "'size', pg_database_size(oid), 'trial', to_regclass('public.ai_trial_usage') IS NOT NULL, "
    "'locale', json_build_array(pg_encoding_to_char(encoding), datlocprovider, datcollate, datctype, "
    "to_jsonb(d)->>'daticulocale', to_jsonb(d)->>'daticurules')) "
    "FROM pg_database AS d WHERE datname = current_database()"
)
RESTORE_COLUMNS = {
    'accounts': ('id', 'email', 'password_hash'),
    'sessions': ('user_id', 'revoked'),
    'saved_charts': ('user_id', 'result_json', 'revision'),
    'auth_oauth_identities': ('account_id', 'provider', 'provider_subject'),
    'auth_account_avatars': ('account_id', 'mode'),
    'auth_account_merges': ('source_account_id', 'primary_account_id'),
    'ai_chat_conversations': ('owner_id', 'conversation_id', 'payload'),
    'ai_chat_daily_usage': ('quota_day', 'owner_id', 'request_count'),
    'ai_trial_usage': ('scope', 'subject', 'request_count'),
    'auth_rate_usage': ('scope', 'bucket', 'subject', 'attempts'),
}


def docker(*args, interactive=False, engine=('docker',)):
    command = [*engine, 'exec']
    if interactive:
        command.append('-i')
    return command + ['-u', 'postgres', CONTAINER, *args]


def private_directory():
    BACKUP_DIR.mkdir(mode=0o700, parents=False, exist_ok=True)
    info = BACKUP_DIR.lstat()
    if not stat.S_ISDIR(info.st_mode) or info.st_uid != 0:
        raise RuntimeError('Backup directory must be a real, root-owned directory')
    os.chmod(BACKUP_DIR, 0o700)


def lock():
    flags = os.O_WRONLY | os.O_CREAT | os.O_NOFOLLOW
    fd = os.open(BACKUP_DIR / '.backup.lock', flags, 0o600)
    info = os.fstat(fd)
    if not stat.S_ISREG(info.st_mode) or info.st_uid != 0:
        os.close(fd)
        raise RuntimeError('Invalid backup lock')
    fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
    return fd


def existing_backups():
    files = []
    for path in BACKUP_DIR.iterdir():
        if NAME.fullmatch(path.name):
            info = path.lstat()
            if stat.S_ISREG(info.st_mode) and info.st_uid == 0:
                files.append((info.st_mtime_ns, path.name, path))
    return [item[2] for item in sorted(files)]


def latest_backup():
    backups = existing_backups()
    if not backups:
        raise RuntimeError('No backup exists to verify or encrypt')
    return backups[-1]


def encrypted_backup_settings():
    copy_path = os.environ.get('HOROSA_BACKUP_ENCRYPTED_DIR')
    recipients_path = os.environ.get('HOROSA_BACKUP_AGE_RECIPIENTS')
    if not copy_path and not recipients_path:
        return None
    if not copy_path or not recipients_path:
        raise RuntimeError('Encrypted backup needs both the destination and the age recipients file')
    directory, recipient_file = Path(copy_path), Path(recipients_path)
    if not directory.is_absolute() or not recipient_file.is_absolute():
        raise RuntimeError('Encrypted backup requires absolute paths')
    try:
        info = directory.lstat()
        if (not stat.S_ISDIR(info.st_mode) or info.st_uid != 0 or info.st_mode & 0o077
                or directory.resolve() != directory):
            raise RuntimeError('Encrypted backup destination must be a private root-owned directory')
        if info.st_dev == BACKUP_DIR.stat().st_dev:
            raise RuntimeError('Encrypted backup destination must be on a separate filesystem')
        info = recipient_file.lstat()
        if not stat.S_ISREG(info.st_mode) or info.st_uid != 0 or info.st_mode & 0o022:
            raise RuntimeError('Encrypted backup recipients must be in a root-owned file protected from other writers')
        with recipient_file.open(encoding='ascii') as config:
            contents = config.read(4097)
    except (OSError, UnicodeError) as error:
        raise RuntimeError('Encrypted backup destination or public recipients could not be read') from error
    recipients = [line.strip() for line in contents.splitlines()
                  if line.strip() and not line.lstrip().startswith('#')]
    if len(contents) > 4096 or not recipients or not all(AGE_RECIPIENT.fullmatch(line) for line in recipients):
        raise RuntimeError('Encrypted backup requires a short list of native age public recipients')
    return directory, recipients


def sync_directory(directory):
    fd = os.open(directory, os.O_RDONLY | os.O_DIRECTORY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def encrypt_archive(source, directory, recipients):
    source_size = source.stat().st_size
    if not 0 < source_size <= MAX_DUMP:
        raise RuntimeError('Encrypted backup source is empty or exceeds the dump size limit')
    max_size = source_size + ENCRYPTION_OVERHEAD
    if shutil.disk_usage(directory).free < max_size:
        raise RuntimeError('Encrypted backup destination has insufficient free space')
    destination = directory / (source.name + '.age')
    command = ['age', '--encrypt']
    for recipient in recipients:
        command.extend(['-r', recipient])
    fd, name = tempfile.mkstemp(prefix='.incomplete-', dir=directory)
    temporary = Path(name)
    try:
        with os.fdopen(fd, 'w+b') as output, source.open('rb') as dump:
            try:
                subprocess.run(command, stdin=dump, stdout=output, stderr=subprocess.DEVNULL,
                               check=True, timeout=1800)
            except (OSError, subprocess.SubprocessError) as error:
                raise RuntimeError('Encrypted backup failed before publishing a copy') from error
            size = output.seek(0, os.SEEK_END)
            output.seek(0)
            if not source_size < size <= max_size or output.read(len(AGE_HEADER)) != AGE_HEADER:
                raise RuntimeError('Encrypted backup output is not valid age ciphertext')
            os.fsync(output.fileno())
        os.link(temporary, destination, follow_symlinks=False)
        sync_directory(directory)
        return destination
    finally:
        temporary.unlink(missing_ok=True)


def save_encrypted_copy(source, settings):
    destination = encrypt_archive(source, *settings)
    print('Encrypted backup copied:', destination.name)


def check_archive(path, command=None):
    command = command or docker
    with path.open('rb') as source:
        subprocess.run(command('pg_restore', '--list', interactive=True), stdin=source,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)


def verify_restored_schema(database, *, include_trial=True, command=None):
    command = command or docker
    expected = [(table, column) for table, columns in RESTORE_COLUMNS.items()
                if include_trial or table != 'ai_trial_usage' for column in columns]
    sql = ("SELECT table_name, column_name FROM information_schema.columns "
           "WHERE table_schema = 'public' AND (table_name, column_name) IN ("
           + ",".join(f"('{table}','{column}')" for table, column in expected) + ")")
    result = subprocess.run(command('psql', '-U', DB_USER, '-p', PORT, '-d', database,
                                    '-X', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-c', sql),
                            capture_output=True, text=True, check=True, timeout=20)
    present = set(result.stdout.splitlines())
    missing = [f'{table}.{column}' for table, column in expected if f'{table}|{column}' not in present]
    if missing:
        raise RuntimeError('Restored database missing required schema: ' + ', '.join(missing))
    return len(expected)


def verify_merge_guards(database, command):
    sql = ("SELECT t.tgname FROM pg_catalog.pg_trigger AS t "
           "WHERE NOT t.tgisinternal AND t.tgenabled IN ('O','A') AND "
           "((t.tgrelid = to_regclass('public.saved_charts') AND t.tgname = 'lock_cloud_archive_owner' "
           "AND t.tgfoid = to_regprocedure('public.lock_cloud_archive_owner()')) OR "
           "(t.tgrelid = to_regclass('public.accounts') AND t.tgname = 'keep_merged_accounts_closed' "
           "AND t.tgfoid = to_regprocedure('public.keep_merged_accounts_closed()')))")
    result = subprocess.run(command('psql', '-U', DB_USER, '-p', PORT, '-d', database, '-XAt',
                                    '-v', 'ON_ERROR_STOP=1', '-c', sql),
                            capture_output=True, text=True, check=True, timeout=20)
    expected = {'lock_cloud_archive_owner', 'keep_merged_accounts_closed'}
    missing = expected.difference(result.stdout.splitlines())
    if missing:
        raise RuntimeError('Restored database missing enabled merge guards: ' + ', '.join(sorted(missing)))
    return len(expected)


def create(*, keep_existing=False, command=None):
    command = command or docker
    if keep_existing and len(existing_backups()) > KEEP:
        raise RuntimeError('A preflight backup already exists above the scheduled retention limit')
    if shutil.disk_usage(BACKUP_DIR).free <= FREE_RESERVE:
        raise RuntimeError('Insufficient free space for a backup')
    name = 'horosa-' + dt.datetime.now(dt.timezone.utc).strftime('%Y%m%dT%H%M%SZ-') + secrets.token_hex(4) + '.dump'
    destination = BACKUP_DIR / name
    fd, temp_name = tempfile.mkstemp(prefix='.incomplete-', dir=BACKUP_DIR)
    temp = Path(temp_name)
    proc = None
    try:
        with os.fdopen(fd, 'wb') as output:
            proc = subprocess.Popen(command('pg_dump', '-U', DB_USER, '-p', PORT,
                                            '--format=custom', '--no-owner', '--no-privileges', DATABASE),
                                    stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
            total = 0
            with proc.stdout as stream:
                while chunk := stream.read(1024 * 1024):
                    total += len(chunk)
                    if total > MAX_DUMP or shutil.disk_usage(BACKUP_DIR).free - len(chunk) < FREE_RESERVE:
                        raise RuntimeError('Backup exceeded its size or free-space limit')
                    output.write(chunk)
            if proc.wait() != 0 or total == 0:
                raise RuntimeError('Database dump failed')
            output.flush()
            os.fsync(output.fileno())
        check_archive(temp, command)
        os.link(temp, destination, follow_symlinks=False)
        temp.unlink()
        sync_directory(BACKUP_DIR)
        if not keep_existing:
            for old in existing_backups()[:-KEEP]:
                old.unlink()
        print('Backup created and archive catalog checked:', destination.name)
    finally:
        if proc is not None and proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=10)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait()
        if temp.exists():
            temp.unlink()
    settings = encrypted_backup_settings()
    if settings:
        save_encrypted_copy(destination, settings)


def source_database_status(command):
    source = subprocess.run(command('psql', '-U', DB_USER, '-p', PORT, '-d', DATABASE, '-X', '-A', '-t',
                                    '-v', 'ON_ERROR_STOP=1', '-c', RESTORE_METADATA),
                            capture_output=True, text=True, check=True, timeout=15)
    return json.loads(source.stdout)


def restore_archive(command, database, stream, *, timeout=None):
    subprocess.run(command('pg_restore', '-U', DB_USER, '-p', PORT, '--dbname=' + database, '--single-transaction',
                           '--no-owner', '--no-privileges', interactive=True), stdin=stream,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True, timeout=timeout)


def verify():
    path = latest_backup()
    source_status = source_database_status(docker)
    estimated_restore_space = source_status['size'] * 2 + 512 * MIB
    if shutil.disk_usage(BACKUP_DIR).free <= FREE_RESERVE + estimated_restore_space:
        raise RuntimeError('Insufficient free space for a restore check')
    check_archive(path)
    database = DB_PREFIX + secrets.token_hex(8)
    created = False
    try:
        subprocess.run(docker('createdb', '-U', DB_USER, '-p', PORT,
                              '--template=template0', database),
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)
        created = True
        with path.open('rb') as source:
            restore_archive(docker, database, source)
        verify_restored_schema(database, include_trial=source_status['trial'])
    finally:
        if created:
            subprocess.run(docker('dropdb', '-U', DB_USER, '-p', PORT, database),
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)
    print('Backup restored successfully to an isolated temporary database:', path.name)


def local_docker_endpoint():
    if os.environ.get('DOCKER_HOST') or os.environ.get('DOCKER_CONTEXT'):
        raise RuntimeError('Backup candidate verification requires the local Docker context')
    context = subprocess.run(['docker', 'context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'],
                             capture_output=True, text=True, check=True, timeout=10)
    socket = context.stdout.strip()
    if socket not in ('unix:///var/run/docker.sock', 'unix:///run/docker.sock'):
        raise RuntimeError('Backup candidate verification requires the local Docker socket')
    return ('docker', '--host', socket)


def candidate_capacity(source_size, available_bytes):
    storage = max(128, (2 * source_size + MIB - 1) // MIB + 64)
    memory = storage + 192
    if available_bytes < (memory + 160) * MIB:
        raise RuntimeError('Insufficient available memory for an isolated in-memory restore')
    return storage, memory


@contextmanager
def candidate_restore_container(image, storage, memory, engine):
    token = secrets.token_hex(10)
    name = 'horosa-backup-check-' + token
    label = 'horosa.backup-verify=' + token
    mount = 'rw,noexec,nosuid,nodev,mode=1777'
    tmpfs = {CANDIDATE_DATA: f'{mount},size={storage}m', CANDIDATE_SOCKET: f'{mount},size=4m', '/tmp': f'{mount},size=16m'}
    tmpfs_args = [argument for target, options in tmpfs.items() for argument in ('--tmpfs', f'{target}:{options}')]
    data, socket = CANDIDATE_DATA + '/restore', CANDIDATE_SOCKET + '/restore'
    initialize = ('test "$(id -u)" -ne 0; '
                  f'umask 077; mkdir {data} {socket}; '
                  f'initdb -D {data} -U {DB_USER} --no-locale -E UTF8 --auth-local=trust --auth-host=reject; '
                  f'exec postgres -D {data} -p {PORT} -c listen_addresses= -k {socket} '
                  '-c shared_buffers=32MB -c maintenance_work_mem=32MB -c log_min_error_statement=panic')
    owned = [*engine, 'container', 'ls', '--all', '--no-trunc', '--filter', 'label=' + label, '--format', '{{.ID}}']
    try:
        candidate = subprocess.check_output(
            [*engine, 'run', '--detach', '--rm', '--init', '--pull', 'never', '--network', 'none', '--read-only',
             '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges', '--user', 'postgres', '--cpus', '0.5',
             '--memory', f'{memory}m', '--memory-swap', f'{memory}m', '--pids-limit', '60', '--shm-size', '32m',
             '--log-driver', 'none', '--name', name, '--label', label, *tmpfs_args, '--entrypoint', 'timeout',
             image, '-k', '5s', CANDIDATE_LIFETIME, 'sh', '-euc', initialize], text=True, stderr=subprocess.DEVNULL, timeout=20).strip()
        if not re.fullmatch(r'[a-f0-9]{64}', candidate):
            raise RuntimeError('Cannot identify the PostgreSQL restore container')
        info = json.loads(subprocess.check_output([*engine, 'inspect', '--type', 'container', '--format', '{{json .}}', candidate],
                                                  text=True, stderr=subprocess.DEVNULL, timeout=10))
        config = info['HostConfig']
        if (info['Id'] != candidate or info['Config']['Labels'].get('horosa.backup-verify') != token
                or info['Config']['User'] != 'postgres' or config['Privileged'] or config['CapDrop'] != ['ALL']
                or not config['Init'] or config['NetworkMode'] != 'none' or config['PortBindings'] or not config['ReadonlyRootfs']
                or config['LogConfig']['Type'] != 'none' or info['Mounts'] or config['Tmpfs'] != tmpfs
                or config['Memory'] != memory * MIB or config['MemorySwap'] != memory * MIB or config['NanoCpus'] != 500000000):
            raise RuntimeError('Restore container lacks the expected network, storage or resource isolation')

        def command(*args, interactive=False):
            return [*engine, 'exec', *(['-i'] if interactive else []), '-e', 'PGHOST=' + socket, candidate, *args]

        yield command
    finally:
        ids = subprocess.check_output(owned, text=True, stderr=subprocess.DEVNULL, timeout=10).split()
        if len(ids) > 1 or any(not re.fullmatch(r'[a-f0-9]{64}', item) for item in ids):
            raise RuntimeError('Cannot confirm ownership of the restore container')
        if ids:
            subprocess.run([*engine, 'rm', '--force', '--volumes', ids[0]], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                           timeout=20)
        if subprocess.check_output(owned, text=True, stderr=subprocess.DEVNULL, timeout=10).strip():
            raise RuntimeError('Restore container was not removed')


def verify_candidate_restore(image, stream, source, *, engine=('docker',), available_bytes=None):
    if available_bytes is None:
        info = Path('/proc/meminfo').read_text(encoding='ascii')
        if not re.search(r'^SwapTotal:\s+0 kB$', info, re.MULTILINE):
            raise RuntimeError('Production backup verification requires a host with no active swap')
        available = re.search(r'^MemAvailable:\s+(\d+) kB$', info, re.MULTILINE)
        available_bytes = int(available[1]) * 1024 if available else 0
    storage, memory = candidate_capacity(source['size'], available_bytes)
    with candidate_restore_container(image, storage, memory, engine) as command:
        until = time.monotonic() + 35
        while True:
            response = subprocess.run(command('psql', '-XAt', '-U', DB_USER, '-p', PORT, '-d', 'postgres', '-c',
                                              "SELECT current_setting('server_version_num'), current_setting('listen_addresses')"),
                                      capture_output=True, text=True, timeout=5)
            if response.returncode == 0:
                version = re.fullmatch(r'(\d+)\|', response.stdout.strip())
                if not version:
                    raise RuntimeError('Cannot verify the candidate version or its Unix-only socket')
                candidate = int(version[1])
                if source['version'] // 10000 != candidate // 10000 or source['version'] > candidate:
                    raise RuntimeError('Candidate must be the same major PostgreSQL version and at least the source minor version')
                break
            if time.monotonic() >= until:
                raise RuntimeError('Isolated PostgreSQL candidate did not start')
            time.sleep(0.25)
        encoding, provider, collate, ctype, icu_locale, icu_rules = source['locale']
        locale = ['--encoding=' + encoding, '--lc-collate=' + collate, '--lc-ctype=' + ctype]
        if provider == 'i':
            locale.extend(('--locale-provider=icu', '--icu-locale=' + icu_locale))
            if icu_rules is not None:
                locale.append('--icu-rules=' + icu_rules)
        elif provider == 'c':
            locale.append('--locale-provider=libc')
        else:
            raise RuntimeError('Unsupported source PostgreSQL locale provider')
        subprocess.run(command('createdb', '-U', DB_USER, '-p', PORT, '--template=template0', *locale, DATABASE),
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True, timeout=15)
        if source_database_status(command)['locale'] != source['locale']:
            raise RuntimeError('Restore database locale differs from the source')
        restore_archive(command, DATABASE, stream, timeout=1800)
        columns = verify_restored_schema(DATABASE, include_trial=source['trial'], command=command)
        merge_guards = verify_merge_guards(DATABASE, command)
    return {'source_version': source['version'], 'candidate_version': candidate, 'verified_columns': columns,
            'verified_merge_guards': merge_guards, 'locale': source['locale']}


def verify_image(image):
    if not POSTGRES_IMAGE.fullmatch(image):
        raise RuntimeError('Use an official PostgreSQL image pinned by SHA-256 digest')
    engine = local_docker_endpoint()
    source = source_database_status(partial(docker, engine=engine))
    private_directory()
    lock_fd = lock()
    try:
        fd = os.open(latest_backup(), os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    finally:
        os.close(lock_fd)
    with os.fdopen(fd, 'rb') as stream:
        info = os.fstat(stream.fileno())
        if not stat.S_ISREG(info.st_mode) or info.st_uid != 0 or info.st_mode & 0o077 or not 0 < info.st_size <= MAX_DUMP:
            raise RuntimeError('Candidate check requires a private root-owned backup within the dump size limit')
        digest = hashlib.sha256()
        for block in iter(lambda: stream.read(MIB), b''):
            digest.update(block)
        stream.seek(0)
        evidence = verify_candidate_restore(image, stream, source, engine=engine)
    print(json.dumps({**evidence, 'image': image, 'backup_sha256': digest.hexdigest(), 'backup_bytes': info.st_size,
                      'backup_modified_utc': dt.datetime.fromtimestamp(info.st_mtime, dt.timezone.utc).isoformat()}))


def main():
    args = sys.argv[1:]
    image_check = len(args) == 2 and args[0] == 'verify-image'
    keep_existing = args == ['create', '--keep-existing']
    if not image_check and not keep_existing and args not in (['create'], ['verify'], ['encrypt-latest']):
        raise SystemExit('Usage: backup.py create [--keep-existing]|verify|encrypt-latest|verify-image <postgres@sha256:...>')
    if image_check:
        def interrupt(_signal, _frame):
            raise SystemExit(143)

        previous = signal.signal(signal.SIGTERM, interrupt)
        try:
            verify_image(args[1])
        finally:
            signal.signal(signal.SIGTERM, previous)
        return
    private_directory()
    fd = lock()
    try:
        if args[0] == 'create':
            command = partial(docker, engine=local_docker_endpoint()) if keep_existing else docker
            create(keep_existing=keep_existing, command=command)
        elif args[0] == 'verify':
            verify()
        else:
            settings = encrypted_backup_settings()
            if not settings:
                raise RuntimeError('Encrypted backup settings are missing')
            source = latest_backup()
            check_archive(source)
            save_encrypted_copy(source, settings)
    finally:
        os.close(fd)


if __name__ == '__main__':
    main()
