import { readFileSync } from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { mountSha256 } from './ai-mount-reference-runtime.mjs';

const v315 = {
  commit: 'b4c252f0d8aa7844c2983baf4bc727f72e2670fc',
  runtimeSourceCommit: 'd85a4741df496b8490621c5bbb837e2092dd61ce',
  payloadId: '9c23334f6c5a429bccbcb69b0d0e1e6e9e563be3',
  payloadManifestSha256: '8dc511aa39f5b64d117491f664f5c0a413892711d772909f9a9a4988d760d040',
  sourceFiles: 797,
  normalizedSourceTreeSha256: 'bdb272203a93f0f9f5a26816a9e6f59ca25adf8bbfd1892cadd05987081b6b10',
};
const classes = 'rt/bundle/astrostudyboot-exploded/BOOT-INF/horosa-classes.jar';
const legacyClassesSha256 = 'a3a3ccbdf0a969b02387b1fa3eff3d77c9b61626af49280777c8bb5032cdaefe';
const scopes = ['astrostudyui/src', 'astrostudyui/headless', 'astrostudyui/package.json', 'astrostudyui/package-lock.json',
  'astropy', 'astrostudysrv', 'flatlib-ctrad2', 'vendor'];

export function mountVersionCommit(version, legacyCommit) {
  if (version === 'v3.14.0') return legacyCommit;
  if (version === 'v3.15.0') return v315.commit;
  throw Error(`Unsupported reference mount version: ${version}`);
}

export function defaultMountRuntime(version, root, localAppData) {
  return version === 'v3.15.0'
    ? path.join(localAppData, 'HorosaDesktop/embedded-runtime', v315.payloadId)
    : path.join(root, 'target/reference-ai-mount/runtime-v314/resources/rt');
}

function verifiedFile(file, expected) {
  const bytes = readFileSync(file);
  const actual = mountSha256(bytes);
  if (bytes.length !== expected.bytes || actual !== expected.sha256) throw Error(`Running reference artifact differs: ${file}`);
  return bytes;
}

export function verifyMountReference({ version, commit, prefix, git, root, runtimeRoot, payloadManifestPath }) {
  const trackedScopes = scopes.map(dir => `${prefix}/${dir}`);
  git('diff', '--exit-code', commit, '--', ...trackedScopes);
  const sourceTrees = Object.fromEntries(scopes.map(dir => [dir, git('rev-parse', `${commit}:${prefix}/${dir}`).toString().trim()]));
  const pythonScopes = ['astropy/astrostudy', 'astropy/websrv', 'flatlib-ctrad2/flatlib'];
  const recent = version === 'v3.15.0';
  if (recent) {
    if (git('rev-parse', 'v3.15.0^{commit}').toString().trim() !== commit) throw Error('Unexpected v3.15.0 reference tag');
    git('diff', '--exit-code', v315.runtimeSourceCommit, commit, '--', ...trackedScopes);
    pythonScopes.push('vendor');
  }
  const pythonFiles = git('ls-tree', '-r', '--name-only', commit, '--',
    ...pythonScopes.map(dir => `${prefix}/${dir}`))
    .toString().trim().split('\n').filter(file => file.endsWith('.py')).map(file => file.slice(prefix.length + 1));
  const installed = pythonFiles.map(file => [file, mountSha256(readFileSync(path.join(runtimeRoot, 'project', file), 'utf8').replace(/\r\n/g, '\n'))]);
  const trustedRuntime = recent ? v315 : JSON.parse(gunzipSync(readFileSync(
    path.join(root, 'web/tests/fixtures/ai-divisional-mount-v314-oracle.json.gz'),
  ))).provenance.runtime;
  if (installed.length !== trustedRuntime.sourceFiles ||
      mountSha256(JSON.stringify(installed)) !== trustedRuntime.normalizedSourceTreeSha256) {
    throw Error(`The installed Python source differs from the previously verified ${version} runtime`);
  }
  const javaClasses = path.join(runtimeRoot, classes);
  const javaClassesSha256 = mountSha256(readFileSync(javaClasses));
  if (!recent) {
    for (const [file, meta] of Object.entries(trustedRuntime.artifacts)) verifiedFile(path.join(runtimeRoot, 'rt/bundle', file), meta);
    if (javaClassesSha256 !== legacyClassesSha256) throw Error('Reference Java entry-point jar differs from the v3.14.0 release');
    return { sourceTrees, installedRuntime: trustedRuntime, javaClasses, javaClassesSha256 };
  }

  const manifestBytes = readFileSync(payloadManifestPath);
  if (mountSha256(manifestBytes) !== v315.payloadManifestSha256) throw Error('Unexpected v3.15.0 installed payload manifest');
  const manifest = JSON.parse(manifestBytes);
  if (manifest.payloadId !== v315.payloadId) throw Error('Unexpected v3.15.0 installed payload identifier');
  const marker = JSON.parse(readFileSync(path.join(runtimeRoot, '.payload-ready.json'), 'utf8'));
  if (marker.payloadId !== manifest.payloadId || marker.payloadBytes !== manifest.totalBytes || marker.sync.fileCount !== manifest.fileCount) {
    throw Error('The v3.15.0 embedded runtime differs from the installed payload');
  }
  const artifacts = {};
  const buildInfoFile = 'rt/bundle/dist-file/build-info.json';
  const alsoVerify = new Set(['rt/bundle/runtime.manifest.json', 'rt/bundle/dist-file/index.html', buildInfoFile,
    'rt/java/bin/java.exe', 'rt/python/python.exe']);
  let buildInfo;
  for (const { path: file, size, sha256 } of manifest.files) {
    if (!file.startsWith('rt/bundle/astrostudyboot-exploded/BOOT-INF/') && !alsoVerify.has(file)) continue;
    const meta = { bytes: size, sha256 };
    const bytes = verifiedFile(path.join(runtimeRoot, file), meta);
    artifacts[file] = meta;
    if (file === buildInfoFile) buildInfo = JSON.parse(bytes);
  }
  if (buildInfo?.commit !== v315.runtimeSourceCommit || buildInfo.dirty !== false || buildInfo.dirtyCount !== 0) {
    throw Error('Reference dist build provenance differs from the v3.15.0 release');
  }
  if (artifacts[classes]?.sha256 !== javaClassesSha256) throw Error('Reference Java entry-point jar differs from the v3.15.0 payload');
  const installedRuntime = {
    ...trustedRuntime, artifacts, buildInfo,
    payloadFileCount: manifest.fileCount,
    installedManifestSha256: mountSha256(manifestBytes),
    installedMarkerSha256: mountSha256(readFileSync(path.join(runtimeRoot, '.payload-ready.json'))),
  };
  return { sourceTrees, installedRuntime, javaClasses, javaClassesSha256 };
}
