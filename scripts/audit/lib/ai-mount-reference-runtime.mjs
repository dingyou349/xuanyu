import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { request } from 'node:http';
import Module, { createRequire } from 'node:module';
import path from 'node:path';
import vm from 'node:vm';
import { SAVED_CASE_REFERENCE_EXPORTS } from './ai-mount-reference-saved-cases.mjs';

const ENTRY = `
export { getAnalysisTechniqueContexts, ANALYSIS_CHART_TECHNIQUES, ANALYSIS_CASE_TECHNIQUES,
  getPairSynastryText, __resetPairSynastryCacheForTests, regenerateCaseTechniqueSnapshot } from './src/utils/aiAnalysisContext';
export { rememberAshtakootaMaleSide } from './src/utils/indiaExtraTables';
export { setKentangRootOverride } from './src/integrations/kentang/serviceRoot';
export { clearRegisteredProcessCaches } from './src/utils/processCacheRegistry';
export { buildSourceFromArgs } from './src/utils/aiTools/tools/castTechnique';
export { buildFieldObject, buildSnapshotMetaFromRecord } from './src/utils/aiAnalysisContext/recordFields';
export { fetchChartResultForRecord } from './src/utils/aiAnalysisContext/chartParams';
export { getTechniqueAliasList } from './src/utils/aiAnalysisContext/techniqueKey';
export { clearModuleAISnapshot, saveModuleAISnapshot } from './src/utils/moduleAiSnapshot';
export { default as ReferenceChart13 } from './src/components/hellenastro/AstroChart13';
export { default as ReferenceHarmonic } from './src/components/auxchart/AstroHarmonicLab';
export { default as ReferenceDraconic } from './src/components/auxchart/AstroDraconicLab';
export { default as ReferenceRelocation } from './src/components/auxchart/AstroRelocationLab';
export { default as ReferenceTransform } from './src/components/auxchart/AstroTransformLab';
export { default as ReferenceZodiac } from './src/components/auxchart/AstroZodiacLab';
${SAVED_CASE_REFERENCE_EXPORTS}
`;
export const mountSha256 = value => createHash('sha256').update(value).digest('hex');

export function mountedCaptureFiles(version, phase = 'complete') {
  if (version === 'v3.14.0' && phase === 'complete') return { bodies: 'bodies.json.gz', http: 'http.json.gz' };
  if (version === 'v3.15.0') {
    const suffix = { complete: '-v315.json.gz', checkpoint: '-v315.partial.json.gz', boundaries: '-v315-boundaries.json.gz' }[phase];
    if (!suffix) throw Error(`Unsupported reference mount capture phase: ${phase}`);
    return { bodies: `bodies${suffix}`, http: `http${suffix}` };
  }
  throw Error(`Unsupported reference mount version: ${version}`);
}

export function referenceBackendClockHeaders(version, now, offsetMinutes) {
  if (version !== 'v3.15.0') return {};
  return { 'X-Horosa-Now': String(Date.parse(now)), 'X-Horosa-Now-Offset': String(offsetMinutes) };
}

export function validateMountCapture(bodies, variants, traces) {
  const missing = [...bodies, ...variants].filter(row => row.status !== 'ready' || !row.content);
  if (missing.length) throw Error(`Reference did not produce complete bodies: ${missing.map(row => row.id || `${row.scope}/${row.key}`).join(', ')}`);
  for (const { scope, key, id, trace } of traces) {
    for (const request of trace) {
      const label = `${id || `${scope}/${key}`} ${request.server} ${request.endpoint}`;
      if (request.error || request.status !== 200 || !request.responseSha256) throw Error(`Invalid reference response: ${label}`);
      if (request.server === 'assets') continue;
      const raw = request.decodedText ?? Buffer.from(request.responseBodyBase64, 'base64').toString('utf8');
      const response = JSON.parse(raw);
      if (response.ResultCode !== 0 || response.Result == null) throw Error(`Reference calculation did not complete: ${label}`);
    }
  }
}

async function bundleHeadless(ui, entry) {
  const script = path.join(ui, 'headless/build.js');
  const require = createRequire(script);
  const esbuildPath = path.join(ui, 'node_modules/esbuild');
  const esbuild = require(esbuildPath);
  let bundle;
  const captureDecodedResponse = {
    name: 'record-mount-response',
    setup(build) {
      build.onLoad({ filter: /[\\/]src[\\/]utils[\\/]request\.js$/ }, args => {
        const source = fs.readFileSync(args.path, 'utf8');
        const encryption = 'opts.body = encrypt(opts.body);';
        const decryption = 'rsptxt = await decryptResponse(rsptxt, response);';
        if (source.split(encryption).length !== 2 || source.split(decryption).length !== 2) throw Error('Reference request capture site changed');
        return { contents: source
          .replace(encryption, `const mountPlainBody = opts.body; ${encryption} globalThis.__recordMountRequest(mountPlainBody, opts.body);`)
          .replace(decryption, decryption + ' globalThis.__recordMountDecodedResponse(response, rsptxt);'), loader: 'jsx' };
      });
    },
  };
  const buildRequire = name => {
    if (name === 'fs') return { ...fs, mkdirSync() {}, writeFileSync() {}, renameSync() {}, unlinkSync() {} };
    if (name !== esbuildPath) return require(name);
    return { build: async ({ entryPoints: _entry, outfile: _out, ...options }) => {
      const result = await esbuild.build({
        ...options,
        stdin: { resolveDir: ui, sourcefile: 'mount-reference-entry.js', contents: entry },
        plugins: [captureDecodedResponse, ...options.plugins],
        write: false,
      });
      bundle = result.outputFiles[0].text;
    } };
  };
  const builder = { exports: {} };
  const source = fs.readFileSync(script, 'utf8').replace(/^#![^\n]*\n/, '');
  vm.runInThisContext(Module.wrap(source), { filename: script })(builder.exports, buildRequire, builder, script, path.dirname(script));
  await builder.exports.build({ quiet: true });
  if (!bundle) throw Error('Reference headless compiler produced no bundle');
  return { bundle, require };
}

function localResponse(url, method, headers, body, signal) {
  return new Promise((resolve, reject) => {
    const req = request(url, { method, headers: Object.fromEntries(headers), signal }, res => {
      const buffers = [];
      res.on('data', chunk => buffers.push(chunk));
      res.on('error', reject);
      res.on('end', () => resolve({ status: res.statusCode, statusText: res.statusMessage, headers: res.headers, bytes: Buffer.concat(buffers) }));
    });
    req.on('error', reject);
    req.end(body);
  });
}

export async function createMountReferenceRuntime({ ui, javaOrigin, pythonOrigin, assetsOrigin, now, backendClockHeaders = {}, entry = ENTRY, captureWire = false }) {
  const { bundle, require } = await bundleHeadless(ui, entry);
  const { JSDOM } = require('jsdom');
  const { indexedDB, IDBKeyRange } = require('fake-indexeddb');
  const dom = new JSDOM('<!doctype html><html><body></body></html>', {
    url: `${assetsOrigin}/?srv=${encodeURIComponent(javaOrigin)}`, pretendToBeVisual: true,
  });
  const w = dom.window;
  const RealDate = globalThis.Date;
  const epoch = RealDate.parse(now);
  const allowed = new Set([javaOrigin, pythonOrigin, assetsOrigin]);
  const responseRecords = new WeakMap();
  const requestBodies = new Map();
  const originals = new Map();
  let trace = [];
  const setGlobal = (key, value) => {
    if (!originals.has(key)) originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  };
  function close() {
    w.close();
    for (const [key, old] of originals) {
      if (old) Object.defineProperty(globalThis, key, old);
      else delete globalThis[key];
    }
  }
  async function tracedFetch(input, init = {}) {
    const url = new URL(input instanceof Request ? input.url : String(input), w.location);
    if (!allowed.has(url.origin) || url.username || url.password || url.hash) {
      throw Error(`Reference capture only allows the configured local services: ${url.origin}${url.pathname}`);
    }
    if ([...url.searchParams.keys()].some(key => /token|password|signature|api.?key/i.test(key))) {
      throw Error('Reference capture refused to record credentials in a request URL');
    }
    const method = init.method ?? (input instanceof Request ? input.method : 'GET');
    const headers = new Headers(init.headers ?? (input instanceof Request ? input.headers : undefined));
    const server = url.origin === javaOrigin ? 'java' : url.origin === pythonOrigin ? 'python' : 'assets';
    if (server !== 'assets') {
      for (const [key, value] of Object.entries(backendClockHeaders)) headers.set(key, value);
    }
    const body = init.body ?? (input instanceof Request && input.body ? await input.text() : undefined);
    if (body !== undefined && typeof body !== 'string') throw Error('Expected a text reference request');
    const signal = init.signal ?? (input instanceof Request ? input.signal : undefined);
    const timeout = AbortSignal.timeout(35_000);
    const clearBody = requestBodies.get(body) ?? body;
    if (clearBody !== undefined && /"(?:token|password|signature|api.?key|authorization)"\s*:/i.test(clearBody)) throw Error('Reference capture refused to record credentials in a request body');
    const row = { server,
      endpoint: url.pathname + url.search, method,
      ...(clearBody === undefined ? {} : { requestText: clearBody, wireRequestSha256: mountSha256(body) }) };
    trace.push(row);
    try {
      const raw = await localResponse(url, method, headers, body, signal ? AbortSignal.any([signal, timeout]) : timeout);
      const response = new Response([204, 205, 304].includes(raw.status) || method === 'HEAD' ? null : raw.bytes, raw);
      Object.defineProperty(response, 'url', { value: url.href });
      row.status = raw.status;
      if (captureWire) {
        row.encryption = String(raw.headers.encrypted || '0');
        if (body !== undefined) row.wireRequestBase64 = Buffer.from(body).toString('base64');
      }
      row.responseSha256 = mountSha256(raw.bytes);
      row.responseBodyBase64 = raw.bytes.toString('base64');
      if ((raw.headers['content-type'] || '').includes('json') && !raw.headers.encrypted) row.decodedText = raw.bytes.toString('utf8');
      responseRecords.set(response, row);
      return response;
    } catch (error) {
      row.error = error instanceof Error ? error.message : String(error);
      throw error;
    }
  }
  try {
    setGlobal('window', w);
    for (const key of ['document', 'navigator', 'location', 'history', 'HTMLElement', 'Element', 'Node', 'Event',
      'CustomEvent', 'MouseEvent', 'KeyboardEvent', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame',
      'DOMParser', 'XMLSerializer', 'MutationObserver', 'Blob', 'FileReader', 'File', 'Image', 'screen', 'sessionStorage', 'localStorage']) {
      if (w[key] !== undefined) setGlobal(key, w[key]);
    }
    setGlobal('indexedDB', indexedDB);
    setGlobal('IDBKeyRange', IDBKeyRange);
    w.matchMedia = media => ({ matches: false, media, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
    setGlobal('matchMedia', w.matchMedia);
    w.localStorage.setItem('horosaBackendIdentityOff', '1');
    w.fetch = tracedFetch;
    setGlobal('fetch', tracedFetch);
    setGlobal('__recordMountRequest', (clear, wire) => {
      if (typeof clear === 'string' && typeof wire === 'string') requestBodies.set(wire, clear);
    });
    setGlobal('__recordMountDecodedResponse', (response, text) => {
      const row = responseRecords.get(response);
      if (row) row.decodedText = text;
    });
    w.Date = class extends RealDate {
      constructor(...args) { super(...(args.length ? args : [epoch])); }
      static now() { return epoch; }
    };
    setGlobal('Date', w.Date);
    const filename = path.join(ui, 'mount-reference-entry.cjs');
    const instance = new Module(filename);
    instance.filename = filename;
    instance.paths = Module._nodeModulePaths(ui);
    instance._compile(bundle, filename);
    const api = instance.exports;
    api.setKentangRootOverride(pythonOrigin);
    return {
      api,
      bundleSha256: mountSha256(bundle),
      takeTrace() { const rows = trace; trace = []; requestBodies.clear(); return rows; },
      close,
    };
  } catch (error) {
    close();
    throw error;
  }
}
