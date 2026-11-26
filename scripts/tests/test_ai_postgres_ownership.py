"""The local PostgreSQL scripts must never operate on another workspace's Compose project."""
import json
import os
import re
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path


SCRIPTS = Path(__file__).resolve().parents[1]
POWERSHELL = shutil.which('pwsh') or shutil.which('powershell')


def quote(value):
    return "'" + str(value).replace("'", "''") + "'"


@unittest.skipUnless(POWERSHELL, 'PowerShell is required')
class PostgresOwnershipTest(unittest.TestCase):
    def test_initialization_schema_matches_account_and_session_baseline(self):
        baseline = (SCRIPTS.parent / 'backend' / 'cloud-node' / 'migrations' / '1700000000000_baseline.sql').read_text(encoding='utf-8')
        initialization = (SCRIPTS / 'initialize-ai-postgres.sql').read_text(encoding='utf-8')
        def table(sql, name):
            match = re.search(rf'CREATE TABLE(?: IF NOT EXISTS)?\s+{name}\s*\((.*?)\)\s*;', sql, re.I | re.S)
            self.assertIsNotNone(match, name)
            return re.sub(r'\s+', ' ', match.group(1)).strip().lower()
        for name in ('accounts', 'sessions'):
            self.assertEqual(table(initialization, name), table(baseline, name))
        self.assertNotRegex(initialization.upper(), r'\b(?:DROP|TRUNCATE|DELETE|ALTER)\b')

    def run_script(self, script, *, container=None, volume=False, engine='fixture-engine', mount='horosa-ai-chat_ai_pgdata', secrets=True,
                   volume_owner='horosa-ai-chat', volume_logical='ai_pgdata', oneoff='False', config_hash='fixture-hash',
                   extra_consumer=False, endpoint='npipe:////./pipe/dockerDesktopLinuxEngine', initialization_fails=False,
                   host_env='', context_env='', shell=POWERSHELL):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary) / 'workspace'
            scripts = root / 'scripts'
            scripts.mkdir(parents=True)
            for name in ('start-ai-postgres.ps1', 'stop-ai-postgres.ps1', 'ai-postgres-ownership.ps1',
                         'initialize-ai-postgres.ps1', 'initialize-ai-postgres.sql'):
                source = SCRIPTS / name
                if source.exists():
                    shutil.copy2(source, scripts / name)
            (root / 'deploy' / 'ai-postgres').mkdir(parents=True)
            (root / 'deploy' / 'ai-postgres' / 'compose.yml').write_text('services: {}\n', encoding='utf-8')
            runtime = root / '.runtime'
            runtime.mkdir()
            if secrets:
                (runtime / 'ai-postgres.env').write_text('HOROSA_AI_PG_PASSWORD=fixture\nHOROSA_AI_PG_PORT=55432\n', encoding='utf-8')
            container_dir = root / 'deploy' / 'ai-postgres' if container == 'own' else root.parent / 'other' / 'deploy' / 'ai-postgres'
            program = f"""
$ErrorActionPreference = 'Stop'
$global:trace = [Collections.Generic.List[string]]::new()
$global:fixtureContainer = {str(container is not None).lower().replace('true', '$true').replace('false', '$false')}
$global:fixtureVolume = {str(volume).lower().replace('true', '$true').replace('false', '$false')}
$global:fixtureEngine = {quote(engine)}
$global:fixtureDirectory = {quote(container_dir)}
$global:fixtureOwnDirectory = {quote(root / 'deploy' / 'ai-postgres')}
$global:fixtureMount = {quote(mount)}
$global:fixtureVolumeOwner = {quote(volume_owner)}
$global:fixtureVolumeLogical = {quote(volume_logical)}
$global:fixtureOneoff = {quote(oneoff)}
$global:fixtureConfigHash = {quote(config_hash)}
$global:fixtureExtraConsumer = {str(extra_consumer).lower().replace('true', '$true').replace('false', '$false')}
$global:fixtureEndpoint = {quote(endpoint)}
$global:fixtureInitFailure = {str(initialization_fails).lower().replace('true', '$true').replace('false', '$false')}
$global:fixtureContextChanged = $false
$env:DOCKER_HOST = {quote(host_env)}
$env:DOCKER_CONTEXT = {quote(context_env)}
$env:HOROSA_AI_PG_PASSWORD = 'ambient-fixture'
$env:HOROSA_AI_PG_PORT = '59999'
$env:COMPOSE_REMOVE_ORPHANS = 'true'
function global:docker {{
  $global:LASTEXITCODE = 0
  $a = @($args)
  if ($a[0] -eq 'context' -and $a[1] -eq 'show') {{
    $global:trace.Add('context-show')
    if ($global:fixtureContextChanged) {{ return 'changed-context' }}
    return 'fixture-context'
  }}
  if ($a[0] -eq 'context' -and $a[1] -eq 'inspect') {{ return (ConvertTo-Json -InputObject $global:fixtureEndpoint -Compress) }}
  if ($a[0] -eq '--host') {{
    $global:trace.Add('target=' + $a[1])
    $a = @($a | Select-Object -Skip 2)
  }} else {{ $global:trace.Add('target=UNPINNED') }}
  $global:trace.Add(($a -join ' '))
  if ($a[0] -eq 'info') {{ $global:fixtureContextChanged=$true; if (!$global:fixtureEngine) {{ $global:LASTEXITCODE=1; return }}; return $global:fixtureEngine }}
  if ($a[0] -eq 'ps') {{
    if ($global:fixtureContainer) {{ 'a' * 64 }}
    if ($global:fixtureExtraConsumer -and ($a -join ' ') -match 'volume=') {{ 'b' * 64 }}
    return
  }}
  if ($a[0] -eq 'inspect') {{
    if (($a -join ' ') -match 'Mounts') {{ return ('[{{"Type":"volume","Name":"' + $global:fixtureMount + '","Destination":"/var/lib/postgresql/data"}}]') }}
    if (($a -join ' ') -match 'Config.Labels') {{
      return (ConvertTo-Json -Compress -InputObject @{{
        'com.docker.compose.project'='horosa-ai-chat'; 'com.docker.compose.project.working_dir'=$global:fixtureDirectory;
        'com.docker.compose.service'='ai-postgres'; 'com.docker.compose.oneoff'=$global:fixtureOneoff;
        'com.docker.compose.config-hash'=$global:fixtureConfigHash
      }})
    }}
    if (($a -join ' ') -match 'compose.service') {{ return 'ai-postgres' }}
    return $global:fixtureDirectory
  }}
  if ($a[0] -eq 'volume') {{
    if ($a[1] -eq 'inspect') {{ return (ConvertTo-Json -Compress -InputObject @{{'com.docker.compose.project'=$global:fixtureVolumeOwner; 'com.docker.compose.volume'=$global:fixtureVolumeLogical}}) }}
    if ($global:fixtureVolume) {{
      if (($a -join ' ') -match 'label=com.docker.compose.project=' -and $global:fixtureVolumeOwner -ne 'horosa-ai-chat') {{ return }}
      return 'horosa-ai-chat_ai_pgdata'
    }}
    return
  }}
  if ($a[0] -eq 'compose') {{
    $global:trace.Add('compose-env-safe=' + [string](-not $env:HOROSA_AI_PG_PASSWORD -and -not $env:HOROSA_AI_PG_PORT -and $env:COMPOSE_REMOVE_ORPHANS -eq 'false'))
    if ($a -contains 'up') {{ $global:fixtureContainer=$true; $global:fixtureVolume=$true; $global:fixtureDirectory=$global:fixtureOwnDirectory }}
    return
  }}
  if ($a[0] -eq 'exec') {{
    $sql = @($input) -join "`n"
    $global:trace.Add('init-sql-ok=' + [string]($sql -match 'BEGIN;' -and $sql -match 'CREATE TABLE IF NOT EXISTS accounts' -and $sql -match 'CREATE TABLE IF NOT EXISTS sessions' -and $sql -match 'CREATE TABLE IF NOT EXISTS ai_chat_conversations' -and $sql -match 'COMMIT;'))
    if ($global:fixtureInitFailure) {{ $global:LASTEXITCODE = 1 }}
    return
  }}
  throw 'Unexpected docker call'
}}
$failure = ''
try {{ & {quote(scripts / script)} }} catch {{ $failure = $_.Exception.Message }}
$result = @{{ failure=$failure; calls=@($global:trace); secretExists=(Test-Path -LiteralPath {quote(runtime / 'ai-postgres.env')}); envRestored=($env:HOROSA_AI_PG_PASSWORD -eq 'ambient-fixture' -and $env:HOROSA_AI_PG_PORT -eq '59999' -and $env:COMPOSE_REMOVE_ORPHANS -eq 'true' -and [string]$env:DOCKER_HOST -eq {quote(host_env)} -and [string]$env:DOCKER_CONTEXT -eq {quote(context_env)}) }}
Write-Output ('RESULT:' + (ConvertTo-Json -InputObject $result -Compress -Depth 5))
"""
            result = subprocess.run([shell, '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', program],
                                    capture_output=True, text=True, encoding='utf-8', timeout=30, check=True)
            payload = next(line[7:] for line in result.stdout.splitlines() if line.startswith('RESULT:'))
            return json.loads(payload)

    def test_foreign_project_cannot_be_started_or_stopped(self):
        for script in ('start-ai-postgres.ps1', 'stop-ai-postgres.ps1'):
            with self.subTest(script=script):
                result = self.run_script(script, container='foreign', volume=True)
                self.assertTrue(result['failure'])
                self.assertFalse(any(call.startswith('compose ') for call in result['calls']))

    def test_orphan_volume_without_ownership_record_is_preserved(self):
        result = self.run_script('start-ai-postgres.ps1', volume=True)
        self.assertTrue(result['failure'])
        self.assertFalse(any(call.startswith('compose ') for call in result['calls']))

    def test_fresh_start_checks_and_verifies_the_new_container(self):
        result = self.run_script('start-ai-postgres.ps1')
        self.assertEqual(result['failure'], '')
        self.assertTrue(any(call.startswith('compose ') and ' up ' in call for call in result['calls']))
        self.assertGreaterEqual(sum(call.startswith('ps ') for call in result['calls']), 2)
        self.assertIn('compose-env-safe=True', result['calls'])
        self.assertTrue(result['envRestored'])

    def test_owned_legacy_container_can_stop(self):
        result = self.run_script('stop-ai-postgres.ps1', container='own', volume=True)
        self.assertEqual(result['failure'], '')
        self.assertTrue(any(call.startswith('compose ') and ' stop ' in call for call in result['calls']))

    def test_existing_database_never_gets_a_replacement_password(self):
        result = self.run_script('start-ai-postgres.ps1', container='own', volume=True, secrets=False)
        self.assertTrue(result['failure'])
        self.assertFalse(result['secretExists'])
        self.assertFalse(any(call.startswith('compose ') for call in result['calls']))

    def test_fresh_database_creates_credentials(self):
        result = self.run_script('start-ai-postgres.ps1', secrets=False)
        self.assertEqual(result['failure'], '')
        self.assertTrue(result['secretExists'])

    def test_unavailable_docker_and_unexpected_mount_fail_closed(self):
        unavailable = self.run_script('start-ai-postgres.ps1', engine='')
        wrong_mount = self.run_script('stop-ai-postgres.ps1', container='own', volume=True, mount='some-other-volume')
        for result in (unavailable, wrong_mount):
            self.assertTrue(result['failure'])
            self.assertFalse(any(call.startswith('compose ') for call in result['calls']))

    def test_foreign_volume_oneoff_and_other_consumers_are_never_operated_on(self):
        cases = (
            {'volume_owner': 'another-project'},
            {'volume_owner': ''},
            {'volume_logical': 'another-volume'},
            {'oneoff': 'True'},
            {'config_hash': ''},
            {'extra_consumer': True},
        )
        for kwargs in cases:
            for script in ('start-ai-postgres.ps1', 'stop-ai-postgres.ps1'):
                with self.subTest(script=script, kwargs=kwargs):
                    result = self.run_script(script, container='own', volume=True, **kwargs)
                    self.assertTrue(result['failure'])
                    self.assertFalse(any(call.startswith('compose ') for call in result['calls']))

    def test_probes_and_compose_pin_the_same_local_docker_endpoint(self):
        result = self.run_script('start-ai-postgres.ps1', container='own', volume=True)
        self.assertEqual(result['failure'], '')
        targets = [call for call in result['calls'] if call.startswith('target=')]
        self.assertGreater(len(targets), 2)
        self.assertEqual(set(targets), {'target=npipe:////./pipe/dockerDesktopLinuxEngine'})
        self.assertEqual(result['calls'].count('context-show'), 1)

    def test_explicit_docker_environment_selects_one_endpoint_and_is_restored(self):
        cases = (
            {'host_env': 'npipe:////./pipe/alternateEngine'},
            {'host_env': 'npipe:////./pipe/alternateEngine', 'context_env': 'fixture-context'},
        )
        for kwargs in cases:
            with self.subTest(kwargs=kwargs):
                result = self.run_script('start-ai-postgres.ps1', container='own', volume=True, **kwargs)
                expected = kwargs['host_env'] if 'context_env' not in kwargs else 'npipe:////./pipe/dockerDesktopLinuxEngine'
                self.assertEqual(result['failure'], '')
                self.assertEqual({call for call in result['calls'] if call.startswith('target=')}, {'target=' + expected})
                self.assertTrue(result['envRestored'])

    def test_full_scripts_work_on_windows_powershell_51(self):
        shell = shutil.which('powershell.exe')
        if not shell:
            self.skipTest('Windows PowerShell is unavailable')
        for script, kwargs in (
            ('start-ai-postgres.ps1', {}),
            ('stop-ai-postgres.ps1', {'container': 'own', 'volume': True}),
            ('initialize-ai-postgres.ps1', {'container': 'own', 'volume': True}),
            ('start-ai-postgres.ps1', {'container': 'foreign', 'volume': True}),
        ):
            with self.subTest(script=script, kwargs=kwargs):
                result = self.run_script(script, shell=shell, **kwargs)
                self.assertEqual(bool(result['failure']), kwargs.get('container') == 'foreign')

    def test_initialization_checks_ownership_and_uses_the_pinned_container(self):
        result = self.run_script('initialize-ai-postgres.ps1', container='own', volume=True)
        self.assertEqual(result['failure'], '')
        self.assertIn('init-sql-ok=True', result['calls'])
        self.assertTrue(any(call.startswith('exec -i ') and ('a' * 64) in call and ' ON_ERROR_STOP=1 ' in call for call in result['calls']))
        self.assertTrue(all(' --no-trunc ' in call for call in result['calls'] if call.startswith('ps ')))
        self.assertEqual({call for call in result['calls'] if call.startswith('target=')}, {'target=npipe:////./pipe/dockerDesktopLinuxEngine'})
        self.assertTrue(result['envRestored'])

    def test_initialization_refuses_unowned_container_or_failed_sql(self):
        for kwargs in ({}, {'container': 'foreign', 'volume': True}, {'container': 'own', 'volume': True, 'extra_consumer': True}):
            with self.subTest(kwargs=kwargs):
                result = self.run_script('initialize-ai-postgres.ps1', **kwargs)
                self.assertTrue(result['failure'])
                self.assertFalse(any(call.startswith('exec ') for call in result['calls']))
        failed = self.run_script('initialize-ai-postgres.ps1', container='own', volume=True, initialization_fails=True)
        self.assertTrue(failed['failure'])

    def test_remote_or_invalid_docker_endpoint_is_refused(self):
        for endpoint in ('tcp://remote.example:2375', '', 'npipe:////other/pipe/docker_engine'):
            with self.subTest(endpoint=endpoint):
                result = self.run_script('start-ai-postgres.ps1', endpoint=endpoint)
                self.assertTrue(result['failure'])
                self.assertFalse(any(call.startswith('compose ') for call in result['calls']))

    def test_stop_with_only_orphan_volume_does_not_touch_it(self):
        result = self.run_script('stop-ai-postgres.ps1', volume=True)
        self.assertEqual(result['failure'], '')
        self.assertFalse(any(call.startswith('compose ') for call in result['calls']))

    def test_owner_probe_passes_templates_to_a_native_process(self):
        import sys
        shells = list(dict.fromkeys(filter(None, (shutil.which('powershell.exe'), shutil.which('pwsh')))))
        for shell in shells:
            with self.subTest(shell=shell), tempfile.TemporaryDirectory() as temporary:
                root = Path(temporary) / 'workspace'
                root.mkdir()
                mock = Path(temporary) / 'docker_fixture.py'
                mock.write_text('''import json, os, sys
a = sys.argv[1:]
if a[:2] == ["context", "show"]:
    print("fixture-context")
    sys.exit(0)
if a[:3] == ["context", "inspect", "fixture-context"] and a[4] == "{{json .Endpoints.docker.Host}}":
    print(json.dumps("npipe:////./pipe/dockerDesktopLinuxEngine"))
    sys.exit(0)
if a[:2] != ["--host", "npipe:////./pipe/dockerDesktopLinuxEngine"]: sys.exit(8)
a = a[2:]
if a[0] == "info": print("fixture-engine")
elif a[0] == "ps": print("a" * 64)
elif a[:2] == ["volume", "ls"]: print("horosa-ai-chat_ai_pgdata")
elif a[:2] == ["volume", "inspect"] and a[3] == "{{json .Labels}}":
    print(json.dumps({"com.docker.compose.project": "horosa-ai-chat", "com.docker.compose.volume": "ai_pgdata"}))
elif a[0] == "inspect" and a[2] == "{{json .Config.Labels}}":
    print(json.dumps({"com.docker.compose.project.working_dir": os.path.join(os.environ["HOROSA_TEST_ROOT"], "deploy", "ai-postgres"), "com.docker.compose.project": "horosa-ai-chat", "com.docker.compose.service": "ai-postgres", "com.docker.compose.oneoff": "False", "com.docker.compose.config-hash": "fixture-hash"}))
elif a[0] == "inspect" and a[2] == "{{json .Mounts}}":
    print(json.dumps([{"Type": "volume", "Name": "horosa-ai-chat_ai_pgdata", "Destination": "/var/lib/postgresql/data"}]))
else: sys.exit(7)
''', encoding='utf-8')
                program = f"""
$ErrorActionPreference = 'Stop'
$global:fixturePython = {quote(sys.executable)}
$global:fixtureScript = {quote(mock)}
$env:DOCKER_HOST = $null
$env:DOCKER_CONTEXT = $null
function global:docker {{ & $global:fixturePython $global:fixtureScript @args }}
. {quote(SCRIPTS / 'ai-postgres-ownership.ps1')}
try {{ $endpoint = Get-HorosaDockerEndpoint; if (Test-HorosaAiPostgresOwner -Workspace {quote(root)} -Endpoint $endpoint) {{ 'RESULT:owned' }} else {{ 'RESULT:missing' }} }}
catch {{ 'RESULT:error:' + $_.Exception.Message }}
"""
                env = dict(os.environ, HOROSA_TEST_ROOT=str(root), PYTHONIOENCODING='utf-8')
                result = subprocess.run([shell, '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', program], env=env,
                                        capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=30)
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertIn('RESULT:owned', result.stdout)

    def test_initialization_streams_sql_to_a_native_process(self):
        import sys
        shells = list(dict.fromkeys(filter(None, (shutil.which('powershell.exe'), shutil.which('pwsh')))))
        for shell in shells:
            with self.subTest(shell=shell), tempfile.TemporaryDirectory() as temporary:
                root = Path(temporary) / 'workspace'
                scripts = root / 'scripts'
                scripts.mkdir(parents=True)
                for name in ('ai-postgres-ownership.ps1', 'initialize-ai-postgres.ps1', 'initialize-ai-postgres.sql'):
                    shutil.copy2(SCRIPTS / name, scripts / name)
                (root / 'deploy' / 'ai-postgres').mkdir(parents=True)
                mock = Path(temporary) / 'docker_fixture.py'
                marker = Path(temporary) / 'initialized.json'
                mock.write_text('''import json, os, sys
a = sys.argv[1:]
if a[:2] == ["context", "show"]: print("fixture-context"); sys.exit(0)
if a[:3] == ["context", "inspect", "fixture-context"]: print(json.dumps("npipe:////./pipe/dockerDesktopLinuxEngine")); sys.exit(0)
if a[:2] != ["--host", "npipe:////./pipe/dockerDesktopLinuxEngine"]: sys.exit(8)
a = a[2:]
if a[0] == "info": print("fixture-engine")
elif a[0] == "ps": print("a" * 64)
elif a[:2] == ["volume", "ls"]: print("horosa-ai-chat_ai_pgdata")
elif a[:2] == ["volume", "inspect"]: print(json.dumps({"com.docker.compose.project": "horosa-ai-chat", "com.docker.compose.volume": "ai_pgdata"}))
elif a[0] == "inspect" and a[2] == "{{json .Config.Labels}}":
    print(json.dumps({"com.docker.compose.project.working_dir": os.path.join(os.environ["HOROSA_TEST_ROOT"], "deploy", "ai-postgres"), "com.docker.compose.project": "horosa-ai-chat", "com.docker.compose.service": "ai-postgres", "com.docker.compose.oneoff": "False", "com.docker.compose.config-hash": "fixture-hash"}))
elif a[0] == "inspect" and a[2] == "{{json .Mounts}}": print(json.dumps([{"Type": "volume", "Name": "horosa-ai-chat_ai_pgdata", "Destination": "/var/lib/postgresql/data"}]))
elif a[0] == "exec":
    sql = sys.stdin.read()
    with open(os.environ["HOROSA_TEST_MARKER"], "w", encoding="utf-8") as output:
        json.dump({"valid_sql": "CREATE TABLE IF NOT EXISTS ai_chat_conversations" in sql and "COMMIT;" in sql, "valid_id": a[2] == "a" * 64, "error_stop": "ON_ERROR_STOP=1" in a}, output)
else: sys.exit(7)
''', encoding='utf-8')
                program = f"""
$ErrorActionPreference = 'Stop'
$global:fixturePython = {quote(sys.executable)}
$global:fixtureScript = {quote(mock)}
$env:DOCKER_HOST = $null
$env:DOCKER_CONTEXT = $null
function global:docker {{ if ($args -contains 'exec') {{ $input | & $global:fixturePython $global:fixtureScript @args }} else {{ & $global:fixturePython $global:fixtureScript @args }} }}
try {{ & {quote(scripts / 'initialize-ai-postgres.ps1')}; 'RESULT:ok' }} catch {{ 'RESULT:error:' + $_.Exception.Message }}
"""
                env = dict(os.environ, HOROSA_TEST_ROOT=str(root), HOROSA_TEST_MARKER=str(marker), PYTHONIOENCODING='utf-8')
                result = subprocess.run([shell, '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', program], env=env,
                                        capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=30)
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertIn('RESULT:ok', result.stdout)
                self.assertEqual(json.loads(marker.read_text(encoding='utf-8')), {'valid_sql': True, 'valid_id': True, 'error_stop': True})

    @unittest.skipUnless(os.name == 'nt', 'Windows named mutex')
    def test_another_workspace_operation_cannot_race_the_check(self):
        import ctypes
        from ctypes import wintypes
        kernel = ctypes.WinDLL('kernel32', use_last_error=True)
        kernel.CreateMutexW.argtypes = [wintypes.LPVOID, wintypes.BOOL, wintypes.LPCWSTR]
        kernel.CreateMutexW.restype = wintypes.HANDLE
        kernel.WaitForSingleObject.argtypes = [wintypes.HANDLE, wintypes.DWORD]
        kernel.WaitForSingleObject.restype = wintypes.DWORD
        kernel.ReleaseMutex.argtypes = [wintypes.HANDLE]
        kernel.CloseHandle.argtypes = [wintypes.HANDLE]
        mutex = kernel.CreateMutexW(None, False, 'Global\\HorosaAiPostgresCompose')
        self.assertTrue(mutex)
        try:
            if kernel.WaitForSingleObject(mutex, 0) != 0:
                self.skipTest('Another PostgreSQL operation already owns the mutex')
            try:
                result = self.run_script('start-ai-postgres.ps1')
                self.assertTrue(result['failure'])
                self.assertFalse(result['calls'])
            finally:
                kernel.ReleaseMutex(mutex)
        finally:
            kernel.CloseHandle(mutex)


if __name__ == '__main__':
    unittest.main()
