import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { isDeepStrictEqual } from 'node:util';
import { compareFinalResponse } from '../../reference-test-workflow/adapters/reference-final.mjs';
import { exportsFrom, sourceTree } from '../../../acceptance/oracle/tools/current-source/runtime.mjs';

export const chartEntryEndpoint = '/api/v1/charts/calculate';
export const chartEntryCollector = 'chart-entries';
export const chartEntryHash = bytes => createHash('sha256').update(bytes).digest('hex');
const hashJson = value => chartEntryHash(JSON.stringify(value));
const supplements = {
  path: 'acceptance/reports/chart-entry-supplements-v315.json.gz',
  sha256: '4dab51dd4fccc1a308613cb5af24b5f14f57f1890c70b3c202d4c4cf3182bbc5',
};
const archivedReturns = {
  path: 'acceptance/reports/chart-entry-returns-v315.json.gz',
  sha256: 'aeace8cd0dfc72ba7ad40d3fd930726036f7eb6a3660f30afb341d1fcc0251a0',
};
const archivedRelationships = {
  path: 'acceptance/reports/chart-entry-relationships-v315.json.gz',
  sha256: '0f9de23bdb244a3fc973c76d259049545f0f2387f48a22e593a5447f77b477b0',
};
const driverPaths = [
  'scripts/audit/lib/technique-chart-entries.mjs',
  'scripts/audit/replay-technique-chart-entries.mjs',
  'scripts/reference-test-workflow/adapters/reference-final.mjs',
  'scripts/reference-test-workflow/adapters/candidate-identity.ps1',
  'rust/xuanyu-contract/src/lib.rs',
  'rust/xuanyu-service/data/modules.json',
];

const vendorKinds = ['taiyi', 'jinkou', 'chunzi', 'fendjing', 'shaozi', 'nanji', 'beiji', 'xianqin', 'qizhengkin',
  'tieban', 'jingjue', 'taixuan', 'shenyishu', 'wangji', 'wuzhao', 'geomancy'];
const predictiveKinds = ['zodiacalrelease', 'profection', 'solararc', 'planetaryarc', 'solarreturn', 'lunarreturn'];
const routes = [
  ...vendorKinds.map(kind => [kind, 'python-direct', `/${kind}/${kind === 'geomancy' ? 'reading' : 'pan'}`]),
  ...predictiveKinds.map(kind => [kind, 'java-direct', `/predict/${kind === 'zodiacalrelease' ? 'zr' : kind}`]),
  ...Object.entries({ astrology: '/chart', bazi: '/bazi/direct', ziwei: '/ziwei/birth', india: '/india/chart',
    calendar: '/calendar/month', 'liureng-gods': '/liureng/gods', analysis: '/astroextra/analysis', germany: '/germany/midpoint',
    harmonic: '/astroextra/harmonic', draconic: '/astroextra/draconic', relocation: '/astroextra/relocation',
    secondary: '/astroextra/progressions', synastry: '/modern/relative', composite: '/modern/relative',
  }).map(([kind, route]) => [kind, 'java-direct', route]),
];

function readChecked(root, relative, digest) {
  const full = realpathSync.native(path.resolve(root, relative));
  const part = path.relative(root, full);
  assert.ok(part && !part.startsWith('..') && !path.isAbsolute(part), 'Chart reference file is outside the workspace');
  const bytes = readFileSync(full);
  assert.equal(chartEntryHash(bytes), digest, 'Chart reference file changed: ' + relative);
  return JSON.parse(relative.endsWith('.gz') ? gunzipSync(bytes) : bytes);
}

function coordinate(value, axis) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && /^[-+]?\d+(?:\.\d+)?$/.test(value)) return Number(value);
  const match = typeof value === 'string' && /^(\d+)([ewns])(\d{1,2})$/i.exec(value);
  if (!match || !axis.includes(match[2].toLowerCase())) return undefined;
  return ('sw'.includes(match[2].toLowerCase()) ? -1 : 1) * (Number(match[1]) + Number(match[3]) / 60);
}

const dateText = value => typeof value === 'string' ? value.replaceAll('/', '-') : undefined;
const isoDate = /^-?\d{4,5}-\d{2}-\d{2}$/;
const clock = /^\d{2}:\d{2}:\d{2}$/;
const zoneOffset = /^[+-]\d{2}:\d{2}$/;
const genderValue = value => [false, 0, '0', 'false', 'female', 'f', '女'].includes(typeof value === 'string' ? value.toLowerCase() : value) ? 'female' : 'male';
function javaInteger(value, fallback) {
  if (typeof value === 'boolean') return Number(value);
  if (typeof value === 'number' && Number.isFinite(value)) return Math.trunc(value);
  if (typeof value === 'string' && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value)) return Math.trunc(Number(value));
  return fallback;
}
function javaBoolean(value, fallback) {
  if (typeof value === 'boolean') return value;
  const name = String(value).toUpperCase();
  if (['Y','TRUE','是','开','YES','1','1.0','ON','ACTIVE','ENABLE'].includes(name)) return true;
  if (['N','FALSE','否','关','NO','0','0.0','OFF','INACTIVE','DISABLE'].includes(name)) return false;
  return fallback;
}

function civil(input, westernZodiacal = false) {
  let [date, time] = [dateText(input.date), input.time];
  if (input.date === undefined && [input.year, input.month, input.day].every(Number.isInteger)) {
    date = [String(input.year).padStart(4, '0'), String(input.month).padStart(2, '0'), String(input.day).padStart(2, '0')].join('-');
  }
  if (time === undefined && Number.isInteger(input.hour)) {
    time = [input.hour, input.minute ?? 0, input.second ?? 0].map(n => String(n).padStart(2, '0')).join(':');
  }
  const { zone } = input;
  const latitude = coordinate(input.lat ?? input.latitude, 'ns') ?? 0;
  const longitude = coordinate(input.lon ?? input.longitude, 'ew') ?? 0;
  if (typeof date === 'string' && javaInteger(input.ad, 1) !== 1 && !date.startsWith('-')) date = '-' + date;
  if (!isoDate.test(date) || !clock.test(time) || !zoneOffset.test(zone)) return null;
  const hsys = javaInteger(input.hsys, 0);
  const zodiacal = westernZodiacal
    ? Number(input.zodiacal === 1 || input.zodiacal === true || input.zodiacal === 'Sidereal')
    : javaInteger(input.zodiacal, 0);
  return { date, time, zone, latitude, longitude, gender: genderValue(input.sex ?? input.gender ?? input.isMale),
    ...(input.hsys !== undefined && { hsys }), ...(input.zodiacal !== undefined && { zodiacal }) };
}

function optionsFor(kind, input, module) {
  const options = {};
  for (const field of module.optionFields ?? []) {
    let value = input[field.key] ?? (field.key === `${kind}Sex` ? genderValue(input.sex ?? input.gender ?? input.isMale) : undefined);
    if (kind === 'qizhengkin' && field.key === 'qizhengkinExactCoordinates') value = true;
    if (predictiveKinds.includes(kind) && field.key === 'exactCoordinates' &&
        typeof input.lat === 'number' && typeof input.lon === 'number') value = true;
    if (kind === 'bazi' && field.key === 'useZodicalLon') value ??= input.byLon;
    if (kind === 'bazi' && field.key === 'timeAlg' && value !== undefined) {
      const number = Number(value);
      value = Number.isInteger(number) && number >= 0 && number <= 3 ? number : 0;
    }
    if (kind === 'liureng-gods' && field.key === 'isDiurnal' && typeof value === 'string') {
      value = javaBoolean(value, true);
    }
    if (kind === 'zodiacalrelease' && field.key === 'stopLevelIdx' && value != null) {
      const level = javaInteger(value, 3);
      value = level >= 0 && level <= 3 ? level : 3;
    }
    if (kind === 'harmonic' && field.key === 'harmonic' && value != null) value = Math.max(1, Math.min(360, javaInteger(value, 9)));
    if (kind === 'ziwei' && field.key === 'sihua' && record(value)) value = JSON.stringify(value);
    if (predictiveKinds.includes(kind) && field.key === 'asporb' && value != null) {
      const number = typeof value === 'boolean' ? Number.NaN : Number(value);
      value = Number.isFinite(number) ? number : undefined; // Java getValueAsDouble defaults booleans.
    }
    if (['solarreturn', 'lunarreturn'].includes(kind) && field.key === 'solarReturnVariant' && !['precise','hellenistic'].includes(value)) value = undefined;
    if (['solarreturn', 'lunarreturn'].includes(kind) && field.key === 'returnLatitudeMode' && !['ecliptic','withLatitude'].includes(value)) value = undefined;
    if (value === undefined || value === null) continue;
    if (field.type === 'boolean' && typeof value !== 'boolean' && predictiveKinds.includes(kind)) options[field.key] = javaBoolean(value, false);
    else if (field.type === 'boolean' && ([0, 1, '0', '1'].includes(value))) options[field.key] = value === 1 || value === '1';
    else if (field.type === 'integer' && typeof value === 'boolean') options[field.key] = Number(value);
    else if (field.type === 'integer' && typeof value === 'string' && /^\d+$/.test(value)) options[field.key] = Number(value);
    else options[field.key] = value;
  }
  if (kind === 'relocation') {
    options.relocationLatitude = coordinate(input.relocLat, 'ns');
    options.relocationLongitude = coordinate(input.relocLon, 'ew');
  }
  if (kind === 'germany' && record(input.davison)) {
    const partner = civil(input.davison);
    if (!partner) return null;
    for (const key of ['date','time','zone','latitude','longitude','hsys']) {
      if (partner[key] !== undefined) options['davison' + key[0].toUpperCase() + key.slice(1)] = partner[key];
    }
  }
  if (predictiveKinds.includes(kind) || kind === 'secondary') {
    const [targetDate, targetTime] = typeof input.datetime === 'string' ? input.datetime.trim().split(/\s+/) : [input.targetDate, input.targetTime];
    if (kind !== 'zodiacalrelease') {
      options.targetDate = kind === 'secondary' ? dateText(targetDate) : targetDate;
      // progressions.py defaults to noon when the target request contains only a date.
      options.targetTime = targetTime ?? (kind === 'secondary' ? '12:00:00' : undefined);
      if (input.dirZone !== undefined && input.dirZone !== null && input.dirZone !== '') {
        if (typeof input.dirZone === 'string' && zoneOffset.test(input.dirZone)) options.targetZone = input.dirZone;
        else if (kind === 'profection' && [0, false, '0'].includes(input.dirZone)) options.targetZone = '+00:00';
      }
      if (input.dirLat !== undefined) options.targetLatitude = coordinate(input.dirLat, 'ns');
      if (input.dirLon !== undefined) options.targetLongitude = coordinate(input.dirLon, 'ew');
    }
  }
  for (const field of module.optionFields ?? []) {
    if (field.required && options[field.key] === undefined) return null;
  }
  return Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined));
}

function mapRequest(kind, input, module) {
  if (['composite', 'synastry'].includes(kind)) {
    if (input.relative !== (kind === 'composite' ? 1 : 2) || !input.inner || !input.outer) return null;
    const inner = civil(input.inner), outer = civil(input.outer);
    if (!inner || !outer || inner.hsys !== outer.hsys && inner.hsys !== undefined && outer.hsys !== undefined) return null;
    const options = Object.fromEntries(['date', 'time', 'zone', 'latitude', 'longitude', 'gender']
      .map(key => ['second' + key[0].toUpperCase() + key.slice(1), outer[key]]));
    for (const [side, label] of [['inner', 'inner'], ['outer', 'second']]) {
      if (typeof input[side].name === 'string') options[`${label}Name`] = input[side].name;
      if (typeof input[side].strongRecption === 'boolean') options[`${label}StrongRecption`] = input[side].strongRecption;
    }
    if ([input.inner.lat, input.inner.lon, input.outer.lat, input.outer.lon].every(value => typeof value === 'number')) {
      options.relativeExactCoordinates = true;
    }
    return { kind, name: 'Windows chart replay', params: { ...inner, hsys: input.hsys ?? inner.hsys ?? 0, zodiacal: input.zodiacal ?? inner.zodiacal ?? 0, options } };
  }
  let normal = input;
  if (kind === 'bazi' || kind === 'ziwei') normal = { ...input, gender: javaBoolean(input.gender, true) };
  if (kind === 'calendar') normal = { time: '12:00:00', ...input };
  // The original raw Taiyi engine consumes sex, never the generic profile gender.
  if (kind === 'taiyi') normal = { ...input, gender: genderValue(input.sex), sex: undefined };
  if (kind === 'qimen' && Number.isInteger(input.year)) {
    // The original QiMenSrv receives local civil fields and ignores zone and coordinates.
    const methods = { 1: 'chaibu', 2: 'zhirun', 3: 'maoshan', 4: 'wurun' };
    normal = { month: 1, day: 1, hour: 0, minute: 0, zone: '+08:00', ...input,
      qijuMethod: input.qijuMethod ?? methods[input.option],
      school: ({ 飛盤: '飞盘', 轉盤: '转盘' })[input.school] ?? input.school };
  }
  const params = civil(normal, predictiveKinds.includes(kind));
  const options = optionsFor(kind, normal, module);
  if (!params || !options) return null;
  return { kind, name: 'Windows chart replay', params: { ...params, ...(Object.keys(options).length && { options }) } };
}

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
function sourcePointer(data) {
  return Object.hasOwn(data, 'ResultCode') ? '/Result' : '';
}

function selected(kind, id, input) {
  if (kind === 'india') return /fixed-transit/.test(id) && typeof input.transitDate === 'string';
  if (kind === 'qizhengkin' || kind === 'taiyi') return /fixed-default-options|\/input-b\d+/.test(id) &&
    (Number.isInteger(input.qizhengKinCurrentYear) || Number.isInteger(input.liunianYear));
  if (vendorKinds.includes(kind)) return /fixed-default-options|\/input-b\d+|\/leap-last-second/.test(id);
  if (kind === 'astrology') return id.startsWith('chart/original/astrology-old-input-to-java/');
  if (kind === 'jinkou' && input.year === undefined) return false;
  return true;
}

function pinnedMetadata(row, source, plan, entry, item) {
  assert.ok(source.meta?.complete && source.meta.sourceUnchanged && source.meta.runtimeUnchanged && source.meta.inputsUnchanged && source.meta.faults === 0);
  assert.equal(source.meta.referenceRevision, plan.referenceRevision);
  assert.equal(path.resolve(source.meta.referenceRoot), path.resolve(plan.referenceProject));
  assert.equal(source.meta.source, entry.referenceKind);
  assert.ok(row?.id === item.recording.id && row.caseId === item.id && row.sourceId === entry.sourceId && row.endpoint === entry.referenceEndpoint,
    'Invalid recorded chart endpoint row: ' + item.id);
  assert.equal(chartEntryHash(row.requestText), row.requestSha256);
  assert.equal(chartEntryHash(row.decodedText), row.decodedSha256);
  assert.equal(chartEntryHash(Buffer.from(row.rawBodyBase64, 'base64')), row.rawBodySha256);
}

function appendChartSupplements(plan, kinds, receipt) {
  const report = readChecked(plan.root, receipt.path, receipt.sha256);
  assert.equal(report.schemaVersion, 1);
  assert.equal(report.referenceRevision, plan.referenceRevision);
  assert.equal(path.resolve(report.referenceRoot), path.resolve(plan.referenceProject));
  assert.equal(report.package.checkout.referenceRevision, plan.referenceRevision);
  assert.equal(path.resolve(report.package.checkout.sourceRoot), path.resolve(plan.referenceProject));
  assert.ok(report.warmup.completedBeforeRequests && report.warmup.ledger.pid === report.originalIdentity.java.pid);
  assert.ok(Object.values(report.originalIdentity).every(value => value.listeners?.some(listener =>
    listener.address === '127.0.0.1' && listener.pid === value.pid && listener.port === value.port)));
  for (const [relative, sha] of Object.entries(report.sourceFiles)) {
    const file = realpathSync.native(path.resolve(plan.referenceProject, relative));
    assert.ok(!path.relative(plan.referenceProject, file).startsWith('..'));
    assert.equal(chartEntryHash(readFileSync(file)), sha, 'Chart reference source changed: ' + relative);
  }
  const archives = Object.fromEntries(Object.entries(report.archivedFixtureSha256 ?? {}).map(([kind, sha]) =>
    [kind, readChecked(plan.root, `rust/server-rs/tests/goldens/${kind}.json.gz`, sha).cases]));
  for (const [index, source] of report.cases.entries()) {
    const { kind, lane, endpoint, requestText, requestSha256, decodedText, decodedSha256, httpStatus } = source;
    const archived = archives[kind]?.find(row => row.id === source.archiveCase);
    if (source.archiveCase) assert.deepEqual(source.publicRequest, archived?.request);
    const request = archived?.request ?? mapRequest(kind, JSON.parse(requestText), kinds.get(kind));
    const output = JSON.parse(decodedText);
    assert.ok(request && httpStatus === 200 && output.ResultCode === 0, 'Unmappable supplement ' + kind + ': ' + requestText);
    assert.equal(chartEntryHash(requestText), requestSha256);
    assert.equal(chartEntryHash(decodedText), decodedSha256);
    assert.equal(chartEntryHash(Buffer.from(source.rawBodyBase64, 'base64')), source.rawBodySha256);
    const caseId = `${kind}/${source.archiveCase ?? index + 1}`;
    plan.cases.push({ id: `charts/${kind}/${archived ? 'original-archived-input' : 'original-contract'}/${caseId}`, targetId: `runtime:${kind}/service`, kind, request,
      reference: { lane, endpoint, caseId, recording: { ...receipt, index }, httpStatus,
        requestText, requestSha256, decodedText, decodedSha256, pointer: sourcePointer(output) } });
  }
}

function calculationModules(source, publicModules) {
  const catalog = source.match(/static CATALOG:[\s\S]+?\n\];/)?.[0];
  assert.ok(catalog, 'HTTP chart catalogue is unavailable');
  const declared = new Map();
  const types = { integer: 'integer', cast_seed: 'castSeed', boolean: 'boolean', optional_select: 'select', select: 'select',
    text_field: 'text', number_option: 'number', coordinate: 'number', moment: 'moment' };
  const sharedPredictive = ['zodiacalrelease','profection','solararc','planetaryarc','solarreturn','lunarreturn'];
  for (const row of catalog.matchAll(/module\(\s*"([^"]+)"\s*,\s*(?:true|false),\s*"[^"]+"\s*,\s*&?(\[\]|\w+)/g)) {
    const [, kind, sourceName] = row;
    const labels = new Map((publicModules.find(item => item.kind === kind)?.optionFields ?? []).map(field => [field.key, field]));
    const fields = new Map();
    const blocks = [sourceName, ...(sharedPredictive.includes(kind) ? ['ANALYSIS_FIELDS','PREDICTIVE_CHART_FIELDS'] : [])];
    for (const fieldName of blocks.filter(name => name !== '[]')) {
      const block = new RegExp('static ' + fieldName + ':[\\s\\S]+?\\];').exec(source)?.[0];
      if (block) for (const [, name, key] of block.matchAll(/\b(\w+)\(\s*"([A-Za-z][\w]*)"/g)) {
        if (!fields.has(key)) fields.set(key, { ...labels.get(key), key, type: types[name] ?? labels.get(key)?.type });
      }
      if (block) for (const [, key, , required] of block.matchAll(/\bmoment\(\s*"([A-Za-z][\w]*)",\s*FType::(\w+),\s*(true|false)\)/g)) {
        fields.get(key).required = required === 'true';
      }
    }
    for (const key of ['secondDate','secondTime','secondZone','secondLatitude','secondLongitude','secondGender']) {
      if (sourceName === 'SECOND_PERSON' && !fields.has(key)) fields.set(key, { key, required: true });
    }
    if (sharedPredictive.includes(kind) && fields.has('targetTime')) fields.get('targetTime').required = false;
    declared.set(kind, { optionFields: [...fields.values()] });
  }
  return declared;
}

async function appendLingqiCases(plan) {
  const kind = 'lingqijing';
  const tree = sourceTree(plan.referenceProject, path.join(plan.referenceProject, 'astrostudyui/src'));
  const cast = 'components/lingqi/core/lingqiCast.js';
  const corpus = 'components/lingqi/data/lingqiJing.js';
  const { findLingqiGua, facesFromCounts, sanCaiOf, splitVerse, isWuDay } = await tree.bundle(
    exportsFrom(corpus, ['findLingqiGua']) + '\n' + exportsFrom(cast, ['facesFromCounts', 'sanCaiOf', 'splitVerse', 'isWuDay']));
  const source = 'Original StarQue Lingqi Jing public-domain 125-reading corpus';
  for (let up = 0; up < 5; up++) for (let middle = 0; middle < 5; middle++) for (let down = 0; down < 5; down++) {
    const counts = [up, middle, down], gua = findLingqiGua(...counts);
    assert.ok(gua?.name, 'Original Lingqi reading is missing');
    const value = { counts, faces: facesFromCounts(counts), gua, sanCai: sanCaiOf(counts), index: gua.id, name: gua.name,
      xiang: gua.xiang, attr: gua.attr, note: gua.note, yaoci: gua.yao, pattern: `上${up}中${middle}下${down}`,
      yanzhu: gua.zhu.yan, hezhu: gua.zhu.he, chenjie: gua.zhu.chen, liuzhu: gua.zhu.liu, keduan: gua.ke,
      duanshi: gua.shi, shiEx: gua.shiEx, shiLines: splitVerse(gua.shi), shiExLines: splitVerse(gua.shiEx), wuDayWarning: isWuDay(null), source };
    const requestText = JSON.stringify({ counts }), decodedText = JSON.stringify(value);
    const caseId = counts.join('-');
    plan.cases.push({ id: `charts/${kind}/original-view/${caseId}`, targetId: `runtime:${kind}/service`, kind,
      request: { kind, name: 'Windows chart replay', params: { date: '1990-05-18', time: '12:00:00', zone: '+08:00',
        latitude: 30, longitude: 120, gender: 'male', options: { up, middle, down } } },
      reference: { lane: 'original-frontend', endpoint: 'components/lingqi/LingQiMain.js', caseId, httpStatus: 200,
        sourceFiles: tree.sources, requestText, requestSha256: chartEntryHash(requestText), decodedText,
        decodedSha256: chartEntryHash(decodedText), pointer: '' } });
  }
}

export async function loadChartEntryPlan(root) {
  root = realpathSync.native(root);
  const manifest = JSON.parse(readFileSync(path.join(root, 'scripts/audit/manifests/backend-active-release.json')));
  const prepared = JSON.parse(execFileSync('python', ['-B', '-X', 'utf8', 'scripts/audit/replay-active-techniques.py', '--prepare-only'],
    { cwd: root, encoding: 'utf8', windowsHide: true, timeout: 240000 }));
  assert.equal(prepared.referenceCheckout.referenceRevision, manifest.referenceRevision);
  assert.equal(prepared.coverageSha256, manifest.techniqueReplay.effectiveInputSha256.coverage);
  const coverage = readChecked(root, prepared.coverage, prepared.coverageSha256);
  const modules = JSON.parse(readFileSync(path.join(root, 'rust/xuanyu-service/data/modules.json')));
  const contract = readFileSync(path.join(root, 'rust/xuanyu-contract/src/lib.rs'), 'utf8');
  const kinds = calculationModules(contract, modules);
  const dispatch = contract.match(/fn compute_legacy_at_uncached\b[\s\S]+?\n\}/)[0];
  const registered = [...dispatch.matchAll(/^\s*"([^"]+)"\s*=>/gm)].map(match => match[1]).sort();
  const driverHashes = Object.fromEntries(driverPaths.map(file => [file, chartEntryHash(readFileSync(path.join(root, file)))]));
  const plan = { root, referenceRevision: manifest.referenceRevision, referenceProject: prepared.referenceCheckout.sourceRoot, driverHashes,
    coverageSha256: prepared.coverageSha256, registered, cases: [] };
  const shards = new Map();
  for (const [kind, lane, endpoint] of routes) {
    assert.ok(registered.includes(kind) && kinds.has(kind), 'Unregistered HTTP chart kind: ' + kind);
    const entries = coverage.entries.filter(entry => entry.referenceKind === lane && entry.referenceEndpoint === endpoint);
    for (const entry of entries) for (const item of entry.cases) {
      const receipt = item.recording;
      if (!shards.has(receipt.path)) shards.set(receipt.path, { digest: receipt.sha256, rows: [] });
      const shard = shards.get(receipt.path);
      assert.equal(shard.digest, receipt.sha256);
      shard.rows.push({ kind, entry, item });
    }
  }
  for (const [name, shard] of shards) {
    const source = readChecked(root, name, shard.digest);
    for (const { kind, entry, item } of shard.rows) {
      const row = source.cases[item.recording.index];
      pinnedMetadata(row, source, plan, entry, item);
      if (row.httpStatus !== 200) continue;
      const input = JSON.parse(row.requestText), output = JSON.parse(row.decodedText);
      if (!record(input) || !record(output) || output.err || output.Result?.err ||
        (Object.hasOwn(output, 'ResultCode') && output.ResultCode !== 0) || !selected(kind, item.id, input)) continue;
      const request = mapRequest(kind, input, kinds.get(kind));
      if (!request) continue;
      plan.cases.push({ id: `charts/${kind}/${entry.sourceId}/${item.id}`, targetId: `runtime:${kind}/service`, kind, request,
        reference: { lane: entry.referenceKind, endpoint: entry.referenceEndpoint, recording: item.recording, caseId: item.id,
          httpStatus: row.httpStatus, requestText: row.requestText, requestSha256: row.requestSha256,
          decodedText: row.decodedText, decodedSha256: row.decodedSha256, pointer: sourcePointer(output) } });
    }
  }
  for (const receipt of [supplements, archivedReturns, archivedRelationships]) appendChartSupplements(plan, kinds, receipt);
  await appendLingqiCases(plan);
  plan.cases.sort((a, b) => a.id.localeCompare(b.id));
  assert.equal(new Set(plan.cases.map(row => row.id)).size, plan.cases.length);
  plan.missingKinds = registered.filter(kind => !plan.cases.some(row => row.kind === kind));
  return plan;
}

export function compareChartEntry(sample, candidate) {
  const differences = compareFinalResponse({ reference: { ...sample.reference, httpStatus: 200 }, candidate,
    comparison: { mode: 'full-json', referencePointer: sample.reference.pointer, candidatePointer: '/result', excludedPointers: [], numericPolicy: 'exact' } }).differences;
  try {
    const body = JSON.parse(candidate.decodedText);
    assert.deepEqual(Object.keys(body).sort(), ['calculatedAt', 'coreVersion', 'kind', 'name', 'params', 'result']);
    assert.equal(body.kind, sample.request.kind);
    assert.equal(body.name, sample.request.name);
    assert.ok(isDeepStrictEqual(body.params, sample.request.params), 'HTTP chart params did not preserve the submitted fields');
    assert.equal(body.coreVersion, 'rust-engine');
    assert.ok(/(?:Z|\+00:00)$/.test(body.calculatedAt) && Number.isFinite(Date.parse(body.calculatedAt)));
  } catch (error) { differences.push({ path: '/$envelope', reason: String(error.message).slice(0, 450) }); }
  return differences;
}

export function chartEntryObservation(sample, candidate) {
  const differences = compareChartEntry(sample, candidate);
  return { id: sample.id, targetId: sample.targetId, kind: sample.kind, method: 'POST', path: chartEntryEndpoint,
    input: sample.request, inputSha256: hashJson(sample.request), source: sample.reference,
    candidate: { ...candidate, decodedSha256: chartEntryHash(candidate.decodedText) },
    status: differences.length ? 'failed' : 'passed', differenceCount: differences.length,
    differences: differences.slice(0, 6).map(diff => Object.fromEntries(Object.entries(diff)
      .map(([key, value]) => [key, typeof value === 'string' && value.length > 240 ? `${value.slice(0, 240)}…` : value]))) };
}

export function validateChartEntryReport(plan, report, { exitCode, candidateSha256 } = {}) {
  assert.equal(report.schemaVersion, 1);
  assert.equal(report.collector, chartEntryCollector);
  assert.equal(report.endpoint, chartEntryEndpoint);
  assert.equal(report.referenceRevision, plan.referenceRevision);
  assert.equal(path.resolve(report.referenceRoot), path.resolve(plan.referenceProject));
  assert.equal(report.coverageSha256, plan.coverageSha256);
  assert.deepEqual(report.driverHashes, plan.driverHashes);
  assert.ok(Number.isFinite(Date.parse(report.startedAt)) && Date.parse(report.startedAt) <= Date.parse(report.completedAt));
  const { before, after } = report.candidateIdentity;
  assert.deepEqual(before, after, 'Candidate service identity changed during the chart replay');
  assert.ok(Number.isInteger(before.pid) && before.pid > 0 && Number.isInteger(before.port) && before.port > 0 &&
    /^\d+$/.test(before.startTicks) && path.isAbsolute(before.executablePath) && /^[a-f0-9]{64}$/.test(before.sha256) &&
    before.listeners?.some(row => row.address === '127.0.0.1' && row.port === before.port && row.pid === before.pid));
  assert.equal(report.candidateSha256, before.sha256);
  if (candidateSha256) assert.equal(report.candidateSha256, candidateSha256);
  assert.deepEqual(report.missingKinds, plan.missingKinds);
  assert.equal(report.cases.length, plan.cases.length, 'Missing or extra chart replay cases');
  const byKind = Object.fromEntries(plan.registered.map(kind => [kind, { cases: 0 }]));
  const cases = plan.cases.map((sample, index) => {
    const row = report.cases[index];
    assert.deepEqual(row, chartEntryObservation(sample, row.candidate), 'Different request, source or comparison result for ' + sample.id);
    byKind[row.kind].cases++;
    byKind[row.kind][row.status] = (byKind[row.kind][row.status] ?? 0) + 1;
    return { id: row.id, targets: [row.targetId], partial: false, producedResult: row.candidate.httpStatus === 200,
      equal: row.status === 'passed', inputSha256: row.inputSha256, referenceSha256: row.source.decodedSha256,
      candidateSha256: row.candidate.decodedSha256 };
  });
  assert.deepEqual(report.byKind, byKind);
  const passed = cases.filter(row => row.equal).length;
  assert.deepEqual(report.counts, { total: cases.length, passed, failed: cases.length - passed });
  if (exitCode !== undefined) assert.equal(exitCode, Number(passed !== cases.length || plan.missingKinds.length > 0));
  return cases;
}
