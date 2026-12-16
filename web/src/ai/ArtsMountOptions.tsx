import {useId,useSyncExternalStore} from 'react';
import {SECTION_DIVIDER} from '../components/shared/surfaces';
import {Input} from '../components/ui/input';
import {Field,FieldLabel} from '../components/ui/field';
import {ArtsSelect,useArtsSettings} from '../renderers/arts/ArtsControls';
import {eastAsiaSettingsStore,zhufangSettingsStore,readArtsFlowYear,setArtsFlowYear,subscribeArtsFlowYear,type EastAsiaSettings,type ZhufangSettings} from '../platform/eastasia/settings';
import {TechniqueContentOptions} from './TechniqueContentOptions';
import {sourceSignature} from './sourceIdentity';

function ArtsMountYear({source,label,disabled}:{source:Record<string,unknown>;label:string;disabled:boolean}){
  const key=sourceSignature(source),id=useId();
  const year=useSyncExternalStore(subscribeArtsFlowYear,()=>readArtsFlowYear(key),()=>null);
  return <Field><FieldLabel htmlFor={id}>{label}流年（留空为今年）</FieldLabel><Input id={id} type="number" min={1} max={9999} value={year??''} disabled={disabled}
    onChange={event=>{const value=event.target.value;if(value==='')setArtsFlowYear(key,null);else if(/^\d+$/.test(value))setArtsFlowYear(key,Number(value));}}/>
    <small>此案例的临时流年，不写入本机偏好。</small></Field>;
}
export function ArtsMountOptions({keys,source,partner,disabled=false}:{keys:readonly string[];source:Record<string,unknown>;partner?:Record<string,unknown>|null;disabled?:boolean}){
  const east=useArtsSettings<EastAsiaSettings>(eastAsiaSettingsStore),zhu=useArtsSettings<ZhufangSettings>(zhufangSettingsStore);
  return <div className="ai-arts-mount-options grid gap-4">{keys.includes('dongya')&&<section className={SECTION_DIVIDER} aria-label="东亚挂载设置"><h3>东亚诸术设置</h3><fieldset disabled={disabled} className="min-w-0 border-0 p-0 [&>div]:my-2.5">
    <ArtsSelect label="挂载·算命学藏干表" value={east.fenyeVersion} choices={[["common","通行版"],["fajue","法诀版"]]} onChange={value=>eastAsiaSettingsStore.save({fenyeVersion:value as EastAsiaSettings['fenyeVersion']})}/>
    <ArtsSelect label="挂载·易卦星卦合入" value={east.ichingMerge} choices={[["horizon","按地平上下"],["upper","恒合上卦"],["lower","恒合下卦"]]} onChange={value=>eastAsiaSettingsStore.save({ichingMerge:value as EastAsiaSettings['ichingMerge']})}/>
    </fieldset><ArtsMountYear source={source} label="本人" disabled={disabled}/>{partner&&<ArtsMountYear source={partner} label="对方" disabled={disabled}/>}<TechniqueContentOptions module="dongya" disabled={disabled}/></section>}
    {keys.includes('zhufang')&&<section className={SECTION_DIVIDER} aria-label="诸方挂载设置"><h3>诸方杂术设置</h3><fieldset disabled={disabled} className="min-w-0 border-0 p-0 [&>div]:my-2.5">
      <ArtsSelect label="挂载·玛雅历关联常数" value={String(zhu.mayanCorrelation)} choices={['584283','584285','584286'].map(value=>[value,value] as const)} onChange={value=>zhufangSettingsStore.save({mayanCorrelation:Number(value)})}/>
      <ArtsSelect label="挂载·人类图交点" value={zhu.hdTrueNode?'true':'mean'} choices={[["true","真交点"],["mean","平交点"]]} onChange={value=>zhufangSettingsStore.save({hdTrueNode:value==='true'})}/>
      <ArtsSelect label="挂载·灵名象限" value={String(zhu.spiritQuadrant)} choices={[["1","1 · 4 · 7 · 10 宫"],["2","2 · 5 · 8 · 11 宫"],["3","3 · 6 · 9 · 12 宫"]]} onChange={value=>zhufangSettingsStore.save({spiritQuadrant:Number(value)})}/>
    </fieldset><TechniqueContentOptions module="zhufang" disabled={disabled}/></section>}
  </div>;
}
