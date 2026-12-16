import { Table } from "@/components/ui/table";
import {Fragment,useEffect,useMemo,useRef,useState} from 'react';
import {Button} from '@/components/ui/button';
import {FieldSelect} from '../../components/shared/FieldSelect';
import {invokeAstroPredictiveNative} from '../../direction/astroPredictiveNativeRpc';
import {sourceSignature} from '../../ai/sourceIdentity';
import {detailSettings,options,variants,facesOptions,lunarOptions,midpointOptions,mundoOptions,notifyChartDetailSettingsChanged,type DetailSettings,type Variant,type Faces,type LunarMethod,type MidpointCoord,type MundoSystem} from './astroChartDetailSettings';
import {buildVerifiedAstroRadix} from '../astro/astroOriginalRadixParams';
import './astro-chart-details.css';

import {type PerfectionRow,type AstroDynes,type Details,signs,aspectNames,dyneAspectNames,point,starName,sevenOrder,motionNames,sacredNames,beamsNames,lonLabel,signed,signedFixed,degreeHeaders,degreeValues,sectColumns,persianColumns,accidentalColumns,statGroups,validPerfections,validDetails} from './astroChartDetailsCore';

/** Tables are computed from a verified natal source; stale or partial responses are never shown. */
export function AstroChartDetails({chartData}:{chartData:unknown}) {
 const {params,hasBirth,reason}=useMemo(()=>buildVerifiedAstroRadix(chartData),[chartData]);
 const [settings,setSettings]=useState<DetailSettings>(()=>detailSettings.load() as DetailSettings);
 const {detailTable:table,detailVariant:variant,detailFaces:faces,detailMidpoint:midpointCoord,detailMundo:mundoSystem,detailLunar:lunarMethod}=settings;
 const selectSetting=<K extends keyof DetailSettings,>(field:K,value:DetailSettings[K])=>{
  detailSettings.save({[field]:value});
  if(field!=='detailTable')notifyChartDetailSettingsChanged();
  setSettings(current=>({...current,[field]:value}));
 };
 const [retry,setRetry]=useState(0);
 const [state,setState]=useState<{key:string;result:Details|null;error:string}|null>(null);
 const [perfectionState,setPerfectionState]=useState<{key:string;rows:PerfectionRow[]|null;error:string}|null>(null);
 const source=sourceSignature(chartData);
 const key=JSON.stringify([source,params,variant,faces,midpointCoord,mundoSystem,lunarMethod,retry]);
 const current=useRef(key);current.current=key;
 const sequence=useRef(0);
 const perfectionKey=JSON.stringify([source,params,variant,retry]);
 const perfectionCurrent=useRef(perfectionKey);perfectionCurrent.current=perfectionKey;
 const perfectionSequence=useRef(0);
 const perfectionRows=hasBirth&&perfectionState?.key===perfectionKey?perfectionState.rows:null;
 const perfectionError=perfectionState?.key===perfectionKey?perfectionState.error:'';
 const result=hasBirth&&state?.key===key?state.result:null;
 const error=state?.key===key?state.error:'';
 useEffect(()=>{
  const token=++sequence.current;
  if(!hasBirth)return;
  invokeAstroPredictiveNative<unknown>('astro_predictive_native',{method:'chartdetails',params:{...params,variant,detailFaces:faces,midpointCoord,mundoSystem,lunarMethod}})
   .then(value=>{
    if(token!==sequence.current||current.current!==key)return;
    if(!validDetails(value,variant,midpointCoord,mundoSystem,lunarMethod))throw new Error('盘面细节结果不完整');
    setState({key,result:value,error:''});
   })
   .catch(err=>{if(token===sequence.current&&current.current===key)setState({key,result:null,error:err instanceof Error?err.message:String(err)});});
  return()=>{sequence.current++;};
 },[key,hasBirth]);
 useEffect(()=>{
  const token=++perfectionSequence.current;
  if(!hasBirth||table!=='perfections')return;
  invokeAstroPredictiveNative<unknown>('astro_predictive_native',{method:'chartdetails',params:{...params,variant,detailTable:'perfections'}})
   .then(value=>{
    if(token!==perfectionSequence.current||perfectionCurrent.current!==perfectionKey)return;
    if(!validPerfections(value))throw new Error('成相表结果不完整');
    setPerfectionState({key:perfectionKey,rows:value.perfections,error:''});
   })
   .catch(err=>{if(token===perfectionSequence.current&&perfectionCurrent.current===perfectionKey)setPerfectionState({key:perfectionKey,rows:null,error:err instanceof Error?err.message:String(err)});});
  return()=>{perfectionSequence.current++;};
 },[perfectionKey,hasBirth,table]);
 return <section className="astro-chart-details" aria-label="盘面细节">
  <div className="astro-chart-details-controls" role="group" aria-label="细节表与计算口径">
  <div className="astro-chart-details-primary"><FieldSelect ariaLabel="盘面细节表" value={table} options={options} onChange={value=>selectSetting('detailTable',value)}/></div>
  {(table==='topics'||table==='accidental'||table==='hyleg'||table==='perfections'||table==='temperament'||table==='bindhu'||table==='stats'||table==='cuspAspects'||table==='starAspects'||table==='degrees'||table==='midpoints'||table==='hourAspects'||table==='inMundo'||table==='sect')&&<FieldSelect ariaLabel="细节计算版本" value={variant} options={variants} onChange={value=>selectSetting('detailVariant',value)}/>}
  {(table==='topics'||table==='accidental'||table==='hyleg'||table==='temperament'||table==='degrees'||table==='slavery'||table==='persian'||table==='receptions'||table==='relations')&&<FieldSelect ariaLabel="细节面的算法" value={faces} options={facesOptions} onChange={value=>selectSetting('detailFaces',value)}/>}
  {table==='midpoints'&&<FieldSelect ariaLabel="中点坐标" value={midpointCoord} options={midpointOptions} onChange={value=>selectSetting('detailMidpoint',value)}/>}
  {table==='inMundo'&&<FieldSelect ariaLabel="世俗位置算法" value={mundoSystem} options={mundoOptions} onChange={value=>selectSetting('detailMundo',value)}/>}
  {table==='lunarDays'&&<FieldSelect ariaLabel="月亮日算法" value={lunarMethod} options={lunarOptions} onChange={value=>selectSetting('detailLunar',value)}/>}
  </div>
  <p className="astro-chart-details-note">{table==='topics'?'灵魂、子女、职业等十九个专题按尊贵计分，最高分为该题主星。':
   table==='accidental'?'按宫位、行速、日下状态、相位和尊贵等分项计分；同分按星序取命主星。':
   table==='hyleg'?'十一派分别选取寿主点，再以尊贵计算寿主星。':
   table==='temperament'?'上升座、月相、季节、上升主和命主五票决定类型；分数另按星位和相位加权。':
   table==='sunPhases'?'五星与太阳的十六相、时位差、光束状态及下一次留。':
   table==='planetDetails'?'十星亮度、视径、地平与赤道坐标、日速和速度变化。':
   table==='astrodynes'?'相位力与宫位力汇总为力量；和谐包含相位性质、吉凶星、尊贵与互容。宫与座按落入的点和主星累计。':
   table==='crisis'?'以起盘时刻为起病时刻，列出月亮每走 45° 的节点；时刻按盘的时区显示。':
   table==='fertility'?'从计算时刻起一年内，日月角距回到出生时角距的传统占星时刻。男、女为月座阴阳的传统标记，不能用于判断受孕或胎儿性别。':
   table==='lunarDays'?'从出生前最近一次朔起列出月亮日；传统法以当地月出为日界，其余方法按日月角距或时间分段。':
   table==='perfections'?'盘时容许度内的星对向后推算下一次正相位；上升和天顶固定于本命位置，150 年内未成相的不列出。':
   table==='patterns'?'三到六点的几何格局，合相的星算一个角。':table==='dispositors'?'沿座主逐星走，遇到自守星或走过的星就停。':
   table==='eminence'?'福、灵、旺、基四点的主星对应二十项名望判据。':table==='anatomy'?'星座对应部位、七星对应器官及第六宫头部位。':
   table==='bindhu'?'整座同度投照：按星点所在座内的度数，将六合、刑、拱、冲投到对应星座。':
   table==='stats'?'按十五个星点统计；上升与天顶不计入宫类、象限和半球。':
   table==='cuspAspects'?'各点到十二宫头的主相位；上升、天顶和福点不分入离。':
   table==='starAspects'?'各点与二十五颗亮星的五种主相位，容许度为 1°。':
   table==='degrees'?'逐度列出阴阳、明暗、井度、残缺和增运；宫头另列界、面、十二分、九分和月宿。':
   table==='midpoints'?'两点的短弧中点与和；赤纬、黄纬取算术平均。':
   table==='hourAspects'?'按昼夜半弧计算时位；成相容许不足 1 时。经典版在高纬近地平处可能跳变。':
   table==='inMundo'?'按宫位空间量两点距离；比例法使用盘面宫制，其余方法计算所选宫制的真实世俗位置。':
   table==='sect'?'七星的昼夜派条件与所在星座的三分主。':
   table==='hellenistic'?'主星、三分主、界主与宫主。':table==='slavery'?'日月与吉凶星的宫位和状态九项。':
   table==='considerations'?'上升、月亮与七宫主的十三项条件；成立的项提示此盘不宜直断。':
   table==='receptions'?'守护、擢升、三分、界、面、陷、落的互容，以及同主、同光、同升。':
   table==='relations'?'喜乐、前进后退、推进、相位互容与慷慨。':
   '守 5、旺 4、界 3、三分 2、面 1，再加宫位分。'}</p>
  {!hasBirth?<p role="status">{reason||'缺少真实本命及完整出生时区、经纬度'}。</p>:
   (table==='perfections'?perfectionError:error)?<p role="alert">{table==='perfections'?perfectionError:error} <Button unstyled type="button" onClick={()=>setRetry(v=>v+1)}>重试</Button></p>:
   (table==='perfections'?perfectionRows===null:!result)?<p role="status">{table==='perfections'?'正在计算成相表…':'正在计算盘面细节…'}</p>:null}
  {table==='perfections'&&perfectionRows&&(perfectionRows.length?<><p className="astro-chart-details-note">表格可横向滚动，查看完整列。</p>
   <div className="astro-chart-details-scroll astro-chart-details-scroll--wide astro-chart-details-scroll--perfections" role="region" aria-label="成相表滚动区" tabIndex={0}>
    <Table density="compact" stickyHeader stickyFirstColumn aria-label="成相表"><thead><tr><th>星</th><th>相</th><th>星</th><th>盘时离正相位</th><th>入离</th><th>正相位时刻</th></tr></thead><tbody>
     {perfectionRows.map(row=><tr key={`${row.a}-${row.b}`}><th scope="row">{point(row.a)}</th><td>{aspectNames[row.aspect]}</td><td>{point(row.b)}</td>
      <td>{row.gap.toFixed(2)}°</td><td>{row.applying?'入':'离'}</td><td>{row.datetime}</td></tr>)}
    </tbody></Table>
   </div></>:<p>没有在容许度内的星对。</p>)}
  {result&&table==='topics'&&<><p className="astro-chart-details-note">表格可横向滚动，查看完整列。</p>
   <div className="astro-chart-details-scroll astro-chart-details-scroll--wide astro-chart-details-scroll--topics" role="region" aria-label="专题主星滚动区" tabIndex={0}>
    <Table density="compact" stickyHeader stickyFirstColumn aria-label="专题主星"><thead><tr><th>专题</th>{sevenOrder.map(name=><th key={name}>{point(name)}</th>)}<th>主星</th></tr></thead><tbody>
     {result.topics.map(row=><tr key={row.id}><th scope="row">{row.topic}</th>
      {sevenOrder.map(name=><td key={name} data-topical-winner={row.winners.includes(name)||undefined}>{row.scores[name]}</td>)}<td>{row.winners.map(point).join('、')}</td>
     </tr>)}
    </tbody></Table>
   </div></>}
  {result&&table==='hyleg'&&<div className="astro-chart-details-scroll" role="region" aria-label="寿主滚动区" tabIndex={0}>
   <Table density="compact" stickyHeader stickyFirstColumn aria-label="寿主"><thead><tr><th>派</th><th>寿主</th><th>寿主星</th></tr></thead><tbody>
    {result.hyleg.map(row=><tr key={row.school}><th scope="row">{row.label}</th><td>{row.hyleg?point(row.hyleg):'无'}</td><td>{row.alcocoden?point(row.alcocoden):'无'}</td></tr>)}
   </tbody></Table>
  </div>}
  {result&&table==='accidental'&&<><p className="astro-chart-details-note">表格可横向滚动，查看完整列。</p>
   <div className="astro-chart-details-scroll astro-chart-details-scroll--wide astro-chart-details-scroll--accidental" role="region" aria-label="偶然尊贵滚动区" tabIndex={0}>
    <Table density="compact" stickyHeader stickyFirstColumn aria-label="偶然尊贵"><thead><tr><th>星</th>{accidentalColumns.map(([key,label])=><th key={key}>{label}</th>)}</tr></thead><tbody>
     {result.accidental.rows.map(row=><tr key={row.planet}><th scope="row">{point(row.planet)}</th>{accidentalColumns.map(([key])=><td key={key}>{row[key]>0?`+${row[key]}`:row[key]}</td>)}</tr>)}
    </tbody></Table>
   </div><p>命主星：{point(result.accidental.geniture)}</p></>}
  {result&&table==='temperament'&&<>
   <p role="status" aria-label="气质结果"><strong>{result.temperament.name}</strong> · 热冷 {signed(result.temperament.warm)} · 湿干 {signed(result.temperament.moist)}</p>
   <div className="astro-chart-details-scroll" role="region" aria-label="气质投票">
    <Table density="compact" stickyHeader stickyFirstColumn aria-label="气质"><thead><tr><th>票</th><th>热冷</th><th>湿干</th></tr></thead><tbody>
     {result.temperament.votes.map(([heat,moisture],i)=><tr key={i}><th scope="row">{['上升座','月相','季节','上升主','命主'][i]}</th><td>{heat>0?'热':'冷'}</td><td>{moisture>0?'湿':'干'}</td></tr>)}
    </tbody></Table>
   </div></>}
  {result&&table==='sunPhases'&&<><p className="astro-chart-details-note">表格可横向滚动，查看完整列。</p>
   <div className="astro-chart-details-scroll astro-chart-details-scroll--wide astro-chart-details-scroll--sun-phases" role="region" aria-label="与日相位滚动区" tabIndex={0}>
    <Table density="compact" stickyHeader stickyFirstColumn aria-label="与日相位"><thead><tr><th>星</th><th>相</th><th>距日</th><th>时位差</th><th>运行</th><th>神圣</th><th>七日内</th><th>下次留</th></tr></thead><tbody>
     {result.sunPhases.map(row=><tr key={row.planet}><th scope="row">{point(row.planet)}</th><td>{row.phaseName}</td><td>{row.elongation.toFixed(2)}</td><td>{row.hours.toFixed(2)}</td><td>{motionNames[row.motion]}</td><td>{row.sacred?sacredNames[row.sacred]:''}</td><td>{row.beams?beamsNames[row.beams]:''}</td><td>{row.nextStation?.split(' ')[0]||'-'}</td></tr>)}
    </tbody></Table>
   </div></>}
  {result&&table==='planetDetails'&&<><p className="astro-chart-details-note">表格可横向滚动，查看完整列。</p>
   <div className="astro-chart-details-scroll astro-chart-details-scroll--wide astro-chart-details-scroll--planets" role="region" aria-label="行星细节滚动区" tabIndex={0}>
    <Table density="compact" stickyHeader stickyFirstColumn aria-label="行星细节"><thead><tr><th>星</th><th>星等</th><th>亮面</th><th>距日</th><th>视径</th><th>方位</th><th>高度</th><th>视高度</th><th>赤经</th><th>赤纬</th><th>日速</th><th>增减</th><th>速度比</th><th>比均速</th></tr></thead><tbody>
     {result.planetDetails.map(row=><tr key={row.planet}><th scope="row">{point(row.planet)}</th><td>{row.magnitude.toFixed(2)}</td><td>{row.planet==='Sun'?'—':`${(row.phase*100).toFixed(1)}%`}</td><td>{row.elongation.toFixed(2)}°</td><td>{(row.diameter*3600).toFixed(1)}″</td><td>{row.azimuth.toFixed(2)}°</td><td>{row.altitude.toFixed(2)}°</td><td>{row.apparentAltitude.toFixed(2)}°</td><td>{row.ra.toFixed(2)}°</td><td>{row.decl.toFixed(2)}°</td><td>{row.speed.toFixed(4)}</td><td>{row.accelerating?'加速':'减速'}</td><td>{row.speedPct.toFixed(1)}%</td><td>{row.speedMeanPct.toFixed(1)}%</td></tr>)}
    </tbody></Table>
   </div></>}
  {result&&table==='astrodynes'&&<>
   <p className="astro-chart-details-note">表格可横向滚动，查看完整列。</p>
   <div className="astro-chart-details-scroll astro-chart-details-scroll--wide astro-chart-details-scroll--dynes" role="region" aria-label="AstroDynes 行星滚动区" tabIndex={0}>
    <Table density="compact" stickyHeader stickyFirstColumn aria-label="AstroDynes 行星"><thead><tr><th>星</th><th>宫</th><th>相位力</th><th>宫位力</th><th>力量</th><th>占比</th><th>尊贵</th><th>和谐</th></tr></thead><tbody>
     {result.astrodynes.rows.map(row=><tr key={row.planet}><th scope="row">{point(row.planet)}</th><td>{row.house}</td><td>{row.aspectPower.toFixed(2)}</td><td>{row.housePower.toFixed(2)}</td><td>{row.power.toFixed(2)}</td><td>{(row.power/(result.astrodynes.rows.reduce((sum,r)=>sum+r.power,0)||1)*100).toFixed(1)}%</td><td>{signed(row.dignity)}</td><td>{signedFixed(row.harmony)}</td></tr>)}
    </tbody></Table>
   </div>
   <p>宫</p><div className="astro-chart-details-scroll" role="region" aria-label="AstroDynes 宫位滚动区" tabIndex={0}>
    <Table density="compact" stickyHeader stickyFirstColumn aria-label="AstroDynes 宫位"><thead><tr><th>宫</th><th>力量</th><th>和谐</th></tr></thead><tbody>
     {result.astrodynes.houses.map(row=><tr key={row.house}><th scope="row">{row.house}</th><td>{row.power.toFixed(2)}</td><td>{signedFixed(row.harmony)}</td></tr>)}
    </tbody></Table>
   </div>
   <p>座</p><div className="astro-chart-details-scroll" role="region" aria-label="AstroDynes 星座滚动区" tabIndex={0}>
    <Table density="compact" stickyHeader stickyFirstColumn aria-label="AstroDynes 星座"><thead><tr><th>座</th><th>力量</th><th>和谐</th></tr></thead><tbody>
     {result.astrodynes.signs.map(row=><tr key={row.sign}><th scope="row">{signs[row.sign]}</th><td>{row.power.toFixed(2)}</td><td>{signedFixed(row.harmony)}</td></tr>)}
    </tbody></Table>
   </div>
   <p>相位明细</p><div className="astro-chart-details-scroll astro-chart-details-scroll--wide astro-chart-details-scroll--dyne-aspects" role="region" aria-label="AstroDynes 相位滚动区" tabIndex={0}>
    <Table density="compact" stickyHeader stickyFirstColumn aria-label="AstroDynes 相位"><thead><tr><th>点</th><th>点</th><th>相位</th><th>容许</th><th>力</th><th>和谐</th></tr></thead><tbody>
     {result.astrodynes.aspects.map(row=><tr key={`${row.a}-${row.b}-${row.aspect}`}><th scope="row">{point(row.a)}</th><td>{point(row.b)}</td><td>{dyneAspectNames[row.aspect]}</td><td>{row.orb.toFixed(2)}°</td><td>{row.power.toFixed(2)}</td><td>{signedFixed(row.harmony)}</td></tr>)}
    </tbody></Table>
   </div>
  </>}
  {result&&table==='crisis'&&<><p>起病时月亮：{lonLabel(result.crisis.moon)}</p>
   <p className="astro-chart-details-note">表格可横向滚动，查看完整列。</p>
   <div className="astro-chart-details-scroll astro-chart-details-scroll--wide astro-chart-details-scroll--crisis" role="region" aria-label="危机日滚动区" tabIndex={0}>
    <Table density="compact" stickyHeader stickyFirstColumn aria-label="危机日"><thead><tr><th>月亮已走</th><th>时刻</th><th>距起病</th><th>性质</th></tr></thead><tbody>
     {result.crisis.rows.map(row=><tr key={row.step}><th scope="row">{row.arc}°</th><td>{row.datetime}</td><td>{row.days.toFixed(2)} 日</td><td>{row.critical?'危机日':'判断日'}</td></tr>)}
    </tbody></Table>
   </div></>}
  {result&&table==='fertility'&&<><p>出生时日月角距：{result.fertility.elongation.toFixed(2)}°</p>
   <p className="astro-chart-details-note">表格可横向滚动，查看完整列；时刻按盘的时区显示。</p>
   <div className="astro-chart-details-scroll astro-chart-details-scroll--wide astro-chart-details-scroll--fertility" role="region" aria-label="受孕期滚动区" tabIndex={0}>
    <Table density="compact" stickyHeader stickyFirstColumn aria-label="受孕期"><thead><tr><th>时刻</th><th>月亮</th><th>月座阴阳</th></tr></thead><tbody>
     {result.fertility.rows.map(row=><tr key={row.jd}><th scope="row">{row.datetime}</th><td>{lonLabel(row.moonLon)}</td><td>{row.male?'阳 · 男':'阴 · 女'}</td></tr>)}
    </tbody></Table>
   </div></>}
  {result&&table==='lunarDays'&&(result.lunarDays.note==='polar'
   ?<p>当地月亮这段时间不升起，传统月亮日不成立，可换其他算法。</p>
   :<><p className="astro-chart-details-note">表格可横向滚动，时刻按盘的时区显示。</p>
    <div className="astro-chart-details-scroll astro-chart-details-scroll--wide astro-chart-details-scroll--lunar" role="region" aria-label="月亮日滚动区" tabIndex={0}>
     <Table density="compact" stickyHeader stickyFirstColumn aria-label="月亮日"><thead><tr><th>日</th>{lunarMethod==='centered'&&<th>相</th>}<th>起</th><th>止</th><th>时长</th><th>出生</th></tr></thead><tbody>
      {result.lunarDays.rows.map(row=><tr key={row.day} aria-current={row.current?'true':undefined}><th scope="row">{row.day}</th>
       {lunarMethod==='centered'&&<td>{row.phase}</td>}<td>{row.start}</td><td>{row.end}</td><td>{row.hours.toFixed(2)} 时</td><td>{row.current?'在此日':''}</td></tr>)}
     </tbody></Table>
    </div></>)}
  {result&&table==='patterns'&&(result.patterns.length?<div className="astro-chart-details-scroll astro-chart-details-scroll--patterns" role="region" aria-label="相位格局滚动区" tabIndex={0}>
   <Table density="compact" stickyHeader stickyFirstColumn aria-label="相位格局"><thead><tr><th>格局</th><th>角</th></tr></thead><tbody>
    {result.patterns.map((row,i)=><tr key={i}><th scope="row">{row.name}</th><td>{row.corners.map((corner,j)=><Fragment key={j}>
     {j>0?' / ':''}{corner.map((name,k)=><Fragment key={name}>{k>0?'+':''}<span className="astro-chart-details-pattern-corner">{point(name)}</span></Fragment>)}
    </Fragment>)}</td></tr>)}
   </tbody></Table>
  </div>:<p>本盘没有成形的格局。</p>)}
  {result&&table==='dispositors'&&<><div className="astro-chart-details-scroll" role="region" aria-label="定位星链滚动区" tabIndex={0}>
   <Table density="compact" stickyHeader stickyFirstColumn aria-label="定位星链"><thead><tr><th>星</th><th>星链</th><th>终止</th></tr></thead><tbody>
    {result.dispositors.rows.map(row=><tr key={row.planet}><th scope="row">{point(row.planet)}</th><td>{row.chain.map(point).join(' → ')}</td><td>{row.end==='self'?'自守':'回环'}</td></tr>)}
   </tbody></Table></div><p>最终定位星：{result.dispositors.final?point(result.dispositors.final):'无'}</p></>}
  {result&&table==='eminence'&&<div className="astro-chart-details-scroll" role="region" aria-label="名望判据滚动区" tabIndex={0}>
   <Table density="compact" stickyHeader stickyFirstColumn aria-label="名望判据"><thead><tr><th>判据</th><th>主星</th><th>成立</th></tr></thead><tbody>
    {result.eminence.map(row=><tr key={row.id}><th scope="row">{row.test}</th><td>{point(row.lord)}</td><td>{row.hit?'是':'否'}</td></tr>)}
   </tbody></Table></div>}
  {result&&table==='anatomy'&&<><p className="astro-chart-details-note">表格可横向滚动，查看完整列。</p><div className="astro-chart-details-scroll astro-chart-details-scroll--wide" role="region" aria-label="人体对应滚动区" tabIndex={0}>
   <Table density="compact" stickyHeader stickyFirstColumn aria-label="人体对应"><thead><tr><th>点</th><th>座</th><th>部位</th><th>器官与机能</th><th>宫</th></tr></thead><tbody>
    {result.anatomy.rows.map(row=><tr key={row.point}><th scope="row">{point(row.point)}</th><td>{signs[row.sign]}</td><td>{row.region}</td><td>{row.organs||'—'}</td><td>{row.house}</td></tr>)}
   </tbody></Table></div><p>第六宫头：{signs[result.anatomy.sixthCusp.sign]} · {result.anatomy.sixthCusp.region}</p>
   <p>十二星座所管部位</p><div className="astro-chart-details-scroll" role="region" aria-label="十二星座所管部位滚动区" tabIndex={0}>
    <Table density="compact" stickyHeader stickyFirstColumn aria-label="十二星座所管部位"><thead><tr><th>座</th><th>部位</th></tr></thead><tbody>
     {result.anatomy.signs.map(row=><tr key={row.sign}><th scope="row">{signs[row.sign]}</th><td>{row.region}</td></tr>)}
    </tbody></Table>
   </div></>}
  {result&&table==='bindhu'&&<><p className="astro-chart-details-note">表格可横向滚动，查看完整列。</p>
   <div className="astro-chart-details-scroll astro-chart-details-scroll--wide astro-chart-details-scroll--bindhu" role="region" aria-label="部分相位滚动区" tabIndex={0}>
    <Table density="compact" stickyHeader stickyFirstColumn aria-label="部分相位"><thead><tr><th>点</th><th>位置</th><th>投照度</th><th>六合</th><th>刑</th><th>拱</th><th>冲</th></tr></thead><tbody>
     {result.bindhu.map(row=><tr key={row.point}><th scope="row">{point(row.point)}</th>
      <td>{signs[row.sign]} {(row.lon%30).toFixed(2)}°</td><td>{`第 ${row.degree} 度`}</td>
      {[row.a60,row.a90,row.a120,row.a180].map((a,i)=><td key={i}>{a.map(sign=>signs[sign]).join('、')}</td>)}
     </tr>)}
    </tbody></Table>
   </div></>}
  {result&&table==='stats'&&<><p className="astro-chart-details-note">表格可横向滚动，查看完整列。</p>
   <div className="astro-chart-details-scroll astro-chart-details-scroll--wide astro-chart-details-scroll--stats" role="region" aria-label="统计滚动区" tabIndex={0}>
   <Table density="compact" stickyHeader stickyFirstColumn aria-label="统计"><thead><tr><th>类</th><th>项</th><th>数</th><th>点</th></tr></thead><tbody>
    {statGroups.flatMap(([group,label,items])=>items.map(([key,name])=>{
     const points=result.stats[group][key]||[];
     return <tr key={`${group}-${key}`}><th scope="row">{label}</th><td>{name}</td><td>{points.length}</td><td>{points.map(point).join('、')||'无'}</td></tr>;
    }))}
   </tbody></Table>
   </div></>}
  {result&&table==='cuspAspects'&&(result.cuspAspects.length?<><p className="astro-chart-details-note">表格可横向滚动，查看完整列。</p>
   <div className="astro-chart-details-scroll astro-chart-details-scroll--wide" role="region" aria-label="宫头相位滚动区" tabIndex={0}>
    <Table density="compact" stickyHeader stickyFirstColumn aria-label="宫头相位"><thead><tr><th>星</th><th>宫头</th><th>相位</th><th>容许</th><th>入离</th></tr></thead><tbody>
     {result.cuspAspects.map(row=><tr key={`${row.planet}-${row.house}`}><th scope="row">{point(row.planet)}</th>
      <td>{row.house} 宫</td><td>{aspectNames[row.aspect]}</td><td>{row.orb.toFixed(2)}°</td><td>{row.applying===null?'—':row.applying?'入':'离'}</td>
     </tr>)}
    </tbody></Table>
   </div></>:<p>本盘没有宫头相位。</p>)}
  {result&&table==='starAspects'&&(result.starAspects.length?<><p className="astro-chart-details-note">表格可横向滚动，查看完整列。</p>
   <div className="astro-chart-details-scroll astro-chart-details-scroll--wide" role="region" aria-label="恒星相位滚动区" tabIndex={0}>
    <Table density="compact" stickyHeader stickyFirstColumn aria-label="恒星相位"><thead><tr><th>星</th><th>相位</th><th>恒星</th><th>恒星黄经</th><th>容许</th></tr></thead><tbody>
     {result.starAspects.map(row=><tr key={`${row.planet}-${row.star}-${row.aspect}`}><th scope="row">{point(row.planet)}</th><td>{aspectNames[row.aspect]}</td>
      <td>{starName(row.star)}</td><td>{signs[Math.floor(row.starLon/30)]} {(row.starLon%30).toFixed(2)}°</td><td>{row.orb.toFixed(2)}°</td></tr>)}
    </tbody></Table>
   </div></>:<p>1° 内没有亮星相位。</p>)}
  {result&&table==='degrees'&&<><p className="astro-chart-details-note">表格可横向滚动，查看完整列。</p>
   <div className="astro-chart-details-scroll astro-chart-details-scroll--wide astro-chart-details-scroll--degrees" role="region" aria-label="星点度数性质滚动区" tabIndex={0}>
    <Table density="compact" stickyHeader stickyFirstColumn aria-label="星点度数性质"><thead><tr><th>点</th><th>位置</th>{degreeHeaders(variant).map(label=><th key={label}>{label}</th>)}</tr></thead><tbody>
     {result.degrees.points.map(row=><tr key={row.point}><th scope="row">{point(row.point)}</th><td>{lonLabel(row.lon)}</td>
      {degreeValues(row,variant).map((value,i)=><td key={i}>{value}</td>)}</tr>)}
    </tbody></Table>
   </div>
   <p>宫头</p><div className="astro-chart-details-scroll astro-chart-details-scroll--wide astro-chart-details-scroll--degrees" role="region" aria-label="宫头度数性质滚动区" tabIndex={0}>
    <Table density="compact" stickyHeader stickyFirstColumn aria-label="宫头度数性质"><thead><tr><th>宫</th><th>宫头</th><th>界</th><th>面</th><th>十二分</th><th>九分</th><th>宿</th>
     {degreeHeaders(variant).map(label=><th key={label}>{label}</th>)}</tr></thead><tbody>
     {result.degrees.cusps.map(row=><tr key={row.house}><th scope="row">{row.house}</th><td>{lonLabel(row.lon)}</td><td>{point(row.term)}</td><td>{point(row.face)}</td>
      <td>{signs[row.duodecimal]}</td><td>{signs[row.novenaria]}</td><td>{row.mansion}</td>
      {degreeValues(row,variant).map((value,i)=><td key={i}>{value}</td>)}</tr>)}
    </tbody></Table>
   </div></>}
  {result&&table==='midpoints'&&<><p className="astro-chart-details-note">表格可横向滚动，查看完整列。</p>
   <div className="astro-chart-details-scroll astro-chart-details-scroll--wide" role="region" aria-label="中点滚动区" tabIndex={0}>
    <Table density="compact" stickyHeader stickyFirstColumn aria-label="中点"><thead><tr><th>点</th><th>点</th><th>中点</th>{midpointCoord==='mundane'&&<th>宫</th>}<th>和</th></tr></thead><tbody>
     {result.midpoints.rows.map(row=><tr key={`${row.a}-${row.b}`}><th scope="row">{point(row.a)}</th><td>{point(row.b)}</td>
      <td>{midpointCoord==='ecliptic'?lonLabel(row.midpoint):`${row.midpoint.toFixed(3)}°`}</td>
      {midpointCoord==='mundane'&&<td>{row.house}</td>}<td>{midpointCoord==='ecliptic'?lonLabel(row.sum):`${row.sum.toFixed(3)}°`}</td></tr>)}
    </tbody></Table>
   </div></>}
  {result&&table==='hourAspects'&&<><p>成相 {result.hourAspects.pairs.filter(row=>row.aspect!==null).length} 对</p>
   <p className="astro-chart-details-note">表格可横向滚动，查看完整列。</p>
   {result.hourAspects.pairs.some(row=>row.aspect!==null)?<div className="astro-chart-details-scroll astro-chart-details-scroll--wide" role="region" aria-label="广义时位相位滚动区" tabIndex={0}>
    <Table density="compact" stickyHeader stickyFirstColumn aria-label="广义时位相位"><thead><tr><th>星</th><th>星</th><th>相位</th><th>时位差</th><th>容许</th></tr></thead><tbody>
     {result.hourAspects.pairs.filter(row=>row.aspect!==null).map(row=><tr key={`${row.a}-${row.b}`}><th scope="row">{point(row.a)}</th><td>{point(row.b)}</td>
      <td>{row.aspect===null?'':aspectNames[row.aspect]}</td><td>{row.gap.toFixed(3)}</td><td>{row.orb?.toFixed(3)}</td></tr>)}
    </tbody></Table>
   </div>:<p>没有符合容许度的时位相位。</p>}
   <p>各星时位</p><div className="astro-chart-details-scroll astro-chart-details-scroll--wide" role="region" aria-label="各星时位滚动区" tabIndex={0}>
    <Table density="compact" stickyHeader stickyFirstColumn aria-label="各星时位"><thead><tr><th>星</th><th>时角</th><th>赤纬</th><th>时位</th></tr></thead><tbody>
     {result.hourAspects.bodies.map(row=><tr key={row.id}><th scope="row">{point(row.id)}</th><td>{row.hourAngle.toFixed(2)}°</td><td>{row.dec.toFixed(2)}°</td><td>{row.hour.toFixed(3)}</td></tr>)}
    </tbody></Table>
   </div></>}
  {result&&table==='inMundo'&&<><p className="astro-chart-details-note">表格可横向滚动，查看完整列。</p>
   {result.inMundo.aspects.length?<div className="astro-chart-details-scroll astro-chart-details-scroll--wide" role="region" aria-label="世俗相位滚动区" tabIndex={0}>
    <Table density="compact" stickyHeader stickyFirstColumn aria-label="世俗相位"><thead><tr><th>点</th><th>点</th><th>相位</th><th>世俗距离</th><th>容许</th></tr></thead><tbody>
     {result.inMundo.aspects.map(row=><tr key={`${row.a}-${row.b}`}><th scope="row">{point(row.a)}</th><td>{point(row.b)}</td><td>{aspectNames[row.aspect]}</td>
      <td>{row.distance.toFixed(3)}°</td><td>{row.orb.toFixed(2)}°</td></tr>)}
    </tbody></Table>
   </div>:<p>没有可用的世俗相位。</p>}
   <p>各点世俗位置</p>{result.inMundo.positions.length?<div className="astro-chart-details-scroll astro-chart-details-scroll--wide" role="region" aria-label="各点世俗位置滚动区" tabIndex={0}>
    <Table density="compact" stickyHeader stickyFirstColumn aria-label="各点世俗位置"><thead><tr><th>点</th><th>位置</th><th>宫</th><th>宫内</th></tr></thead><tbody>
     {result.inMundo.positions.map(row=><tr key={row.point}><th scope="row">{point(row.point)}</th><td>{row.position.toFixed(3)}°</td><td>{row.house}</td><td>{row.inHouse.toFixed(2)}°</td></tr>)}
    </tbody></Table>
   </div>:<p>没有可用的世俗位置。</p>}
   {result.inMundo.missing.length>0&&<p>所选宫制在本纬度对{result.inMundo.missing.map(point).join('、')}不成立，这些点不列出，也不参与相位。</p>}</>}
  {result&&table==='sect'&&<><p className="astro-chart-details-note">表格可横向滚动，查看完整列。</p>
   <div className="astro-chart-details-scroll astro-chart-details-scroll--wide" role="region" aria-label="昼夜派滚动区" tabIndex={0}>
    <Table density="compact" stickyHeader stickyFirstColumn aria-label="昼夜派"><thead><tr><th>星</th>{sectColumns.map(([key,label])=><th key={key}>{label}</th>)}<th>三分主</th></tr></thead><tbody>
     {result.sect.map(row=><tr key={row.planet}><th scope="row">{point(row.planet)}</th>
      {sectColumns.map(([key])=><td key={key}>{row[key]?'是':'否'}</td>)}<td>{row.triplicity.map(point).join('、')}</td>
     </tr>)}
    </tbody></Table>
   </div></>}
  {result&&table==='hellenistic'&&<div className="astro-chart-details-scroll" role="region" aria-label="希腊化细节滚动区" tabIndex={0}>
   <Table density="compact" stickyHeader stickyFirstColumn aria-label="希腊化细节"><thead><tr><th>项</th><th>值</th></tr></thead><tbody>
    {[
     ['主星',result.hellenistic.predominator==='Asc'?'上升':point(result.hellenistic.predominator)],['三分主',result.hellenistic.triplicity.map(point).join('、')],
     ['界主',point(result.hellenistic.oversight)],['宫主',point(result.hellenistic.domicile)],
     ['月亮下一座座主',point(result.hellenistic.nextMoon)],['本派光体界主',point(result.hellenistic.sectTerm)]
    ].map(([label,value])=><tr key={label}><th scope="row">{label}</th><td>{value}</td></tr>)}
   </tbody></Table>
  </div>}
  {result&&table==='slavery'&&<div className="astro-chart-details-scroll" role="region" aria-label="奴役判据滚动区" tabIndex={0}>
   <Table density="compact" stickyHeader stickyFirstColumn aria-label="奴役判据"><thead><tr><th>判据</th><th>成立</th></tr></thead><tbody>
    {result.slavery.map(row=><tr key={row.id}><th scope="row">{row.test}</th><td>{[...new Set(row.planets)].map(point).join('、')||'否'}</td></tr>)}
   </tbody></Table>
  </div>}
  {result&&table==='considerations'&&<div className="astro-chart-details-scroll" role="region" aria-label="判前考量滚动区" tabIndex={0}>
   <Table density="compact" stickyHeader stickyFirstColumn aria-label="判前考量"><thead><tr><th>判据</th><th>成立</th></tr></thead><tbody>
    {result.considerations.map(row=><tr key={row.id}><th scope="row">{row.test}</th><td>{row.hit?'是':'否'}</td></tr>)}
   </tbody></Table>
  </div>}
  {result&&table==='persian'&&<><p className="astro-chart-details-note">表格可横向滚动，查看完整列。</p>
   <div className="astro-chart-details-scroll astro-chart-details-scroll--wide" role="region" aria-label="波斯尊贵滚动区" tabIndex={0}>
    <Table density="compact" stickyHeader stickyFirstColumn aria-label="波斯尊贵"><thead><tr><th>星</th>{persianColumns.map(([key,label])=><th key={key}>{label}</th>)}</tr></thead><tbody>
     {result.persian.map(row=><tr key={row.planet}><th scope="row">{point(row.planet)}</th>
      {persianColumns.map(([key])=><td key={key}>{row[key]}</td>)}
     </tr>)}
    </tbody></Table>
   </div></>}
  {result&&table==='receptions'&&(result.receptions.length?<div className="astro-chart-details-scroll" role="region" aria-label="互容滚动区" tabIndex={0}>
   <Table density="compact" stickyHeader stickyFirstColumn aria-label="互容"><thead><tr><th>类型</th><th>星</th><th>星</th></tr></thead><tbody>
    {result.receptions.map(row=><tr key={`${row.type}-${row.a}-${row.b}`}><th scope="row">{row.name}</th><td>{point(row.a)}</td><td>{point(row.b)}</td></tr>)}
   </tbody></Table>
  </div>:<p>本盘没有互容。</p>)}
  {result&&table==='relations'&&<div className="astro-chart-details-scroll astro-chart-details-scroll--relations" role="region" aria-label="行星关系滚动区" tabIndex={0}>
   <Table density="compact" stickyHeader stickyFirstColumn aria-label="行星关系"><thead><tr><th>关系</th><th>星</th></tr></thead><tbody>
    {result.relations.map(row=><tr key={row.id}><th scope="row">{row.name}</th>
     <td>{row.items.length?row.items.map((item,i)=><span className="astro-chart-details-relation-item" key={i}>
      {Array.isArray(item)?item.map(point).join('→'):point(item)}{i<row.items.length-1?'、':''}
     </span>):'无'}</td>
    </tr>)}
   </tbody></Table>
  </div>}
 </section>;
}
