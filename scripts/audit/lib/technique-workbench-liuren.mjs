import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { withOriginalWorkbench } from './technique-workbench-original.mjs';
import { liurenCastCases } from './technique-workbench-liuren-casts.mjs';
import { compareLiurenCastResults, liurenCastTargets } from './technique-workbench-liuren-cast-results.mjs';

export const liurenMoment = { date: '1990-01-01', time: '12:00:00', zone: '+08:00',
  lon: '119e19', lat: '26n04', longitude: 119 + 19 / 60, latitude: 26 + 4 / 60, gender: 'male' };
const choices = [
  ['guirengType', 'guireng', '贵人体系', '贵人体系', [2, 0, 1, 3, 4], ['星占法贵人', '六壬法贵人', '遁甲法贵人', '甲戊兼牛羊', '干合阳阴贵']],
  ['fenZhouYe', 'fenZhouYe', '分昼夜', '分昼夜', ['chenhun', 'maoyou', 'yinshen'], ['晨昏分昼夜（默认）', '卯酉分昼夜', '寅申分昼夜']],
  ['seHaiMethod', 'seHaiMethod', '涉害取舍', '涉害取舍', ['app', 'standard', 'mengzhongji'], ['仅下贼上（默认）', '标准深浅两向', '直取孟仲季']],
  ['seHaiBoundary', 'seHaiBoundary', '涉害起讫', '涉害起讫', ['app', 'both', 'neither'], ['计起点不计本家（默认）', '两端皆计', '皆不计']],
  ['shiRuKe', 'shiRuKe', '始入课', '始入课', [false, true], ['并入重审（默认）', '单列·九法变十法']],
  ['yueMode', 'yueJiangMethod', '换将', '换将', ['zhongqi', 'jieqi', 'richan'], ['中气过宫（默认）', '节气换将', '太阳过宫·日躔（含岁差）']],
  ['yinyangSystem', 'yinyangSystem', '昼夜阳阴归属', '昼夜阳阴归属', ['danmu', 'yinyang'], ['旦暮系（默认）', '星历阳阴系']],
];
export const liurenPlan = choices.flatMap(([field, originalField, label, originalLabel, values, labels]) => {
  const ordered = [...values.slice(1), values[0]];
  return ordered.map((value, i) => ({ id: `workbench/liureng/${field}/${value}`, field, originalField, label, originalLabel, value,
    before: ordered.at(i - 1), option: labels[values.indexOf(value)],
    selected: field === 'yueMode' && value === 'richan' ? ['日躔（含岁差）', '太阳过宫·日躔（含岁差）'] : [labels[values.indexOf(value)]],
    beforeLabel: labels[values.indexOf(ordered.at(i - 1))],
    targets: [`setting:liureng/${originalField}`, `choice:liureng-gods/${field === 'yueMode' ? 'yuejiangMethod' : field}/${
      field === 'yinyangSystem' && value === 'danmu' ? 'default' : value}`],
    ...(field === 'yinyangSystem' && { prerequisite: { field: 'guirengType', option: '六壬法贵人', value: 0 } }),
  }));
});

const optionRegistrations = ({ id, targets }) => targets.map(target => ({ id, target }));
export const liurenRegistrations = () => [...liurenPlan.flatMap(optionRegistrations),
  ...liurenCastCases.flatMap(item => optionRegistrations({ id: item.id, targets: liurenCastTargets(item) }))];

export const liurenEvidenceFiles = ['liuren-original.json', 'liuren-candidate-rows.json', 'liuren-candidate-vitest.json', 'liuren-processes.json', 'liuren-candidate-sources.json'];
export const liurenCandidateFiles = ['scripts/audit/replay-technique-workbench-liuren.mjs', 'scripts/audit/replay-technique-workbench-liuren.py',
  'scripts/audit/lib/technique-workbench-liuren.mjs', 'scripts/audit/lib/technique-workbench-liuren.d.mts', 'scripts/audit/lib/technique-workbench-original.mjs',
  'scripts/audit/lib/technique-workbench-liuren-casts.mjs', 'scripts/audit/lib/technique-workbench-liuren-casts.d.mts',
  'scripts/audit/lib/technique-workbench-liuren-cast-results.mjs',
  'web/tests/liuren-workbench-live.integration.test.tsx', 'web/src/renderers/liuren/LiuRenStudio.tsx',
  'web/src/renderers/liuren/LiuRenSettingsSidebar.tsx', 'web/src/renderers/liuren/liurenSource.ts',
  'web/src/platform/liureng/workbench.ts', 'web/src/platform/liureng/panels.ts', 'web/src/platform/sanshi/liuRengSnapshotSlice.js',
  'web/src/platform/liureng/liurenReference.js', 'web/src/platform/liureng/LRConst.js', 'web/src/platform/zeri/liurengMainCore.js',
  'web/src/components/module-form/completeModuleDirectory.ts', 'web/src/components/shared/FieldSelect.tsx', 'web/src/components/ui/combobox.tsx',
  'web/src/platform/tauriBridge.ts', 'web/src/platform/apiTransport.ts', 'web/src/ai/snapshotRegistry.ts', 'web/src/ai/techniqueSnapshots.ts', 'pnpm-lock.yaml'];

export async function validateLiurenWorkbenchReport({ root, source, report, directory, runId, exitCode, candidateSha256 }) {
  const { workbenchChoiceFileHashes } = await import('./technique-workbench-choices.mjs');
  assert.ok(report.schemaVersion === 1 && report.collector === 'workbench-liuren' && report.runId === runId &&
    report.referenceRevision === source.referenceRevision && realpathSync(report.referenceRoot) === realpathSync(source.path));
  assert.deepEqual(report.files, workbenchChoiceFileHashes(directory, liurenEvidenceFiles));
  const [reference, candidate, vitest, process, candidateSources] = liurenEvidenceFiles.map(name => JSON.parse(readFileSync(path.join(directory, name))));
  assert.deepEqual(workbenchChoiceFileHashes(root, liurenCandidateFiles), candidateSources);
  for (const name of ['components/lrzhan/LiuRengMain.js', 'components/lrzhan/main/inputPanel.js', 'utils/moduleAiSnapshot.js']) {
    assert.ok(Object.hasOwn(reference.sources, 'astrostudyui/src/' + name));
  }
  assert.deepEqual(workbenchChoiceFileHashes(source.path, Object.keys(reference.sources)), reference.sources);
  assert.equal(process.runId, runId);
  assert.equal(process.referenceProof.checkout.referenceRevision, source.referenceRevision);
  assert.deepEqual(process.referenceBefore, process.referenceAfter);
  assert.equal(process.candidate.sha256, candidateSha256);
  assert.equal(process.candidate.port, 19077);
  assert.deepEqual(process.candidate, process.candidateAfter);
  assert.deepEqual(process.released, [19074, 19075, 19076, 19077]);
  assert.ok(process.warmup.completedBeforeRequests && process.referenceBefore.java.listeners[0].port === 19075);
  assert.ok(vitest.success && vitest.numPassedTests === 1 && vitest.numTotalTests === 1);
  const referenceRoutes = ['/chart', '/liureng/gods', '/liureng/runyear'];
  assert.ok(referenceRoutes.every(endpoint => reference.http.some(row => row.endpoint === endpoint)));
  assert.ok(reference.http.every(row => row.status === 200 && referenceRoutes.includes(row.endpoint) && row.rawBodyBase64 && JSON.parse(row.decoded).Result));
  assert.ok(candidate.http.every(row => row.status === 200 && JSON.parse(row.request) && JSON.parse(row.response)));
  assert.ok(candidate.http.some(row => row.endpoint === '/api/v1/calculate') && candidate.http.some(row => row.endpoint === '/api/v1/pc/operations'));
  const casts = compareLiurenCasts(reference, candidate);
  assert.equal(casts.casts.length, process.casts ? liurenCastCases.length : 0);
  assert.deepEqual(report.archive, casts.archive.length ? casts.archive : undefined);
  const cases = [...compareLiurenWorkbench(reference, candidate), ...casts.casts];
  assert.deepEqual(cases, report.cases);
  const equal = cases.every(row => row.equal);
  assert.equal(report.status, equal ? 'passed' : 'failed');
  assert.equal(exitCode, Number(!equal));
  return cases;
}

function snapshotLines(text) {
  const result = new Map();
  let section = '', position = 0;
  for (const line of text.split('\n')) {
    if (/^\[[^\]]+\]$/.test(line)) { section = line; position = 0; }
    let key = `${section}/${position++}`;
    while (result.has(key)) key += '/repeat';
    result.set(key, line);
  }
  return result;
}

function snapshotDiff(reference, candidate) {
  const expected = snapshotLines(reference), actual = snapshotLines(candidate);
  return [...new Set([...expected.keys(), ...actual.keys()])].filter(key => expected.get(key) !== actual.get(key))
    .map(path => ({ path, reference: expected.get(path) ?? null, candidate: actual.get(path) ?? null }));
}

export function compareLiurenCasts(original, candidate) {
  return compareLiurenCastResults(original, candidate, snapshotDiff);
}

export function compareLiurenWorkbench(original, candidate) {
  assert.deepEqual(original.input, liurenMoment);
  assert.deepEqual(candidate.input, liurenMoment);
  assert.equal(original.rows.length, liurenPlan.length);
  assert.equal(candidate.rows.length, liurenPlan.length);
  return liurenPlan.map((item, index) => {
    const left = original.rows[index], right = candidate.rows[index];
    for (const row of [left, right]) {
      assert.equal(row.id, item.id);
      assert.equal(row.value, item.value);
      assert.ok(row.offered.includes(item.option) && item.selected.includes(row.selected), item.id);
      for (const section of ['[起盘信息]', '[四课]', '[三传]', '[七政]']) assert.ok(row.snapshot.includes(section), `${item.id} ${section}`);
    }
    assert.equal(left.before, item.before);
    // Original and candidate intentionally abbreviate the selected richan title differently.
    assert.equal(right.before, item.beforeLabel, item.id);
    const differences = snapshotDiff(left.snapshot, right.snapshot);
    return { id: item.id, targets: item.targets, equal: differences.length === 0, differences, producedResult: true,
      scope: 'Actual workbench option and complete mounted LiuRen snapshot including heaven/earth board, four lessons, three transmissions and reference sections' };
  });
}

export function liurenControlText(text) {
  return text?.trim().replaceAll('(', '（').replaceAll(')', '）') ?? '';
}

async function waitFor(check, label) {
  for (let i = 0; i < 200; i++) {
    const value = check();
    if (value) return value;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw Error(`Original LiuRen ${label} did not finish`);
}

export async function captureOriginalLiuren(root, source, origin, includeCasts = false) {
  assert.equal(new URL(origin).origin, 'http://127.0.0.1:19075');
  const entry = `export {default as Workbench} from './src/components/lrzhan/LiuRengMain';
    export {default as DateTime} from './src/components/comp/DateTime';
    export {loadModuleAISnapshot} from './src/utils/moduleAiSnapshot';
    export {MODULE_SNAPSHOT_REFRESH_EVENT} from './src/utils/moduleSnapshotRefresh';
    export {setGlobalStore} from './src/utils/storageutil';
    export {caseRecordFieldsPatch} from './src/utils/kentangCaseSave';
    export {LIURENG_PAGE_SETTINGS as settings} from './src/components/lrzhan/main/castLayout';
    export {default as request, decryptResponse} from './src/utils/request';`;
  const http = [], casts = [], archive = [];
  const capture = await withOriginalWorkbench(root, source, entry, async ({ Workbench, DateTime, loadModuleAISnapshot, MODULE_SNAPSHOT_REFRESH_EVENT, decryptResponse,
    caseRecordFieldsPatch, setGlobalStore, settings, request, host, window, React, ReactDOM, act, dispatch }) => {
    const { date, time, zone, lon, lat, longitude, latitude } = liurenMoment;
    const params = { date, time, zone, lon, lat, ad: 1, gender: true, hsys: 0, zodiacal: 0 };
    const reply = await request(`${origin}/chart`, { body: JSON.stringify(params), silent: true });
    assert.ok(reply?.Result?.chart?.objects?.length, 'Original normal chart ingress did not return a wheel');
    const dt = new DateTime({ ad: 1, zone, year: 1990, month: 1, date: 1, hour: 12, minute: 0, second: 0 });
    const fields = Object.fromEntries(Object.entries({ date: dt, time: dt, ad: 1, zone, lon, lat, gpsLon: longitude, gpsLat: latitude, gender: 1,
      after23NewDay: 1, lateZiHourUseNextDay: 1 }).map(([key, value]) => [key, { value }]));
    let mounted, saveRecord;
    const dispatchAction = action => {
      if (action.type === 'astro/openDrawer' && action.payload.key === 'caseadd') saveRecord = action.payload.record;
    };
    const render = (activeFields) => act(() => {
      mounted = ReactDOM.render(React.createElement(Workbench, { value: reply.Result, fields: activeFields, dispatch: dispatchAction }), host);
    });
    const clickButton = (label, dockLabel = label) => {
      const dockAction = [...host.querySelectorAll('.xuanyu-liureng-quick-dock button')]
        .find(button => button.title === dockLabel);
      // Ant Design renders the two characters in legacy buttons with a space.
      const button = dockAction ?? [...host.querySelectorAll('button')]
        .find(button => button.textContent.replace(/\s+/g, '') === label);
      assert.ok(button && !button.disabled, `Missing enabled original LiuRen action: ${dockLabel}`);
      dispatch(button, 'click');
    };
    render(fields);
    clickButton('起课');
    await waitFor(() => mounted.state.runyear && loadModuleAISnapshot('liureng')?.content, 'first cast including birth and run year');
    const control = label => {
      const fields = [...host.querySelectorAll('.xuanyu-liureng-select-field')];
      const input = fields.find(node => node.firstElementChild.textContent === label);
      assert.ok(input, `Missing original ${label} control; found ${fields.map(node => node.firstElementChild.textContent).join(', ')}`);
      return input;
    };
    const selectedText = label => liurenControlText(control(label).querySelector('.ant-select-selection-item').textContent);
    const choose = (label, option) => {
      const input = control(label);
      const combo = input?.querySelector('[role=combobox]');
      dispatch(input?.querySelector('.ant-select-selector'), 'mousedown');
      const popup = window.document.getElementById(combo.getAttribute('aria-controls'));
      const shown = [...(popup.closest('.ant-select-dropdown') ?? popup).querySelectorAll('.ant-select-item-option')];
      const offered = shown.map(node => liurenControlText(node.textContent));
      dispatch(shown[offered.indexOf(option)], 'click');
      const selected = selectedText(label);
      return { offered, selected };
    };
    const rows = [];
    for (const item of liurenPlan) {
      if (item.prerequisite && settings.load().guireng !== 0) choose('贵人体系', item.prerequisite.option);
      const before = settings.load()[item.originalField];
      const { offered, selected } = choose(item.originalLabel, item.option);
      const value = settings.load()[item.originalField];
      assert.equal(value, item.value, item.id);
      const snapshot = loadModuleAISnapshot('liureng')?.content;
      rows.push({ id: item.id, before, value, offered, selected, snapshot });
    }
    if (includeCasts) {
      const saved = new Map();
      for (const item of liurenCastCases) {
        const before = mounted.state.castMethod;
        const { offered, selected } = choose('起课法', item.label);
        if (item.branch) choose('选时·时辰', `${item.branch}时`);
        if (item.number) {
          const input = host.querySelector('input[placeholder="输入数字"]');
          assert.ok(input, `Missing original number input for ${item.id}`);
          const setValue = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
          act(() => {
            setValue.call(input, item.number);
            input.dispatchEvent(new window.InputEvent('input', { bubbles: true, data: item.number, inputType: 'insertText' }));
          });
        }
        const { castMethod: value, xuanShiZhi: branch, yanShuNum: number } = mounted.state;
        const snapshot = loadModuleAISnapshot('liureng')?.content;
        assert.equal(value, item.value, item.id);
        if (item.branch) assert.equal(branch, item.branch, item.id);
        if (item.number) assert.equal(number, item.number, item.id);
        casts.push({ id: item.id, before, offered, value, selected, branch, number, snapshot });
        if (item.reopen) {
          saveRecord = undefined;
          clickButton('保存', '存为事盘');
          assert.equal(saveRecord?.payload.castMethod, item.value, item.id);
          assert.equal(saveRecord.payload.snapshot.content, snapshot, item.id);
          saved.set(item.id, JSON.parse(JSON.stringify(saveRecord)));
        }
      }
      const unmount = () => act(() => { ReactDOM.unmountComponentAtNode(host); });
      for (const [id, record] of saved) {
        unmount();
        const currentCase = Object.fromEntries(Object.entries({ ...record, cid: id }).map(([key, value]) => [key, { value }]));
        setGlobalStore({ user: { currentCase, appliedCaseCid: id, caseApplySeq: 1 } });
        const requestCount = http.length;
        render({ ...fields, ...caseRecordFieldsPatch(record, fields) });
        assert.equal(mounted.state.castMethod, record.payload.castMethod, id);
        assert.equal(mounted.state.xuanShiZhi, record.payload.xuanShiZhi, id);
        assert.equal(mounted.state.yanShuNum, record.payload.yanShuNum, id);
        const snapshotOnMount = loadModuleAISnapshot('liureng')?.content;
        // Use the DOM realm's event constructor for the original export refresh.
        const detail = { module: 'liureng', snapshotText: '' };
        window.dispatchEvent(new window.CustomEvent(MODULE_SNAPSHOT_REFRESH_EVENT, { detail }));
        const snapshot = loadModuleAISnapshot('liureng')?.content;
        assert.ok(detail.snapshotText && detail.snapshotText.trim() === snapshot, id);
        archive.push({ id, saved: record, selected: selectedText('起课法'), snapshotOnMount,
          snapshot, requests: http.length - requestCount });
      }
    }
    for (const row of http) {
      const response = new Response(null, { headers: row.headers });
      row.decoded = await decryptResponse(Buffer.from(row.rawBodyBase64, 'base64').toString('utf8'), response);
      assert.ok(JSON.parse(row.decoded), row.endpoint);
    }
    return rows;
  }, `${origin}/?srv=${encodeURIComponent(origin)}`, fetch => async (url, init) => {
    const target = new URL(url);
    assert.equal(target.origin, origin);
    assert.ok(['/chart', '/liureng/gods', '/liureng/runyear', '/horosaIdentity'].includes(target.pathname), target.pathname);
    const response = await fetch(url, init);
    if (target.pathname !== '/horosaIdentity') {
      const raw = Buffer.from(await (response.arrayBuffer ? response.arrayBuffer() : response.buffer()));
      const headers = {};
      response.headers.forEach((value, key) => { headers[key] = value; });
      http.push({ endpoint: target.pathname, request: init.body, status: response.status,
        headers, rawBodyBase64: raw.toString('base64') });
      return new Response(raw, { status: response.status, headers });
    }
    return response;
  });
  return { input: liurenMoment, http, ...capture, ...(includeCasts && { casts, archive }) };
}
