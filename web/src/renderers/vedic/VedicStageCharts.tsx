import {useState} from 'react';
import IndiaSbcChart from './IndiaSbcChart.jsx';
import IndiaTripatakiChart from './IndiaTripatakiChart.jsx';
import {IndiaDataTable,IndiaTableFields,IndiaTableSelect} from './VedicTableControls';
import {extraPointName} from '../../platform/india/indiaTableText';
import {asRecord,asRecordArray} from './vedicTypes';

export function VedicStageCharts({mode,jyotish}:{mode:'sbc'|'tripataki';jyotish:unknown}){
  const [focus,setFocus]=useState('moon'),[center,setCenter]=useState('moon'),[month,setMonth]=useState(1);
  const root=asRecord(jyotish);
  const sbc=asRecord(root?.sarvatobhadra);
  const tri=asRecord(root?.tripataki);
  const sbcLayout=asRecord(sbc?.layout);
  const sbcRows=asRecordArray(sbcLayout?.rows);
  const sbcTransits=asRecordArray(sbc?.transits);
  const triByCenter=asRecord(tri?.byCenter);
  const centerData=asRecord(triByCenter?.[center]);
  const months=asRecordArray(centerData?.months);
  const current=months[month-1];
  const currentRows=asRecordArray(current?.rows);
  return <div className="india-special-stage">
    {mode==='sbc'?<>
      <IndiaTableFields><IndiaTableSelect label="全吉盘本命参照" value={focus} options={[{value:'moon',label:'月亮宿'},{value:'lagna',label:'上升宿'}]} onChange={setFocus}/></IndiaTableFields>
      <div className="india-special-stage-scroll" tabIndex={0} role="region" aria-label="全吉盘，可横向滚动"><IndiaSbcChart value={sbc} focusRef={focus}/></div>
      {sbcRows.length>0&&<details><summary>全吉盘文字表</summary><IndiaDataTable title="全吉盘宿位" headers={['宿','名称','过运曜']} rows={sbcRows.map(row=>[String(row.nak28??''),String(row.labelCn??''),sbcTransits.filter(t=>t.nak28===row.nak28).map(t=>extraPointName(t.planet)).join('、')||'—'])}/></details>}
    </>:<>
      <IndiaTripatakiChart value={tri} center={center} monthIndex={month} onMonthChange={setMonth} onCenterChange={setCenter}/>
      {current&&<details><summary>三旗盘当月文字表</summary><IndiaDataTable title="三旗盘当月星位" headers={['星','宫','旗组','状态','Vedha 遮曜']} rows={currentRows.map(row=>[extraPointName(row.planet),String(row.house??''),String(row.flagGroup??''),row.blocked?'遮':row.effective?'有效吉':row.good===false?'凶':'中',row.vedhaBy?extraPointName(row.vedhaBy):'—'])}/></details>}
    </>}
  </div>;
}
