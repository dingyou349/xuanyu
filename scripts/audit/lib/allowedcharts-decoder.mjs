// Load the release's actual browser decryptor into memory for both recording and offline verification.
import Module, { createRequire } from 'node:module';
import path from 'node:path';

export async function loadAllowedChartsDecoder(sourceRoot) {
  const ui = path.resolve(sourceRoot, 'astrostudyui');
  const require = createRequire(path.join(ui, 'package.json'));
  const { build } = require('esbuild');
  const result = await build({
    absWorkingDir: ui,
    stdin: { contents: 'export { decryptRSA } from "./src/utils/rsahelper";', resolveDir: ui, sourcefile: 'allowedcharts-decoder.js' },
    bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent',
  });
  const filename = path.join(ui, 'allowedcharts-decoder.cjs');
  const module = new Module(filename);
  module.filename = filename;
  module.require = require;
  module._compile(result.outputFiles[0].text, filename);
  return module.exports.decryptRSA;
}
