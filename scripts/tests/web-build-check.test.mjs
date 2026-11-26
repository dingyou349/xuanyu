import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { EPHEMERIS_EXPECTED_SIZES } from '../abi/ephemeris-files.mjs';
import { browserCalculationBuild } from '../../web/scripts/browser-calculation.mjs';
import { checkWebBuild } from '../../web/scripts/build-check.mjs';

function fixture(t, entry = "import './style.css'; document.body.textContent = 'Horosa';") {
  const root = realpathSync(mkdtempSync(join(realpathSync(tmpdir()), 'horosa-web-build-check-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'dist'));
  writeFileSync(join(root, 'dist', 'previous.txt'), 'previous build');
  writeFileSync(join(root, 'index.html'), '<script type="module" src="/main.js"></script>');
  writeFileSync(join(root, 'main.js'), entry);
  writeFileSync(join(root, 'style.css'), 'body { color: #123456; }');
  writeFileSync(join(root, 'vite.config.mjs'), `
    export default ({ mode }) => {
      if (mode !== 'production') throw new Error('Expected production mode');
      return {
        plugins: [{
          name: 'test-shell',
          generateBundle() { this.emitFile({ type: 'asset', fileName: 'sw.js', source: '/* service worker */' }); }
        }]
      };
    };
  `);
  return root;
}

test('Web build check runs the production build graph without replacing dist', async (t) => {
  const root = fixture(t);
  assert.equal(await checkWebBuild(root), 4);
  assert.deepEqual(readdirSync(join(root, 'dist')), ['previous.txt']);
  assert.equal(readFileSync(join(root, 'dist', 'previous.txt'), 'utf8'), 'previous build');
});

test('Web build check rejects missing imports and missing shell assets', async (t) => {
  const root = fixture(t, "import './missing.js';");
  await assert.rejects(checkWebBuild(root), /missing\.js/);
  writeFileSync(join(root, 'main.js'), "document.body.textContent = 'Horosa';");
  await assert.rejects(checkWebBuild(root), /CSS/);
});

test('the native Web minifier strips debug statements and honors the unminified build override', async (t) => {
  const requireWeb = createRequire(new URL('../../web/package.json', import.meta.url));
  const { build, loadConfigFromFile } = await import(pathToFileURL(requireWeb.resolve('vite')).href);
  const configFile = fileURLToPath(new URL('../../web/vite.config.ts', import.meta.url));
  const config = await loadConfigFromFile({ command: 'build', mode: 'production' }, configFile);
  assert.equal(config.config.build.minify, 'oxc');
  const root = fixture(t, `
    import './style.css';
    debugger;
    console.error('horosa-debug-marker');
    const visible = 'horosa-build-marker';
    document.body.textContent = visible;
  `);

  const output = async (overrides) => {
    const built = await build({ root, configFile, mode: 'production', logLevel: 'silent',
      build: { write: false, ...overrides } });
    return [built].flat().flatMap(group => group.output);
  };
  const packed = await output();
  const scripts = packed.filter(file => file.type === 'chunk').map(file => file.code).join('\n');
  assert.match(scripts, /horosa-build-marker/);
  assert.doesNotMatch(scripts, /\bdebugger\b|horosa-debug-marker/);
  assert.ok(packed.some(file => file.fileName === 'sw.js'));
  assert.ok(packed.every(file => !file.fileName.endsWith('.map')));

  const debug = await output({ minify: false });
  const source = debug.filter(file => file.type === 'chunk').map(file => file.code).join('\n');
  assert.match(source, /debugger;/);
  assert.match(source, /horosa-debug-marker/);
});

function calculationRelease(t) {
  const temp = realpathSync(tmpdir());
  const root = realpathSync(mkdtempSync(join(temp, 'horosa-browser-calculation-')));
  assert.equal(dirname(root), temp);
  t.after(() => rmSync(root, { recursive: true, force: true }));

  const target = join(root, 'target');
  const ephemerisDir = join(root, 'ephe');
  const paths = { CARGO_TARGET_DIR: target, HOROSA_EPHE_DIR: ephemerisDir };
  const previous = Object.fromEntries(Object.keys(paths).map(key => [key, process.env[key]]));
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  Object.assign(process.env, paths);

  const outputDir = join(target, 'wasm32-unknown-unknown', 'abi');
  const catalogDir = join(root, 'rust', 'horosa-service', 'data');
  mkdirSync(outputDir, { recursive: true });
  mkdirSync(catalogDir, { recursive: true });
  mkdirSync(ephemerisDir);
  const wasm = Buffer.concat([
    Buffer.from('0061736d0100000001040160000003020100071f011b', 'hex'),
    Buffer.from('horosa_browser_request_json'),
    Buffer.from('00000a040102000b', 'hex'),
  ]);
  writeFileSync(join(outputDir, 'horosa_core_abi.wasm'), wasm);
  writeFileSync(join(catalogDir, 'modules.json'), '[]');
  for (const [name, size] of Object.entries(EPHEMERIS_EXPECTED_SIZES)) {
    writeFileSync(join(ephemerisDir, name), Buffer.alloc(size));
  }
  const history = {
    'seasm06.se1': 'old',
    'seasnam.txt': 'names',
    'semo_00.se1': 'mo0',
    'semo_06.se1': 'mo06',
    'sepl_24.se1': 'pl24',
  };
  for (const [name, bytes] of Object.entries(history)) writeFileSync(join(ephemerisDir, name), bytes);

  return { root, ephemerisDir, env: { HOROSA_BROWSER_CALCULATION: '1' }, history };
}

test('browser calculation release describes emitted bytes and keeps the previous aggregate available for cache reuse', (t) => {
  const { root, env, history } = calculationRelease(t);
  const build = browserCalculationBuild(root, env);
  const emitted = new Map();
  build.plugin.buildStart.call({ emitFile: ({ fileName, source }) => emitted.set(fileName, source) });

  const { wasm, ephemeris, extendedEphemeris } = build.assets;
  const aggregate = Buffer.from('oldnamesmo0mo06pl24');
  const aggregateHash = createHash('sha256').update(aggregate).digest('hex');
  const oldUrl = `engine/${aggregateHash.slice(0, 24)}-extended-ephemeris.bin`;
  assert.deepEqual(extendedEphemeris.legacy, {
    url: oldUrl,
    sha256: aggregateHash,
    size: 19,
    files: [
      { name: 'seasm06.se1', offset: 0, size: 3 },
      { name: 'seasnam.txt', offset: 3, size: 5 },
      { name: 'semo_00.se1', offset: 8, size: 3 },
      { name: 'semo_06.se1', offset: 11, size: 4 },
      { name: 'sepl_24.se1', offset: 15, size: 4 },
    ],
  });
  assert.deepEqual(new Set(build.legacyFiles), new Set([oldUrl, wasm.url, ...ephemeris.map(file => file.url)]));
  const assets = [wasm, ...ephemeris, ...extendedEphemeris.bundles];
  assert.deepEqual(new Set(emitted.keys()), new Set(assets.map(asset => asset.url)));
  assert.deepEqual(new Set(build.files), new Set(emitted.keys()));
  assert.equal(emitted.has(oldUrl), false);
  for (const asset of assets) {
    const source = emitted.get(asset.url);
    assert.equal(asset.size, source.length);
    assert.equal(asset.sha256, createHash('sha256').update(source).digest('hex'));
  }
  const unpacked = extendedEphemeris.bundles.flatMap(bundle => bundle.files.map(({ name, offset, size }) => [
    name,
    emitted.get(bundle.url).subarray(offset, offset + size).toString(),
  ]));
  assert.deepEqual(unpacked.sort(), Object.entries(history));
});

test('browser calculation release changes only one date bundle when a file is added to its interval', (t) => {
  const { root, ephemerisDir, env } = calculationRelease(t);
  const original = browserCalculationBuild(root, env).assets.extendedEphemeris.bundles;
  assert.ok(Array.isArray(original));
  const updatedBundle = original.find(bundle => bundle.files.some(file => file.name === 'semo_00.se1'));
  assert.deepEqual(updatedBundle.files.map(file => file.name), ['semo_00.se1', 'semo_06.se1']);

  writeFileSync(join(ephemerisDir, 'seas_12.se1'), 'additional file in the first CE interval');
  const updated = browserCalculationBuild(root, env).assets.extendedEphemeris.bundles;
  const replaced = updated.find(bundle => bundle.files.some(file => file.name === 'seas_12.se1'));
  assert.notEqual(replaced.url, updatedBundle.url);
  assert.deepEqual(replaced.files.map(file => file.name), ['seas_12.se1', 'semo_00.se1', 'semo_06.se1']);
  assert.deepEqual(updated.filter(bundle => bundle !== replaced), original.filter(bundle => bundle !== updatedBundle));
});
