"""Validate local AI configuration with actual PowerShell calls, never a live provider."""
import json
import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / 'ai-config.ps1'
HISTORY_SCRIPT = Path(__file__).resolve().parents[1] / 'ai-history-config.ps1'
POWERSHELL = shutil.which('pwsh') or 'powershell'
AI_NAMES = ('HOROSA_AI_BASE_URL', 'HOROSA_AI_API_KEY', 'HOROSA_AI_MODEL',
            'HOROSA_AI_PROVIDER_LABEL', 'HOROSA_AI_ALLOW_LOOPBACK_HTTP', 'HOROSA_AI_ALLOWED_HTTP_BASE_URL', 'HOROSA_AI_TOKEN_LIMIT_FIELD')
VALID = {'baseUrl': 'https://provider.example/v1', 'apiKey': 'file-fixture-key',
         'model': 'fixture-model', 'providerLabel': 'Fixture Cloud', 'allowLoopbackHttp': False}


def quote(value):
    return "'" + str(value).replace("'", "''") + "'"


class AiConfigurationTests(unittest.TestCase):
    def evaluate(self, config=None, ambient=None, assertion='', raw=None, env_file=None):
        with tempfile.TemporaryDirectory() as temp:
            workspace = Path(temp)
            folder = workspace / '.data'
            folder.mkdir()
            if raw is not None:
                (folder / 'ai-provider.json').write_text(raw, encoding='utf-8')
            elif config is not None:
                (folder / 'ai-provider.json').write_text(json.dumps(config), encoding='utf-8')
            if env_file is not None:
                (folder / 'ai-provider.env').write_text(env_file, encoding='utf-8')
            environment = {k: v for k, v in os.environ.items() if k not in AI_NAMES}
            environment.update(ambient or {})
            code = f"""
                [Console]::OutputEncoding = [Text.UTF8Encoding]::new()
                $ErrorActionPreference = 'Stop'
                . {quote(SCRIPT)}
                $result = Get-HorosaAiEnvironment -Workspace {quote(workspace)}
                {assertion}
            """
            return subprocess.run([POWERSHELL, '-NoProfile', '-NonInteractive', '-Command', code],
                                  capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=20, env=environment)

    def assert_success(self, result):
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(result.stdout.strip(), 'OK')

    def assert_rejected(self, result):
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('AI_CONFIG_INVALID', result.stdout + result.stderr)
        self.assertNotIn('file-fixture-key', result.stdout + result.stderr)
        self.assertNotIn('ambient-fixture-key', result.stdout + result.stderr)

    def test_missing_configuration_stays_unconfigured(self):
        self.assert_success(self.evaluate(assertion="if ($result.Count -ne 0) { throw 'expected empty configuration' }; 'OK'"))

    def test_empty_env_template_does_not_enable_provider(self):
        self.assert_success(self.evaluate(env_file='# local settings\nHOROSA_AI_BASE_URL=\nHOROSA_AI_API_KEY=\nHOROSA_AI_MODEL=\n',
            assertion="if ($result.Count -ne 0) { throw 'expected empty configuration' }; 'OK'"))

    def test_env_file_is_literal_and_overrides_json_but_not_process_environment(self):
        text = ('HOROSA_AI_BASE_URL=https://env.example/v1\nHOROSA_AI_API_KEY=literal$fixture#key\n'
                'HOROSA_AI_MODEL=file-model\n')
        self.assert_success(self.evaluate(VALID, {'HOROSA_AI_MODEL': 'ambient-model'}, env_file=text, assertion="""
            if ($result.HOROSA_AI_BASE_URL -cne 'https://env.example/v1' -or
                $result.HOROSA_AI_API_KEY -cne 'literal$fixture#key' -or
                $result.HOROSA_AI_MODEL -cne 'ambient-model') { throw 'wrong env precedence' }
            'OK'
        """))

    def test_env_file_rejects_partial_duplicate_unknown_and_shell_commands(self):
        for content in ('HOROSA_AI_API_KEY=file-fixture-key\n',
                        'HOROSA_AI_MODEL=a\nHOROSA_AI_MODEL=b\n',
                        'UNRELATED=anything\n', '$(Write-Output file-fixture-key)\n'):
            with self.subTest(content=content.split('=')[0]):
                self.assert_rejected(self.evaluate(env_file=content))

    def test_optional_environment_flag_alone_does_not_enable_provider(self):
        self.assert_success(self.evaluate(ambient={'HOROSA_AI_ALLOW_LOOPBACK_HTTP': 'false'},
            assertion="if ($result.Count -ne 0) { throw 'expected empty configuration' }; 'OK'"))

    def test_https_file_yields_api_only_environment(self):
        self.assert_success(self.evaluate(VALID, assertion="""
            if ($result.Count -ne 6 -or $result.HOROSA_AI_BASE_URL -ne 'https://provider.example/v1' -or $result.HOROSA_AI_API_KEY -ne 'file-fixture-key' -or $result.HOROSA_AI_MODEL -ne 'fixture-model' -or $result.HOROSA_AI_PROVIDER_LABEL -ne 'Fixture Cloud' -or $result.HOROSA_AI_ALLOW_LOOPBACK_HTTP -ne 'false') { throw 'wrong fields' }
            'OK'
        """))

    def test_explicit_environment_overrides_file(self):
        self.assert_success(self.evaluate(VALID,
            {'HOROSA_AI_API_KEY': 'ambient-fixture-key', 'HOROSA_AI_MODEL': 'ambient-model'}, assertion="""
            if ($result.HOROSA_AI_API_KEY -ne 'ambient-fixture-key' -or $result.HOROSA_AI_MODEL -ne 'ambient-model' -or $result.HOROSA_AI_BASE_URL -ne 'https://provider.example/v1') { throw 'wrong precedence' }
            'OK'
        """))

    def test_capture_preserves_all_ambient_fields_for_caller_restoration(self):
        ambient = {
            'HOROSA_AI_BASE_URL': 'https://provider.example/v1',
            'HOROSA_AI_API_KEY': 'ambient-fixture-key',
            'HOROSA_AI_MODEL': 'ambient-model',
            'HOROSA_AI_PROVIDER_LABEL': 'Ambient fixture',
            'HOROSA_AI_ALLOW_LOOPBACK_HTTP': 'false',
            'HOROSA_AI_TOKEN_LIMIT_FIELD': 'max_completion_tokens',
        }
        checks = ';'.join(
            f"if ([Environment]::GetEnvironmentVariable('{name}','Process') -cne '{value}' -or $result.{name} -cne '{value}') {{ throw 'capture changed a provider field' }}"
            for name, value in ambient.items())
        self.assert_success(self.evaluate(VALID, ambient, assertion=checks + ";'OK'"))

    def test_token_limit_field_defaults_and_both_supported_names(self):
        self.assert_success(self.evaluate(VALID, assertion="""
            if ($result.HOROSA_AI_TOKEN_LIMIT_FIELD -ne 'max_tokens') { throw 'wrong compatibility default' }
            'OK'
        """))
        for field in ('max_tokens', 'max_completion_tokens'):
            with self.subTest(field=field):
                self.assert_success(self.evaluate({**VALID, 'tokenLimitField': field}, assertion=f"""
                    if ($result.HOROSA_AI_TOKEN_LIMIT_FIELD -ne '{field}') {{ throw 'wrong configured limit field' }}
                    'OK'
                """))

    def test_token_limit_field_environment_precedence_and_invalid_values(self):
        self.assert_success(self.evaluate({**VALID, 'tokenLimitField': 'max_tokens'},
            {'HOROSA_AI_TOKEN_LIMIT_FIELD': 'max_completion_tokens'}, assertion="""
                if ($result.HOROSA_AI_TOKEN_LIMIT_FIELD -ne 'max_completion_tokens') { throw 'wrong limit field precedence' }
                'OK'
            """))
        for value in ('arbitrary', 'max_output_tokens', 2048):
            with self.subTest(value=value):
                self.assert_rejected(self.evaluate({**VALID, 'tokenLimitField': value}))

    def test_optional_token_limit_field_alone_does_not_enable_provider(self):
        self.assert_success(self.evaluate(ambient={'HOROSA_AI_TOKEN_LIMIT_FIELD': 'max_completion_tokens'},
            assertion="if ($result.Count -ne 0) { throw 'expected empty configuration' }; 'OK'"))

    def test_partial_and_unknown_fields_rejected(self):
        for config in ({'apiKey': 'file-fixture-key'}, {**VALID, 'endpoint': '/arbitrary'},
                       {**VALID, 'model': ''}, {**VALID, 'apiKey': 'line\nbreak'},
                       {**VALID, 'allowLoopbackHttp': 'false'}):
            with self.subTest(config=list(config)):
                self.assert_rejected(self.evaluate(config))

    def test_url_credentials_query_fragment_and_remote_http_rejected(self):
        for url in ('http://provider.example/v1', 'https://person:pass@provider.example/v1',
                    'https://provider.example/v1?key=file-fixture-key', 'https://provider.example/v1#extra',
                    'file:///tmp/provider', 'http://192.168.3.10/v1'):
            with self.subTest(url=url.split('?', 1)[0]):
                self.assert_rejected(self.evaluate({**VALID, 'baseUrl': url, 'allowLoopbackHttp': True}))

    def test_loopback_http_requires_explicit_development_flag(self):
        config = {**VALID, 'baseUrl': 'http://127.0.0.1:18080/v1'}
        self.assert_rejected(self.evaluate(config))
        self.assert_success(self.evaluate({**config, 'allowLoopbackHttp': True}, assertion="""
            if ($result.HOROSA_AI_ALLOW_LOOPBACK_HTTP -ne 'true') { throw 'missing explicit development opt-in' }
            'OK'
        """))

    def test_remote_http_requires_an_exact_explicit_base_url(self):
        config = {**VALID, 'baseUrl': 'http://provider.example:8080/v1'}
        self.assert_rejected(self.evaluate(config))
        self.assert_rejected(self.evaluate({**config, 'allowedHttpBaseUrl': 'http://other.example:8080/v1'}))
        self.assert_rejected(self.evaluate({**config, 'allowedHttpBaseUrl': 'http://provider.example:8080/other'}))
        self.assert_success(self.evaluate({**config, 'allowedHttpBaseUrl': 'http://provider.example:8080/v1'}, assertion="""
            if ($result.HOROSA_AI_ALLOWED_HTTP_BASE_URL -cne 'http://provider.example:8080/v1') { throw 'missing exact HTTP authorization' }
            'OK'
        """))

    def test_malformed_duplicate_and_oversize_file_rejected_without_disclosing_contents(self):
        for raw in ('{"apiKey":"file-fixture-key",',
                    json.dumps(VALID)[:-1] + ',"model":"other"}',
                    json.dumps({**VALID, 'apiKey': 'file-fixture-key' * 2000})):
            with self.subTest(size=len(raw)):
                self.assert_rejected(self.evaluate(raw=raw))

    def test_local_history_configuration_can_switch_to_an_explicit_cloud_database(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / '.runtime').mkdir()
            (root / '.runtime' / 'ai-postgres.env').write_text('HOROSA_AI_PG_PASSWORD=fixture-pg-password\nHOROSA_AI_PG_PORT=55432\n', encoding='utf-8')
            env = {k: v for k, v in os.environ.items() if not k.startswith('HOROSA_AI_HISTORY_')}
            script = f"""
                $ErrorActionPreference = 'Stop'
                . {quote(HISTORY_SCRIPT)}
                $local = Get-HorosaAiHistoryEnvironment -Workspace {quote(root)}
                if ($local.HOROSA_AI_HISTORY_JDBC_URL -ne 'jdbc:postgresql://127.0.0.1:55432/horosa_ai' -or
                    $local.HOROSA_AI_HISTORY_USERNAME -ne 'horosa_ai' -or $local.HOROSA_AI_HISTORY_PASSWORD -ne 'fixture-pg-password') {{ throw 'wrong local settings' }}
                $env:HOROSA_AI_HISTORY_JDBC_URL='jdbc:postgresql://cloud.example:5432/chat?sslmode=verify-full'
                $env:HOROSA_AI_HISTORY_USERNAME='cloud-user'; $env:HOROSA_AI_HISTORY_PASSWORD='cloud-password'
                $cloud = Get-HorosaAiHistoryEnvironment -Workspace {quote(root)}
                if ($cloud.HOROSA_AI_HISTORY_USERNAME -ne 'cloud-user' -or $cloud.HOROSA_AI_HISTORY_PASSWORD -ne 'cloud-password' -or
                    $cloud.HOROSA_AI_HISTORY_JDBC_URL -notlike '*cloud.example*') {{ throw 'wrong cloud settings' }}
                'OK'
            """
            result = subprocess.run([POWERSHELL, '-NoProfile', '-NonInteractive', '-Command', script],
                                    capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=20, env=env)
            self.assert_success(result)


if __name__ == '__main__':
    unittest.main()
