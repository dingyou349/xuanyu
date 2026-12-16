import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { connect } from 'node:net';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { BrowserSession } from './browser-session.mjs';
import { compareCandidateIdentity } from '../../reference-test-workflow/adapters/identity.mjs';
import { root } from './technique-consumer-cases.mjs';
import { parseSourceParameters } from './technique-consumer-json.mjs';

export function localOrigin(value) {
  const url = new URL(value);
  if (url.origin !== value || url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || !url.port) {
    throw Error('Expected an explicit IPv4 loopback HTTP origin');
  }
  return value;
}

export function verifyBrowserCandidate(identityFile, origin) {
  const expected = JSON.parse(readFileSync(identityFile, 'utf8').replace(/^\uFEFF/, ''));
  const observed = JSON.parse(execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
    '-File', path.join(root, 'scripts/reference-test-workflow/adapters/candidate-identity.ps1'),
    '-ProcessId', String(expected.pid), '-Port', String(expected.port)], { encoding: 'utf8', windowsHide: true, timeout: 45000 }));
  const checked = compareCandidateIdentity({ origin, expected, observed });
  if (!checked.ok) throw Error(checked.issues.join(', '));
  return { path: observed.executablePath, sha256: observed.sha256, pid: observed.pid, port: observed.port, startTicks: observed.startTicks };
}

async function probe(origin, pathname) {
  const response = await fetch(origin + pathname, { redirect: 'error', signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw Error('Local preview probe failed ' + response.status);
  return await response.json();
}

export async function verifyReleasedPort(origin, { timeoutMs = 5000 } = {}) {
  const url = new URL(origin);
  const deadline = Date.now() + timeoutMs;
  const released = () => new Promise((resolve, reject) => {
    const socket = connect({ host: url.hostname, port: Number(url.port) });
    socket.once('connect', () => { socket.destroy(); resolve(false); });
    socket.once('error', error => error.code === 'ECONNREFUSED' ? resolve(true) : reject(error));
    socket.setTimeout(2000, () => { socket.destroy(); reject(Error('Unable to confirm owned preview port release')); });
  });
  // Windows may finish closing the listener after the owned job has exited.
  while (!(await released())) {
    if (Date.now() >= deadline) throw Error('Owned preview port is still listening');
    await delay(100);
  }
}

async function startPreview(candidateOrigin, port) {
  const web = path.join(root, 'web'), origin = 'http://127.0.0.1:' + port;
  if (origin === candidateOrigin) throw Error('Candidate and preview must use different ports');
  const child = spawn('python', ['-B', path.join(root, 'scripts/run-owned.py'), '--claim', 'port-' + port,
    '--stop-on-stdin-close', '--', process.execPath, path.join(web, 'node_modules/vite/bin/vite.js'), web,
    '--config', path.join(web, 'vite.config.ts'), '--host', '127.0.0.1', '--port', port, '--strictPort'],
  { cwd: root, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true,
    env: { ...process.env, XUANYU_WEB_AUTOSTART: '0', XUANYU_API_TARGET: candidateOrigin, XUANYU_PREDICT_TARGET: candidateOrigin,
      XUANYU_ACCOUNT_API_TARGET: candidateOrigin, XUANYU_GATEWAY_TARGET: candidateOrigin } });
  const ended = once(child, 'close');
  let log = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => { log = (log + chunk).slice(-4000); });
  const close = async () => {
    child.stdin.end();
    const [exitCode] = await ended;
    if (exitCode !== 0) throw Error('Owned preview exited with ' + exitCode + ': ' + log);
    await verifyReleasedPort(origin);
  };
  try {
    const deadline = Date.now() + 360000;
    while (Date.now() < deadline && child.exitCode === null) {
      try {
        await probe(origin, '/api/v1/version');
        // Cold Vite dependency scanning can delay the first module request by minutes.
        for (const file of ['/@vite/client', '/src/platform/tauriBridge.ts']) {
          const response = await fetch(origin + file, { signal: AbortSignal.timeout(10000) });
          if (!response.ok || !(await response.text()).length) throw Error('Incomplete Vite module ' + file);
        }
        return { origin, close };
      } catch { await delay(300); }
    }
    throw Error('Could not start the owned Web preview: ' + log);
  } catch (error) { await close(); throw error; }
}

// This callback is executed in Chromium. The calculation and error handling belong to the
// shipped Web module. Network observations below use CDP to retain the exact request and reply.
async function invokeWebBridge(api, entry, sourceText, parseParameters) {
  const bridge = await import('/src/platform/tauriBridge.ts');
  try {
    const params = parseParameters(sourceText);
    const result = api === 'pc' ? await bridge.pcOperation({ version: 1, operation: entry, params })
      : await bridge.invokeUniversalBackendRpc(entry, params);
    return { value: JSON.stringify(result) };
  } catch (error) { return { error: error.message }; }
}

export async function openConsumerBrowser(candidateOrigin, browserOrigin, previewPort = '18951') {
  const preview = browserOrigin ? { origin: localOrigin(browserOrigin), close: async () => {} }
    : await startPreview(candidateOrigin, previewPort);
  const browser = new BrowserSession();
  const close = async () => { try { await browser.close(); } finally { await preview.close(); } };
  try {
    const identityPath = '/api/v1/reference/java/horosaIdentity';
    const direct = await probe(candidateOrigin, identityPath), proxied = await probe(preview.origin, identityPath);
    if (JSON.stringify(direct) !== JSON.stringify(proxied) || (browserOrigin && !direct.nonce)) {
      throw Error('The preview must forward to the owned candidate; an external preview requires a candidate launch nonce');
    }
    await browser.open();
    // Load a same-origin document without mounting competing workbench requests.
    await browser.send('Network.enable', { maxTotalBufferSize: 96 * 1024 * 1024, maxResourceBufferSize: 48 * 1024 * 1024, maxPostDataSize: 1024 * 1024 });
    await browser.send('Page.navigate', { url: preview.origin + '/api/v1/version' }, 180000);
    await browser.waitFor('location.origin === ' + JSON.stringify(preview.origin) + " && document.readyState === 'complete'");
    const state = await browser.waitFor(`(() => {
      if (!window.__consumerBridge) {
        window.__consumerBridge = { ready: false };
        import('/src/platform/tauriBridge.ts').then(m => {
          window.__consumerBridge = typeof m.invokeUniversalBackendRpc === 'function' ? { ready: true } : { error: 'Web RPC export missing' };
        }).catch(e => { window.__consumerBridge = { error: String(e) }; });
      }
      return (window.__consumerBridge.ready || window.__consumerBridge.error) && window.__consumerBridge;
    })()`, { timeout: 300000, label: 'production Web calculation bridge' });
    if (!state.ready) throw Error('Could not load the production Web bridge: ' + state.error);
    return { browser, origin: preview.origin, close, async request(item, input) {
      browser.events.length = 0;
      const args = [item.api, item.entry, input].map(arg => JSON.stringify(arg)).join(',');
      const expression = '(' + invokeWebBridge.toString() + ')(' + args + ',(' + parseSourceParameters.toString() + '))';
      const invocation = await browser.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, 150000);
      if (invocation.exceptionDetails) throw Error(invocation.exceptionDetails.exception?.description ?? invocation.exceptionDetails.text);
      const consumer = invocation.result.value;
      const posts = browser.events.filter(event => event.method === 'Network.requestWillBeSent' &&
        event.params.request.method === 'POST' && event.params.request.url === preview.origin + item.endpoint);
      if (posts.length !== 1) throw Error('Expected one calculation POST, observed ' + posts.length + ' (' + (consumer?.error ?? 'no error') + ')');
      const { requestId, request } = posts[0].params;
      const reply = browser.events.find(event => event.method === 'Network.responseReceived' && event.params.requestId === requestId);
      if (!reply) throw Error('Missing calculation response');
      const payload = await browser.send('Network.getResponseBody', { requestId });
      const decodedText = payload.base64Encoded ? Buffer.from(payload.body, 'base64').toString('utf8') : payload.body;
      const requestText = request.postData ?? (await browser.send('Network.getRequestPostData', { requestId })).postData;
      return { httpStatus: reply.params.response.status, decodedText, consumer, requestText };
    } };
  } catch (error) { await close(); throw error; }
}
