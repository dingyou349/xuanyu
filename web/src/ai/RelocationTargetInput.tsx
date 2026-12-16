import { FieldRow } from "@/components/shared/FieldLayout";
import {useEffect,useId,useState} from 'react';
import {CityPickerModal} from '../components/CityPickerModal';
import {Button} from '../components/ui/button';
import {Input} from '../components/ui/input';

export type RelocationTarget = {relocLat:string|number;relocLon:string|number;relocName?:string};
type Props = {value:RelocationTarget|null;onChange:(value:RelocationTarget|null)=>void;scopeLabel?:string;
  sourceKey?:string;onDirtyChange?:(dirty:boolean)=>void;disabled?:boolean};

function coordinate(value:unknown,axis:'lat'|'lon'):number|null {
  const s=String(value??'').trim();
  const m=/^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/i.exec(s);
  let n:number;
  if(m){
    if(!(axis==='lat'?/^[ns]$/i:/^[ew]$/i).test(m[2]!)||Number(m[3])>=60||Number(m[4]||0)>=60) return null;
    n=(Number(m[1])+Number(m[3])/60+Number(m[4]||0)/3600)*(/[sw]/i.test(m[2]!)?-1:1);
  } else n=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)?Number(s):NaN;
  return Number.isFinite(n)&&Math.abs(n)<=(axis==='lat'?90:180)?n:null;
}
const draftOf=(value:RelocationTarget|null)=>({lat:String(value?.relocLat??''),lon:String(value?.relocLon??''),name:value?.relocName??''});

/** Controlled session-only target. Typing and picker cancellation never save a location. */
export function RelocationTargetInput({value,onChange,scopeLabel='',sourceKey,onDirtyChange,disabled=false}:Props) {
  const [draft,setDraft]=useState(()=>draftOf(value));
  const [dirty,setDirty]=useState(false),[picker,setPicker]=useState(false),[error,setError]=useState('');
  const id=useId(),prefix=scopeLabel||'';
  useEffect(()=>{setDraft(draftOf(value));setDirty(false);setError('');setPicker(false);onDirtyChange?.(false);},
    [sourceKey,value?.relocLat,value?.relocLon,value?.relocName]);
  const edit=(axis:'lat'|'lon',text:string)=>{setDraft(old=>({...old,[axis]:text,name:''}));setDirty(true);setError('');onDirtyChange?.(true);};
  const apply=()=>{
    if(coordinate(draft.lat,'lat')===null||coordinate(draft.lon,'lon')===null){setError('请输入有效经纬度：纬度 −90 至 90，经度 −180 至 180。');return;}
    onChange({relocLat:draft.lat.trim(),relocLon:draft.lon.trim(),...(draft.name?{relocName:draft.name}:{})});
    setDirty(false);setError('');onDirtyChange?.(false);
  };
  const cancel=()=>{setDraft(draftOf(value));setDirty(false);setError('');onDirtyChange?.(false);};
  const lat=coordinate(value?.relocLat,'lat'),lon=coordinate(value?.relocLon,'lon');
  return <section className="ai-quick-mount" aria-label={`${prefix}重置地点`}>
    <strong>{prefix}重置地点</strong>
    <p className="ai-workspace-field-hint">{value&&lat!==null&&lon!==null?`已选择${value.relocName?`：${value.relocName}`:'目标经纬度'}`:'未提供重置地点'}。重置盘保留出生时间和出生时区。</p>
    <div className="ai-workspace-field-row">
      <FieldRow wrapControl density="compact" className="ai-workspace-field" htmlFor={`${id}-lat`} label={<>纬度</>}><Input id={`${id}-lat`} aria-label={`${prefix}重置纬度`} aria-invalid={!!error} aria-describedby={error?`${id}-error`:undefined}
          value={draft.lat} disabled={disabled} onChange={e=>edit('lat',e.target.value)} placeholder="如 51n30 或 51.5" /></FieldRow>
      <FieldRow wrapControl density="compact" className="ai-workspace-field" htmlFor={`${id}-lon`} label={<>经度</>}><Input id={`${id}-lon`} aria-label={`${prefix}重置经度`} aria-invalid={!!error} aria-describedby={error?`${id}-error`:undefined}
          value={draft.lon} disabled={disabled} onChange={e=>edit('lon',e.target.value)} placeholder="如 0w07 或 -0.1167" /></FieldRow>
    </div>
    {error&&<p id={`${id}-error`} role="alert">{error}</p>}
    <div className="ai-workspace-inline-form">
      <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={()=>setPicker(true)}>选择地点</Button>
      <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={apply}>应用地点</Button>
      {dirty&&<Button type="button" size="sm" variant="ghost" disabled={disabled} onClick={cancel}>取消修改</Button>}
      {value&&<Button type="button" size="sm" variant="ghost" disabled={disabled} onClick={()=>{setDraft(draftOf(null));setDirty(false);setError('');onDirtyChange?.(false);onChange(null);}}>清除地点</Button>}
    </div>
    <CityPickerModal staged isOpen={picker} resetOnReopen applySelectedZone coordinatesOnly initialCityName={value?.relocName||'当前目标'}
      initialLatitude={lat??undefined} initialLongitude={lon??undefined} initialZone=""
      onCancel={()=>setPicker(false)} onConfirm={location=>{
        if(coordinate(location.latitude,'lat')===null||coordinate(location.longitude,'lon')===null){setPicker(false);setError('所选地点的经纬度无效，请重新选择。');return;}
        const next:RelocationTarget={relocLat:location.latitude,relocLon:location.longitude,
          ...(location.fullName||location.city?{relocName:location.fullName||location.city}:{})};
        setPicker(false);setDraft(draftOf(next));setDirty(false);setError('');onDirtyChange?.(false);onChange(next);
      }}/>
  </section>;
}

type PairProps = {
  selfValue: RelocationTarget | null; partnerValue: RelocationTarget | null;
  selfOwner: string; partnerOwner: string; hasPartner: boolean; disabled?: boolean;
  onChangeSelf: (target: RelocationTarget | null) => void; onChangePartner: (target: RelocationTarget | null) => void;
  onDirtySelf: (dirty: boolean) => void; onDirtyPartner: (dirty: boolean) => void;
};

/** Renders self and optional partner relocation inputs together. */
export function RelocationTargetInputs({ selfValue, partnerValue, selfOwner, partnerOwner, hasPartner, disabled = false, onChangeSelf, onChangePartner, onDirtySelf, onDirtyPartner }: PairProps) {
  return <>
    <RelocationTargetInput scopeLabel="本人" sourceKey={selfOwner} value={selfValue} disabled={disabled} onChange={onChangeSelf} onDirtyChange={onDirtySelf} />
    {hasPartner && <RelocationTargetInput scopeLabel="对方" sourceKey={partnerOwner} value={partnerValue} disabled={disabled} onChange={onChangePartner} onDirtyChange={onDirtyPartner} />}
  </>;
}
