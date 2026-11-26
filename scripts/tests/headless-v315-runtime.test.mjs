import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

// Run against the compiled local Rust service with "pnpm headless:build" already complete.
const origin = new URL(process.env.HOROSA_TEST_HEADLESS_CORE || 'http://127.0.0.1:8090');
const apiToken = 'synthetic-fixture-tool-token-only';
const operatorToken = 'synthetic-fixture-operator-token-only';
const fixtureClock = '2026-11-15T00:00:10Z';
const location = { gpsLat: 30.25, gpsLon: 120.1666667, zone: '+08:00' };
const birth = '1990-05-18 10:00:00';
const natal = { kind: 'natal', birth, gender: 'male', ...location };
const timepoint = { kind: 'timepoint', divTime: '2026-10-10 09:00:00', ...location };
const upstreamAdditions = [
  'propose_record_unlink', 'propose_record_recover', 'list_techniques', 'browse_xuanshi', 'search_rizi', 'cast_fengshui',
  'get_diagnostics', 'get_reference', 'sky_at', 'cast_acg', 'rectify_india', 'control_task', 'add_material_note', 'propose_memory',
  'list_memories', 'propose_template', 'propose_skill_pack', 'propose_persona_text', 'save_document', 'cast_random_case',
  'list_models', 'chat_in_conversation', 'check_new_version', 'scan_election_moments', 'get_lunar_month', 'list_record_revisions',
  'copy_record', 'find_duplicate_records', 'list_zeri_schemes',
];

test('built v3.15 service exercises all new tools with real local calculation', {
  timeout: 330_000, skip: !process.env.HOROSA_TEST_HEADLESS_CORE,
}, async t => {
  assert.match(origin.origin, /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/);
  assert.equal(origin.href, origin.origin + '/');
  const networkFetch = globalThis.fetch;
  const ready = await networkFetch(new URL('/api/v1/health/ready', origin), { signal: AbortSignal.timeout(5000) });
  assert.equal(ready.ok, true, 'Start the local Rust service and set HOROSA_TEST_HEADLESS_CORE');
  assert.equal((await ready.json()).readiness, true);

  const scratch = fileURLToPath(new URL('../../target/reference-ai-mount/', import.meta.url));
  await mkdir(scratch, { recursive: true });
  const root = await realpath(scratch);
  const directory = await mkdtemp(join(root, 'headless-e2e-'));
  let service;
  const modelCalls = [];
  const publicCalls = [];
  const recorder = fetch => async (url, init) => {
    const request = new URL(url instanceof Request ? url.url : url);
    if (request.origin === origin.origin) return fetch(url, init);
    if (request.href === 'https://api.github.com/repos/Horace-Maxwell/Horosa-Web-App-comprehensively-improved-Windows/releases/latest') {
      assert.equal(init?.method, 'GET');
      assert.equal(init?.body, undefined);
      assert.equal(new Headers(init?.headers).has('authorization'), false);
      publicCalls.push(request.href);
      return Response.json({ tag_name: 'v3.15.0', body: '合成的官方发布接口回包' });
    }
    if (request.href === 'http://127.0.0.1:19800/v1/chat/completions') {
      const body = JSON.parse(init.body);
      modelCalls.push(body);
      const isJudge = body.messages[0].content.includes('独立核对');
      return Response.json({ choices: [{ message: { content: isJudge
        ? '{"status":"done","reason":"合成报告包含验收内容","nextStep":""}' : '合成报告已完成。' } }],
      usage: { prompt_tokens: 40, completion_tokens: 12, total_tokens: 52 } });
    }
    assert.fail('Unexpected HTTP request to ' + request.origin);
  };
  t.after(async () => {
    try { await service?.close(); }
    finally {
      globalThis.fetch = networkFetch;
      const resolved = await realpath(directory);
      assert.equal(dirname(resolved), root);
      await rm(resolved, { recursive: true, force: true });
    }
  });
  globalThis.fetch = recorder(networkFetch);
  const { createHeadlessFromEnv } = await import('../../backend/cloud-node/dist/headless/bootstrap.js');
  const base = {
    HOROSA_HEADLESS_DATA_DIR: directory, HOROSA_HEADLESS_CORE_URL: origin.origin,
    HOROSA_HEADLESS_TOKEN: apiToken, HOROSA_HEADLESS_ADMIN_TOKEN: operatorToken,
  };
  const enabled = {
    ...base, HOROSA_HEADLESS_PRIVATE_READ: '1', HOROSA_HEADLESS_EXPORT_DOCUMENTS: '1', HOROSA_HEADLESS_SCHEDULER: '1',
    HOROSA_HEADLESS_GOALS: '1', HOROSA_HEADLESS_MODEL_ALLOW_CONVERSATIONS: '1', HOROSA_HEADLESS_MODEL_ALLOW_SCHEDULER: '1',
    HOROSA_HEADLESS_MODEL_BASE_URL: 'http://127.0.0.1:19800/v1', HOROSA_HEADLESS_MODEL_ALLOW_LOOPBACK_HTTP: 'true',
    HOROSA_HEADLESS_MODEL_API_KEY: 'synthetic-provider-key', HOROSA_HEADLESS_MODEL_MODEL: 'fixture-model',
    HOROSA_HEADLESS_MODEL_LABEL: '合成模型', HOROSA_HEADLESS_MODEL_INPUT_USD_PER_MILLION: '1',
    HOROSA_HEADLESS_MODEL_OUTPUT_USD_PER_MILLION: '2',
  };
  service = await createHeadlessFromEnv(base);
  const access = (method, url, payload, token = apiToken, headers = {}) => service.app.inject({
    method, url, payload, headers: { host: '127.0.0.1', ...(token ? { authorization: 'Bearer ' + token } : {}), ...headers },
  });
  const rest = (name, body, headers) => access('POST', '/api/v1/tools/' + name, body, apiToken, headers);
  const admin = async (path, body, token = operatorToken) => {
    const response = await access('POST', '/admin/' + path, body, token);
    assert.equal(response.statusCode, 200, path + ' ' + response.body);
    assert.equal(response.json().ok, true);
    return response.json().data;
  };
  const record = (id, props = {}) => ({
    id, kind: 'chart', title: '合成甲', time: birth,
    payload: { birth, date: '1990-05-18', time: '10:00:00', lat: '30n15', lon: '120e10', zone: '+08:00', gender: 1 },
    ...props,
  });
  await admin('records/import', record('local-synthetic-a', { relations: [{ cid: 'local-synthetic-b', type: 'friend' }] }));
  await admin('records/import', record('local-synthetic-b', { relations: [{ cid: 'local-synthetic-a', type: 'friend' }] }));
  await admin('records/import', record('local-synthetic-trash', { deletedAt: Date.parse(fixtureClock) }));
  await admin('conversations/import', {
    id: 'synthetic-dialogue', title: '合成对话', messages: [{ role: 'user', content: '  保留合成原文  ' }],
  });
  assert.equal((await access('GET', '/api/v1/tools', undefined, '')).statusCode, 401);
  assert.equal((await access('GET', '/api/v1/tools', undefined, apiToken, { origin: 'https://example.invalid' })).statusCode, 403);
  assert.equal((await access('POST', '/admin/records/import', record('invalid'), apiToken)).statusCode, 401);
  const encodedAdmin = '/%61dmin/config';
  assert.equal((await access('GET', encodedAdmin)).statusCode, 401);
  assert.equal((await access('GET', encodedAdmin, undefined, operatorToken)).statusCode, 200);
  const defaultCatalog = (await access('GET', '/api/v1/tools')).json().tools;
  for (const name of ['list_records', 'find_duplicate_records', 'list_record_revisions', 'list_zeri_schemes', 'list_memories',
    'list_conversations', 'save_document', 'chat_in_conversation']) {
    assert.equal(defaultCatalog.some(tool => tool.name === name), false, name);
  }
  assert.equal((await rest('list_records', {})).json().error.code, 'E_TOOL_DISABLED');
  await service.close();
  service = await createHeadlessFromEnv(enabled, { resident: true });

  const catalog = (await access('GET', '/api/v1/tools')).json().tools;
  const spec = (await access('GET', '/api/v1/openapi.json')).json();
  const init = await access('POST', '/mcp', { jsonrpc: '2.0', id: 1, method: 'initialize', params: {
    protocolVersion: '2025-03-26', clientInfo: { name: 'runtime-fixture', version: '1' },
  } });
  assert.equal(init.json().result.protocolVersion, '2025-03-26');
  const session = { 'mcp-session-id': init.headers['mcp-session-id'] };
  const rpc = async (method, params) => (await access('POST', '/mcp',
    { jsonrpc: '2.0', id: 2, method, params }, apiToken, session)).json();
  const mcpTools = (await rpc('tools/list', {})).result.tools;
  for (const name of upstreamAdditions) {
    assert.ok(catalog.some(tool => tool.name === name), name);
    assert.ok(mcpTools.some(tool => tool.name === name), name);
    assert.ok(spec.paths['/tools/' + name].post.requestBody.content['application/json'].schema, name);
  }
  assert.deepEqual(await rpc('tools/call', { name: 'get_diagnostics', _meta: { idempotencyKey: false } }).then(r => r.error.code), -32602);
  const prompts = (await rpc('prompts/list', {})).result.prompts;
  assert.ok(prompts.some(prompt => prompt.name === 'skill:builtin:liunian'));
  assert.match((await rpc('prompts/get', { name: 'skill:builtin:liunian', arguments: { cid: 'local-synthetic-a', year: '2027年' } }))
    .result.messages[0].content.text, /合成甲/);
  const guide = await access('POST', '/api/v1/prompts/guide:horosa', {});
  assert.ok(guide.json().messages[0].content.text.includes('cast_technique'));
  const help = await rpc('resources/read', { uri: 'horosa://help/bazi' });
  assert.ok(help.result.contents[0].text.length > 200);
  const exercised = new Set();
  const call = async (name, body, headers = {}) => {
    const response = await rest(name, body, headers);
    assert.equal(response.statusCode, 200, name + ' ' + response.body);
    assert.equal(response.json().ok, true);
    exercised.add(name);
    return response.json().data;
  };
  const approved = async (name, body) => {
    const headers = { 'idempotency-key': name, 'x-horosa-now': fixtureClock };
    const response = await rest(name, body, headers);
    assert.equal(response.json().error?.code, 'E_APPROVAL_REQUIRED', name + ' ' + response.body);
    const id = response.json().data.approvalId;
    const result = await admin('approvals/' + id + '/accept', {});
    assert.deepEqual(await call(name, body, headers), result, name + ' should replay its persisted receipt');
    return { id, result };
  };

  assert.ok((await call('list_techniques', {})).total >= 90);
  assert.ok((await call('browse_xuanshi', { view: 'dynasties' })).content.includes('西周'));
  assert.match((await call('get_reference', { table: 'guasym', yao: '111111' })).content, /乾/);
  assert.equal((await call('get_diagnostics', {})).rows.some(row => row.key === 'backend' && row.level === 'ok'), true);
  const moon = await call('get_lunar_month', { month: '2026-02' });
  assert.equal(moon.days, 28);
  const rpcMoon = await rpc('tools/call', { name: 'get_lunar_month', arguments: { month: '2026-02' } });
  assert.deepEqual(rpcMoon.result.structuredContent, moon);
  const mountedText = await rest('cast_technique', { technique: 'bazi', source: natal });
  assert.ok(JSON.parse(mountedText.json().text).data.content.includes('乾造'));
  const stream = await access('POST', '/api/v1/tools/get_lunar_month?stream=1', { month: '2026-02' });
  assert.match(stream.body, /event: result/);
  assert.match((await call('sky_at', { ...location, divTime: timepoint.divTime, bodies: ['Sun', 'Moon'] })).content, /太阳|月亮/);
  assert.match((await call('cast_acg', { source: natal, point: { lat: location.gpsLat, lon: location.gpsLon } })).content, /占星地图|行星线/);
  assert.ok((await call('rectify_india', { source: natal, windowMinutes: 3, stepSeconds: 60 })).candidates.length > 0);
  const rizi = await call('search_rizi', { event: 'marriage', year: 2026, topN: 3, persons: [{ birth, gender: 'male', zone: '+08:00' }] });
  assert.equal(rizi.dates.length, 3);
  assert.ok(rizi.count >= 3);
  const localYear = await call('cast_fengshui', { school: 'xuankong', showDefaults: true },
    { 'x-horosa-now': '2027-01-01T01:00:00Z', 'x-horosa-timezone': 'America/New_York' });
  assert.equal(localYear.defaults.year, 2026);
  assert.match((await call('cast_fengshui', { school: 'luopan' })).content, /罗经|羅經|二十四山/);
  const scan = await call('scan_election_moments', { source: timepoint, mode: 'hours', limit: 3 });
  assert.equal(scan.total, 17);
  assert.equal(scan.ranked.length, 3);
  assert.deepEqual((await call('check_new_version', {})).latestVersion, '3.15.0');
  assert.ok(publicCalls.length > 0);

  const { result: unlink } = await approved('propose_record_unlink', { recordId: 'local-synthetic-a', otherRecordId: 'local-synthetic-b' });
  await admin('proposals/' + unlink.proposalId + '/accept', {});
  assert.equal((await call('get_record_detail', { recordId: 'local-synthetic-a' })).relations.length, 0);
  assert.equal((await call('list_record_revisions', { recordId: 'local-synthetic-a' })).revisions.length, 1);
  assert.ok((await call('find_duplicate_records', {})).total > 0);
  const { result: recover } = await approved('propose_record_recover', { recordId: 'local-synthetic-trash' });
  await admin('proposals/' + recover.proposalId + '/accept', {});
  assert.equal((await call('get_record_detail', { recordId: 'local-synthetic-trash' })).id, 'local-synthetic-trash');
  const copied = await approved('copy_record', { recordId: 'local-synthetic-a' });
  await admin('actions/' + copied.id + '/undo', {});
  assert.equal((await rest('get_record_detail', { recordId: copied.result.cid })).json().ok, false);
  const random = await approved('cast_random_case', { caseType: 'liuyao', question: '合成起卦', divTime: timepoint.divTime, ...location });
  assert.equal(random.result.created, true);
  assert.equal((await call('get_record_detail', { recordId: random.result.cid })).kind, 'case');

  const note = await approved('add_material_note', { title: '合成笔记', text: '可检索的合成正文' });
  assert.equal((await call('search_materials', { query: '合成正文' })).total, 1);
  await admin('actions/' + note.id + '/undo', {});
  assert.equal((await call('search_materials', { query: '合成正文' })).total, 0);
  const { result: memory } = await approved('propose_memory', { text: '合成记忆' });
  await admin('memories/' + memory.id + '/confirm', {});
  assert.equal((await call('list_memories', { status: 'confirmed' })).confirmed, 1);
  for (const [name, args] of [
    ['propose_template', { name: '合成模版', instructionText: '按已取正文作答' }],
    ['propose_skill_pack', { name: '合成技能', triggers: ['v315_fixture'], promptTemplate: '读合成资料' }],
    ['propose_persona_text', { text: '合成口径' }],
  ]) {
    const { result } = await approved(name, args);
    await admin('proposals/' + result.proposalId + '/accept', {});
  }
  const { result: doc } = await approved('save_document', { kind: 'conversation', format: 'docx', conversationId: 'synthetic-dialogue' });
  assert.ok(doc.bytes > 1000);
  assert.equal(dirname(doc.path), join(directory, 'exports'));
  assert.equal((await readFile(doc.path)).subarray(0, 2).toString(), 'PK');
  const models = await call('list_models', {});
  assert.equal(models.items[0].model, 'fixture-model');
  const { result: chat } = await approved('chat_in_conversation', { conversationId: 'synthetic-dialogue', question: '合成续问' });
  assert.equal(chat.content, '合成报告已完成。');
  assert.equal(modelCalls[0].messages[0].content, '  保留合成原文  ');

  await admin('zeri/import', { school: 'tianxing', data: { version: 1, format: 'horosa-zeri-schemes',
    schemes: [{ id: 'synthetic-zeri', name: '合成方案', tree: { kind: 'group', children: [] },
      config: { zone: '+08:00', selectedAt: new Date(Date.now() + 86_400_000).toISOString() } }] } });
  assert.equal((await call('list_zeri_schemes', { school: 'tianxing' })).schemes[0].id, 'synthetic-zeri');
  const { result: remind } = await approved('schedule_task', { kind: 'zeri-reminder', schedule: { type: 'daily', time: '08:00' } });
  await admin('tasks/' + remind.taskId + '/resume', {});
  await admin('tasks/' + remind.taskId + '/run', {});
  const waitForTask = async (id, final) => {
    for (let index = 0; index < 40; index += 1) {
      const task = await call('get_task', { taskId: id });
      if (task.status === final || task.status === 'failed' || task.status === 'waiting') return task;
      await setTimeout(50);
    }
    assert.fail('Task never reached ' + final);
  };
  assert.match(JSON.stringify(await waitForTask(remind.taskId, 'scheduled')), /合成方案/);
  assert.equal((await approved('control_task', { taskId: remind.taskId, action: 'cancel' })).result.status, 'cancelled');
  const { result: goal } = await approved('create_goal_task', { goal: '编写合成报告', successCriteria: '包含合成结论' });
  await admin('tasks/' + goal.taskId + '/start', {});
  assert.match(JSON.stringify(await waitForTask(goal.taskId, 'done')), /合成报告已完成/);
  assert.equal(modelCalls.length, 3, 'One approved continuation and one budgeted generation/judge pair');
  assert.deepEqual([...exercised].filter(name => upstreamAdditions.includes(name)).sort(), [...upstreamAdditions].sort());

  assert.equal((await access('DELETE', '/mcp', undefined, apiToken, session)).statusCode, 204);
  await service.close();
  service = await createHeadlessFromEnv({
    ...enabled, HOROSA_HEADLESS_NO_REST: '1', HOROSA_HEADLESS_MODEL_ALLOW_CONVERSATIONS: '0',
  });
  assert.equal((await access('GET', '/api/v1/tools')).statusCode, 404);
  assert.equal((await access('GET', '/%61pi/v1/tools')).statusCode, 404);
  const schedulerConfig = await access('GET', '/admin/ai', undefined, operatorToken);
  assert.equal(schedulerConfig.json().data.schedulerModelEnabled, true);
  const mcpOnlyCatalog = await access('POST', '/mcp', { jsonrpc: '2.0', id: 4, method: 'tools/list' });
  assert.equal(mcpOnlyCatalog.json().result.tools.some(tool => tool.name === 'chat_in_conversation'), false);
  const latest = await access('POST', '/mcp', { jsonrpc: '2.0', id: 3, method: 'tools/call',
    params: { name: 'list_memories', arguments: { status: 'confirmed' } } });
  assert.equal(latest.json().result.structuredContent.confirmed, 1, 'SQLite survives process restart');

  const { runHeadlessCli } = await import('../../backend/cloud-node/dist/headless/cli.js');
  const runCli = async args => {
    const stdout = [];
    const stderr = [];
    const code = await runHeadlessCli(['--local', ...args], { cwd: directory, env: base,
      write: line => stdout.push(line), writeError: line => stderr.push(line) });
    assert.equal(code, 0, args.join(' ') + ' ' + stderr.join('\n'));
    return stdout;
  };
  await writeFile(join(directory, 'cases.csv'),
    'id,birth,gender,latitude,longitude,zone\nsynthetic-a,1990-05-18 10:00,male,30.25,120.166667,+08:00\n');
  await runCli(['batch', 'cases.csv', '-t', 'bazi', '--now', fixtureClock, '--tz', 'Asia/Shanghai',
    '--no-probe', '-o', 'batch.jsonl']);
  assert.ok((await readFile(join(directory, 'batch.jsonl'), 'utf8')).includes('乾造'));
  await writeFile(join(directory, 'claim.json'), JSON.stringify({
    title: '合成凭据', cases: { file: 'cases.csv' }, clock: { now: fixtureClock, tz: 'Asia/Shanghai' },
    define: { male: { field: 'gender', eq: 'male' }, marker: { technique: 'bazi', contains: '乾造' } },
    statements: [{ id: 'chart', kind: 'implication', if: 'male', then: 'marker' }],
  }));
  await runCli(['verify', 'claim.json', '--json', '--no-probe']);
  const verification = await runCli(['verify', '--check', 'claim.verify/certificate.json', '--json', '--strict', '--no-probe']);
  assert.equal(JSON.parse(verification[0]).consistent, true);
  t.diagnostic('29 new tools, approval and restart, real calculations, CLI batch and certificate check');
});
