import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import {dirahColumns,dirahScore,DIRAH_VARIANTS,DIRAH_WESTERN_TYPES,extraLon,extraPointName,sphutaLabel} from '../../platform/india/indiaTableText';
import {indiaTableSettingsStore} from '../../platform/india/indiaTableSettings';
import {IndiaDataTable,IndiaTableEmpty,IndiaTableFields,IndiaTableSelect,useIndiaTableSettings} from './IndiaTableControls';

export function VedicExtraTables({data}:{data:any}){
  const {dirahVariant}=useIndiaTableSettings();
  if(!data||data.available===false)return <IndiaTableEmpty title="补充表未取数" description="当前排盘未返回补充表，请重算盘面后再试。"/>;
  const rows=dirahVariant==='classic'?data.dirahClassic:data.dirah;
  const keys=dirahColumns(rows,data.dirahTypes);
  const western=dirahVariant==='classic'?data.dirahWesternClassic:data.dirahWestern;
  const westernKeys=dirahColumns(western,DIRAH_WESTERN_TYPES);
  const scoreRows=(items:any[],columns:string[],sum=false)=>(items||[]).map(row=>[extraPointName(row.planet),...columns.map(key=>dirahScore(row.scores[key])),...(sum?[dirahScore(row.sum)]:[])]);
  return <div className="horosa-india-jyotish-panel india-additional-tables">
    <SharedCard as="section" size="sm" className={`${INFO_CARD} horosa-info-card`}><SharedSectionHeader title={<>Dirah Bala</>} titleAs="h3" titleClassName="horosa-info-card-title" />
      <IndiaTableFields><IndiaTableSelect label="Dirah 口径" value={dirahVariant} options={DIRAH_VARIANTS} onChange={value=>indiaTableSettingsStore.save({dirahVariant:value as 'improved'|'classic'})}/></IndiaTableFields>
      <IndiaDataTable title="Dirah Bala" headers={['星',...keys.map((key:string)=>data.dirahTypes[key]),'合计']} rows={scoreRows(rows,keys,true)}/>
      {data.polar&&<p className="horosa-india-card-note">本盘在极圈内，Placidus 没有定义，宫位分按 Porphyry 宫算。</p>}
    </SharedCard>
    <SharedCard as="section" size="sm" className={`${INFO_CARD} horosa-info-card`}><SharedSectionHeader title={<>Dirah 西占版</>} titleAs="h3" titleClassName="horosa-info-card-title" />
      <IndiaDataTable title="Dirah 西占版" headers={['星',...westernKeys.map((key:string)=>(DIRAH_WESTERN_TYPES as Record<string,string>)[key]!)]} rows={scoreRows(western,westernKeys)}/></SharedCard>
    <SharedCard as="section" size="sm" className={`${INFO_CARD} horosa-info-card`}><SharedSectionHeader title={<>Graha Samaya</>} titleAs="h3" titleClassName="horosa-info-card-title" />
      <IndiaDataTable title="Graha Samaya" headers={['星','值']} rows={(data.samaya||[]).map((row:any)=>[extraPointName(row.planet),row.value])}/></SharedCard>
    <SharedCard as="section" size="sm" className={`${INFO_CARD} horosa-info-card`}><SharedSectionHeader title={<>Sphuta</>} titleAs="h3" titleClassName="horosa-info-card-title" />
      {data.sphuta?.length?<IndiaDataTable title="Sphuta" headers={['点','位置']} rows={data.sphuta.map((row:any)=>[`${sphutaLabel(row.name)}(${row.name})`,extraLon(row.lon)])}/>
        :<IndiaTableEmpty title="Sphuta 无法给出" description="这个纬度当天没有日出，无法取得土子位置。"/>}</SharedCard>
  </div>;
}
