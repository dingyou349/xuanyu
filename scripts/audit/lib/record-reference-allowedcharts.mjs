import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import Module, { createRequire } from 'node:module';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';

import { postJson } from './technique-http.mjs';

const fixtures = new URL('../fixtures/', import.meta.url);
const suites = [
  ['access', 'allowedcharts-v315.json', 45],
  ['search', 'allowedcharts-search-v315.json', 12],
];

async function referenceTransport(src, origin) {
  const ui = path.join(src, 'astrostudyui');
  const require = createRequire(path.join(ui, 'package.json'));
  const { build } = require('esbuild');
  // Resolve both the compiler and all decoder dependencies from the checkout that owns them.
  const result = await build({
    absWorkingDir: ui,
    stdin: { contents: 'export { decryptRSA } from "./src/utils/rsahelper";', resolveDir: ui, sourcefile: 'allowedcharts-decoder.js' },
    bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent',
  });
  const file = path.join(ui, 'allowedcharts-decoder.cjs');
  const module = new Module(file);
  module.filename = file;
  module.require = require;
  module._compile(result.outputFiles[0].text, file);
  const constants = readFileSync(path.join(ui, 'src/utils/constants.js'), 'utf8');
  const setting = name => {
    const value = new RegExp(`export const ${name} = ['"]([^'"]+)`).exec(constants)?.[1];
    if (!value) throw Error('Reference UI constant missing: ' + name);
    return value;
  };
  const base = { ClientChannel: setting('ClientChannel'), ClientApp: setting('ClientApp'), ClientVer: setting('ClientVer') };
  const prefix = setting('SignatureKey') + base.ClientChannel + base.ClientApp + base.ClientVer;
  return (endpoint, params, token = '') => {
    const requestText = JSON.stringify(params);
    const Signature = createHash('sha256').update(token + prefix + requestText).digest('hex');
    return postJson({ origin, endpoint, requestText, headers: { ...base, Token: token, Signature },
      decode: (text, headers) => headers.encrypted === '1' ? module.exports.decryptRSA(text) : text });
  };
}

async function record() {
  const { src, origin, users, requireHistoricalMatch } = JSON.parse(process.env.AR_PLAN ?? '{}');
  const password = process.env.AR_SYNTHETIC_PASSWORD;
  // Reject arbitrary URLs before loading the upstream client or sending account credentials.
  if (typeof origin !== 'string' || !/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}\/?$/.test(origin) ||
      !new URL(origin).port || !path.isAbsolute(src) || !password ||
      !users || typeof users.A !== 'string' || !users.A || typeof users.B !== 'string' || !users.B || users.A === users.B) {
    throw Error('Expected an isolated loopback origin, a source checkout and two synthetic principals');
  }
  const send = await referenceTransport(src, origin);
  const tokens = { anon: '' };
  const login = {};
  for (const role of ['A', 'B']) {
    // Login responses contain tokens. Retain only the status and the matching-principal check.
    try {
      const response = await send('/user/login', { LoginId: users[role], Pwd: password });
      const { ResultCode, Result } = JSON.parse(response.decodedText);
      const identity = Result?.User?.loginId ?? Result?.User?.LoginId ?? Result?.User?.uid;
      if (response.httpStatus !== 200 || ResultCode !== 0 || identity !== users[role] || typeof Result.Token !== 'string' || !Result.Token) {
        throw Error();
      }
      tokens[role] = Result.Token;
      login[role] = { status: response.httpStatus, resultCode: ResultCode, matchingPrincipal: true };
    } catch {
      throw Error('Synthetic reference login failed for role ' + role);
    }
  }
  const rows = [], changedFromSeed = [];
  for (const [suite, name, count] of suites) {
    const fixture = JSON.parse(readFileSync(new URL(name, fixtures), 'utf8'));
    const seed = new Map(fixture.seed.map(row => [row.cid, row]));
    if (fixture.endpoint !== '/allowedcharts' || fixture.method !== 'POST' || fixture.cases.length !== count ||
        new Set(fixture.cases.map(item => item.id)).size !== count) throw Error('Unexpected recording fixture: ' + suite);
    for (const item of fixture.cases) {
      if (!Object.hasOwn(tokens, item.role)) throw Error('Unknown synthetic role in ' + suite);
      const response = await send(fixture.endpoint, item.request, tokens[item.role]);
      const list = item.rows.map(id => seed.get(id));
      const expected = { ResultCode: 0, Result: item.total === null ? list : { List: list, Total: item.total } };
      if (list.includes(undefined)) throw Error('Unknown seed row in ' + suite + '/' + item.id);
      const matches = response.httpStatus === 200 && response.encrypted && response.decodedSha256 === item.decodedSha256 &&
        isDeepStrictEqual(JSON.parse(response.decodedText), expected);
      if (!matches) {
        if (requireHistoricalMatch !== false) throw Error('Source reply differs from the reviewed fixture: ' + suite + '/' + item.id);
        changedFromSeed.push({ suite, id: item.id, observedStatus: response.httpStatus,
          expectedDecodedSha256: item.decodedSha256, observedDecodedSha256: response.decodedSha256 });
      }
      rows.push({ suite, id: item.id, role: item.role, endpoint: fixture.endpoint, ...response });
    }
  }
  return { login, rows, changedFromSeed };
}

console.log(JSON.stringify(await record()));
