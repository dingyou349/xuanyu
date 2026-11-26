import { realpath, mkdtemp, readFile, readdir, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHeadlessServer } from '../src/headless/server.js';
import { createLocalStore, ensureCollection, type LocalStore } from '../src/headless/store.js';
import type { LocalTool } from '../src/headless/toolTypes.js';
import { applyContentMemory, applyContentProposal, createContentTools, importContentConversation, localContentModelFromEnv, undoMaterialNote } from '../src/headless/tools/content.js';

type Context = Parameters<LocalTool['run']>[1];
const cleanup: { path: string; parent: string; store: LocalStore }[] = [];
const now = () => Date.parse('2026-11-24T04:30:00Z');
async function setup() {
  const parent = await realpath(tmpdir());
  const path = await mkdtemp(join(parent, 'horosa-headless-content-'));
  const store = await createLocalStore(path);
  cleanup.push({ path, parent, store });
  const abort = new AbortController();
  const cast = vi.fn(async () => ({ title: '八字', content: '[四柱]\n年柱 庚午', truncated: false }));
  const web = vi.fn(async (_operation: string, args: Record<string, unknown>) =>
    ({ conflicts: (args.triggers as string[]).filter(trigger => trigger.toLowerCase() === 'help') }));
  const ctx = {
    store, now: () => new Date(now()), signal: abort.signal, privateRead: true, exportDocuments: true, clientName: 'test-client',
    invokeTool: cast, web, core: vi.fn(), requestCore: vi.fn(), progress: vi.fn(),
  } as unknown as Context;
  const tools = createContentTools();
  const run = (name: string, args: Record<string, unknown>, context = ctx) =>
    tools.find(tool => tool.name === name)!.run(args, context);
  return { store, ctx, run, cast, web, abort };
}
afterEach(async () => {
  for (const { path, parent, store } of cleanup.splice(0)) {
    await store.close();
    if (dirname(path) !== parent) throw Error('unexpected test fixture path');
    await rm(path, { recursive: true, force: true });
  }
});

async function addConversation(store: LocalStore) {
  const existing = { id: 'm1', conversationId: 'c1', role: 'user', content: '原始问题', createdAt: '2026-10-01T08:00:00Z' };
  await store.update(draft => {
    ensureCollection(draft, 'conversations').c1 = { id: 'c1', title: '工作对话' };
    const messages = ensureCollection(draft, 'messages');
    messages.m1 = existing;
    messages.m2 = { ...existing, id: 'm2', conversationId: 'other', content: '不可发送的其他对话' };
    messages.m3 = { ...existing, id: 'm3', role: 'system', content: '不可发送的内部指令' };
  });
  return existing;
}

describe('headless private content v3.15', () => {
  it('imports an existing conversation atomically and lists only private metadata', async () => {
    const { store, run, ctx } = await setup();
    const input = { id: 'imported', title: ' 命主对话 ', archived: true, messages: [
      { id: 'old-user', role: 'user', content: '  原文\n保留  ', createdAt: '2026-10-01T08:00:00Z' },
      { id: 'old-assistant', role: 'assistant', content: '已读', createdAt: '2026-10-01T08:00:30Z' },
    ] };
    await expect(importContentConversation(store, { ...input, apiKey: 'ignored-secret' }, now())).rejects.toMatchObject({ code: 'E_ARGS_INVALID' });
    await expect(importContentConversation(store, { ...input, messages: [{ role: 'system', content: '内部指令' }] }, now())).rejects.toMatchObject({ code: 'E_ARGS_INVALID' });
    expect(store.list('messages')).toHaveLength(0);
    await expect(importContentConversation(store, input, now())).resolves.toEqual({ conversationId: 'imported', title: '命主对话', messageCount: 2 });
    await expect(importContentConversation(store, { ...input, title: '替换标题' }, now())).rejects.toMatchObject({ code: 'E_CONVERSATION_CONFLICT' });
    await expect(importContentConversation(store, { ...input, id: 'second' }, now())).rejects.toMatchObject({ code: 'E_CONVERSATION_CONFLICT' });
    expect(store.read('messages', 'old-user')).toMatchObject({ content: '  原文\n保留  ' });
    expect(store.list('conversations')).toHaveLength(1);
    await expect(run('list_conversations', {}, { ...ctx, privateRead: false })).rejects.toMatchObject({ code: 'E_TOOL_DISABLED' });
    expect(await run('list_conversations', {})).toEqual({ items: [], total: 0, nextOffset: null });
    const listed = await run('list_conversations', { includeArchived: true });
    expect(listed).toMatchObject({ items: [{ conversationId: 'imported', title: '命主对话', lastMessageAt: '2026-10-01T08:00:30.000Z' }], total: 1 });
    expect(JSON.stringify(listed)).not.toContain('原文');
  });

  it('stores exact note text with searchable metadata and AI provenance', async () => {
    const { store, run } = await setup();
    const body = '第一段 & <符号>\n\n第二段';
    const result = await run('add_material_note', { title: ' 记事 ', text: body, tags: ['口诀', '口诀'], schools: [' 子平 '] });
    expect(result).toMatchObject({ name: '记事', chars: body.length });
    expect(store.list('materials')).toEqual([expect.objectContaining({
      kind: 'note', name: '记事', extractedText: body, tags: ['口诀'], schools: ['子平'],
      createdBy: 'ai-assistant', searchText: expect.stringContaining('第二段'),
    })]);
    await expect(run('add_material_note', { title: ' ', text: body })).rejects.toMatchObject({ code: 'E_ARGS_INVALID' });
  });

  it('lets the operator undo an unchanged note and preserves a note subsequently edited', async () => {
    const { store, run } = await setup();
    type Added = { id: string; undo: { kind: string; payload: { id: string; revision: number } } };
    const first = await run('add_material_note', { title: '取消', text: '初稿' }) as Added;
    const second = await run('add_material_note', { title: '保留', text: '初稿' }) as Added;
    expect(first.undo.kind).toBe('discard-material-note');
    await store.update(draft => {
      const notes = ensureCollection(draft, 'materials');
      notes[second.id] = { ...notes[second.id] as object, extractedText: '已修改' };
    });
    await expect(undoMaterialNote(store, second.undo.payload, now())).resolves.toBe(false);
    await expect(undoMaterialNote(store, first.undo.payload, now())).resolves.toBe(true);
    await expect(undoMaterialNote(store, first.undo.payload, now())).resolves.toBe(true);
    expect(store.read('materials', first.id)).toMatchObject({ deletedAt: now(), revision: 2, createdBy: 'ai-assistant' });
    expect(store.read('materials', second.id)).toMatchObject({ extractedText: '已修改', revision: 1 });
    expect(store.read('materialNoteUndo', first.id)).toMatchObject({ revision: 1, undoneAt: now() });
  });

  it('deduplicates same-subject candidates atomically and keeps confirmation operator-only', async () => {
    const { store, run, ctx } = await setup();
    const pending = await Promise.all([run('propose_memory', { text: '用  真太阳时' }), run('propose_memory', { text: '用 真太阳时' })]) as { id?: string }[];
    expect(pending).toEqual(expect.arrayContaining([
      expect.objectContaining({ status: 'candidate', id: expect.any(String) }),
      { status: 'unchanged', id: null, changed: false },
    ]));
    expect(store.list('memories')).toHaveLength(1);
    await expect(run('list_memories', {}, { ...ctx, privateRead: false })).rejects.toMatchObject({ code: 'E_TOOL_DISABLED' });
    await expect(run('propose_memory', { text: '匿名', subjectType: 'chart' })).rejects.toMatchObject({ code: 'E_ARGS_INVALID' });
    expect(createContentTools().some(tool => tool.name === 'confirm_memory')).toBe(false);
    const id = pending.find(item => item.id)!.id!;
    await applyContentMemory(store, id, 'confirm', now());
    await expect(run('list_memories', { status: 'confirmed' })).resolves.toMatchObject({
      confirmed: 1, candidates: 0, items: [{ id, status: 'confirmed', text: '用 真太阳时' }],
    });
  });

  it('stores pending content proposals and applies or reverts only after explicit operator actions', async () => {
    const { store, run } = await setup();
    const before = { text: '初始口径', enabled: false };
    await store.update(draft => { ensureCollection(draft, 'settings').persona = before; });
    const a = await run('propose_template', { name: '简报', instructionText: '先看月令\n再看用神' }) as { proposalId: string };
    const b = await run('propose_skill_pack', { name: '进度', triggers: ['/进度'], promptTemplate: '看 {{source}}' }) as { proposalId: string };
    const c = await run('propose_persona_text', { text: '新口径' }) as { proposalId: string };
    expect(store.list('proposals')).toEqual(Array(3).fill(expect.objectContaining({ status: 'pending' })));
    expect(store.list('templates')).toEqual([]);
    expect(store.list('bundles')).toEqual([]);
    expect(store.read('settings', 'persona')).toEqual(before);
    await expect(run('propose_skill_pack', { name: '冲突', triggers: ['/HELP'], promptTemplate: 'x' })).rejects.toMatchObject({ code: 'E_ARGS_INVALID' });

    await applyContentProposal(store, a.proposalId, 'accept', now());
    await applyContentProposal(store, b.proposalId, 'accept', now());
    await applyContentProposal(store, c.proposalId, 'accept', now());
    const [template] = store.list<{ activeVersionId: string }>('templates');
    expect(template).toMatchObject({ instructionText: '先看月令\n再看用神', createdBy: 'ai-proposal' });
    expect(store.read('templateVersions', template!.activeVersionId)).toBeDefined();
    expect(store.list('bundles')).toEqual([expect.objectContaining({ skill: expect.objectContaining({ triggers: ['进度'] }) })]);
    expect(store.read('settings', 'persona')).toMatchObject({ text: '新口径', enabled: false });
    await expect(run('propose_skill_pack', { name: '冲突', triggers: ['进度'], promptTemplate: 'x' })).rejects.toMatchObject({ code: 'E_ARGS_INVALID' });
    await applyContentProposal(store, a.proposalId, 'revert', now());
    await applyContentProposal(store, c.proposalId, 'revert', now());
    expect(store.list('templates')).toEqual([]);
    expect(store.list('templateVersions')).toEqual([]);
    expect(store.read('settings', 'persona')).toMatchObject(before);
  });

  it('keeps a template and its versions together on an attempted undo after a new version', async () => {
    const { store, run } = await setup();
    const { proposalId } = await run('propose_template', { name: '测试', instructionText: '测试模板' }) as { proposalId: string };
    await applyContentProposal(store, proposalId, 'accept', now());
    const [template] = store.list<{ id: string }>('templates');
    await store.update(draft => { ensureCollection(draft, 'templateVersions').manual = { id: 'manual', templateId: template!.id }; });
    await expect(applyContentProposal(store, proposalId, 'revert', now())).rejects.toMatchObject({ code: 'E_UNDO_RECORD_CHANGED' });
    expect(store.list('templates')).toHaveLength(1);
    expect(store.list('templateVersions')).toHaveLength(2);
  });

  it('does not overwrite a persona edited after a proposal was created', async () => {
    const { store, run } = await setup();
    const p = await run('propose_persona_text', { text: '建议口径' }) as { proposalId: string };
    await store.update(draft => { ensureCollection(draft, 'settings').persona = { text: '用户编辑' }; });
    await expect(applyContentProposal(store, p.proposalId, 'accept', now())).rejects.toMatchObject({ code: 'E_PROPOSAL_CONFLICT' });
    expect(store.read('settings', 'persona')).toEqual({ text: '用户编辑' });
    expect(store.read('proposals', p.proposalId)).toMatchObject({ status: 'conflict' });
  });

  it('leaves persona injection disabled by default and preserves a later switch change on revert', async () => {
    const { store, run } = await setup();
    const { proposalId } = await run('propose_persona_text', { text: ' 初始行\n用户第二行 ' }) as { proposalId: string };
    await applyContentProposal(store, proposalId, 'accept', now());
    expect(store.read('settings', 'persona')).toMatchObject({ text: ' 初始行\n用户第二行 ', enabled: false });
    await store.update(draft => { ensureCollection(draft, 'settings').persona = { text: ' 初始行\n用户第二行 ', enabled: true, memoryInject: true }; });
    await applyContentProposal(store, proposalId, 'revert', now());
    expect(store.read('settings', 'persona')).toMatchObject({ text: '', enabled: true, memoryInject: true });
  });

  it('writes private exports only when granted and avoids overwriting or following export directory links', async () => {
    const { store, ctx, run } = await setup();
    await addConversation(store);
    const args = { kind: 'conversation', format: 'md', conversationId: 'c1' };
    await expect(run('save_document', args, { ...ctx, privateRead: false })).rejects.toMatchObject({ code: 'E_TOOL_DISABLED' });
    await expect(run('save_document', args, { ...ctx, exportDocuments: false })).rejects.toMatchObject({ code: 'E_TOOL_DISABLED' });
    expect(await readdir(store.directory)).not.toContain('exports');

    const outside = (await setup()).store.directory;
    const link = join(store.directory, 'exports');
    await symlink(outside, link, 'junction');
    await expect(run('save_document', args)).rejects.toMatchObject({ code: 'E_STORE_QUOTA' });
    expect((await readdir(outside)).filter(name => name.endsWith('.md'))).toEqual([]);
    await rm(link);

    const [a, b] = await Promise.all([run('save_document', args), run('save_document', args)]) as { path: string; fileName: string; bytes: number }[];
    expect(a!.fileName).toMatch(/^horosa_conversation-\d{8}-\d{6}-[0-9a-f-]+\.md$/);
    expect(a!.fileName).not.toBe(b!.fileName);
    const output = await readFile(a!.path, 'utf8');
    expect(dirname(a!.path)).toBe(join(store.directory, 'exports'));
    expect(a!.bytes).toBe(Buffer.byteLength(output));
    expect(output).toContain('原始问题');
    expect(output).not.toContain('不可发送');
  });

  it('exports technique text through the existing tool and its policy', async () => {
    const { ctx, run, cast } = await setup();
    const args = { kind: 'technique', format: 'txt', technique: 'bazi', source: { kind: 'record', recordId: 'local-123' } };
    const output = await run('save_document', args) as { path: string };
    expect(cast).toHaveBeenCalledWith('cast_technique', { technique: 'bazi', source: { kind: 'record', cid: 'local-123' }, maxChars: 60_000 });
    expect(await readFile(output.path, 'utf8')).toBe('[四柱]\n年柱 庚午');
    cast.mockRejectedValueOnce({ code: 'E_APPROVAL_DENIED' });
    await expect(run('save_document', args, ctx)).rejects.toMatchObject({ code: 'E_APPROVAL_DENIED' });
  });

  it('checks the closed export schema and the independent operator credential over the actual transport', async () => {
    const { store } = await setup();
    const toolToken = 'content-tool-test-credential-123';
    const adminToken = 'content-admin-test-credential-456';
    await addConversation(store);
    const service = await createHeadlessServer({
      store, toolToken, adminToken, privateRead: true, exportDocuments: true, tools: createContentTools(),
      admin: { proposal: (id, action) => applyContentProposal(store, id, action, now()) },
    });
    const post = (path: string, payload: object, token = toolToken) => service.app.inject({
      method: 'POST', url: path, payload, headers: { authorization: `Bearer ${token}` },
    });
    try {
      const wrongPath = await post('/api/v1/tools/save_document', { kind: 'conversation', format: 'md', conversationId: 'c1', path: 'remote-path' });
      expect(wrongPath.statusCode).toBe(422);
      expect(wrongPath.json()).toMatchObject({ error: { code: 'E_BAD_ARGS' } });
      const request = await post('/api/v1/tools/propose_template', { name: '复核', instructionText: '首行\n次行' });
      const approvalId = request.json().data.approvalId as string;
      const approvalPath = `/admin/approvals/${approvalId}/accept`;
      expect((await post(approvalPath, {})).statusCode).toBe(401);
      expect(store.list('proposals')).toEqual([]);
      const approved = await post(approvalPath, {}, adminToken);
      const proposalId = approved.json().data.proposalId as string;
      expect(approved.json().data).toMatchObject({ status: 'pending' });
      expect(store.list('templates')).toEqual([]);
      const proposalPath = `/admin/proposals/${proposalId}/accept`;
      expect((await post(proposalPath, {})).statusCode).toBe(401);
      expect((await post(proposalPath, {}, adminToken)).statusCode).toBe(200);
      expect(store.list('templates')).toMatchObject([{ instructionText: '首行\n次行' }]);
    } finally {
      await service.close();
    }
  });

  it('never sends archive text without a model grant, and appends exactly one successful marked turn', async () => {
    const { store, ctx, run } = await setup();
    const existing = await addConversation(store);
    const args = { conversationId: 'c1', question: ' 接着说 ', model: 'p1::gpt' };
    await expect(run('chat_in_conversation', args)).rejects.toMatchObject({ code: 'E_HEADLESS_UNAVAILABLE' });
    const complete = vi.fn(async () => ({ content: '新回复', usage: { total_tokens: 10 } }));
    const modelChannel = {
      listModels: () => [{ selection: 'p1::gpt', profileName: '主力', providerType: 'openai', model: 'gpt', current: true, apiKey: 'test-secret' }],
      complete,
    };
    const tools = createContentTools({ modelChannel });
    const invoke = (name: string, input: Record<string, unknown>, context = ctx) => tools.find(tool => tool.name === name)!.run(input, context);
    const list = await invoke('list_models', {});
    expect(JSON.stringify(list)).not.toContain('test-secret');
    await expect(invoke('chat_in_conversation', args, { ...ctx, privateRead: false })).rejects.toMatchObject({ code: 'E_TOOL_DISABLED' });
    await expect(invoke('chat_in_conversation', { ...args, model: 'unconfigured' })).rejects.toMatchObject({ code: 'E_ARGS_INVALID' });
    expect(complete).not.toHaveBeenCalled();

    complete.mockRejectedValueOnce(Error('upstream failed'));
    await expect(invoke('chat_in_conversation', args)).rejects.toMatchObject({ code: 'E_STREAM_ERROR' });
    expect(store.list('messages')).toHaveLength(3);
    const success = await invoke('chat_in_conversation', args) as { messageIds: string[] };
    expect(success).toMatchObject({ content: '新回复', conversationId: 'c1', model: 'gpt', usage: { total_tokens: 10 } });
    expect(complete).toHaveBeenLastCalledWith({ selection: 'p1::gpt', messages: [
      { role: 'user', content: '原始问题' }, { role: 'user', content: '接着说' },
    ], signal: ctx.signal });
    expect(success.messageIds).toHaveLength(2);
    expect(success.messageIds.map(id => store.read('messages', id))).toEqual([
      expect.objectContaining({ role: 'user', content: '接着说', origin: 'mcp', createdBy: 'ai-assistant' }),
      expect.objectContaining({ role: 'assistant', content: '新回复', origin: 'mcp', createdBy: 'ai-assistant' }),
    ]);
    expect(store.read('messages', existing.id)).toEqual(existing);
  });

  it('keeps an intervening conversation update intact when a slow completion arrives', async () => {
    const { store, ctx } = await setup();
    await addConversation(store);
    const modelChannel = {
      listModels: () => [{ selection: 'test::test', profileName: '模型测试', providerType: 'openai-compatible', model: 'test', current: true }],
      async complete() {
        await store.update(draft => {
          ensureCollection(draft, 'messages').manual = { id: 'manual', conversationId: 'c1', role: 'user', content: '另一个客户端已发出问题' };
        });
        return { content: '旧上下文对应的回答' };
      },
    };
    const chat = createContentTools({ modelChannel }).find(tool => tool.name === 'chat_in_conversation')!;
    await expect(chat.run({ conversationId: 'c1', question: '接着问' }, ctx)).rejects.toMatchObject({ code: 'E_CONVERSATION_CHANGED' });
    expect(store.read('messages', 'manual')).toMatchObject({ content: '另一个客户端已发出问题' });
    expect(store.list('messages')).toHaveLength(4);
  });

  it('uses only dedicated headless model configuration with an explicit conversation grant', async () => {
    const env = { HOROSA_HEADLESS_MODEL_BASE_URL: 'https://api.example.test/v1', HOROSA_HEADLESS_MODEL_API_KEY: 'test-secret',
      HOROSA_HEADLESS_MODEL_MODEL: 'test-model', HOROSA_HEADLESS_MODEL_LABEL: '模型测试' };
    expect(localContentModelFromEnv(env)).toBeUndefined();
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: '模型答复' } }], usage: { total_tokens: 3 } }),
      { status: 200, headers: { 'content-type': 'application/json' } }));
    const channel = localContentModelFromEnv({ ...env, HOROSA_HEADLESS_MODEL_ALLOW_CONVERSATIONS: '1' }, fetcher)!;
    const selection = channel.listModels()[0]!.selection;
    const result = await channel.complete({ selection, messages: [{ role: 'user', content: '测试' }] });
    expect(result).toMatchObject({ content: '模型答复', usage: { total_tokens: 3 } });
    expect(fetcher).toHaveBeenCalledWith('https://api.example.test/v1/chat/completions', expect.objectContaining({
      redirect: 'manual', method: 'POST', signal: expect.any(AbortSignal),
    }));
  });
});
