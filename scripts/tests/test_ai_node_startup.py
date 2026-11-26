"""The Node account service must own only its processes and receive its secrets privately."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

SCRIPTS = Path(__file__).resolve().parents[1]
POWERSHELL = shutil.which('pwsh') or 'powershell'


class NodeAiStartupTests(unittest.TestCase):
    def test_standalone_ledger_and_private_configuration(self):
        with tempfile.TemporaryDirectory(prefix='horosa-ai-node-') as temp:
            root = Path(temp).resolve()
            self.assertTrue(root.is_relative_to(Path(tempfile.gettempdir()).resolve()) and not root.is_symlink())
            scripts = root / 'scripts'; scripts.mkdir()
            for name in ('start-ai-node.ps1', 'stop-ai-node.ps1', 'ai-config.ps1', 'ai-history-config.ps1'):
                shutil.copyfile(SCRIPTS / name, scripts / name)
            data = root / '.data'; data.mkdir()
            (data / 'owned-processes.json').write_text('{"other":"preserve"}', encoding='utf-8')
            (data / 'ai-provider.env').write_text('HOROSA_AI_BASE_URL=https://fixture.example/v1\n'
                'HOROSA_AI_API_KEY=synthetic-key\nHOROSA_AI_MODEL=synthetic-model\n', encoding='utf-8')
            runtime = root / '.runtime'; runtime.mkdir()
            (runtime / 'ai-postgres.env').write_text('HOROSA_AI_PG_PASSWORD=synthetic_fixture_password\nHOROSA_AI_PG_PORT=55432\n', encoding='utf-8')
            node = root / 'node.exe'; node.touch()
            entry = root / 'backend/cloud-node/dist/main.js'; entry.parent.mkdir(parents=True); entry.touch()
            (scripts / 'local-processes.ps1').write_text(r'''
function Enter-HorosaLocalLock { param($Workspace) return 'lock' }
function Exit-HorosaLocalLock { param($Mutex) }
function Get-HorosaProcessRecords { param($Workspace) if ($env:HOROSA_TEST_EXISTING) { return @(@{pid=42}) }; return @() }
function Get-CimInstance { param($ClassName, $Filter) return @{ ProcessId=42 } }
function Test-ProcessOwnership { param($Record, $Live, $Workspace) return $true }
function Wait-HorosaPortsReleased { param($Ports, $TimeoutSeconds) }
function Wait-HorosaHttp { param($Url, $TimeoutSeconds) }
function Complete-HorosaLocalHandoffs { }
function Close-HorosaLocalHandoffs { }
function Stop-HorosaOwnedProcesses { param($Workspace)
  [IO.File]::WriteAllText((Join-Path $Workspace 'stopped.txt'), (Get-HorosaStatePath $Workspace)) }
function Start-HorosaOwnedProcess { param($Workspace, $Name, $Executable, $Arguments, $WorkingDirectory, $Environment, $Supervisor, $Port)
  @{ ledger=(Get-HorosaStatePath $Workspace); name=$Name; port=$Port;
     privateOk=($Environment.HOROSA_AI_API_KEY -eq 'synthetic-key' -and
       $Environment.HOROSA_AI_DATABASE_PASSWORD -eq $env:HOROSA_TEST_EXPECTED_PASSWORD -and
       $Environment.HOROSA_AI_DATABASE_URL -eq $env:HOROSA_TEST_EXPECTED_URL -and
       $Environment.HOROSA_JWT_SECRET.Length -ge 32);
     channelOk=($Environment.HOROSA_AI_INTERNAL_PORT -eq '18097' -and
       $Environment.HOROSA_AI_INTERNAL_SECRET -eq ('c' * 40) -and
       $Environment.HOROSA_AI_POLICY_HMAC_SECRET -eq ('p' * 40));
     ambientCleared=([string]::IsNullOrEmpty($env:HOROSA_AI_API_KEY)) } |
       ConvertTo-Json | Set-Content -LiteralPath (Join-Path $Workspace 'observed.json') -Encoding utf8
}
''', encoding='utf-8')
            env = {key: value for key, value in os.environ.items() if not key.startswith('HOROSA_AI_') and key != 'HOROSA_JWT_SECRET'}
            env.update(HOROSA_TEST_EXPECTED_PASSWORD='synthetic_fixture_password',
                       HOROSA_TEST_EXPECTED_URL='postgresql://127.0.0.1:55432/horosa_ai')
            started = subprocess.run([POWERSHELL, '-NoProfile', '-NonInteractive', '-File', str(scripts / 'start-ai-node.ps1'),
                                      '-SkipBuild', '-NodeExecutable', str(node)], capture_output=True, text=True, timeout=20, env=env)
            self.assertEqual(started.returncode, 0, started.stdout + started.stderr)
            self.assertNotIn('synthetic-key', started.stdout + started.stderr)
            observed = json.loads((root / 'observed.json').read_text(encoding='utf-8-sig'))
            self.assertEqual(Path(observed['ledger']), data / 'owned-ai-node.json')
            self.assertEqual((observed['name'], observed['port']), ('api-node', 8091))
            self.assertTrue(observed['privateOk']); self.assertTrue(observed['ambientCleared'])
            cloud = dict(env, HOROSA_AI_HISTORY_JDBC_URL='jdbc:postgresql://db.example.test/chat?sslmode=verify-full',
                         HOROSA_AI_HISTORY_USERNAME='fixture-cloud', HOROSA_AI_HISTORY_PASSWORD='synthetic_cloud_password',
                         HOROSA_TEST_EXPECTED_PASSWORD='synthetic_cloud_password',
                         HOROSA_TEST_EXPECTED_URL='postgresql://db.example.test/chat?sslmode=verify-full')
            started_cloud = subprocess.run([POWERSHELL, '-NoProfile', '-NonInteractive', '-File', str(scripts / 'start-ai-node.ps1'),
                                            '-SkipBuild', '-NodeExecutable', str(node)], capture_output=True, text=True, timeout=20, env=cloud)
            self.assertEqual(started_cloud.returncode, 0, started_cloud.stdout + started_cloud.stderr)
            self.assertNotIn('synthetic_cloud_password', started_cloud.stdout + started_cloud.stderr)
            self.assertTrue(json.loads((root / 'observed.json').read_text(encoding='utf-8-sig'))['privateOk'])
            shared = {
                'HOROSA_AI_DATABASE_URL': 'postgresql://127.0.0.1:55434/horosa_shared',
                'HOROSA_AI_DATABASE_USER': 'shared-user',
                'HOROSA_AI_DATABASE_PASSWORD': 'shared_synthetic_password',
                'HOROSA_JWT_SECRET': 'j' * 40,
                'HOROSA_AI_INTERNAL_PORT': '18097',
                'HOROSA_AI_INTERNAL_SECRET': 'c' * 40,
                'HOROSA_AI_POLICY_HMAC_SECRET': 'p' * 40,
            }
            shared_file = runtime / 'ai-node-shared.json'
            shared_file.write_text(json.dumps(shared), encoding='utf-8')
            local_shared = dict(env, HOROSA_TEST_EXPECTED_PASSWORD=shared['HOROSA_AI_DATABASE_PASSWORD'],
                                HOROSA_TEST_EXPECTED_URL=shared['HOROSA_AI_DATABASE_URL'])
            started_shared = subprocess.run([POWERSHELL, '-NoProfile', '-NonInteractive', '-File', str(scripts / 'start-ai-node.ps1'),
                                             '-SkipBuild', '-NodeExecutable', str(node)], capture_output=True, text=True, timeout=20, env=local_shared)
            self.assertEqual(started_shared.returncode, 0, started_shared.stdout + started_shared.stderr)
            observed_shared = json.loads((root / 'observed.json').read_text(encoding='utf-8-sig'))
            self.assertTrue(observed_shared['privateOk']); self.assertTrue(observed_shared['channelOk'])
            self.assertNotIn(shared['HOROSA_AI_DATABASE_PASSWORD'], started_shared.stdout + started_shared.stderr)
            (root / 'observed.json').unlink()
            for bad in (dict(shared, HOROSA_AI_INTERNAL_SECRET='short'), dict(shared, EXTRA='unexpected'),
                        {key: value for key, value in shared.items() if key != 'HOROSA_AI_INTERNAL_PORT'}):
                shared_file.write_text(json.dumps(bad), encoding='utf-8')
                rejected = subprocess.run([POWERSHELL, '-NoProfile', '-NonInteractive', '-File', str(scripts / 'start-ai-node.ps1'),
                                           '-SkipBuild', '-NodeExecutable', str(node)], capture_output=True, text=True, timeout=20,
                                          env=dict(local_shared, HOROSA_TEST_EXISTING='1'))
                self.assertNotEqual(rejected.returncode, 0)
                self.assertFalse((root / 'stopped.txt').exists()); self.assertFalse((root / 'observed.json').exists())
                self.assertNotIn(shared['HOROSA_AI_DATABASE_PASSWORD'], rejected.stdout + rejected.stderr)
            shared_file.write_text(json.dumps(shared), encoding='utf-8')
            conflict = dict(local_shared, HOROSA_AI_DATABASE_URL='postgresql://127.0.0.1:55432/horosa_ai', HOROSA_TEST_EXISTING='1')
            rejected = subprocess.run([POWERSHELL, '-NoProfile', '-NonInteractive', '-File', str(scripts / 'start-ai-node.ps1'),
                                       '-SkipBuild', '-NodeExecutable', str(node)], capture_output=True, text=True, timeout=20, env=conflict)
            self.assertNotEqual(rejected.returncode, 0)
            self.assertFalse((root / 'stopped.txt').exists()); self.assertFalse((root / 'observed.json').exists())
            shared_file.unlink()
            invalid_ca = root / 'invalid-ca.pem'
            invalid_ca.write_text('not a certificate', encoding='utf-8')
            for overrides in (
                {'HOROSA_AI_HISTORY_JDBC_URL': 'jdbc:postgresql://db.example.test/chat?sslmode=disable'},
                {'HOROSA_AI_HISTORY_JDBC_URL': 'jdbc:postgresql://user:password@db.example.test/chat'},
                {'HOROSA_AI_HISTORY_JDBC_URL': 'jdbc:postgresql://db.example.test/chat/extra'},
                {'HOROSA_AI_DATABASE_CA_FILE': str(invalid_ca)},
            ):
                with self.subTest(overrides=list(overrides)):
                    invalid = dict(cloud, **overrides, HOROSA_TEST_EXISTING='1')
                    rejected = subprocess.run([POWERSHELL, '-NoProfile', '-NonInteractive', '-File', str(scripts / 'start-ai-node.ps1'),
                                               '-SkipBuild', '-NodeExecutable', str(node)], capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=20, env=invalid)
                    self.assertNotEqual(rejected.returncode, 0)
                    self.assertFalse((root / 'stopped.txt').exists())
                    self.assertFalse((root / 'observed.json').exists())
                    self.assertNotIn('synthetic_cloud_password', rejected.stdout + rejected.stderr)
            stopped = subprocess.run([POWERSHELL, '-NoProfile', '-NonInteractive', '-File', str(scripts / 'stop-ai-node.ps1')],
                                     capture_output=True, text=True, timeout=20, env=env)
            self.assertEqual(stopped.returncode, 0, stopped.stdout + stopped.stderr)
            self.assertEqual(Path((root / 'stopped.txt').read_text()), data / 'owned-ai-node.json')
            self.assertEqual((data / 'owned-processes.json').read_text(), '{"other":"preserve"}')


if __name__ == '__main__': unittest.main()
