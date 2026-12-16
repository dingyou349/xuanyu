import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {useId,useState} from 'react';
import {AstroEphemerisOriginalPanel,type EphemerisViewProps} from './AstroEphemerisOriginalPanel';
import {SwissEphemerisPanel} from './AstroSwissOriginalPanels';
import type {DirectionChartLike,DirectionParamsLike} from './directionTypes';

/** The reference views and the existing month tools are both available on phones. */
export function AstroMobileEphemerisPanel({chart,chartParams,derivedChartParams,savedView,onViewChange}:{chart?:DirectionChartLike;chartParams?:DirectionParamsLike;derivedChartParams?:DirectionParamsLike}&EphemerisViewProps){
 const [tab,setTab]=useState<'events'|'month'>('events');
 const [visitedMonth,setVisitedMonth]=useState(false);
 const tabsId=useId();
 const select=(next:'events'|'month')=>{
  if(next==='month')setVisitedMonth(true);
  setTab(next);
 };
 return <section className="direction-mobile-ephemeris" aria-label="手机星历">
  <Tabs unstyled value={tab} onValueChange={value=>{if(value==='events'||value==='month')select(value);}}>
  <TabsList variant="segmented" shape="rounded" fill activateOnFocus aria-label="星历类型" className="direction-mobile-ephemeris-types">
   <TabsTrigger value="events" id={`${tabsId}-events-tab`} aria-controls={`${tabsId}-events`}>事件星历</TabsTrigger>
   <TabsTrigger value="month" id={`${tabsId}-month-tab`} aria-controls={`${tabsId}-month`}>月表与扩展</TabsTrigger>
  </TabsList>
  <TabsContent unstyled keepMounted value="events" id={`${tabsId}-events`} aria-labelledby={`${tabsId}-events-tab`}>
   <AstroEphemerisOriginalPanel chart={chart} chartParams={chartParams} savedView={savedView} onViewChange={onViewChange} active={tab==='events'}/>
  </TabsContent>
  <TabsContent unstyled keepMounted value="month" id={`${tabsId}-month`} aria-labelledby={`${tabsId}-month-tab`}>
   {visitedMonth&&<SwissEphemerisPanel chart={chart} chartParams={chartParams} derivedChartParams={derivedChartParams} active={tab==='month'}/>}
  </TabsContent>
  </Tabs>
 </section>;
}
