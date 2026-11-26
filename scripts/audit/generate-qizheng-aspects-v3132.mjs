#!/usr/bin/env node
// Execute the actual tagged upstream pair calculation on synthetic charts.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const ts = require('../../web/node_modules/typescript');
const workspace = path.join(process.env.USERPROFILE, 'Desktop', 'Horosa', 'Horosa-Web-App-comprehensively-improved-Windows', 'local', 'workspace', 'Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const repoRoot = execFileSync('git', ['rev-parse', '--show-toplevel'], {cwd: workspace, encoding: 'utf8'}).trim();
const revision = execFileSync('git', ['rev-parse', 'v3.13.2^{}'], {cwd: workspace, encoding: 'utf8'}).trim();
if (revision !== 'af88b0de95796e3b3024ca9f7709bd5312a96f7e') throw Error(`Unexpected source revision: ${revision}`);
const wheelPath = path.join(workspace, 'astrostudyui', 'src', 'components', 'guolao', 'GuoLaoMoiraWheel.js');
const constantsPath = path.join(workspace, 'astrostudyui', 'src', 'constants', 'AstroConst.js');
const files = [wheelPath, constantsPath];
const relative = files.map(file => path.relative(repoRoot, file).replaceAll('\\', '/'));
execFileSync('git', ['diff', '--exit-code', 'v3.13.2', '--', ...relative], {cwd: repoRoot, stdio: 'pipe'});
const hashes = Object.fromEntries(files.map((file, i) => [relative[i], createHash('sha256').update(readFileSync(file)).digest('hex')]));
const wheelText = readFileSync(wheelPath, 'utf8');
const constantsText = readFileSync(constantsPath, 'utf8');
const wheel = ts.createSourceFile(wheelPath, wheelText, ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
const wantedVariables = ['PLANET_DEFS', 'MOIRA_ASPECTS', 'MOIRA_DEFAULT_ASPECTS'];
const wantedFunctions = ['norm', 'objectRa', 'isZhengSiderealChart', 'isEclipticDisplayChart', 'moiraHiddenIds', 'moiraObjSpeed', 'computeMoiraAspectPairs'];
const nodes = new Map();
for (const node of wheel.statements) {
  if (ts.isVariableStatement(node)) for (const decl of node.declarationList.declarations) {
    if (ts.isIdentifier(decl.name) && wantedVariables.includes(decl.name.text)) nodes.set(decl.name.text, node.getText(wheel));
  }
  if (ts.isFunctionDeclaration(node) && node.name && wantedFunctions.includes(node.name.text)) {
    nodes.set(node.name.text, node.getText(wheel).replace(/^export\s+/, ''));
  }
}
for (const name of [...wantedVariables, ...wantedFunctions]) if (!nodes.has(name)) throw Error(`Missing upstream declaration: ${name}`);
const constantNames = [...nodes.get('PLANET_DEFS').matchAll(/AstroConst\.([A-Z_]+)/g)].map(match => match[1]);
const constants = {};
const constantsAst = ts.createSourceFile(constantsPath, constantsText, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
for (const node of constantsAst.statements) if (ts.isVariableStatement(node)) for (const decl of node.declarationList.declarations) {
  if (ts.isIdentifier(decl.name) && constantNames.includes(decl.name.text) && decl.initializer && ts.isStringLiteral(decl.initializer)) constants[decl.name.text] = decl.initializer.text;
}
if (constantNames.some(name => !(name in constants))) throw Error('Missing upstream planet constant');
const calculate = new Function('AstroConst', [...nodes.values()].join('\n') + '\nreturn computeMoiraAspectPairs;')(constants);
const cases = [
  {chart: {displayCoord: 'equatorial', objects: [{id: 'Sun', lon: 0, ra: 0, lonspeed: 1, raspeed: 2}, {id: 'Moon', lon: 60, ra: 89, lonspeed: 13, raspeed: -2}]}, opts: {aspectSet: ['刑']}},
  {chart: {displayCoord: 'ecliptic', objects: [{id: 'Sun', lon: 0, ra: 10, lonspeed: 1}, {id: 'Mercury', lon: 135, ra: 160, lonspeed: 0.1}]}, opts: {aspectSet: ['半刑'], aspectOrbs: {'半刑': 0}}},
  {chart: {displayCoord: 'equatorial', objects: [{id: 'Sun', ra: 359, raspeed: 2}, {id: 'South Node', ra: 89, raspeed: 0, lonspeed: 1}, {id: 'North Node', ra: 179, raspeed: 0, lonspeed: -1}, {id: 'Purple Clouds', ra: 119}, {id: 'Dark Moon', ra: 59}]}, opts: {aspectSet: ['刑']}},
  {chart: {displayCoord: 'equatorial', objects: [{id: 'Sun', ra: 0, raspeed: 1}, {id: 'Moon', ra: 90.5, raspeed: 0}, {id: 'Mercury', ra: 30, raspeed: 0}]}, opts: {aspectSet: ['刑', '四合'], aspectOrbs: {'刑': 1}, hiddenPlanets: ['月']}},
  {chart: {params: {doubingSu28: 4}, objects: [{id: 'Sun', lon: 0, ra: 10, lonspeed: 1}, {id: 'Moon', lon: 90, ra: 80, lonspeed: 2}]}, opts: {aspectSet: ['刑']}},
  {chart: {params: {doubingSu28: 2}, objects: [{id: 'Sun', lon: 0, ra: 10, raspeed: 1}, {id: 'Moon', lon: 60, ra: 100, raspeed: 2}]}, opts: {aspectSet: ['刑']}},
  {chart: {displayCoord: 'equatorial', objects: [{id: 'Sun', ra: 0}, {id: 'Moon', ra: 0}]}, opts: {aspectSet: []}},
  {chart: {displayCoord: 'equatorial', objects: [{id: 'Sun', ra: 0}, {id: 'Moon', ra: 31}]}, opts: {aspectSet: ['會', '四合'], aspectOrbs: {'會': 35, '四合': 2}}},
];
const records = cases.map(({chart, opts}) => ({chart, opts, pairs: calculate(chart, opts).map(pair => ({
  a: pair.a.id, b: pair.b.id, aspect: pair.aspect.key, target: pair.angle, orb: pair.orb, state: pair.state,
}))}));
writeFileSync('web/tests/fixtures/qizheng-aspects-v3132-oracle.json', JSON.stringify({revision, hashes, cases: records}, null, 2) + '\n');
process.stdout.write(`Recorded ${records.length} synthetic charts from tagged upstream.\n`);
