import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { EPHEMERIS_EXPECTED_SIZES } from '../abi/ephemeris-files.mjs';
import { browserCalculationBuild, browserCalculationDev } from '../../web/scripts/browser-calculation.mjs';
import { checkWebBuild } from '../../web/scripts/build-check.mjs';

function fixture(t, entry = "import './style.css'; document.body.textContent = 'Horosa';") {
  const root = realpathSync(mkdtempSync(join(realpathSync(tmpdir()), 'xuanyu-web-build-check-')));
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
    console.error('xuanyu-debug-marker');
    const visible = 'xuanyu-build-marker';
    document.body.textContent = visible;
  `);

  const output = async (overrides) => {
    const built = await build({ root, configFile, mode: 'production', logLevel: 'silent',
      build: { write: false, ...overrides } });
    return [built].flat().flatMap(group => group.output);
  };
  const packed = await output();
  const scripts = packed.filter(file => file.type === 'chunk').map(file => file.code).join('\n');
  assert.match(scripts, /xuanyu-build-marker/);
  assert.doesNotMatch(scripts, /\bdebugger\b|xuanyu-debug-marker/);
  assert.ok(packed.some(file => file.fileName === 'sw.js'));
  assert.ok(packed.every(file => !file.fileName.endsWith('.map')));

  const debug = await output({ minify: false });
  const source = debug.filter(file => file.type === 'chunk').map(file => file.code).join('\n');
  assert.match(source, /debugger;/);
  assert.match(source, /xuanyu-debug-marker/);
});

function calculationRelease(t) {
  const temp = realpathSync(tmpdir());
  const root = realpathSync(mkdtempSync(join(temp, 'xuanyu-browser-calculation-')));
  assert.equal(dirname(root), temp);
  t.after(() => rmSync(root, { recursive: true, force: true }));

  const target = join(root, 'target');
  const ephemerisDir = join(root, 'ephe');
  const paths = { CARGO_TARGET_DIR: target, XUANYU_EPHE_DIR: ephemerisDir };
  const previous = Object.fromEntries(Object.keys(paths).map(key => [key, process.env[key]]));
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  Object.assign(process.env, paths);

  const outputDir = join(target, 'wasm32-unknown-unknown', 'abi');
  const catalogDir = join(root, 'rust', 'xuanyu-service', 'data');
  mkdirSync(outputDir, { recursive: true });
  mkdirSync(catalogDir, { recursive: true });
  mkdirSync(ephemerisDir);
  const wasm = Buffer.concat([
    Buffer.from('0061736d0100000001040160000003020100071f011b', 'hex'),
    Buffer.from('xuanyu_browser_request_json'),
    Buffer.from('00000a040102000b', 'hex'),
  ]);
  writeFileSync(join(outputDir, 'xuanyu_core_abi.wasm'), wasm);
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

  return { root, ephemerisDir, env: { XUANYU_BROWSER_CALCULATION: '1' }, history };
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

test('browser calculation dev mode mirrors build assets and lazily serves wasm, core ephemeris, and history bundles', (t) => {
  const { root, env, history } = calculationRelease(t);
  const build = browserCalculationBuild(root, env);

  // Explicit opt-out disables WASM even when auto mode is requested.
  assert.equal(browserCalculationDev(root, { XUANYU_BROWSER_CALCULATION: '0' }, { auto: true }), null);

  // Auto mode mounts identically to build when wasm exists.
  const dev = browserCalculationDev(root, {}, { auto: true });
  assert.ok(dev);
  assert.deepEqual(dev.assets, build.assets);
  assert.equal(dev.plugin.apply, 'serve');

  const invoke = (method, url) => {
    let statusCode = null;
    let headers = null;
    let body = null;
    let passed = false;
    dev.middleware(
      { method, url },
      {
        writeHead(status, hdrs) { statusCode = status; headers = hdrs; },
        end(payload) { body = payload ?? null; },
      },
      () => { passed = true; },
    );
    return { statusCode, headers, body, passed };
  };

  // Non-engine and non-GET/HEAD requests pass through untouched.
  assert.equal(invoke('GET', '/api/v1/charts/calculate').passed, true);
  assert.equal(invoke('POST', `/${dev.assets.wasm.url}`).passed, true);

  // WASM GET serves exact bytes with application/wasm + immutable cache headers.
  const wasmGet = invoke('GET', `/${dev.assets.wasm.url}?v=1`);
  assert.equal(wasmGet.passed, false);
  assert.equal(wasmGet.statusCode, 200);
  assert.equal(wasmGet.headers['Content-Type'], 'application/wasm');
  assert.equal(wasmGet.headers['Cache-Control'], 'public, max-age=31536000, immutable');
  assert.equal(wasmGet.headers['Content-Length'], String(dev.assets.wasm.size));
  assert.equal(createHash('sha256').update(wasmGet.body).digest('hex'), dev.assets.wasm.sha256);

  // HEAD returns headers and empty body.
  const wasmHead = invoke('HEAD', `/${dev.assets.wasm.url}`);
  assert.equal(wasmHead.statusCode, 200);
  assert.equal(wasmHead.body, null);
  assert.equal(wasmHead.headers['Content-Length'], String(dev.assets.wasm.size));

  // Lazy historical bundle packs matching segments on demand.
  const bundle = dev.assets.extendedEphemeris.bundles[0];
  const bundleGet = invoke('GET', `/${bundle.url}`);
  assert.equal(bundleGet.statusCode, 200);
  assert.equal(bundleGet.headers['Content-Type'], 'application/octet-stream');
  assert.equal(createHash('sha256').update(bundleGet.body).digest('hex'), bundle.sha256);
  for (const part of bundle.files) {
    assert.equal(bundleGet.body.subarray(part.offset, part.offset + part.size).toString(), history[part.name]);
  }
});

test('browser calculation dev mode degrades quietly in auto mode when wasm is missing and throws when forced', (t) => {
  const emptyRoot = mkdtempSync(join(tmpdir(), 'xuanyu-dev-missing-wasm-'));
  t.after(() => rmSync(emptyRoot, { recursive: true, force: true }));

  assert.equal(browserCalculationDev(emptyRoot, {}, { auto: true }), null);
  assert.throws(
    () => browserCalculationDev(emptyRoot, { XUANYU_BROWSER_CALCULATION: '1' }, { auto: false }),
    /build-wasm\.mjs/,
  );
});

test('browser calculation dev middleware rejects stale disk wasm instead of serving mismatched immutable bytes and triggers restart', async (t) => {
  const { root } = calculationRelease(t);
  const dev = browserCalculationDev(root, {}, { auto: true });
  assert.ok(dev);

  let restartCalls = 0;
  let closeHandler = null;
  dev.plugin.configureServer({
    config: { logger: { info() {} } },
    middlewares: { use() {} },
    httpServer: { once(event, cb) { if (event === 'close') closeHandler = cb; } },
    restart() { restartCalls += 1; return Promise.resolve(); },
  });
  t.after(() => closeHandler?.());

  // Simulate rebuilding xuanyu_core_abi.wasm on disk with a valid custom section while Vite stays up.
  const wasmPath = join(root, 'target', 'wasm32-unknown-unknown', 'abi', 'xuanyu_core_abi.wasm');
  const updatedWasm = Buffer.concat([readFileSync(wasmPath), Buffer.from([0x00, 0x03, 0x01, 0x78, 0x01])]);
  writeFileSync(wasmPath, updatedWasm);

  let statusCode = null;
  let headers = null;
  let body = null;
  dev.middleware(
    { method: 'GET', url: `/${dev.assets.wasm.url}` },
    {
      writeHead(status, hdrs) { statusCode = status; headers = hdrs; },
      end(payload) { body = payload ?? null; },
    },
    () => { throw new Error('unexpected next()'); },
  );

  assert.equal(statusCode, 503);
  assert.equal(headers['Cache-Control'], 'no-store');
  assert.equal(JSON.parse(body).code, 'BROWSER_CALCULATION_ASSET_STALE');

  await new Promise((resolve) => setTimeout(resolve, 120));
  assert.equal(restartCalls, 1);
});
