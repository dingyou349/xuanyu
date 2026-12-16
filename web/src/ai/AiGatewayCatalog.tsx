import { useEffect, useRef, useState } from 'react';
import { formatCredits, formatMultiplier } from '../../../shared/ai/subscription-presets.mjs';
import { Button } from '@/components/ui/button';
import { apiV2, getSession, getSessionGeneration, isSessionCurrent } from '../api';
import type { Session } from '../types';

type Benefit = {id:string; expiresAt:string};
type Model = {id:string; displayName:string; description:string | null; available:boolean; supportsChat:boolean | null; supportsAnalysis:boolean | null;
  maxOutputTokens:number | null; isDefault:boolean; freeAllowed:boolean; creditMultiplier?:number; freeUnitsRequired?:number; freeDailyLimit:number | null; freeUsed:number | null; freeRemaining:number | null;
  benefits:Array<{benefitId:string; unitsRequired:number; remainingUnits:number; monthlyQuota?:number; periodEndsAt?:string}>};
type Page = {items:Model[]; nextCursor:string | null};
type Preview = {modelId:string; operation:'chat'|'analysis'; routeId:string; providers:Array<{id:string;name:string}>};
const count = (value:unknown) => value === null || (typeof value === 'number' && Number.isFinite(value) && value >= 0);
function validPage(value:Page): boolean {
  return Boolean(value && Array.isArray(value.items) && (value.nextCursor === null || typeof value.nextCursor === 'string') && value.items.every(item =>
    item && typeof item.id === 'string' && typeof item.displayName === 'string' && (item.description === null || typeof item.description === 'string') &&
    typeof item.available === 'boolean' && typeof item.isDefault === 'boolean' &&
    (typeof item.supportsChat === 'boolean' || (!item.available && item.supportsChat === null)) &&
    (typeof item.supportsAnalysis === 'boolean' || (!item.available && item.supportsAnalysis === null)) &&
    ((typeof item.maxOutputTokens === 'number' && Number.isSafeInteger(item.maxOutputTokens) && item.maxOutputTokens > 0) || (!item.available && item.maxOutputTokens === null)) &&
    typeof item.freeAllowed === 'boolean' &&
    count(item.freeRemaining) && count(item.freeDailyLimit) && count(item.freeUsed) && Array.isArray(item.benefits) &&
    item.benefits.every(right => right && typeof right.benefitId === 'string' && typeof right.unitsRequired === 'number' && Number.isFinite(right.unitsRequired) && right.unitsRequired >= 0 &&
      typeof right.remainingUnits === 'number' && Number.isFinite(right.remainingUnits) && right.remainingUnits >= 0)));
}
function time(value:string):string {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).format(date)+'（上海时间）' : '未知';
}
export function AiGatewayCatalog({session, benefits}: {session:Session; benefits?:Benefit[]}) {
  const generation = getSessionGeneration();
  const [items,setItems] = useState<Model[]>([]);
  const [cursor,setCursor] = useState<string | null>(null);
  const [catalogState,setCatalogState] = useState<'loading'|'ready'|'error'>('loading');
  const [error,setError] = useState('');
  const [preview,setPreview] = useState<Preview | null>(null);
  const [previewError,setPreviewError] = useState('');
  const [pending,setPending] = useState(false);
  const lock = useRef(false);
  const current = () => isSessionCurrent(generation) && getSession()?.user.id === session.user.id;
  useEffect(() => {
    let cancelled = false;
    setCatalogState('loading'); setPreview(null); setPreviewError('');
    apiV2<Page>('/ai/models?limit=50').then(page=>{
      if (cancelled || !current()) return;
      if (!validPage(page)) throw Error('云端模型响应无效');
      setItems(page.items); setCursor(page.nextCursor); setCatalogState('ready');
    }).catch(problem=>{
      if (!cancelled && current()) {setItems([]); setCursor(null); setCatalogState('error'); setError(problem instanceof Error ? problem.message : '服务不可用');}
    });
    return () => {cancelled = true;};
  },[session.user.id,generation]);
  async function more() {
    if (!cursor || lock.current || !current()) return;
    lock.current = true; setPending(true); setError('');
    try {
      const page = await apiV2<Page>(`/ai/models?limit=50&after=${encodeURIComponent(cursor)}`);
      if (!current()) return;
      if (!validPage(page)) throw Error('云端模型响应无效');
      setItems(previous=>[...previous,...page.items.filter(item=>!previous.some(old=>old.id===item.id))]); setCursor(page.nextCursor);
    } catch (problem) {if (current()) setError(problem instanceof Error ? problem.message : '模型读取失败');}
    finally {if (current()) {lock.current = false; setPending(false);}}
  }
  async function disclose(modelId:string, operation:'chat'|'analysis') {
    const model = items.find(item=>item.id===modelId);
    if (lock.current || !current() || !model?.available || (operation==='chat' ? model.supportsChat : model.supportsAnalysis)!==true) return;
    lock.current = true; setPending(true); setPreview(null); setPreviewError('');
    try {
      const value = await apiV2<{routeId:string;providers:Array<{id:string;name:string}>;consentToken:string}>('/ai/consent','POST',{modelId,operation});
      if (!current()) return;
      if (!value || typeof value.routeId !== 'string' || !Array.isArray(value.providers) || !value.providers.length ||
          value.providers.some(provider=>!provider || typeof provider.id !== 'string' || typeof provider.name !== 'string') || typeof value.consentToken !== 'string')
        throw Error('接收方预览响应无效');
      setPreview({modelId,operation,routeId:value.routeId,providers:value.providers});
    } catch (problem) {if (current()) setPreviewError(problem instanceof Error ? problem.message : '接收方预览不可用');}
    finally {if (current()) {lock.current = false; setPending(false);}}
  }
  return <section className="card" aria-label="云端模型与额度">
    <h2>云端模型与积分额度</h2>
    <p className="help">免费限时积分优先扣减，余额不足时自动顺延使用有效套餐积分；所有模型按实时倍率消耗，免费积分每月 1 日零点（北京时间）重置。</p>
    {catalogState === 'loading' ? <p role="status">正在读取云端模型…</p> : catalogState === 'error' ? <p role="alert">云端模型读取失败：{error}</p> : items.length === 0 ? <p className="help">暂无可用云端模型。</p> : <div className="product-grid">{items.map(model => {
      const mult = model.creditMultiplier ?? model.freeUnitsRequired ?? 1;
      const multText = mult === 0 ? '限免 (0x)' : `${formatMultiplier(mult)} 积分/次`;
      return <article className="card" key={model.id}>
      <h3>{model.displayName}</h3><p>{model.id}{model.isDefault ? ' · 默认模型' : ''}</p>{model.description && <p>{model.description}</p>}
      {!model.available && <p className="help">暂不可用</p>}
      <p>能力：{model.supportsChat === null || model.supportsAnalysis === null ? '未知' : [model.supportsChat && '聊天',model.supportsAnalysis && '分析'].filter(Boolean).join('、') || '当前无可用能力'}</p>
      {model.freeAllowed && <p>限时免费积分 · 本月剩余 {model.freeRemaining === null ? '未知' : formatCredits(model.freeRemaining)} / {model.freeDailyLimit === null ? '未知' : formatCredits(model.freeDailyLimit)} 积分 · 消耗 {multText} · 按月重置</p>}
      {model.benefits.map(right=><p key={right.benefitId}>权益 {right.benefitId} · 剩余 {formatCredits(right.remainingUnits)} 积分 · {right.unitsRequired === 0 ? '限免 (0x)' : `${formatMultiplier(right.unitsRequired)} 积分/次`} · 周期重置 · 到期：{benefits?.find(item=>item.id===right.benefitId)?.expiresAt ? time(benefits.find(item=>item.id===right.benefitId)!.expiresAt) : '未知'}</p>)}
      <Button unstyled disabled={pending || !model.available || model.supportsChat!==true} onClick={()=>void disclose(model.id,'chat')}>查看聊天接收方</Button>{' '}
      <Button unstyled disabled={pending || !model.available || model.supportsAnalysis!==true} onClick={()=>void disclose(model.id,'analysis')}>查看分析接收方</Button>
    </article>;
    })}</div>}
    {catalogState === 'ready' && error && <p role="alert">加载更多模型失败：{error}</p>}
    {cursor && <Button unstyled disabled={pending} onClick={()=>void more()}>加载更多模型</Button>}
    {previewError && <p role="alert">接收方预览失败：{previewError}</p>}
    {preview && <p role="status">{preview.modelId} · {preview.operation === 'chat' ? '聊天' : '分析'}可能发送至：{preview.providers.map(provider=>provider.name).join('、')}。路由版本：{preview.routeId}。路由或候选变化后需重新确认。</p>}
  </section>;
}
