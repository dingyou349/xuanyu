"""Reject a release that advertises different versions across its packages."""
import json
from pathlib import Path
import re
import unittest
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[2]


class PackageVersionTests(unittest.TestCase):
    def test_harmony_proxy_permission_contains_all_required_url_fields(self):
        index = (ROOT / 'apps/harmony/entry/src/main/ets/pages/Index.ets').read_text(encoding='utf-8')
        permission = json.loads(re.search(r"permission: '([^']+)'", index).group(1))
        urls = permission['javascriptProxyPermission']['urlPermissionList']
        self.assertEqual(urls, [{'scheme': 'https', 'host': 'horosa.local', 'port': '', 'path': '/web/'}])
        self.assertIn("source.port === '-1' || source.port === '443'", index)

    def test_harmony_debug_inspection_is_bound_to_generated_build_mode(self):
        index = (ROOT / 'apps/harmony/entry/src/main/ets/pages/Index.ets').read_text(encoding='utf-8')
        calls = re.findall(r'WebviewController\.setWebDebuggingAccess\(([^)]*)\)', index)
        self.assertEqual(calls, ['DEBUG'])
        self.assertIn("import { DEBUG } from 'BuildProfile'", index)

    def test_web_backend_android_and_harmony_share_version_and_native_code(self):
        web = json.loads((ROOT / 'web/package.json').read_text(encoding='utf-8'))
        workspace = json.loads((ROOT / 'package.json').read_text(encoding='utf-8'))
        version = web['version']
        self.assertEqual(workspace['version'], version)
        self.assertEqual(web['packageManager'], workspace['packageManager'])
        self.assertRegex(workspace['packageManager'], r'^pnpm@\d+\.\d+\.\d+$')
        self.assertTrue((ROOT / 'pnpm-lock.yaml').is_file())
        lock = (ROOT / 'web/pnpm-lock.yaml').read_text(encoding='utf-8')
        importers = re.search(r'^importers:\n([\s\S]*?)(?=^\S|\Z)', lock, re.MULTILINE)
        self.assertIsNotNone(importers)
        self.assertRegex(importers.group(1), r'(?m)^  \.:\s*$')
        backend = ET.parse(ROOT / 'backend/pom.xml')
        self.assertEqual(backend.findtext('{http://maven.apache.org/POM/4.0.0}version'), version)
        android = (ROOT / 'apps/android/app/build.gradle.kts').read_text(encoding='utf-8')
        self.assertEqual(re.search(r'versionName = "([^"]+)"', android).group(1), version)
        android_code = int(re.search(r'versionCode = (\d+)', android).group(1))
        harmony = json.loads((ROOT / 'apps/harmony/AppScope/app.json5').read_text(encoding='utf-8'))['app']
        self.assertEqual(harmony['versionName'], version)
        self.assertEqual(harmony['versionCode'], android_code)
        self.assertEqual(android_code, 3)


if __name__ == '__main__':
    unittest.main()
