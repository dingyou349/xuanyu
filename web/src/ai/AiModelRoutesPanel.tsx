import { FieldRow } from "@/components/shared/FieldLayout";
import { INFO_CARD } from "@/components/shared/surfaces";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card as SharedCard } from "@/components/ui/card";
import { useEffect, useState } from 'react';
import type { AiMode } from '../aiModelService';

import { TextInput } from '../components/shared/FormInputs';
import { FieldSelect } from '../components/shared/FieldSelect';
import { MODEL_ROUTING_EVENT, applyModelProfile, clearActiveModelProfile, clearModelRoutes, modelProfileDirty, readModelRouting,
  removeModelProfile, saveModelProfile, updateModelRoute, type ModelRouteSlot } from './modelRouting';

const slots: Array<{ key: ModelRouteSlot; label: string; help: string }> = [
  { key: 'final', label: '终稿', help: '主对话、旁支问题与重写' },
  { key: 'judge', label: '判官', help: '多模型对比的评判' },
  { key: 'review', label: '审阅', help: '审阅一条回答' },
  { key: 'utility', label: '辅助', help: '压缩对话、口径与记忆提炼' },
  { key: 'planner', label: '规划', help: '只读计划与多技法分工的问题拆解' },
  { key: 'subagent', label: '子任务', help: '多技法分工的逐项分析' },
];
const CURRENT = '__current__';
const FOLLOW = '__follow__';
const thinkingOptions = [
  { value: FOLLOW, label: '跟随全局' }, { value: 'off', label: '关闭思考' }, { value: 'default', label: '服务默认' },
  { value: 'low', label: '低' }, { value: 'medium', label: '中' }, { value: 'high', label: '高' },
  { value: 'xhigh', label: '极高' }, { value: 'max', label: '最大' },
];

export function AiModelRoutesPanel({ mode, disabled, conversationModel }: { mode: AiMode; disabled: boolean; conversationModel?: string }) {
  const [read, setRead] = useState(readModelRouting);
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const refresh = () => setRead(readModelRouting());
    window.addEventListener(MODEL_ROUTING_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => { window.removeEventListener(MODEL_ROUTING_EVENT, refresh); window.removeEventListener('storage', refresh); };
  }, []);
  function change(fn: () => unknown, success = '') {
    try { fn(); setMessage(success); setFailed(false); }
    catch (error) { setMessage(error instanceof Error ? error.message : '模型方案保存失败'); setFailed(true); }
  }
  const state = read.state, locked = disabled || !read.valid;
  return <SharedCard as="section" size="sm" className={`${INFO_CARD} ai-workspace-card ai-model-routes`} aria-label="按任务用模型">
    <div className="ai-workspace-panel-head"><div><h3>按任务用模型</h3>
      <p>设置终稿、判官、审阅、辅助、规划和子任务调用；留空时跟随当前设置。方案只保存模型名称与参数。</p></div><Badge variant="secondary">仅本机</Badge></div>
    <p className="ai-workspace-field-hint">仅自定义模型服务生效，所有模型共用当前服务地址与密钥；云端模型由服务端统一调度。/plan 和 /tools 支持经批准的只读数据，不支持写入或联网。</p>
    {!read.valid && <p role="alert">模型方案数据损坏，原数据已保留，请检查本机存储。</p>}
    {mode !== 'custom' && <p role="status">当前模式不会应用自定义模型路由；切换到自定义模型服务后生效。</p>}
    <div className="ai-model-route-profiles my-3.5 flex flex-wrap items-end gap-2 [&>div]:min-w-0 [&>div]:flex-[1_1_150px] [&>label]:min-w-0 [&>label]:flex-[1_1_150px]">
      <FieldSelect label="模型方案" value={state.active || CURRENT} disabled={locked}
        options={[{value:CURRENT,label:'现状'}, ...Object.keys(state.profiles).map(profile => ({value:profile,label:profile}))]}
        onChange={value=>change(() => value === CURRENT ? clearActiveModelProfile() : applyModelProfile(value))} />
      <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>方案名</>}><TextInput aria-label="方案名" value={name} maxLength={32} disabled={locked} onChange={event=>setName(event.target.value)} /></FieldRow>
      <Button disabled={locked || !name.trim()} onClick={()=>change(()=>{saveModelProfile(name);setName('');},'方案已保存')} variant="outline" type="button">另存方案</Button>
      <Button disabled={locked || !state.active} onClick={()=>change(()=>removeModelProfile(state.active),'方案已删除，当前路由不变')} variant="outline" type="button">删除方案</Button>
      <Button disabled={locked || !Object.keys(state.routes).length && !state.active} onClick={()=>change(clearModelRoutes,'已恢复跟随当前设置')} variant="outline" type="button">全部恢复跟随</Button>
    </div>
    {modelProfileDirty(state) && <p className="ai-workspace-field-hint">当前方案已改动；可另存或重新选择方案。</p>}
    {message && <p role={failed?'alert':'status'}>{message}</p>}
    <div className="ai-model-route-list grid gap-2">{slots.map(({key,label,help}) => {
      const route=state.routes[key] || {};
      const pickedModel = key === 'final' ? conversationModel : undefined;
      return <div className="ai-model-route-row grid grid-cols-2 items-end gap-2 rounded-md border border-xy-border p-2.5 md:grid-cols-[minmax(100px,1fr)_minmax(120px,1.3fr)_minmax(112px,0.9fr)_minmax(80px,0.7fr)_minmax(90px,0.8fr)_auto]" key={key}>
        <div className="col-span-full min-w-0 self-center md:col-span-1"><strong>{label}</strong><small className="mt-0.5 block leading-snug text-xy-text-muted">{pickedModel ? '在问策输入栏切换终稿模型' : help}</small></div>
        <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>模型</>}><TextInput aria-label={`${label}路由模型`} value={pickedModel ?? route.model ?? ''} placeholder="跟随当前" disabled={locked || !!pickedModel} maxLength={160} onChange={event=>change(()=>updateModelRoute(key,{model:event.target.value}))}/></FieldRow>
        <div className="ai-workspace-field"><span>思考档</span><FieldSelect ariaLabel={`${label}路由思考档`} value={route.thinkingLevel || FOLLOW} options={thinkingOptions} disabled={locked} onChange={value=>change(()=>updateModelRoute(key,{thinkingLevel:value === FOLLOW ? null : value}))}/></div>
        <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>温度</>}><TextInput aria-label={`${label}路由温度`} type="number" min={0} max={2} step={0.1} value={route.temperature ?? ''} placeholder="跟随" disabled={locked} onChange={event=>change(()=>updateModelRoute(key,{temperature:event.target.value === '' ? null : Number(event.target.value)}))}/></FieldRow>
        <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>输出上限</>}><TextInput aria-label={`${label}路由输出上限`} type="number" min={1} max={200000} step={1} value={route.maxTokens ?? ''} placeholder="跟随" disabled={locked} onChange={event=>change(()=>updateModelRoute(key,{maxTokens:event.target.value === '' ? null : Number(event.target.value)}))}/></FieldRow>
        <Button size="sm" className="justify-self-start md:justify-self-auto" disabled={locked || !state.routes[key]} onClick={()=>change(()=>updateModelRoute(key,{model:null,temperature:null,maxTokens:null,thinkingLevel:null}))} variant="outline" type="button">恢复跟随</Button>
      </div>;
    })}</div>
    <p className="ai-workspace-field-hint">思考档适用于自定义 OpenAI 推理模型；其他模型服务暂不发送。审阅或辅助未指定模型时继续沿用下方辅助模型设置；方案不会复制服务地址或密钥。</p>
  </SharedCard>;
}
