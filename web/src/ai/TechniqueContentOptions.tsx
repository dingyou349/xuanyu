import {useId,useSyncExternalStore} from 'react';
import {Button} from '../components/ui/button';
import {Checkbox} from '../components/ui/checkbox';
import {GlassFormDialog} from '../components/GlassFormDialog';
import {TECHNIQUE_CONTENT_SECTIONS,techniqueContentStore,techniqueContentModule} from './techniqueContentSettings';
import {originalTechniqueLabel} from './originalTechniqueRegistry';

export function TechniqueContentOptions({module,disabled=false}:{module:string;disabled?:boolean}){
  module=techniqueContentModule(module);
  const name=originalTechniqueLabel(module);
  const settings=JSON.parse(useSyncExternalStore(techniqueContentStore.subscribe,techniqueContentStore.serialized,techniqueContentStore.serialized)) as Record<string,boolean>,titles=TECHNIQUE_CONTENT_SECTIONS[module];
  if(!titles)return null;
  return <fieldset disabled={disabled} className="my-3 min-w-0 border-0 p-0"><legend>{name} · 纳入内容</legend>
    {titles.map(title=><label key={title} className="my-2 flex items-center gap-2">
      <Checkbox aria-label={`纳入${name}：${title}`} disabled={disabled} checked={settings[`${module}:${title}`]}
        onCheckedChange={checked=>techniqueContentStore.save({[`${module}:${title}`]:checked===true})}/>{title}</label>)}
    <p className="help">AI 挂载与导出共用此设置；勾选即时生效，保留完整计算结果。</p>
  </fieldset>;
}
export function TechniqueContentDialog({module,onClose}:{module:string;onClose:()=>void}){
  const id=useId();
  return <GlassFormDialog titleId={id} onClose={onClose} className="arts-content-dialog w-[calc(100vw-32px)] max-w-[460px] rounded-lg bg-xy-surface p-5 text-xy-text"><h2 id={id}>AI 导出内容设置</h2>
    <TechniqueContentOptions module={module}/><Button onClick={onClose}>完成</Button></GlassFormDialog>;
}
