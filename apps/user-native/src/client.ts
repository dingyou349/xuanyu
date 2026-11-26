export interface SecureStorage {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}
export interface User { id: string; email: string; displayName: string; role: string; status: string }
interface Session { accessToken: string; refreshToken: string; expiresIn: number; user: User }
export interface AiRule { dailyUnits: number; modelUnits: Record<string, number> }
export type ProductType = 'MEMBERSHIP' | 'AI_ONLY';
export interface Product {
  id: string; name: string; description: string; amountFen: number; durationDays: number;
  enabled: boolean; productType: ProductType; ruleVersion: number | null; aiRule: AiRule | null;
}
export interface Order {
  id: string; productId: string; productName: string; amountFen: number; status: 'PENDING' | 'PAID' | 'CLOSED' | 'REFUNDED';
  createdAt: string; durationDays: number; productType: ProductType; ruleVersion: number | null; aiRule: AiRule | null;
}
export interface Benefit {
  id: string; productId: string; productName: string; source: 'PURCHASE' | 'MANUAL'; orderId: string | null; grantId: string | null;
  productType: ProductType; ruleVersion: number | null; aiRule: AiRule; startsAt: string; expiresAt: string;
  status: 'ACTIVE' | 'SCHEDULED' | 'EXPIRED' | 'REVOKED';
}
export interface PendingOrder { productId: string; idempotencyKey: string }
export interface UsageItem {
  id: string; operation: string; modelId: string; routeId: string; providerId: string | null; providerName: string | null; benefitId: string | null;
  quotaDay: string; units: number | null; state: 'RESERVED' | 'DISPATCHED' | 'SETTLED' | 'RELEASED' | 'UNKNOWN'; createdAt: string;
  inputTokens: number | null; outputTokens: number | null; cachedInputTokens: number | null; usageSource: string | null;
  estimatedCost: string | null; currency: string | null; errorCategory: string | null;
}
export interface UsagePage { items: UsageItem[]; nextCursor: string | null }
export interface ModelBenefit { benefitId: string; unitsRequired: number; remainingUnits: number }
export interface PlatformModel {
  id: string; displayName: string; description: string; available: boolean; supportsChat: boolean | null; supportsAnalysis: boolean | null;
  maxOutputTokens: number | null; isDefault: boolean; freeAllowed: boolean; freeDailyLimit: number; freeUsed: number;
  freeRemaining: number; benefits: ModelBenefit[];
}
export interface ModelPage { items: PlatformModel[]; nextCursor: string | null }
interface Options { baseUrl: string; secure: SecureStorage; fetch?: typeof globalThis.fetch; randomKey: () => string }

export class ClientError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status = 0) { super(message); this.name = 'ClientError'; this.code = code; this.status = status; }
}
const credentialKey = 'horosa.user.credential';
const messageFor = (code: string): string => ({
  UNAUTHORIZED: '会话已失效，请重新登录。', AI_NOT_CONFIGURED: 'AI 套餐服务尚未启用或配置不完整。',
  AI_MODEL_CATALOG_UNAVAILABLE: '模型目录暂不可用，请稍后再试。',
  PAYMENT_NOT_CONFIGURED: '支付服务尚未配置。', PAYMENT_PROVIDER_UNAVAILABLE: '支付服务暂时不可用。',
  MEMBERSHIP_DATA_INCOMPLETE: '权益数据不完整，请联系管理员。', NOT_FOUND: '所请求的内容不存在或已下架。',
  INVALID_INPUT: '提交内容无效，请检查后重试。', CONFLICT: '当前操作与已有记录冲突，请核对订单。',
  ORDER_NOT_PAYABLE: '此订单当前不可支付。',
} as Record<string, string>)[code] ?? '服务暂时无法完成请求，请稍后再试。';
const sessionChanged = () => new ClientError('SESSION_CHANGED', '账号已变化，请重新登录后再操作。');
const storageFailed = () => new ClientError('STORAGE_FAILED', '安全存储不可用；请检查设备后重新登录。');
const badResponse = () => new ClientError('INVALID_RESPONSE', '服务返回的数据不完整或格式无效。');
function object(value: unknown): value is Record<string, unknown> { return !!value && typeof value === 'object' && !Array.isArray(value); }
function validUser(value: unknown): value is User {
  return object(value) && ['id', 'email', 'displayName', 'role', 'status'].every(key => typeof value[key] === 'string')
    && /^[A-Za-z0-9_-]{1,128}$/.test(value.id as string);
}
function validSession(value: unknown): value is Session {
  return object(value) && typeof value.accessToken === 'string' && !!value.accessToken && typeof value.refreshToken === 'string' && !!value.refreshToken
    && typeof value.expiresIn === 'number' && Number.isFinite(value.expiresIn) && value.expiresIn > 0 && validUser(value.user);
}
function validRule(value: unknown): value is AiRule | null {
  if (value === null) return true;
  return object(value) && Number.isSafeInteger(value.dailyUnits) && Number(value.dailyUnits) > 0 && object(value.modelUnits)
    && Object.keys(value.modelUnits).length > 0 && Object.values(value.modelUnits).every(cost => Number.isSafeInteger(cost) && Number(cost) > 0);
}
function validSnapshot(value: Record<string, unknown>): boolean {
  return (value.productType === 'MEMBERSHIP' || value.productType === 'AI_ONLY')
    && (value.ruleVersion === null || (Number.isSafeInteger(value.ruleVersion) && Number(value.ruleVersion) > 0))
    && validRule(value.aiRule);
}
function validProduct(value: unknown): value is Product {
  return object(value) && typeof value.id === 'string' && typeof value.name === 'string' && typeof value.description === 'string'
    && Number.isSafeInteger(value.amountFen) && Number(value.amountFen) >= 0 && Number.isSafeInteger(value.durationDays) && Number(value.durationDays) > 0
    && typeof value.enabled === 'boolean' && validSnapshot(value);
}
function validOrder(value: unknown): value is Order {
  return object(value) && typeof value.id === 'string' && !!value.id && typeof value.productId === 'string' && typeof value.productName === 'string'
    && Number.isSafeInteger(value.amountFen) && Number(value.amountFen) >= 0 && Number.isSafeInteger(value.durationDays) && Number(value.durationDays) > 0
    && typeof value.createdAt === 'string' && ['PENDING', 'PAID', 'CLOSED', 'REFUNDED'].includes(String(value.status)) && validSnapshot(value);
}
function validBenefit(value: unknown): value is Benefit {
  return object(value) && typeof value.id === 'string' && typeof value.productId === 'string' && typeof value.productName === 'string'
    && ['PURCHASE', 'MANUAL'].includes(String(value.source)) && (value.orderId === null || typeof value.orderId === 'string')
    && (value.grantId === null || typeof value.grantId === 'string') && typeof value.startsAt === 'string' && typeof value.expiresAt === 'string'
    && ['ACTIVE', 'SCHEDULED', 'EXPIRED', 'REVOKED'].includes(String(value.status)) && validSnapshot(value) && value.aiRule !== null;
}
function validPending(value: unknown): value is PendingOrder {
  return object(value) && typeof value.productId === 'string' && !!value.productId && typeof value.idempotencyKey === 'string'
    && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,199}$/.test(value.idempotencyKey);
}
function validUsage(value: unknown): value is UsageItem {
  if (!object(value)) return false;
  const strings = ['id', 'operation', 'modelId', 'routeId', 'quotaDay', 'createdAt'];
  const nullableStrings = ['providerId', 'providerName', 'benefitId', 'usageSource', 'estimatedCost', 'currency', 'errorCategory'];
  const nullableNumbers = ['units', 'inputTokens', 'outputTokens', 'cachedInputTokens'];
  return strings.every(key => typeof value[key] === 'string')
    && nullableStrings.every(key => value[key] === null || typeof value[key] === 'string')
    && nullableNumbers.every(key => value[key] === null || (Number.isSafeInteger(value[key]) && Number(value[key]) >= 0))
    && ['RESERVED', 'DISPATCHED', 'SETTLED', 'RELEASED', 'UNKNOWN'].includes(String(value.state));
}
function validModel(value: unknown): value is PlatformModel {
  if (!object(value)) return false;
  const strings = ['id', 'displayName', 'description'];
  const flags = ['available', 'isDefault', 'freeAllowed'];
  const capabilities = ['supportsChat', 'supportsAnalysis'];
  const numbers = ['freeDailyLimit', 'freeUsed', 'freeRemaining'];
  return strings.every(key => typeof value[key] === 'string') && typeof value.id === 'string' && value.id.length > 0
    && flags.every(key => typeof value[key] === 'boolean')
    && capabilities.every(key => value[key] === null || typeof value[key] === 'boolean')
    && (value.maxOutputTokens === null || (Number.isSafeInteger(value.maxOutputTokens) && Number(value.maxOutputTokens) >= 0))
    && numbers.every(key => Number.isSafeInteger(value[key]) && Number(value[key]) >= 0)
    && Array.isArray(value.benefits) && value.benefits.every(benefit => object(benefit)
      && typeof benefit.benefitId === 'string' && benefit.benefitId.length > 0
      && Number.isSafeInteger(benefit.unitsRequired) && Number(benefit.unitsRequired) > 0
      && Number.isSafeInteger(benefit.remainingUnits) && Number(benefit.remainingUnits) >= 0);
}

/** Capability flags describe the stored model configuration, not a dispatch permission. */
export function modelMetadataLines(model: PlatformModel): string[] {
  const capability = (value: boolean | null) => value === null ? '未知' : value ? '支持' : '不支持';
  return [
    model.available ? '目录状态：可用' : '目录状态：暂不可用',
    `对话配置：${capability(model.supportsChat)}；分析配置：${capability(model.supportsAnalysis)}`,
    model.maxOutputTokens === null ? '输出上限：未知' : `输出上限：${model.maxOutputTokens} Token`,
    ...(!model.available ? ['当前模型暂不可调用。'] : []),
  ];
}

/** Do not expose the account-wide free pool as available to an ineligible model. */
export function modelQuotaLines(model: PlatformModel): string[] {
  const free = model.freeAllowed
    ? `免费共享额度：剩余 ${model.freeRemaining} / ${model.freeDailyLimit} 次，已用 ${model.freeUsed} 次。`
    : '此模型不包含免费额度。';
  return [free, ...model.benefits.map(benefit => `权益 ${benefit.benefitId}：剩余 ${benefit.remainingUnits} 单位，每次需 ${benefit.unitsRequired} 单位。`)];
}
function validModelCursor(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 255 && (value === '' || (value.trim() === value && !/[\x00-\x1f\x7f]/.test(value)));
}
export function appendModelPage(current: PlatformModel[], after: string, page: ModelPage): PlatformModel[] {
  if (page.nextCursor === after) throw badResponse();
  const ids = new Set(current.map(model => model.id));
  for (const model of page.items) {
    if (ids.has(model.id)) throw badResponse();
    ids.add(model.id);
  }
  return [...current, ...page.items];
}
function arrayOf<T>(value: unknown, validate: (entry: unknown) => entry is T): T[] {
  if (!Array.isArray(value) || !value.every(validate)) throw badResponse();
  return value;
}

/** Validate the restricted origin format without relying on React Native's partial URL polyfill. */
export function normalizeApiOrigin(input: string): string {
  const match = /^(https?):\/\/([a-z0-9.-]+)(?::([0-9]{1,5}))?\/?$/i.exec(input);
  if (!match) throw new Error('API 地址须为不含凭据、路径、查询或片段的 HTTP(S) 域名或 IPv4 源。');
  const protocol = match[1].toLowerCase();
  const host = match[2].toLowerCase();
  const port = match[3] === undefined ? null : Number(match[3]);
  if (host.length > 253 || host.split('.').some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
      || (port !== null && (port < 1 || port > 65535))) throw new Error('API 地址无效。');
  if (/^[0-9.]+$/.test(host)) {
    const octets = host.split('.');
    if (octets.length !== 4 || octets.some(octet => (octet.length > 1 && octet.startsWith('0')) || Number(octet) > 255)) throw new Error('API IPv4 地址无效。');
  }
  const suffix = port === null || (protocol === 'https' && port === 443) || (protocol === 'http' && port === 80) ? '' : `:${port}`;
  return `${protocol}://${host}${suffix}`;
}

/** Native client: one account, secure refresh credential, and no implicit retry of writes. */
export class UserClient {
  private baseUrl: string;
  private secure: SecureStorage;
  private fetcher: typeof globalThis.fetch;
  private randomKey: () => string;
  private session: Session | null = null;
  private generation = 0;
  private storageTail: Promise<void> = Promise.resolve();
  private refreshFlight: Promise<Session> | null = null;
  private orderBusy = false;

  constructor(options: Options) {
    this.baseUrl = normalizeApiOrigin(options.baseUrl);
    this.secure = options.secure;
    this.fetcher = options.fetch ?? globalThis.fetch.bind(globalThis);
    this.randomKey = options.randomKey;
  }
  getUser(): User | null { return this.session?.user ?? null; }
  private check(generation: number): void { if (generation !== this.generation) throw sessionChanged(); }
  private queue<T>(work: () => Promise<T>): Promise<T> {
    const result = this.storageTail.then(work, work);
    this.storageTail = result.then(() => undefined, () => undefined);
    return result;
  }
  private async read(key: string): Promise<string | null> {
    try { return await this.queue(() => this.secure.get(key)); } catch { throw storageFailed(); }
  }
  private async write(key: string, value: string, generation: number): Promise<void> {
    await this.queue(async () => {
      this.check(generation);
      try { await this.secure.set(key, value); } catch { throw storageFailed(); }
      this.check(generation);
    });
  }
  private async remove(key: string): Promise<void> {
    try { await this.queue(() => this.secure.remove(key)); } catch { throw storageFailed(); }
  }
  private async send(path: string, method: 'GET' | 'POST', body?: unknown, accessToken?: string): Promise<unknown> {
    let response: Response;
    try {
      response = await this.fetcher(`${this.baseUrl}${path}`, {
        method, headers: { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch { throw new ClientError('NETWORK_ERROR', '无法连接服务，请检查网络。'); }
    let payload: unknown;
    try { payload = await response.json(); } catch { if (response.ok) throw badResponse(); }
    if (!response.ok) {
      const code = object(payload) && typeof payload.code === 'string' ? payload.code : 'SERVER_ERROR';
      throw new ClientError(code, messageFor(code), response.status);
    }
    return payload;
  }
  private async commit(value: unknown, generation: number, expectedUser?: string): Promise<Session> {
    this.check(generation);
    if (!validSession(value)) throw badResponse();
    if (expectedUser && value.user.id !== expectedUser) throw sessionChanged();
    try {
      await this.write(credentialKey, JSON.stringify({ origin: this.baseUrl, userId: value.user.id, refreshToken: value.refreshToken }), generation);
    } catch (error) {
      if (generation === this.generation) { this.session = null; try { await this.remove(credentialKey); } catch { /* Report original storage failure. */ } }
      throw error;
    }
    this.check(generation);
    this.session = value;
    return value;
  }
  async login(email: string, password: string): Promise<{ user: User }> {
    const generation = ++this.generation;
    this.session = null;
    this.refreshFlight = null;
    await this.remove(credentialKey);
    this.check(generation);
    const result = await this.send('/api/v1/auth/login', 'POST', { email: email.trim(), password });
    const session = await this.commit(result, generation);
    return { user: session.user };
  }
  async restore(): Promise<{ user: User } | null> {
    const generation = ++this.generation;
    this.session = null;
    this.refreshFlight = null;
    const stored = await this.read(credentialKey);
    this.check(generation);
    if (!stored) return null;
    let value: unknown;
    try { value = JSON.parse(stored); } catch { throw storageFailed(); }
    if (!object(value) || typeof value.userId !== 'string' || typeof value.refreshToken !== 'string' || !value.refreshToken) throw storageFailed();
    if (value.origin !== this.baseUrl) throw new ClientError('SESSION_ORIGIN_CHANGED', '业务服务地址已改变，请重新登录。');
    try {
      const result = await this.send('/api/v1/auth/refresh', 'POST', { refreshToken: value.refreshToken });
      const session = await this.commit(result, generation, value.userId);
      return { user: session.user };
    } catch (error) {
      if (generation === this.generation) { this.session = null; await this.remove(credentialKey); }
      if (error instanceof ClientError && error.code === 'NETWORK_ERROR') throw new ClientError('REFRESH_UNKNOWN', '会话恢复结果未知，请重新登录。');
      throw error;
    }
  }
  private async refresh(generation: number, previous: Session): Promise<Session> {
    if (this.refreshFlight) return this.refreshFlight;
    const work = (async () => {
      try {
        const result = await this.send('/api/v1/auth/refresh', 'POST', { refreshToken: previous.refreshToken });
        return await this.commit(result, generation, previous.user.id);
      } catch (error) {
        if (generation === this.generation) { this.session = null; await this.remove(credentialKey); }
        if (error instanceof ClientError && error.code === 'NETWORK_ERROR') throw new ClientError('REFRESH_UNKNOWN', '会话恢复结果未知，请重新登录。');
        throw error;
      }
    })();
    this.refreshFlight = work;
    try { return await work; } finally { if (this.refreshFlight === work) this.refreshFlight = null; }
  }
  private async request(path: string, method: 'GET' | 'POST', body?: unknown): Promise<unknown> {
    const generation = this.generation;
    const original = this.session;
    if (!original) throw new ClientError('UNAUTHORIZED', messageFor('UNAUTHORIZED'), 401);
    try {
      const value = await this.send(path, method, body, original.accessToken);
      this.check(generation);
      return value;
    } catch (error) {
      this.check(generation);
      // Only a read is replayed after explicit 401; writes require a user action.
      if (method !== 'GET' || !(error instanceof ClientError) || error.status !== 401) throw error;
      const refreshed = this.session?.accessToken !== original.accessToken ? this.session : await this.refresh(generation, original);
      if (!refreshed || refreshed.user.id !== original.user.id) throw sessionChanged();
      const value = await this.send(path, method, undefined, refreshed.accessToken);
      this.check(generation);
      return value;
    }
  }
  async logout(): Promise<void> {
    const original = this.session;
    ++this.generation;
    this.session = null;
    this.refreshFlight = null;
    let storageError: unknown;
    try { await this.remove(credentialKey); } catch (error) { storageError = error; }
    let remoteError = false;
    if (original) { try { await this.send('/api/v1/auth/logout', 'POST', undefined, original.accessToken); } catch { remoteError = true; } }
    if (storageError) throw storageError;
    if (remoteError) throw new ClientError('LOGOUT_UNKNOWN', '本机凭据已删除，但服务端退出未确认。');
  }
  async products(): Promise<Product[]> { return arrayOf(await this.request('/api/v2/products', 'GET'), validProduct); }
  async orders(): Promise<Order[]> { return arrayOf(await this.request('/api/v2/orders', 'GET'), validOrder); }
  async benefits(): Promise<Benefit[]> { return arrayOf(await this.request('/api/v2/me/ai-benefits', 'GET'), validBenefit); }
  async models(after?: string | null): Promise<ModelPage> {
    if (after != null && !validModelCursor(after)) throw new ClientError('INVALID_INPUT', messageFor('INVALID_INPUT'), 400);
    const suffix = after ? `&after=${encodeURIComponent(after)}` : '';
    const value = await this.request(`/api/v2/ai/models?limit=50${suffix}`, 'GET');
    if (!object(value) || (value.nextCursor !== null && (!validModelCursor(value.nextCursor) || value.nextCursor === ''))) throw badResponse();
    const items = arrayOf(value.items, validModel);
    if (new Set(items.map(item => item.id)).size !== items.length) throw badResponse();
    return { items, nextCursor: value.nextCursor as string | null };
  }
  async usage(after?: string | null): Promise<UsagePage> {
    const suffix = after ? `&after=${encodeURIComponent(after)}` : '';
    const value = await this.request(`/api/v2/me/ai-usage?limit=50${suffix}`, 'GET');
    if (!object(value) || (value.nextCursor !== null && typeof value.nextCursor !== 'string')) throw badResponse();
    return { items: arrayOf(value.items, validUsage), nextCursor: value.nextCursor as string | null };
  }
  async syncOrder(id: string): Promise<Order> {
    try {
      const value = await this.request(`/api/v2/orders/${encodeURIComponent(id)}/sync`, 'POST');
      if (!validOrder(value)) throw badResponse();
      return value;
    } catch (error) {
      if (error instanceof ClientError && (error.status === 0 || error.status >= 500)) {
        if (error.code === 'PAYMENT_NOT_CONFIGURED') throw error;
        throw new ClientError('SYNC_UNKNOWN', '支付核对结果未知，请刷新订单查看实际状态。');
      }
      throw error;
    }
  }
  private pendingKey(userId: string): string {
    // Origins are ASCII after URL normalization; hex is accepted by SecureStore keys.
    const originKey = [...this.baseUrl].map(character => character.charCodeAt(0).toString(16).padStart(2, '0')).join('');
    return `horosa.user.pending.${originKey}.${userId}`;
  }
  async pendingOrder(): Promise<PendingOrder | null> {
    const generation = this.generation;
    const user = this.session?.user;
    if (!user) throw new ClientError('UNAUTHORIZED', messageFor('UNAUTHORIZED'), 401);
    const saved = await this.read(this.pendingKey(user.id));
    this.check(generation);
    if (!saved) return null;
    let value: unknown;
    try { value = JSON.parse(saved); } catch { throw storageFailed(); }
    if (!validPending(value)) throw storageFailed();
    return value;
  }
  async createOrder(productId: string): Promise<Order> {
    if (this.orderBusy) throw new ClientError('ORDER_PENDING', '已有订单请求正在处理。');
    this.orderBusy = true;
    try {
      const generation = this.generation;
      const user = this.session?.user;
      if (!user) throw new ClientError('UNAUTHORIZED', messageFor('UNAUTHORIZED'), 401);
      if (await this.pendingOrder()) throw new ClientError('ORDER_PENDING', '请先核对上一次订单请求。');
      const pending = { productId, idempotencyKey: this.randomKey() };
      if (!validPending(pending)) throw new ClientError('INVALID_INPUT', messageFor('INVALID_INPUT'));
      await this.write(this.pendingKey(user.id), JSON.stringify(pending), generation);
      return await this.submitOrder(pending, user.id, generation, false);
    } finally { this.orderBusy = false; }
  }
  async recoverOrder(): Promise<Order> {
    if (this.orderBusy) throw new ClientError('ORDER_PENDING', '已有订单请求正在处理。');
    this.orderBusy = true;
    try {
      const generation = this.generation;
      const user = this.session?.user;
      if (!user) throw new ClientError('UNAUTHORIZED', messageFor('UNAUTHORIZED'), 401);
      const pending = await this.pendingOrder();
      if (!pending) throw new ClientError('NO_PENDING_ORDER', '没有待核对的订单请求。');
      return await this.submitOrder(pending, user.id, generation, true);
    } finally { this.orderBusy = false; }
  }
  private async submitOrder(pending: PendingOrder, userId: string, generation: number, recovering: boolean): Promise<Order> {
    let value: unknown;
    try {
      value = await this.request('/api/v2/orders', 'POST', pending);
      if (!validOrder(value)) throw badResponse();
    } catch (error) {
      this.check(generation);
      if (!recovering && error instanceof ClientError && [400, 401, 403, 404].includes(error.status)) {
        await this.remove(this.pendingKey(userId));
        throw error;
      }
      throw new ClientError('ORDER_UNKNOWN', '订单结果尚未确认。请核对订单，或使用同一请求恢复；不要重复创建。');
    }
    this.check(generation);
    await this.remove(this.pendingKey(userId));
    this.check(generation);
    return value;
  }
}

export function productTypeLabel(type: string): string { return type === 'AI_ONLY' ? '独立 AI 套餐' : type === 'MEMBERSHIP' ? '会员套餐' : '未知套餐类型'; }
export function nativePaymentAvailability(): { available: boolean; message: string } {
  return { available: false, message: '原生支付尚未接入，当前不可用。订单状态以服务端为准。' };
}
