import { describe, expect, it } from "vitest";
import { AiConversationSync, type ConversationTransport } from "../src/ai/aiConversationSync";
import type { ChatSession } from "../src/aiModelService";

class MemoryStorage {
  values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
  keys() { return [...this.values.keys()]; }
}

class Server implements ConversationTransport {
  rows = new Map<string, { revision: number; session: ChatSession }>();
  offline = false;
  loseNextResponse = false;
  async list() {
    if (this.offline) throw new Error("offline");
    return structuredClone([...this.rows.values()]);
  }
  async save(session: ChatSession, expectedRevision: number) {
    if (this.offline) throw new Error("offline");
    const current = this.rows.get(session.id);
    if ((current?.revision ?? 0) !== expectedRevision) throw Object.assign(new Error("conflict"), { status: 409 });
    const saved = { revision: expectedRevision + 1, session: structuredClone(session) };
    this.rows.set(session.id, saved);
    if (this.loseNextResponse) { this.loseNextResponse = false; throw new Error("response lost"); }
    return structuredClone(saved);
  }
}

function conversation(id: string, content: string): ChatSession {
  return { id, title: id, createdAt: 1, updatedAt: 2,
    messages: [{ id: "m1", role: "user", content, createdAt: 1 }] };
}
const text = (session: ChatSession) => session.messages[0].content;

describe("account conversation synchronization", () => {
  it("keeps anonymous and account caches separate and restores a conversation on another device", async () => {
    const storage = new MemoryStorage(), server = new Server();
    storage.setItem("horosa.ai.sessions.v2", JSON.stringify([conversation("anonymous", "private local") ]));
    const owner = new AiConversationSync("owner", storage, server);
    owner.save(conversation("one", "on first device"));
    await owner.synchronize();
    const secondDevice = new AiConversationSync("owner", new MemoryStorage(), server);
    await secondDevice.synchronize();
    expect(secondDevice.snapshot().sessions.map(text)).toEqual(["on first device"]);
    const other = new AiConversationSync("other", storage, new Server());
    await other.synchronize();
    expect(other.snapshot().sessions).toEqual([]);
    expect(JSON.parse(storage.getItem("horosa.ai.sessions.v2")!)[0].id).toBe("anonymous");
  });

  it("keeps pending edits through offline reload and retries them", async () => {
    const storage = new MemoryStorage(), server = new Server();
    const first = new AiConversationSync("owner", storage, server);
    server.offline = true;
    first.save(conversation("one", "offline edit"));
    await first.synchronize();
    expect(first.snapshot().pendingCount).toBe(1);
    const reloaded = new AiConversationSync("owner", storage, server);
    expect(reloaded.snapshot().sessions.map(text)).toEqual(["offline edit"]);
    server.offline = false;
    await reloaded.synchronize();
    expect(reloaded.snapshot().pendingCount).toBe(0);
    expect(text(server.rows.get("one")!.session)).toBe("offline edit");
  });

  it("keeps over-limit content locally while allowing other conversations to sync", async () => {
    const storage = new MemoryStorage(), server = new Server();
    const transport: ConversationTransport = {
      list: () => server.list(),
      save: (session, revision) => session.id === "large"
        ? Promise.reject(Object.assign(new Error("limit"), { status: 413, code: "AI_HISTORY_LIMIT_REACHED" }))
        : server.save(session, revision),
    };
    const client = new AiConversationSync("owner", storage, transport);
    client.save(conversation("small", "can sync"));
    client.save(conversation("large", "keep this locally"));
    await client.synchronize();
    expect(client.snapshot().status).toBe("limit-reached");
    expect(client.snapshot().pendingCount).toBe(1);
    expect(text(server.rows.get("small")!.session)).toBe("can sync");
    const restored = new AiConversationSync("owner", storage, transport);
    expect(restored.snapshot().sessions.map(text)).toContain("keep this locally");
  });

  it("distinguishes server capacity from an offline connection", async () => {
    const transport: ConversationTransport = { list: async () => [], save: async () => {
      throw Object.assign(new Error("full"), { status: 507, code: "AI_HISTORY_CAPACITY_REACHED" });
    } };
    const client = new AiConversationSync("owner", new MemoryStorage(), transport);
    client.save(conversation("one", "preserved"));
    await client.synchronize();
    expect(client.snapshot().status).toBe("cloud-full");
    expect(client.snapshot().pendingCount).toBe(1);
  });

  it("preserves both versions when another device changes the same conversation", async () => {
    const server = new Server();
    const a = new AiConversationSync("owner", new MemoryStorage(), server, () => "copy-a");
    a.save(conversation("one", "original")); await a.synchronize();
    const b = new AiConversationSync("owner", new MemoryStorage(), server);
    await b.synchronize();
    a.save(conversation("one", "device A"));
    b.save(conversation("one", "device B")); await b.synchronize();
    await a.synchronize();
    expect(text(server.rows.get("one")!.session)).toBe("device B");
    expect(text(server.rows.get("copy-a")!.session)).toBe("device A");
    expect(a.snapshot().sessions.map(text).sort()).toEqual(["device A", "device B"]);
  });

  it("recognizes a successful write whose response was lost without creating a duplicate", async () => {
    const server = new Server();
    const client = new AiConversationSync("owner", new MemoryStorage(), server, () => "unexpected-copy");
    server.loseNextResponse = true;
    client.save(conversation("one", "saved despite disconnect"));
    await client.synchronize();
    expect(client.snapshot().pendingCount).toBe(1);
    await client.synchronize();
    expect(client.snapshot().pendingCount).toBe(0);
    expect([...server.rows.keys()]).toEqual(["one"]);
    expect(server.rows.get("one")!.revision).toBe(1);
  });

  it("sends edits made while an earlier write is in flight", async () => {
    const server = new Server();
    let release!: () => void;
    let started!: () => void;
    const blocked = new Promise<void>(resolve => { release = resolve; });
    const entered = new Promise<void>(resolve => { started = resolve; });
    const transport: ConversationTransport = {
      list: () => server.list(),
      save: async (session, revision) => { started(); await blocked; return server.save(session, revision); },
    };
    const client = new AiConversationSync("owner", new MemoryStorage(), transport);
    client.save(conversation("one", "first"));
    const work = client.synchronize();
    await entered;
    client.save(conversation("one", "newer"));
    release();
    await work;
    expect(text(server.rows.get("one")!.session)).toBe("newer");
    expect(server.rows.get("one")!.revision).toBe(2);
    expect(client.snapshot().pendingCount).toBe(0);
  });

  it("refreshes remote additions on an idle device without sending pending offline edits", async () => {
    const server = new Server();
    const a = new AiConversationSync("owner", new MemoryStorage(), server);
    const b = new AiConversationSync("owner", new MemoryStorage(), server);
    a.save(conversation("remote", "from other device")); await a.synchronize();
    await b.refreshIfIdle();
    expect(b.snapshot().sessions.map(text)).toEqual(["from other device"]);
    b.save(conversation("local", "pending"));
    await b.refreshIfIdle();
    expect(server.rows.has("local")).toBe(false);
    expect(b.snapshot().pendingCount).toBe(1);
  });

  it("imports anonymous history only when requested and retains the original", async () => {
    const storage = new MemoryStorage(), server = new Server();
    const anonymous = conversation("anonymous", "local history");
    storage.setItem("horosa.ai.sessions.v2", JSON.stringify([anonymous]));
    const client = new AiConversationSync("owner", storage, server, () => "imported");
    await client.synchronize();
    expect(server.rows.size).toBe(0);
    client.importAnonymous([anonymous]);
    await client.synchronize();
    expect(text(server.rows.get("imported")!.session)).toBe("local history");
    expect(JSON.parse(storage.getItem("horosa.ai.sessions.v2")!)[0].id).toBe("anonymous");
    const reloaded = new AiConversationSync("owner", storage, server, () => "another-copy");
    await reloaded.synchronize();
    reloaded.importAnonymous([anonymous]);
    await reloaded.synchronize();
    expect([...server.rows.keys()]).toEqual(["imported"]);
  });
});

it('同一账号的两个标签离线修改不同对话时，缓存保留两边的待同步内容', async () => {
  const storage = new MemoryStorage(), server = new Server();
  server.offline = true;
  const first = new AiConversationSync('owner', storage, server);
  const second = new AiConversationSync('owner', storage, server);
  first.save(conversation('one', '第一个标签的待同步内容'));
  second.save(conversation('two', '第二个标签的待同步内容'));
  const restored = new AiConversationSync('owner', storage, server);
  expect(restored.snapshot().sessions.map(text).sort()).toEqual(['第一个标签的待同步内容', '第二个标签的待同步内容'].sort());
  server.offline = false;
  await restored.synchronize();
  expect([...server.rows.keys()].sort()).toEqual(['one', 'two']);
});

it('同一账号的两个标签离线修改同一对话时保留冲突副本', async () => {
  const storage = new MemoryStorage(), server = new Server();
  server.rows.set('one', { revision: 1, session: conversation('one', '共同的原始内容') });
  const first = new AiConversationSync('owner', storage, server);
  await first.synchronize();
  const second = new AiConversationSync('owner', storage, server, () => 'second-copy');
  server.offline = true;
  first.save(conversation('one', '第一个标签的修改'));
  second.save(conversation('one', '第二个标签的修改'));
  const restored = new AiConversationSync('owner', storage, server);
  expect(restored.snapshot().sessions.map(text).sort()).toEqual(['第一个标签的修改', '第二个标签的修改'].sort());
  server.offline = false;
  await restored.synchronize();
  expect([...server.rows.values()].map(row => text(row.session)).sort()).toEqual(['第一个标签的修改', '第二个标签的修改'].sort());
});

it('一个标签同步请求返回时，不会抹掉另一个标签刚保存的离线对话', async () => {
  const storage = new MemoryStorage(), server = new Server();
  let release!: () => void, started!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  const entered = new Promise<void>(resolve => { started = resolve; });
  const transport: ConversationTransport = {
    list: () => server.list(),
    save: async (session, revision) => { started(); await blocked; return server.save(session, revision); },
  };
  const first = new AiConversationSync('owner', storage, transport);
  first.save(conversation('one', '同步中的内容'));
  const work = first.synchronize();
  await entered;
  const second = new AiConversationSync('owner', storage, server);
  second.save(conversation('two', '另一个标签的新内容'));
  release(); await work;
  const restored = new AiConversationSync('owner', storage, server);
  expect(restored.snapshot().sessions.map(text).sort()).toEqual(['同步中的内容', '另一个标签的新内容'].sort());
});

it('两个标签的缓存读写交错时，重新打开仍能恢复两份离线对话', () => {
  class InterleavedStorage extends MemoryStorage {
    beforeCommit?: () => void;
    setItem(key: string, value: string) {
      if (key === 'horosa.ai.sessions.account.v1.owner' && this.beforeCommit) {
        const callback = this.beforeCommit; this.beforeCommit = undefined; callback();
      }
      super.setItem(key, value);
    }
  }
  const storage = new InterleavedStorage(), server = new Server();
  const first = new AiConversationSync('owner', storage, server);
  const second = new AiConversationSync('owner', storage, server);
  storage.beforeCommit = () => second.save(conversation('two', '并行写入的对话'));
  first.save(conversation('one', '先开始写入的对话'));
  const restored = new AiConversationSync('owner', storage, server);
  expect(restored.snapshot().sessions.map(text).sort()).toEqual(['先开始写入的对话', '并行写入的对话'].sort());
});

it('同步成功后的保护记录不会复活为待发送对话', async () => {
  const storage = new MemoryStorage(), server = new Server();
  const first = new AiConversationSync('owner', storage, server);
  first.save(conversation('one', '已同步'));
  await first.synchronize();
  expect(storage.keys().filter(key => key.includes('.pending.'))).toEqual([]);
  const restored = new AiConversationSync('owner', storage, server);
  expect(restored.snapshot().pendingCount).toBe(0);
  expect(restored.snapshot().sessions.map(text)).toEqual(['已同步']);
});

it('响应丢失后确认服务器已保存，保护记录会被安全清除', async () => {
  const storage = new MemoryStorage(), server = new Server();
  const first = new AiConversationSync('owner', storage, server);
  server.loseNextResponse = true;
  first.save(conversation('one', '已写入但响应丢失'));
  await first.synchronize();
  expect(storage.keys().filter(key => key.includes('.pending.')).length).toBe(1);
  await first.synchronize();
  expect(storage.keys().filter(key => key.includes('.pending.'))).toEqual([]);
  const restored = new AiConversationSync('owner', storage, server);
  expect(restored.snapshot().pendingCount).toBe(0);
  expect(restored.snapshot().sessions.map(text)).toEqual(['已写入但响应丢失']);
});

it('另一个标签的待发送记录发生变化时，本标签可立即读取', () => {
  const storage = new MemoryStorage(), server = new Server();
  const first = new AiConversationSync('owner', storage, server);
  const second = new AiConversationSync('owner', storage, server);
  second.save({ ...conversation('one', '另一标签'), persona: '新口径' });
  const pendingKey = storage.keys().find(key => key.includes('.pending.'))!;
  first.refreshLocal(pendingKey);
  expect(first.snapshot().sessions[0].persona).toBe('新口径');
});

it('持久化待发送记录失败时，不会改变页面使用的已保存会话', () => {
  class FailedStorage extends MemoryStorage {
    failPending = false;
    setItem(key: string, value: string) {
      if (this.failPending && key.includes('.pending.')) throw new Error('quota');
      super.setItem(key, value);
    }
  }
  const storage = new FailedStorage(), server = new Server();
  const client = new AiConversationSync('owner', storage, server);
  storage.failPending = true;
  client.save(conversation('one', '未保存'));
  expect(client.snapshot().status).toBe('storage-error');
  expect(client.snapshot().sessions).toEqual([]);
});

it('索引写入失败后仍保留已写入的恢复记录，重新打开可以恢复待同步内容', async () => {
  class IndexFailedStorage extends MemoryStorage {
    failIndex = false;
    setItem(key: string, value: string) {
      if (this.failIndex && key === 'horosa.ai.sessions.account.v1.owner') throw new Error('quota');
      super.setItem(key, value);
    }
  }
  const storage = new IndexFailedStorage(), server = new Server();
  const client = new AiConversationSync('owner', storage, server);
  storage.failIndex = true;
  expect(client.save(conversation('one', '需要恢复的修改'))).toBe(true);
  expect(client.snapshot().status).toBe('storage-error');
  expect(storage.keys().some(key => key.includes('.pending.'))).toBe(true);
  storage.failIndex = false;
  const restored = new AiConversationSync('owner', storage, server);
  expect(restored.snapshot().sessions.map(text)).toEqual(['需要恢复的修改']);
  await restored.synchronize();
  expect(text(server.rows.get('one')!.session)).toBe('需要恢复的修改');
});

it('同步请求进行中新增的修改仍可恢复并最终同步', async () => {
  const storage = new MemoryStorage(), server = new Server();
  let release!: () => void, started!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  const entered = new Promise<void>(resolve => { started = resolve; });
  const transport: ConversationTransport = {
    list: () => server.list(),
    save: async (session, revision) => { started(); await blocked; return server.save(session, revision); },
  };
  const client = new AiConversationSync('owner', storage, transport);
  client.save(conversation('one', '第一次'));
  const work = client.synchronize(); await entered;
  client.save(conversation('one', '第二次'));
  release(); await work;
  const restored = new AiConversationSync('owner', storage, server);
  expect(restored.snapshot().sessions.map(text)).toEqual(['第二次']);
  expect(restored.snapshot().pendingCount).toBe(0);
  expect(text(server.rows.get('one')!.session)).toBe('第二次');
  expect(storage.keys().filter(key => key.includes('.pending.'))).toEqual([]);
});
