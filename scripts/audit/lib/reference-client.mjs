import { readFile } from 'node:fs/promises';
import { createHash, createDecipheriv } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';

/** Uses the reference's own public request signature and response decoder, never an account token. */
export async function createReferenceClient(directory, java = 'http://127.0.0.1:9999', python = 'http://127.0.0.1:8899') {
  const source = await readFile(path.join(directory, 'astrostudyui/src/utils/constants.js'), 'utf8');
  const get = key => {
    const value = source.match(new RegExp(`export const ${key} = ['"]([^'"]+)`))?.[1];
    if (!value) throw Error(`Reference protocol constant missing: ${key}`);
    return value;
  };
  const headerBase = { ClientChannel: get('ClientChannel'), ClientApp: get('ClientApp'), ClientVer: get('ClientVer') };
  const signatureKey = get('SignatureKey');
  const rsaSource = await readFile(path.join(directory, 'astrostudyui/src/utils/rsahelper.js'), 'utf8');
  const modulus = rsaSource.match(/let modulus="([A-Fa-f0-9]+)"/)?.[1];
  if (!modulus) throw Error('Reference RSA protocol changed');
  const require = createRequire(path.join(directory, 'astrostudyui/package.json'));
  const RSA = require('js-rsa');
  const pair = new RSA.RSAKeyPair('10001', '10001', modulus, 2048);
  return async (endpoint, params, isPython = false) => {
    const body = JSON.stringify(params);
    const signature = createHash('sha256').update(signatureKey + headerBase.ClientChannel + headerBase.ClientApp + headerBase.ClientVer + body).digest('hex');
    const response = await fetch((isPython ? python : java) + endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...headerBase, Signature: signature }, body,
      signal: AbortSignal.timeout(120000),
    });
    let text = await response.text();
    if (response.headers.get('Encrypted') === '1') {
      const [data, key] = text.split(',');
      if (!data || !key) throw Error(`Invalid reference response envelope: ${endpoint}`);
      const decoded = RSA.decryptedString(pair, Buffer.from(key, 'base64').toString('hex'));
      const aesKey = Buffer.from(decoded.slice(0, 16).split('').reverse().join(''));
      const decipher = createDecipheriv('aes-128-ecb', aesKey, null);
      text = Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
    }
    let data;
    try { data = JSON.parse(text); } catch { throw Error(`Reference returned non-JSON data: ${endpoint}, HTTP ${response.status}`); }
    return { status: response.status, data };
  };
}

export function exactDifferences(expected, actual, max = 20) {
  let count = 0, numericCount = 0, maximumNumericDelta = 0;
  const examples = [];
  function visit(left, right, pointer) {
    if (left === right) return;
    if (left && right && typeof left === 'object' && typeof right === 'object' && Array.isArray(left) === Array.isArray(right)) {
      for (const key of new Set([...Object.keys(left), ...Object.keys(right)])) visit(left[key], right[key], `${pointer}/${key}`);
      return;
    }
    count++;
    if (typeof left === 'number' && typeof right === 'number') {
      numericCount++; maximumNumericDelta = Math.max(maximumNumericDelta, Math.abs(left - right));
    }
    if (examples.length < max) examples.push({ path: pointer, expected: left, actual: right });
  }
  visit(expected, actual, '');
  return { count, numericCount, maximumNumericDelta, examples };
}
