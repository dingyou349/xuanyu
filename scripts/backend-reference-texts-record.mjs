// Capture the two actual reference endpoints. All requests are read-only and
// use synthetic empty bodies. No production Rust output contributes to the
// expected results. Set XUANYU_REFERENCE_* to reproduce against another
// already running reference instance and its corresponding runtime artifacts.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../web/node_modules/esbuild/lib/main.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const reference = process.env.XUANYU_REFERENCE_ROOT || path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const ui = path.join(reference, 'astrostudyui/src');
const source = file => readFileSync(path.join(reference, file));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const hashes = files => Object.fromEntries(files.map(file => [file, sha(source(file))]));
const constants = readFileSync(path.join(ui, 'utils/constants.js'), 'utf8');
const setting = name => {
  const value = new RegExp(`export const ${name} = '([^']*)'`).exec(constants)?.[1];
  if (!value) throw Error(`Missing reference request setting ${name}`);
  return value;
};
const bundled = await build({ stdin: { contents: `export { decryptRSA } from ${JSON.stringify(path.join(ui, 'utils/rsahelper'))};`, resolveDir: ui, sourcefile: 'reference-texts-rsa.js' }, bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent' });
const mod = new Module(path.join(root, 'reference-texts-rsa.cjs'));
mod.filename = path.join(root, 'reference-texts-rsa.cjs');
mod.paths = Module._nodeModulePaths(root);
mod._compile(bundled.outputFiles[0].text, mod.filename);
const headers = { 'Content-Type': 'application/json; charset=UTF-8', Token: '', ClientChannel: setting('ClientChannel'), ClientApp: setting('ClientApp'), ClientVer: setting('ClientVer') };
const body = '{}';
headers.Signature = sha(setting('SignatureKey') + headers.ClientChannel + headers.ClientApp + headers.ClientVer + body);
const javaBase = process.env.XUANYU_REFERENCE_JAVA || 'http://127.0.0.1:9999';
const pyBase = process.env.XUANYU_REFERENCE_PYTHON || 'http://127.0.0.1:8899';
const java = await fetch(`${javaBase}/ziwei/rules`, { method: 'POST', headers, body, signal: AbortSignal.timeout(60000) });
const raw = await java.text();
const decoded = JSON.parse(java.headers.get('Encrypted') === '1' ? mod.exports.decryptRSA(raw) : raw);
if (!java.ok || decoded.ResultCode !== 0 || !decoded.Result?.ZWRules || !decoded.Result?.ZWRuleSihua) throw Error(`Java /ziwei/rules unavailable: ${java.status} ${JSON.stringify(decoded)}`);
const python = await fetch(`${pyBase}/cetian/texts`, { signal: AbortSignal.timeout(60000) });
const texts = await python.json();
if (!python.ok || texts.ResultCode !== 0 || !texts.Result?.texts) throw Error(`Python /cetian/texts unavailable: ${python.status} ${JSON.stringify(texts)}`);

const javaFiles = ['astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/controller/ZiWeiController.java', 'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/helper/ZWRulesHelper.java', 'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/helper/zwrules.json', 'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/helper/zwrulesihua.json'];
const pyFiles = ['astropy/websrv/webcetiansrv.py', 'astropy/astrostudy/cetian_yiyu_texts.py'];
const artifact = process.env.XUANYU_REFERENCE_JAVA_ARTIFACT;
const runtimePy = process.env.XUANYU_REFERENCE_PYTHON_TEXTS;
const javaResult = { source: 'Running reference Java /ziwei/rules; complete decoded Result', sourceHashes: hashes(javaFiles), runtimeArtifact: artifact ? { file: path.basename(artifact), sha256: sha(readFileSync(artifact)) } : null, expected: decoded.Result };
const pyResult = { source: 'Running reference Python /cetian/texts; complete Result', sourceHashes: hashes(pyFiles), runtimeSource: runtimePy ? { file: path.basename(runtimePy), sha256: sha(readFileSync(runtimePy)) } : null, expected: texts.Result };
const outputs = [['rust/astrostudycn/test-data/backend-ziwei-rules-original.json', javaResult], ['rust/xuanyu-cnyibu/test-data/backend-cetian-texts-original.json', pyResult]];
for (const [file, result] of outputs) {
  writeFileSync(path.join(root, file), JSON.stringify(result, null, 2) + '\n');
  console.log(`Recorded ${file}`);
}
