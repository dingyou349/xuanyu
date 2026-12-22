import importlib.util
from hashlib import sha256
from io import BytesIO
import json
import inspect
from pathlib import Path
from stat import S_IFLNK
import subprocess
import tarfile
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile, ZipInfo
from _loader import load_script_module

class AssetTests(unittest.TestCase):
    def test_formal_native_sync_uses_the_existing_complete_artifact_verifier(self):
        workspace = Path(__file__).resolve().parents[2]
        module = load_script_module('sync_release', workspace / 'scripts/sync-web-assets.py')
        with tempfile.TemporaryDirectory() as tmp:
            candidate = Path(tmp)
            (candidate / 'release-manifest.json').write_bytes(b'{"candidate":true}')
            rejection = subprocess.CalledProcessError(1, 'node')
            with patch.object(module.subprocess, 'run', side_effect=rejection) as run:
                with self.assertRaises(subprocess.CalledProcessError):
                    module.verify_release_source(workspace, candidate)
            run.assert_called_once_with(
                ['node', str(workspace / 'deploy/public-web/verify-release.mjs'), '--root', str(candidate)],
                cwd=workspace, check=True, stdout=subprocess.PIPE,
            )
            other = subprocess.CompletedProcess('node', 0, stdout=b'{"manifestSha256":{"web":"different"}}')
            with patch.object(module.subprocess, 'run', return_value=other):
                with self.assertRaisesRegex(ValueError, 'Web release manifest changed'):
                    module.verify_release_source(workspace, candidate)

    def test_managed_copy_and_boundaries(self):
        script = Path(__file__).parents[1] / 'sync-web-assets.py'
        self.assertTrue(script.exists(), 'asset synchronizer is missing')
        module = load_script_module('sync', script)
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            build = root / 'dist'
            destination = root / 'apps/android/assets/web'
            with self.assertRaises(ValueError):
                module.sync_assets(build, destination, root)
            build.mkdir()
            (build / 'index.html').write_text('<html>real build</html>')
            (build / 'assets').mkdir()
            (build / 'assets/app.js').write_text('first')
            with self.assertRaises(ValueError):
                module.sync_assets(build, root / '..' / 'outside', root)
            module.sync_assets(build, destination, root)
            self.assertEqual((destination / 'assets/app.js').read_text(), 'first')
            sibling = destination.parent / 'native.txt'
            sibling.write_text('keep')
            (build / 'assets/app.js').unlink()
            (build / 'assets/new.js').write_text('second')
            module.sync_assets(build, destination, root)
            self.assertFalse((destination / 'assets/app.js').exists())
            self.assertEqual(sibling.read_text(), 'keep')
            self.assertEqual((destination / 'assets/new.js').read_text(), 'second')

    def test_native_api_configuration(self):
        script = Path(__file__).parents[1] / 'sync-web-assets.py'
        module = load_script_module('sync_api', script)
        self.assertTrue(hasattr(module, 'configure_api'), 'native API config is missing')
        self.assertIn('version', inspect.signature(module.configure_api).parameters)
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp)
            (target / 'index.html').write_text('<head></head>')
            with self.assertRaises(ValueError):
                module.configure_api(target, 'http://192.168.1.2:8088', '0.3.7', release=True)
            module.configure_api(target, 'https://api.example.test', '0.3.7', release=True)
            self.assertEqual(json.loads((target / 'native-build.json').read_text())['version'], '0.3.7')
            self.assertIn('native-config.js', (target / 'index.html').read_text())
            config = (target / 'native-config.js').read_text()
            self.assertIn('window.XUANYU_CLOUD_API_BASE_URL="https://api.example.test"', config)
            self.assertIn('window.XUANYU_API_BASE_URL=""', config)
            module.configure_api(target, 'http://192.168.1.2:8088', '0.3.7', release=False)
            self.assertIn('192.168.1.2', (target / 'native-config.js').read_text())
            with self.assertRaises(ValueError):
                module.configure_api(target, 'http://payments.example.test', '0.3.7', release=False)
            with self.assertRaises(ValueError):
                module.configure_api(target, 'https://user:secret@api.example.test', '0.3.7', release=True)

    def test_release_native_verification_matches_every_input_on_both_platforms(self):
        script = Path(__file__).parents[1] / 'sync-web-assets.py'
        module = load_script_module('sync_native_verify', script)
        with tempfile.TemporaryDirectory() as tmp:
            workspace = Path(tmp).resolve()
            source = workspace / 'web/dist'
            source.mkdir(parents=True)
            (source / 'index.html').write_bytes(b'<head>main</head>\n')
            (source / 'engine.wasm').write_bytes(b'new')
            (source / 'release-manifest.json').write_bytes(b'{"candidate":true}\n')

            for destination in ('apps/android/app/src/main/assets/web', 'apps/harmony/entry/src/main/resources/rawfile/web'):
                target = workspace / destination
                module.sync_assets(source, target, workspace)
                module.configure_api(target, 'https://api.example.test', '0.3.7', release=True)
                with patch.object(module, 'verify_release_source', return_value=('https://api.example.test', '0.3.7')) as verify_source:
                    count = module.verify_native_release(workspace, source, target, '0.3.7')
                    self.assertEqual(count, 5)
                    verify_source.assert_called_once_with(workspace, source)
                    self.assertEqual(module.verify_native_release(workspace, source, target, '0.3.7', 'https://api.example.test/'), 5)
                    with self.assertRaisesRegex(ValueError, 'native-build\\.json'):
                        module.verify_native_release(workspace, source, target, '0.3.7', 'https://other.example.test')
                for name, data in (
                    ('engine.wasm', b'old'), ('index.html', b'<head>stale</head>'),
                    ('native-config.js', b'window.XUANYU_NATIVE_DEBUG=true;'),
                    ('native-build.json', b'{"release":false,"apiBase":"https://api.example.test","version":"0.3.7"}'),
                    ('extra.js', b'debug fixture'), ('release-manifest.json', None),
                ):
                    with self.subTest(platform=destination, input=name), patch.object(module, 'verify_release_source',
                                                                                      return_value=('https://api.example.test', '0.3.7')):
                        path = target / name
                        prior = path.read_bytes() if path.exists() else None
                        if data is None:
                            path.unlink()
                        else:
                            path.write_bytes(data)
                        with self.assertRaisesRegex(ValueError, name.replace('.', r'\.')):
                            module.verify_native_release(workspace, source, target, '0.3.7')
                        if prior is None:
                            path.unlink()
                        else:
                            path.write_bytes(prior)

    def test_native_cloud_settings_are_pinned_to_the_verified_release_source(self):
        script = Path(__file__).parents[1] / 'sync-web-assets.py'
        module = load_script_module('native_source_config', script)
        with tempfile.TemporaryDirectory() as tmp:
            dist = Path(tmp).resolve() / 'dist'
            (dist / 'source').mkdir(parents=True)
            archive_name = 'source/xuanyu-' + '3' * 40 + '-source.tar.gz'
            with tarfile.open(dist / archive_name, 'w:gz') as archive:
                for name, data in [('web/.env.production', b'VITE_CLOUD_API_BASE_URL=https://api.example.test\n'),
                                   ('web/package.json', b'{"version":"0.3.7"}')]:
                    member = tarfile.TarInfo(name)
                    member.size = len(data)
                    archive.addfile(member, BytesIO(data))
            manifest = {'source': archive_name, 'sourceFile': {'sha256': sha256((dist / archive_name).read_bytes()).hexdigest()}}
            stamp = dist / 'release-manifest.json'
            stamp.write_text(json.dumps(manifest))
            self.assertEqual(module.release_source_configuration(dist), ('https://api.example.test', '0.3.7'))
            manifest['sourceFile']['sha256'] = '0' * 64
            stamp.write_text(json.dumps(manifest))
            with self.assertRaisesRegex(ValueError, 'archive changed'):
                module.release_source_configuration(dist)

    def test_release_checks_the_packaged_payload_without_extracting_it(self):
        script = Path(__file__).parents[1] / 'sync-web-assets.py'
        module = load_script_module('native_package_verify', script)
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            payload = b'Web build payload'
            metadata = b'{"version":"0.3.7","release":true}'
            expected = {'engine.wasm': {'size': len(payload), 'sha256': sha256(payload).hexdigest()}}
            overrides = {'native-build.json': metadata}
            for platform, extension, prefix in (('android', 'apk', 'assets/web/'), ('harmony', 'hap', 'resources/rawfile/web/')):
                package = root / f'app.{extension}'

                def verify_members(*members):
                    with ZipFile(package, 'w') as archive:
                        archive.writestr(prefix + 'native-build.json', metadata)
                        for entry, data in members:
                            archive.writestr(entry, data)
                    return module.verify_packaged_assets(platform, package, expected, lambda _: overrides)

                engine = prefix + 'engine.wasm'
                self.assertEqual(verify_members((engine, payload))['sha256'], sha256(package.read_bytes()).hexdigest())
                with self.assertRaisesRegex(ValueError, 'engine\\.wasm'):
                    verify_members((prefix + 'other.wasm', payload))
                with self.assertRaisesRegex(ValueError, 'engine\\.wasm'):
                    verify_members((engine, payload.lower()))

                link = ZipInfo(engine)
                link.create_system = 3
                link.external_attr = (S_IFLNK | 0o777) << 16
                with self.assertRaisesRegex(ValueError, 'regular file.*engine\\.wasm'):
                    verify_members((link, payload))
                alternate = ZipInfo(engine)
                alternate.filename = engine.replace('/', '\\')
                with self.assertRaisesRegex(ValueError, 'non-canonical path'):
                    verify_members((engine, payload), (alternate, payload))

    def test_finished_packages_match_the_release_without_a_synchronized_asset_directory(self):
        script = Path(__file__).parents[1] / 'sync-web-assets.py'
        module = load_script_module('native_package_receipt', script)
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp).resolve()
            source = root / 'web/dist'
            source.mkdir(parents=True)
            html = b'<head>release</head>'
            base_files = {'index.html': html, 'engine.wasm': b'release payload'}
            source_name = 'source/xuanyu-' + '3' * 40 + '-source.tar.gz'
            source_archive = b'test source archive'

            def description(content):
                return {'size': len(content), 'sha256': sha256(content).hexdigest()}

            manifest = json.dumps({
                'version': 'd' * 24,
                'files': {name: description(content) for name, content in base_files.items()},
                'source': source_name,
                'sourceFile': description(source_archive),
            }).encode('utf-8')
            for name, content in {**base_files, source_name: source_archive}.items():
                file = source / name
                file.parent.mkdir(parents=True, exist_ok=True)
                file.write_bytes(content)
            (source / 'release-manifest.json').write_bytes(manifest)
            api_base = 'https://api.example.test'
            version = '0.3.7'
            overrides = module.native_asset_overrides(html, api_base + '/', version, True)
            expected = {**base_files, 'release-manifest.json': manifest, source_name: source_archive, **overrides}

            def package_with(package, prefix, files):
                with ZipFile(package, 'w') as archive:
                    for name, content in files.items():
                        archive.writestr(prefix + name, content)

            for platform, extension, prefix in (
                ('android', 'apk', 'assets/web/'), ('harmony', 'hap', 'resources/rawfile/web/')
            ):
                with self.subTest(platform=platform), patch.object(
                    module, 'verify_release_source', return_value=(api_base, version)
                ) as verify_source:
                    package = root / f'app.{extension}'
                    package_with(package, prefix, expected)
                    receipt = module.verify_native_packages(root, source, platform, [package], version)
                    verify_source.assert_called_once_with(root, source, manifest_bytes=manifest)
                    with self.assertRaisesRegex(ValueError, 'Web package version differs'):
                        module.verify_native_packages(root, source, platform, [package], '0.3.8')
                    self.assertFalse((root / 'apps').exists())
                    self.assertEqual(receipt, {
                        'platform': platform,
                        'appVersion': version,
                        'webRelease': 'd' * 24,
                        'webManifestSha256': sha256(manifest).hexdigest(),
                        'webFiles': len(expected),
                        'packages': [{
                            'name': package.name,
                            'size': package.stat().st_size,
                            'sha256': sha256(package.read_bytes()).hexdigest(),
                        }],
                    })
                    (source / 'engine.wasm').write_bytes(b'replayed')
                    for name, content in (
                        ('engine.wasm', b'replayed'),
                        ('index.html', html),
                        ('release-manifest.json', b'{"version":"other-release"}'),
                        ('native-config.js', b'window.XUANYU_NATIVE_DEBUG=true;'),
                        ('native-build.json', b'{"version":"0.3.7","release":true,"apiBase":"https://other.example.test"}'),
                        ('unlisted.js', b'debug output'),
                    ):
                        with self.subTest(file=name), self.assertRaisesRegex(ValueError, name.replace('.', r'\.')):
                            package_with(package, prefix, {**expected, name: content})
                            module.verify_native_packages(root, source, platform, [package], version)
                    (source / 'engine.wasm').write_bytes(base_files['engine.wasm'])

    def test_oss_edition_offline_cloud_api_fallback_and_commercial_strictness(self):
        script = Path(__file__).parents[1] / 'sync-web-assets.py'
        module = load_script_module('sync_oss_api', script)
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp).resolve()
            env_file = root / 'web/.env.production'
            env_file.parent.mkdir(parents=True)

            # Commercial/non-OSS without VITE_CLOUD_API_BASE_URL must still fail strictly.
            env_file.write_text('VITE_COMMERCIAL_ENABLED=true\n', encoding='utf-8')
            with patch.dict(module.os.environ, {}, clear=False):
                module.os.environ.pop('VITE_XUANYU_EDITION', None)
                with self.assertRaisesRegex(ValueError, 'one cloud API address'):
                    module.production_cloud_api(root)

            # OSS edition .env.production without VITE_CLOUD_API_BASE_URL falls back cleanly.
            env_file.write_text('VITE_XUANYU_EDITION=oss\nVITE_COMMERCIAL_ENABLED=false\n', encoding='utf-8')
            with patch.dict(module.os.environ, {}, clear=False):
                module.os.environ.pop('VITE_XUANYU_EDITION', None)
                self.assertEqual(module.production_cloud_api(root), module.OSS_OFFLINE_API_PLACEHOLDER)

            # Duplicate VITE_CLOUD_API_BASE_URL lines remain rejected even in OSS mode.
            env_file.write_text(
                'VITE_XUANYU_EDITION=oss\n'
                'VITE_CLOUD_API_BASE_URL=https://a.example.test\n'
                'VITE_CLOUD_API_BASE_URL=https://b.example.test\n',
                encoding='utf-8',
            )
            with self.assertRaisesRegex(ValueError, 'one cloud API address'):
                module.production_cloud_api(root)

            # Explicit environment override VITE_XUANYU_EDITION=oss also works when .env.production omits the URL.
            env_file.write_text('', encoding='utf-8')
            with patch.dict(module.os.environ, {'VITE_XUANYU_EDITION': 'oss'}, clear=False):
                self.assertEqual(module.production_cloud_api(root), module.OSS_OFFLINE_API_PLACEHOLDER)

if __name__ == '__main__':
    unittest.main()
