import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import {dirahColumns,dirahScore,DIRAH_VARIANTS,DIRAH_WESTERN_TYPES,extraLon,extraPointName,sphutaLabel} from '../../platform/india/indiaTableText';
import {indiaTableSettingsStore} from '../../platform/india/indiaTableSettings';
import {IndiaDataTable,IndiaTableEmpty,IndiaTableFields,IndiaTableSelect,useIndiaTableSettings} from './VedicTableControls';
import {asRecord,asRecordArray,type VedicRecord} from './vedicTypes';

export function VedicExtraTables({data}:{data:unknown}){
  const {dirahVariant}=useIndiaTableSettings();
  const extra=asRecord(data);
  if(!extra||extra.available===false)return <IndiaTableEmpty title="补充表暂无数据" description="当前盘面暂未生成补充表，请重新排盘后再试。"/>;
  const rows=asRecordArray(dirahVariant==='classic'?extra.dirahClassic:extra.dirah);
  const dirahTypes=(asRecord(extra.dirahTypes)??{}) as Record<string,string>;
  const keys:string[]=dirahColumns(rows,dirahTypes);
  const western=asRecordArray(dirahVariant==='classic'?extra.dirahWesternClassic:extra.dirahWestern);
  const westernKeys:string[]=dirahColumns(western,DIRAH_WESTERN_TYPES);
  const scoreRows=(items:VedicRecord[],columns:string[],sum=false)=>items.map(row=>{
    const scores=asRecord(row.scores)??{};
    return [extraPointName(row.planet),...columns.map(key=>dirahScore(scores[key])),...(sum?[dirahScore(row.sum)]:[])];
  });
  const samaya=asRecordArray(extra.samaya);
  const sphuta=asRecordArray(extra.sphuta);
  return <div className="xuanyu-india-jyotish-panel india-additional-tables">
    <SharedCard as="section" size="sm" className={`${INFO_CARD} xuanyu-info-card`}><SharedSectionHeader title={<>Dirah Bala</>} titleAs="h3" titleClassName="xuanyu-info-card-title" />
      <IndiaTableFields><IndiaTableSelect label="Dirah 口径" value={dirahVariant} options={DIRAH_VARIANTS} onChange={value=>indiaTableSettingsStore.save({dirahVariant:value as 'improved'|'classic'})}/></IndiaTableFields>
      <IndiaDataTable title="Dirah Bala" headers={['星',...keys.map((key:string)=>String(dirahTypes[key]??key)),'合计']} rows={scoreRows(rows,keys,true)}/>
      {Boolean(extra.polar)&&<p className="xuanyu-india-card-note">本盘在极圈内，Placidus 没有定义，宫位分按 Porphyry 宫算。</p>}
    </SharedCard>
    <SharedCard as="section" size="sm" className={`${INFO_CARD} xuanyu-info-card`}><SharedSectionHeader title={<>Dirah 西占版</>} titleAs="h3" titleClassName="xuanyu-info-card-title" />
      <IndiaDataTable title="Dirah 西占版" headers={['星',...westernKeys.map((key:string)=>(DIRAH_WESTERN_TYPES as Record<string,string>)[key]!)]} rows={scoreRows(western,westernKeys)}/></SharedCard>
    <SharedCard as="section" size="sm" className={`${INFO_CARD} xuanyu-info-card`}><SharedSectionHeader title={<>Graha Samaya</>} titleAs="h3" titleClassName="xuanyu-info-card-title" />
      <IndiaDataTable title="Graha Samaya" headers={['星','值']} rows={samaya.map(row=>[extraPointName(row.planet),String(row.value??'')])}/></SharedCard>
    <SharedCard as="section" size="sm" className={`${INFO_CARD} xuanyu-info-card`}><SharedSectionHeader title={<>Sphuta</>} titleAs="h3" titleClassName="xuanyu-info-card-title" />
      {sphuta.length?<IndiaDataTable title="Sphuta" headers={['点','位置']} rows={sphuta.map(row=>[`${sphutaLabel(row.name)}(${String(row.name??'')})`,extraLon(row.lon)])}/>
        :<IndiaTableEmpty title="Sphuta 无法给出" description="这个纬度当天没有日出，无法取得土子位置。"/>}</SharedCard>
  </div>;
}
