import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Membership } from '../src/Membership';
import { setSession } from '../src/api';

const alice = {accessToken:'test-a',refreshToken:'refresh-a',expiresIn:900,user:{id:'user-a',email:'a@example.test',displayName:'甲',role:'USER' as const,status:'ACTIVE' as const}};
const bob = {accessToken:'test-b',refreshToken:'refresh-b',expiresIn:900,user:{id:'user-b',email:'b@example.test',displayName:'乙',role:'USER' as const,status:'ACTIVE' as const}};
const rules = {dailyUnits:12,modelUnits:{'model-a':2}};
const products = [
  {id:'member-plan',name:'会员方案',description:'会员',amountFen:600,durationDays:30,enabled:true,productType:'MEMBERSHIP',ruleVersion:1,aiRule:rules},
  {id:'ai-plan',name:'AI 方案',description:'AI',amountFen:900,durationDays:60,enabled:true,productType:'AI_ONLY',ruleVersion:1,aiRule:rules},
];
const benefit = {id:'benefit-1',productId:'ai-plan',productName:'AI 方案',source:'PURCHASE',orderId:'order-1',grantId:null,productType:'AI_ONLY',ruleVersion:1,aiRule:rules,startsAt:'2026-11-13T00:00:00Z',expiresAt:'2027-01-12T00:00:00Z',status:'ACTIVE'};
const order = {id:'order-1',productId:'ai-plan',productName:'AI 方案',amountFen:900,status:'PENDING',createdAt:'2026-11-13T00:00:00Z',durationDays:60,productType:'AI_ONLY',ruleVersion:1,aiRule:rules};
function install(handler?: (url:string, init:RequestInit) => Response | Promise<Response> | undefined) {
  vi.stubGlobal('fetch', vi.fn(async (input:RequestInfo | URL, init:RequestInit = {}) => {
    const url = String(input);
    const custom = await handler?.(url,init);
    if (custom) return custom;
    if (url.endsWith('/api/v2/products')) return Response.json(products);
    if (url.endsWith('/api/v2/orders')) return Response.json([]);
    if (url.endsWith('/api/v2/ai/mode')) return Response.json({mode:'commerce',paused:false});
    if (url.endsWith('/api/v2/me/ai-benefits')) return Response.json([benefit]);
    if (url.includes('/api/v2/me/ai-usage')) return Response.json({items:[],nextCursor:null});
    if (url.includes('/api/v2/ai/models')) return Response.json({items:[],nextCursor:null});
    if (url.endsWith('/api/v1/me/memberships')) return Response.json([]);
    return Response.json({code:'NOT_FOUND',message:'不存在'}, {status:404});
  }));
}
afterEach(() => { cleanup(); setSession(null); sessionStorage.clear(); localStorage.clear(); vi.unstubAllGlobals(); });

it('distinguishes bundled and independent AI plans and displays the actual benefit interval', async () => {
  setSession(alice); install();
  render(<Membership session={alice} onLogin={()=>{}} notice={()=>{}}/>);
  const member = (await screen.findByText('会员方案')).closest('article')!;
  const ai = screen.getAllByText('AI 方案')[0].closest('article')!;
  expect(within(member).getByText('会员套餐（含 AI 权益）')).toBeVisible();
  expect(within(ai).getByText('独立 AI 套餐')).toBeVisible();
  expect(within(ai).getByText(/每日 12 单位/)).toBeVisible();
  expect(screen.getByText(/2027\/01\/12/)).toBeVisible();
  expect(screen.getByText(/额度余额和重置时间暂不可用/)).toBeVisible();
});

it('reports unavailable catalog instead of an empty catalog on a service error', async () => {
  setSession(alice); install(url => url.endsWith('/api/v2/products') ? Response.json({code:'AI_NOT_CONFIGURED',message:'未配置'}, {status:503}) : undefined);
  render(<Membership session={alice} onLogin={()=>{}} notice={()=>{}}/>);
  expect(await screen.findByText(/套餐服务暂不可用/)).toBeVisible();
  expect(screen.queryByText('暂无可用商品。')).toBeNull();
});

it.each(['native', 'legacy'])('reuses the pending order key across a lost response with %s Web Crypto', async (cryptoMode) => {
  if (cryptoMode === 'legacy') {
    vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) });
  }
  setSession(alice); const attempts: {auth:string,body:{productId:string,idempotencyKey:string}}[] = [];
  install((url,init) => {
    if (url.endsWith('/api/v2/orders') && init.method === 'POST') {
      attempts.push({auth:(init.headers as Record<string,string>).Authorization,body:JSON.parse(String(init.body))});
      if (attempts.length === 1) throw new TypeError('connection lost');
      return Response.json(order);
    }
  });
  const {rerender} = render(<Membership session={alice} onLogin={()=>{}} notice={()=>{}}/>);
  const button = within((await screen.findByRole('heading',{name:'AI 方案',level:2})).closest('article')!).getByRole('button', {name:'创建订单'});
  fireEvent.click(button);
  expect(await screen.findByText(/订单创建结果未知/)).toBeVisible();
  fireEvent.click(screen.getByRole('button',{name:/恢复订单创建/}));
  await screen.findByText('待支付');
  expect(attempts).toHaveLength(2);
  expect(attempts[0].body.productId).toBe('ai-plan');
  expect(attempts[0].body.idempotencyKey).toMatch(/^web-order:[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  expect(attempts[1]).toEqual(attempts[0]);
  setSession(bob); rerender(<Membership session={bob} onLogin={()=>{}} notice={()=>{}}/>);
  await waitFor(()=>expect(screen.queryByText('待支付')).toBeNull());
  expect(attempts.every(a=>a.auth==='Bearer test-a')).toBe(true);
});

it('keeps a pending order pending when the payment provider is not configured', async () => {
  setSession(alice);
  install((url,init) => url.endsWith('/api/v2/orders') && init.method === 'GET' ? Response.json([order]) : url.endsWith('/api/v2/orders/order-1/pay') ? Response.json({code:'PAYMENT_NOT_CONFIGURED',message:'支付未配置'}, {status:503}) : undefined);
  const notice = vi.fn(); render(<Membership session={alice} onLogin={()=>{}} notice={notice}/>);
  fireEvent.click(await screen.findByRole('button',{name:'发起支付'}));
  await waitFor(()=>expect(notice).toHaveBeenCalledWith('支付未配置'));
  expect(screen.getByText('待支付')).toBeVisible();
  expect(screen.queryByText('已支付')).toBeNull();
});

it('never sends an old account action using a newly switched session before rerender', async () => {
  setSession(alice); let posts = 0;
  install((url,init) => { if (url.endsWith('/api/v2/orders') && init.method === 'POST') { posts++; return Response.json(order); } });
  render(<Membership session={alice} onLogin={()=>{}} notice={()=>{}}/>);
  const button = within((await screen.findByRole('heading',{name:'AI 方案',level:2})).closest('article')!).getByRole('button',{name:'创建订单'});
  setSession(bob);
  fireEvent.click(button);
  await new Promise(resolve => setTimeout(resolve, 50));
  expect(posts).toBe(0);
});

it('refreshes the same account via v1 auth and repeats the v2 command with the same key', async () => {
  setSession(alice); const commands: Array<{token:string, body:string}> = []; let refreshes = 0;
  install((url,init) => {
    if (url.endsWith('/api/v2/orders') && init.method === 'POST') {
      commands.push({token:(init.headers as Record<string,string>).Authorization,body:String(init.body)});
      return commands.length === 1 ? Response.json({code:'UNAUTHORIZED',message:'过期'}, {status:401}) : Response.json(order);
    }
    if (url.endsWith('/api/v1/auth/refresh')) { refreshes++; return Response.json({...alice,accessToken:'test-a2',refreshToken:'refresh-a2'}); }
  });
  render(<Membership session={alice} onLogin={()=>{}} notice={()=>{}}/>);
  fireEvent.click(within((await screen.findByRole('heading',{name:'AI 方案',level:2})).closest('article')!).getByRole('button',{name:'创建订单'}));
  await screen.findByText('待支付');
  expect(refreshes).toBe(1);
  expect(commands).toHaveLength(2);
  expect(commands[0].body).toBe(commands[1].body);
  expect(commands.map(value=>value.token)).toEqual(['Bearer test-a','Bearer test-a2']);
});

it('keeps legacy membership purchase usable when v2 commerce is disabled', async () => {
  setSession(alice); let posts = 0;
  install((url,init) => {
    if (url.endsWith('/api/v2/products')) return Response.json({code:'AI_NOT_CONFIGURED',message:'未启用'}, {status:503});
    if (url.endsWith('/api/v2/ai/mode')) return Response.json({mode:'legacy',paused:false});
    if (url.endsWith('/api/v1/products')) return Response.json([{id:'member-plan',name:'旧会员',description:'会员',amountFen:600,durationDays:30,enabled:true}]);
    if (url.endsWith('/api/v1/orders') && init.method === 'POST') { posts++; return Response.json({...order,productId:'member-plan',productName:'旧会员'}); }
    if (url.endsWith('/api/v1/orders')) return Response.json([]);
  });
  render(<Membership session={alice} onLogin={()=>{}} notice={()=>{}}/>);
  fireEvent.click(within((await screen.findByRole('heading',{name:'旧会员'})).closest('article')!).getByRole('button',{name:'创建订单'}));
  await screen.findByText('待支付');
  expect(posts).toBe(1);
});

it('recovers an uncertain v2 order even after its product is no longer listed', async () => {
  setSession(alice); let listed = true; const commands: Array<{productId:string,idempotencyKey:string}> = [];
  install((url,init) => {
    if (url.endsWith('/api/v2/products')) return Response.json(listed ? products : []);
    if (url.endsWith('/api/v2/orders') && init.method === 'POST') {
      commands.push(JSON.parse(String(init.body)));
      if (commands.length === 1) throw new TypeError('response lost');
      return Response.json(order);
    }
  });
  const page = render(<Membership session={alice} onLogin={()=>{}} notice={()=>{}}/>);
  fireEvent.click(within((await screen.findByRole('heading',{name:'AI 方案',level:2})).closest('article')!).getByRole('button',{name:'创建订单'}));
  await screen.findByText(/订单创建结果未知/);
  listed = false; page.unmount();
  render(<Membership session={alice} onLogin={()=>{}} notice={()=>{}}/>);
  fireEvent.click(await screen.findByRole('button',{name:/恢复.*ai-plan/}));
  await screen.findByText('待支付');
  expect(commands).toHaveLength(2);
  expect(commands[1]).toEqual(commands[0]);
});

it('does not repeat an uncertain legacy order without an explicit acknowledgement', async () => {
  setSession(alice); let posts = 0;
  install((url,init) => {
    if (url.endsWith('/api/v2/products')) return Response.json({code:'AI_NOT_CONFIGURED',message:'未启用'}, {status:503});
    if (url.endsWith('/api/v2/ai/mode')) return Response.json({mode:'legacy',paused:false});
    if (url.endsWith('/api/v1/products')) return Response.json([{id:'member-plan',name:'旧会员',description:'会员',amountFen:600,durationDays:30,enabled:true}]);
    if (url.endsWith('/api/v1/orders') && init.method === 'POST') { posts++; throw new TypeError('response lost'); }
    if (url.endsWith('/api/v1/orders')) return Response.json([]);
  });
  render(<Membership session={alice} onLogin={()=>{}} notice={()=>{}}/>);
  const product = (await screen.findByRole('heading',{name:'旧会员'})).closest('article')!;
  fireEvent.click(within(product).getByRole('button',{name:'创建订单'}));
  await screen.findByText(/订单创建结果未知/);
  expect(within(product).getByRole('button',{name:'请先核对订单'})).toBeDisabled();
  expect(posts).toBe(1);
});

it('does not fall back to v1 products when AI mode is unavailable or malformed', async () => {
  setSession(alice); let legacyReads = 0;
  install(url => {
    if (url.endsWith('/api/v2/products')) return Response.json({code:'AI_NOT_CONFIGURED',message:'状态损坏'}, {status:503});
    if (url.endsWith('/api/v2/ai/mode')) return Response.json({mode:'legacy',paused:'false'});
    if (url.endsWith('/api/v1/products')) { legacyReads++; return Response.json(products); }
  });
  render(<Membership session={alice} onLogin={()=>{}} notice={()=>{}}/>);
  expect(await screen.findByText(/套餐服务暂不可用/)).toBeVisible();
  expect(legacyReads).toBe(0);
});

it('keeps v2 order snapshots and uses v2 pay/sync when the product catalog falls back to legacy', async () => {
  setSession(alice); const actions:string[] = [];
  install((url,init) => {
    if (url.endsWith('/api/v2/products')) return Response.json({code:'AI_NOT_CONFIGURED',message:'未启用'}, {status:503});
    if (url.endsWith('/api/v2/ai/mode')) return Response.json({mode:'legacy',paused:false});
    if (url.endsWith('/api/v2/orders') && init.method === 'GET') return Response.json([order]);
    if (url.endsWith('/api/v1/products')) return Response.json([{id:'member-plan',name:'旧会员',description:'会员',amountFen:600,durationDays:30,enabled:true}]);
    if (url.includes('/orders/order-1/pay')) { actions.push(url); return Response.json({code:'PAYMENT_NOT_CONFIGURED',message:'支付未配置'},{status:503}); }
    if (url.includes('/orders/order-1/sync')) { actions.push(url); return Response.json(order); }
  });
  const notice = vi.fn(); render(<Membership session={alice} onLogin={()=>{}} notice={notice}/>);
  const row = (await screen.findByText('order-1',{exact:false})).closest('article')!;
  expect(within(row).getByText('独立 AI 套餐')).toBeVisible();
  fireEvent.click(within(row).getByRole('button',{name:'发起支付'}));
  await waitFor(()=>expect(notice).toHaveBeenCalledWith('支付未配置'));
  await waitFor(()=>expect(within(row).getByRole('button',{name:'查询支付结果'})).toBeEnabled());
  fireEvent.click(within(row).getByRole('button',{name:'查询支付结果'}));
  await waitFor(()=>expect(actions).toEqual(['/api/v2/orders/order-1/pay','/api/v2/orders/order-1/sync']));
});

const unknownUsage = {id:'call-unknown',operation:'chat',modelId:'model-a',routeId:'route-a',providerId:'provider-a',providerName:'提供方甲',benefitId:'benefit-1',quotaDay:'2026-11-13',units:2,state:'UNKNOWN',createdAt:'2026-11-13T00:00:00Z',inputTokens:null,outputTokens:null,cachedInputTokens:null,usageSource:null,estimatedCost:null,currency:null,errorCategory:null};
const settledUsage = {...unknownUsage,id:'call-settled',state:'SETTLED',inputTokens:3,outputTokens:5,cachedInputTokens:0,usageSource:'PROVIDER',estimatedCost:'0.00012',currency:'USD'};
it('shows unknown usage without replacing unknown tokens and cost with zero, and loads the next page', async () => {
  setSession(alice); const queries:string[] = [];
  install((url) => {
    if (url.includes('/api/v2/me/ai-usage')) { queries.push(url); return Response.json(url.includes('after=') ? {items:[settledUsage],nextCursor:null} : {items:[unknownUsage],nextCursor:'opaque_cursor'}); }
  });
  render(<Membership session={alice} onLogin={()=>{}} notice={()=>{}}/>);
  const unknown = (await screen.findByText('call-unknown')).closest('article')!;
  expect(within(unknown).getByText(/结果待核对/)).toBeVisible();
  expect(within(unknown).getByText(/Token.*未知/)).toBeVisible();
  expect(within(unknown).getByText(/估算成本.*未知/)).toBeVisible();
  fireEvent.click(screen.getByRole('button',{name:'加载更多用量'}));
  const settled = (await screen.findByText('call-settled')).closest('article')!;
  expect(within(settled).getByText(/估算成本.*0.00012.*USD/)).toBeVisible();
  expect(queries).toHaveLength(2);
  expect(queries[1]).toContain('after=opaque_cursor');
  expect(queries.every(url=>!url.includes('userId='))).toBe(true);
});

it('reports usage service errors rather than claiming an empty history', async () => {
  setSession(alice);
  install(url => url.includes('/api/v2/me/ai-usage') ? Response.json({code:'AI_NOT_CONFIGURED',message:'用量不可用'}, {status:503}) : undefined);
  render(<Membership session={alice} onLogin={()=>{}} notice={()=>{}}/>);
  expect(await screen.findByText(/用量读取失败/)).toBeVisible();
  expect(screen.queryByText('暂无用量记录。')).toBeNull();
});

it('retains the order recovery key across a new browser session for the same account', async () => {
  setSession(alice); const commands: Array<{productId:string,idempotencyKey:string}> = [];
  install((url,init) => {
    if (url.endsWith('/api/v2/orders') && init.method === 'POST') {
      commands.push(JSON.parse(String(init.body)));
      if (commands.length === 1) throw new TypeError('response lost');
      return Response.json(order);
    }
  });
  const page = render(<Membership session={alice} onLogin={()=>{}} notice={()=>{}}/>);
  fireEvent.click(within((await screen.findByRole('heading',{name:'AI 方案',level:2})).closest('article')!).getByRole('button',{name:'创建订单'}));
  await screen.findByText(/订单创建结果未知/);
  page.unmount(); sessionStorage.clear(); setSession(alice);
  render(<Membership session={alice} onLogin={()=>{}} notice={()=>{}}/>);
  fireEvent.click(await screen.findByRole('button',{name:'恢复订单创建'}));
  await screen.findByText('待支付');
  expect(commands).toHaveLength(2);
  expect(commands[1]).toEqual(commands[0]);
});

it('shows per-model free and purchased balances, and discloses candidates without sending a chat', async () => {
  setSession(alice); const posts:Array<{url:string,body:unknown}> = [];
  const models = [{id:'model-a',displayName:'模型甲',description:'文字模型',available:true,supportsChat:true,supportsAnalysis:false,maxOutputTokens:2048,isDefault:true,freeAllowed:true,freeDailyLimit:10,freeUsed:3,freeRemaining:7,benefits:[{benefitId:'benefit-1',unitsRequired:2,remainingUnits:8}]},
    {id:'model-b',displayName:'模型乙',description:'仅分析',available:true,supportsChat:false,supportsAnalysis:true,maxOutputTokens:1024,isDefault:false,freeAllowed:false,freeDailyLimit:null,freeUsed:null,freeRemaining:null,benefits:[]}];
  install((url,init) => {
    if (url.includes('/api/v2/ai/models')) return Response.json({items:models,nextCursor:null});
    if (url.endsWith('/api/v2/ai/consent')) {posts.push({url,body:JSON.parse(String(init.body))}); return Response.json({routeId:'route-1',providers:[{id:'provider-1',name:'提供方甲'}],consentToken:'synthetic-consent'});}
  });
  render(<Membership session={alice} onLogin={()=>{}} notice={()=>{}}/>);
  const model = (await screen.findByText('模型甲')).closest('article')!;
  expect(within(model).getByText(/免费.*剩余 7.*北京时间自然日重置/)).toBeVisible();
  expect(within(model).getByText(/剩余 8.*2 单位\/次.*北京时间自然日重置/)).toBeVisible();
  expect(within(model).getByText(/到期.*2027\/01\/12/)).toBeVisible();
  fireEvent.click(within(model).getByRole('button',{name:'查看聊天接收方'}));
  expect(await screen.findByText(/提供方甲/)).toBeVisible();
  expect(posts).toEqual([{url:'/api/v2/ai/consent',body:{modelId:'model-a',operation:'chat'}}]);
  expect(screen.getByText(/平台聊天与分析暂未接通/)).toBeVisible();
  expect(screen.queryByText('synthetic-consent')).toBeNull();
  const noChat = screen.getByText('模型乙').closest('article')!;
  expect(within(noChat).getByRole('button',{name:'查看聊天接收方'})).toBeDisabled();
});

it('keeps unavailable purchased models visible with their own balances and disables recipient previews', async () => {
  setSession(alice); const posts:string[] = [];
  const models = [
    {id:'down',displayName:'旧模型',description:'原能力',available:false,supportsChat:true,supportsAnalysis:true,maxOutputTokens:2048,isDefault:false,freeAllowed:false,freeDailyLimit:10,freeUsed:3,freeRemaining:7,benefits:[{benefitId:'benefit-1',unitsRequired:2,remainingUnits:8}]},
    {id:'missing',displayName:'missing',description:'',available:false,supportsChat:null,supportsAnalysis:null,maxOutputTokens:null,isDefault:false,freeAllowed:false,freeDailyLimit:10,freeUsed:3,freeRemaining:7,benefits:[{benefitId:'benefit-1',unitsRequired:3,remainingUnits:8}]},
  ];
  install((url,init) => {
    if (url.includes('/api/v2/ai/models')) return Response.json({items:models,nextCursor:null});
    if (url.endsWith('/api/v2/ai/consent')) {posts.push(String(init.body)); return Response.json({});}
  });
  render(<Membership session={alice} onLogin={()=>{}} notice={()=>{}}/>);
  const down = (await screen.findByRole('heading',{name:'旧模型'})).closest('article')!;
  expect(within(down).getByText(/暂不可用/)).toBeVisible();
  expect(within(down).getByText(/权益 benefit-1.*剩余 8.*2 单位/)).toBeVisible();
  expect(within(down).getByRole('button',{name:'查看聊天接收方'})).toBeDisabled();
  expect(within(down).getByRole('button',{name:'查看分析接收方'})).toBeDisabled();
  const missing = screen.getByRole('heading',{name:'missing'}).closest('article')!;
  expect(within(missing).getByText(/暂不可用/)).toBeVisible();
  expect(within(missing).getByText(/能力.*未知/)).toBeVisible();
  expect(within(missing).getByRole('button',{name:'查看聊天接收方'})).toBeDisabled();
  expect(posts).toEqual([]);
});

it('rejects a catalog that omits model availability rather than enabling stale entries', async () => {
  setSession(alice);
  install(url=>url.includes('/api/v2/ai/models') ? Response.json({items:[{id:'old',displayName:'Old',description:'',supportsChat:true,supportsAnalysis:true,maxOutputTokens:10,isDefault:false,freeAllowed:true,freeDailyLimit:1,freeUsed:0,freeRemaining:1,benefits:[]}],nextCursor:null}) : undefined);
  render(<Membership session={alice} onLogin={()=>{}} notice={()=>{}}/>);
  expect(await screen.findByText(/平台模型读取失败/)).toBeVisible();
  expect(screen.queryByRole('heading',{name:'Old'})).toBeNull();
});

it('reports a failed model catalog instead of asserting there are no models', async () => {
  setSession(alice);
  install(url=>url.includes('/api/v2/ai/models') ? Response.json({code:'AI_NOT_CONFIGURED',message:'目录不可用'},{status:503}) : undefined);
  render(<Membership session={alice} onLogin={()=>{}} notice={()=>{}}/>);
  expect(await screen.findByText(/平台模型读取失败/)).toBeVisible();
  expect(screen.queryByText('暂无可用平台模型。')).toBeNull();
});
