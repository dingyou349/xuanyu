const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

async function decode() {
  const source = process.argv[2];
  const load = Module.createRequire(path.join(source, '../package.json'));
  const filename = path.join(source, '__clock_probe.cjs');
  const bundle = await load('esbuild').build({
    stdin: {
      contents: 'export { decryptRSA } from ' + JSON.stringify(path.join(source, 'utils/rsahelper')) + ';',
      resolveDir: source,
    },
    bundle: true,
    platform: 'node',
    format: 'cjs',
    write: false,
    logLevel: 'silent',
  });
  const decoder = new Module(filename);
  decoder.filename = filename;
  decoder.paths = Module._nodeModulePaths(source);
  decoder._compile(bundle.outputFiles[0].text, filename);
  const rows = JSON.parse(fs.readFileSync(0, 'utf8'));
  process.stdout.write(JSON.stringify(rows.map(row => row.encrypted ? decoder.exports.decryptRSA(row.text) : row.text)));
}

decode().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
