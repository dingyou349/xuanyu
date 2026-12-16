import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import {useRef} from 'react';
import {Button} from '../../components/ui/button';
import {buildIndiaTransitRequest,indiaTransitRequestKey} from '../../platform/india/indiaTransit';
import {loadIndiaTransit} from '../../platform/india/indiaTransitStore';
import {indiaTableSettingsStore,type IndiaTablePreferences} from '../../platform/india/indiaTableSettings';
import {TRANSIT_PLANET_OPTIONS,TRANSIT_KIND_OPTIONS,TRANSIT_DAY_OPTIONS,extraPointName,transitEventText,transitRelationText} from '../../platform/india/indiaTableText';
import {useAsyncRemote as useArtsRemote} from '../shared/useAsyncRemote';
import {IndiaDataTable,IndiaTableEmpty,IndiaTableFields,IndiaTableSelect,useIndiaTableSettings} from './VedicTableControls';
import type {VedicFields} from './vedicTypes';

export function VedicTransitEvents({params,start,active=true}:{params:VedicFields;start?:string;active?:boolean}){
  const settings=useIndiaTableSettings();
  let request:ReturnType<typeof buildIndiaTransitRequest>|undefined,error='';
  try{request=buildIndiaTransitRequest({...params,indiaTransitPlanet:settings.transitPlanet,indiaTransitKind:settings.transitKind,indiaTransitDays:settings.transitDays},start);}
  catch(reason){error=reason instanceof Error?reason.message:String(reason);}
  const force=useRef(false);
  const key=request?indiaTransitRequestKey(request):error;
  const remote=useArtsRemote(key,!!request,()=>{const retry=force.current;force.current=false;return loadIndiaTransit(request!,retry);},active);
  const result=remote.visible?remote.result?.result:undefined;
  return <SharedCard as="section" size="sm" className={`${INFO_CARD} xuanyu-info-card india-transit-events`}><SharedSectionHeader title={<>穿界时刻</>} titleAs="h3" titleClassName="xuanyu-info-card-title" />
    <IndiaTableFields>
      <IndiaTableSelect label="穿界星" value={settings.transitPlanet} options={TRANSIT_PLANET_OPTIONS} onChange={v=>indiaTableSettingsStore.save({transitPlanet:v as IndiaTablePreferences['transitPlanet']})}/>
      <IndiaTableSelect label="穿界事件" value={settings.transitKind} options={TRANSIT_KIND_OPTIONS} onChange={v=>indiaTableSettingsStore.save({transitKind:v as IndiaTablePreferences['transitKind']})}/>
      <IndiaTableSelect label="穿界范围" value={settings.transitDays} options={TRANSIT_DAY_OPTIONS} onChange={v=>indiaTableSettingsStore.save({transitDays:Number(v) as IndiaTablePreferences['transitDays']})}/>
    </IndiaTableFields>
    {error||remote.error?<div role="alert"><p>穿界计算失败：{error||remote.error}</p>{!error&&<Button type="button" onClick={()=>{force.current=true;remote.retry();}}>重试穿界</Button>}</div>
      :result?<>
        <p className="xuanyu-india-card-note">起始 {request?.transitStart} · 共 {result.total} 条，时刻按本盘时区。</p>
        <IndiaDataTable title="穿界时刻" headers={['时刻','星','进入','座主']} maxHeight={360} rows={result.rows.map(row=>[`${row.date} ${row.time.slice(0,5)}`,extraPointName(row.planet),transitEventText(row),transitRelationText(row.relation)])}/>
        {result.truncated&&<p className="xuanyu-india-card-note">事件共 {result.total} 条，只列前 {result.rows.length} 条，可以缩短范围或只看一颗星。</p>}
      </>:<div role="status"><IndiaTableEmpty title={remote.loading?'穿界计算中…':'显示此页时计算穿界'}/></div>}
  </SharedCard>;
}
