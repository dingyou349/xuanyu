"""Exercise private environment isolation using short-lived synthetic children."""
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "local-processes.ps1"
POWERSHELL = shutil.which("pwsh") or "powershell"

def quote(value):
    return "'" + str(value).replace("'", "''") + "'"

class ChildEnvironmentTests(unittest.TestCase):
    def run_shell(self, code):
        result = subprocess.run([POWERSHELL, "-NoProfile", "-NonInteractive", "-Command", code],
                                capture_output=True, text=True, timeout=20)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_only_api_child_receives_private_overrides_and_parent_values_survive(self):
        with tempfile.TemporaryDirectory() as temp:
            workspace = Path(temp).resolve()
            base = Path(tempfile.gettempdir()).resolve()
            self.assertTrue(workspace.is_relative_to(base) and workspace != base and not workspace.is_symlink())
            (workspace / "scripts").mkdir()
            shutil.copyfile(SCRIPT.parent / "run-owned.py", workspace / "scripts/run-owned.py")
            child = workspace / "child.py"
            child.write_text("""import json, os, pathlib, sys, time
keys = ('XUANYU_CORE_SIGNATURE_KEY', 'XUANYU_ADMIN_PASSWORD', 'XUANYU_AI_API_KEY', 'XUANYU_AI_BASE_URL', 'XUANYU_AI_MODEL', 'XUANYU_AI_PROVIDER_LABEL', 'XUANYU_AI_ALLOW_LOOPBACK_HTTP', 'XUANYU_AI_ALLOWED_HTTP_BASE_URL', 'XUANYU_AI_TOKEN_LIMIT_FIELD', 'XUANYU_AI_HISTORY_JDBC_URL', 'XUANYU_AI_HISTORY_USERNAME', 'XUANYU_AI_HISTORY_PASSWORD', 'XUANYU_AI_DATABASE_URL', 'XUANYU_AI_DATABASE_USER', 'XUANYU_AI_DATABASE_PASSWORD', 'XUANYU_JWT_SECRET', 'XUANYU_AI_INTERNAL_PORT', 'XUANYU_AI_INTERNAL_SECRET', 'XUANYU_AI_POLICY_HMAC_SECRET')
expected = ('api-core-fixture', 'api-admin-fixture', 'api-ai-fixture', 'https://api.example.test/v1', 'api-model-fixture', 'API fixture', 'false', 'http://api.example.test/v1', 'max_completion_tokens', 'jdbc:postgresql://fixture/chat', 'fixture-user', 'fixture-password', 'postgresql://fixture/chat', 'fixture-user', 'fixture-password', 'api-jwt-fixture', '18097', 'api-channel-fixture', 'api-policy-fixture')
result = {'hasPrivate': [k in os.environ for k in keys],
          'apiValues': [os.environ.get(k) == v for k, v in zip(keys, expected)],
          'unrelated': os.environ.get('XUANYU_ENV_TEST_OTHER') == 'keep-fixture'}
pathlib.Path(sys.argv[1]).write_text(json.dumps(result))
print('child-' + sys.argv[2], flush=True)
print('stderr-' + sys.argv[2], file=sys.stderr, flush=True)
time.sleep(1)
""", encoding="utf-8")
            parent = workspace / "parent.json"
            self.run_shell(f"""
                $ErrorActionPreference = 'Stop'
                . {quote(SCRIPT)}
                $env:XUANYU_CORE_SIGNATURE_KEY = 'parent-core-fixture'
                $env:XUANYU_ADMIN_PASSWORD = 'parent-admin-fixture'
                $env:XUANYU_AI_API_KEY = 'parent-ai-fixture'
                $env:XUANYU_AI_BASE_URL = 'https://parent.example.test/v1'
                $env:XUANYU_AI_MODEL = 'parent-model-fixture'
                $env:XUANYU_AI_PROVIDER_LABEL = 'Parent fixture'
                $env:XUANYU_AI_ALLOW_LOOPBACK_HTTP = 'true'
                $env:XUANYU_AI_ALLOWED_HTTP_BASE_URL = 'http://parent.example.test/v1'
                $env:XUANYU_AI_TOKEN_LIMIT_FIELD = 'max_tokens'
                $env:XUANYU_AI_HISTORY_JDBC_URL = 'jdbc:postgresql://parent/chat'
                $env:XUANYU_AI_HISTORY_USERNAME = 'parent-user'
                $env:XUANYU_AI_HISTORY_PASSWORD = 'parent-password'
                $env:XUANYU_AI_DATABASE_URL = 'postgresql://parent/chat'
                $env:XUANYU_AI_DATABASE_USER = 'parent-user'
                $env:XUANYU_AI_DATABASE_PASSWORD = 'parent-password'
                $env:XUANYU_JWT_SECRET = 'parent-jwt-fixture'
                $env:XUANYU_AI_INTERNAL_PORT = '18098'
                $env:XUANYU_AI_INTERNAL_SECRET = 'parent-channel-fixture'
                $env:XUANYU_AI_POLICY_HMAC_SECRET = 'parent-policy-fixture'
                $env:XUANYU_ENV_TEST_OTHER = 'keep-fixture'
                $apiEnv = @{{XUANYU_CORE_SIGNATURE_KEY='api-core-fixture'; XUANYU_ADMIN_PASSWORD='api-admin-fixture'; XUANYU_AI_API_KEY='api-ai-fixture'; XUANYU_AI_BASE_URL='https://api.example.test/v1'; XUANYU_AI_MODEL='api-model-fixture'; XUANYU_AI_PROVIDER_LABEL='API fixture'; XUANYU_AI_ALLOW_LOOPBACK_HTTP='false'; XUANYU_AI_TOKEN_LIMIT_FIELD='max_completion_tokens'}}
                $apiEnv.XUANYU_AI_ALLOWED_HTTP_BASE_URL='http://api.example.test/v1'
                $apiEnv.XUANYU_AI_HISTORY_JDBC_URL='jdbc:postgresql://fixture/chat'; $apiEnv.XUANYU_AI_HISTORY_USERNAME='fixture-user'; $apiEnv.XUANYU_AI_HISTORY_PASSWORD='fixture-password'
                $apiEnv.XUANYU_AI_DATABASE_URL='postgresql://fixture/chat'; $apiEnv.XUANYU_AI_DATABASE_USER='fixture-user'; $apiEnv.XUANYU_AI_DATABASE_PASSWORD='fixture-password'; $apiEnv.XUANYU_JWT_SECRET='api-jwt-fixture'
                $apiEnv.XUANYU_AI_INTERNAL_PORT='18097'; $apiEnv.XUANYU_AI_INTERNAL_SECRET='api-channel-fixture'; $apiEnv.XUANYU_AI_POLICY_HMAC_SECRET='api-policy-fixture'
                $aiBefore = @{{}}
                foreach ($aiName in @('XUANYU_AI_API_KEY','XUANYU_AI_BASE_URL','XUANYU_AI_MODEL','XUANYU_AI_PROVIDER_LABEL','XUANYU_AI_ALLOW_LOOPBACK_HTTP','XUANYU_AI_ALLOWED_HTTP_BASE_URL','XUANYU_AI_TOKEN_LIMIT_FIELD')) {{ $aiBefore[$aiName]=[Environment]::GetEnvironmentVariable($aiName,'Process') }}
                $returnedNames = @()
                foreach ($childName in @('api', 'web', 'core-python')) {{
                    $overrides = if ($childName -eq 'api') {{ $apiEnv }} else {{ @{{}} }}
                    $output = Join-Path {quote(workspace)} ($childName + '.json')
                    $record = Start-XuanyuOwnedProcess -Workspace {quote(workspace)} -Name $childName -Executable {quote(sys.executable)} -Arguments @({quote(child)},$output,$childName) -WorkingDirectory {quote(workspace)} -Environment $overrides -Supervisor {quote(sys.executable)}
                    $returnedNames += $record.name
                }}
                $aiRestored = @($aiBefore.Keys | ForEach-Object {{ [Environment]::GetEnvironmentVariable($_,'Process') -ceq $aiBefore[$_] }})
                @{{coreRestored=($env:XUANYU_CORE_SIGNATURE_KEY -eq 'parent-core-fixture'); adminRestored=($env:XUANYU_ADMIN_PASSWORD -eq 'parent-admin-fixture'); aiRestored=$aiRestored; unrelated=($env:XUANYU_ENV_TEST_OTHER -eq 'keep-fixture'); returnedNames=$returnedNames}} | ConvertTo-Json | Set-Content -LiteralPath {quote(parent)}
                Start-Sleep -Seconds 2
            """)
            self.assertEqual(json.loads(parent.read_text(encoding="utf-8-sig")),
                             {"coreRestored": True, "adminRestored": True, "aiRestored": [True] * 7, "unrelated": True,
                              "returnedNames": ["api", "web", "core-python"]})
            records = json.loads((workspace / ".data/owned-processes.json").read_text(encoding="utf-8-sig"))["processes"]
            self.assertEqual([record["name"] for record in records], ["api", "web", "core-python"])
            for name in ("api", "web", "core-python"):
                logs = workspace / ".data/logs"
                self.assertEqual((logs / f"{name}.out.log").read_text().strip(), f"child-{name}")
                self.assertEqual((logs / f"{name}.err.log").read_text().strip(), f"stderr-{name}")
            api = json.loads((workspace / "api.json").read_text())
            self.assertEqual(api, {"hasPrivate": [True] * 19, "apiValues": [True] * 19, "unrelated": True})
            for name in ("web", "core-python"):
                self.assertEqual(json.loads((workspace / f"{name}.json").read_text()),
                                 {"hasPrivate": [False] * 19, "apiValues": [False] * 19, "unrelated": True})

    def test_failed_launch_restores_existing_parent_environment(self):
        with tempfile.TemporaryDirectory() as temp:
            workspace = Path(temp).resolve()
            base = Path(tempfile.gettempdir()).resolve()
            self.assertTrue(workspace.is_relative_to(base) and workspace != base and not workspace.is_symlink())
            self.run_shell(f"""
                $ErrorActionPreference = 'Stop'
                . {quote(SCRIPT)}
                $env:XUANYU_CORE_SIGNATURE_KEY = 'parent-core-fixture'
                $env:XUANYU_ADMIN_PASSWORD = 'parent-admin-fixture'
                $env:XUANYU_AI_API_KEY = 'parent-ai-fixture'
                $env:XUANYU_AI_BASE_URL = 'https://parent.example.test/v1'
                $env:XUANYU_AI_MODEL = 'parent-model-fixture'
                $env:XUANYU_AI_PROVIDER_LABEL = 'Parent fixture'
                $env:XUANYU_AI_ALLOW_LOOPBACK_HTTP = 'true'
                $env:XUANYU_AI_TOKEN_LIMIT_FIELD = 'max_tokens'
                $privateBefore = @{{}}
                foreach ($privateName in @('XUANYU_CORE_SIGNATURE_KEY','XUANYU_ADMIN_PASSWORD','XUANYU_AI_API_KEY','XUANYU_AI_BASE_URL','XUANYU_AI_MODEL','XUANYU_AI_PROVIDER_LABEL','XUANYU_AI_ALLOW_LOOPBACK_HTTP','XUANYU_AI_TOKEN_LIMIT_FIELD')) {{ $privateBefore[$privateName]=[Environment]::GetEnvironmentVariable($privateName,'Process') }}
                $failed = $false
                try {{
                    $null = Start-XuanyuOwnedProcess -Workspace {quote(temp)} -Name 'api' -Executable {quote(Path(temp) / 'missing.exe')} -Arguments @('fixture') -WorkingDirectory {quote(temp)} -Environment @{{XUANYU_CORE_SIGNATURE_KEY='api-core-fixture';XUANYU_ADMIN_PASSWORD='api-admin-fixture';XUANYU_AI_API_KEY='api-ai-fixture';XUANYU_AI_BASE_URL='https://api.example.test/v1';XUANYU_AI_MODEL='api-model-fixture';XUANYU_AI_PROVIDER_LABEL='API fixture';XUANYU_AI_ALLOW_LOOPBACK_HTTP='false';XUANYU_AI_TOKEN_LIMIT_FIELD='max_completion_tokens'}}
                }} catch {{ $failed = $true }}
                if (-not $failed) {{ throw 'expected launch failure' }}
                foreach ($privateName in $privateBefore.Keys) {{
                    if ([Environment]::GetEnvironmentVariable($privateName,'Process') -cne $privateBefore[$privateName]) {{ throw 'parent environment restoration failed' }}
                }}
            """)

if __name__ == "__main__":
    unittest.main()
