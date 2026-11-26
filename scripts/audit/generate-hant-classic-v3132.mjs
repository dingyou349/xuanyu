#!/usr/bin/env node
// Record synthetic examples by running the tagged upstream converter itself.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import Module, { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const esbuild = require('../../web/node_modules/esbuild');
const workspace = path.join(process.env.USERPROFILE, 'Desktop', 'Horosa', 'Horosa-Web-App-comprehensively-improved-Windows', 'local', 'workspace', 'Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const sourceRoot = path.join(workspace, 'astrostudyui', 'src');
const openccRoot = path.join(workspace, 'astrostudyui', 'node_modules', 'opencc-js');
const openccVersion = JSON.parse(readFileSync(path.join(openccRoot, 'package.json'), 'utf8')).version;
if (openccVersion !== '1.3.1') throw Error(`Unexpected OpenCC version: ${openccVersion}`);
const repoRoot = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: workspace, encoding: 'utf8' }).trim();
const revision = execFileSync('git', ['rev-parse', 'v3.13.2^{}'], { cwd: workspace, encoding: 'utf8' }).trim();
if (revision !== 'af88b0de95796e3b3024ca9f7709bd5312a96f7e') throw Error(`Unexpected reference tag: ${revision}`);

const bundle = await esbuild.build({
  stdin: { contents: "export {toHant, toHantClassic} from './utils/scriptConvert/hantConverter.js';", resolveDir: sourceRoot, sourcefile: 'hant-classic-oracle.js', loader: 'js' },
  bundle: true, write: false, metafile: true, format: 'cjs', platform: 'node', target: 'node20',
  // The upstream imports the actual UMD files, whose paths are hidden by the
  // package's ESM exports map. Resolve those files directly, without changing them.
  plugins: [{ name: 'upstream-opencc-umd', setup(build) {
    build.onResolve({ filter: /^opencc-js\/dist\/umd\/(cn2t|t2cn)\.js$/ }, args => ({ path: path.join(openccRoot, 'dist', 'umd', path.basename(args.path)) }));
  } }],
});
const sources = Object.keys(bundle.metafile.inputs).map(file => path.resolve(file)).filter(file => file.startsWith(`${sourceRoot}${path.sep}`) && !file.endsWith(`${path.sep}hant-classic-oracle.js`));
const relative = sources.map(file => path.relative(repoRoot, file).replaceAll('\\', '/'));
for (const wanted of ['hantConverter.js', 'hantRules.js', 'scriptMatch.js']) {
  if (!sources.some(file => file.endsWith(`${path.sep}${wanted}`))) throw Error(`Missing source: ${wanted}`);
}
const tracked = new Set(execFileSync('git', ['ls-files', '-z', '--', ...relative], { cwd: repoRoot }).toString().split('\0').filter(Boolean));
if (relative.some(file => !tracked.has(file))) throw Error('Reference bundle includes untracked source');
execFileSync('git', ['diff', '--exit-code', 'v3.13.2', '--', ...relative], { cwd: repoRoot, stdio: 'pipe' });
const hashes = Object.fromEntries(relative.map((file, i) => [file, createHash('sha256').update(readFileSync(sources[i])).digest('hex')]));
const openccHashes = Object.fromEntries(['cn2t.js', 't2cn.js'].map(file => [file, createHash('sha256').update(readFileSync(path.join(openccRoot, 'dist', 'umd', file))).digest('hex')]));
const modulePath = path.join(sourceRoot, '__hant_classic_oracle__.cjs');
const mod = new Module(modulePath);
mod.filename = modulePath;
mod.paths = Module._nodeModulePaths(sourceRoot);
mod._compile(bundle.outputFiles[0].text, modulePath);
const { toHant, toHantClassic } = mod.exports;

const inputs = [
  '范晔居昭国里，问范曰', '范文正公，能大师范阳人', '范陽范仲淹范明友', '太平里与邻里步里客谈',
  '洪范九畴，心里和这里', '时间范围', '核验里和十神里，见克便忧',
  '洪范 垂范 规范 模范 典范 师范 风范 仪范 懿范 闺范 遗范 世范 范围 范畴 示范 防范 就范 轨范 矩范',
  '里面 里头 里边 心里 这里 那里 哪里 夜里 家里 手里 眼里 梦里 暗里 私里 肚里 城里 屋里 怀里 口里 耳里 水里 土里 府里 宫里 袖里 背地里 表里 里外',
  '范文、范本、范例、范式与范阳', '范阳师范阳人与师范学校', '123 ABC 🙂', '',
];
const cases = inputs.map(input => ({ input, classic: toHantClassic(input), general: toHant(input) }));
writeFileSync('web/tests/fixtures/hant-classic-v3132-oracle.json', JSON.stringify({ revision, hashes, openccVersion, openccHashes, cases }, null, 2) + '\n');
process.stdout.write(`Recorded ${cases.length} synthetic strings from ${sources.length} pinned source files.\n`);
