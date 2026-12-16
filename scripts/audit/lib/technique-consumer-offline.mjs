import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync, realpathSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { BrowserSession } from './browser-session.mjs';
import { verifyReleasedPort } from './technique-consumer-browser.mjs';
import { referenceRow, readReferenceShard, root, sha } from './technique-consumer-cases.mjs';
import { parseSourceParameters } from './technique-consumer-json.mjs';
import { browserCalculationBuild } from '../../../web/scripts/browser-calculation.mjs';

const page = '/__technique-offline-ready';
const port = Number(process.env.XUANYU_OFFLINE_WORKER_PORT ?? '18951');
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Invalid isolated offline worker port');
const origin = 'http://127.0.0.1:' + port;
const wasmPath = path.join(root, 'target/wasm32-unknown-unknown/abi/xuanyu_core_abi.wasm');
const selected = [
  'rpc/reference/java/chart/chart/original/historical-astrology-old-input-to-java/bce-300',
  'rpc/reference/python/predict/solarreturn/solarreturn/default',
  'pc/astro.relative/modern/relative/fixture-synastry',
  'rpc/reference/java/planetarium/state/planetarium/state/default',
];

export function offlineConsumerPlan(plan) {
  const cases = selected.map(id => plan.cases.find(item => item.id === id));
  if (cases.some(item => !item)) throw Error('No reviewed source for an offline worker operation');
  const recordings = new Set(cases.map(item => item.recording.path));
  const inputs = Object.fromEntries(Object.entries(plan.inputs).filter(([file]) => !file.endsWith('.gz') || recordings.has(file)));
  return { ...plan, inputs, cases, routes: cases.map(item => item.entry) };
}

async function serve() {
  const { createServer: createVite } = await import('../../../web/node_modules/vite/dist/node/index.js');
  const build = browserCalculationBuild(root, { XUANYU_BROWSER_CALCULATION: '1' });
  const files = new Map();
  build.plugin.buildStart.call({ emitFile(file) { files.set('/' + file.fileName, file.source); } });
  // Use the real Vite module graph and the production asset generator. The
  // offline harness supplies only the same calculation manifest and local files.
  const vite = await createVite({
    root: path.join(root, 'web'), configFile: path.join(root, 'web/vite.config.ts'), configLoader: 'runner',
    optimizeDeps: { noDiscovery: true, include: ['react', 'react-dom', 'react-dom/client', 'react/jsx-runtime',
      'react/jsx-dev-runtime', 'tz-lookup', 'lunar-javascript', 'geomagnetism', 'qrcode', '@amap/amap-jsapi-loader'] },
    server: { middlewareMode: true, hmr: false, watch: null },
  });
  const server = createServer((request, response) => {
    const pathname = new URL(request.url, origin).pathname;
    if (pathname === page) {
      response.setHeader('Content-Type', 'text/html');
      response.end('<!doctype html><title>WASM worker audit</title><script>window.__HOROSA_BROWSER_CALCULATION__=' +
        JSON.stringify(build.assets) + '<\/script>');
    } else if (pathname.startsWith('/api/') || pathname.startsWith('/predict/')) {
      console.error('Unexpected network calculation: ' + pathname); response.writeHead(503); response.end();
    } else if (files.has(pathname)) {
      const bytes = files.get(pathname);
      response.writeHead(200, { 'Content-Type': pathname.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream',
        'Content-Length': bytes.length });
      response.end(bytes);
    } else vite.middlewares(request, response);
  });
  server.listen(port, '127.0.0.1', () => console.log('offline preview ready'));
}

async function startPreview() {
  const child = spawn('python', ['-B', path.join(root, 'scripts/run-owned.py'), '--replace', 'port-' + port,
    '--stop-on-stdin-close', '--', process.execPath, fileURLToPath(import.meta.url), '--serve'], {
    cwd: root, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true,
    env: { ...process.env, XUANYU_WEB_AUTOSTART: '0', XUANYU_BROWSER_CALCULATION: '1' },
  });
  const ended = once(child, 'close');
  let log = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => { log = (log + chunk).slice(-4000); });
  const close = async () => {
    child.stdin.end();
    const [code] = await ended;
    if (code !== 0) throw Error('Owned offline preview exit ' + code + ': ' + log);
    await verifyReleasedPort(origin);
  };
  try {
    const deadline = Date.now() + 120000;
    while (Date.now() < deadline && child.exitCode === null) {
      try {
        const response = await fetch(origin + page, { signal: AbortSignal.timeout(3000) });
        if (response.ok && (await response.text()).includes('WASM worker audit')) return close;
      } catch { /* Vite is starting the dedicated listener. */ }
      await delay(200);
    }
    throw Error('Offline preview failed to start: ' + log);
  } catch (error) { await close(); throw error; }
}

// Executed in a real browser before the network is disabled. Observe worker
// messages without altering any request, response, calculation, or transport.
async function initialise() {
  globalThis.XUANYU_API_BASE_URL = '';
  globalThis.wasmResponses = new Map();
  globalThis.wasmRequests = new Map();
  const NativeWorker = window.Worker;
  window.Worker = class extends NativeWorker {
    constructor(...args) {
      super(...args);
      this.addEventListener('message', ({ data }) => {
        if (typeof data?.status === 'number') wasmResponses.set(data.id, data);
      });
    }
    postMessage(data, ...transfer) {
      if (data?.path) wasmRequests.set(data.id, data);
      return super.postMessage(data, ...transfer);
    }
  };
  const [api, bridge, downloads] = await Promise.all([import('/src/platform/apiTransport.ts'),
    import('/src/platform/tauriBridge.ts'), import('/src/platform/browserCalculationDownloads.ts')]);
  if (!api.usesBrowserCalculation()) throw Error('Production browser calculation branch inactive');
  globalThis.audit = { bridge, downloads };
  await downloads.downloadBrowserCalculationCache('core');
  await downloads.downloadBrowserCalculationCache('history');
  return { wasm: globalThis.__HOROSA_BROWSER_CALCULATION__.wasm, cache: await downloads.inspectBrowserCalculationCache() };
}

async function capture(entry, kind, sourceText, endpoint, parseParameters) {
  wasmRequests.clear(); wasmResponses.clear();
  const params = parseParameters(sourceText);
  let consumer;
  try {
    const value = kind === 'pc' ? await audit.bridge.pcOperation({ version: 1, operation: entry, params })
      : await audit.bridge.invokeUniversalBackendRpc(entry, params);
    consumer = { value: JSON.stringify(value) };
  } catch (error) { consumer = { error: error.message }; }
  if (wasmRequests.size !== 1 || wasmResponses.size !== 1) throw Error('Expected exactly one production worker request and response');
  const request = wasmRequests.values().next().value, observed = wasmResponses.get(request.id);
  if (request.path !== endpoint || !observed) throw Error('Production worker operation differs');
  return { requestText: request.body, httpStatus: observed.status, decodedText: observed.json, consumer };
}

export async function openOfflineWorker(plan, sourceProject) {
  const candidate = { path: realpathSync(wasmPath), sha256: sha(readFileSync(wasmPath)) };
  const closePreview = await startPreview(), browser = new BrowserSession();
  const close = async () => {
    try { await browser.close(); } finally { await closePreview(); }
    if (sha(readFileSync(wasmPath)) !== candidate.sha256) throw Error('WASM changed during the offline worker run');
  };
  const evaluate = async expression => {
    const call = await browser.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, 180000);
    if (call.exceptionDetails) throw Error(call.exceptionDetails.exception?.description ?? call.exceptionDetails.text);
    return call.result.value;
  };
  const request = (item, input) => {
    const args = [item.entry, item.api, input, item.endpoint].map(arg => JSON.stringify(arg)).join(',');
    return evaluate('(' + capture.toString() + ')(' + args + ',(' + parseSourceParameters.toString() + '))');
  };
  try {
    await browser.open();
    const { product } = await browser.send('Browser.getVersion');
    await browser.navigate(origin + page, 'document.title === "WASM worker audit"');
    const seeded = await evaluate('(' + initialise.toString() + ')()');
    const cache = seeded.cache;
    if (seeded.wasm.sha256 !== candidate.sha256 || !cache.available ||
        cache.core.cachedFiles !== cache.core.totalFiles || cache.history.cachedFiles !== cache.history.totalFiles)
      throw Error('The browser cache did not receive the complete pinned calculation engine');
    // Import the worker itself while online. Its actual calculation payload
    // remains useful after the subsequent independent offline network probe.
    const first = plan.cases[0], oracle = referenceRow(readReferenceShard(first.recording.path, first.recording.sha256, sourceProject), first);
    const warmup = await request(first, oracle.requestText);
    if (warmup.httpStatus !== 200) throw Error('Could not initialise the production worker');
    await browser.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    const offline = await evaluate("(async()=>{try{await fetch('/__technique-offline-ready?uncached=1',{cache:'no-store'});return false}catch{return true}})()");
    if (!offline) throw Error('Chromium can still reach an uncached network URL');
    return { candidate, engine: { origin, product, offline, cache, wasm: seeded.wasm, warmup: { sourceId: first.sourceId,
      requestSha256: oracle.requestSha256, responseSha256: sha(warmup.decodedText) } }, request, close };
  } catch (error) { await close(); throw error; }
}

if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv[2] === '--serve') await serve();
