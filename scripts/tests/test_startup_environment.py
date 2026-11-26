"""Run the real startup script with isolated, short-lived external children.

Only service/OS boundaries are redirected; Python preparation and native CMD
build equivalents actually execute and observe their inherited environment.
No project service, build, provider or emulator is operated by these tests.
"""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

SCRIPTS = Path(__file__).resolve().parents[1]
POWERSHELL = shutil.which('pwsh') or 'powershell'
AI_VALUES = {
    'HOROSA_AI_BASE_URL': 'https://fixture.example/v1',
    'HOROSA_AI_API_KEY': 'synthetic-startup-key',
    'HOROSA_AI_MODEL': 'synthetic-startup-model',
    'HOROSA_AI_PROVIDER_LABEL': 'Synthetic startup fixture',
    'HOROSA_AI_ALLOW_LOOPBACK_HTTP': 'false',
    'HOROSA_AI_TOKEN_LIMIT_FIELD': 'max_completion_tokens',
}


def quote(value):
    return "'" + str(value).replace("'", "''") + "'"


class StartupEnvironmentTests(unittest.TestCase):
    def run_startup(self, switches=(), fail_phase=None, ambient=None, guard=False, replace_old=False):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp).resolve()
            base = Path(tempfile.gettempdir()).resolve()
            self.assertTrue(root.is_relative_to(base) and root != base and not root.is_symlink())
            scripts = root / 'scripts'
            scripts.mkdir()
            for name in ('start-local.ps1',):
                shutil.copyfile(SCRIPTS / name, scripts / name)
            data = root / '.data'
            data.mkdir()
            snapshot = root / '.runtime/core' / ('a' * 64)
            (snapshot / 'python').mkdir(parents=True)
            (root / '.runtime/active-core.json').write_text(
                json.dumps({'fingerprint': 'a' * 64}), encoding='utf-8')
            java_home = root / 'fixture-jdk'
            (java_home / 'bin').mkdir(parents=True)
            (java_home / 'bin/java.exe').touch()
            observer = scripts / 'observer.py'
            observer.write_text(f'''import json, os, pathlib, sys
phase = sys.argv[1]
expected = {AI_VALUES!r}
record = {{'phase': phase,
          'invocation': sys.argv[2:],
          'launchArguments': json.loads(os.environ.get('HOROSA_TEST_LAUNCH_ARGUMENTS', '[]')),
          'supervised': os.environ.get('HOROSA_TEST_SUPERVISOR') == {str(sys.executable)!r},
          'aiPresent': [name in os.environ for name in expected],
          'apiValuesMatch': [os.environ.get(name) == value for name, value in expected.items()],
          'apiTarget': os.environ.get('HOROSA_API_TARGET'),
          'unrelatedPreserved': os.environ.get('HOROSA_TEST_UNRELATED') == 'keep-unrelated'}}
pathlib.Path({str(data)!r}, phase + '.json').write_text(json.dumps(record), encoding='utf-8')
if os.environ.get('HOROSA_TEST_FAIL_PHASE') == phase:
    sys.exit(11)
if phase == 'prepare':
    pathlib.Path({str(data)!r}, 'core-private.json').write_text(json.dumps({{'signatureKey': 'synthetic-core-key'}}))
    pathlib.Path({str(data)!r}, 'admin-access.json').write_text(json.dumps({{'email': 'synthetic@example.test', 'password': 'synthetic-admin-password'}}))
''', encoding='utf-8')
            for name, phase in (('import-core.py', 'import'), ('prepare-local-config.py', 'prepare')):
                (scripts / name).write_text(
                    f'import runpy, sys\nsys.argv = [sys.argv[0], {phase!r}]\n'
                    f'runpy.run_path({str(observer)!r}, run_name="__main__")\n', encoding='utf-8')
            # Keep the real service helper; replace only executables with child observers.
            (scripts / 'local-processes.ps1').write_text(f'''
. {quote(SCRIPTS / 'local-processes.ps1')}
$script:startupOwnedLauncher = ${{function:Start-HorosaOwnedProcess}}
function Start-HorosaOwnedProcess {{
    param([string]$Workspace, [string]$Name, [string]$Executable,
          [string[]]$Arguments, [string]$WorkingDirectory, [hashtable]$Environment=@{{}}, [string]$Supervisor='', [int]$Port=0)
    $Environment['HOROSA_TEST_LAUNCH_ARGUMENTS'] = ConvertTo-Json -InputObject @($Arguments) -Compress
    $Environment['HOROSA_TEST_SUPERVISOR'] = $Supervisor
    & $script:startupOwnedLauncher -Workspace $Workspace -Name $Name -Executable {quote(sys.executable)} `
      -Arguments @('-X','utf8',{quote(observer)},$Name) -WorkingDirectory $Workspace -Environment $Environment
}}
function Wait-HorosaHttp {{ param([string]$Url, [int]$TimeoutSeconds) }}
function Wait-HorosaPortsReleased {{ param([int[]]$Ports, [int]$TimeoutSeconds=5) }}
''', encoding='utf-8')
            if guard:
                (data / 'owned-processes.json').write_text(json.dumps({
                    'workspace': str(root), 'processes': [
                        {'name': 'api', 'pid': 42, 'exe': str(java_home / 'bin/java.exe'),
                         'startedAt': '2026-10-02T00:00:00Z'}]}), encoding='utf-8')
            old = None
            if replace_old:
                old = subprocess.Popen([sys.executable, '-c', 'import time; time.sleep(45)',
                                        str(root / 'web/node_modules/vite/bin/vite.js')])
            parent = data / 'parent-observation.json'
            flags = ' '.join(switches)
            (root / 'run.ps1').write_text(f'''
$ErrorActionPreference='Stop'
function Get-NetTCPConnection {{ param($State,$LocalPort,$ErrorAction) }}
function Get-CimInstance {{ param($ClassName,$Filter,$ErrorAction)
    if ({'$true' if guard else '$false'}) {{ [pscustomobject]@{{ProcessId=42}} }}
    else {{ CimCmdlets\Get-CimInstance @PSBoundParameters }}
}}
function Get-Command {{ param($Name,$ErrorAction)
    if(@($Name | Where-Object {{ $_ -in @('pnpm.cmd','pnpm.ps1','pnpm') }}).Count) {{ return }}
    if($Name -in @('python','node')) {{ [pscustomobject]@{{Source={quote(sys.executable)}}} }}
    else {{ Microsoft.PowerShell.Core\Get-Command @PSBoundParameters }}
}}
$before=@{{}}
foreach($aiName in @({','.join(quote(k) for k in AI_VALUES)})) {{
    $before[$aiName]=[Environment]::GetEnvironmentVariable($aiName,'Process')
}}
$failed=$false
$failureMessage=''
if ({'$true' if replace_old else '$false'}) {{
    $old=Get-Process -Id {old.pid if old else 0}
    @{{workspace={quote(root)};processes=@(@{{name='web';pid=$old.Id;exe={quote(sys.executable)};startedAt=$old.StartTime.ToUniversalTime().ToString('o')}})}} |
      ConvertTo-Json -Depth 5 | Set-Content -LiteralPath {quote(data / 'owned-processes.json')} -Encoding utf8
}}
try {{ & {quote(scripts / 'start-local.ps1')} -JavaHome {quote(java_home)} {flags} }}
catch {{ $failed=$true; $failureMessage=$_.Exception.Message }}
$restored=@()
foreach($aiName in @({','.join(quote(k) for k in AI_VALUES)})) {{
    $restored += ([Environment]::GetEnvironmentVariable($aiName,'Process') -ceq $before[$aiName])
}}
@{{failed=$failed;failureMessage=$failureMessage;aiRestored=$restored;unrelatedPreserved=($env:HOROSA_TEST_UNRELATED -ceq 'keep-unrelated');oldExited=({'-not (Get-Process -Id ' + str(old.pid) + ' -ErrorAction SilentlyContinue)' if old else '$true'})}} |
    ConvertTo-Json | Set-Content -LiteralPath {quote(parent)} -Encoding utf8
''', encoding='utf-8')
            environment = {k: v for k, v in os.environ.items() if k not in AI_VALUES and k != 'HOROSA_API_TARGET'}
            environment.update(AI_VALUES if ambient is None else ambient)
            environment.update(HOROSA_TEST_UNRELATED='keep-unrelated',
                               HOROSA_TEST_FAIL_PHASE=fail_phase or '')
            try:
                result = subprocess.run([POWERSHELL, '-NoProfile', '-File', str(root / 'run.ps1')],
                                        capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=30, env=environment)
            finally:
                if old:
                    if old.poll() is None:
                        old.terminate()
                    old.wait(timeout=5)
            self.assertEqual(result.returncode, 0, 'startup harness failed')
            self.assertTrue(parent.exists(), 'caller observations missing')
            # Read only observer JSON after short-lived service children exit.
            children = {p.stem: json.loads(p.read_text(encoding='utf-8'))
                        for p in data.glob('*.json') if p.stem in
                        ('import', 'prepare', 'maven', 'npm', 'core-python', 'core-java', 'api', 'web')}
            return json.loads(parent.read_text(encoding='utf-8-sig')), children

    def assert_boundary(self, parent, children, expected_phases, failed=False, api=False):
        self.assertEqual(parent['failed'], failed, parent.get('failureMessage', ''))
        self.assertEqual(parent['aiRestored'], [True] * 6)
        self.assertTrue(parent['unrelatedPreserved'])
        self.assertEqual(set(children), set(expected_phases))
        for phase, child in children.items():
            self.assertTrue(child['unrelatedPreserved'], phase)
            if phase in ('core-python', 'core-java', 'api', 'web'):
                self.assertTrue(child['supervised'], phase)
            if phase == 'api':
                self.assertTrue(api)
                self.assertEqual(child['aiPresent'], [True] * 6)
                self.assertEqual(child['apiValuesMatch'], [True] * 6)
            else:
                self.assertEqual(child['aiPresent'], [False] * 6, phase)

    def test_default_start_rejects_retired_stack_before_starting_children(self):
        parent, children = self.run_startup()
        self.assertTrue(parent['failed'])
        self.assertEqual(children, {})
        self.assertEqual(parent['aiRestored'], [True] * 6)

    def test_core_only_sanitizes_children_without_provider_configuration(self):
        partial = {'HOROSA_AI_API_KEY': 'synthetic-startup-key',
                   'HOROSA_AI_PROVIDER_LABEL': 'Synthetic startup fixture'}
        self.assert_boundary(*self.run_startup(switches=('-CoreOnly',), ambient=partial),
                             ('import', 'prepare', 'core-python', 'core-java'))

    def test_core_only_failure_restores_present_and_absent_values(self):
        partial = {'HOROSA_AI_API_KEY': 'synthetic-startup-key'}
        self.assert_boundary(*self.run_startup(switches=('-CoreOnly',), fail_phase='prepare', ambient=partial),
                             ('import', 'prepare'), failed=True)

    def test_running_service_guard_prevents_children_and_restores_caller(self):
        self.assert_boundary(*self.run_startup(switches=('-CoreOnly',), guard=True), (), failed=True)

    def test_core_only_replaces_a_matching_owned_service(self):
        parent, children = self.run_startup(switches=('-CoreOnly',), replace_old=True)
        self.assert_boundary(parent, children, ('import', 'prepare', 'core-python', 'core-java'))
        self.assertTrue(parent['oldExited'], 'previous owned service was not stopped')


if __name__ == '__main__':
    unittest.main()
