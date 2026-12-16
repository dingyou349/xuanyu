import {useEffect,useMemo,useState,useSyncExternalStore} from 'react';
import {ResultFeedback} from '@/components/ui/feedback';
import {Select,SelectContent,SelectGroup,SelectItem,SelectTrigger} from '../../components/ui/select';
import {Field,FieldLabel} from '../../components/ui/field';
import {Input} from '../../components/ui/input';
import {Button} from '../../components/ui/button';
import {Select as BaseSelect} from '@base-ui/react/select';
import {ResultTable} from '../../components/ui/table';
import {useNativeTable} from '../shared/useNativeTable';
import {MUNDANE_CYCLE_COLUMNS} from './mundaneCycleColumns';
import {MUNDANE_CYCLE_TABLES,MUNDANE_CYCLE_OPTIONS,WEATHER_VARIANT_NOTES,buildMundaneCycleText,mundaneCycleFieldLabel,mundaneCycleFields,mundaneCycleTable,mundaneLon} from '../../platform/mundane/mundaneCycleText';
import {mundaneCycleSettingsStore,readMundaneCycleYears,setMundaneCycleYears,subscribeMundaneCycleYears,type MundaneCyclePreferences,type MundaneCycleYears} from '../../platform/mundane/mundaneCycleSettings';
import {buildMundaneCycleRequest,mundaneCycleRequestKey,type MundaneCycleRequest} from '../../platform/mundane/mundaneCycleData';
import {loadMundaneCycle} from '../../platform/mundane/mundaneCycleStore';
import {tableSourceKey} from '../../platform/mundane/tableValidation';
export type MundaneCycleTextEntry={text:string;request:MundaneCycleRequest;key:string};
const serializedSettings=()=>mundaneCycleSettingsStore.serialized();
function mundaneCycleSourceKey(params:Record<string,unknown>|null):string{
  if(!params)return '';try{return tableSourceKey(params);}catch{return JSON.stringify({targetDate:params.targetDate});}
}
function Choice<T extends string|number>({label,value,options,onChange}:{label:string;value:T;options:{value:T;label:string}[];onChange:(value:T)=>void}){
  const items=options.map(o=>({label:o.label,value:String(o.value)}));
  return <Field><FieldLabel>{label}</FieldLabel><Select value={String(value)} items={items} onValueChange={v=>{const hit=options.find(o=>String(o.value)===v);if(hit)onChange(hit.value);}}><SelectTrigger aria-label={label}><BaseSelect.Value/></SelectTrigger><SelectContent><SelectGroup>{items.map(o=><SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectGroup></SelectContent></Select></Field>;
}
function YearField({label,value,onCommit}:{label:string;value:number|undefined;onCommit:(n:number|undefined)=>void}){
  const [draft,setDraft]=useState(value==null?'':String(value));
  useEffect(()=>setDraft(value==null?'':String(value)),[value]);
  const commit=()=>{const n=Number(draft);onCommit(draft.trim()&&Number.isInteger(n)&&n!==0&&Math.abs(n)<=1000000?n:undefined);};
  return <Field><FieldLabel htmlFor={`cycle-${label}`}>{label}</FieldLabel><Input id={`cycle-${label}`} aria-label={label} type="text" inputMode="text" value={draft} placeholder={label} onChange={e=>setDraft(e.target.value)} onBlur={commit} onKeyDown={e=>{if(e.nativeEvent.isComposing||e.keyCode===229)return;if(e.key==='Enter'){e.preventDefault();commit();}}}/></Field>;
}
export function MundaneCycleTables({params,active,onText,settings:caseSettings,years:caseYears,onSettingsChange,onYearsChange}:{params:Record<string,unknown>|null;active:boolean;onText?:(entry:MundaneCycleTextEntry|null)=>void;settings?:MundaneCyclePreferences;years?:MundaneCycleYears;onSettingsChange?:(settings:MundaneCyclePreferences)=>void;onYearsChange?:(years:MundaneCycleYears)=>void}){
  const serialized=useSyncExternalStore(mundaneCycleSettingsStore.subscribe,serializedSettings,serializedSettings),saved=useMemo(()=>JSON.parse(serialized) as MundaneCyclePreferences,[serialized]);
  const settings=caseSettings??saved;
  const changeSettings=(patch:Partial<MundaneCyclePreferences>)=>onSettingsChange?onSettingsChange({...settings,...patch}):mundaneCycleSettingsStore.save(patch);
  const sourceKey=mundaneCycleSourceKey(params),yearsKey=useSyncExternalStore(subscribeMundaneCycleYears,()=>JSON.stringify(readMundaneCycleYears(sourceKey)),()=> '{}');
  const savedYears=useMemo(()=>JSON.parse(yearsKey),[yearsKey]),years=caseYears??savedYears;
  const changeYears=(value:MundaneCycleYears)=>onYearsChange?onYearsChange(value):setMundaneCycleYears(sourceKey,value);
  const def=mundaneCycleTable(settings.cycleTable),fields=mundaneCycleFields(settings);
  let request:MundaneCycleRequest|null=null,problem='';
  try{if(!params)throw Error('按当前时间和地点起盘后显示');request=buildMundaneCycleRequest(params,settings,years);}catch(e){problem=e instanceof Error?e.message:String(e);}
  const key=request?mundaneCycleRequestKey(request):'',remote=useNativeTable(key,active,force=>loadMundaneCycle(request!,force));
  const text=remote.result?buildMundaneCycleText(remote.result.result,remote.result.request):'';
  useEffect(()=>{onText?.(text&&request?{text,request,key}:null);},[key,text,remote.visible,onText]);
  if(!active)return null;
  return <div className="native-table-panel" aria-label="世俗周期表">
    <div className="native-table-controls"><Choice label="周期表" value={settings.cycleTable} options={MUNDANE_CYCLE_TABLES} onChange={v=>changeSettings({cycleTable:v})}/>
      {fields.map((field:string)=>{const key=field as keyof typeof MUNDANE_CYCLE_OPTIONS;return <Choice<string|number> key={field} label={mundaneCycleFieldLabel(field)} value={settings[key]} options={MUNDANE_CYCLE_OPTIONS[key]} onChange={value=>changeSettings({[key]:value} as Partial<MundaneCyclePreferences>)}/>;})}
      {(def.range||def.year)&&<YearField key={`${sourceKey}-start`} label={def.range?'起始年':'年份'} value={years.startYear} onCommit={value=>changeYears({...years,startYear:value})}/>}
      {def.range&&<YearField key={`${sourceKey}-end`} label="结束年" value={years.endYear} onCommit={value=>changeYears({...years,endYear:value})}/>}
    </div>
    <section className="native-table-card" aria-busy={remote.loading}><h3>{def.label}</h3><p className="native-table-note">{def.note}{def.year||def.chart||def.zone?'':'。时间为世界时，以盘面时刻为准'}</p>
      {def.value==='weather'&&<p className="native-table-note">{WEATHER_VARIANT_NOTES[settings.cycleVariant==='classic'?'classic':'improved']}。时刻按盘面时区</p>}
      {['thousands','worldYears'].includes(def.value)&&<p className="native-table-note">列头带虚线处可悬停或用键盘聚焦查看说明。</p>}
      {problem&&<p className="native-table-note">{problem}</p>}<ResultFeedback loading={remote.loading} error={remote.error} action={<Button variant="outline" onClick={remote.retry}>重试周期表</Button>}/>
      {remote.result&&<>{remote.result.result.anchor&&<p className="native-table-note">锚点：{String(remote.result.result.anchor).split(' ')[0]} {mundaneLon(remote.result.result.anchorLon)}</p>}
        {remote.result.result.date&&<p className="native-table-note">回归时刻(世界时)：{remote.result.result.date}</p>}
        {remote.result.result.rows.length?<ResultTable key={key} title={`${def.label}结果`} rows={remote.result.result.rows} columns={MUNDANE_CYCLE_COLUMNS[def.value]!} weather={def.value==='weather'}/>:<p className="native-table-note">这段年份里没有符合条件的结果。</p>}</>}
    </section>
  </div>;
}
