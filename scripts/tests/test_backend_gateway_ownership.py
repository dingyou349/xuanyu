"""The gateway may stop only the supervisor it owns for this workspace."""
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / 'backend-gateway-lifecycle.ps1'
POWERSHELL = shutil.which('pwsh') or 'powershell'


class GatewayOwnershipTests(unittest.TestCase):
    def verify(self, changes='', expected=True):
        self.assertTrue(SCRIPT.is_file(), 'Gateway lifecycle helper is missing')
        script = str(SCRIPT).replace("'", "''")
        code = f"""
          $ErrorActionPreference='Stop'; . '{script}'
          $workspace='C:\\work\\horosa-mobile'
          $event='Global\\HorosaOwned-0123456789abcdef0123456789abcdef-stop'
          $record=[pscustomobject]@{{name='backend-gateway';pid=741;exe='C:\\tools\\python.exe';startedAt='2026-11-08T12:00:00Z';stopEvent=$event;port=8092}}
          $live=[pscustomobject]@{{ProcessId=741;ExecutablePath='C:\\tools\\python.exe';CreationDate=[datetime]'2026-11-08T12:00:00Z';CommandLine="python C:\\work\\horosa-mobile\\scripts\\run-owned.py $event -- node C:\\work\\horosa-mobile\\backend\\gateway\\main.mjs"}}
          {changes}
          if ((Test-ProcessOwnership $record $live $workspace) -eq ${str(expected).lower()}) {{ exit 0 }} else {{ exit 9 }}
        """
        result = subprocess.run([POWERSHELL, '-NoProfile', '-NonInteractive', '-Command', code], capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_matching_supervisor(self): self.verify()
    def test_changed_pid(self): self.verify('$live.ProcessId=742', False)
    def test_reused_pid(self): self.verify("$live.CreationDate=([datetime]'2026-11-08T12:00:00Z').AddSeconds(1)", False)
    def test_changed_executable(self): self.verify("$live.ExecutablePath='C:\\other\\python.exe'", False)
    def test_other_workspace(self): self.verify("$live.CommandLine=$live.CommandLine.Replace('C:\\work\\horosa-mobile','C:\\work\\other')", False)
    def test_other_script(self): self.verify("$live.CommandLine=$live.CommandLine.Replace('backend\\gateway\\main.mjs','web\\server.js')", False)
    def test_other_stop_event(self): self.verify("$live.CommandLine=$live.CommandLine.Replace($event,'not-owned')", False)
    def test_other_service_record(self): self.verify("$record.name='web'", False)

    def test_standalone_start_and_stop_use_only_the_gateway_ledger(self):
        with tempfile.TemporaryDirectory(prefix='horosa-gateway-') as temp:
            root = Path(temp).resolve()
            self.assertTrue(root.is_relative_to(Path(tempfile.gettempdir()).resolve()) and not root.is_symlink())
            scripts = root / 'scripts'; scripts.mkdir()
            for name in ('start-backend-gateway.ps1', 'stop-backend-gateway.ps1', 'backend-gateway-lifecycle.ps1'):
                shutil.copyfile(SCRIPT.parent / name, scripts / name)
            data = root / '.data'; data.mkdir()
            previous = data / 'owned-processes.json'; previous.write_text('{"other":"preserve"}', encoding='utf-8')
            entry = root / 'backend/gateway/main.mjs'; entry.parent.mkdir(parents=True); entry.touch()
            (scripts / 'local-processes.ps1').write_text(r'''
function Enter-HorosaLocalLock { param($Workspace) return 'lock' }
function Exit-HorosaLocalLock { param($Mutex) }
function Get-HorosaProcessRecords { param($Workspace) return @() }
function Wait-HorosaPortsReleased { param($Ports, $TimeoutSeconds) }
function Wait-HorosaHttp { param($Url, $TimeoutSeconds) }
function Complete-HorosaLocalHandoffs { }
function Close-HorosaLocalHandoffs { }
function Stop-HorosaOwnedProcesses { param($Workspace)
  [IO.File]::WriteAllText((Join-Path $Workspace 'stopped.txt'), (Get-HorosaStatePath $Workspace)) }
function Start-HorosaOwnedProcess { param($Workspace, $Name, $Executable, $Arguments, $WorkingDirectory, $Environment, $Supervisor, $Port)
  @{ ledger=(Get-HorosaStatePath $Workspace); name=$Name; port=$Port; runtimePort=$Environment.HOROSA_GATEWAY_PORT;
     entry=$Arguments[0] } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $Workspace 'observed.json') -Encoding utf8
  return @{ pid=1 }
}
function Get-NetTCPConnection { param($State,$LocalPort,$ErrorAction)
  [pscustomobject]@{LocalAddress='127.0.0.1';OwningProcess=2} }
function Get-CimInstance { param($Filter,$ErrorAction,$ClassName)
  [pscustomobject]@{ParentProcessId=1;ExecutablePath=(Get-Command node.exe -CommandType Application | Select-Object -First 1).Source;
    CommandLine=(Join-Path $workspace 'backend\gateway\main.mjs')} }
''', encoding='utf-8')
            started = subprocess.run([POWERSHELL, '-NoProfile', '-NonInteractive', '-File', str(scripts / 'start-backend-gateway.ps1'), '-Port', '18431'],
                                     capture_output=True, text=True, timeout=20)
            self.assertEqual(started.returncode, 0, started.stdout + started.stderr)
            import json
            observed = json.loads((root / 'observed.json').read_text(encoding='utf-8-sig'))
            self.assertEqual(Path(observed['ledger']), data / 'owned-backend-gateway.json')
            self.assertEqual((observed['name'], observed['port'], observed['runtimePort']), ('backend-gateway', 18431, '18431'))
            self.assertEqual(Path(observed['entry']), entry)
            stopped = subprocess.run([POWERSHELL, '-NoProfile', '-NonInteractive', '-File', str(scripts / 'stop-backend-gateway.ps1')],
                                     capture_output=True, text=True, timeout=20)
            self.assertEqual(stopped.returncode, 0, stopped.stdout + stopped.stderr)
            self.assertEqual(Path((root / 'stopped.txt').read_text()), data / 'owned-backend-gateway.json')
            self.assertEqual(previous.read_text(), '{"other":"preserve"}')


if __name__ == '__main__': unittest.main()
