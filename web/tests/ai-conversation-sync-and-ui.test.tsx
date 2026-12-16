import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import { AiConversationHistory } from '../src/ai/AiConversationHistory';
import { AiConversationSync, type ConversationTransport } from '../src/ai/aiConversationSync';
import { getChatSessions, saveChatSessions, SESSIONS_STORAGE_KEY, type ChatSession } from '../src/aiModelService';
import { setSession } from '../src/api';
import type { Session } from '../src/types';
import { closeAiHistory, openAiHistory } from './helpers/aiWorkspaceNavigation';

class MemoryStorage {
  values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
  keys() { return [...this.values.keys()]; }
}
class MockConversationServer implements ConversationTransport {
  rows = new Map<string, { revision: number; session: ChatSession }>();
  offline = false; loseNextResponse = false;
  async list() { if (this.offline) throw new Error('offline'); return structuredClone([...this.rows.values()]); }
  async save(session: ChatSession, expectedRevision: number) {
    if (this.offline) throw new Error('offline');
    if ((this.rows.get(session.id)?.revision ?? 0) !== expectedRevision) throw Object.assign(new Error('conflict'), { status: 409 });
    const saved = { revision: expectedRevision + 1, session: structuredClone(session) };
    this.rows.set(session.id, saved);
    if (this.loseNextResponse) { this.loseNextResponse = false; throw new Error('response lost'); }
    return structuredClone(saved);
  }
}
function makeBlockedTransport(server: MockConversationServer) {
  let release!: () => void, started!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  const entered = new Promise<void>(resolve => { started = resolve; });
  const transport: ConversationTransport = { list: () => server.list(), save: async (s, rev) => { started(); await blocked; return server.save(s, rev); } };
  return { transport, entered, release: () => release() };
}
function makeRemoteFetch(remote: Map<string, { revision: number; session: ChatSession }>, extra?: (url: string, init?: RequestInit) => Response | null) {
  return vi.fn(async (url: string, init?: RequestInit) => {
    const custom = extra?.(url, init);
    if (custom) return custom;
    if (url.endsWith('/ai/conversations')) return Response.json([...remote.values()]);
    if (url.includes('/ai/conversations/')) {
      const body = JSON.parse(String(init?.body));
      const record = { revision: body.expectedRevision + 1, session: body.session as ChatSession };
      remote.set(record.session.id, record);
      return Response.json(record);
    }
    return Response.json([]);
  });
}

describe('AI 云端分支与同步交互', () => {
  const account: Session = { accessToken: 'token', refreshToken: 'refresh', expiresIn: 900,
    user: { id: 'branch-owner', email: 'branch@example.test', displayName: 'owner', role: 'USER', status: 'ACTIVE' } };
  const source: ChatSession = { id: 'cloud-source', title: '云对话', createdAt: 1, updatedAt: 2, persona: '会话口径',
    messages: [{ id: 'original', role: 'assistant', content: '原答案', createdAt: 1 }] };
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); setSession(account); });
  afterEach(() => { setSession(null); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

  it('启用命盘云存档时，关闭的 AI 对话云同步仍只保存本机', async () => {
    vi.stubEnv('VITE_CLOUD_ARCHIVES_ENABLED', 'true'); vi.stubEnv('VITE_CLOUD_CONVERSATION_SYNC_ENABLED', 'false');
    localStorage.setItem('xuanyu.ai.sessions.account.v1.branch-owner', JSON.stringify([{ session: source, revision: 0, pending: false }]));
    const fetcher = vi.fn(async (_url: string) => Response.json([])); vi.stubGlobal('fetch', fetcher);
    render(<AIPanel session={account} currentChart={null} />);
    const history = await openAiHistory();
    fireEvent.click(await within(history).findByRole('button', { name: '云对话' }));
    fireEvent.click(screen.getByRole('button', { name: '从此消息创建分支' }));
    await waitFor(() => expect(localStorage.getItem('xuanyu.ai.sessions.account.v1.branch-owner')).toContain('云对话（分支）'));
    expect(fetcher.mock.calls.some(([url]) => String(url).includes('/ai/conversations'))).toBe(false);
  });

  it.each([['offline', null], ['paused', { mode: 'legacy', paused: true }], ['commerce', { mode: 'commerce', paused: false }]])(
    '平台 AI 不可用时仍能本机分支，普通发送保持禁用（%s）',
    async (_state, mode) => {
      const remote = new Map([[source.id, { revision: 1, session: source }]]);
      const fetcher = makeRemoteFetch(remote, url => {
        if (url.endsWith('/ai/mode')) return mode ? Response.json(mode) : Response.json({ message: 'offline' }, { status: 503 });
        if (url.includes('/ai/status')) return Response.json({ configured: true, model: 'test', models: ['test'] });
        return null;
      });
      vi.stubGlobal('fetch', fetcher);
      render(<AIPanel session={account} currentChart={null} />);
      const history = await openAiHistory();
      fireEvent.click(await within(history).findByRole('button', { name: '云对话' }));
      const input = screen.getByRole('textbox', { name: '输入研判问题' });
      fireEvent.change(input, { target: { value: '普通模型问题' } });
      expect(screen.getByRole('button', { name: '发送消息' })).toBeDisabled();
      fireEvent.change(input, { target: { value: '/fork' } });
      expect(screen.getByRole('button', { name: '发送消息' })).toBeEnabled();
      fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
      await waitFor(() => expect(remote.size).toBe(2));
      expect(remote.get(source.id)!.session).toEqual(source);
      const branch = [...remote.values()].find(record => record.session.id !== source.id)!.session;
      expect(branch).toMatchObject({ title: '云对话（分支）', parentConversationId: source.id });
      expect(branch.messages[0].content).toBe('原答案');
      expect(fetcher.mock.calls.some(([url, init]) => /\/ai\/chat/.test(url) || (/\/ai\/analyses/.test(url) && init?.method === 'POST'))).toBe(false);
      const activeInput = screen.getByRole('textbox', { name: '输入研判问题' });
      fireEvent.change(activeInput, { target: { value: '分支后的模型问题' } });
      expect(screen.getByRole('button', { name: '发送消息' })).toBeDisabled();
      fireEvent.change(activeInput, { target: { value: '/resume' } });
      expect(screen.getByRole('button', { name: '发送消息' })).toBeEnabled();
      fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
      expect(await screen.findByRole('dialog', { name: '继续对话' })).toHaveTextContent('云对话');
    },
  );

  it('分支同步到账号后，可在另一客户端恢复且原对话独立保留', async () => {
    const remote = new Map([[source.id, { revision: 1, session: source }]]);
    vi.stubGlobal('fetch', makeRemoteFetch(remote));
    const panel = render(<AIPanel session={account} currentChart={null} />);
    await openAiHistory();
    fireEvent.click(await screen.findByRole('button', { name: '云对话' }));
    fireEvent.click(screen.getByRole('button', { name: '从此消息创建分支' }));
    await waitFor(() => expect(remote.size).toBe(2));
    const savedBranch = [...remote.values()].find(item => item.session.id !== source.id)!.session;
    expect(savedBranch).toMatchObject({ parentConversationId: source.id, persona: source.persona, title: '云对话（分支）' });
    expect(remote.get(source.id)!.session).toEqual(source);
    expect(savedBranch.messages[0]).toMatchObject({ content: '原答案' });
    expect(savedBranch.messages[0].id).not.toBe(source.messages[0].id);
    panel.unmount();
    localStorage.removeItem('xuanyu.ai.sessions.account.v1.branch-owner');
    render(<AIPanel session={account} currentChart={null} />);
    await openAiHistory();
    fireEvent.click(await screen.findByRole('button', { name: '云对话（分支）' }));
    expect(screen.getByText('原答案')).toBeVisible();
  });

  it('账号分支的本机恢复记录无法写入时，保留原会话和输入', async () => {
    vi.stubGlobal('fetch', makeRemoteFetch(new Map([[source.id, { revision: 1, session: source }]])));
    render(<AIPanel session={account} currentChart={null} />);
    await openAiHistory();
    fireEvent.click(await screen.findByRole('button', { name: '云对话' }));
    const originalSet = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (key.startsWith('xuanyu.ai.sessions.account.v1.branch-owner.pending.')) throw new Error('quota');
      return originalSet.call(this, key, value);
    });
    fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '/fork' } });
    fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
    expect(await screen.findByText(/分支保存失败/)).toBeVisible();
    expect(screen.getByRole('textbox', { name: '输入研判问题' })).toHaveValue('/fork');
    expect(screen.getByText('原答案')).toBeVisible();
    await openAiHistory();
    expect(screen.queryByRole('button', { name: '云对话（分支）' })).toBeNull();
  });

  it('账号开启自动继续后，等待服务器列表到达再恢复对应对话', async () => {
    localStorage.setItem('xuanyu.ai.resume.v1.account.branch-owner', JSON.stringify({ enabled: true, lastId: source.id }));
    vi.stubGlobal('fetch', makeRemoteFetch(new Map([[source.id, { revision: 1, session: source }]])));
    render(<AIPanel session={account} currentChart={null} />);
    expect(await screen.findByText('原答案')).toBeVisible();
    await openAiHistory();
    expect(screen.getByRole('button', { name: '云对话' })).toHaveAttribute('aria-current', 'true');
  });

  it('异步恢复列表到达前用户已开始输入，不覆盖草稿或切换会话', async () => {
    localStorage.setItem('xuanyu.ai.resume.v1.account.branch-owner', JSON.stringify({ enabled: true, lastId: source.id }));
    let resolveList!: (response: Response) => void;
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url.endsWith('/ai/conversations') ? new Promise<Response>(resolve => { resolveList = resolve; }) : Response.json([])));
    render(<AIPanel session={account} currentChart={null} />);
    await waitFor(() => expect(resolveList).toBeTypeOf('function'));
    fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '尚未发送的新草稿' } });
    await act(async () => resolveList(Response.json([{ revision: 1, session: source }])));
    await openAiHistory();
    expect(await screen.findByRole('button', { name: '云对话' })).toBeVisible();
    await closeAiHistory();
    expect(screen.getByRole('textbox', { name: '输入研判问题' })).toHaveValue('尚未发送的新草稿');
    expect(screen.queryByText('原答案')).toBeNull();
  });

  it('账号回退会把完整备份和保留的主线分别同步', async () => {
    const conversation: ChatSession = { ...source, messages: [
      { id: 'u1', role: 'user', content: '第一问', createdAt: 1 }, { id: 'a1', role: 'assistant', content: '第一答', createdAt: 2 },
      { id: 'u2', role: 'user', content: '第二问', createdAt: 3 }, { id: 'a2', role: 'assistant', content: '第二答', createdAt: 4 },
    ] };
    const remote = new Map([[source.id, { revision: 1, session: conversation }]]);
    vi.stubGlobal('fetch', makeRemoteFetch(remote));
    render(<AIPanel session={account} currentChart={null} />);
    await openAiHistory();
    fireEvent.click(await screen.findByRole('button', { name: '云对话' }));
    fireEvent.click(screen.getAllByRole('button', { name: '回退到此消息' })[1]);
    fireEvent.click(within(await screen.findByRole('dialog', { name: '回退到这一轮' })).getByRole('button', { name: '确认回退' }));
    await waitFor(() => { expect(remote.size).toBe(2); expect(remote.get(source.id)!.session.messages.map(i => i.content)).toEqual(['第一问', '第一答']); });
    const backup = [...remote.values()].find(item => item.session.id !== source.id)!.session;
    expect(backup.title).toBe('云对话（回退前备份）');
    expect(backup.messages.map(i => i.content)).toEqual(['第一问', '第一答', '第二问', '第二答']);
  });
});

describe('AI 对话历史容量提示', () => {
  it('explains that storage-limited edits are kept locally and can be retried', () => {
    const retry = vi.fn();
    render(<AiConversationHistory sessions={[]} activeId={null} onNew={() => {}} onSelect={() => {}} onSetFlags={() => {}}
      sync={{ sessions: [], pendingCount: 1, status: 'limit-reached', conflictCount: 0 }} onRetry={retry} />);
    expect(screen.getByRole('status')).toHaveTextContent('上限');
    expect(screen.getByRole('status')).toHaveTextContent('本机');
    fireEvent.click(screen.getByRole('button', { name: '重试同步' }));
    expect(retry).toHaveBeenCalledOnce();
  });
});

describe('AI 对话回退与冲突保护', () => {
  const source: ChatSession = { id: 'main', title: '主线', createdAt: 1, updatedAt: 2,
    compact: { summary: '第一轮摘要', throughId: 'a1', coveredCount: 2, model: 'model' },
    messages: [
      { id: 'u1', role: 'user', content: '问题一', createdAt: 1 }, { id: 'a1', role: 'assistant', content: '回答一', createdAt: 2 },
      { id: 'u2', role: 'user', content: '问题二', createdAt: 3 }, { id: 'a2', role: 'assistant', content: '回答二', createdAt: 4 },
    ] };
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); saveChatSessions([source]); });
  afterEach(() => vi.restoreAllMocks());

  it('先展示回退影响；确认后保存完整备份并只移除选中提问及后续消息', async () => {
    render(<AIPanel currentChart={null} />);
    fireEvent.click(screen.getAllByRole('button', { name: '回退到此消息' })[1]);
    const dialog = await screen.findByRole('dialog', { name: '回退到这一轮' });
    expect(within(dialog).getByText(/移除 2 条消息/)).toBeVisible();
    expect(within(dialog).getByText(/不会撤销已执行的操作/)).toBeVisible();
    expect(getChatSessions()).toEqual([source]);
    fireEvent.click(within(dialog).getByRole('button', { name: '确认回退' }));
    const sessions = getChatSessions(), main = sessions.find(i => i.id === 'main')!, backup = sessions.find(i => i.id !== 'main')!;
    expect(main.messages.map(i => i.content)).toEqual(['问题一', '回答一']);
    expect(main.compact).toEqual(source.compact);
    expect(backup.title).toBe('主线（回退前备份）');
    expect(backup.messages.map(i => i.content)).toEqual(source.messages.map(i => i.content));
    expect(backup.compact?.throughId).toBe(backup.messages[1].id);
    expect(screen.getByText('回答一')).toBeVisible(); expect(screen.queryByText('回答二')).toBeNull();
  });

  it('回退范围包含摘要时取消摘要，取消操作则不修改历史', async () => {
    render(<AIPanel currentChart={null} />);
    fireEvent.click(screen.getAllByRole('button', { name: '回退到此消息' })[0]);
    let dialog = await screen.findByRole('dialog', { name: '回退到这一轮' });
    expect(within(dialog).getByText(/摘要也会取消/)).toBeVisible();
    fireEvent.click(within(dialog).getByRole('button', { name: '取消' }));
    expect(getChatSessions()).toEqual([source]);
    fireEvent.click(screen.getAllByRole('button', { name: '回退到此消息' })[0]);
    dialog = await screen.findByRole('dialog', { name: '回退到这一轮' });
    fireEvent.click(within(dialog).getByRole('button', { name: '确认回退' }));
    expect(getChatSessions().find(i => i.id === source.id)?.compact).toBeUndefined();
    expect(getChatSessions().find(i => i.id === source.id)?.messages).toEqual([]);
  });

  it('原对话写入失败时保留原消息，并留存已成功写入的备份', async () => {
    render(<AIPanel currentChart={null} />);
    fireEvent.click(screen.getAllByRole('button', { name: '回退到此消息' })[1]);
    const dialog = await screen.findByRole('dialog', { name: '回退到这一轮' });
    const original = Storage.prototype.setItem; let writes = 0;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (key === SESSIONS_STORAGE_KEY && ++writes === 2) throw new Error('quota');
      return original.call(this, key, value);
    });
    fireEvent.click(within(dialog).getByRole('button', { name: '确认回退' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('回退未完成');
    expect(getChatSessions().find(i => i.id === 'main')).toEqual(source);
    expect(getChatSessions().find(i => i.id !== 'main')?.messages).toHaveLength(4);
    fireEvent.click(within(dialog).getByRole('button', { name: '取消' }));
    expect(screen.getByText('回答二')).toBeVisible();
  });

  it('确认期间其他标签更改了消息时不覆盖新内容', async () => {
    render(<AIPanel currentChart={null} />);
    fireEvent.click(screen.getAllByRole('button', { name: '回退到此消息' })[1]);
    const dialog = await screen.findByRole('dialog', { name: '回退到这一轮' });
    const changed = { ...source, messages: [...source.messages, { id: 'new', role: 'user' as const, content: '另一标签新消息', createdAt: 5 }] };
    saveChatSessions([changed]);
    fireEvent(window, new StorageEvent('storage', { key: SESSIONS_STORAGE_KEY }));
    fireEvent.click(within(dialog).getByRole('button', { name: '确认回退' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('对话已变化');
    expect(getChatSessions()).toEqual([changed]);
  });

  it('备份写入期间其他标签更新主线时停止回退并保留该更新', async () => {
    render(<AIPanel currentChart={null} />);
    fireEvent.click(screen.getAllByRole('button', { name: '回退到此消息' })[1]);
    const dialog = await screen.findByRole('dialog', { name: '回退到这一轮' });
    const original = Storage.prototype.setItem; let injected = false;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      original.call(this, key, value);
      if (key === SESSIONS_STORAGE_KEY && !injected) {
        injected = true;
        const sessions: ChatSession[] = JSON.parse(value);
        sessions.find(i => i.id === source.id)!.messages.push({ id: 'external', role: 'user', content: '备份期间的新消息', createdAt: 5 });
        original.call(this, key, JSON.stringify(sessions));
      }
    });
    fireEvent.click(within(dialog).getByRole('button', { name: '确认回退' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('对话已变化');
    expect(getChatSessions().find(i => i.id === source.id)?.messages.at(-1)?.content).toBe('备份期间的新消息');
    expect(getChatSessions().find(i => i.id !== source.id)?.messages).toHaveLength(4);
  });
});

describe('AI 对话离线同步状态机', () => {
  const conversation = (id: string, content: string): ChatSession => ({ id, title: id, createdAt: 1, updatedAt: 2, messages: [{ id: 'm1', role: 'user', content, createdAt: 1 }] });
  const text = (session: ChatSession) => session.messages[0].content;

  describe('account conversation synchronization', () => {
    it('keeps anonymous and account caches separate and restores a conversation on another device', async () => {
      const storage = new MemoryStorage(), server = new MockConversationServer();
      storage.setItem('xuanyu.ai.sessions.v2', JSON.stringify([conversation('anonymous', 'private local')]));
      const owner = new AiConversationSync('owner', storage, server);
      owner.save(conversation('one', 'on first device')); await owner.synchronize();
      const secondDevice = new AiConversationSync('owner', new MemoryStorage(), server); await secondDevice.synchronize();
      expect(secondDevice.snapshot().sessions.map(text)).toEqual(['on first device']);
      const other = new AiConversationSync('other', storage, new MockConversationServer()); await other.synchronize();
      expect(other.snapshot().sessions).toEqual([]);
      expect(JSON.parse(storage.getItem('xuanyu.ai.sessions.v2')!)[0].id).toBe('anonymous');
    });

    it('keeps pending edits through offline reload and retries them', async () => {
      const storage = new MemoryStorage(), server = new MockConversationServer();
      const first = new AiConversationSync('owner', storage, server); server.offline = true;
      first.save(conversation('one', 'offline edit')); await first.synchronize();
      expect(first.snapshot().pendingCount).toBe(1);
      const reloaded = new AiConversationSync('owner', storage, server);
      expect(reloaded.snapshot().sessions.map(text)).toEqual(['offline edit']);
      server.offline = false; await reloaded.synchronize();
      expect(reloaded.snapshot().pendingCount).toBe(0);
      expect(text(server.rows.get('one')!.session)).toBe('offline edit');
    });

    it('keeps over-limit content locally while allowing other conversations to sync', async () => {
      const storage = new MemoryStorage(), server = new MockConversationServer();
      const transport: ConversationTransport = {
        list: () => server.list(),
        save: (s, rev) => s.id === 'large' ? Promise.reject(Object.assign(new Error('limit'), { status: 413, code: 'AI_HISTORY_LIMIT_REACHED' })) : server.save(s, rev),
      };
      const client = new AiConversationSync('owner', storage, transport);
      client.save(conversation('small', 'can sync')); client.save(conversation('large', 'keep this locally'));
      await client.synchronize();
      expect(client.snapshot().status).toBe('limit-reached'); expect(client.snapshot().pendingCount).toBe(1);
      expect(text(server.rows.get('small')!.session)).toBe('can sync');
      expect(new AiConversationSync('owner', storage, transport).snapshot().sessions.map(text)).toContain('keep this locally');
    });

    it('distinguishes server capacity from an offline connection', async () => {
      const client = new AiConversationSync('owner', new MemoryStorage(), {
        list: async () => [], save: async () => { throw Object.assign(new Error('full'), { status: 507, code: 'AI_HISTORY_CAPACITY_REACHED' }); },
      });
      client.save(conversation('one', 'preserved')); await client.synchronize();
      expect(client.snapshot().status).toBe('cloud-full'); expect(client.snapshot().pendingCount).toBe(1);
    });

    it('preserves both versions when another device changes the same conversation', async () => {
      const server = new MockConversationServer();
      const a = new AiConversationSync('owner', new MemoryStorage(), server, () => 'copy-a');
      a.save(conversation('one', 'original')); await a.synchronize();
      const b = new AiConversationSync('owner', new MemoryStorage(), server); await b.synchronize();
      a.save(conversation('one', 'device A')); b.save(conversation('one', 'device B'));
      await b.synchronize(); await a.synchronize();
      expect(text(server.rows.get('one')!.session)).toBe('device B');
      expect(text(server.rows.get('copy-a')!.session)).toBe('device A');
      expect(a.snapshot().sessions.map(text).sort()).toEqual(['device A', 'device B']);
    });

    it('recognizes a successful write whose response was lost without creating a duplicate', async () => {
      const server = new MockConversationServer();
      const client = new AiConversationSync('owner', new MemoryStorage(), server, () => 'unexpected-copy');
      server.loseNextResponse = true; client.save(conversation('one', 'saved despite disconnect'));
      await client.synchronize(); expect(client.snapshot().pendingCount).toBe(1);
      await client.synchronize(); expect(client.snapshot().pendingCount).toBe(0);
      expect([...server.rows.keys()]).toEqual(['one']); expect(server.rows.get('one')!.revision).toBe(1);
    });

    it('sends edits made while an earlier write is in flight', async () => {
      const server = new MockConversationServer(), { transport, entered, release } = makeBlockedTransport(server);
      const client = new AiConversationSync('owner', new MemoryStorage(), transport);
      client.save(conversation('one', 'first')); const work = client.synchronize(); await entered;
      client.save(conversation('one', 'newer')); release(); await work;
      expect(text(server.rows.get('one')!.session)).toBe('newer');
      expect(server.rows.get('one')!.revision).toBe(2); expect(client.snapshot().pendingCount).toBe(0);
    });

    it('refreshes remote additions on an idle device without sending pending offline edits', async () => {
      const server = new MockConversationServer();
      const a = new AiConversationSync('owner', new MemoryStorage(), server), b = new AiConversationSync('owner', new MemoryStorage(), server);
      a.save(conversation('remote', 'from other device')); await a.synchronize(); await b.refreshIfIdle();
      expect(b.snapshot().sessions.map(text)).toEqual(['from other device']);
      b.save(conversation('local', 'pending')); await b.refreshIfIdle();
      expect(server.rows.has('local')).toBe(false); expect(b.snapshot().pendingCount).toBe(1);
    });

    it('imports anonymous history only when requested and retains the original', async () => {
      const storage = new MemoryStorage(), server = new MockConversationServer(), anonymous = conversation('anonymous', 'local history');
      storage.setItem('xuanyu.ai.sessions.v2', JSON.stringify([anonymous]));
      const client = new AiConversationSync('owner', storage, server, () => 'imported'); await client.synchronize();
      expect(server.rows.size).toBe(0);
      client.importAnonymous([anonymous]); await client.synchronize();
      expect(text(server.rows.get('imported')!.session)).toBe('local history');
      expect(JSON.parse(storage.getItem('xuanyu.ai.sessions.v2')!)[0].id).toBe('anonymous');
      const reloaded = new AiConversationSync('owner', storage, server, () => 'another-copy');
      await reloaded.synchronize(); reloaded.importAnonymous([anonymous]); await reloaded.synchronize();
      expect([...server.rows.keys()]).toEqual(['imported']);
    });
  });

  it('同一账号的两个标签离线修改不同对话时，缓存保留两边的待同步内容', async () => {
    const storage = new MemoryStorage(), server = new MockConversationServer(); server.offline = true;
    const first = new AiConversationSync('owner', storage, server), second = new AiConversationSync('owner', storage, server);
    first.save(conversation('one', '第一个标签的待同步内容')); second.save(conversation('two', '第二个标签的待同步内容'));
    const restored = new AiConversationSync('owner', storage, server);
    expect(restored.snapshot().sessions.map(text).sort()).toEqual(['第一个标签的待同步内容', '第二个标签的待同步内容'].sort());
    server.offline = false; await restored.synchronize();
    expect([...server.rows.keys()].sort()).toEqual(['one', 'two']);
  });

  it('同一账号的两个标签离线修改同一对话时保留冲突副本', async () => {
    const storage = new MemoryStorage(), server = new MockConversationServer();
    server.rows.set('one', { revision: 1, session: conversation('one', '共同的原始内容') });
    const first = new AiConversationSync('owner', storage, server); await first.synchronize();
    const second = new AiConversationSync('owner', storage, server, () => 'second-copy'); server.offline = true;
    first.save(conversation('one', '第一个标签的修改')); second.save(conversation('one', '第二个标签的修改'));
    const restored = new AiConversationSync('owner', storage, server);
    expect(restored.snapshot().sessions.map(text).sort()).toEqual(['第一个标签的修改', '第二个标签的修改'].sort());
    server.offline = false; await restored.synchronize();
    expect([...server.rows.values()].map(row => text(row.session)).sort()).toEqual(['第一个标签的修改', '第二个标签的修改'].sort());
  });

  it('一个标签同步请求返回时，不会抹掉另一个标签刚保存的离线对话', async () => {
    const storage = new MemoryStorage(), server = new MockConversationServer(), { transport, entered, release } = makeBlockedTransport(server);
    const first = new AiConversationSync('owner', storage, transport);
    first.save(conversation('one', '同步中的内容')); const work = first.synchronize(); await entered;
    new AiConversationSync('owner', storage, server).save(conversation('two', '另一个标签的新内容'));
    release(); await work;
    expect(new AiConversationSync('owner', storage, server).snapshot().sessions.map(text).sort()).toEqual(['同步中的内容', '另一个标签的新内容'].sort());
  });

  it('两个标签的缓存读写交错时，重新打开仍能恢复两份离线对话', () => {
    class InterleavedStorage extends MemoryStorage {
      beforeCommit?: () => void;
      setItem(key: string, value: string) {
        if (key === 'xuanyu.ai.sessions.account.v1.owner' && this.beforeCommit) { const cb = this.beforeCommit; this.beforeCommit = undefined; cb(); }
        super.setItem(key, value);
      }
    }
    const storage = new InterleavedStorage(), server = new MockConversationServer();
    const first = new AiConversationSync('owner', storage, server), second = new AiConversationSync('owner', storage, server);
    storage.beforeCommit = () => second.save(conversation('two', '并行写入的对话'));
    first.save(conversation('one', '先开始写入的对话'));
    expect(new AiConversationSync('owner', storage, server).snapshot().sessions.map(text).sort()).toEqual(['先开始写入的对话', '并行写入的对话'].sort());
  });

  it('同步成功后的保护记录不会复活为待发送对话', async () => {
    const storage = new MemoryStorage(), server = new MockConversationServer();
    const first = new AiConversationSync('owner', storage, server);
    first.save(conversation('one', '已同步')); await first.synchronize();
    expect(storage.keys().filter(k => k.includes('.pending.'))).toEqual([]);
    const restored = new AiConversationSync('owner', storage, server);
    expect(restored.snapshot().pendingCount).toBe(0); expect(restored.snapshot().sessions.map(text)).toEqual(['已同步']);
  });

  it('响应丢失后确认服务器已保存，保护记录会被安全清除', async () => {
    const storage = new MemoryStorage(), server = new MockConversationServer();
    const first = new AiConversationSync('owner', storage, server); server.loseNextResponse = true;
    first.save(conversation('one', '已写入但响应丢失')); await first.synchronize();
    expect(storage.keys().filter(k => k.includes('.pending.'))).toHaveLength(1);
    await first.synchronize(); expect(storage.keys().filter(k => k.includes('.pending.'))).toEqual([]);
    const restored = new AiConversationSync('owner', storage, server);
    expect(restored.snapshot().pendingCount).toBe(0); expect(restored.snapshot().sessions.map(text)).toEqual(['已写入但响应丢失']);
  });

  it('另一个标签的待发送记录发生变化时，本标签可立即读取', () => {
    const storage = new MemoryStorage(), server = new MockConversationServer();
    const first = new AiConversationSync('owner', storage, server), second = new AiConversationSync('owner', storage, server);
    second.save({ ...conversation('one', '另一标签'), persona: '新口径' });
    first.refreshLocal(storage.keys().find(k => k.includes('.pending.'))!);
    expect(first.snapshot().sessions[0].persona).toBe('新口径');
  });

  it('持久化待发送记录失败时，不会改变页面使用的已保存会话', () => {
    class FailedStorage extends MemoryStorage {
      failPending = false;
      setItem(key: string, value: string) { if (this.failPending && key.includes('.pending.')) throw new Error('quota'); super.setItem(key, value); }
    }
    const storage = new FailedStorage(), client = new AiConversationSync('owner', storage, new MockConversationServer());
    storage.failPending = true; client.save(conversation('one', '未保存'));
    expect(client.snapshot().status).toBe('storage-error'); expect(client.snapshot().sessions).toEqual([]);
  });

  it('索引写入失败后仍保留已写入的恢复记录，重新打开可以恢复待同步内容', async () => {
    class IndexFailedStorage extends MemoryStorage {
      failIndex = false;
      setItem(key: string, value: string) { if (this.failIndex && key === 'xuanyu.ai.sessions.account.v1.owner') throw new Error('quota'); super.setItem(key, value); }
    }
    const storage = new IndexFailedStorage(), server = new MockConversationServer(), client = new AiConversationSync('owner', storage, server);
    storage.failIndex = true; expect(client.save(conversation('one', '需要恢复的修改'))).toBe(true);
    expect(client.snapshot().status).toBe('storage-error'); expect(storage.keys().some(k => k.includes('.pending.'))).toBe(true);
    storage.failIndex = false; const restored = new AiConversationSync('owner', storage, server);
    expect(restored.snapshot().sessions.map(text)).toEqual(['需要恢复的修改']);
    await restored.synchronize(); expect(text(server.rows.get('one')!.session)).toBe('需要恢复的修改');
  });

  it('同步请求进行中新增的修改仍可恢复并最终同步', async () => {
    const storage = new MemoryStorage(), server = new MockConversationServer(), { transport, entered, release } = makeBlockedTransport(server);
    const client = new AiConversationSync('owner', storage, transport);
    client.save(conversation('one', '第一次')); const work = client.synchronize(); await entered;
    client.save(conversation('one', '第二次')); release(); await work;
    const restored = new AiConversationSync('owner', storage, server);
    expect(restored.snapshot().sessions.map(text)).toEqual(['第二次']);
    expect(restored.snapshot().pendingCount).toBe(0); expect(text(server.rows.get('one')!.session)).toBe('第二次');
    expect(storage.keys().filter(k => k.includes('.pending.'))).toEqual([]);
  });

  it('云端对话同步自动剥离本地自定义供应商 ID、名称与图标，仅保留在用户本机', async () => {
    const storage = new MemoryStorage(), server = new MockConversationServer(), client = new AiConversationSync('owner', storage, server);
    const localSession: ChatSession = { id: 'custom-priv', title: '私密中转站测试', createdAt: 100, updatedAt: 200, messages: [
      { id: 'u1', role: 'user', content: '排盘解读', createdAt: 100 },
      { id: 'a1', role: 'assistant', content: '本地自定义模型回答', createdAt: 200,
        modelInfo: { provider: 'custom', providerId: 'api-profile-secret-relay', providerName: '我的私密中转站', providerIcon: 'cline', model: 'cline-pass/glm-5.3', durationMs: 2400 },
        variants: [{ id: 'v1', content: '本地自定义模型回答', createdAt: 200, modelInfo: { provider: 'custom', providerId: 'api-profile-secret-relay', providerName: '我的私密中转站', providerIcon: 'cline', model: 'cline-pass/glm-5.3' } }] },
    ] };
    expect(client.save(localSession)).toBe(true); await client.synchronize();
    const uploadedMsg = server.rows.get('custom-priv')!.session.messages[1]!;
    expect(uploadedMsg.modelInfo).toEqual({ provider: 'custom', model: 'cline-pass/glm-5.3', durationMs: 2400 });
    expect(uploadedMsg.variants?.[0]?.modelInfo).toEqual({ provider: 'custom', model: 'cline-pass/glm-5.3' });
    const localAfterSync = client.snapshot().sessions.find(s => s.id === 'custom-priv')!;
    expect(localAfterSync.messages[1]?.modelInfo?.providerId).toBe('api-profile-secret-relay');
    expect(localAfterSync.messages[1]?.modelInfo?.providerName).toBe('我的私密中转站');
    expect(client.snapshot().pendingCount).toBe(0);
  });
});
