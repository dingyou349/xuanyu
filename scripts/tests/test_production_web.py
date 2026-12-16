"""Verify the production Web build's source and same-origin API routes."""
from gzip import compress as gzip_bytes
from gzip import decompress as ungzip_bytes
import importlib.util
import io
import json
import os
from hashlib import sha256
from pathlib import Path
import shutil
import subprocess
import tarfile
import tempfile
import unittest
from unittest.mock import patch
from _loader import load_script_module

def source_packager():
    file = Path(__file__).resolve().parents[2] / 'deploy/public-web/pack-browser-source.py'
    module = load_script_module('pack_browser_source', file)
    return module

class ProductionWebTests(unittest.TestCase):
    def test_corresponding_source_includes_website_and_shared_build_inputs(self):
        pack = source_packager()
        for name in (
            'site/index.html', 'site/vite.config.ts', 'site/tsconfig.json', 'site/package.json',
            'site/src/routes.ts', 'site/src/styles/theme-colors.css', 'site/src/content/downloads.json',
            'site/public/theme-init.js', 'site/public/og-image.png', 'site/scripts/prerender.mjs',
            'scripts/audit/gen-tokens.mjs', 'shared/design/tokens.ts', 'web/.env.production',
        ):
            self.assertTrue(pack.release_file(name, set(), set()), name)

        for name in (
            'site/.env', 'site/.env.production.local', 'site/src/.env', 'site/dist/index.html',
            'site/.ssr/entry-server.js', 'site/public/backup.log', 'web/.env.local',
            'web/public/astrodata/astrodata-aa.sqlite.gz', '.data/profile.sqlite',
            'backend/cloud-go/.env.production', 'deploy/cloud-account/secrets/database',
        ):
            self.assertFalse(pack.release_file(name, set(), set()), name)

    def test_corresponding_source_stops_if_a_required_blob_is_missing(self):
        pack = source_packager()
        compiled_asset = 'rust/xuanyu-bazi/resources/bazi/tables.json'
        paths = pack.REQUIRED_BUILD_FILES | {'web/src-tauri/resources/ephe/fixture.se1', compiled_asset}
        entries = [b'100644 blob ' + b'a' * 40 + b'\t' + name.encode() for name in sorted(paths)]
        ephemeris = {'web/src-tauri/resources/ephe/fixture.se1'}
        rust_inputs = {compiled_asset, 'rust/xuanyu-bazi/resources/bazi'}
        selected = pack.release_blobs(entries, rust_inputs, ephemeris)
        self.assertEqual({name for _, _, name in selected}, paths)
        for name in ('site/src/routes.ts', next(iter(ephemeris)), compiled_asset):
            with self.subTest(name=name), self.assertRaisesRegex(RuntimeError, name.replace('.', r'\.')):
                pack.release_blobs([entry for entry in entries if not entry.endswith(b'\t' + name.encode())],
                                   rust_inputs, ephemeris)

    def test_corresponding_source_uses_repository_ephemeris_paths(self):
        pack = source_packager()
        with tempfile.TemporaryDirectory() as folder, patch.dict(os.environ, {'XUANYU_EPHE_DIR': folder}):
            (Path(folder) / 'semo_999.se1').write_bytes(b'local override')
            with patch.object(pack, 'git', return_value=b''), patch.object(pack, 'release_blobs') as select:
                pack.select_source_blobs('HEAD', compiled=False)
            _, _, ephemeris = select.call_args.args
            self.assertIn('web/src-tauri/resources/ephe/semo_18.se1', ephemeris)
            self.assertNotIn('web/src-tauri/resources/ephe/semo_999.se1', ephemeris)
            self.assertGreater(len(ephemeris), 7)

    def test_checks_source_archive_contents_without_extraction(self):
        pack = source_packager()
        paths = sorted(pack.REQUIRED_BUILD_FILES)
        def make_archive(names):
            stream = io.BytesIO()
            with tarfile.open(fileobj=stream, mode='w:gz') as archive:
                for name in names:
                    member = tarfile.TarInfo(name)
                    member.size = 1
                    archive.addfile(member, io.BytesIO(b'x'))
            return stream.getvalue()

        def verify(content):
            return pack.verify_archive(io.BytesIO(content), len(content), sha256(content).hexdigest())

        self.assertEqual(verify(make_archive(paths)), len(paths))
        invalid = gzip_bytes(b'This is not a tar archive.')
        with self.assertRaisesRegex(ValueError, '对应源码包.*结构'):
            verify(invalid)
        with self.assertRaisesRegex(ValueError, 'site/src/routes.ts'):
            verify(make_archive([name for name in paths if name != 'site/src/routes.ts']))
        for extra in (paths[0], '../outside', 'C:/outside'):
            with self.subTest(extra=extra), self.assertRaises(ValueError):
                verify(make_archive(paths + [extra]))
        with self.assertRaises(ValueError):
            verify(make_archive(paths)[:-8])
        with self.assertRaisesRegex(ValueError, '归档结束'):
            verify(gzip_bytes(ungzip_bytes(make_archive(paths)) + b'non-tar tail'))

    def test_checked_source_can_match_each_member_to_its_git_blob(self):
        pack = source_packager()
        entries = pack.git('ls-tree', '-r', '-z', 'HEAD', '--', *sorted(pack.REQUIRED_BUILD_FILES)).split(b'\0')
        expected = pack.release_blobs(entries, set(), set())

        def archive_bytes(substitute=False):
            stream = io.BytesIO()
            with tarfile.open(fileobj=stream, mode='w:gz') as archive:
                for mode, blob, name in expected:
                    content = pack.git('cat-file', 'blob', blob.decode('ascii'))
                    if substitute and name == 'web/index.html':
                        content = bytes([content[0] ^ 1]) + content[1:]
                    member = tarfile.TarInfo(name)
                    member.mode = int(mode[-3:], 8)
                    member.size = len(content)
                    archive.addfile(member, io.BytesIO(content))
            return stream.getvalue()

        valid = archive_bytes()
        self.assertEqual(pack.verify_archive(io.BytesIO(valid), len(valid), sha256(valid).hexdigest(), expected), len(expected))
        substituted = archive_bytes(substitute=True)
        with self.assertRaisesRegex(ValueError, 'web/index.html'):
            pack.verify_archive(io.BytesIO(substituted), len(substituted), sha256(substituted).hexdigest(), expected)

    def test_rejects_a_different_worktree_eol_for_a_raw_public_file(self):
        pack = source_packager()
        name = 'site/public/theme-init.js'
        original = pack.git('show', 'HEAD:' + name)
        mode, _, blob = pack.git('ls-tree', 'HEAD', '--', name).split(b'\t', 1)[0].split()
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder).resolve()
            working = root / name
            working.parent.mkdir(parents=True)
            selected = [(mode, blob, name)]
            working.write_bytes(original)
            self.assertEqual(pack.verify_worktree(selected, root), 1)
            working.write_bytes(original.replace(b'\n', b'\r\n'))
            with self.assertRaisesRegex(ValueError, name):
                pack.verify_worktree(selected, root)

    def test_wasm_dep_info_tracks_current_absolute_paths_and_escaped_spaces(self):
        pack = source_packager()
        root = Path('workspace with spaces').resolve()
        dependencies = [
            root / 'rust/xuanyu-core-abi/src/browser.rs',
            root / 'rust/xuanyu-core-abi/../xuanyu-bazi/resources/bazi/chart table.json',
            root / 'target/wasm32-unknown-unknown/generated.rs',
            root.parent / 'other/rust/private.rs',
        ]
        escaped = ' '.join(str(file).replace(' ', r'\ ') for file in dependencies)
        actual = pack.dep_info_inputs('libxuanyu_core_abi.a: ' + escaped, root)
        self.assertEqual(actual, {'rust/xuanyu-core-abi/src/browser.rs', 'rust/xuanyu-bazi/resources/bazi/chart table.json'})

    def test_production_target_matches_baseline_2024(self):
        web = Path(__file__).resolve().parents[2] / 'web'
        script = """
import { loadConfigFromFile } from 'vite';
const loaded = await loadConfigFromFile({command:'build', mode:'production'}, 'vite.config.ts');
console.log(JSON.stringify({ target: loaded.config.build.target, minify: loaded.config.build.minify }));
"""
        result = subprocess.run([shutil.which('node') or 'node', '--input-type=module', '-e', script],
                                cwd=web, capture_output=True, text=True, timeout=30)
        self.assertEqual(result.returncode, 0, result.stderr)
        config = json.loads(result.stdout)
        self.assertEqual(config['target'], ['chrome121', 'edge121', 'firefox128', 'safari17.4'])
        self.assertEqual(config['minify'], 'oxc')

    def test_default_api_routes_share_the_gateway(self):
        web = Path(__file__).resolve().parents[2] / 'web'
        env = dict(os.environ)
        env.pop('XUANYU_API_TARGET', None)
        env.pop('XUANYU_ACCOUNT_API_TARGET', None)
        env.pop('XUANYU_PREDICT_TARGET', None)
        env.pop('XUANYU_GATEWAY_TARGET', None)
        env.pop('XUANYU_LOCAL_CLOUD_DEV', None)
        result = subprocess.run([shutil.which('node') or 'node', '--input-type=module', '-e',
            "import {loadConfigFromFile} from 'vite'; const loaded=await loadConfigFromFile({command:'serve',mode:'production'},'vite.config.ts'); console.log(JSON.stringify(loaded.config.preview?.proxy||{}));"],
            cwd=web, capture_output=True, text=True, timeout=20, env=env)
        self.assertEqual(result.returncode, 0, result.stderr)
        proxy = json.loads(result.stdout)
        for prefix in ('/api', '/api/v1/auth', '/api/v1/ai', '/api/v1/charts/calculate', '/api/v1/charts', '/predict'):
            self.assertEqual(proxy[prefix], 'http://127.0.0.1:8091', prefix)

    def test_preview_has_explicit_api_proxy(self):
        web = Path(__file__).resolve().parents[2] / 'web'
        for target, expected in ((None, 'http://127.0.0.1:8091'),
                                 ('http://127.0.0.1:8088', 'http://127.0.0.1:8088')):
            with self.subTest(target=target):
                env = dict(os.environ)
                env.pop('XUANYU_API_TARGET', None)
                env.pop('XUANYU_PREDICT_TARGET', None)
                env.pop('XUANYU_GATEWAY_TARGET', None)
                env.pop('XUANYU_LOCAL_CLOUD_DEV', None)
                if target:
                    env['XUANYU_API_TARGET'] = target
                result = subprocess.run([shutil.which('node') or 'node', '--input-type=module', '-e',
                    "import {loadConfigFromFile} from 'vite'; const loaded=await loadConfigFromFile({command:'serve',mode:'production'},'vite.config.ts'); console.log(JSON.stringify(loaded.config.preview?.proxy||{}));"],
                    cwd=web, capture_output=True, text=True, timeout=20, env=env)
                self.assertEqual(result.returncode, 0, result.stderr)
                proxy = json.loads(result.stdout)
                self.assertEqual(proxy.get('/api'), expected)
                self.assertEqual(proxy.get('/predict'), 'http://127.0.0.1:19089' if target else 'http://127.0.0.1:8091')

    def test_account_and_ai_routes_use_bff_without_hijacking_rust_calculation(self):
        web = Path(__file__).resolve().parents[2] / 'web'
        env = dict(os.environ)
        env.pop('XUANYU_API_TARGET', None)
        env.pop('XUANYU_LOCAL_CLOUD_DEV', None)
        env['XUANYU_GATEWAY_TARGET'] = 'http://127.0.0.1:8092'
        env['XUANYU_ACCOUNT_API_TARGET'] = 'http://127.0.0.1:8091'
        result = subprocess.run([shutil.which('node') or 'node', '--input-type=module', '-e',
            "import {loadConfigFromFile} from 'vite'; const loaded=await loadConfigFromFile({command:'serve',mode:'development'},'vite.config.ts'); console.log(JSON.stringify(loaded.config.server?.proxy||{}));"],
            cwd=web, capture_output=True, text=True, timeout=20, env=env)
        self.assertEqual(result.returncode, 0, result.stderr)
        proxy = json.loads(result.stdout)
        self.assertEqual(proxy.get('/api/v1/auth'), 'http://127.0.0.1:8091')
        self.assertEqual(proxy.get('/api/v1/me'), 'http://127.0.0.1:8091')
        self.assertEqual(proxy.get('/api/v1/ai'), 'http://127.0.0.1:8091')
        self.assertEqual(proxy.get('/api'), 'http://127.0.0.1:8092')
        def route(path):
            return next(target for prefix, target in proxy.items() if path.startswith(prefix))
        self.assertEqual(route('/api/v1/charts/calculate'), 'http://127.0.0.1:8092')
        self.assertEqual(route('/api/v1/charts/summaries'), 'http://127.0.0.1:8091')
        self.assertEqual(route('/api/v1/charts/example'), 'http://127.0.0.1:8091')
        self.assertEqual(route('/api/v1/charts'), 'http://127.0.0.1:8091')

    def test_remote_account_proxy_uses_https_host_without_changing_local_calculation(self):
        web = Path(__file__).resolve().parents[2] / 'web'
        env = dict(os.environ)
        env.pop('XUANYU_API_TARGET', None)
        env.pop('XUANYU_GATEWAY_TARGET', None)
        env.pop('XUANYU_LOCAL_CLOUD_DEV', None)
        env['XUANYU_ACCOUNT_API_TARGET'] = 'https://cloud.example.test'
        env['XUANYU_ACCOUNT_HTTPS_PROXY'] = ''
        result = subprocess.run([shutil.which('node') or 'node', '--input-type=module', '-e',
            "import {loadConfigFromFile} from 'vite'; const loaded=await loadConfigFromFile({command:'serve',mode:'development'},'vite.config.ts'); console.log(JSON.stringify(loaded.config.server?.proxy||{}));"],
            cwd=web, capture_output=True, text=True, timeout=20, env=env)
        self.assertEqual(result.returncode, 0, result.stderr)
        proxy = json.loads(result.stdout)
        self.assertEqual(proxy['/api/v1/ai'], {'target': 'https://cloud.example.test', 'changeOrigin': True})
        self.assertEqual(proxy['/api/v1/auth'], proxy['/api/v1/ai'])
        self.assertEqual(proxy['/api/v1/charts/calculate'], 'http://127.0.0.1:8091')

    def test_remote_account_proxy_can_use_explicit_https_tunnel(self):
        web = Path(__file__).resolve().parents[2] / 'web'
        env = dict(os.environ)
        env['XUANYU_ACCOUNT_API_TARGET'] = 'https://cloud.example.test'
        env['XUANYU_ACCOUNT_HTTPS_PROXY'] = 'http://127.0.0.1:10809'
        result = subprocess.run([shutil.which('node') or 'node', '--input-type=module', '-e',
            "import {loadConfigFromFile} from 'vite'; const loaded=await loadConfigFromFile({command:'serve',mode:'development'},'vite.config.ts'); const proxy=loaded.config.server.proxy['/api/v1/ai']; console.log(JSON.stringify({target:proxy.target,changeOrigin:proxy.changeOrigin,agent:proxy.agent?.constructor.name}));"],
            cwd=web, capture_output=True, text=True, timeout=20, env=env)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout), {'target': 'https://cloud.example.test', 'changeOrigin': True, 'agent': 'HttpsProxyAgent'})

if __name__ == '__main__':
    unittest.main()
