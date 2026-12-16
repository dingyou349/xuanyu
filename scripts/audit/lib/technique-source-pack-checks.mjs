import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { caseRelPath } from '../../../acceptance/oracle/tools/lib.mjs';

const acgMap = 'components/acg/AcgD3Map.js';
const acgPage = 'components/acg/AstroAcg.js';
const acgFunctions = new Map([
  ...['getAllLines', 'getAsteroidLines', 'hasAsteroidLine'].map(fn => [fn, 'components/acg/AcgHelper.js']),
  ...['getInterp', 'planetAngle', 'lsDirection', 'paranStage', 'starMeaning', 'sensitiveMeaning', 'zoneMeaning']
    .map(fn => [fn, 'components/acg/interpretations.zh.js']),
  ...['splitAtDateline', 'buildCurveLUT', 'lineVisible', 'makeProjection', 'geoPath'].map(fn => [fn, acgMap]),
  ...['acgPageSettings', 'resolveRelZone', 'fieldsToParams', 'genParams'].map(fn => [fn, acgPage]),
  ['acgArgs', acgMap], ['validateSettingValue', 'utils/pageSettingsStore.js'], ['acgSnapshotText', 'utils/acgSnapshot.js'],
]);
const zeriBooks = new Set(['tianxing', 'qimen', 'huangli', 'bazi', 'taiyi', 'ziwei', 'liureng', 'sanshi', 'qizheng', 'india']);
const zeriScenarios = new Set(['nested', 'empty-group-error', 'unknown-type-error']);
const dayBoundary = new Map([['1/1', 'zichu'], ['0/1', 'yezi']]);
const anGan = new Set(['dipan', 'manpan_fei', 'off', 'zhishi_fei', 'zhishi_zhuan']);
const jiGong = new Set(['bajie', 'gen', 'kun', 'siwei', 'yang_gen_yin_kun']);
const qimenOptions = 'components/dunjia/calc/options.js';
const qimenCalc = 'components/dunjia/DunJiaCalc.js';

function acgCheck({ fn }) {
  const sourceRef = acgFunctions.get(fn);
  if (!sourceRef) return;
  const operation = fn === 'acgArgs' ? 'acgColors' : fn;
  const label = fn === 'acgSnapshotText' ? '占星地图：固定盘数据和页面选择生成的快照'
    : fn === 'acgArgs' ? '占星地图：亮暗配色与地图样式索引' : `占星地图：${fn} 源码输出`;
  return { key: operation, label, sourceRef };
}

function zeriCheck({ group, fn, args }) {
  if (group !== 'compile-tree' || typeof fn !== 'string' || !Array.isArray(args)) return;
  const [book, scenario] = fn.split(':');
  if (!zeriBooks.has(book) || !zeriScenarios.has(scenario)) return;
  return { key: `compile-tree/${book}`, label: `择日：${book} 条件树编译和错误反馈`,
    sourceRef: 'divination/zeri/conditionTypes.js' };
}

function electionCheck(input) {
  if (input.module === 'mundane' && input.fn === 'mundaneIntegration' && input.args?.[0] === 'c1') {
    return { key: 'mundane-integration', label: '择日盘：给定时势盘组的合参结果（可用性与评语）',
      sourceRef: 'divination/election/mundaneIntegration.js', scope: 'partial', fields: ['mundane.mundaneIntegration'] };
  }
}

function baziCheck(input, caseId) {
  if (caseId === 'bazi-local-baseline') {
    return { key: 'local-chart-baseline', label: '八字：本地基础盘及四柱', sourceRef: 'utils/baziLunarLocal.js' };
  }
  if (caseId === 'bazi-local-southmonth-chong' && input.southMonth === 'chong' && input.lat === '39s54') {
    return { key: 'southern-month-opposition', label: '八字：南纬输入与月令对冲的本地盘', sourceRef: 'utils/baziLunarLocal.js' };
  }
  if (['bazi-local-zihour-yezi', 'bazi-local-zihour-zizheng'].includes(caseId) && input.time === '23:30:00') {
    // The retained case names predate the UI's four-state clock. The input bits
    // drive the reference calculation and are authoritative for the choice.
    const mode = dayBoundary.get(`${input.after23NewDay}/${input.lateZiHourUseNextDay}`);
    if (mode) return { key: `local-day-boundary/${mode}`, label: `八字：23:30 本地盘（${mode === 'zichu' ? '子初换日' : '夜子时'}）`,
      sourceRef: 'components/cntradition/CnTraditionInput.js:545' };
  }
}

function qimenCheck(input, caseId) {
  const value = input.args?.[0];
  if (input.fn === 'panAnGan' && anGan.has(value)) {
    return { key: `panAnGan/${value}`, label: `奇门：给定盘面的暗干排法 ${value}`, sourceRef: qimenOptions };
  }
  if (input.fn === 'resolveJiGong' && jiGong.has(value)) {
    return { key: `resolveJiGong/${value}`, label: `奇门：给定阴阳遁与节气的中宫寄宫 ${value}`, sourceRef: qimenOptions };
  }
  if (caseId === 'qimen-local-pan-shiftPalace-1' && input.options?.shiftPalace === 1) {
    return { key: 'local-chart-shift/1', label: '奇门：移星一宫的本地盘', sourceRef: qimenCalc };
  }
  if (caseId === 'qimen-local-wangshuai-baseline' && input.opts?.paiPanType === 3) {
    return { key: 'local-chart/snapshot', label: '奇门：固定农历输入的日家盘快照（八宫详解与旺衰）',
      sourceRef: 'components/dunjia/calc/snapshot.js' };
  }
}

// These retained pack buckets have obsolete or overly broad labels.
// Register narrow, current source checks without adopting those labels as coverage.
const packs = [
  ['acg', 'js', 'HB.DESTINY.ACG.', ['OUTPUT.META'], acgCheck],
  ['zeri', 'js', 'HB.DESTINY.ZERI.', ['OUTPUT.CONDITION_TREE'], zeriCheck],
  ['election', 'js', 'HB.DESTINY.ELECTION.', ['OUTPUT.MUNDANE_SET'], electionCheck],
  ['bazi', 'ts', 'HB.DESTINY.BAZI.', ['BRANCH.SOUTH_MONTH.CHONG', 'BRANCH.ZI_HOUR_MODE.YEZI', 'BRANCH.ZI_HOUR_MODE.ZIZHENG', 'OUTPUT.FOUR_COLUMNS'], baziCheck],
  ['qimen', 'ts', 'HB.DIVINATION.QIMEN.', [
    ...[...anGan].map(value => 'BRANCH.ANGAN_MODE.' + value.toUpperCase()),
    ...[...jiGong].map(value => 'BRANCH.JIGONG_MODE.' + value.toUpperCase()),
    'BRANCH.SHIFT_PALACE.1', 'OUTPUT.BAGONG',
  ], qimenCheck],
];

export const sourcePackCheckKey = (pack, behaviorId, caseId) => JSON.stringify([pack, behaviorId, caseId]);

export function registerSourcePackChecks(obligations, root, source) {
  const checks = new Map(), groups = new Map();
  const status = source.status === 'current' ? 'missing' : 'blocked';
  const base = path.join(root instanceof URL ? fileURLToPath(root) : root, 'acceptance/oracle/packs');
  for (const [technique, runtime, prefix, topics, check] of packs) {
    const pack = `horosa-web-3.11.3-${technique}-local-${runtime}`;
    const dir = path.join(base, pack);
    for (const topic of topics) {
      const behaviorId = prefix + topic;
      for (const file of readdirSync(path.join(dir, 'cases', behaviorId)).sort()) {
        if (!file.endsWith('.json')) continue;
        const entry = JSON.parse(readFileSync(path.join(dir, 'cases', behaviorId, file), 'utf8'));
        const { caseId, request } = entry;
        if (entry.oracleId !== pack || entry.behaviorId !== behaviorId ||
            path.posix.basename(caseRelPath(behaviorId, caseId)) !== file) throw Error(`Invalid source check identity: ${file}`);
        const rule = check(request.body, caseId);
        if (!rule) continue;
        const { key, label, sourceRef, fields, scope = 'case' } = rule;
        const target = `source-pack:${technique}/${key}`;
        if (!groups.has(target)) groups.set(target, { id: target, dimension: 'source-pack-case', technique, label,
          scope, ...(fields && { fields }), sourceRef, status, caseIds: [] });
        groups.get(target).caseIds.push(caseId);
        checks.set(sourcePackCheckKey(pack, behaviorId, caseId), { target, caseId, scope, fields });
      }
    }
  }
  obligations.push(...groups.values());
  return checks;
}
