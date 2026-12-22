import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {useState} from 'react';
import { CivilTimeGroup, CivilTimeStepper } from '../components/time/CivilTimeControls';
import {FieldSelect} from '../components/shared';
import {DivinationTimeField} from '../renderers/horary/DivinationTimeField';
import {chartZoneCurrentCivil} from '../renderers/astro/astroOriginalRadixParams';
import {shiftAstroCivilTime, type AstroCivilStep} from '../renderers/astroSettings/astroCivilStep';

export type ProgressionMethod = 'secondary' | 'tertiary' | 'minor';
const methods: {key:ProgressionMethod; label:string}[] = [
  {key:'secondary',label:'二次推运'}, {key:'tertiary',label:'三次推运'}, {key:'minor',label:'小推运'},
];
const rates:Record<ProgressionMethod,string> = {secondary:'一日行一年',tertiary:'一日行一月',minor:'一月行一年'};
export const PROGRESSION_MINOR_VARIANTS = [
  {value:'synodic',label:'朔望月每年（标准·默认）'},
  {value:'sidereal',label:'恒星月每年'},
  {value:'engine',label:'引擎历史值（≈无推进）'},
];
type Props = {
  title:string; description:string; date:string; time:string; zone:string;
  method:ProgressionMethod; minorVariant:string; ageDays?:number; progressedTime?:string;
  onTime:(date:string,time:string)=>void; onMethod:(method:ProgressionMethod)=>void;
  onMinor:(variant:string)=>void; onConfirm:()=>void;
};

type TimeProps = Pick<Props, 'title' | 'date' | 'time' | 'zone' | 'onTime' | 'onConfirm'>;

/** The same civil-time editor and step controls are used at every viewport width. */
export function ProgressionTimeControls({title,date,time,zone,onTime,onConfirm}:TimeProps){
  const [step,setStep]=useState<AstroCivilStep>('4m');
  const [error,setError]=useState('');
  const changeTime=(next:{date:string;time:string})=>{setError('');onTime(next.date,next.time);};
  const shift=(direction:1|-1)=>{
    try {changeTime(shiftAstroCivilTime(date,time,step,direction));}
    catch (reason) {setError(reason instanceof Error?reason.message:String(reason));}
  };
  const now=()=>{
    try {changeTime(chartZoneCurrentCivil(new Date(),zone));}
    catch (reason) {setError(reason instanceof Error?reason.message:String(reason));}
  };
  return <div className="progression-time-section">
    <CivilTimeGroup label="时间选择（本盘时区）" zone={zone} error={error}
      stepper={<CivilTimeStepper label={title} step={step} onStepChange={setStep}
        onShift={shift} onNow={now} onApply={onConfirm} />}>
      <DivinationTimeField label={`${title}目标`} value={{date,time,zone}} showZone={false}
        onCommit={changeTime} step={step} onStepChange={setStep} onShift={shift} onNow={now}/>
    </CivilTimeGroup>
  </div>;
}

/** The three reference progression pages share this time and method panel; the selected method applies to the chart. */
export function ProgressionSideControls({title,description,date,time,zone,method,minorVariant,ageDays,progressedTime,onTime,onMethod,onMinor,onConfirm}:Props){
  const ageText = Number.isFinite(ageDays) ? (Number(ageDays)/365.2425).toFixed(2).replace(/^-(0\.00)$/, '$1') : '';
  const summary=[ageText?`${ageText} 岁`:'',
    progressedTime?`推运时刻 ${progressedTime.replace(/(\d{1,2}:\d{2}):\d{2}(\.\d+)?$/, '$1')}`:'',
    progressedTime?`${rates[method]}折算`:''].filter(Boolean).join(' · ');
 return <section data-workbench-settings="" className="progression-side-controls" aria-label={`${title}控制`}>
    <div className="progression-side-heading"><strong>{title}</strong>{summary&&<span className="xy-telemetry-num">{summary}</span>}
      <details className="relative flex-none text-xs"><summary className="cursor-pointer list-none underline decoration-dotted">口径说明</summary><p className="absolute right-0 z-[5] mt-[5px] w-[min(300px,75vw)] rounded-[6px] border border-xy-border bg-xy-surface-raised p-2.5 text-xy-text shadow-[var(--xy-shadow-instrument)]">{description}</p></details>
    </div>
    <ProgressionTimeControls title={title} date={date} time={time} zone={zone} onTime={onTime} onConfirm={onConfirm}/>
    <div className="progression-control-caption"><span>推运设置</span></div>
    <div className="progression-setting-row"><span>推运法</span>
      <RadioGroup<ProgressionMethod> value={method} onValueChange={onMethod} className="progression-methods" aria-label={`${title}方法`}>
        {methods.map(item=><RadioGroupItem variant="segment" nativeButton className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" render={<button type="button"/>} key={item.key} value={item.key}>{item.label}</RadioGroupItem>)}
      </RadioGroup>
    </div>
    {method === 'minor' && (
      <div className="progression-setting-row"><span>小推运月长</span>
        <FieldSelect ariaLabel="月长算法" value={minorVariant} options={PROGRESSION_MINOR_VARIANTS} onChange={onMinor}/>
      </div>
    )}
  </section>;
}
