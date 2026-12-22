"""Copy a completed web build into managed native asset directories."""
from pathlib import Path
import argparse
import gzip
import hashlib
import shutil
import json
import ipaddress
import os
from os import fstat
from stat import S_IFMT, S_IFREG, S_ISREG
import re
import subprocess
import sys
import tarfile
from urllib.parse import urlsplit
from zipfile import BadZipFile, ZipFile

NATIVE_WEB_ROOTS = {
    'android': 'apps/android/app/src/main/assets/web',
    'harmony': 'apps/harmony/entry/src/main/resources/rawfile/web',
}
PACKAGED_WEB_ROOTS = {'android': 'assets/web/', 'harmony': 'resources/rawfile/web/'}
NATIVE_CONFIG_SCRIPT = '<script src="./native-config.js"></script>'
NATIVE_ONLY_FILES = {'native-config.js', 'native-build.json'}
OFFLINE_BUNDLE_MANIFEST = 'offline-bundle-manifest.json'
OSS_OFFLINE_API_PLACEHOLDER = 'https://xuanyu.app'
FORBIDDEN_OFFLINE_DUPLICATES = {
    'data/xuanshi/bin/celestial.xybin',
    'data/xuanshi/bin/events.xybin',
    'astrodata/controls.js',
    'astrodata/controls.css',
}


def asset_files(directory):
    files = {}
    for item in directory.rglob('*'):
        name = item.relative_to(directory).as_posix()
        if item.is_symlink() or item.resolve() != item:
            raise ValueError(f'Linked assets are forbidden: {name}')
        if item.is_dir():
            continue
        if not item.is_file():
            raise ValueError(f'Asset is not a regular file: {name}')
        files[name] = item
    return files


def managed_destination(workspace, destination):
    path = Path(destination).absolute()
    target = path.resolve()
    if target != path or not target.is_relative_to(workspace / 'apps') or target.name != 'web':
        raise ValueError('Destination must be an unlinked web directory inside workspace/apps')
    return target


def sync_assets(build_dir, destination, workspace):
    root = Path(workspace).resolve()
    source = Path(build_dir).resolve()
    target = managed_destination(root, destination)
    if not source.is_dir() or not (source / 'index.html').is_file():
        raise ValueError('Run the web production build first')
    if source == target or source.is_relative_to(target) or target.is_relative_to(source):
        raise ValueError('Build and destination must not overlap')
    asset_files(source)
    target.parent.mkdir(parents=True, exist_ok=True)
    if target.exists():
        shutil.rmtree(target)
    shutil.copytree(source, target)


def validate_api_configuration(api_base, version, release):
    if not isinstance(version, str) or not re.fullmatch(r'\d+\.\d+\.\d+', version):
        raise ValueError('Invalid web package version')
    if not isinstance(api_base, str):
        raise ValueError('API must be an absolute HTTP(S) URL without credentials')
    url = urlsplit(api_base)
    if url.scheme not in ('https', 'http') or not url.hostname or url.username or url.password or url.query or url.fragment:
        raise ValueError('API must be an absolute HTTP(S) URL without credentials')
    if release and url.scheme != 'https':
        raise ValueError('Release API must use HTTPS')
    if url.scheme == 'http' and url.hostname != 'localhost':
        try:
            address = ipaddress.ip_address(url.hostname)
            if not (address.is_loopback or address.is_private):
                raise ValueError('Debug HTTP is limited to private LAN or loopback')
        except ValueError as error:
            raise ValueError('Debug HTTP is limited to private LAN or loopback') from error


def native_asset_overrides(index, api_base, version, release, *, offline_bundle=False):
    validate_api_configuration(api_base, version, release)
    api_origin = json.dumps(api_base.rstrip('/'))
    transport = ('window.XUANYU_API_BASE_URL="";window.XUANYU_CLOUD_API_BASE_URL=' + api_origin
                 if release else 'window.XUANYU_API_BASE_URL=' + api_origin)
    native_config = 'window.XUANYU_NATIVE_DEBUG=' + str(not release).lower() + ';' + transport + ';'
    html = index.decode('utf-8')
    if NATIVE_CONFIG_SCRIPT not in html:
        if '<head>' not in html:
            raise ValueError('index.html has no native configuration insertion point')
        html = html.replace('<head>', '<head>' + NATIVE_CONFIG_SCRIPT, 1)
    build_meta = {'version': version, 'release': release, 'apiBase': api_base}
    if offline_bundle:
        build_meta['offlineBundle'] = True
    return {
        'index.html': html.encode('utf-8'),
        'native-config.js': native_config.encode('utf-8'),
        'native-build.json': json.dumps(build_meta).encode('utf-8'),
    }


def configure_api(target, api_base, version, release=False, *, offline_bundle=False):
    target = Path(target)
    overrides = native_asset_overrides(
        (target / 'index.html').read_bytes(), api_base, version, release, offline_bundle=offline_bundle
    )
    for name, content in overrides.items():
        (target / name).write_bytes(content)


def is_oss_edition(workspace):
    if os.environ.get('VITE_XUANYU_EDITION', '').strip().lower() == 'oss':
        return True
    env_file = Path(workspace) / 'web/.env.production'
    if not env_file.is_file():
        return False
    text = env_file.read_text(encoding='utf-8').replace('\r\n', '\n')
    return bool(re.search(r'^VITE_XUANYU_EDITION=oss\s*$', text, re.MULTILINE))


def production_cloud_api(workspace):
    env_file = Path(workspace) / 'web/.env.production'
    text = env_file.read_text(encoding='utf-8').replace('\r\n', '\n') if env_file.is_file() else ''
    values = re.findall(r'^VITE_CLOUD_API_BASE_URL=(\S+)$', text, re.MULTILINE)
    if len(values) == 1:
        return values[0]
    if len(values) == 0 and is_oss_edition(workspace):
        return OSS_OFFLINE_API_PLACEHOLDER
    raise ValueError('web/.env.production must declare one cloud API address')


def validate_offline_bundle_files(files):
    names = set(files.keys())
    forbidden = sorted(FORBIDDEN_OFFLINE_DUPLICATES & names)
    if forbidden:
        raise ValueError(f'Offline bundle contains redundant duplicate files: {", ".join(forbidden)}')
    required_exact = (
        'index.html',
        'dianji/dianji-worker.js',
        'astrodata/index.html',
        'astrodata/astrodata-aa.sqlite.gz',
        'astrodata/vendor/sql-wasm.js',
        'astrodata/vendor/sql-wasm.wasm',
        'astrodata/vendor/fflate.min.js',
        'data/xuanshi/bin/events.xybin.gz',
        'data/xuanshi/bin/celestial.xybin.gz',
        'data/xuanshi/bin/xuanyu_archive.wasm',
    )
    for name in required_exact:
        if name not in names:
            raise ValueError(f'Offline bundle is missing required asset: {name}')
    required_patterns = (
        (r'^engine/[a-f0-9]{24}-xuanyu\.wasm$', 'core WASM engine'),
        (r'^engine/[a-f0-9]{24}-sepl_18\.se1$', 'core Swiss ephemeris'),
        (r'^engine/[a-f0-9]{24}-extended-ephemeris-.+\.bin$', 'extended historical ephemeris'),
        (r'^engine/[a-f0-9]{24}-datapack-.+\.bin$', 'calculation data packs'),
        (r'^dianji/[a-f0-9]{24}-dianji\.sqlite$', '186-book DianJi database'),
        (r'^tarot-art/.+\.(?:webp|png|jpg)$', 'Tarot deck imagery'),
    )
    for pattern, label in required_patterns:
        if not any(re.fullmatch(pattern, name) for name in names):
            raise ValueError(f'Offline bundle is missing {label}')


def build_offline_bundle_manifest(build_dir, version, api_base):
    source = Path(build_dir).resolve()
    files = asset_files(source)
    files.pop(OFFLINE_BUNDLE_MANIFEST, None)
    if NATIVE_ONLY_FILES & files.keys():
        raise ValueError('Offline build directory must not contain native-only files')
    validate_offline_bundle_files(files)
    entries = {}
    for name in sorted(files):
        path = files[name]
        with path.open('rb') as stream:
            entries[name] = {'size': path.stat().st_size, 'sha256': sha256_stream(stream)}
    manifest = {
        'schema': 1,
        'offlineBundle': True,
        'version': version,
        'apiBase': api_base,
        'files': entries,
    }
    (source / OFFLINE_BUNDLE_MANIFEST).write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
    return manifest


def load_offline_bundle_manifest(build_dir, version, expected_api):
    source = Path(build_dir).resolve()
    manifest_path = source / OFFLINE_BUNDLE_MANIFEST
    manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
    if (not isinstance(manifest, dict) or manifest.get('offlineBundle') is not True
            or manifest.get('version') != version or not isinstance(manifest.get('files'), dict)):
        raise ValueError('Invalid offline bundle manifest')
    check_release_api(manifest.get('apiBase'), expected_api, version)
    validate_offline_bundle_files(manifest['files'])
    return manifest


def verify_offline_bundle_dir(workspace, build_dir, destination, version, api_base=None):
    root = Path(workspace).resolve()
    source = Path(build_dir).resolve()
    target = managed_destination(root, destination)
    expected_api = api_base or production_cloud_api(root)
    manifest = load_offline_bundle_manifest(source, version, expected_api)
    actual = asset_files(target)
    if 'native-build.json' not in actual:
        raise ValueError('Offline bundle is missing native-build.json')
    meta = json.loads(actual['native-build.json'].read_bytes())
    if meta.get('offlineBundle') is not True or meta.get('release') is not True or meta.get('version') != version:
        raise ValueError('native-build.json is not a verified offline bundle')
    check_release_api(meta.get('apiBase'), expected_api, version)
    overrides = native_asset_overrides(
        (source / 'index.html').read_bytes(), meta['apiBase'], version, True, offline_bundle=True
    )
    expected_files = dict(manifest['files'])
    for name, content in overrides.items():
        expected_files[name] = describe_bytes(content)
    actual_check = {k: v for k, v in actual.items() if k != OFFLINE_BUNDLE_MANIFEST}
    differences = sorted(expected_files.keys() ^ actual_check.keys())
    if differences:
        raise ValueError(f'Offline bundle file list differs: {", ".join(differences[:6])}')
    for name, desc in expected_files.items():
        path = actual_check[name]
        if path.stat().st_size != desc['size']:
            raise ValueError(f'Offline bundle file size differs: {name}')
        with path.open('rb') as stream:
            if sha256_stream(stream) != desc['sha256']:
                raise ValueError(f'Offline bundle file differs: {name}')
    return len(actual_check)


def verify_offline_bundle_packages(workspace, build_dir, platform, packages, version, api_base=None):
    root = Path(workspace).resolve()
    source = Path(build_dir).resolve()
    expected_api = api_base or production_cloud_api(root)
    manifest = load_offline_bundle_manifest(source, version, expected_api)
    index = (source / 'index.html').read_bytes()
    expected = dict(manifest['files'])

    def overrides(metadata):
        meta = json.loads(metadata)
        if meta.get('offlineBundle') is not True or meta.get('release') is not True or meta.get('version') != version:
            raise ValueError('native-build.json is not a verified offline bundle')
        check_release_api(meta.get('apiBase'), expected_api, version)
        return native_asset_overrides(index, meta['apiBase'], version, True, offline_bundle=True)

    results = [verify_packaged_assets(platform, package, expected, overrides, source_dir=source) for package in packages]
    return {
        'platform': platform,
        'appVersion': version,
        'offlineBundle': True,
        'webFiles': len(expected) + len(NATIVE_ONLY_FILES),
        'packages': results,
    }


def verify_release_source(workspace, build_dir, *, manifest_bytes=None):
    if manifest_bytes is None:
        manifest_bytes = (build_dir / 'release-manifest.json').read_bytes()
    verifier = Path(workspace) / 'deploy/public-web/verify-release.mjs'
    result = subprocess.run(['node', str(verifier), '--root', str(build_dir)], cwd=workspace, check=True,
                            stdout=subprocess.PIPE)
    receipt = json.loads(result.stdout)
    if receipt['manifestSha256']['web'] != hashlib.sha256(manifest_bytes).hexdigest():
        raise ValueError('Web release manifest changed during native verification')
    config = release_source_configuration(build_dir, json.loads(manifest_bytes))
    print(result.stdout.decode('utf-8').rstrip())
    return config


def release_source_configuration(build_dir, manifest=None):
    if manifest is None:
        manifest = json.loads((build_dir / 'release-manifest.json').read_bytes())
    source_name = manifest.get('source')
    if not isinstance(source_name, str) or not re.fullmatch(r'source/xuanyu-[0-9a-f]{40}-source\.tar\.gz', source_name):
        raise ValueError('Native release requires the corresponding Web source archive')
    source = build_dir / source_name
    if source.resolve() != source or not source.is_file():
        raise ValueError('Invalid Web source archive path')
    with source.open('rb') as stream:
        if sha256_stream(stream) != (manifest.get('sourceFile') or {}).get('sha256'):
            raise ValueError('Web source archive changed during native verification')
        stream.seek(0)
        config = {}
        required = {'web/.env.production', 'web/package.json'}
        with tarfile.open(fileobj=stream, mode='r|gz') as archive:
            for member in archive:
                if member.name not in required:
                    continue
                if member.name in config or not member.isfile() or not 0 < member.size <= 64 * 1024:
                    raise ValueError('Invalid Web release configuration')
                with archive.extractfile(member) as content:
                    config[member.name] = content.read().decode('utf-8')
    if config.keys() != required:
        raise ValueError('Web source archive is missing required configuration')
    values = re.findall(r'^VITE_CLOUD_API_BASE_URL=(\S+)$', config['web/.env.production'].replace('\r\n', '\n'), re.MULTILINE)
    if len(values) != 1:
        raise ValueError('Web release must declare one cloud API address')
    version = json.loads(config['web/package.json']).get('version')
    validate_api_configuration(values[0], version, True)
    return values[0], version


def check_release_api(actual, expected, version):
    validate_api_configuration(actual, version, True)
    validate_api_configuration(expected, version, True)
    if actual.rstrip('/') != expected.rstrip('/'):
        raise ValueError('native-build.json cloud API differs from the corresponding Web release')


def sha256_stream(stream):
    digest = hashlib.sha256()
    for chunk in iter(lambda: stream.read(256 * 1024), b''):
        digest.update(chunk)
    return digest.hexdigest()


def describe_bytes(content):
    return {'size': len(content), 'sha256': hashlib.sha256(content).hexdigest()}


def same_contents(path, other):
    with path.open('rb') as source:
        for chunk in iter(lambda: source.read(256 * 1024), b''):
            if chunk != other.read(len(chunk)):
                return False
        return not other.read(1)


def verified_native_overrides(index, metadata, version, expected_api):
    build = json.loads(metadata)
    if not isinstance(build, dict) or build.get('version') != version or build.get('release') is not True:
        raise ValueError('native-build.json is not synchronized with the current release')
    native_api = build.get('apiBase')
    check_release_api(native_api, expected_api, version)
    return native_asset_overrides(index, native_api, version, True)


def packaged_web_entries(archive, prefix):
    entries = {}
    for member in archive.infolist():
        path = member.orig_filename
        if ('\\' in path or ':' in path or any(part in ('', '.', '..') for part in path.removesuffix('/').split('/'))
                or any(ord(character) < 32 or ord(character) == 127 for character in path)):
            raise ValueError('Native package contains a non-canonical path')
        if member.is_dir() or not path.startswith(prefix):
            continue
        name = path[len(prefix):]
        if S_IFMT(member.external_attr >> 16) not in (0, S_IFREG) or member.external_attr & 0x10:
            raise ValueError(f'Native package entry must be a regular file: {name}')
        if name in entries:
            raise ValueError(f'Native package contains duplicate file: {name}')
        entries[name] = member
    return entries


def file_identity(details):
    return details.st_dev, details.st_ino, details.st_mode, details.st_size, details.st_mtime_ns, details.st_ctime_ns


def describe_gunzipped_file(path):
    digest = hashlib.sha256()
    total = 0
    with gzip.open(path, 'rb') as unpacked:
        for chunk in iter(lambda: unpacked.read(256 * 1024), b''):
            total += len(chunk)
            digest.update(chunk)
    return {'size': total, 'sha256': digest.hexdigest()}


def resolve_android_aapt_gunzipped(expected, entries, source_dir):
    resolved = {}
    for name, description in expected.items():
        if name in entries or not name.endswith('.gz'):
            resolved[name] = description
            continue
        unpacked_name = name[:-3]
        if unpacked_name in entries and unpacked_name not in expected and (source_dir / name).is_file():
            resolved[unpacked_name] = describe_gunzipped_file(source_dir / name)
        else:
            resolved[name] = description
    return resolved


def verify_packaged_assets(platform, package, expected, overrides, *, source_dir=None):
    initial = package.lstat()
    if not S_ISREG(initial.st_mode):
        raise ValueError('Native package must be a regular file')
    identity = file_identity(initial)
    with package.open('rb') as stream:
        if file_identity(fstat(stream.fileno())) != identity:
            raise ValueError('Native package changed before verification')
        with ZipFile(stream) as archive:
            entries = packaged_web_entries(archive, PACKAGED_WEB_ROOTS[platform])
            metadata = entries.get('native-build.json')
            if not metadata or not 0 < metadata.file_size <= 64 * 1024:
                raise ValueError('Invalid or missing packaged native-build.json')
            native = overrides(archive.read(metadata))
            expected = expected | {name: describe_bytes(content) for name, content in native.items()}
            if platform == 'android' and source_dir is not None:
                expected = resolve_android_aapt_gunzipped(expected, entries, Path(source_dir))
            differences = sorted(expected.keys() ^ entries.keys())
            if differences:
                raise ValueError(f'Native package file list differs: {", ".join(differences[:6])}')
            for name, description in expected.items():
                member = entries[name]
                if member.file_size != description['size']:
                    raise ValueError(f'Native package file size differs: {name}')
                with archive.open(member) as packed:
                    if sha256_stream(packed) != description['sha256']:
                        raise ValueError(f'Native package file differs: {name}')
        stream.seek(0)
        digest = sha256_stream(stream)
        if file_identity(fstat(stream.fileno())) != identity or file_identity(package.lstat()) != identity:
            raise ValueError('Native package changed during verification')
        return {'name': package.name, 'size': initial.st_size, 'sha256': digest}


def verify_native_release(workspace, build_dir, destination, version, api_base=None):
    root = Path(workspace).resolve()
    source = Path(build_dir).resolve()
    target = managed_destination(root, destination)
    expected_api, release_version = verify_release_source(root, source)
    if release_version != version:
        raise ValueError('Web package version differs from the corresponding release')
    if api_base is not None:
        check_release_api(api_base, expected_api, version)
    reference = asset_files(source)
    actual = asset_files(target)
    if NATIVE_ONLY_FILES & reference.keys():
        raise ValueError('Web release includes native-only files')
    if 'native-build.json' not in actual:
        raise ValueError('Native release is missing native-build.json')
    overrides = verified_native_overrides(reference['index.html'].read_bytes(),
                                          actual['native-build.json'].read_bytes(), version, expected_api)
    expected = reference | overrides
    differences = sorted(expected.keys() ^ actual.keys())
    if differences:
        raise ValueError(f'Native release file list differs: {", ".join(differences[:6])}')
    for name, path in actual.items():
        content = expected[name]
        if isinstance(content, bytes):
            matches = path.read_bytes() == content
        else:
            with content.open('rb') as original:
                matches = same_contents(path, original)
        if not matches:
            raise ValueError(f'Native release file differs: {name}')
    return len(actual)


def verify_native_packages(workspace, build_dir, platform, packages, version, api_base=None):
    source = Path(build_dir).resolve()
    manifest_path = source / 'release-manifest.json'
    manifest_bytes = manifest_path.read_bytes()
    expected_api, release_version = verify_release_source(workspace, source, manifest_bytes=manifest_bytes)
    if release_version != version:
        raise ValueError('Web package version differs from the corresponding release')
    if api_base is not None:
        check_release_api(api_base, expected_api, version)
    manifest = json.loads(manifest_bytes)
    manifest_file = describe_bytes(manifest_bytes)
    expected = manifest['files'] | {
        'release-manifest.json': manifest_file,
        manifest['source']: manifest['sourceFile'],
    }
    if NATIVE_ONLY_FILES & expected.keys():
        raise ValueError('Web release includes native-only files')
    index = (source / 'index.html').read_bytes()
    index_file = describe_bytes(index)
    if any(expected['index.html'][key] != value for key, value in index_file.items()):
        raise ValueError('Web index.html changed during native verification')

    def overrides(metadata):
        return verified_native_overrides(index, metadata, version, expected_api)

    results = [verify_packaged_assets(platform, package, expected, overrides, source_dir=source) for package in packages]
    if manifest_path.read_bytes() != manifest_bytes:
        raise ValueError('Web release manifest changed during native verification')
    return {
        'platform': platform,
        'appVersion': version,
        'webRelease': manifest['version'],
        'webManifestSha256': manifest_file['sha256'],
        'webFiles': len(expected) + len(NATIVE_ONLY_FILES),
        'packages': results,
    }


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--build', default='web/dist')
    parser.add_argument('--api-base')
    parser.add_argument('--release', action='store_true')
    parser.add_argument('--offline-bundle', action='store_true', help='Sync a self-contained offline client bundle with all local assets')
    parser.add_argument('--platform', choices=[*NATIVE_WEB_ROOTS, 'all'], default='all')
    parser.add_argument('--verify-native', choices=NATIVE_WEB_ROOTS)
    parser.add_argument('--verify-offline-bundle', choices=NATIVE_WEB_ROOTS)
    parser.add_argument('--package', type=Path, action='append', default=[], help='Check APK/HAP directly against the verified Web release')
    args = parser.parse_args()
    if args.package and not (args.verify_native or args.verify_offline_bundle):
        parser.error('--package requires --verify-native or --verify-offline-bundle')
    root = Path(__file__).resolve().parents[1]
    build = (root / args.build).resolve()
    try:
        version = json.loads((root / 'web/package.json').read_text(encoding='utf-8'))['version']
        if args.verify_offline_bundle:
            if args.package:
                print(json.dumps(verify_offline_bundle_packages(
                    root, build, args.verify_offline_bundle, args.package, version, args.api_base
                )))
                raise SystemExit(0)
            count = verify_offline_bundle_dir(
                root, build, root / NATIVE_WEB_ROOTS[args.verify_offline_bundle], version, args.api_base
            )
            print(f'{args.verify_offline_bundle} offline bundle files verified: {count}')
            raise SystemExit(0)
        if args.package:
            print(json.dumps(verify_native_packages(root, build, args.verify_native, args.package, version, args.api_base)))
            raise SystemExit(0)
        if args.verify_native:
            count = verify_native_release(root, build, root / NATIVE_WEB_ROOTS[args.verify_native], version,
                                          args.api_base)
            print(f'{args.verify_native} native release files verified: {count}')
            raise SystemExit(0)
        if args.offline_bundle:
            api_base = args.api_base or production_cloud_api(root)
            validate_api_configuration(api_base, version, True)
            build_offline_bundle_manifest(build, version, api_base)
        elif args.release:
            expected_api, release_version = verify_release_source(root, build)
            if release_version != version:
                raise ValueError('Web package version differs from the corresponding release')
            api_base = args.api_base or expected_api
            check_release_api(api_base, expected_api, version)
        else:
            api_base = args.api_base or 'http://10.0.2.2:8088'
            validate_api_configuration(api_base, version, False)
    except subprocess.CalledProcessError:
        sys.stderr.reconfigure(encoding='utf-8')
        raise SystemExit('安装资源校验失败：请先生成正式 Web 发布产物') from None
    except (ValueError, OSError, BadZipFile, tarfile.TarError) as error:
        sys.stderr.reconfigure(encoding='utf-8')
        raise SystemExit(f'安装资源校验失败：{error}') from None
    targets = NATIVE_WEB_ROOTS.values() if args.platform == 'all' else [NATIVE_WEB_ROOTS[args.platform]]
    for relative in targets:
        sync_assets(build, root / relative, root)
        if args.offline_bundle:
            manifest_copy = root / relative / OFFLINE_BUNDLE_MANIFEST
            if manifest_copy.exists():
                manifest_copy.unlink()
        configure_api(root / relative, api_base, version, args.release or args.offline_bundle, offline_bundle=args.offline_bundle)
        print(relative)
