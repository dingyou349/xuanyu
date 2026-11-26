import test from 'node:test';
import assert from 'node:assert/strict';
import * as clientModule from '../src/client.ts';
import { UserClient, productTypeLabel, nativePaymentAvailability } from '../src/client.ts';

function store() {
  const entries = new Map();
  return { entries, async get(key) { return entries.get(key) ?? null; }, async set(key, value) { entries.set(key, value); }, async remove(key) { entries.delete(key); } };
}
const user = { id: 'user-a', email: 'a@example.test', displayName: 'A', role: 'USER', status: 'ACTIVE' };
const tokens = (refreshToken, accessToken = 'access-a', identity = user) => ({ accessToken, refreshToken, expiresIn: 900, user: identity });
const order = { id: 'order-1', productId: 'product-1', productName: '套餐', amountFen: 100, status: 'PENDING', createdAt: '2026-11-13T00:00:00Z', durationDays: 30, productType: 'AI_ONLY', ruleVersion: 1, aiRule: { dailyUnits: 10, modelUnits: { model: 2 } } };
const response = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });

test('login stores only the refresh credential securely and restoration rotates it for the same account', async () => {
  const secure = store();
  const requests = [];
  const fetch = async (url, init) => {
    requests.push([url, JSON.parse(init.body)]);
    if (url.endsWith('/auth/login')) return response(tokens('refresh-old'));
    if (url.endsWith('/auth/refresh')) return response(tokens('refresh-new', 'access-new'));
    throw new Error('unexpected request');
  };
  const first = new UserClient({ baseUrl: 'https://api.example.test', secure, fetch, randomKey: () => 'request-1' });
  assert.equal((await first.login('a@example.test', 'password')).user.id, 'user-a');
  const saved = [...secure.entries.values()].join(' ');
  assert.ok(saved.includes('refresh-old'));
  assert.ok(!saved.includes('access-a'));
  assert.ok(!saved.includes('password'));
  const reopened = new UserClient({ baseUrl: 'https://api.example.test', secure, fetch, randomKey: () => 'request-2' });
  assert.equal((await reopened.restore()).user.id, 'user-a');
  assert.deepEqual(requests, [
    ['https://api.example.test/api/v1/auth/login', { email: 'a@example.test', password: 'password' }],
    ['https://api.example.test/api/v1/auth/refresh', { refreshToken: 'refresh-old' }],
  ]);
  assert.ok([...secure.entries.values()].join(' ').includes('refresh-new'));
});

test('restoration rejects a refresh response for a different account', async () => {
  const secure = store();
  let changed = false;
  const fetch = async url => response(url.endsWith('/login') ? tokens('refresh-old') : tokens('refresh-other', 'access-other', { ...user, id: 'user-b' }));
  const client = new UserClient({ baseUrl: 'https://api.example.test', secure, fetch, randomKey: () => 'request-1' });
  await client.login('a@example.test', 'password');
  const reopened = new UserClient({ baseUrl: 'https://api.example.test', secure, fetch, randomKey: () => 'request-1' });
  await assert.rejects(reopened.restore(), error => { changed = error.code === 'SESSION_CHANGED'; return changed; });
  assert.equal(changed, true);
});

test('an interrupted order stays pending across restart and only an explicit recovery reuses the original key', async () => {
  const secure = store();
  const submissions = [];
  let fail = true;
  const fetch = async (url, init) => {
    if (url.endsWith('/login')) return response(tokens('refresh-old'));
    if (url.endsWith('/refresh')) return response(tokens('refresh-new', 'access-new'));
    if (url.endsWith('/api/v2/orders')) {
      submissions.push(JSON.parse(init.body));
      if (fail) { fail = false; throw new Error('connection lost'); }
      return response(order);
    }
    throw new Error('unexpected request');
  };
  const first = new UserClient({ baseUrl: 'https://api.example.test', secure, fetch, randomKey: () => 'order-key-1' });
  await first.login('a@example.test', 'password');
  await assert.rejects(first.createOrder('product-1'), { code: 'ORDER_UNKNOWN' });
  await assert.rejects(first.createOrder('another-product'), { code: 'ORDER_PENDING' });
  assert.equal(submissions.length, 1);
  const reopened = new UserClient({ baseUrl: 'https://api.example.test', secure, fetch, randomKey: () => 'different-key' });
  await reopened.restore();
  assert.deepEqual(await reopened.pendingOrder(), { productId: 'product-1', idempotencyKey: 'order-key-1' });
  assert.equal((await reopened.recoverOrder()).id, 'order-1');
  assert.deepEqual(submissions, [
    { productId: 'product-1', idempotencyKey: 'order-key-1' },
    { productId: 'product-1', idempotencyKey: 'order-key-1' },
  ]);
  assert.equal(await reopened.pendingOrder(), null);
});

test('membership bundles and independent AI packages are labeled distinctly', () => {
  assert.equal(productTypeLabel('MEMBERSHIP'), '会员套餐');
  assert.equal(productTypeLabel('AI_ONLY'), '独立 AI 套餐');
});

test('native payment is blocked until an actual provider SDK is integrated', () => {
  assert.equal(nativePaymentAvailability().available, false);
  assert.match(nativePaymentAvailability().message, /不可用|未接入/);
});

test('a failed explicit recovery keeps an already uncertain order for the same account', async () => {
  const secure = store();
  let count = 0;
  const fetch = async (url) => {
    if (url.endsWith('/login')) return response(tokens('refresh-old'));
    if (url.endsWith('/orders')) {
      count++;
      if (count === 1) throw new Error('disconnected');
      return response({ code: 'UNAUTHORIZED', message: 'fixture' }, 401);
    }
    throw new Error('unexpected');
  };
  const client = new UserClient({ baseUrl: 'https://api.example.test', secure, fetch, randomKey: () => 'original-key' });
  await client.login('a@example.test', 'password');
  await assert.rejects(client.createOrder('product-1'), { code: 'ORDER_UNKNOWN' });
  await assert.rejects(client.recoverOrder());
  assert.deepEqual(await client.pendingOrder(), { productId: 'product-1', idempotencyKey: 'original-key' });
});

test('a failed login cannot leave the previous account credential available for restoration', async () => {
  const secure = store();
  let loginCount = 0;
  const fetch = async url => {
    if (url.endsWith('/login')) {
      loginCount++;
      return loginCount === 1 ? response(tokens('refresh-old')) : response({ code: 'UNAUTHORIZED', message: 'fixture' }, 401);
    }
    throw new Error('unexpected');
  };
  const client = new UserClient({ baseUrl: 'https://api.example.test', secure, fetch, randomKey: () => 'request-1' });
  await client.login('a@example.test', 'password');
  await assert.rejects(client.login('b@example.test', 'bad'));
  const reopened = new UserClient({ baseUrl: 'https://api.example.test', secure, fetch, randomKey: () => 'request-1' });
  assert.equal(await reopened.restore(), null);
});

test('the app reports when server logout could not be confirmed after clearing the local credential', async () => {
  const secure = store();
  const fetch = async url => {
    if (url.endsWith('/login')) return response(tokens('refresh-old'));
    if (url.endsWith('/logout')) throw new Error('connection lost');
    throw new Error('unexpected');
  };
  const client = new UserClient({ baseUrl: 'https://api.example.test', secure, fetch, randomKey: () => 'request-1' });
  await client.login('a@example.test', 'password');
  await assert.rejects(client.logout(), { code: 'LOGOUT_UNKNOWN' });
  const reopened = new UserClient({ baseUrl: 'https://api.example.test', secure, fetch, randomKey: () => 'request-1' });
  assert.equal(await reopened.restore(), null);
});

test('a credential from one API origin is never sent to a different origin', async () => {
  const secure = store();
  let callsToOther = 0;
  const first = new UserClient({ baseUrl: 'https://first.example.test', secure, randomKey: () => 'request-1', fetch: async () => response(tokens('refresh-old')) });
  await first.login('a@example.test', 'password');
  const other = new UserClient({ baseUrl: 'https://second.example.test', secure, randomKey: () => 'request-2', fetch: async () => { callsToOther++; return response(tokens('refresh-new')); } });
  await assert.rejects(other.restore(), { code: 'SESSION_ORIGIN_CHANGED' });
  assert.equal(callsToOther, 0);
});

test('uncertain order requests are isolated by API origin as well as account', async () => {
  const secure = store();
  const fetch = async url => {
    if (url.endsWith('/login')) return response(tokens('refresh-old'));
    if (url.endsWith('/orders')) throw new Error('disconnected');
    throw new Error('unexpected');
  };
  const first = new UserClient({ baseUrl: 'https://first.example.test', secure, fetch, randomKey: () => 'order-key-1' });
  await first.login('a@example.test', 'password');
  await assert.rejects(first.createOrder('product-1'), { code: 'ORDER_UNKNOWN' });
  const other = new UserClient({ baseUrl: 'https://second.example.test', secure, fetch, randomKey: () => 'order-key-2' });
  await other.login('a@example.test', 'password');
  assert.equal(await other.pendingOrder(), null);
  await first.login('a@example.test', 'password');
  assert.deepEqual(await first.pendingOrder(), { productId: 'product-1', idempotencyKey: 'order-key-1' });
});

test('an interrupted payment status sync is reported as unknown and is not retried automatically', async () => {
  const secure = store();
  let syncCalls = 0;
  const fetch = async url => {
    if (url.endsWith('/login')) return response(tokens('refresh-old'));
    if (url.endsWith('/sync')) { syncCalls++; throw new Error('disconnected'); }
    throw new Error('unexpected');
  };
  const client = new UserClient({ baseUrl: 'https://api.example.test', secure, fetch, randomKey: () => 'key' });
  await client.login('a@example.test', 'password');
  await assert.rejects(client.syncOrder('order-1'), { code: 'SYNC_UNKNOWN' });
  assert.equal(syncCalls, 1);
});

test('concurrent authorized reads share one credential rotation and keep the same account', async () => {
  const secure = store();
  let refreshes = 0;
  const requests = [];
  const fetch = async (url, init) => {
    if (url.endsWith('/login')) return response(tokens('refresh-old'));
    if (url.endsWith('/refresh')) { refreshes++; await new Promise(resolve => setTimeout(resolve, 20)); return response(tokens('refresh-new', 'access-new')); }
    requests.push([url, init.headers.Authorization]);
    if (init.headers.Authorization === 'Bearer access-a') return response({ code: 'UNAUTHORIZED', message: 'fixture' }, 401);
    if (url.endsWith('/api/v2/products')) return response([{ id: 'product-1', name: 'AI', description: '', amountFen: 100, durationDays: 30, enabled: true, productType: 'AI_ONLY', ruleVersion: 1, aiRule: { dailyUnits: 10, modelUnits: { model: 2 } } }]);
    if (url.endsWith('/api/v2/orders')) return response([order]);
    throw new Error('unexpected');
  };
  const client = new UserClient({ baseUrl: 'https://api.example.test', secure, fetch, randomKey: () => 'key' });
  await client.login('a@example.test', 'password');
  const [products, orders] = await Promise.all([client.products(), client.orders()]);
  assert.equal(products[0].productType, 'AI_ONLY');
  assert.equal(orders[0].id, 'order-1');
  assert.equal(refreshes, 1);
  assert.equal(requests.filter(([, auth]) => auth === 'Bearer access-new').length, 2);
  assert.equal(client.getUser().id, 'user-a');
});

test('native origin validation rejects credentials even with the limited React Native URL implementation', () => {
  const original = globalThis.URL;
  try {
    // Exercise our boundary independently of incomplete URL implementations.
    globalThis.URL = class { protocol = 'https:'; password = ''; search = ''; hash = ''; pathname = '/'; origin = 'https://user@evil.example'; };
    assert.throws(() => new UserClient({ baseUrl: 'https://user@evil.example', secure: store(), randomKey: () => 'key', fetch: async () => response({}) }));
    assert.throws(() => new UserClient({ baseUrl: 'https://good.example/extra', secure: store(), randomKey: () => 'key', fetch: async () => response({}) }));
  } finally { globalThis.URL = original; }
});

test('usage pagination uses the authenticated account and keeps unknown usage and settlement values unknown', async () => {
  const secure = store();
  const paths = [];
  const unknown = { id: 'usage-1', operation: 'CHAT', modelId: 'model-a', routeId: 'route-a', providerId: null, providerName: null, benefitId: null, quotaDay: '2026-11-13', units: 2, state: 'UNKNOWN', createdAt: '2026-11-13T10:00:00Z', inputTokens: null, outputTokens: null, cachedInputTokens: null, usageSource: null, estimatedCost: null, currency: null, errorCategory: null };
  const fetch = async (url, init) => {
    if (url.endsWith('/login')) return response(tokens('refresh-old'));
    paths.push([url, init.headers.Authorization]);
    if (url.endsWith('/api/v2/me/ai-usage?limit=50')) return response({ items: [unknown], nextCursor: 'opaque-1' });
    if (url.endsWith('/api/v2/me/ai-usage?limit=50&after=opaque-1')) return response({ items: [], nextCursor: null });
    throw new Error('unexpected');
  };
  const client = new UserClient({ baseUrl: 'https://api.example.test', secure, fetch, randomKey: () => 'key' });
  await client.login('a@example.test', 'password');
  assert.equal(typeof client.usage, 'function');
  const first = await client.usage();
  assert.deepEqual(first.items, [unknown]);
  assert.equal(first.items[0].state, 'UNKNOWN');
  assert.equal(first.items[0].inputTokens, null);
  assert.equal(first.items[0].estimatedCost, null);
  assert.deepEqual(await client.usage(first.nextCursor), { items: [], nextCursor: null });
  assert.deepEqual(paths, [
    ['https://api.example.test/api/v2/me/ai-usage?limit=50', 'Bearer access-a'],
    ['https://api.example.test/api/v2/me/ai-usage?limit=50&after=opaque-1', 'Bearer access-a'],
  ]);
});

test('the authenticated model catalog paginates without modifying free or benefit balances', async () => {
  const secure = store();
  const requests = [];
  const free = { id: 'model-a', displayName: '甲模型', description: '说明', available: true, supportsChat: true, supportsAnalysis: false, maxOutputTokens: 1024, isDefault: true, freeAllowed: true, freeDailyLimit: 8, freeUsed: 3, freeRemaining: 5, benefits: [{ benefitId: 'benefit-1', unitsRequired: 2, remainingUnits: 0 }] };
  const paidOnly = { id: 'model-b', displayName: '乙模型', description: '', available: true, supportsChat: true, supportsAnalysis: true, maxOutputTokens: 512, isDefault: false, freeAllowed: false, freeDailyLimit: 8, freeUsed: 3, freeRemaining: 5, benefits: [{ benefitId: 'benefit-2', unitsRequired: 3, remainingUnits: 7 }] };
  const fetch = async (url, init) => {
    if (url.endsWith('/login')) return response(tokens('refresh-old'));
    requests.push([url, init.method, init.headers.Authorization]);
    if (url.endsWith('/api/v2/ai/models?limit=50')) return response({ items: [free], nextCursor: 'model-a' });
    if (url.endsWith('/api/v2/ai/models?limit=50&after=model-a')) return response({ items: [paidOnly], nextCursor: null });
    throw new Error('unexpected request');
  };
  const client = new UserClient({ baseUrl: 'https://api.example.test', secure, fetch, randomKey: () => 'key' });
  await client.login('a@example.test', 'password');
  assert.equal(typeof client.models, 'function');
  const first = await client.models();
  assert.deepEqual(first, { items: [free], nextCursor: 'model-a' });
  assert.deepEqual(await client.models(first.nextCursor), { items: [paidOnly], nextCursor: null });
  assert.deepEqual(requests, [
    ['https://api.example.test/api/v2/ai/models?limit=50', 'GET', 'Bearer access-a'],
    ['https://api.example.test/api/v2/ai/models?limit=50&after=model-a', 'GET', 'Bearer access-a'],
  ]);
});

test('model catalog unavailability is reported as an error rather than an empty successful list', async () => {
  const secure = store();
  const fetch = async url => url.endsWith('/login') ? response(tokens('refresh-old')) : response({ code: 'AI_MODEL_CATALOG_UNAVAILABLE', message: 'fixture' }, 503);
  const client = new UserClient({ baseUrl: 'https://api.example.test', secure, fetch, randomKey: () => 'key' });
  await client.login('a@example.test', 'password');
  assert.equal(typeof client.models, 'function');
  await assert.rejects(client.models(), error => error.code === 'AI_MODEL_CATALOG_UNAVAILABLE' && /不可用/.test(error.message));
});

test('an incomplete model response is rejected instead of inventing a quota', async () => {
  const secure = store();
  const fetch = async url => url.endsWith('/login') ? response(tokens('refresh-old')) : response({ items: [{ id: 'model-a', freeAllowed: true }], nextCursor: null });
  const client = new UserClient({ baseUrl: 'https://api.example.test', secure, fetch, randomKey: () => 'key' });
  await client.login('a@example.test', 'password');
  assert.equal(typeof client.models, 'function');
  await assert.rejects(client.models(), { code: 'INVALID_RESPONSE' });
});

test('quota display hides the unrelated free pool when this model is paid-only', () => {
  const model = { id: 'model-b', displayName: '乙模型', description: '', available: true, supportsChat: true, supportsAnalysis: true, maxOutputTokens: 512, isDefault: false, freeAllowed: false, freeDailyLimit: 8, freeUsed: 3, freeRemaining: 5, benefits: [{ benefitId: 'benefit-2', unitsRequired: 3, remainingUnits: 7 }] };
  assert.equal(typeof clientModule.modelQuotaLines, 'function');
  assert.deepEqual(clientModule.modelQuotaLines(model), ['此模型不包含免费额度。', '权益 benefit-2：剩余 7 单位，每次需 3 单位。']);
});

test('quota display keeps shared free counts and zero paid units distinct', () => {
  const model = { id: 'model-a', displayName: '甲模型', description: '', available: true, supportsChat: true, supportsAnalysis: false, maxOutputTokens: 1024, isDefault: true, freeAllowed: true, freeDailyLimit: 8, freeUsed: 3, freeRemaining: 5, benefits: [{ benefitId: 'benefit-1', unitsRequired: 2, remainingUnits: 0 }] };
  assert.equal(typeof clientModule.modelQuotaLines, 'function');
  assert.deepEqual(clientModule.modelQuotaLines(model), ['免费共享额度：剩余 5 / 8 次，已用 3 次。', '权益 benefit-1：剩余 0 单位，每次需 2 单位。']);
});

test('a delayed model response cannot cross an account switch', async () => {
  const secure = store();
  let releaseModel;
  let signalStarted;
  const started = new Promise(resolve => { signalStarted = resolve; });
  let loginCount = 0;
  const fetch = async url => {
    if (url.endsWith('/login')) {
      loginCount++;
      return response(loginCount === 1 ? tokens('refresh-a') : tokens('refresh-b', 'access-b', { ...user, id: 'user-b' }));
    }
    if (url.includes('/api/v2/ai/models')) {
      signalStarted();
      return new Promise(resolve => { releaseModel = resolve; });
    }
    throw new Error('unexpected');
  };
  const client = new UserClient({ baseUrl: 'https://api.example.test', secure, fetch, randomKey: () => 'key' });
  await client.login('a@example.test', 'password');
  assert.equal(typeof client.models, 'function');
  const oldRequest = client.models();
  await started;
  await client.login('b@example.test', 'password');
  releaseModel(response({ items: [], nextCursor: null }));
  await assert.rejects(oldRequest, { code: 'SESSION_CHANGED' });
  assert.equal(client.getUser().id, 'user-b');
});

test('invalid model page cursors are rejected without sending a request', async () => {
  const secure = store();
  let catalogCalls = 0;
  const fetch = async url => {
    if (url.endsWith('/login')) return response(tokens('refresh-old'));
    catalogCalls++;
    return response({ items: [], nextCursor: null });
  };
  const client = new UserClient({ baseUrl: 'https://api.example.test', secure, fetch, randomKey: () => 'key' });
  await client.login('a@example.test', 'password');
  assert.equal(typeof client.models, 'function');
  await assert.rejects(client.models(' padded '), { code: 'INVALID_INPUT' });
  await assert.rejects(client.models('x'.repeat(256)), { code: 'INVALID_INPUT' });
  await assert.rejects(client.models('bad\u0000cursor'), { code: 'INVALID_INPUT' });
  assert.equal(catalogCalls, 0);
});

test('pagination rejects duplicate model IDs and a cursor that does not advance', () => {
  const model = { id: 'model-a', displayName: '甲', description: '', available: true, supportsChat: true, supportsAnalysis: false, maxOutputTokens: 10, isDefault: true, freeAllowed: true, freeDailyLimit: 1, freeUsed: 0, freeRemaining: 1, benefits: [] };
  assert.equal(typeof clientModule.appendModelPage, 'function');
  assert.throws(() => clientModule.appendModelPage([model], 'model-a', { items: [model], nextCursor: null }), { code: 'INVALID_RESPONSE' });
  assert.throws(() => clientModule.appendModelPage([model], 'model-a', { items: [], nextCursor: 'model-a' }), { code: 'INVALID_RESPONSE' });
  assert.deepEqual(clientModule.appendModelPage([model], 'model-a', { items: [{ ...model, id: 'model-b' }], nextCursor: null }).map(item => item.id), ['model-a', 'model-b']);
});

test('a model page containing duplicate IDs is rejected as an invalid response', async () => {
  const secure = store();
  const model = { id: 'model-a', displayName: '甲', description: '', available: true, supportsChat: true, supportsAnalysis: false, maxOutputTokens: 10, isDefault: true, freeAllowed: true, freeDailyLimit: 1, freeUsed: 0, freeRemaining: 1, benefits: [] };
  const fetch = async url => url.endsWith('/login') ? response(tokens('refresh-old')) : response({ items: [model, model], nextCursor: null });
  const client = new UserClient({ baseUrl: 'https://api.example.test', secure, fetch, randomKey: () => 'key' });
  await client.login('a@example.test', 'password');
  assert.equal(typeof client.models, 'function');
  await assert.rejects(client.models(), { code: 'INVALID_RESPONSE' });
});

test('a purchased model with no current metadata remains visible with its original benefit and unknown metadata', async () => {
  const secure = store();
  const unavailable = { id: 'retired-model', displayName: 'retired-model', description: '', available: false, supportsChat: null, supportsAnalysis: null, maxOutputTokens: null, isDefault: false, freeAllowed: false, freeDailyLimit: 8, freeUsed: 3, freeRemaining: 5, benefits: [{ benefitId: 'benefit-retained', unitsRequired: 2, remainingUnits: 7 }] };
  const fetch = async url => url.endsWith('/login') ? response(tokens('refresh-old')) : response({ items: [unavailable], nextCursor: null });
  const client = new UserClient({ baseUrl: 'https://api.example.test', secure, fetch, randomKey: () => 'key' });
  await client.login('a@example.test', 'password');
  const result = await client.models();
  assert.deepEqual(result.items, [unavailable]);
  assert.deepEqual(clientModule.modelQuotaLines(result.items[0]), ['此模型不包含免费额度。', '权益 benefit-retained：剩余 7 单位，每次需 2 单位。']);
  assert.deepEqual(clientModule.modelMetadataLines(result.items[0]), ['目录状态：暂不可用', '对话配置：未知；分析配置：未知', '输出上限：未知', '当前模型暂不可调用。']);
});

test('an unavailable model with retained metadata is marked unavailable while preserving its configuration', () => {
  const model = { id: 'model-a', displayName: '甲', description: '已保留描述', available: false, supportsChat: true, supportsAnalysis: false, maxOutputTokens: 1024, isDefault: false, freeAllowed: false, freeDailyLimit: 8, freeUsed: 3, freeRemaining: 5, benefits: [{ benefitId: 'benefit-1', unitsRequired: 2, remainingUnits: 4 }] };
  assert.deepEqual(clientModule.modelMetadataLines(model), ['目录状态：暂不可用', '对话配置：支持；分析配置：不支持', '输出上限：1024 Token', '当前模型暂不可调用。']);
  assert.deepEqual(clientModule.modelQuotaLines(model), ['此模型不包含免费额度。', '权益 benefit-1：剩余 4 单位，每次需 2 单位。']);
});

test('a missing or non-boolean availability flag cannot become an available model', async () => {
  const secure = store();
  const model = { id: 'model-a', displayName: '甲', description: '', supportsChat: true, supportsAnalysis: false, maxOutputTokens: 10, isDefault: true, freeAllowed: true, freeDailyLimit: 1, freeUsed: 0, freeRemaining: 1, benefits: [] };
  let payload = model;
  const fetch = async url => url.endsWith('/login') ? response(tokens('refresh-old')) : response({ items: [payload], nextCursor: null });
  const client = new UserClient({ baseUrl: 'https://api.example.test', secure, fetch, randomKey: () => 'key' });
  await client.login('a@example.test', 'password');
  await assert.rejects(client.models(), { code: 'INVALID_RESPONSE' });
  payload = { ...model, available: 'true' };
  await assert.rejects(client.models(), { code: 'INVALID_RESPONSE' });
});

test('available models retain their true and false metadata without marking unknown fields as supported', () => {
  const model = { id: 'model-a', displayName: '甲', description: '', available: true, supportsChat: true, supportsAnalysis: false, maxOutputTokens: 10, isDefault: true, freeAllowed: true, freeDailyLimit: 1, freeUsed: 0, freeRemaining: 1, benefits: [] };
  assert.deepEqual(clientModule.modelMetadataLines(model), ['目录状态：可用', '对话配置：支持；分析配置：不支持', '输出上限：10 Token']);
});
