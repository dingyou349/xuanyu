import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, View, useColorScheme } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { createClient } from './native-client';
import { appendModelPage, modelMetadataLines, modelQuotaLines, nativePaymentAvailability, productTypeLabel, type AiRule, type Benefit, type Order, type PendingOrder, type PlatformModel, type Product, type UsageItem, type User, type UserClient } from './client';
import { Button, Card, FieldInput, Label, Notice, ink, paper, type Palette } from './ui';

type Page = 'plans' | 'orders' | 'ai' | 'account';
const pages: { id: Page; label: string }[] = [{ id: 'plans', label: '套餐' }, { id: 'orders', label: '订单' }, { id: 'ai', label: 'AI 权益' }, { id: 'account', label: '账户' }];
const statusText: Record<string, string> = { PENDING: '待支付', PAID: '已支付', CLOSED: '已关闭', REFUNDED: '已退款', ACTIVE: '生效中', SCHEDULED: '待生效', EXPIRED: '已到期', REVOKED: '已撤销' };
const usageStatus: Record<UsageItem['state'], string> = { RESERVED: '已预留', DISPATCHED: '已发送', SETTLED: '已结算', RELEASED: '已释放', UNKNOWN: '结果未知' };
const problem = (error: unknown): string => error instanceof Error ? error.message : '操作未完成，请稍后重试。';
const amount = (fen: number): string => `¥${(fen / 100).toFixed(2)}`;
const time = (value: string): string => `${value}（服务端时间）`;

function Rule({ rule, colors }: { rule: AiRule | null; colors: Palette }) {
  if (!rule) return <Label colors={colors} muted size={13}>此套餐未附带 AI 权益。</Label>;
  return <View style={{ gap: 3 }}><Label colors={colors} size={13}>套餐规则：每天 {rule.dailyUnits} 单位</Label>{Object.entries(rule.modelUnits).map(([name, units]) => <Label key={name} colors={colors} muted size={13}>{name}：每次 {units} 单位</Label>)}<Label colors={colors} muted size={13}>以上为规则快照，并非当前剩余额度。</Label></View>;
}
function Login({ client, colors, error, onLogin }: { client: UserClient; colors: Palette; error: string; onLogin: (user: User) => void }) {
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [busy, setBusy] = useState(false); const [message, setMessage] = useState(error);
  const submit = async () => {
    if (busy || !email.trim() || !password) return;
    setBusy(true); setMessage('');
    try { const result = await client.login(email, password); setPassword(''); onLogin(result.user); }
    catch (err) { setPassword(''); setMessage(problem(err)); }
    finally { setBusy(false); }
  };
  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 22, gap: 16 }}>
    <Label colors={colors} size={26} strong>Horosa 用户</Label><Label colors={colors} muted>登录现有 Horosa 账号以查看套餐、订单与 AI 权益。</Label>
    <Card colors={colors}><Label colors={colors} strong>邮箱</Label><FieldInput colors={colors} accessibilityLabel="邮箱" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" value={email} onChangeText={setEmail} editable={!busy} />
      <Label colors={colors} strong>密码</Label><FieldInput colors={colors} accessibilityLabel="密码" secureTextEntry value={password} onChangeText={setPassword} editable={!busy} onSubmitEditing={submit} />
      {message ? <Notice colors={colors} title="登录未完成" detail={message} danger /> : null}<Button colors={colors} primary disabled={busy || !email.trim() || !password} onPress={submit}>{busy ? '正在登录…' : '登录'}</Button>
    </Card><Label colors={colors} muted size={13}>此应用只包含当前已接入的账户和套餐功能。</Label>
  </ScrollView></KeyboardAvoidingView>;
}
function ResourceMessage({ loading, error, empty, colors, retry, emptyTitle = '暂无记录' }: { loading: boolean; error: string; empty: boolean; colors: Palette; retry: () => void; emptyTitle?: string }) {
  if (loading) return <Notice colors={colors} title="正在读取…" />;
  if (error) return <View style={{ gap: 10 }}><Notice colors={colors} title="读取未完成" detail={error} danger /><Button colors={colors} onPress={retry}>重新读取</Button></View>;
  if (empty) return <Notice colors={colors} title={emptyTitle} />;
  return null;
}
function Workspace({ client, user, colors, onLogout }: { client: UserClient; user: User; colors: Palette; onLogout: () => Promise<void> }) {
  const [page, setPage] = useState<Page>('plans'); const [products, setProducts] = useState<Product[]>([]); const [orders, setOrders] = useState<Order[]>([]); const [benefits, setBenefits] = useState<Benefit[]>([]);
  const [usage, setUsage] = useState<UsageItem[]>([]); const [nextCursor, setNextCursor] = useState<string | null>(null); const [usageBusy, setUsageBusy] = useState(false); const [usageMoreError, setUsageMoreError] = useState(''); const refreshEpoch = useRef(0);
  const [models, setModels] = useState<PlatformModel[]>([]); const [modelCursor, setModelCursor] = useState<string | null>(null); const [modelsBusy, setModelsBusy] = useState(false); const [modelsMoreError, setModelsMoreError] = useState(''); const modelsFlight = useRef(false);
  const [pending, setPending] = useState<PendingOrder | null>(null); const [loading, setLoading] = useState(false); const [errors, setErrors] = useState({ products: '', orders: '', benefits: '', pending: '', usage: '', models: '' });
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState('');
  const refresh = useCallback(async () => {
    const epoch = ++refreshEpoch.current;
    setLoading(true);
    setUsageMoreError(''); setModelsMoreError('');
    const results = await Promise.allSettled([client.products(), client.orders(), client.benefits(), client.pendingOrder(), client.usage(), client.models()] as const);
    if (epoch !== refreshEpoch.current) return;
    const [p, o, b, pendingResult, usageResult, modelResult] = results;
    if (p.status === 'fulfilled') setProducts(p.value); else setProducts([]);
    if (o.status === 'fulfilled') setOrders(o.value); else setOrders([]);
    if (b.status === 'fulfilled') setBenefits(b.value); else setBenefits([]);
    if (pendingResult.status === 'fulfilled') setPending(pendingResult.value);
    if (usageResult.status === 'fulfilled') { setUsage(usageResult.value.items); setNextCursor(usageResult.value.nextCursor); } else { setUsage([]); setNextCursor(null); }
    if (modelResult.status === 'fulfilled') { setModels(modelResult.value.items); setModelCursor(modelResult.value.nextCursor); } else { setModels([]); setModelCursor(null); }
    setErrors({ products: p.status === 'rejected' ? problem(p.reason) : '', orders: o.status === 'rejected' ? problem(o.reason) : '', benefits: b.status === 'rejected' ? problem(b.reason) : '', pending: pendingResult.status === 'rejected' ? problem(pendingResult.reason) : '', usage: usageResult.status === 'rejected' ? problem(usageResult.reason) : '', models: modelResult.status === 'rejected' ? problem(modelResult.reason) : '' });
    setLoading(false);
  }, [client]);
  useEffect(() => { void refresh(); }, [refresh]);
  const moreUsage = async () => {
    if (!nextCursor || usageBusy || loading) return;
    const epoch = refreshEpoch.current;
    setUsageBusy(true); setUsageMoreError('');
    try { const next = await client.usage(nextCursor); if (epoch === refreshEpoch.current) { setUsage(current => [...current, ...next.items]); setNextCursor(next.nextCursor); } }
    catch (err) { if (epoch === refreshEpoch.current) setUsageMoreError(problem(err)); }
    finally { setUsageBusy(false); }
  };
  const moreModels = async () => {
    if (!modelCursor || modelsBusy || modelsFlight.current || loading) return;
    const epoch = refreshEpoch.current;
    modelsFlight.current = true; setModelsBusy(true); setModelsMoreError('');
    try {
      const next = await client.models(modelCursor);
      if (epoch === refreshEpoch.current) {
        setModels(appendModelPage(models, modelCursor, next)); setModelCursor(next.nextCursor);
      }
    } catch (err) { if (epoch === refreshEpoch.current) setModelsMoreError(problem(err)); }
    finally { modelsFlight.current = false; setModelsBusy(false); }
  };
  const act = async (action: () => Promise<unknown>, success: string) => {
    if (busy) return; setBusy(true); setMessage('');
    try { await action(); setMessage(success); } catch (err) { setMessage(problem(err)); }
    finally { await refresh(); setBusy(false); }
  };
  const buy = (product: Product) => Alert.alert('创建待支付订单', `${product.name}\n${productTypeLabel(product.productType)} · ${amount(product.amountFen)} · ${product.durationDays} 天\n\n原生支付尚未接入，创建后订单将等待支付。`, [
    { text: '取消', style: 'cancel' }, { text: '创建订单', onPress: () => { void act(() => client.createOrder(product.id), '订单已创建，请在订单中核对状态。'); } },
  ]);
  return <View style={{ flex: 1 }}><View style={{ paddingHorizontal: 18, paddingTop: 14, paddingBottom: 10, borderBottomWidth: 1, borderColor: colors.border }}><Label colors={colors} size={21} strong>Horosa 用户</Label><Label colors={colors} muted size={13}>{user.displayName || user.email}</Label></View>
    <View style={{ flexDirection: 'row', padding: 8, gap: 4, borderBottomWidth: 1, borderColor: colors.border }}>{pages.map(item => <View style={{ flex: 1 }} key={item.id}><Button colors={colors} selected={page === item.id} onPress={() => setPage(item.id)}>{item.label}</Button></View>)}</View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 14 }}>
      {message ? <Notice colors={colors} title="操作状态" detail={message} /> : null}
      {pending || errors.pending ? <Card colors={colors}><Notice colors={colors} title={pending ? '订单结果待核对' : '无法读取待核对请求'} detail={pending ? `套餐 ID：${pending.productId}\n请求标识：${pending.idempotencyKey}\n请先查看订单，再使用原请求核对；不会自动重复创建。` : errors.pending} danger />{pending ? <Button colors={colors} disabled={busy} onPress={() => { void act(() => client.recoverOrder(), '已核对原订单请求。'); }}>核对原请求</Button> : null}</Card> : null}
      {page === 'plans' ? <><Label colors={colors} size={20} strong>套餐</Label><Label colors={colors} muted size={13}>价格、期限和规则来自业务服务。新订单会保存当时规则。</Label><ResourceMessage loading={loading} error={errors.products} empty={!products.length} colors={colors} retry={() => { void refresh(); }} />{!loading && !errors.products ? products.map(product => <Card key={product.id} colors={colors}><Label colors={colors} strong size={17}>{product.name}</Label><Label colors={colors} size={13}>{productTypeLabel(product.productType)} · {amount(product.amountFen)} · {product.durationDays} 天</Label>{product.description ? <Label colors={colors} muted size={13}>{product.description}</Label> : null}<Rule rule={product.aiRule} colors={colors} /><Button colors={colors} primary disabled={busy || !!pending || !!errors.pending || !product.enabled} onPress={() => buy(product)}>创建待支付订单</Button></Card>) : null}</> : null}
      {page === 'orders' ? <><Label colors={colors} size={20} strong>订单</Label><Notice colors={colors} title="原生支付不可用" detail={`${nativePaymentAvailability().message} 当前订单接口未提供退款处理中状态。`} /><ResourceMessage loading={loading} error={errors.orders} empty={!orders.length} colors={colors} retry={() => { void refresh(); }} />{!loading && !errors.orders ? orders.map(order => <Card key={order.id} colors={colors}><Label colors={colors} strong>{order.productName}</Label><Label colors={colors} size={13}>{productTypeLabel(order.productType)} · {amount(order.amountFen)} · {statusText[order.status] ?? order.status}</Label><Label colors={colors} muted size={13}>订单 {order.id}\n创建 {time(order.createdAt)}</Label><Rule rule={order.aiRule} colors={colors} />{order.status === 'PENDING' ? <Button colors={colors} disabled={busy} onPress={() => { void act(() => client.syncOrder(order.id), '已从支付服务核对订单状态。'); }}>核对支付状态</Button> : null}</Card>) : null}</> : null}
      {page === 'ai' ? <><Label colors={colors} size={20} strong>AI 权益与用量</Label><Notice colors={colors} title="对话和分析暂不可发起" detail="模型及额度为服务端读取时的快照；实际请求由服务端再次校验。此接口未提供重置时间。" /><Label colors={colors} strong>模型与额度</Label><ResourceMessage loading={loading} error={errors.models} empty={!models.length} emptyTitle="目录暂无模型" colors={colors} retry={() => { void refresh(); }} />{!loading && !errors.models ? models.map(model => <ModelCard key={model.id} model={model} colors={colors} />) : null}{modelsMoreError ? <Notice colors={colors} title="读取更多模型未完成" detail={modelsMoreError} danger /> : null}{!loading && !errors.models && modelCursor ? <Button colors={colors} disabled={modelsBusy} onPress={() => { void moreModels(); }}>{modelsBusy ? '正在读取…' : '读取更多模型'}</Button> : null}<Label colors={colors} strong>已购或获赠 AI 权益</Label><ResourceMessage loading={loading} error={errors.benefits} empty={!benefits.length} colors={colors} retry={() => { void refresh(); }} />{!loading && !errors.benefits ? benefits.map(benefit => <BenefitCard key={benefit.id} benefit={benefit} colors={colors} />) : null}<Label colors={colors} strong>使用记录</Label><ResourceMessage loading={loading} error={errors.usage} empty={!usage.length} colors={colors} retry={() => { void refresh(); }} />{!loading && !errors.usage ? usage.map(item => <UsageCard key={item.id} item={item} colors={colors} />) : null}{usageMoreError ? <Notice colors={colors} title="读取更多未完成" detail={usageMoreError} danger /> : null}{!loading && !errors.usage && nextCursor ? <Button colors={colors} disabled={usageBusy} onPress={() => { void moreUsage(); }}>{usageBusy ? '正在读取…' : '读取更多记录'}</Button> : null}</> : null}
      {page === 'account' ? <><Label colors={colors} size={20} strong>账户</Label><Card colors={colors}><Label colors={colors} strong>{user.displayName || user.email}</Label><Label colors={colors} muted size={13}>{user.email}</Label><Button colors={colors} disabled={busy} onPress={() => { void onLogout(); }}>退出登录</Button></Card><Notice colors={colors} title="当前应用范围" detail="此独立原生应用目前只接入账户、套餐、订单、AI 模型目录、权益和用量；其他 Horosa 功能尚未迁移。" /></> : null}
    </ScrollView></View>;
}
function BenefitCard({ benefit, colors }: { benefit: Benefit; colors: Palette }) {
  return <Card colors={colors}><Label colors={colors} strong>{benefit.productName}</Label><Label colors={colors} size={13}>{productTypeLabel(benefit.productType)} · {statusText[benefit.status] ?? benefit.status} · {benefit.source === 'PURCHASE' ? '购买' : '人工授予'}</Label><Label colors={colors} muted size={13}>权益 ID：{benefit.id}\n生效：{time(benefit.startsAt)}\n到期：{time(benefit.expiresAt)}</Label><Rule rule={benefit.aiRule} colors={colors} /></Card>;
}
function ModelCard({ model, colors }: { model: PlatformModel; colors: Palette }) {
  return <Card colors={colors}><Label colors={colors} strong>{model.displayName}{model.isDefault ? ' · 默认配置' : ''}</Label><Label colors={colors} muted size={13}>模型 ID：{model.id}</Label>{modelMetadataLines(model).map((line, index) => <Label key={index} colors={colors} muted size={13}>{line}</Label>)}{model.description ? <Label colors={colors} size={13}>{model.description}</Label> : null}{modelQuotaLines(model).map((line, index) => <Label key={index} colors={colors} size={13}>{line}</Label>)}</Card>;
}
function UsageCard({ item, colors }: { item: UsageItem; colors: Palette }) {
  const count = (value: number | null) => value === null ? '未知' : String(value);
  return <Card colors={colors}><Label colors={colors} strong>{item.modelId} · {usageStatus[item.state]}</Label><Label colors={colors} size={13}>请求 {item.id}\n{time(item.createdAt)} · 额度日 {item.quotaDay}\n单位：{count(item.units)} · 提供方：{item.providerName ?? '未知'}</Label><Label colors={colors} muted size={13}>输入 Token：{count(item.inputTokens)} · 输出 Token：{count(item.outputTokens)} · 缓存输入 Token：{count(item.cachedInputTokens)}\n上游估算成本：{item.estimatedCost === null || item.currency === null ? '未知' : `${item.estimatedCost} ${item.currency}`}（非用户账单）</Label>{item.state === 'UNKNOWN' ? <Notice colors={colors} title="结果未确认" detail="请保留请求标识，系统不会自动重新发送。" danger /> : null}</Card>;
}
export default function App() {
  const scheme = useColorScheme(); const colors = scheme === 'dark' ? ink : paper;
  const configured = useMemo(() => { try { return { client: createClient(), error: '' }; } catch (err) { return { client: null, error: problem(err) }; } }, []);
  const [user, setUser] = useState<User | null>(null); const [ready, setReady] = useState(false); const [error, setError] = useState('');
  useEffect(() => { let active = true; if (!configured.client) { setReady(true); return; } void configured.client.restore().then(result => { if (active) setUser(result?.user ?? null); }).catch(err => { if (active) setError(problem(err)); }).finally(() => { if (active) setReady(true); }); return () => { active = false; }; }, [configured]);
  const logout = async () => { if (!configured.client) return; try { await configured.client.logout(); setError(''); } catch (err) { setError(problem(err)); } finally { setUser(null); } };
  return <SafeAreaProvider><StatusBar style={scheme === 'dark' ? 'light' : 'dark'} /><SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
    {!configured.client ? <View style={{ padding: 20 }}><Notice colors={colors} title="服务未配置" detail={configured.error} danger /></View> : !ready ? <View style={{ padding: 20 }}><Notice colors={colors} title="正在恢复会话" /></View> : user ? <Workspace key={user.id} client={configured.client} user={user} colors={colors} onLogout={logout} /> : <Login key={error} client={configured.client} colors={colors} error={error} onLogin={setUser} />}
  </SafeAreaView></SafeAreaProvider>;
}
