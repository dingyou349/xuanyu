import { Button as ShadcnButton } from "@/components/ui/button";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { api, apiV2, ApiError, applicationApiBase, getSession, getSessionGeneration, isSessionCurrent } from "./api";
import { bridgeCall, hasNative, trustedPaymentUrl } from "./bridge";
import type { Session, Product, Order } from "./types";
import { AiGatewayCatalog } from "./ai/AiGatewayCatalog";
import { readAiAdmissionMode } from "./ai/admissionMode";
import { newLocalId } from "./platform/localId";
import "./membership-redesign.css";
interface AiRule { dailyUnits: number; modelUnits: Record<string, number> }
interface Plan extends Product { productType?: 'MEMBERSHIP' | 'AI_ONLY'; aiRule?: AiRule | null; ruleVersion?: number | null }
interface PlanOrder extends Order { productType?: 'MEMBERSHIP' | 'AI_ONLY'; aiRule?: AiRule | null; apiVersion?: 'v1' | 'v2' }
interface AiBenefit extends MembershipRight { grantId: string | null; productType: 'MEMBERSHIP' | 'AI_ONLY'; ruleVersion: number; aiRule: AiRule }
interface AiUsage {
  id: string; operation: string; modelId: string; routeId: string; providerId: string | null;
  providerName: string | null; benefitId: string | null; quotaDay: string; units: number; state: string; createdAt: string;
  inputTokens: number | null; outputTokens: number | null; cachedInputTokens: number | null; usageSource: string | null;
  estimatedCost: string | null; currency: string | null; errorCategory: string | null;
}
interface AiUsagePage { items: AiUsage[]; nextCursor: string | null }
const usageState: Record<string,string> = {RESERVED:'已预留',DISPATCHED:'已发送',SETTLED:'已结算',RELEASED:'已释放',UNKNOWN:'结果待核对'};
const known = (value: string | number | null | undefined) => value == null ? '未知' : String(value);
const planLabel = (plan: {productType?: string; aiRule?: AiRule | null}) =>
  plan.productType === 'AI_ONLY' ? '独立 AI 套餐' : plan.aiRule ? '会员套餐（含 AI 权益）' : '会员套餐';
function orderStoragePrefix(userId: string) {
  return `horosa.ai.order.v2:${encodeURIComponent(applicationApiBase)}:${encodeURIComponent(userId)}:`;
}
function orderStorageKey(userId: string, productId: string) {
  return `${orderStoragePrefix(userId)}${encodeURIComponent(productId)}`;
}
function pendingProducts(userId: string): string[] {
  try {
    const prefix = orderStoragePrefix(userId);
    const ids: string[] = [];
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (key?.startsWith(prefix)) {
        try { ids.push(decodeURIComponent(key.slice(prefix.length))); } catch { /* Invalid storage keys are not requests. */ }
      }
    }
    return ids;
  } catch { return []; }
}
function readPendingOrder(userId: string, productId: string): string | null {
  try { return localStorage.getItem(orderStorageKey(userId, productId)); } catch { return null; }
}
function errorMessage(error: unknown, fallback: string) { return error instanceof Error ? error.message : fallback; }

const status: Record<string, string> = {
  PENDING: "待支付",
  PAID: "已支付",
  CLOSED: "已关闭",
  REFUNDED: "已退款",
};
interface MembershipRight {
  id: string;
  productId: string;
  productName: string;
  source: 'PURCHASE' | 'MANUAL';
  orderId: string | null;
  startsAt: string;
  expiresAt: string;
  status: 'ACTIVE' | 'SCHEDULED' | 'EXPIRED' | 'REVOKED';
}
const rightStatus: Record<MembershipRight['status'], string> = { ACTIVE:'有效', SCHEDULED:'待生效', EXPIRED:'已到期', REVOKED:'已撤销' };
function membershipTime(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).format(date)+'（上海时间）' : '时间信息不可用';
}
type MembershipProps = { session: Session | null; onLogin: () => void; notice: (value: string) => void };
export function Membership(props: MembershipProps) {
  return <MembershipAccount key={`${getSessionGeneration()}:${props.session?.user.id ?? ''}`} {...props} />;
}
function MembershipAccount({ session, onLogin, notice }: MembershipProps) {
  const [products, setProducts] = useState<Plan[]>([]);
  const [commerceMode, setCommerceMode] = useState<'loading' | 'v2' | 'legacy' | 'error'>('loading');
  const [productsError, setProductsError] = useState('');
  const [ordersError, setOrdersError] = useState('');
  const [benefits, setBenefits] = useState<AiBenefit[]>([]);
  const [benefitsError, setBenefitsError] = useState('');
  const [usage, setUsage] = useState<AiUsage[]>([]);
  const [usageCursor, setUsageCursor] = useState<string | null>(null);
  const [usageError, setUsageError] = useState('');
  const [usageLoading, setUsageLoading] = useState(false);
  const [orderPending, setOrderPending] = useState('');
  const [orders, setOrders] = useState<PlanOrder[]>([]);
  const [entitlements, setEntitlements] = useState<unknown[]>([]);
  const [memberships, setMemberships] = useState<MembershipRight[]>([]);
  const [legacyRights, setLegacyRights] = useState(false);
  const [rightsError, setRightsError] = useState('');
  const [rightsLoading, setRightsLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [qr, setQr] = useState("");
  const [link, setLink] = useState("");
  const [provider, setProvider] = useState("wechat");
  const generation = getSessionGeneration();
  const accountWork = useRef(0);
  const busyRef = useRef(false);
  const current = (version: number) =>
    accountWork.current === version && isSessionCurrent(generation);
  async function load(version = accountWork.current) {
    if (!session || getSession()?.user.id !== session.user.id) {
      setProducts([]);
      setCommerceMode('v2');
      return;
    }
    setRightsLoading(true);
    setUsageLoading(true);
    setCommerceMode('loading');
    const rightsRequest = api<MembershipRight[]>("/me/memberships")
      .then(items => ({items, legacy:null as unknown[] | null, error:null as unknown}))
      .catch(async (error:unknown) => {
        if (error instanceof ApiError && error.status === 404) {
          try { return {items:[] as MembershipRight[], legacy:await api<unknown[]>("/me/entitlements"), error:null}; }
          catch (legacyError) { return {items:[] as MembershipRight[], legacy:null, error:legacyError}; }
        }
        return {items:[] as MembershipRight[], legacy:null, error};
      });
    const [catalogResult, orderResult, benefitResult, usageResult, rights, admission] = await Promise.all([
      apiV2<Plan[]>("/products").then(value=>({value,error:null as unknown})).catch((error:unknown)=>({value:[] as Plan[],error})),
      apiV2<PlanOrder[]>("/orders").then(value=>({value,error:null as unknown})).catch((error:unknown)=>({value:[] as PlanOrder[],error})),
      apiV2<AiBenefit[]>("/me/ai-benefits").then(value=>({value,error:null as unknown})).catch((error:unknown)=>({value:[] as AiBenefit[],error})),
      apiV2<AiUsagePage>("/me/ai-usage").then(value=>({value,error:null as unknown})).catch((error:unknown)=>({value:null,error})),
      rightsRequest,
      readAiAdmissionMode().then(value=>({value,error:null as unknown})).catch((error:unknown)=>({value:null,error})),
    ]);
    if (!current(version)) return;
    setRightsLoading(false);
    setUsageLoading(false);
    if (usageResult.value && Array.isArray(usageResult.value.items) && (usageResult.value.nextCursor === null || typeof usageResult.value.nextCursor === 'string')) {
      setUsage(usageResult.value.items); setUsageCursor(usageResult.value.nextCursor); setUsageError('');
    } else {
      setUsage([]); setUsageCursor(null); setUsageError(usageResult.error ? errorMessage(usageResult.error, '用量服务不可用') : '用量响应无效');
    }
    setMemberships(rights.items);
    setLegacyRights(rights.legacy !== null);
    setEntitlements(rights.legacy ?? []);
    setRightsError(rights.error ? errorMessage(rights.error, '权益服务暂不可用') : '');
    const canUseLegacyCatalog = admission.value?.mode === 'legacy' && !admission.value.paused &&
      catalogResult.error instanceof ApiError && (catalogResult.error.status === 404 || catalogResult.error.code === 'AI_NOT_CONFIGURED');
    if (canUseLegacyCatalog) {
      try {
        const legacyProducts = await api<Product[]>("/products");
        if (!current(version)) return;
        setProducts(legacyProducts);
        setCommerceMode('legacy');
        setProductsError('');
      } catch (error) {
        if (!current(version)) return;
        setProducts([]); setCommerceMode('error');
        setProductsError(errorMessage(error, '旧版套餐服务不可用'));
      }
      // The v2 list includes legacy orders as well as new snapshots. Prefer it
      // while the new purchase switch is off, and never erase accepted orders.
      if (!orderResult.error) {
        setOrders(orderResult.value.map(order => ({...order,apiVersion:'v2' as const})));
        setOrdersError('');
      } else if (orderResult.error instanceof ApiError && orderResult.error.status === 404) {
        try {
          const legacyOrders = await api<Order[]>("/orders");
          if (!current(version)) return;
          setOrders(legacyOrders.map(order => ({...order,apiVersion:'v1' as const})));
          setOrdersError('');
        } catch (error) {
          if (!current(version)) return;
          setOrders([]); setOrdersError(errorMessage(error, '订单服务暂不可用'));
        }
      } else {
        setOrders([]); setOrdersError(errorMessage(orderResult.error, '订单服务暂不可用'));
      }
      setBenefits(benefitResult.value);
      setBenefitsError(benefitResult.error ? '当前服务未提供 AI 权益接口' : '');
      return;
    }
    setProducts(catalogResult.value);
    setProductsError(catalogResult.error ? errorMessage(catalogResult.error, '套餐服务暂不可用') : '');
    setCommerceMode(catalogResult.error ? 'error' : 'v2');
    setOrders(orderResult.value.map(order => ({...order,apiVersion:'v2' as const})));
    setOrdersError(orderResult.error ? errorMessage(orderResult.error, '订单服务暂不可用') : '');
    setBenefits(benefitResult.value);
    setBenefitsError(benefitResult.error ? errorMessage(benefitResult.error, 'AI 权益服务暂不可用') : '');
  }
  useEffect(() => {
    const version = ++accountWork.current;
    setProducts([]); setProductsError(''); setOrdersError('');
    setBenefits([]); setBenefitsError(''); setOrderPending('');
    setUsage([]); setUsageCursor(null); setUsageError(''); setUsageLoading(false);
    setOrders([]);
    setEntitlements([]);
    setMemberships([]);
    setLegacyRights(false);
    setRightsError('');
    setRightsLoading(false);
    setQr("");
    setLink("");
    setBusy(false);
    busyRef.current = false;
    load(version).catch((e) => {
      if (current(version)) notice(e.message);
    });
    return () => {
      accountWork.current++;
    };
  }, [session?.user.id, generation]);
  async function run(fn: () => Promise<void>) {
    if (busyRef.current || !current(accountWork.current) || !session || getSession()?.user.id !== session.user.id) return;
    const version = accountWork.current;
    busyRef.current = true;
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      if (current(version)) notice(e instanceof Error ? e.message : "操作失败");
    } finally {
      if (current(version)) { busyRef.current = false; setBusy(false); }
    }
  }
  async function createOrder(product: Pick<Plan, 'id'>) {
    if (!session || getSession()?.user.id !== session.user.id || !current(accountWork.current)) return;
    const version = accountWork.current;
    const storageKey = orderStorageKey(session.user.id, product.id);
    const previous = readPendingOrder(session.user.id, product.id);
    if (!previous && !['v2','legacy'].includes(commerceMode)) return;
    if (previous === 'legacy-unknown') throw Error('旧版订单结果未确定，请先核对订单并确认后再创建。');
    if (!previous && commerceMode === 'legacy') {
      try {
        if (localStorage.getItem(storageKey)) throw Error('旧版订单结果未确定，请先核对订单并确认后再创建。');
        localStorage.setItem(storageKey, 'legacy-unknown');
      } catch (error) {
        if (error instanceof Error && error.message.startsWith('旧版订单')) throw error;
        throw Error('无法安全保存订单状态，请允许本机存储后重试。');
      }
      setOrderPending(product.id);
      try {
        const order = await api<Order>('/orders', 'POST', {productId:product.id});
        if (!current(version)) return;
        if (!order || typeof order.id !== 'string' || order.productId !== product.id) throw Error('订单响应不完整');
        localStorage.removeItem(storageKey);
        setOrderPending('');
        setOrders(items => [{...order,apiVersion:'v1'}, ...items.filter(item => item.id !== order.id)]);
        notice('订单已创建，请选择支付渠道');
      } catch (error) {
        if (current(version)) setOrderPending(product.id);
        throw error;
      }
      return;
    }
    let requestKey: string;
    try {
      requestKey = previous || `web-order:${newLocalId()}`;
      if (!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,199}$/.test(requestKey)) throw Error('订单请求标识无效，请联系支持核对。');
      localStorage.setItem(storageKey, requestKey);
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('旧版订单')) throw error;
      throw Error('无法安全保存订单请求标识，请允许本机存储后重试。');
    }
    setOrderPending(product.id);
    try {
      const order = await apiV2<PlanOrder>("/orders", "POST", {productId:product.id, idempotencyKey:requestKey});
      if (!current(version)) return;
      if (!order || typeof order.id !== 'string' || order.productId !== product.id || typeof order.status !== 'string')
        throw Error('订单响应不完整');
      localStorage.removeItem(storageKey);
      setOrderPending('');
      setOrders(items => [{...order,apiVersion:'v2'}, ...items.filter(item => item.id !== order.id)]);
      notice('订单已创建，请选择支付渠道');
    } catch (error) {
      if (current(version)) setOrderPending(product.id);
      throw error;
    }
  }
  async function loadMoreUsage() {
    if (!usageCursor) return;
    const version = accountWork.current;
    const page = await apiV2<AiUsagePage>(`/me/ai-usage?after=${encodeURIComponent(usageCursor)}`);
    if (!current(version)) return;
    if (!page || !Array.isArray(page.items) || !(page.nextCursor === null || typeof page.nextCursor === 'string')) throw Error('用量响应无效');
    setUsage(items => [...items, ...page.items.filter(item => !items.some(old => old.id === item.id))]);
    setUsageCursor(page.nextCursor);
  }
  async function sync(order: PlanOrder) {
    const version = accountWork.current;
    await (order.apiVersion === 'v1' ? api : apiV2)(`/orders/${encodeURIComponent(order.id)}/sync`, "POST");
    if (!current(version)) return;
    await load(version);
    if (current(version)) notice("已查询后台订单，权益以官方确认结果为准");
  }
  async function pay(order: PlanOrder) {
    const version = accountWork.current;
    setQr("");
    setLink("");
    const native = hasNative();
    const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    const scene = native
      ? "app"
      : mobile
        ? "h5"
        : provider === "wechat"
          ? "native"
          : "page";
    const data = await (order.apiVersion === 'v1' ? api : apiV2)<{
      provider: string;
      scene: string;
      orderId: string;
      payload: any;
    }>(`/orders/${encodeURIComponent(order.id)}/pay`, "POST", { provider, scene });
    if (!current(version)) return;
    if (native) {
      await bridgeCall("pay", {
        provider: data.provider,
        orderId: data.orderId,
        payload: data.payload,
      });
      if (!current(version)) return;
      await sync(order);
      return;
    }
    const payload = data.payload;
    const url =
      typeof payload === "string"
        ? payload
        : payload?.url || payload?.payUrl || payload?.h5_url;
    const qrData =
      payload?.codeUrl ||
      payload?.code_url ||
      payload?.qrCode ||
      payload?.qrCodeUrl;
    if (qrData) {
      if (
        typeof qrData !== "string" ||
        qrData.length > 4096 ||
        !/^(weixin:\/\/wxpay\/bizpayurl\?|https:\/\/)/.test(qrData)
      )
        throw Error("渠道返回的二维码数据无效");
      if (qrData.startsWith("https:") && !trustedPaymentUrl(qrData))
        throw Error("二维码支付链接不受信任");
      const image = await QRCode.toDataURL(qrData, { type: "image/png" });
      if (!current(version)) return;
      setQr(image);
      notice("请使用对应支付应用扫码，完成后点击查询支付结果");
    } else if (url && trustedPaymentUrl(url)) {
      setLink(url);
      notice("支付链接已生成，完成后请查询支付结果");
    } else throw Error("支付渠道未返回可用的受信任链接或二维码");
  }
  return (
    <div className="xy-membership">
      <section className="intro">
        <div>
          <span className="eyebrow">MEMBERSHIP & ORDERS</span>
          <h1>会员、AI 套餐与订单</h1>
          <p>选择适合你的服务。支付与权益均由后台确认。</p>
        </div>
      </section>
      <div className="notice subtle">
        {products.some((p) => /开发演示/.test(p.name + p.description))
          ? "开发演示商品不代表已开通收款。商户未配置时，支付会明确提示不可用。"
          : "支付与权益以官方渠道确认结果为准。"}
      </div>
      <div className="product-grid">
        {products.map((p) => (
          <article className="card product" key={p.id}>
            <span className="eyebrow">{planLabel(p)}</span>
            <h2>{p.name}</h2>
            <p>{p.description}</p>
            {p.aiRule && <p>每日 {p.aiRule.dailyUnits} 单位 · {Object.entries(p.aiRule.modelUnits).map(([model, units]) => `${model}：${units} 单位/次`).join('；')}</p>}
            <div className="price">
              ¥{(p.amountFen / 100).toFixed(2)}
              <small> / {p.durationDays} 天</small>
            </div>
            <ShadcnButton unstyled type="button"
              className="primary wide"
              disabled={busy || !p.enabled || !['v2','legacy'].includes(commerceMode) || (session != null && readPendingOrder(session.user.id,p.id) === 'legacy-unknown')}
              onClick={() => session ? run(() => createOrder(p)) : onLogin()}
            >
              {!p.enabled ? '暂不可购买' : session && readPendingOrder(session.user.id,p.id) === 'legacy-unknown' ? '请先核对订单' : session && (orderPending === p.id || readPendingOrder(session.user.id,p.id)) ? '恢复订单创建' : '创建订单'}
            </ShadcnButton>
          </article>
        ))}
      </div>
      {!session && <p className="help">登录后查看可购买的套餐和权益。<ShadcnButton unstyled onClick={onLogin}>登录</ShadcnButton></p>}
      {session && commerceMode === 'loading' && <p role="status">正在读取套餐…</p>}
      {session && productsError && <p role="alert">套餐服务暂不可用：{productsError}</p>}
      {session && commerceMode === 'legacy' && <p className="help">当前使用旧版会员服务；旧版订单无法按请求标识恢复，创建中断后请先核对订单。</p>}
      {session && commerceMode === 'v2' && products.length === 0 && <p className="empty">暂无可用商品。</p>}
      {session && (orderPending || pendingProducts(session.user.id).length > 0) && <div role="alert"><p>订单创建结果未知。请先核对订单；新版请求可使用原标识恢复。</p>
        {pendingProducts(session.user.id).map(productId => {
          const product = products.find(p => p.id === productId);
          const label = product?.name || productId;
          const stored = readPendingOrder(session.user.id,productId);
          if (stored === 'legacy-unknown') return <ShadcnButton key={productId} unstyled disabled={busy} onClick={() => {
            if (!current(accountWork.current) || getSession()?.user.id !== session.user.id) return;
            if (window.confirm(`请先核对“${label}”的订单。确认已核对且仍要允许再次创建？`)) {
              try { localStorage.removeItem(orderStorageKey(session.user.id,productId)); setOrderPending(''); }
              catch { notice('无法更新订单恢复状态'); }
            }
          }}>已核对 {label} 的订单，允许再次创建</ShadcnButton>;
          if (product?.enabled && commerceMode === 'v2') return null;
          return <ShadcnButton key={productId} unstyled disabled={busy} onClick={() => run(() => createOrder({id:productId}))}>恢复订单创建：{label}</ShadcnButton>;
        })}
      </div>}
      {session && (
        <div className="xy-membership-account">
          <section className="card">
            <div className="section-title">
              <h2>我的订单</h2>
              <label>
                支付渠道
                <ShadcnNativeSelect unstyled
                  value={provider}
                  onChange={(e) => setProvider(e.target.value)}
                >
                  <option value="wechat">微信支付</option>
                  <option value="alipay">支付宝</option>
                </ShadcnNativeSelect>
              </label>
            </div>
            {ordersError ? <p role="alert">订单读取失败：{ordersError}</p> : orders.length === 0 ? (
              <p className="help">暂无订单</p>
            ) : (
              orders.map((o) => (
                <article className="order-row" key={o.id}>
                  <div>
                    <strong>{o.productName}</strong> <span>{planLabel(o)}</span>
                    <p className="meta">
                      {new Date(o.createdAt).toLocaleString("zh-CN")} · {o.id}
                    </p>
                  </div>
                  <div>
                    <strong>¥{(o.amountFen / 100).toFixed(2)}</strong>
                    <span className="tag">{status[o.status] || o.status}</span>
                  </div>
                  <div className="actions">
                    {o.status === "PENDING" && (
                      <ShadcnButton unstyled type="button" disabled={busy} onClick={() => run(() => pay(o))}>
                        发起支付
                      </ShadcnButton>
                    )}
                    <ShadcnButton unstyled type="button"
                      className="quiet"
                      disabled={busy}
                      onClick={() => run(() => sync(o))}
                    >
                      查询支付结果
                    </ShadcnButton>
                  </div>
                </article>
              ))
            )}
          </section>
          <section className="card">
            <h2>AI 权益与用量</h2>
            <p className="help">额度余额和重置时间暂不可用；以服务端记录为准。</p>
            {benefitsError ? <p role="alert">AI 权益读取失败：{benefitsError}</p> : benefits.length ? <div className="product-grid">{benefits.map(right => <article key={right.id} className="card">
              <h3>{right.productName}</h3><p>{planLabel(right)} · {right.source === 'MANUAL' ? '人工授予' : '订单购买'} · {rightStatus[right.status]}</p>
              <p>生效：{membershipTime(right.startsAt)}</p><p>到期：{membershipTime(right.expiresAt)}</p>
              <p>每日 {right.aiRule.dailyUnits} 单位 · {Object.entries(right.aiRule.modelUnits).map(([model,units]) => `${model}：${units} 单位/次`).join('；')}</p>
            </article>)}</div> : <p className="help">暂无 AI 权益记录。</p>}
          </section>
          <AiGatewayCatalog session={session} benefits={benefits} />
          <section className="card">
            <h2>AI 使用记录</h2>
            {usageLoading ? <p role="status">正在读取用量…</p> : usageError ? <p role="alert">用量读取失败：{usageError}</p> : usage.length === 0 ? <p className="help">暂无用量记录。</p> : <div>{usage.map(item => <article className="order-row" key={item.id}>
              <div><strong>{item.id}</strong><p>{item.modelId} · {item.providerName ?? '提供方未知'} · {item.operation}</p><p>{membershipTime(item.createdAt)} · 额度日期 {item.quotaDay}</p></div>
              <div><p>{usageState[item.state] ?? item.state} · {item.units} 单位</p><p>{item.benefitId ? `权益 ${item.benefitId}` : '权益来源未标明'}</p>
                <p>Token：输入 {known(item.inputTokens)} / 输出 {known(item.outputTokens)} / 缓存输入 {known(item.cachedInputTokens)}</p>
                <p>估算成本：{known(item.estimatedCost)}{item.currency ? ` ${item.currency}` : ''} · 用量来源：{known(item.usageSource)}</p>
                {item.errorCategory && <p>错误类别：{item.errorCategory}</p>}
              </div>
            </article>)}</div>}
            {usageCursor && !usageError && <ShadcnButton unstyled disabled={busy} onClick={() => run(loadMoreUsage)}>加载更多用量</ShadcnButton>}
          </section>
          <section className="card">
            <h2>已确认权益</h2>
            {rightsLoading ? <p role="status">正在读取权益…</p> : rightsError ? <div role="alert"><h3>权益读取失败</h3><p>{rightsError}</p><ShadcnButton unstyled className="quiet" disabled={busy} onClick={()=>run(()=>load())}>重新读取</ShadcnButton></div> : legacyRights ? <><p className="help">当前服务仅提供购买权益，人工授予的权益需由升级后的服务提供。</p>{entitlements.length ? <pre>{JSON.stringify(entitlements,null,2)}</pre> : <p className="help">暂无购买权益。</p>}</> : memberships.length ? <div className="product-grid">{memberships.map(right=><article key={right.id} className="card"><h3>{right.productName}</h3><p>{right.source==='MANUAL'?'人工授予':'订单购买'}</p><p>{rightStatus[right.status]}</p><p>生效：{membershipTime(right.startsAt)}</p><p>到期：{membershipTime(right.expiresAt)}</p></article>)}</div> : (
              <p className="help">
                暂无会员权益。支付与人工授予均以业务服务记录为准。
              </p>
            )}
          </section>
        </div>
      )}
      {session && (qr || link) && (
        <section className="card payment">
          <h2>前往渠道支付</h2>
          {qr && <img src={qr} alt="官方渠道支付二维码" />}
          {link && (
            <a
              className="primary"
              href={link}
              target="_blank"
              rel="noopener noreferrer"
            >
              打开官方支付页面 ↗
            </a>
          )}
          <p className="help">完成或取消支付后，请在订单中查询支付结果。</p>
        </section>
      )}
    </div>
  );
}
