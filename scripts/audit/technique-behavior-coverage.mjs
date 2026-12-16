import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { loadCandidate, loadReference, sha256 } from './technique-behavior-coverage.sources.mjs';
import { applyRunEvidence, loadConsumerObligations, registerHistoricalCases, registerHttpBehaviorCases } from './technique-behavior-coverage.evidence.mjs';
import { replayPageModels } from './technique-behavior-coverage.models.mjs';
import { workbenchChoiceRegistrations } from './lib/technique-workbench-choices.mjs';
import { liurenRegistrations } from './lib/technique-workbench-liuren.mjs';
import { registerSourcePackChecks } from './lib/technique-source-pack-checks.mjs';
import { reviewHistoricalApplicability } from '../../acceptance/oracle/tools/historical-applicability.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const json = file => JSON.parse(readFileSync(path.join(root, file), 'utf8'));
const nonTechnique = { aianalysis: 'AI analysis', astrodata: 'profile database', xuanshi: 'historical content' };
const aliases = { guazhan: 'liuyao', 'cetian-yiyu': 'cetian', 'auxiliary-gong12': 'gong12',
  'auxiliary-guasym': 'guasym', 'auxiliary-pithy': 'bazi-pithy', astrochart: 'astrology', guolao: 'qizhengkin',
  indiachart: 'india', dunjia: 'qimen', sanshiunited: 'sanshi', liureng: 'liureng-gods', jieqichart: 'fenzhi', astrochart3D: 'chart3d' };
const auxInventories = { germanytech: 'germany', hellenastro: 'aux-derived', dwadasamsa: 'aux-derived', locastro: 'acg',
  relocation: 'relocation', harmonic: 'harmonic', draconic: 'draconic', otherbu: 'dice', horary: 'horary',
  election: 'election', mundane: 'mundane', babylon: 'babylon' };
const relationshipInventories = { Comp: 'synastry', Composite: 'composite', Synastry: 'relative-extra',
  TimeSpace: 'relative-extra', Marks: 'relative-extra', Score: 'relative-extra' };
const predictiveInventories = { progressions: 'secondary', zodialrelease: 'zodiacalrelease', profection: 'profection',
  solararc: 'solararc', solarreturn: 'solarreturn', lunarreturn: 'lunarreturn', planetaryarc: 'planetaryarc' };
const settingsRoutes = { kinastro: ['shusuan', 'mingother'], tianxingzeri: ['zeri/tianxing'], acg: ['auxchart/locastro'],
  mundanecycles: ['auxchart/mundane'], astrodetails: ['astrochart'], india: ['indiachart'] };
const witness = {
  result: '从该正常入口取得指定输入的完整原版结果，并与本端对应盘对象或最终组合比较。',
  'chart-combination': '用同一组时地、人物和方法选项驱动两端组合入口，比较最终组合结果。',
  'historical-behavior': '核对登记的每个用例输入、断言范围及当前原版与候选的完整对应值。',
  'historical-case': '复核该历史例外的新录制输入、原版结果与本端结果；按登记的观察范围计数。',
  'source-pack-case': '按登记输入执行原版和本端的指定源码函数或有界结果组合，核对该范围的实际输出。',
  'reference-setting': '经正常入口选用该设置，核对原版实选值和最终结果。',
  'module-input': '在登记模块输入该值，核对完整请求和该选择产生的原版结果。',
  'archive-result': '同一合成档案须在两端正常载入，按保存时参数重新排盘并对比结果。',
  'archive-ipc': '从 SQLite 读取已保存的盘，用恢复参数经同一桌面 IPC 重算并核对原版。',
  runtime: '从该注册的正式运行入口实际计算，并与同输入原版的完整对应计算比较。',
  skill: '按已登记 Skill 输入显式选源，独立验算原版完整计算树并检查候选身份。',
  'workbench-case': '在已挂载的盘面操作并读取实际结果对象，核对同设置和时钟下的原版完整盘。',
  'consumer-transport': '通过本运行端的生产请求路径核对该端点所有登记的原始输入与完整响应。',
};

// These cases require inputs from more than one component or chart. A pass on an
// underlying single chart cannot establish the derived positions, rows or selected persons.
const combinedResults = {
  'relativechart': [['distinct-births', '独立指定两人的时地、时区与性别，核对合盘最终结果'],
    ['swapped-pair', '交换两个不同出生档案，核对合盘最终结果及主客归属']],
  'sanshiunited': [['same-time-three-boards', '相同民用时刻、换日与地理输入的六壬、奇门、太乙合一结果']],
  'dunjia': [['calendar-and-cast', '非默认起局法搭配农历节气及晚子时边界的完整盘']],
  'bazi': [['late-zi-day-boundary', '晚子时日期归属与时间算法组合下的四柱及运势']],
  'direction/solarreturn': [['birth-and-return-location', '出生地与相异返照地、目标年份的返照盘']],
  'direction/lunarreturn': [['birth-and-return-location', '出生地与相异返照地、目标月份的返照盘']],
  'direction/progressions': [['birth-and-target', '出生盘和另一个时区的目标时刻共同确定的推运盘']],
  'auxchart/relocation': [['birth-and-new-location', '固定出生时刻、改变经纬度后的重置盘']],
  'auxchart/locastro': [['birth-and-map', '出生时刻计算后组合出的地图线及其地理位置']],
};

function inventoryFor(route, known) {
  const [parent, child] = route.id.split('/');
  let names;
  if (parent === 'auxchart') names = [auxInventories[child]];
  else if (parent === 'relativechart') names = [relationshipInventories[child]];
  else if (parent === 'direction') names = ['direction', predictiveInventories[child]];
  else if (parent === 'calendar') names = child === 'nongli' ? ['calendar', 'nongli'] : ['calendar'];
  else if (parent === 'zeri') names = ['zeri'];
  else if (parent === 'astrochart') names = child === '6' ? ['astrology', 'analysis'] : ['astrology'];
  else names = [aliases[route.kind] ?? route.kind, aliases[parent] ?? parent, child];
  return [...new Set(names.filter(name => known.has(name)))];
}

function increment(counts, key) {
  counts[key] = (counts[key] ?? 0) + 1;
}

export function summarize(obligations) {
  const counts = { applicable: obligations.length, verified: 0, failed: 0, missing: 0, blocked: 0 };
  for (const item of obligations) {
    if (!['verified', 'failed', 'missing', 'blocked'].includes(item.status)) throw Error(`Unknown status on ${item.id}`);
    counts[item.status]++;
  }
  return counts;
}

export function buildObligations({ candidate, reference, history, exceptions, retiredExceptions = [], verifiedScopes = new Map() }) {
  const obligations = new Map();
  function add(id, dimension, fields, reason) {
    if (obligations.has(id)) throw Error(`Duplicate obligation ${id}`);
    const block = reason || (reference.status !== 'current' && 'Designated active reference is unavailable or differs from the reviewed release.');
    obligations.set(id, { id, dimension, ...fields, status: block ? 'blocked' : 'missing', ...(block ? { reason: block } : {}) });
  }
  const registered = new Map(candidate.modules.map(row => [row.kind, row]));
  const previous = new Set(history.map(row => row.technique));
  const origins = new Map(reference.routes.map(row => [row.id, row]));
  const local = new Map(candidate.routes.map(row => [row.id, row]));
  const routes = [], excludedRoutes = [];
  for (const id of new Set([...origins.keys(), ...local.keys()])) {
    const source = origins.get(id), current = local.get(id);
    if (Object.hasOwn(nonTechnique, id)) {
      excludedRoutes.push({ id, reason: nonTechnique[id] });
      continue;
    }
    const route = { id, label: source?.label ?? current?.label ?? id, kind: current?.kind ?? null, variant: current?.variant ?? null,
      reference: source?.file ?? null, candidate: Boolean(current), groupOnly: Boolean(source?.groupOnly || current?.groupOnly) };
    route.inventories = inventoryFor(route, previous);
    routes.push(route);
    const problem = !source ? 'No corresponding entry in the active reference catalogue.' :
      !current ? 'Reference entry has no current workbench binding.' : null;
    if (!route.groupOnly || problem) add('result:' + id, 'result', { route: id, label: route.label }, problem);
    if (!route.groupOnly) {
      const cases = combinedResults[id] ?? (id.startsWith('relativechart/') ? combinedResults.relativechart : []);
      for (const [key, label] of cases) add(`combination:${id}/${key}`, 'chart-combination', { route: id, label }, problem);
    }
  }

  // Keep each historical assertion once even when several menu variants share an inventory.
  // Exceptions are evidence pointers. An old approval or pass does not establish a result.
  const historical = { inventories: history.length, items: 0, excluded: 0, statusCounts: {}, exclusions: [], exceptions: exceptions.length,
    retiredExceptions: retiredExceptions.length,
    targets: Object.fromEntries(history.map(doc => [doc.technique, doc.oracleTarget?.version ?? null])),
    exceptionRegister: exceptions.map(({ excId, behaviorId, category, disposition, status, reason, reviewBy }) =>
      ({ excId, behaviorId, category, disposition, status, reason, reviewBy })),
    retiredExceptionRegister: retiredExceptions.map(({ excId, behaviorId, currentStatus, coverageScope, currentEvidence, currentOracleCaseIds }) =>
      ({ excId, behaviorId, currentStatus, coverageScope, currentEvidence, currentOracleCaseIds })) };
  const exceptionById = new Map([...retiredExceptions, ...exceptions].map(item => [item.behaviorId, item]));
  for (const doc of history) for (const item of doc.items) {
    historical.items++;
    increment(historical.statusCounts, item.status);
    if (doc.technique === 'content-pages') {
      historical.exclusions.push({ id: item.id, reason: 'content or AI page' });
      historical.excluded++;
      continue;
    }
    const scope = verifiedScopes.get(item.id);
    if (scope) {
      historical.exclusions.push({ id: item.id, ...scope });
      historical.excluded++;
      continue;
    }
    const match = exceptionById.get(item.id);
    const related = routes.filter(row => row.inventories.includes(doc.technique) && !row.groupOnly).map(row => row.id);
    const fields = { technique: doc.technique, label: item.description, aspect: item.aspect, routes: related,
      historicalStatus: item.status, sourceRef: item.sourceRef, contractRef: item.contractRef,
      caseIds: item.oracleCaseIds ?? [], ...(match ? { exceptionId: match.excId } : {}) };
    add(item.id, 'historical-behavior', fields);
  }

  for (const page of reference.settings) {
    const owners = settingsRoutes[page.page] ?? routes.filter(r => r.id === page.page || r.id.split('/').at(-1) === page.page).map(r => r.id);
    for (const key of page.fields) {
      const choices = page.choices?.[key];
      for (const value of choices?.length ? choices : [undefined]) {
        const id = ['setting:' + page.page, key, ...(value === undefined ? [] : [encodeURIComponent(String(value))])].join('/');
        add(id, 'reference-setting', { routes: owners, page: page.page, option: key, file: page.file,
          valueDomain: value === undefined ? 'not enumerated' : 'declared choice',
          ...(value === undefined ? {} : { value }) }, !owners.length && 'Reference settings owner has no workbench mapping.');
      }
    }
  }
  for (const { kind, optionFields } of registered.values()) {
    for (const field of optionFields ?? []) {
      const values = field.choices?.map(choice => choice.value) ?? (field.type === 'boolean' ? [false, true] : []);
      for (const value of values.length ? values : [undefined]) {
        const id = ['choice:' + kind, field.key, ...(value === undefined ? [] : [encodeURIComponent(String(value))])].join('/');
        add(id, 'module-input', { kind, field: field.key, label: field.label, type: field.type, hidden: Boolean(field.hidden),
          ...(value === undefined ? {} : { value }) });
      }
    }
  }
  const desktop = new Map(candidate.desktopKinds.map(row => [row.kind, row]));
  const serviceKinds = new Set(candidate.serviceKinds);
  for (const cap of candidate.capabilities) {
    const kind = cap.kind, binding = desktop.get(kind);
    const clientRpc = cap.nativeEntry === 'client' && Boolean(cap.endpoint);
    if (cap.nativeBuild || cap.nativeEntry === 'panel' || binding?.endpoint || clientRpc) {
      const agrees = binding ? (cap.nativeBuild === true) === binding.build && cap.endpoint === binding.endpoint : clientRpc;
      add(`runtime:${kind}/tauri`, 'runtime', { kind, runtime: 'tauri', endpoint: cap.endpoint },
        !agrees && 'TypeScript and Rust declare different desktop dispatch. The actual RPC needs review.');
    }
    if (cap.offline) add(`runtime:${kind}/offline`, 'runtime', { kind, runtime: 'offline', endpoint: 'platform/offlineCalculationEngine' });
    if (['client', 'client-engine'].includes(cap.nativeEntry)) {
      add(`runtime:${kind}/client`, 'runtime', { kind, runtime: 'client', endpoint: cap.endpoint || 'client engine' });
    }
  }
  for (const row of candidate.desktopKinds) {
    if (!candidate.capabilities.some(cap => cap.kind === row.kind)) {
      add(`runtime:${row.kind}/tauri`, 'runtime', { kind: row.kind, runtime: 'tauri', endpoint: row.endpoint },
        'Desktop capability is absent from the current module capability registry.');
    }
  }
  for (const kind of serviceKinds) add(`runtime:${kind}/service`, 'runtime', { kind, runtime: 'service', endpoint: 'xuanyu-contract::compute_legacy_at_uncached' });
  for (const pilot of candidate.pilots) add(`skill:${pilot.id}`, 'skill', { technique: pilot.id, tool: pilot.tool, endpoint: '/api/v1/techniques/run' });
  for (const row of reference.archives) {
    const savedRoute = [row.tab, row.subTab].filter(Boolean).join('/');
    const route = row.value === 'tarot' && local.has('tarot') ? 'tarot' : savedRoute;
    add('archive:event/' + row.value, 'archive-result', { route, savedRoute, file: row.file, label: row.label },
      !local.has(route) && 'Saved event does not resolve to a current route.');
  }
  add('archive:tauri-recalculate', 'archive-ipc', { label: '通过桌面原生命令保存并读取档案，再按还原参数重排和核对' });
  // The birth-chart drawer and event-case selector have separate restore paths.
  for (const route of ['astrochart', 'bazi', 'dunjia', 'indiachart']) {
    if (origins.has(route)) add('archive:birth/' + route, 'archive-result',
      { route, label: '恢复出生档案的时地与计算选项，按原版入口重排并核对完整结果' });
  }
  return { obligations: [...obligations.values()], routes, excludedRoutes, historical };
}

function historicalAnchors(history, source) {
  const anchors = new Map();
  for (const item of history.flatMap(doc => doc.items)) {
    if (!item.sourceRef || anchors.has(item.sourceRef)) continue;
    const match = /^([\w./-]+\.(?:js|jsx|java|py|ts|tsx|json))(?::(\d+)(?:-\d+)?)?$/.exec(item.sourceRef);
    const file = match?.[1];
    let reading = { status: 'unresolved' };
    if (file && !file.split('/').includes('..') && source.status === 'current') {
      if (anchors.has(file)) reading = anchors.get(file);
      else {
        try {
          const bytes = readFileSync(path.join(source.path, file));
          reading = { status: 'located', path: file, fileSha256: sha256(bytes), lines: bytes.toString('utf8').split('\n').length };
        } catch { reading = { status: 'missing', path: file }; }
        anchors.set(file, reading);
      }
    }
    const line = Number(match?.[2]);
    anchors.set(item.sourceRef, line ? { ...reading, line, ...(line > reading.lines ? { status: 'line no longer exists' } : {}) } : reading);
  }
  return Object.fromEntries(anchors);
}

function techniqueCounts(report) {
  // Multi-owner rows appear in each relevant route; transport endpoints retain their own namespace.
  const groups = new Map();
  for (const row of report.obligations) {
    const owners = new Set([...(row.routes ?? []), row.route].filter(Boolean).map(id => id.split('/')[0]));
    if (!owners.size && row.kind) {
      for (const target of report.routes.filter(route => route.kind === row.kind)) owners.add(target.id.split('/')[0]);
    }
    if (!owners.size) owners.add(row.dimension === 'consumer-transport' ? row.lane ?? 'transport' : row.technique ?? row.kind ?? row.page ?? row.dimension);
    for (const owner of owners) {
      if (!groups.has(owner)) groups.set(owner, []);
      groups.get(owner).push(row);
    }
  }
  return Object.fromEntries([...groups].sort(([a], [b]) => a.localeCompare(b)).map(([owner, rows]) =>
    [owner, { ...summarize(rows), dimensions: Object.fromEntries([...new Set(rows.map(r => r.dimension))].map(d =>
      [d, summarize(rows.filter(row => row.dimension === d))])) }]));
}

export async function buildTechniqueBehaviorCoverage({ evidence, runId, pageModelEvidence, candidateSha256 } = {}) {
  const source = await loadReference(root);
  const candidate = loadCandidate(root);
  const dir = 'acceptance/inventory/techniques';
  const history = readdirSync(path.join(root, dir)).filter(f => f.endsWith('.json')).sort().map(f => json(dir + '/' + f));
  const { records: exceptions, retiredRecords: retiredExceptions } = json('acceptance/reports/exceptions.json');
  const { verified: verifiedScopes, review: scopeReview } = reviewHistoricalApplicability({ root, source, history, evidence, runId });
  const report = buildObligations({ candidate, reference: source, history, exceptions, retiredExceptions, verifiedScopes });
  report.historical.scopeReview = scopeReview;
  report.historical.sourceAnchors = historicalAnchors(history, source);
  report.unenumeratedSettings = source.settings.map(page => ({ page: page.page, file: page.file,
    fields: page.fields.filter(key => !page.choices?.[key]?.length),
    otherInputsAndState: Object.keys(page.exempt) })).filter(row => row.fields.length || row.otherInputsAndState.length);
  const historicalPlan = registerHistoricalCases(report.obligations, root, source);
  const sourcePackChecks = registerSourcePackChecks(report.obligations, root, source);
  const httpPlan = await registerHttpBehaviorCases(report.obligations, source);
  const consumerPlan = await loadConsumerObligations(report.obligations, source);
  const choiceCases = Map.groupBy([...workbenchChoiceRegistrations(), ...liurenRegistrations()], item => item.target);
  for (const obligation of report.obligations) {
    const cases = choiceCases.get(obligation.id);
    if (cases) obligation.caseIds = cases.map(item => item.id);
  }
  const observations = evidence ? await applyRunEvidence({ root, source, ...report, evidence, runId, candidateSha256,
    consumerPlan, historicalPlan, httpPlan, sourcePackChecks }) : [];
  observations.push(await replayPageModels({ root, source, obligations: report.obligations, runId: runId ?? null,
    pageModelEvidence, candidateSha256 }));
  for (const row of report.obligations) if (row.status === 'missing') {
    row.reason = row.evidence?.length ? `仍需补齐完整范围或其余登记用例。 ${witness[row.dimension]}` : witness[row.dimension];
  }
  const dimensions = Object.fromEntries([...new Set(report.obligations.map(row => row.dimension))].map(dimension =>
    [dimension, summarize(report.obligations.filter(row => row.dimension === dimension))]));
  const { routes, settings, archives, ...identity } = source;
  const browserFixtures = 'scripts/audit/fixtures';
  const browserSources = readdirSync(path.join(root, browserFixtures)).filter(name => name.endsWith('browser-reference.json'))
    .map(name => { const data = json(browserFixtures + '/' + name); return { file: browserFixtures + '/' + name, build: data.reference.build, cases: Object.keys(data.cases) }; });
  return { schemaVersion: 1, runId: evidence || pageModelEvidence ? runId : null, source: identity, summary: summarize(report.obligations), dimensions,
    catalogue: { referenceMain: routes.filter(r => !r.id.includes('/')).length, candidateMain: candidate.routes.filter(r => !r.id.includes('/')).length,
      modules: candidate.modules.length, registeredKinds: candidate.modules.map(row => row.kind),
      registryDiagnostics: candidate.diagnostics, capabilities: candidate.capabilities, desktopCapabilities: candidate.desktopKinds,
      serviceKinds: candidate.serviceKinds, pageSettings: settings, caseTypes: archives, browserSources },
    ...report, byTechnique: techniqueCounts(report), observations, limitations: [
      'Counts refer to distinct review obligations. An observed result covers its named inputs and comparison scope.',
      'Registered fields and finite declared choices are enumerated. Free-form inputs, dynamically generated controls and interactions outside named cases require additional review.',
      'unenumeratedSettings lists fields without a resolved finite domain and the reference registry’s non-persisted inputs/state. Historical source anchors locate files/lines only; they do not revalidate the old assertion.',
      'A recorded backend response or selected DOM fields alone cannot establish a complete composite workbench or an archive recalculation.',
    ] };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const { values } = parseArgs({ options: { json: { type: 'boolean' }, summary: { type: 'boolean' }, strict: { type: 'boolean' },
      evidence: { type: 'string' }, 'run-id': { type: 'string' },
      'page-model-evidence': { type: 'string' }, 'candidate-sha256': { type: 'string' } } });
    const report = await buildTechniqueBehaviorCoverage({ evidence: values.evidence, runId: values['run-id'],
      pageModelEvidence: values['page-model-evidence'], candidateSha256: values['candidate-sha256'] });
    const { status, version, path: location, referenceRevision, checkoutHead, fingerprint, problem } = report.source;
    const { inventories, items, excluded, statusCounts, exceptions, retiredExceptions, scopeReview } = report.historical;
    const compact = { source: { status, version, path: location, referenceRevision, checkoutHead, fingerprint, problem },
      summary: report.summary, dimensions: report.dimensions, historical: { inventories, items, excluded, statusCounts, exceptions, retiredExceptions, scopeReview },
      observations: report.observations.map(({ cases, sourceFiles, candidateFiles, ...data }) => ({
        ...data, ...(cases ? { collected: cases.length, passed: cases.filter(row => row.equal).length } : {}) })) };
    console.log(JSON.stringify(values.json && !values.summary ? report : compact, null, values.json ? undefined : 2));
    if (values.strict && (report.source.status !== 'current' || !report.summary.applicable || report.summary.verified !== report.summary.applicable)) process.exitCode = 1;
  } catch (error) { console.error(error.message); process.exitCode = 2; }
}
